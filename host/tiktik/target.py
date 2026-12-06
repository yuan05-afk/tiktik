"""Talking to a QNX target over ssh.

Exercised against a QNX 8.0 QEMU x86_64 target (tiktik doctor, tiktik run).
"""

from __future__ import annotations

import gzip
import os
import shlex
import shutil
import subprocess
from pathlib import Path

from .config import Config

RESMGR = "/dev/tiktik"
_SSH_OPTS = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=5", "-o", "StrictHostKeyChecking=accept-new"]


class TargetError(RuntimeError):
    pass


class Target:
    def __init__(self, config: Config) -> None:
        self.cfg = config.target
        self.host = self._resolve_host()
        self.dest = f"{self.cfg.user}@{self.host}"

    def _resolve_host(self) -> str:
        if self.cfg.host != "auto":
            return self.cfg.host
        if not self.cfg.image_dir:
            raise TargetError("target.host is 'auto' but target.image_dir is not set")
        image_dir = Path(os.path.expanduser(self.cfg.image_dir))
        try:
            out = subprocess.run(["mkqnximage", "--getip"], cwd=image_dir, capture_output=True,
                                 text=True, timeout=15, check=True).stdout.strip()
        except FileNotFoundError as exc:
            raise TargetError("mkqnximage not found: source qnxsdp-env.sh first") from exc
        except subprocess.SubprocessError as exc:
            raise TargetError(f"could not get the target IP from {image_dir}: {exc}") from exc
        if not out:
            raise TargetError("mkqnximage --getip returned nothing: is the image running?")
        return out.split()[-1]

    def ssh(self, command: str, timeout: float = 30, check: bool = True) -> subprocess.CompletedProcess:
        try:
            proc = subprocess.run(["ssh", *_SSH_OPTS, self.dest, command],
                                  capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired as exc:
            raise TargetError(f"ssh timed out after {timeout}s: {command}") from exc
        if check and proc.returncode != 0:
            raise TargetError(f"`{command}` failed on target ({proc.returncode}): {proc.stderr.strip()}")
        return proc

    def push(self, src: str, dst: str) -> None:
        """Copy a file, or every file in a directory, to `dst` on the target.

        Files go to a staging directory first and are then renamed over the old ones.
        Right after a run, QNX refused to open the demo binaries for writing, so copying
        straight over them failed; a rename never opens the old file.
        """
        stage = dst.rstrip("/") + ".tiktik-new"
        self.ssh(f"mkdir -p {shlex.quote(dst)} {shlex.quote(stage)}")
        sources = [str(p) for p in sorted(Path(src).glob("*"))] or [src]
        try:
            subprocess.run(["scp", "-r", *_SSH_OPTS, *sources, f"{self.dest}:{stage}/"],
                           capture_output=True, text=True, timeout=120, check=True)
        except subprocess.CalledProcessError as exc:
            raise TargetError(f"scp {src} -> {dst} failed: {(exc.stderr or '').strip() or exc}") from exc
        except subprocess.SubprocessError as exc:
            raise TargetError(f"scp {src} -> {dst} failed: {exc}") from exc
        self.ssh(f"mv -f {shlex.quote(stage)}/* {shlex.quote(dst)} && rmdir {shlex.quote(stage)}")

    def start_server(self) -> bool:
        """(Re)start `tiktik-agent serve`, the /dev/tiktik resource manager, so it runs the
        agent just deployed. True if /dev/tiktik/ctl is there afterwards."""
        agent = shlex.quote(self.cfg.agent_path)
        name = shlex.quote(Path(self.cfg.agent_path).name)
        proc = self.ssh(f"slay -f {name} >/dev/null 2>&1; {agent} serve </dev/null >/dev/null 2>&1; "
                        f"test -w {RESMGR}/ctl", check=False)
        return proc.returncode == 0

    def post_verdicts(self, lines: list[str]) -> None:
        """Show the host's verdicts in /dev/tiktik/status. Best effort: no server, no error."""
        body = "".join(f"verdict {line}\n" for line in lines)
        self.ssh(f"test -w {RESMGR}/ctl && printf %s {shlex.quote('clear' + chr(10) + body)} > {RESMGR}/ctl",
                 check=False)

    def capture_command(self, ms: int) -> str:
        """Capture through the resource manager when it runs, else with the agent directly.
        Says on stderr which path ran; both print the same NDJSON on stdout."""
        direct = f"{shlex.quote(self.cfg.agent_path)} capture --duration {ms}"
        if not self.cfg.resmgr:
            return direct
        return (f"if [ -w {RESMGR}/ctl ]; then echo 'via {RESMGR}' >&2; "
                f"echo start {ms} > {RESMGR}/ctl && cat {RESMGR}/events; "
                f"else echo 'via tiktik-agent capture' >&2; {direct}; fi")

    def capture(self, duration_ns: int, out_path: Path) -> str:
        """Capture to `out_path`; returns how ("via /dev/tiktik" or "via tiktik-agent capture")."""
        ms = max(1, duration_ns // 1_000_000)
        cmd = self.capture_command(ms)
        # The agent streams plain NDJSON. A .gz name is compressed afterwards, because
        # readers choose gzip by the suffix (read_records).
        gz = out_path.suffix == ".gz"
        raw = out_path.with_suffix("") if gz else out_path
        try:
            with open(raw, "wb") as fh:
                proc = subprocess.run(["ssh", *_SSH_OPTS, self.dest, cmd], stdout=fh,
                                      stderr=subprocess.PIPE, timeout=ms / 1000 + 60)
        except subprocess.TimeoutExpired as exc:
            raise TargetError("capture timed out") from exc
        err = proc.stderr.decode(errors="replace").strip() if proc.stderr else ""
        via = next((ln for ln in err.splitlines() if ln.startswith("via ")), "")
        if proc.returncode != 0:
            detail = "\n".join(ln for ln in err.splitlines() if not ln.startswith("via ")) or "no message"
            raise TargetError(f"capture failed ({via}): {detail}" if via else f"capture failed: {detail}")
        if gz:
            with open(raw, "rb") as src, gzip.open(out_path, "wb") as dst:
                shutil.copyfileobj(src, dst)
            raw.unlink()
        return via
