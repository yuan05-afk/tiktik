"""Doing things on a target: shared by the CLI and the MCP server."""

from __future__ import annotations

import shlex
import shutil
import time
from pathlib import Path
from typing import Callable, Optional

from .config import Config
from .engine import analyse
from .model import read_records
from .units import fmt_ns

Log = Callable[[str], None]


def _quiet(_: str) -> None:
    pass


class RunError(Exception):
    pass


def run_on_target(cfg: Config, capture_path: Path, bug: Optional[str] = None, log: Log = _quiet) -> dict:
    """Deploy, start the workload, capture a kernel trace, stop the workload, analyse."""
    from .target import Target, TargetError

    if cfg.workload is None:
        raise RunError("tiktik.yaml has no `workload` section")
    try:
        tgt = Target(cfg)
        for item in cfg.deploy:
            log(f"deploy {item.from_} → {item.to}")
            tgt.push(item.from_, item.to)
        if cfg.target.resmgr:
            if tgt.start_server():
                log("serve  /dev/tiktik (QNX resource manager, tiktik-agent serve)")
            else:
                log("serve  /dev/tiktik did not come up; capturing with tiktik-agent capture")
        log(f"start  {cfg.workload.start}")
        env = {**cfg.workload.env, **({"TIKTIK_BUG": bug} if bug else {})}
        prefix = "".join(f"{k}={shlex.quote(v)} " for k, v in env.items())
        tgt.ssh(f"{prefix}{cfg.workload.start} </dev/null >/dev/null 2>&1 &")
        time.sleep(cfg.workload.warmup / 1e9)
        log(f"capture {fmt_ns(cfg.workload.duration)}")
        try:
            via = tgt.capture(cfg.workload.duration, capture_path)
        finally:
            if cfg.workload.stop:
                tgt.ssh(cfg.workload.stop, check=False)
        if via:
            log(f"        {via}")
        result = analyse(read_records(capture_path), cfg, source=f"{tgt.host} (live)")
        if cfg.target.resmgr:
            tgt.post_verdicts(verdict_lines(result))
        return result
    except (TargetError, OSError, ValueError) as exc:
        raise RunError(str(exc)) from exc


def verdict_lines(result: dict) -> list[str]:
    """One line per contract, as `cat /dev/tiktik/status` shows them on the target."""
    contracts = result.get("contracts", [])
    w = max((len(c["id"]) for c in contracts), default=0)
    lines = []
    for c in contracts:
        if c["status"] == "ERROR":
            lines.append(f"{c['status']:<5} {c['id']:<{w}}  {c.get('error') or 'error'}")
        else:
            lines.append(f"{c['status']:<5} {c['id']:<{w}}  {c['measured']:<20} limit {c['limit']}")
    return lines


def doctor_checks(cfg: Optional[Config]) -> list[tuple[bool, str, str]]:
    """(passed, what, hint) for each readiness check, in order."""
    from .target import Target, TargetError

    checks = [
        (shutil.which("qcc") is not None, "qcc on PATH", "run: source ~/qnx800/qnxsdp-env.sh"),
        (shutil.which("ssh") is not None, "ssh on PATH", "install openssh-client"),
    ]
    if cfg is None:
        return checks
    try:
        tgt = Target(cfg)
        checks.append((True, f"target address resolved: {tgt.host}", ""))
        uname = tgt.ssh("uname -a").stdout.strip()
        checks.append(("QNX" in uname, f"target answers: {uname}", "this does not look like a QNX target"))
        checks.append((tgt.ssh("id -u").stdout.strip() == "0", "logged in as root (needed for tracing)",
                       "set target.user: root and enable root ssh on the image"))
        checks.append((tgt.ssh("which tracelogger", check=False).returncode == 0, "tracelogger present on target",
                       "rebuild the image with the tracing utilities"))
        checks.append((tgt.ssh(f"test -x {cfg.target.agent_path}", check=False).returncode == 0,
                       f"agent present at {cfg.target.agent_path}", "build it in agent/ and copy it to the target"))
        if cfg.target.resmgr:
            # Informational: `tiktik run` starts the server after each deploy.
            up = tgt.ssh("test -w /dev/tiktik/ctl", check=False).returncode == 0
            checks.append((True, "resource manager /dev/tiktik " +
                           ("running" if up else "not running yet (tiktik run starts it)"), ""))
    except TargetError as exc:
        checks.append((False, "target reachable", str(exc)))
    return checks
