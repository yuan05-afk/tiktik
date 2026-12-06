"""Language-model access for `explain` and `draft`.

The model never decides a verdict. It only rewrites evidence the engine already derived
(explain) or proposes a contract that the engine then validates and runs (draft). Without
a key, both features fall back to deterministic output.

Configuration (environment):
  TIKTIK_LLM_PROVIDER  anthropic (default) | none
  TIKTIK_LLM_MODEL     default claude-opus-5-5
  TIKTIK_LLM_API_KEY   optional; otherwise the Anthropic SDK's own resolution
                       (ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, `ant auth login` profile)
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Optional, Protocol

DEFAULT_MODEL = "claude-opus-5-5"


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


def _has_credentials() -> bool:
    if any(os.environ.get(v) for v in ("TIKTIK_LLM_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")):
        return True
    return (Path.home() / ".config" / "anthropic").is_dir()  # `ant auth login` profile


def get_llm() -> tuple[Optional[LLM], str]:
    """The configured model, or (None, reason) when AI features are off."""
    provider = os.environ.get("TIKTIK_LLM_PROVIDER", "anthropic").lower()
    if provider in ("none", "off", ""):
        return None, "AI features are off (TIKTIK_LLM_PROVIDER=none)"
    if provider != "anthropic":
        return None, f"unknown TIKTIK_LLM_PROVIDER '{provider}' (supported: anthropic, none)"
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return None, "the anthropic package is not installed (pip install -e 'host[ai]')"
    if not _has_credentials():
        return None, "no API key (set ANTHROPIC_API_KEY or TIKTIK_LLM_API_KEY)"
    model = os.environ.get("TIKTIK_LLM_MODEL", DEFAULT_MODEL)
    return AnthropicLLM(model, os.environ.get("TIKTIK_LLM_API_KEY")), ""
