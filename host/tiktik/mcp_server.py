"""MCP server: lets a coding agent run timing contracts on a QNX target and inspect why they fail.

Start with `tiktik mcp` (stdio). Every tool returns compact text with capped sizes so an
agent's context is not flooded. Tools never run shell text supplied by the model: build
commands come from `build:` in tiktik.yaml, workloads from `workload:`. Paths must stay
inside the project directory the server was started in.
"""

from __future__ import annotations

import json
import shlex
import subprocess
import time
from pathlib import Path
from typing import Optional

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError as _MCPToolError

from .config import Config, load_config
from .engine import analyse
from .model import Model, read_records
from .units import fmt_ns

ROOT = Path.cwd()
STORE = ROOT / ".tiktik"
DEMO_BUGS = ("none", "sem-lock", "fixed-prio", "hog")
_MAX_LINES = 60

INSTRUCTIONS = """Tiktik checks timing contracts (tiktik.yaml) against a kernel trace captured on a QNX 8.0 target.
Typical loop: tiktik_run -> tiktik_list_violations -> tiktik_get_blame -> edit the code -> tiktik_build_deploy -> tiktik_run, until every contract passes.
Verdicts and blame chains are computed by fixed rules from kernel events, not by a model; treat them as measurements. Durations on a virtual target are indicative; causes are still valid.
tiktik_check analyses a saved capture without a target."""

server = MCPServer("tiktik", instructions=INSTRUCTIONS)


class ToolError(_MCPToolError):
    """A deliberate refusal or failure: the message reaches the agent (other exceptions are crashes)."""


def _inside(path: str) -> Path:
    p = (ROOT / path).resolve()
    if p != ROOT.resolve() and ROOT.resolve() not in p.parents:
        raise ToolError(f"{path} is outside the project directory {ROOT}")
    return p


def _config(path: str) -> Config:
    p = _inside(path)
    try:
        return load_config(p)
    except FileNotFoundError:
        raise ToolError(f"no contract file at {path}")
    except Exception as exc:
        raise ToolError(f"{path} is not a valid contract file: {exc}")


def _save(result: dict, capture: Path, config: str) -> str:
    rid = time.strftime("r%Y%m%d-%H%M%S")
    (STORE / "results").mkdir(parents=True, exist_ok=True)
    n = 0
    while (STORE / "results" / f"{rid}{'-' + str(n) if n else ''}.json").exists():
        n += 1
    rid = f"{rid}-{n}" if n else rid
    (STORE / "results" / f"{rid}.json").write_text(
        json.dumps({"result": result, "capture": str(capture), "config": config}), encoding="utf-8")
    return rid


def _load(rid: str) -> dict:
    if not rid.replace("-", "").isalnum():
        raise ToolError("bad result id")
    p = STORE / "results" / f"{rid}.json"
    if not p.exists():
        raise ToolError(f"no result '{rid}'; run tiktik_run or tiktik_check first")
    return json.loads(p.read_text(encoding="utf-8"))


def _summary(result: dict, rid: str) -> str:
    m = result["meta"]
    kind = "simulated" if m["source"] == "simulator" else "virtual" if m["virtual"] else "hardware"
    lines = [f"result {rid}: {result['overall']} · {m['os']} {m['release']} {m['machine']} ({kind}) · "
             f"{fmt_ns(m['capture_ns'])} capture · {m['events']} events · {m['dropped']} dropped"]
    for c in result["contracts"]:
        if c["status"] == "ERROR":
            lines.append(f"  ERROR {c['id']}: {c['error']}")
            continue
        extra = f" ({c['n_violations']} of {c['samples']} samples)" if c["status"] == "FAIL" else ""
        lines.append(f"  {c['status']:<4} {c['id']}: {c['measured']} (limit {c['limit']}){extra}")
    if result["overall"] == "FAIL":
        lines.append("Next: tiktik_list_violations, then tiktik_get_blame.")
    return "\n".join(lines)


@server.tool()
def tiktik_doctor(config: str = "tiktik.yaml") -> str:
    """Check that the host toolchain and the QNX target are ready (qcc, ssh, root, tracelogger, agent)."""
    from .runner import doctor_checks

    rows = doctor_checks(_config(config))
    return "\n".join(f"{'ok  ' if ok else 'FAIL'} {what}" + (f" -> {hint}" if hint and not ok else "")
                     for ok, what, hint in rows)


@server.tool()
def tiktik_run(config: str = "tiktik.yaml", bug: Optional[str] = None) -> str:
    """Deploy, run the workload on the QNX target, capture a kernel trace and check every contract.
    `bug` is for the brake-by-wire demo only: none, sem-lock, fixed-prio or hog. Takes ~10 s."""
    from .runner import RunError, run_on_target

    if bug is not None and bug not in DEMO_BUGS:
        raise ToolError(f"bug must be one of {', '.join(DEMO_BUGS)}")
    cfg = _config(config)
    (STORE / "captures").mkdir(parents=True, exist_ok=True)
    capture = STORE / "captures" / time.strftime("c%Y%m%d-%H%M%S.ndjson")
    try:
        result = run_on_target(cfg, capture, bug=bug)
    except RunError as exc:
        raise ToolError(str(exc))
    return _summary(result, _save(result, capture, config))


@server.tool()
def tiktik_check(capture: str, config: str = "tiktik.yaml") -> str:
    """Check a saved capture (.ndjson or .ndjson.gz) against the contracts. No target needed."""
    cap = _inside(capture)
    try:
        result = analyse(read_records(cap), _config(config), source=capture)
    except (OSError, ValueError) as exc:
        raise ToolError(str(exc))
    return _summary(result, _save(result, cap, config))


@server.tool()
def tiktik_list_violations(result_id: str) -> str:
    """List the failing contracts of a result, with violation ids for tiktik_get_blame."""
    result = _load(result_id)["result"]
    lines = []
    for c in result["contracts"]:
        for i, v in enumerate(c["violations"]):
            cls = v["blame"]["classification"] if v["blame"] else "limit exceeded"
            lines.append(f"{c['id']}#{i}: {fmt_ns(v['measured_ns'])} vs limit {fmt_ns(v['limit_ns'])}, "
                         f"thread {v['victim'] or '-'}, cause {cls}")
    return "\n".join(lines) or "no violations"


@server.tool()
def tiktik_get_blame(result_id: str, violation_id: str) -> str:
    """Blame chain for one violation (id from tiktik_list_violations, e.g. brake-latency#0):
    what the thread waited on, who held it, who ran instead, the classified cause and a fix hint."""
    result = _load(result_id)["result"]
    cid, _, idx = violation_id.partition("#")
    c = next((c for c in result["contracts"] if c["id"] == cid), None)
    if c is None or not idx.isdigit() or int(idx) >= len(c["violations"]):
        raise ToolError(f"no violation '{violation_id}'")
    v = c["violations"][int(idx)]
    b = v["blame"] or {}
    slim = {k: b.get(k) for k in ("classification", "confidence", "victim", "wait", "chain",
                                  "holder_ran_ns", "interference", "hints", "late_ns", "blocked_ns") if k in b}
    slim["evidence"] = [{"t_ms": round((e["t_ns"] - v["t0"]) / 1e6, 3), "event": e["event"]}
                        for e in b.get("evidence", [])]
    return v["explanation"] + "\n\n" + json.dumps(slim, indent=1, ensure_ascii=False)


@server.tool()
def tiktik_get_timeline(result_id: str, thread: str, from_ms: float = 0.0, to_ms: Optional[float] = None) -> str:
    """State intervals of matching threads (selector like "brake_ctrl/*") between from_ms and to_ms,
    in ms from capture start. Capped at 60 lines."""
    entry = _load(result_id)
    model = Model.build(read_records(Path(entry["capture"])))
    keys = model.select(thread)
    if not keys:
        raise ToolError(f"selector '{thread}' matched no threads")
    a = model.t0 + int(from_ms * 1e6)
    z = model.t1 if to_ms is None else model.t0 + int(to_ms * 1e6)
    lines = []
    for k in keys:
        for iv in model.overlapping(k, a, z):
            lines.append(f"{(iv.start - model.t0) / 1e6:10.3f} ms  {fmt_ns(iv.length):>9}  {model.name(k)}  "
                         f"{iv.state} prio {iv.prio} cpu {iv.cpu}")
    lines.sort()
    more = f"\n... {len(lines) - _MAX_LINES} more; narrow the window" if len(lines) > _MAX_LINES else ""
    return "\n".join(lines[:_MAX_LINES]) + more if lines else "no intervals in that window"


@server.tool()
def tiktik_list_threads(result_id: str) -> str:
    """Threads in the capture with base priority and CPU share, busiest first (top 40)."""
    rows = sorted(_load(result_id)["result"]["threads"], key=lambda t: -t["cpu_pct"])[:40]
    return "\n".join(f"{t['thread']:<36} prio {t['prio']:>3}  cpu {t['cpu_pct']:6.2f}%" for t in rows)


@server.tool()
def tiktik_build_deploy(config: str = "tiktik.yaml") -> str:
    """Run the build commands from `build:` in tiktik.yaml on the host, then copy the `deploy:` items
    to the target. Returns the tail of the build log."""
    from .target import Target, TargetError

    cfg = _config(config)
    if not cfg.build:
        raise ToolError("tiktik.yaml has no `build:` commands")
    log = []
    for cmd in cfg.build:
        p = subprocess.run(shlex.split(cmd), cwd=ROOT, capture_output=True, text=True, timeout=600)
        log += [f"$ {cmd}"] + (p.stdout + p.stderr).splitlines()[-25:]
        if p.returncode != 0:
            return "BUILD FAILED\n" + "\n".join(log[-_MAX_LINES:])
    try:
        tgt = Target(cfg)
        for item in cfg.deploy:
            tgt.push(item.from_, item.to)
            log.append(f"deployed {item.from_} -> {item.to}")
    except TargetError as exc:
        return "DEPLOY FAILED: " + str(exc) + "\n" + "\n".join(log[-_MAX_LINES:])
    return "BUILD AND DEPLOY OK\n" + "\n".join(log[-_MAX_LINES:])


def main() -> None:
    server.run("stdio")
