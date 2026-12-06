"""`tiktik explain`: a readable account of each failure, grounded in the trace.

The engine has already decided the verdict and the cause (blame.py). The model only
rewrites those facts for a person. Its answer is checked before it is shown: every
duration, number and thread name must appear in the facts it was given. An answer that
fails the check is retried once with the problems listed, then replaced by the
deterministic explanation.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Optional

from .ai import LLM, LLMError
from .units import fmt_ns

# Every name here was checked against the QNX SDP 8.0 headers (target/qnx/usr/include).
# An answer that names an API outside this list is rejected like an invented number.
KNOWN_APIS = frozenset("""
pthread_mutexattr_init pthread_mutexattr_setprotocol pthread_mutexattr_setprioceiling pthread_mutex_init
pthread_mutex_lock pthread_mutex_unlock pthread_setschedprio pthread_setschedparam pthread_getschedparam
pthread_attr_setschedparam pthread_attr_setschedpolicy pthread_attr_setinheritsched pthread_cond_wait
pthread_cond_signal sched_setparam sched_setscheduler sched_getparam sched_get_priority_max
pthread_self sched_get_priority_min sched_yield sem_init sem_open sem_wait sem_post clock_nanosleep timer_create
timer_settime SchedSet SchedGet ChannelCreate ConnectAttach MsgSend MsgSendv MsgReceive MsgReceivev MsgReply
MsgError MsgSendPulse InterruptAttach InterruptAttachEvent InterruptWait ThreadCtl SyncTypeCreate
SyncMutexLock SyncMutexUnlock SyncCondvarWait trace_logf name_attach name_open
PTHREAD_PRIO_INHERIT PTHREAD_PRIO_PROTECT PTHREAD_PRIO_NONE SCHED_FIFO SCHED_RR SCHED_OTHER SCHED_SPORADIC
_NTO_CHF_FIXED_PRIORITY _NTO_CHF_PRIVATE _NTO_CHF_DISCONNECT _NTO_CHF_UNBLOCK
PTHREAD_PROCESS_SHARED PTHREAD_MUTEX_RECURSIVE PTHREAD_EXPLICIT_SCHED PTHREAD_INHERIT_SCHED
CLOCK_MONOTONIC CLOCK_REALTIME TIMER_ABSTIME SIGEV_PULSE _NTO_SIDE_CHANNEL _NTO_TCTL_IO _NTO_TCTL_RUNMASK
""".split())
_API = re.compile(r"(?<![\w])((?:pthread|sched|sem|timer|clock|name|trace)_[a-z_]+"
                  r"|(?:Msg|Channel|Connect|Sched|Sync|Thread|Interrupt|Mutex|Pulse|Semaphore)[A-Z]\w*"
                  r"|(?:PTHREAD|SCHED|SYNC|CLOCK|SIGEV|TIMER)_[A-Z_]*[A-Z]|_NTO_[A-Z_]*[A-Z])(?![\w])")

# Parameter counts from the `extern` prototypes in the SDP 8.0 headers: (count, variadic).
# A call written with arguments must match; "f(...)" alone means "arguments omitted".
ARITY = {
    "ChannelCreate": (1, False), "ConnectAttach": (5, False), "InterruptAttach": (5, False),
    "InterruptAttachEvent": (3, False), "InterruptWait": (2, False), "MsgError": (2, False),
    "MsgReceive": (4, False), "MsgReceivev": (4, False), "MsgReply": (4, False), "MsgSend": (5, False),
    "MsgSendPulse": (4, False), "MsgSendv": (5, False), "SchedGet": (3, False), "SchedSet": (4, False),
    "SyncCondvarWait": (2, False), "SyncMutexLock": (1, False), "SyncMutexUnlock": (1, False),
    "SyncTypeCreate": (3, False), "ThreadCtl": (2, False), "clock_nanosleep": (4, False),
    "name_attach": (3, False), "name_open": (2, False), "pthread_attr_setinheritsched": (2, False),
    "pthread_attr_setschedparam": (2, False), "pthread_attr_setschedpolicy": (2, False),
    "pthread_cond_signal": (1, False), "pthread_cond_wait": (2, False), "pthread_getschedparam": (3, False),
    "pthread_mutex_init": (2, False), "pthread_mutex_lock": (1, False), "pthread_mutex_unlock": (1, False),
    "pthread_mutexattr_init": (1, False), "pthread_mutexattr_setprioceiling": (2, False),
    "pthread_mutexattr_setprotocol": (2, False), "pthread_setschedparam": (3, False),
    "pthread_setschedprio": (2, False), "sched_get_priority_max": (1, False),
    "sched_get_priority_min": (1, False), "pthread_self": (0, False), "sched_getparam": (2, False), "sched_setparam": (2, False),
    "sched_setscheduler": (3, False), "sched_yield": (0, False), "sem_init": (3, False),
    "sem_open": (2, True), "sem_post": (1, False), "sem_wait": (1, False), "timer_create": (3, False),
    "timer_settime": (4, False), "trace_logf": (2, True),
}
_CALL = re.compile(r"(?<![\w])(" + "|".join(sorted(ARITY, key=len, reverse=True)) + r")\s*\(")
_ELLIPSIS = ("...", "…")


def _call_problems(text: str) -> list[str]:
    """Calls whose argument count does not match the SDP 8.0 prototype."""
    problems = []
    for m in _CALL.finditer(text):
        depth, args, i = 1, [""], m.end()
        while i < len(text) and depth:
            ch = text[i]
            depth += ch in "([{"
            depth -= ch in ")]}"
            if depth == 1 and ch == ",":
                args.append("")
            elif depth:
                args[-1] += ch
            i += 1
        if depth:  # unbalanced: not a call we can read
            continue
        args = [a.strip() for a in args]
        if args == [""] or (len(args) == 1 and args[0] in _ELLIPSIS):
            continue  # "f()" or "f(...)" names the function; it does not claim a signature
        name, (want, variadic) = m.group(1), ARITY[m.group(1)]
        given = len(args)
        if any(a in _ELLIPSIS for a in args):  # "f(a, ...)": at least `given` arguments
            bad = given > want and not variadic
        else:
            bad = given < want if variadic else given != want
        if bad:
            plural = "" if want == 1 else "s"
            problems.append(f"{name} takes {want}{' or more' if variadic else ''} argument{plural} in QNX 8.0, not {given}")
    return problems

SCHEMA = {
    "type": "object",
    "properties": {
        "headline": {"type": "string", "description": "One sentence: what went wrong and why."},
        "what_happened": {"type": "string", "description": "The sequence of events in the trace, in order."},
        "why": {"type": "string", "description": "Why QNX scheduled it this way: the mechanism behind the cause."},
        "fix": {"type": "string", "description": "The concrete code or configuration change, naming the QNX or POSIX API."},
        "verify": {"type": "string", "description": "How to confirm the fix with Tiktik."},
    },
    "required": ["headline", "what_happened", "why", "fix", "verify"],
    "additionalProperties": False,
}

SYSTEM = """You explain timing-contract failures that Tiktik found in a kernel trace from a QNX 8.0 system.

The user message is a JSON object of facts derived deterministically from the trace. It is the only source of truth. Your reader is an embedded C engineer who may not know QNX scheduling internals.

Rules:
- Mention only threads, numbers and causes that appear in the facts. Copy durations and priorities exactly as written there (for example "25.37 ms", "prio 45"). Do not add, round, subtract or estimate numbers.
- The cause is the facts' "classification"; explain that cause, not another one. Call it a priority inversion only when the classification says inversion. If the facts do not establish something, say the trace does not show it.
- The fix may name QNX or POSIX APIs when they follow from the classification and hints, and only these: """ + ", ".join(sorted(KNOWN_APIS)) + """. ThreadCtl does not change priority. SCHED_RR only shares the CPU between threads of equal priority; it never lets a lower-priority thread run, so do not suggest it for starvation by a higher priority.
- If target.virtual is true, say that durations are indicative because the target is a virtual machine; the cause is still valid.
- Write plain prose, no markdown, two to four sentences per field."""

_DURATION = re.compile(r"(?<![\w.])(\d+(?:\.\d+)?)\s*(ns|µs|us|ms|s|%)(?![\w])")
_NUMBER = re.compile(r"(?<![\w.])\d+(?:\.\d+)?(?!\w)")
# Names may contain . and - but never end with them, so "held by diag_logger/main." works.
_THREAD = re.compile(r"(?<![\w/])([A-Za-z_](?:[\w.-]*\w)?/[A-Za-z_](?:[\w.-]*\w)?)")


@dataclass
class Explanation:
    contract_ids: list[str]
    classification: str
    deterministic: str
    ai: Optional[dict] = None
    model: str = ""
    notice: str = ""
    problems: list[str] = field(default_factory=list)


def failure_groups(result: dict) -> list[tuple[list[dict], dict]]:
    """Failing contracts grouped by root cause, as the CLI prints them."""
    groups: dict[tuple, tuple[list[dict], dict]] = {}
    for c in result["contracts"]:
        if c["status"] != "FAIL" or not c["violations"]:
            continue
        v = c["violations"][0]
        b = v["blame"]
        root = (b["classification"], b["chain"][-1]["holder"] if b["chain"] else None,
                b["interference"][0]["thread"] if b["interference"] else None) if b else (c["id"],)
        groups.setdefault(root, ([], v))[0].append(c)
    return list(groups.values())


def facts_for(result: dict, contracts: list[dict], v: dict) -> dict:
    """Everything the model may say, with every number already formatted."""
    c = contracts[0]
    b = v["blame"] or {}
    t0 = v["t0"]

    def at(t: int) -> str:
        return f"t+{fmt_ns(max(0, t - t0))}"

    chain = [{"waiter": l["waiter"], "waits_in": l["state"], "object": l["object"], "holder": l["holder"],
              "holder_prio": l["holder_prio"], "confidence": l["confidence"]} for l in b.get("chain", [])]
    wait = b.get("wait")
    facts = {
        "target": {k: result["meta"][k] for k in ("os", "release", "machine", "cpus", "virtual")},
        "contract": {"id": c["id"], "type": c["type"], "description": c["description"],
                     "limit": c["limit"], "worst_measured": c["measured"],
                     "violations": f"{c['n_violations']} of {c['samples']} samples"},
        "also_failing_with_the_same_cause": [x["id"] for x in contracts[1:]],
        "this_violation": {"measured": fmt_ns(v["measured_ns"]), "limit": fmt_ns(v["limit_ns"]),
                           "thread": v["victim"], "note": v["note"]},
        "classification": b.get("classification", "limit exceeded"),
        "confidence": b.get("confidence"),
        "victim": b.get("victim"),
        "wait": {"state": wait["state"], "lasted": fmt_ns(wait["ns"])} if wait else None,
        "chain": chain,
        "holder_ran": fmt_ns(b["holder_ran_ns"]) if b.get("holder_ran_ns") else None,
        "interference": [{"thread": d["thread"], "prio": d["prio"], "ran": fmt_ns(d["ran_ns"])}
                         for d in b.get("interference", [])],
        "evidence": [{"at": at(e["t_ns"]), "event": e["event"]} for e in b.get("evidence", [])][:40],
        "hints": b.get("hints", []),
        "deterministic_explanation": v["explanation"],
    }
    if b.get("late_ns") is not None:
        facts["late_by"] = fmt_ns(b["late_ns"])
        facts["blocked_in_gap"] = fmt_ns(b["blocked_ns"])
    return facts


_SCALE = {"ns": 1, "µs": 10**3, "us": 10**3, "ms": 10**6, "s": 10**9}


def _value(n: str, u: str) -> tuple[str, Decimal]:
    """A duration as an exact value, so "6 ms", "6.00 ms" and "6000 µs" compare equal."""
    return ("%", Decimal(n)) if u == "%" else ("ns", Decimal(n) * _SCALE[u])


def check_grounded(text: str, facts: dict, processes: set[str]) -> list[str]:
    """Problems with `text`: durations, numbers or thread names not present in `facts`.

    A "process/thread" token counts as a thread name when its process exists in the capture,
    so "lock/unlock" is prose and "telemetry/main" is a claim about a thread."""
    source = json.dumps(facts, ensure_ascii=False)
    durations = {_value(n, u) for n, u in _DURATION.findall(source)}
    numbers = set(_NUMBER.findall(source)) | {"8.0"}  # QNX 8.0 is the product name
    names = {m.lower() for m in _THREAD.findall(source)}
    problems = []
    for n, u in _DURATION.findall(text):
        if _value(n, u) not in durations:
            problems.append(f"'{n} {u}' is not in the trace evidence")
    bare = _DURATION.sub(" ", text)
    for n in _NUMBER.findall(bare):
        if n not in numbers and not (n.isdigit() and int(n) <= 10):
            problems.append(f"the number {n} is not in the trace evidence")
    for name in _THREAD.findall(text):
        if name.split("/")[0] in processes and name.lower() not in names:
            problems.append(f"thread '{name}' is not in the trace evidence")
    in_evidence = set(_API.findall(source))  # e.g. an event or state name quoted in the facts
    for api in _API.findall(text):
        if api not in KNOWN_APIS and api not in in_evidence:
            problems.append(f"'{api}' is not a QNX 8.0 API Tiktik knows")
    problems += _call_problems(text)
    return sorted(set(problems))


def explain_result(result: dict, llm: Optional[LLM], why_off: str = "",
                   only: Optional[str] = None) -> list[Explanation]:
    out = []
    for contracts, v in failure_groups(result):
        if only and only not in [c["id"] for c in contracts]:
            continue
        cls = v["blame"]["classification"] if v["blame"] else "limit_exceeded"
        e = Explanation([c["id"] for c in contracts], cls, v["explanation"] or "No blame chain for this violation.")
        if llm is None:
            e.notice = why_off
            out.append(e)
            continue
        facts = facts_for(result, contracts, v)
        processes = {t["thread"].split("/")[0] for t in result.get("threads", [])}
        user = json.dumps(facts, ensure_ascii=False, indent=1)
        for attempt in range(2):
            try:
                answer = llm.complete_json(SYSTEM, user, SCHEMA)
            except LLMError as exc:
                e.notice = f"AI explanation unavailable ({exc}); showing the deterministic explanation"
                break
            missing = [k for k in SCHEMA["required"] if not isinstance(answer.get(k), str)]
            problems = ([f"missing field {k}" for k in missing] or
                        check_grounded(" ".join(answer[k] for k in SCHEMA["required"]), facts, processes))
            if not problems:
                e.ai, e.model = answer, llm.name
                break
            e.problems = problems
            user = (json.dumps(facts, ensure_ascii=False, indent=1) +
                    "\n\nYour previous answer was rejected because: " + "; ".join(problems) +
                    ". Use only values that appear in the facts above.")
        if e.ai is None and not e.notice:
            e.notice = ("AI explanation failed the evidence check (" + "; ".join(e.problems[:3]) +
                        "); showing the deterministic explanation")
        out.append(e)
    return out
