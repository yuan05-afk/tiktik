"""explain / draft with a scripted model: the checks around the model, not the model."""
import json

import pytest

from conftest import make_config
from tiktik import draft as draft_mod
from tiktik.ai import LLMError
from tiktik.config import load_config
from tiktik.draft import append_to_file, draft_contract
from tiktik.engine import analyse
from tiktik.explain import check_grounded, explain_result, facts_for, failure_groups
from tiktik.model import Model


class FakeLLM:
    name = "fake-model"

    def __init__(self, *answers):
        self.answers = list(answers)
        self.prompts = []

    def complete_json(self, system, user, schema):
        self.prompts.append(user)
        a = self.answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return a


@pytest.fixture
def sem_lock(captures, demo_config):
    return analyse(captures["sem-lock"], demo_config)


def _grounded_answer(result):
    contracts, v = failure_groups(result)[0]
    f = facts_for(result, contracts, v)
    holder = f["chain"][0]["holder"]
    top = f["interference"][0]
    return {
        "headline": f"{f['victim']['thread']} waited {f['wait']['lasted']} on a semaphore held by {holder}.",
        "what_happened": f"{top['thread']} (prio {top['prio']}) ran for {top['ran']} while the holder waited for the CPU.",
        "why": "A semaphore has no owner, so QNX cannot raise the holder's priority (no lock/unlock ownership).",
        "fix": "Use a pthread mutex; QNX mutexes inherit priority by default.",
        "verify": "Run tiktik run again; no-inversion should report 0 ns.",
    }


def test_grounded_answer_is_accepted(sem_lock):
    llm = FakeLLM(_grounded_answer(sem_lock))
    e = explain_result(sem_lock, llm)[0]
    assert e.ai is not None and e.model == "fake-model" and not e.notice
    assert e.classification == "unbounded_priority_inversion"
    assert "brake-latency" in e.contract_ids and len(e.contract_ids) > 1  # one explanation per root cause


def test_invented_number_is_retried_then_falls_back(sem_lock):
    bad = dict(_grounded_answer(sem_lock), why="The holder needed 12.5 ms more than the 3 tries allowed by 17 retries.")
    llm = FakeLLM(bad, bad)
    e = explain_result(sem_lock, llm)[0]
    assert e.ai is None and "evidence check" in e.notice
    assert "12.5 ms" in llm.prompts[1] and "rejected" in llm.prompts[1]  # the retry names the problem
    assert e.deterministic.startswith("brake_ctrl/ctrl_loop")


def test_retry_can_recover(sem_lock):
    good = _grounded_answer(sem_lock)
    llm = FakeLLM(dict(good, fix="Raise it to 99 priority."), good)
    assert explain_result(sem_lock, llm)[0].ai == good


def test_invented_thread_of_a_real_process_is_rejected(sem_lock):
    contracts, v = failure_groups(sem_lock)[0]
    facts = facts_for(sem_lock, contracts, v)
    procs = {t["thread"].split("/")[0] for t in sem_lock["threads"]}
    assert check_grounded("telemetry/uploader ran.", facts, procs) == ["thread 'telemetry/uploader' is not in the trace evidence"]
    assert check_grounded("Use lock/unlock pairs on QNX 8.0.", facts, procs) == []
    # A thread name at the end of a sentence is still that thread.
    assert check_grounded("It waited on a semaphore held by diag_logger/main.", facts, procs) == []


def test_model_error_and_no_model_fall_back(sem_lock):
    e = explain_result(sem_lock, FakeLLM(LLMError("rate limited")))[0]
    assert e.ai is None and "rate limited" in e.notice
    e = explain_result(sem_lock, None, "no API key")[0]
    assert e.ai is None and e.notice == "no API key" and e.deterministic


def test_nothing_to_explain_on_a_pass(captures, demo_config):
    assert explain_result(analyse(captures["none"], demo_config), FakeLLM()) == []


# --- draft -------------------------------------------------------------------------------

REQ = "The controller must never be blocked for more than 2 ms."
GOOD = {"yaml": "id: ctrl-never-blocked\ndescription: x\ntype: max_blocked\nthread: brake_ctrl/ctrl_loop\nmax: 2ms",
        "assumptions": ["controller means brake_ctrl/ctrl_loop"]}


def test_draft_is_validated_and_run_on_the_capture(captures):
    model = Model.build(captures["sem-lock"])
    d = draft_contract(REQ, FakeLLM(GOOD), model)
    assert d.ok and d.contract["id"] == "ctrl-never-blocked"
    assert d.verdict["status"] == "FAIL" and d.verdict["violations"] > 0  # the seeded bug breaks it
    assert "brake_ctrl/ctrl_loop" in json.dumps(draft_mod.capture_summary(model))


def test_draft_selector_that_matches_nothing_is_retried(captures):
    wrong = dict(GOOD, yaml=GOOD["yaml"].replace("brake_ctrl/ctrl_loop", "controller/main"))
    llm = FakeLLM(wrong, GOOD)
    d = draft_contract(REQ, llm, Model.build(captures["none"]))
    assert d.ok and d.attempts == 2
    assert "matched no threads" in llm.prompts[1]


def test_draft_gives_up_after_one_retry_and_rejects_taken_ids(captures, demo_config):
    taken = dict(GOOD, yaml=GOOD["yaml"].replace("ctrl-never-blocked", "ctrl-blocked"))
    d = draft_contract(REQ, FakeLLM(taken, {"yaml": "- not: [valid", "assumptions": []}), existing=demo_config)
    assert not d.ok and d.attempts == 2 and "YAML" in d.error


def test_append_adds_the_contract_and_keeps_the_file_valid(tmp_path):
    p = tmp_path / "tiktik.yaml"
    p.write_text("version: 1\ncontracts:\n  - {id: a, type: period, thread: x/y, every: 5ms, jitter: 1ms}\n")
    draft_ok = draft_contract(REQ, FakeLLM(GOOD))
    append_to_file(p, draft_ok.contract)
    assert [c.id for c in load_config(p).contracts] == ["a", "ctrl-never-blocked"]


def test_append_restores_the_file_when_contracts_is_not_last(tmp_path):
    p = tmp_path / "tiktik.yaml"
    original = "version: 1\ncontracts: []\ntarget: {name: t}\n"
    p.write_text(original)
    with pytest.raises(Exception):
        append_to_file(p, draft_contract(REQ, FakeLLM(GOOD)).contract)
    assert p.read_text() == original


def test_config_accepts_build_commands():
    cfg = make_config()
    assert cfg.build == []


def test_cli_hints_keep_their_square_brackets(monkeypatch, tmp_path):
    # Regression: rich read "[ai]" in "pip install -e host[ai]" as markup and printed host.
    from typer.testing import CliRunner

    from tiktik import ai
    from tiktik.cli import app

    monkeypatch.setattr(ai, "get_llm", lambda: (None, "the anthropic package is not installed (pip install -e host[ai])"))
    res = CliRunner().invoke(app, ["draft", "anything", "-c", str(tmp_path / "none.yaml")])
    assert res.exit_code == 2
    assert "host[ai]" in res.output


def test_a_duration_matches_evidence_by_value_not_by_spelling():
    # Live run on hog: the model wrote "6 ms" for a limit the evidence spells "6.00 ms".
    facts = {"this_violation": {"limit": "6.00 ms", "measured": "39.03 ms"}, "wait": {"lasted": "270 µs"}}
    assert check_grounded("It must wake within 6 ms.", facts, set()) == []
    assert check_grounded("It waited 270 us.", facts, set()) == []
    assert check_grounded("It waited 0.27 ms.", facts, set()) == []  # same value, other unit
    # A different value is still an invented number, rounding included.
    assert check_grounded("It took 39 ms.", facts, set()) == ["\x2739 ms\x27 is not in the trace evidence"]
    assert check_grounded("It must wake within 7 ms.", facts, set()) == ["\x277 ms\x27 is not in the trace evidence"]


def test_an_invented_qnx_api_is_rejected():
    # Live run on sem-lock: gpt-oss-120b suggested "MutexCreate", which QNX 8.0 does not have.
    assert check_grounded("Use MutexCreate to make the lock.", {}, set()) == ["\x27MutexCreate\x27 is not a QNX 8.0 API Tiktik knows"]
    ok = ("Use pthread_mutexattr_setprotocol with PTHREAD_PRIO_INHERIT, or raise it with "
          "pthread_setschedprio; a server channel can drop _NTO_CHF_FIXED_PRIORITY. MsgReply ends the wait.")
    assert check_grounded(ok, {}, set()) == []


def test_a_call_with_the_wrong_argument_count_is_rejected():
    # Live run (session 5): an accepted answer wrote "ChannelCreate(0, ...)" (it takes one
    # argument) and the made-up constant "SYNC_MUTEX". Both pass the name check alone.
    got = check_grounded("Create it with ChannelCreate(0, ...) and lock with SYNC_MUTEX.", {}, set())
    assert got == ["\x27SYNC_MUTEX\x27 is not a QNX 8.0 API Tiktik knows",
                   "ChannelCreate takes 1 argument in QNX 8.0, not 2"]
    assert check_grounded("Call pthread_mutex_lock(&m, 1).", {}, set()) == [
        "pthread_mutex_lock takes 1 argument in QNX 8.0, not 2"]
    assert check_grounded("Call pthread_setschedprio(t).", {}, set()) == [
        "pthread_setschedprio takes 2 arguments in QNX 8.0, not 1"]


def test_correct_calls_and_shorthand_are_accepted():
    ok = ("ChannelCreate(0); pthread_mutexattr_setprotocol(&attr, PTHREAD_PRIO_INHERIT); "
          "MsgSend(coid, ...); pthread_mutex_lock() and sem_wait(...); "
          "pthread_setschedprio(pthread_self(), prio); trace_logf(code, \"%s\", name, 3); "
          "clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &next, NULL); sched_yield().")
    assert check_grounded(ok, {}, set()) == []


def test_a_constant_quoted_in_the_evidence_is_not_an_invented_api():
    facts = {"holder_state": "SYNC_SEM_WAIT"}
    assert check_grounded("The holder sat in SYNC_SEM_WAIT.", facts, set()) == []
