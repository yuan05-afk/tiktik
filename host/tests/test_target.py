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


def test_push_copies_each_file_of_a_directory(monkeypatch, tmp_path):
    """Regression (M0): target.py did not even parse, so `tiktik doctor` crashed on import."""
    (tmp_path / "b").write_text("b")
    (tmp_path / "a").write_text("a")
    calls = []
    _target(monkeypatch, calls).push(str(tmp_path), "/data/tiktik/")
    mkdir, scp = calls
    assert mkdir[0] == "ssh" and mkdir[-2:] == ["root@192.0.2.7", "mkdir -p /data/tiktik/"]
    assert scp[0] == "scp" and scp[-3:] == [str(tmp_path / "a"), str(tmp_path / "b"), "root@192.0.2.7:/data/tiktik/"]


def test_push_of_a_single_file(monkeypatch, tmp_path):
    f = tmp_path / "agent"
    f.write_text("x")
    calls = []
    _target(monkeypatch, calls).push(str(f), "/data/tiktik/")
    assert calls[1][-2:] == [str(f), "root@192.0.2.7:/data/tiktik/"]
