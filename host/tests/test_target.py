"""Target plumbing without a target: the commands tiktik would run over ssh/scp."""
import subprocess

from conftest import make_config
from tiktik import target as target_mod
from tiktik.config import Config


def _target(monkeypatch, calls):
    def fake_run(cmd, **kwargs):
        calls.append(cmd)
        return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")
    monkeypatch.setattr(target_mod.subprocess, "run", fake_run)
    cfg = Config.model_validate({"version": 1, "target": {"host": "192.0.2.7", "user": "root"},
                                 "contracts": make_config().model_dump()["contracts"]})
    return target_mod.Target(cfg)


STAGE = "/data/tiktik.tiktik-new"


def test_push_copies_each_file_of_a_directory(monkeypatch, tmp_path):
    """Regression (M0): target.py did not even parse, so `tiktik doctor` crashed on import."""
    (tmp_path / "b").write_text("b")
    (tmp_path / "a").write_text("a")
    calls = []
    _target(monkeypatch, calls).push(str(tmp_path), "/data/tiktik/")
    mkdir, scp, move = calls
    assert mkdir[0] == "ssh" and mkdir[-2:] == ["root@192.0.2.7", f"mkdir -p /data/tiktik/ {STAGE}"]
    assert scp[0] == "scp" and scp[-3:] == [str(tmp_path / "a"), str(tmp_path / "b"), f"root@192.0.2.7:{STAGE}/"]
    assert move[-1] == f"mv -f {STAGE}/* /data/tiktik/ && rmdir {STAGE}"


def test_push_does_not_write_into_a_busy_executable(monkeypatch, tmp_path):
    """Regression (M0): right after a run, QNX refused to open the demo binaries for writing
    ('dest open ... Failure'), so every second `tiktik run` failed at deploy. Files are
    uploaded to a staging directory and renamed over the old ones instead."""
    f = tmp_path / "agent"
    f.write_text("x")
    calls = []
    _target(monkeypatch, calls).push(str(f), "/data/tiktik/")
    assert calls[1][-2:] == [str(f), f"root@192.0.2.7:{STAGE}/"]
    assert "mv -f" in calls[2][-1]


def test_push_reports_the_scp_error(monkeypatch, tmp_path):
    def fake_run(cmd, **kwargs):
        if cmd[0] == "scp":
            raise subprocess.CalledProcessError(1, cmd, stderr="scp: dest open \"x\": Failure")
        return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")
    t = _target(monkeypatch, [])
    monkeypatch.setattr(target_mod.subprocess, "run", fake_run)
    try:
        t.push(str(tmp_path), "/data/tiktik/")
    except target_mod.TargetError as exc:
        assert "Failure" in str(exc)
    else:
        raise AssertionError("push did not fail")


def test_keep_with_a_gz_name_saves_a_gzipped_capture(monkeypatch, tmp_path):
    """Regression (session 5): `tiktik run --keep x.ndjson.gz` wrote plain NDJSON to a .gz name,
    then reading it back failed with "Not a gzipped file", so the run ended in an error."""
    line = b"{\"t\": 1, \"kind\": \"meta\"}\n"

    def fake_run(cmd, stdout=None, **kwargs):
        stdout.write(line)
        return subprocess.CompletedProcess(cmd, 0, stdout=None, stderr=b"")

    t = _target(monkeypatch, [])
    monkeypatch.setattr(target_mod.subprocess, "run", fake_run)
    out = tmp_path / "cap.ndjson.gz"
    t.capture(5_000_000_000, out)
    import gzip
    assert gzip.open(out).read() == line
    assert not (tmp_path / "cap.ndjson").exists()
    plain = tmp_path / "cap.ndjson"
    t.capture(5_000_000_000, plain)
    assert plain.read_bytes() == line


def test_capture_goes_through_the_resource_manager_when_it_runs(monkeypatch):
    t = _target(monkeypatch, [])
    cmd = t.capture_command(5000)
    assert cmd.startswith("if [ -w /dev/tiktik/ctl ]; then ")
    assert "echo start 5000 > /dev/tiktik/ctl && cat /dev/tiktik/events" in cmd
    assert "else echo \x27via tiktik-agent capture\x27 >&2; /data/tiktik/tiktik-agent capture --duration 5000; fi" in cmd


def test_resmgr_false_captures_with_the_agent_directly(monkeypatch):
    t = _target(monkeypatch, [])
    t.cfg = t.cfg.model_copy(update={"resmgr": False})
    assert t.capture_command(5000) == "/data/tiktik/tiktik-agent capture --duration 5000"


def test_capture_reports_which_path_ran_and_why_it_failed(monkeypatch, tmp_path):
    import pytest

    def fake_run(cmd, stdout=None, **kwargs):
        return subprocess.CompletedProcess(cmd, 1, stdout=None,
                                           stderr=b"via /dev/tiktik\nsh: echo: write error: Resource busy\n")
    t = _target(monkeypatch, [])
    monkeypatch.setattr(target_mod.subprocess, "run", fake_run)
    with pytest.raises(target_mod.TargetError, match=r"capture failed \(via /dev/tiktik\): sh: echo: write error"):
        t.capture(1_000_000_000, tmp_path / "c.ndjson")


def test_start_server_restarts_the_deployed_agent(monkeypatch):
    calls = []
    assert _target(monkeypatch, calls).start_server() is True
    assert calls[-1][-1] == ("slay -f tiktik-agent >/dev/null 2>&1; /data/tiktik/tiktik-agent serve "
                             "</dev/null >/dev/null 2>&1; test -w /dev/tiktik/ctl")


def test_verdicts_are_posted_after_a_clear(monkeypatch):
    from tiktik.runner import verdict_lines
    calls = []
    t = _target(monkeypatch, calls)
    result = {"contracts": [
        {"id": "brake-latency", "status": "FAIL", "measured": "24.68 ms worst", "limit": "2.00 ms"},
        {"id": "ghost", "status": "ERROR", "error": "no thread matches \x27ghost/*\x27"}]}
    lines = verdict_lines(result)
    assert lines == ["FAIL  brake-latency  24.68 ms worst       limit 2.00 ms",
                     "ERROR ghost          no thread matches \x27ghost/*\x27"]
    t.post_verdicts(lines)
    cmd = calls[-1][-1]
    assert cmd.startswith("test -w /dev/tiktik/ctl && printf %s ")
    assert cmd.endswith(" > /dev/tiktik/ctl")
    import shlex
    payload = shlex.split(cmd)[6]
    assert payload.splitlines() == ["clear", "verdict " + lines[0], "verdict " + lines[1]]
