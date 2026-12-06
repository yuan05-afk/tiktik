"""Groq provider: request shape, answer parsing, error mapping and provider choice (no network)."""
import io
import json
import urllib.error

import pytest

from tiktik import ai
from tiktik.ai import GroqLLM, LLMError, get_llm

SCHEMA = {"type": "object", "properties": {"a": {"type": "string"}}, "required": ["a"], "additionalProperties": False}


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _answer(content, finish="stop"):
    return FakeResponse(json.dumps({"choices": [{"message": {"content": content}, "finish_reason": finish}]}).encode())


def test_request_uses_strict_json_schema_and_parses_the_answer(monkeypatch):
    seen = {}

    def fake_urlopen(req, timeout):
        seen["url"], seen["auth"] = req.full_url, req.get_header("Authorization")
        seen["body"] = json.loads(req.data)
        return _answer(json.dumps({"a": "ok"}))

    monkeypatch.setattr(ai.urllib.request, "urlopen", fake_urlopen)
    assert GroqLLM("openai/gpt-oss-120b", "k").complete_json("sys", "user", SCHEMA) == {"a": "ok"}
    assert seen["url"] == "https://api.groq.com/openai/v1/chat/completions" and seen["auth"] == "Bearer k"
    rf = seen["body"]["response_format"]
    assert rf["type"] == "json_schema" and rf["json_schema"]["strict"] is True and rf["json_schema"]["schema"] == SCHEMA
    assert [m["role"] for m in seen["body"]["messages"]] == ["system", "user"]


@pytest.mark.parametrize("code,message", [(401, "authentication failed"), (429, "rate limited"), (500, "model API error 500")])
def test_http_errors_become_llm_errors(monkeypatch, code, message):
    monkeypatch.setattr(ai.time, "sleep", lambda s: None)
    def fake_urlopen(req, timeout):
        raise urllib.error.HTTPError(req.full_url, code, "x", {}, io.BytesIO(b"{}"))

    monkeypatch.setattr(ai.urllib.request, "urlopen", fake_urlopen)
    with pytest.raises(LLMError, match=message):
        GroqLLM("m", "k").complete_json("s", "u", SCHEMA)


def test_cut_off_and_non_json_answers_are_rejected(monkeypatch):
    monkeypatch.setattr(ai.urllib.request, "urlopen", lambda req, timeout: _answer("{\"a\":", "length"))
    with pytest.raises(LLMError, match="cut off"):
        GroqLLM("m", "k").complete_json("s", "u", SCHEMA)
    monkeypatch.setattr(ai.urllib.request, "urlopen", lambda req, timeout: _answer("not json"))
    with pytest.raises(LLMError, match="invalid JSON"):
        GroqLLM("m", "k").complete_json("s", "u", SCHEMA)


def test_auto_picks_groq_when_only_a_groq_key_is_set(monkeypatch):
    for v in ("TIKTIK_LLM_PROVIDER", "TIKTIK_LLM_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "TIKTIK_LLM_MODEL"):
        monkeypatch.delenv(v, raising=False)
    monkeypatch.setattr(ai, "_has_credentials", lambda: False)
    monkeypatch.setenv("GROQ_API_KEY", "k")
    llm, why = get_llm()
    assert isinstance(llm, GroqLLM) and llm.name == "openai/gpt-oss-120b" and why == ""
    monkeypatch.delenv("GROQ_API_KEY")
    llm, why = get_llm()
    assert llm is None and "GROQ_API_KEY" in why


def test_a_rate_limit_is_retried_once_after_retry_after(monkeypatch):
    calls, slept = [], []

    def fake_urlopen(req, timeout):
        calls.append(1)
        if len(calls) == 1:
            raise urllib.error.HTTPError(req.full_url, 429, "x", {"retry-after": "3"}, io.BytesIO(b"{}"))
        return _answer(json.dumps({"a": "ok"}))

    monkeypatch.setattr(ai.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(ai.time, "sleep", slept.append)
    assert GroqLLM("m", "k").complete_json("s", "u", SCHEMA) == {"a": "ok"}
    assert len(calls) == 2 and slept == [3.0]
