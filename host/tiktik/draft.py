"""`tiktik draft`: turn a requirement written in English into a contract.

The model proposes YAML. Tiktik then decides whether it is usable: it must pass the
contract schema, use a new id, and (when a capture is given) evaluate against that capture
without an error, so every thread and mark it names exists. One retry with the exact error,
then the error is shown. A drafted contract is never written anywhere silently.
"""

from __future__ import annotations

import json
from collections import Counter
from dataclasses import dataclass, field
from typing import Optional

import yaml
from pydantic import ValidationError

from .ai import LLM, LLMError
from .config import Config
from .contracts import evaluate
from .model import Model

SCHEMA = {
    "type": "object",
    "properties": {
        "yaml": {"type": "string", "description": "One contract as a YAML mapping (not a list), no surrounding text."},
        "assumptions": {"type": "array", "items": {"type": "string"},
                        "description": "Choices you made that the requirement did not state."},
    },
    "required": ["yaml", "assumptions"],
    "additionalProperties": False,
}

SYSTEM = """You turn a timing requirement for a QNX 8.0 system into one Tiktik contract (YAML).

Contract types (durations need a unit: ns, us, ms, s):
- latency: time from one event to the next matching event.
    {id, description, type: latency, from: {mark: NAME} | {thread_state: {thread: SEL, state: STATE}}, to: <same>, max: 2ms}
- period: a thread must wake every `every` within ± `jitter`.
    {id, description, type: period, thread: SEL, every: 5ms, jitter: 500us}
- max_blocked: no single blocked interval longer than `max`. states default to [MUTEX, SEM, CONDVAR, SEND, REPLY].
    {id, description, type: max_blocked, thread: SEL, states: [MUTEX, SEM], max: 1ms}
- no_priority_inversion: while the thread is blocked, lower-priority work may not run in its place for longer than `max`.
    {id, description, type: no_priority_inversion, thread: SEL, max: 200us}
- cpu_budget: the thread may use at most max_percent of any `window`.
    {id, description, type: cpu_budget, thread: SEL, max_percent: 40, window: 100ms}

SEL is "process/thread" and may use * wildcards (e.g. "brake_ctrl/*"). Use only thread and mark names from the capture summary in the user message; if the requirement names something that is not there, use a capture name only when it plainly refers to the same thing (e.g. "pedal sensor" -> "pedal_sensor/sample") and say so in assumptions. Never substitute an unrelated thread: keep the requirement's own name as the selector so Tiktik can report that it is missing. Use a short kebab-case id that is not already taken. Keep the requirement's numbers; do not invent stricter or looser limits. A period with no stated tolerance gets a jitter of 10% of the period; say so in assumptions."""


@dataclass
class Draft:
    ok: bool
    yaml_text: str = ""
    contract: Optional[dict] = None
    assumptions: list[str] = field(default_factory=list)
    verdict: Optional[dict] = None  # how the new contract fares on the capture
    error: str = ""
    attempts: int = 0
    model: str = ""


def capture_summary(model: Model) -> dict:
    span = max(1, model.t1 - model.t0)
    threads = []
    for key, info in sorted(model.threads.items()):
        ran = sum(iv.length for iv in model.intervals.get(key, []) if iv.state == "RUNNING")
        if ran or model.marks and any(m.key == key for m in model.marks):
            threads.append({"thread": info.name, "prio": info.prio, "cpu_pct": round(100 * ran / span, 1)})
    marks = Counter(m.name for m in model.marks)
    return {"threads": threads[:80], "marks": [{"name": n, "count": c} for n, c in marks.most_common(50)]}


def validate(text: str, existing: Optional[Config], model: Optional[Model]) -> tuple[Optional[dict], Optional[dict], str]:
    """(contract, verdict, error). Error is empty when the contract is usable."""
    try:
        raw = yaml.safe_load(text)
    except yaml.YAMLError as exc:
        return None, None, f"not valid YAML: {exc}"
    if isinstance(raw, list) and len(raw) == 1:
        raw = raw[0]
    if not isinstance(raw, dict):
        return None, None, "expected one contract as a YAML mapping"
    try:
        cfg = Config.model_validate({"version": 1, "contracts": [raw]})
    except ValidationError as exc:
        errs = "; ".join(f"{'.'.join(str(p) for p in e['loc'][2:]) or 'contract'}: {e['msg']}" for e in exc.errors())
        return None, None, f"not a valid contract: {errs}"
    if existing is not None and raw.get("id") in {c.id for c in existing.contracts}:
        return None, None, f"id '{raw['id']}' is already used in the contract file"
    verdict = None
    if model is not None:
        r = evaluate(model, cfg)[0]
        if r.status == "ERROR":
            return None, None, f"does not match the capture: {r.error}"
        verdict = {"status": r.status, "measured": r.measured, "limit": r.limit,
                   "samples": r.samples, "violations": r.n_violations}
    return raw, verdict, ""


def draft_contract(requirement: str, llm: LLM, model: Optional[Model] = None,
                   existing: Optional[Config] = None) -> Draft:
    context = {"requirement": requirement,
               "ids_already_used": [c.id for c in existing.contracts] if existing else [],
               "capture": capture_summary(model) if model is not None else "no capture given; use the names in the requirement"}
    user = json.dumps(context, ensure_ascii=False, indent=1)
    d = Draft(ok=False, model=llm.name)
    for attempt in range(2):
        d.attempts = attempt + 1
        try:
            answer = llm.complete_json(SYSTEM, user, SCHEMA)
        except LLMError as exc:
            d.error = str(exc)
            return d
        d.yaml_text = str(answer.get("yaml", "")).strip()
        d.assumptions = [str(a) for a in answer.get("assumptions", [])]
        d.contract, d.verdict, d.error = validate(d.yaml_text, existing, model)
        if not d.error:
            d.ok = True
            return d
        user = (json.dumps(context, ensure_ascii=False, indent=1) +
                f"\n\nYour previous contract was rejected: {d.error}\nPrevious YAML:\n{d.yaml_text}")
    return d


def append_to_file(path, contract: dict) -> None:
    """Append under `contracts:` (the last section), then reload; restore the file on failure."""
    from .config import load_config

    original = path.read_text(encoding="utf-8")
    block = yaml.safe_dump([contract], sort_keys=False, allow_unicode=True)
    block = "".join("  " + line if line.strip() else line for line in block.splitlines(keepends=True))
    path.write_text(original.rstrip("\n") + "\n\n" + block, encoding="utf-8")
    try:
        cfg = load_config(path)
        if contract["id"] not in {c.id for c in cfg.contracts}:
            raise ValueError("the contract did not land under `contracts:`")
    except Exception:
        path.write_text(original, encoding="utf-8")
        raise
