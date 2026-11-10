"""Command-line interface."""

from __future__ import annotations

import json
import shlex
import shutil
import tempfile
import time
from pathlib import Path
from typing import Optional

import typer
from pydantic import ValidationError
from rich.console import Console

from . import __version__, sim
from .config import Config, json_schema, load_config
from .engine import analyse
from .model import read_records
from .report import render_html, render_junit
from .units import fmt_ns, parse_duration

app = typer.Typer(add_completion=False, no_args_is_help=True,
                  help="Tiktik: timing contracts for QNX 8.0. Unit tests for deadlines.")
console = Console(highlight=False)

EXIT = {"PASS": 0, "FAIL": 1, "ERROR": 2, "INCONCLUSIVE": 2}
_STYLE = {"PASS": ("✓", "green"), "FAIL": ("✗", "red"), "ERROR": ("!", "yellow"), "INCONCLUSIVE": ("?", "yellow")}

ConfigOpt = typer.Option("tiktik.yaml", "--config", "-c", help="Contract file.")
ReportOpt = typer.Option(None, "--report", help="Write a self-contained HTML report here.")
JsonOpt = typer.Option(None, "--json", help="Write the machine-readable result here.")
JunitOpt = typer.Option(None, "--junit", help="Write JUnit XML here.")


def _load(path: Path) -> Config:
    try:
        return load_config(path)
    except FileNotFoundError:
        console.print(f"[red]error:[/] no contract file at {path}. Run `tiktik init` to create one.")
    except ValidationError as exc:
        console.print(f"[red]error:[/] {path} is not valid:")
        for err in exc.errors():
            loc = ".".join(str(p) for p in err["loc"])
            console.print(f"  {loc}: {err['msg']}")
    except Exception as exc:  # yaml syntax errors and the like
        console.print(f"[red]error:[/] could not read {path}: {exc}")
    raise typer.Exit(2)


def _finish(result: dict, report: Optional[Path], json_out: Optional[Path], junit: Optional[Path]) -> None:
    _print(result)
    if json_out:
        json_out.write_text(json.dumps(result, indent=1), encoding="utf-8")
    if junit:
        junit.write_text(render_junit(result), encoding="utf-8")
    if report:
        report.write_text(render_html(result), encoding="utf-8")
        console.print(f"report: {report}")
    raise typer.Exit(EXIT[result["overall"]])


def _print(result: dict) -> None:
    m = result["meta"]
    kind = "simulated" if m["source"] == "simulator" else "virtual" if m["virtual"] else "hardware"
    console.print(f"[bold]tiktik[/] · target {m['target']} ({m['os']} {m['release']}, {m['machine']}, {kind}) · "
                  f"{fmt_ns(m['capture_ns'])} capture · {m['events']:,} events · {m['dropped']} dropped\n")
    width = max(len(c["id"]) for c in result["contracts"])
    for c in result["contracts"]:
        icon, colour = _STYLE[c["status"]]
        if c["status"] == "ERROR":
            detail = c["error"]
        else:
            detail = f"{c['measured']:<22} limit {c['limit']}"
            if c["status"] == "FAIL":
                detail += f"   ({c['n_violations']} of {c['samples']} samples)"
            elif c["status"] == "INCONCLUSIVE":
                detail += f"   {c['error']}"
        console.print(f" [{colour}]{icon}[/] {c['id']:<{width}}  {detail}")
    console.print()
    causes: dict[tuple, list] = {}
    for c in result["contracts"]:
        if c["status"] != "FAIL" or not c["violations"]:
            continue
        v = c["violations"][0]
        b = v["blame"]
        root = (b["classification"], b["chain"][-1]["holder"] if b["chain"] else None,
                b["interference"][0]["thread"] if b["interference"] else None) if b else (c["id"],)
        causes.setdefault(root, []).append((c, v))
    for group in causes.values():
        c, v = group[0]
        title = v["blame"]["classification"].replace("_", " ") if v["blame"] else "limit exceeded"
        console.print(f"[red]✗[/] [bold]{c['id']}[/] — {title}")
        if v["explanation"]:
            console.print(f"  {v['explanation']}")
        if len(group) > 1:
            console.print(f"  [dim]Same root cause: {', '.join(g[0]['id'] for g in group[1:])}[/]")
        console.print()
    counts = {s: sum(c["status"] == s for c in result["contracts"]) for s in _STYLE}
    summary = ", ".join(f"{n} {s.lower()}" for s, n in counts.items() if n)
    if m["virtual"]:
        summary += " · durations are indicative on a virtual target"
    console.print(summary)


@app.command()
def check(capture: Path = typer.Argument(..., help="Saved capture (.ndjson or .ndjson.gz)."),
          config: Path = ConfigOpt, report: Optional[Path] = ReportOpt,
          json_out: Optional[Path] = JsonOpt, junit: Optional[Path] = JunitOpt) -> None:
    """Check a saved capture against the contracts. Needs no target and no QNX install."""
    cfg = _load(config)
    try:
        result = analyse(read_records(capture), cfg, source=str(capture))
    except (OSError, ValueError) as exc:
        console.print(f"[red]error:[/] {exc}")
        raise typer.Exit(2)
    _finish(result, report, json_out, junit)


@app.command()
def run(config: Path = ConfigOpt, report: Optional[Path] = typer.Option(Path("tiktik-report.html"), "--report"),
        json_out: Optional[Path] = JsonOpt, junit: Optional[Path] = JunitOpt,
        keep: Optional[Path] = typer.Option(None, "--keep", help="Save the raw capture here."),
        bug: Optional[str] = typer.Option(None, "--bug", help="Demo only: sets TIKTIK_BUG for the workload.")) -> None:
    """Deploy, run the workload on the target, capture a kernel trace, and check the contracts."""
    from .target import Target, TargetError

    cfg = _load(config)
    if cfg.workload is None:
        console.print("[red]error:[/] tiktik.yaml has no `workload` section")
        raise typer.Exit(2)
    capture_path = keep or Path(tempfile.mkstemp(suffix=".ndjson")[1])
    try:
        tgt = Target(cfg)
        for item in cfg.deploy:
            console.print(f"deploy {item.from_} → {item.to}")
            tgt.push(item.from_, item.to)
        console.print(f"start  {cfg.workload.start}")
        env = {**cfg.workload.env, **({"TIKTIK_BUG": bug} if bug else {})}
        prefix = "".join(f"{k}={shlex.quote(v)} " for k, v in env.items())
        tgt.ssh(f"{prefix}{cfg.workload.start} </dev/null >/dev/null 2>&1 &")
        time.sleep(cfg.workload.warmup / 1e9)
        console.print(f"capture {fmt_ns(cfg.workload.duration)}")
        try:
            tgt.capture(cfg.workload.duration, capture_path)
        finally:
            if cfg.workload.stop:
                tgt.ssh(cfg.workload.stop, check=False)
        result = analyse(read_records(capture_path), cfg, source=f"{tgt.host} (live)")
    except (TargetError, OSError, ValueError) as exc:
        console.print(f"[red]error:[/] {exc}")
        raise typer.Exit(2)
    _finish(result, report, json_out, junit)


@app.command()
def doctor(config: Path = ConfigOpt) -> None:
    """Check that the host and target are ready."""
    from .target import Target, TargetError

    ok = True

    def line(passed: bool, what: str, hint: str = "") -> None:
        nonlocal ok
        ok &= passed
        console.print(f" [{'green' if passed else 'red'}]{'✓' if passed else '✗'}[/] {what}"
                      + (f"\n     → {hint}" if hint and not passed else ""))

    line(shutil.which("qcc") is not None, "qcc on PATH", "run: source ~/qnx800/qnxsdp-env.sh")
    line(shutil.which("ssh") is not None, "ssh on PATH", "install openssh-client")
    cfg = _load(config)
    try:
        tgt = Target(cfg)
        line(True, f"target address resolved: {tgt.host}")
        uname = tgt.ssh("uname -a").stdout.strip()
        line("QNX" in uname, f"target answers: {uname}", "this does not look like a QNX target")
        line(tgt.ssh("id -u").stdout.strip() == "0", "logged in as root (needed for tracing)",
             "set target.user: root and enable root ssh on the image")
        line(tgt.ssh("which tracelogger", check=False).returncode == 0, "tracelogger present on target",
             "rebuild the image with the tracing utilities")
        line(tgt.ssh(f"test -x {cfg.target.agent_path}", check=False).returncode == 0,
             f"agent present at {cfg.target.agent_path}", "build it in agent/ and copy it to the target")
    except TargetError as exc:
        line(False, "target reachable", str(exc))
    raise typer.Exit(0 if ok else 2)


@app.command()
def simulate(out: Path = typer.Option(..., "--out", "-o", help="Where to write the capture."),
             bug: str = typer.Option("none", help=f"One of: {', '.join(sim.BUGS)}."),
             duration: str = typer.Option("5s"), seed: int = 7) -> None:
    """Write a SIMULATED capture of the brake-by-wire demo. Not QNX; for trying the tool and for tests."""
    try:
        records = sim.brake_by_wire(bug, parse_duration(duration), seed)
    except ValueError as exc:
        console.print(f"[red]error:[/] {exc}")
        raise typer.Exit(2)
    sim.write_ndjson(records, out)
    console.print(f"wrote {len(records):,} records to {out} (simulated, not from a QNX target)")


@app.command()
def report(result: Path = typer.Argument(..., help="Result JSON written by --json."),
           out: Path = typer.Option(Path("tiktik-report.html"), "--out", "-o")) -> None:
    """Regenerate the HTML report from a saved result."""
    out.write_text(render_html(json.loads(result.read_text(encoding="utf-8"))), encoding="utf-8")
    console.print(f"report: {out}")


@app.command()
def init(force: bool = typer.Option(False, "--force")) -> None:
    """Create a starter tiktik.yaml in the current directory."""
    dst = Path("tiktik.yaml")
    if dst.exists() and not force:
        console.print("[red]error:[/] tiktik.yaml already exists (use --force to overwrite)")
        raise typer.Exit(2)
    dst.write_text((Path(__file__).parent / "templates" / "tiktik.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    console.print("created tiktik.yaml")


@app.command()
def schema() -> None:
    """Print the JSON Schema for tiktik.yaml."""
    print(json.dumps(json_schema(), indent=2))


@app.command()
def version() -> None:
    """Print the version."""
    print(__version__)


if __name__ == "__main__":
    app()
