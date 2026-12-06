"""Blame chain: given a thread and a window in which it was late, work out why.

Output is plain data. Nothing here is guessed by a language model; every field
is derived from events in the capture.
"""

from __future__ import annotations

from typing import Optional

from .model import Interval, Key, Model
from .units import fmt_ns

BLOCKING = {"MUTEX", "SEM", "CONDVAR", "SEND", "REPLY"}
_WAIT_OPS = {"MUTEX": "MUTEX_LOCK", "SEM": "SEM_WAIT", "CONDVAR": "CONDVAR_WAIT"}
_RELEASE_OPS = {"MUTEX": "MUTEX_UNLOCK", "SEM": "SEM_POST", "CONDVAR": "CONDVAR_SIGNAL"}
_LOOKBACK_NS = 1_000_000  # how far before the state change the kernel-call event may sit
_MAX_DEPTH = 5

HINTS = {
    ("unbounded_priority_inversion", "SEM"): [
        "Guard this data with a mutex instead of a semaphore. QNX mutexes use priority inheritance by default; a semaphore has no owner to boost.",
    ],
    ("unbounded_priority_inversion", "MUTEX"): [
        "Check the mutex protocol attribute. PTHREAD_PRIO_NONE turns inheritance off; use the default (PTHREAD_PRIO_INHERIT) or a priority ceiling.",
    ],
    ("server_without_priority_inheritance", None): [
        "Check whether the server's channel was created with _NTO_CHF_FIXED_PRIORITY. Without that flag the server inherits the client's priority.",
    ],
    ("bounded_blocking", None): [
        "Shorten the critical section, or move the slow work outside the lock.",
    ],
    ("cpu_starvation_by_higher_priority", None): [
        "Review the priority and scheduling policy of the interfering thread; it outranks the waiting thread.",
    ],
    ("cpu_starvation_by_higher_priority", "KERNEL"): [
        "The kernel's own clock or interrupt work held the CPU; no application priority can change that. On a virtual target this is usually emulation overhead; confirm on hardware, where it points at interrupt load or a slow interrupt handler.",
    ],
    ("late_wakeup", None): [
        "The timer or pulse that starts the cycle was delivered late. On a virtual target this is usually emulation noise; confirm on hardware, where it points at timer setup or interrupt latency.",
    ],
    ("unknown", None): ["Inspect the timeline; the capture does not contain enough information to name a cause."],
}


def blame(model: Model, victim: Key, t0: int, t1: int, late_ns: Optional[int] = None) -> dict:
    """Explain the victim's longest involuntary wait inside [t0, t1].

    `late_ns` (period contracts) is how much later than expected the activation at t1 came.
    If the victim's involuntary waits in the window cannot account for half of it, nothing
    in the capture held the thread back: the wake-up itself (timer, pulse) came late.
    """
    waits = [iv for iv in model.overlapping(victim, t0, t1) if iv.state in BLOCKING or iv.state == "READY"]
    vinfo = model.threads[victim]
    if late_ns:
        blocked = sum(max(0, min(w.end, t1) - max(w.start, t0)) for w in waits)
        if blocked * 2 < late_ns:
            return _late_wakeup(model, victim, t0, t1, late_ns, blocked)
    if not waits:
        return {
            "victim": {"thread": vinfo.name, "prio": vinfo.prio},
            "wait": None, "chain": [], "interference": [], "holder_ran_ns": 0,
            "classification": "unknown", "confidence": "low",
            "hints": HINTS[("unknown", None)], "evidence": [],
        }
    iv = max(waits, key=lambda w: min(w.end, t1) - max(w.start, t0))
    vprio = iv.prio or vinfo.prio

    chain: list[dict] = []
    members: set[Key] = {victim}
    evidence: list[dict] = [_ev(iv.start, f"{vinfo.name} enters {iv.state}")]
    waiter, wiv = victim, iv
    focus = victim  # the thread that has to run for the victim to make progress
    while wiv.state in BLOCKING and len(chain) < _MAX_DEPTH:
        link = _link(model, waiter, wiv, evidence)
        chain.append(link)
        holder = link.pop("_holder_key")
        link.pop("_taken", None)
        if holder is not None:
            focus = holder
        if holder is None or holder in members:
            break
        members.add(holder)
        nested = [h for h in model.overlapping(holder, iv.start, iv.end) if h.state in BLOCKING]
        if not nested:
            break
        deepest = max(nested, key=lambda h: min(h.end, iv.end) - max(h.start, iv.start))
        if (min(deepest.end, iv.end) - max(deepest.start, iv.start)) * 2 < iv.length:
            break
        waiter, wiv = holder, deepest
    evidence.append(_ev(iv.end, f"{vinfo.name} leaves {iv.state}"))

    # Only what ran on the CPUs the focus thread used during the wait competed with it.
    # Idle time on another CPU (a pinned workload on a multi-core target) is not a cause.
    cpus = {h.cpu for h in model.overlapping(focus, iv.start, iv.end)}
    ran: dict[Key, list[int]] = {}
    holder_ran = idle = 0
    for run in model.running_between(iv.start, iv.end):
        span = run.end - run.start
        if span <= 0 or run.key == victim or (cpus and run.cpu not in cpus):
            continue
        if run.key in members:
            holder_ran += span
        elif model.is_idle(run.key, run.prio):
            idle += span
        else:
            slot = ran.setdefault(run.key, [0, run.prio])
            slot[0] += span
            slot[1] = max(slot[1], run.prio)
    interference = sorted(
        ({"thread": model.name(k), "prio": p, "ran_ns": ns, "_key": k} for k, (ns, p) in ran.items()),
        key=lambda d: -d["ran_ns"],
    )
    lower = sum(d["ran_ns"] for d in interference if d["prio"] < vprio)
    higher = sum(d["ran_ns"] for d in interference if d["prio"] >= vprio)

    last_state = chain[-1]["state"] if chain else "READY"
    if not chain:
        cls = "cpu_starvation_by_higher_priority" if higher > 0 and higher >= lower else "late_wakeup"
    else:
        top = max(lower, higher, holder_ran, idle)
        if top == 0:
            cls = "unknown"
        elif top == lower:
            cls = ("server_without_priority_inheritance" if last_state in ("SEND", "REPLY")
                   else "unbounded_priority_inversion")
        elif top == holder_ran:
            cls = "bounded_blocking"
        elif top == higher:
            cls = "cpu_starvation_by_higher_priority"
        else:
            cls = "unknown"

    for d in interference[:2]:
        first = next((r for r in model.running_between(iv.start, iv.end) if r.key == d["_key"]), None)
        if first:
            evidence.append(_ev(first.start, f"{d['thread']} (prio {d['prio']}) starts running"))
    evidence.sort(key=lambda e: e["t_ns"])

    # procnto (pid 1) runs the clock and interrupt threads at prio 254/255. When they are most of
    # what outranked the victim, no application priority is to blame.
    kernel_ns = sum(d["ran_ns"] for d in interference if d["prio"] >= vprio and _is_kernel(model, d["_key"]))
    by_kernel = cls == "cpu_starvation_by_higher_priority" and kernel_ns * 2 >= higher > 0

    confidences = [c["confidence"] for c in chain] or ["high"]
    confidence = "low" if "low" in confidences else "medium" if "medium" in confidences else "high"
    hints = (HINTS[(cls, "KERNEL")] if by_kernel else
             HINTS.get((cls, last_state)) or HINTS.get((cls, None)) or HINTS[("unknown", None)])

    return {
        "victim": {"thread": vinfo.name, "prio": vprio},
        "wait": {"t0": iv.start, "t1": iv.end, "ns": iv.length, "state": iv.state},
        "chain": chain,
        "holder_ran_ns": holder_ran,
        "idle_ns": idle,
        "interference": [{k: v for k, v in d.items() if k != "_key"} for d in interference[:5]],
        "interference_keys": [list(d["_key"]) for d in interference[:5]],
        "member_keys": [list(k) for k in members],
        "classification": cls,
        "by_kernel": by_kernel,
        "confidence": confidence,
        "hints": hints,
        "evidence": evidence[:12],
    }


def _is_kernel(model: Model, key: Key) -> bool:
    return key[0] == 1 or model.threads[key].pname.startswith("procnto")


def _late_wakeup(model: Model, victim: Key, t0: int, t1: int, late_ns: int, blocked: int) -> dict:
    vinfo = model.threads[victim]
    spans = model.overlapping(victim, t0, t1)
    prio = next((iv.prio for iv in reversed(spans) if iv.prio), vinfo.prio)
    idle = [iv for iv in spans if iv.state not in BLOCKING and iv.state not in ("READY", "RUNNING")]
    last = max(idle, key=lambda iv: iv.start) if idle else None
    wait = {"t0": last.start, "t1": last.end, "ns": last.length, "state": last.state} if last else None
    evidence = [_ev(t0, f"{vinfo.name} activated")]
    if last:
        evidence.append(_ev(last.start, f"{vinfo.name} waits in {last.state} for its next activation"))
    evidence.append(_ev(t1, f"{vinfo.name} activated {fmt_ns(late_ns)} late"))
    return {
        "victim": {"thread": vinfo.name, "prio": prio},
        "wait": wait, "chain": [], "interference": [], "interference_keys": [], "member_keys": [],
        "holder_ran_ns": 0, "idle_ns": 0, "late_ns": late_ns, "blocked_ns": blocked,
        "classification": "late_wakeup", "confidence": "high",
        "hints": HINTS[("late_wakeup", None)], "evidence": evidence,
    }


def _ev(t: int, text: str) -> dict:
    return {"t_ns": t, "event": text}


def inversion_holder(model: Model, waiter: Key, iv: Interval) -> Optional[Key]:
    """The lower-priority thread that holds what a blocked `waiter` needs, or None.

    A priority inversion needs a holder: a mutex owner, a thread that took a semaphore and
    has not posted it, or the server of a message. A thread waiting on a semaphore that
    nobody took is waiting for work or for a signal (QNX's own io-sock workers do this
    all the time); lower-priority threads running meanwhile do not delay it."""
    if iv.state not in BLOCKING:
        return None
    link = _link(model, waiter, iv, [])
    holder = link["_holder_key"]
    if holder is None or (iv.state == "SEM" and not link["_taken"]):
        return None
    if link["holder_prio"] is None or link["holder_prio"] >= iv.prio:
        return None
    return holder


def _link(model: Model, waiter: Key, iv: Interval, evidence: list[dict]) -> dict:
    """One hop of the chain: what `waiter` is blocked on, and who holds it."""
    link = {"waiter": model.name(waiter), "state": iv.state, "object": None,
            "holder": None, "holder_prio": None, "confidence": "low", "_holder_key": None,
            "_taken": False}
    holder: Optional[Key] = None

    if iv.state in _WAIT_OPS:
        wait_op, release_op = _WAIT_OPS[iv.state], _RELEASE_OPS[iv.state]
        obj = None
        for s in reversed(model.syncs):
            if s.t > iv.start:
                continue
            if s.t < iv.start - _LOOKBACK_NS:
                break
            if s.key == waiter and s.op == wait_op:
                obj = s.obj
                break
        link["object"] = obj
        if obj is not None:
            # Releaser rule: whoever released the object right before the waiter woke up held it.
            releaser = None
            for s in model.syncs:
                if s.obj == obj and s.op == release_op and s.key != waiter and iv.start <= s.t <= iv.end:
                    releaser = s
            # Acquirer rule: last other thread seen taking the object and not yet releasing it.
            acquirer = None
            for s in model.syncs:
                if s.t > iv.start:
                    break
                if s.obj != obj or s.key == waiter:
                    continue
                if s.op == wait_op:
                    acquirer = s
                elif s.op == release_op and acquirer is not None and acquirer.key == s.key:
                    acquirer = None
            link["_taken"] = acquirer is not None
            if releaser and acquirer and releaser.key == acquirer.key:
                holder, link["confidence"] = releaser.key, "high"
            elif releaser or acquirer:
                holder, link["confidence"] = (releaser or acquirer).key, "medium"
            if acquirer:
                evidence.append(_ev(acquirer.t, f"{model.name(acquirer.key)} takes {obj}"))
            if releaser:
                evidence.append(_ev(releaser.t, f"{model.name(releaser.key)} releases {obj}"))
    else:  # SEND / REPLY: blocked on a server
        msg = None
        for m in model.messages:
            if m.client == waiter and m.t_send <= iv.end and m.t_send >= iv.start - _LOOKBACK_NS:
                msg = m
        if msg is not None:
            if msg.server is not None:
                holder, link["confidence"] = msg.server, "high"
                if msg.t_recv is not None:
                    evidence.append(_ev(msg.t_recv, f"{model.name(msg.server)} receives the message"))
            elif msg.to_pid is not None:
                peers = sorted(k for k in model.threads if k[0] == msg.to_pid)
                if peers:
                    holder = peers[0]
            link["object"] = f"pid {msg.to_pid}" if msg.to_pid is not None else None

    if holder is not None:
        held = [h for h in model.overlapping(holder, iv.start, iv.end)]
        prio = min((h.prio for h in held), default=model.threads[holder].prio)
        link.update(holder=model.name(holder), holder_prio=prio, _holder_key=holder)
    return link


def explain(b: dict) -> str:
    """Deterministic plain-language rendering of a blame chain."""
    v, wait = b["victim"], b.get("wait")
    if b.get("late_ns") is not None:
        waiting = f" It was waiting in {wait['state']} for the event that starts each cycle." if wait else ""
        return (f"{v['thread']} (prio {v['prio']}) started its cycle {fmt_ns(b['late_ns'])} later than "
                f"expected, but it was blocked or kept from the CPU for only {fmt_ns(b['blocked_ns'])} of "
                f"that gap, so nothing in the capture held it back: the wake-up itself came late.{waiting} "
                f"Likely fix: {b['hints'][0]}")
    if not wait:
        return (f"{v['thread']} was late, but it was not blocked or kept waiting for the CPU "
                "inside this window. The delay happened upstream of this thread.")
    parts: list[str] = []
    head = f"{v['thread']} (prio {v['prio']}) waited {fmt_ns(wait['ns'])}"
    if not b["chain"]:
        head += " for the CPU while it was ready to run."
    else:
        hops = []
        for link in b["chain"]:
            who = f"{link['holder']} (prio {link['holder_prio']})" if link["holder"] else "an unidentified thread"
            if link["state"] == "SEM":
                hops.append(f"on a semaphore held by {who}")
            elif link["state"] == "MUTEX":
                hops.append(f"on a mutex held by {who}")
            elif link["state"] == "CONDVAR":
                hops.append(f"on a condition variable to be signalled by {who}")
            else:
                hops.append(f"for a reply from {who}")
        head += " " + ", which was itself blocked ".join(hops) + "."
    parts.append(head)

    top = b["interference"][0] if b["interference"] else None
    cls = b["classification"]
    last = b["chain"][-1]["state"] if b["chain"] else "READY"
    if cls == "unbounded_priority_inversion" and top:
        parts.append(f"While it waited, {top['thread']} (prio {top['prio']}) ran for "
                     f"{fmt_ns(top['ran_ns'])} and kept the holder off the CPU.")
        parts.append("A semaphore has no owner, so the kernel could not boost the holder's priority."
                     if last == "SEM" else "The holder's priority was not raised to the waiter's.")
    elif cls == "server_without_priority_inheritance" and top:
        parts.append(f"While it waited, {top['thread']} (prio {top['prio']}) ran for "
                     f"{fmt_ns(top['ran_ns'])} because the server stayed at its own low priority "
                     "instead of inheriting the client's.")
    elif cls == "bounded_blocking":
        parts.append(f"The holder itself was running for {fmt_ns(b['holder_ran_ns'])} of that time: "
                     "a long critical section, not an inversion.")
    elif cls == "cpu_starvation_by_higher_priority" and top and b.get("by_kernel"):
        parts.append(f"{top['thread']} (prio {top['prio']}), a thread of the kernel itself, ran for "
                     f"{fmt_ns(top['ran_ns'])} and kept the CPU.")
    elif cls == "cpu_starvation_by_higher_priority" and top:
        parts.append(f"{top['thread']} (prio {top['prio']}) ran for {fmt_ns(top['ran_ns'])} "
                     "at an equal or higher priority and kept the CPU.")
    elif cls == "late_wakeup":
        parts.append("Nothing of higher priority was running during that time.")
    else:
        parts.append("The capture does not show a clear cause.")
    if b["confidence"] != "high":
        parts.append(f"(Holder identification confidence: {b['confidence']}.)")
    parts.append("Likely fix: " + b["hints"][0])
    return " ".join(parts)
