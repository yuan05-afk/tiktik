"""The four demo scenarios must produce their expected verdicts and root causes."""
import json

import pytest
from typer.testing import CliRunner

from tiktik import sim
from tiktik.cli import app
from tiktik.engine import analyse
from tiktik.report import render_html, render_junit

EXPECTED = {
    "none": ("PASS", {}, None),
    "sem-lock": ("FAIL", {"brake-latency", "sensor-period", "no-inversion", "ctrl-blocked"},
                 "unbounded_priority_inversion"),
    "fixed-prio": ("FAIL", {"brake-latency", "sensor-period", "no-inversion", "ctrl-blocked"},
                   "server_without_priority_inheritance"),
    "hog": ("FAIL", {"sensor-period"}, "cpu_starvation_by_higher_priority"),
}


@pytest.mark.parametrize("bug", sim.BUGS)
def test_scenario(bug, captures, demo_config):
    verdict, failing, cls = EXPECTED[bug]
    result = analyse(captures[bug], demo_config)
    assert result["overall"] == verdict
    assert {c["id"] for c in result["contracts"] if c["status"] == "FAIL"} == set(failing)
    for c in result["contracts"]:
        if c["status"] == "FAIL":
            assert c["violations"][0]["blame"]["classification"] == cls


def test_sem_lock_blame_names_the_right_threads(captures, demo_config):
    result = analyse(captures["sem-lock"], demo_config)
    b = next(c for c in result["contracts"] if c["id"] == "ctrl-blocked")["violations"][0]["blame"]
    assert b["victim"]["thread"] == "brake_ctrl/ctrl_loop"
    assert b["chain"][0]["holder"] == "diag_logger/main" and b["chain"][0]["confidence"] == "high"
    assert b["interference"][0]["thread"] == "telemetry/compress"
    assert b["interference"][0]["ran_ns"] > 10 * sim.MS


def test_chain_follows_server_into_its_own_block(captures, demo_config):
    result = analyse(captures["sem-lock"], demo_config)
    b = next(c for c in result["contracts"] if c["id"] == "sensor-period")["violations"][0]["blame"]
    assert [l["holder"] for l in b["chain"]] == ["brake_ctrl/ctrl_loop", "diag_logger/main"]


def test_explanation_only_mentions_threads_from_the_capture(captures, demo_config):
    result = analyse(captures["fixed-prio"], demo_config)
    names = {t["thread"] for t in result["threads"]}
    text = result["contracts"][0]["violations"][0]["explanation"]
    assert "diag_logger/status_srv" in text and "_NTO_CHF_FIXED_PRIORITY" in text
    assert all(tok.strip("().,") in names for tok in text.split() if "/" in tok and "_" in tok)


def test_simulator_is_deterministic():
    assert sim.brake_by_wire("sem-lock", sim.SEC) == sim.brake_by_wire("sem-lock", sim.SEC)


def test_renderers(captures, demo_config):
    result = analyse(captures["sem-lock"], demo_config)
    html = render_html(result)
    assert "__TIKTIK_DATA__" not in html and "http://" not in html.replace("http://www.w3.org/2000/svg", "")
    assert "https://" not in html
    xml = render_junit(result)
    assert 'failures="4"' in xml and "<failure" in xml


def test_cli_exit_codes(tmp_path, captures):
    runner = CliRunner()
    cfg = tmp_path / "tiktik.yaml"
    from pathlib import Path
    cfg.write_text((Path(__file__).parents[1] / "tiktik" / "templates" / "tiktik.yaml").read_text())
    for bug, code in (("none", 0), ("sem-lock", 1)):
        cap = tmp_path / f"{bug}.ndjson.gz"
        sim.write_ndjson(captures[bug], cap)
        out = tmp_path / "r.json"
        res = runner.invoke(app, ["check", str(cap), "-c", str(cfg), "--json", str(out),
                                  "--report", str(tmp_path / "r.html"), "--junit", str(tmp_path / "r.xml")])
        assert res.exit_code == code, res.output
        assert json.loads(out.read_text())["overall"] == ("PASS" if code == 0 else "FAIL")
    bad = tmp_path / "bad.yaml"
    bad.write_text("version: 1\ncontracts:\n  - {id: a, type: latency}\n")
    assert runner.invoke(app, ["check", str(cap), "-c", str(bad)]).exit_code == 2
    assert runner.invoke(app, ["check", str(tmp_path / "missing.ndjson"), "-c", str(cfg)]).exit_code == 2


def test_timeline_lanes_show_the_priority_threads_ran_at(demo_config):
    """Regression (report check, real QNX capture): every timeline lane said "base prio 0",
    because QNX thread-name events carry no priority."""
    from pathlib import Path

    from tiktik.model import read_records
    cap = Path(__file__).resolve().parents[2] / "samples" / "qnx" / "sem-lock.ndjson.gz"
    result = analyse(read_records(cap), demo_config)
    lanes = {ln["thread"]: ln["prio"] for c in result["contracts"] for v in c["violations"]
             if v["timeline"] for ln in v["timeline"]["lanes"]}
    assert lanes["diag_logger/main"] == 10 and lanes["telemetry/compress"] == 20
    assert all(p > 0 for p in lanes.values())
