"""MCP tools on a saved capture: what a coding agent sees."""
import asyncio

import pytest
import yaml

from conftest import DEMO_CONTRACTS
from tiktik import mcp_server as m
from tiktik import sim


@pytest.fixture
def project(tmp_path, monkeypatch):
    monkeypatch.setattr(m, "ROOT", tmp_path)
    monkeypatch.setattr(m, "STORE", tmp_path / ".tiktik")
    (tmp_path / "tiktik.yaml").write_text(yaml.safe_dump({"version": 1, "contracts": DEMO_CONTRACTS}))
    sim.write_ndjson(sim.brake_by_wire("sem-lock", 2 * sim.SEC), tmp_path / "cap.ndjson")
    return tmp_path


def _rid(summary: str) -> str:
    return summary.split()[1].rstrip(":")


def test_check_list_blame_timeline_threads(project):
    out = m.tiktik_check("cap.ndjson")
    assert out.startswith("result r") and ": FAIL" in out and "FAIL brake-latency" in out
    rid = _rid(out)
    viol = m.tiktik_list_violations(rid)
    assert "brake-latency#0" in viol and "unbounded_priority_inversion" in viol
    blame = m.tiktik_get_blame(rid, "brake-latency#0")
    assert "semaphore held by diag_logger/main" in blame and '"classification": "unbounded_priority_inversion"' in blame
    tl = m.tiktik_get_timeline(rid, "brake_ctrl/*", 0, 50)
    assert "brake_ctrl/ctrl_loop" in tl and len(tl.splitlines()) <= m._MAX_LINES + 1
    assert "telemetry/compress" in m.tiktik_list_threads(rid)


def test_tools_refuse_paths_outside_the_project_and_bad_input(project):
    with pytest.raises(m.ToolError):
        m.tiktik_check("../../etc/passwd")
    with pytest.raises(m.ToolError):
        m.tiktik_run(bug="rm -rf /")
    with pytest.raises(m.ToolError):
        m.tiktik_list_violations("../x")
    with pytest.raises(m.ToolError):
        m.tiktik_build_deploy()  # no build: section, so nothing runs


def test_tools_are_registered_and_callable_over_mcp(project):
    async def go():
        names = {t.name for t in await m.server.list_tools()}
        res = await m.server.call_tool("tiktik_check", {"capture": "cap.ndjson"})
        try:
            await m.server.call_tool("tiktik_check", {"capture": "../outside.ndjson"})
            refused = ""
        except Exception as exc:  # the server turns this into an is_error result with the message
            refused = str(exc)
        return names, res, refused
    names, res, refused = asyncio.run(go())
    # Regression: a plain Exception reached the agent as "Error executing tool" with no reason.
    assert "outside the project directory" in refused
    assert {"tiktik_doctor", "tiktik_run", "tiktik_check", "tiktik_list_violations", "tiktik_get_blame",
            "tiktik_get_timeline", "tiktik_list_threads", "tiktik_build_deploy"} <= names
    assert "FAIL brake-latency" in str(res)
