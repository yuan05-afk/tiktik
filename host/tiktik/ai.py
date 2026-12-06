"""Language-model access for `explain` and `draft`.

The model never decides a verdict. It only rewrites evidence the engine already derived
(explain) or proposes a contract that the engine then validates and runs (draft). Without
a key, both features fall back to deterministic output.

Configuration (environment):
  TIKTIK_LLM_PROVIDER  auto (default) | anthropic | groq | none
                       auto: Anthropic when its credentials are present, else Groq when
                       GROQ_API_KEY is set, else off
  TIKTIK_LLM_MODEL     default claude-opus-5-5 (anthropic) or openai/gpt-oss-120b (groq)
  TIKTIK_LLM_API_KEY   optional; otherwise ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN /
                       `ant auth login` profile (anthropic) or GROQ_API_KEY (groq)
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional, Protocol

DEFAULT_MODEL = "claude-opus-5-5"
GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b"  # production model with strict JSON-schema output
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


class LLMError(Exception):
    """The model call failed or returned something unusable. Callers fall back."""


class LLM(Protocol):
    name: str

    def complete_json(self, system: str, user: str, schema: dict) -> dict:
        """Return an object that matches `schema` (JSON Schema), or raise LLMError."""
        ...


class AnthropicLLM:
    def __init__(self, model: str, api_key: Optional[str] = None):
        import anthropic

        self._anthropic = anthropic
        self._client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.name = model

    def complete_json(self, system: str, user: str, schema: dict) -> dict:
        a = self._anthropic
        try:
            response = self._client.beta.messages.create(
                model=self.name,
                max_tokens=16000,
                system=system,
                messages=[{"role": "user", "content": user}],
                output_config={"effort": "medium", "format": {"type": "json_schema", "schema": schema}},
                # On a policy decline the API retries on a fallback model inside the same call.
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except a.AuthenticationError as exc:
            raise LLMError(f"authentication failed: {exc.message}") from exc
        except a.RateLimitError as exc:
            raise LLMError("rate limited by the model API; try again shortly") from exc
        except a.APIStatusError as exc:
            raise LLMError(f"model API error {exc.status_code}: {exc.message}") from exc
        except a.APIConnectionError as exc:
            raise LLMError("could not reach the model API") from exc
        if response.stop_reason == "refusal":
            raise LLMError("the model declined the request")
        if response.stop_reason == "max_tokens":
            raise LLMError("the model's answer was cut off")
        text = next((b.text for b in response.content if b.type == "text"), None)
        if text is None:
            raise LLMError("the model returned no text")
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise LLMError("the model returned invalid JSON") from exc


class GroqLLM:
    """Groq's OpenAI-compatible chat endpoint with strict JSON-schema output. Standard library only."""

    def __init__(self, model: str, api_key: str, timeout: float = 90.0):
        self.name = model
        self._key = api_key
        self._timeout = timeout

    def complete_json(self, system: str, user: str, schema: dict) -> dict:
        body = {
            "model": self.name,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "response_format": {"type": "json_schema",
                                "json_schema": {"name": "tiktik_output", "strict": True, "schema": schema}},
            "temperature": 0.2,
        }
        data = self._post(json.dumps(body).encode("utf-8"))
        try:
            choice = data["choices"][0]
            text = choice["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise LLMError("the model returned no answer") from exc
        if choice.get("finish_reason") == "length":
            raise LLMError("the model's answer was cut off")
        if not text:
            raise LLMError("the model returned no text")
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise LLMError("the model returned invalid JSON") from exc

    def _post(self, payload: bytes, retries: int = 1) -> dict:
        """POST to Groq. A 429 is retried once after the server's Retry-After (at most 10 s)."""
        req = urllib.request.Request(GROQ_URL, data=payload, method="POST", headers={
            "Authorization": f"Bearer {self._key}", "Content-Type": "application/json", "User-Agent": "tiktik"})
        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 401:
                raise LLMError("authentication failed: check GROQ_API_KEY") from exc
            if exc.code == 429:
                if retries > 0:
                    try:
                        wait = float(exc.headers.get("retry-after", "2")) if exc.headers else 2.0
                    except ValueError:
                        wait = 2.0
                    time.sleep(min(max(wait, 0.0), 10.0))
                    return self._post(payload, retries - 1)
                raise LLMError("rate limited by the model API; try again shortly") from exc
            detail = exc.read().decode("utf-8", "replace")[:300]
            raise LLMError(f"model API error {exc.code}: {detail}") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            raise LLMError("could not reach the model API") from exc
        except json.JSONDecodeError as exc:
            raise LLMError("the model API returned invalid JSON") from exc


def _has_credentials() -> bool:
    if any(os.environ.get(v) for v in ("TIKTIK_LLM_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")):
        return True
    return (Path.home() / ".config" / "anthropic").is_dir()  # `ant auth login` profile


def _anthropic() -> tuple[Optional[LLM], str]:
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return None, "the anthropic package is not installed (pip install -e 'host[ai]')"
    if not _has_credentials():
        return None, "no API key (set ANTHROPIC_API_KEY or TIKTIK_LLM_API_KEY)"
    model = os.environ.get("TIKTIK_LLM_MODEL", DEFAULT_MODEL)
    return AnthropicLLM(model, os.environ.get("TIKTIK_LLM_API_KEY")), ""


def _groq() -> tuple[Optional[LLM], str]:
    key = os.environ.get("TIKTIK_LLM_API_KEY") or os.environ.get("GROQ_API_KEY")
    if not key:
        return None, "no API key (set GROQ_API_KEY or TIKTIK_LLM_API_KEY)"
    return GroqLLM(os.environ.get("TIKTIK_LLM_MODEL", GROQ_DEFAULT_MODEL), key), ""


def get_llm() -> tuple[Optional[LLM], str]:
    """The configured model, or (None, reason) when AI features are off."""
    provider = os.environ.get("TIKTIK_LLM_PROVIDER", "auto").lower()
    if provider in ("none", "off", ""):
        return None, "AI features are off (TIKTIK_LLM_PROVIDER=none)"
    if provider == "anthropic":
        return _anthropic()
    if provider == "groq":
        return _groq()
    if provider != "auto":
        return None, f"unknown TIKTIK_LLM_PROVIDER '{provider}' (supported: auto, anthropic, groq, none)"
    llm, why = _anthropic()
    if llm is not None:
        return llm, ""
    if os.environ.get("GROQ_API_KEY"):
        return _groq()
    if why.startswith("no API key"):
        why = "no API key (set ANTHROPIC_API_KEY or GROQ_API_KEY)"
    return None, why
