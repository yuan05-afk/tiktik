"""Contract evaluation. Each evaluator is a pure function of (model, contract)."""

from __future__ import annotations

import bisect
from dataclasses import dataclass, field
from typing import Optional

from . import config as cfg
from .blame import BLOCKING, blame, explain, inversion_holder
from .model import Key, Model
from .units import fmt_ns

VOLUNTARY = {"NANOSLEEP", "RECEIVE", "SIGWAITINFO", "SIGSUSPEND", "CONDVAR", "WAITTHREAD", "INTR"}
DETAILED = 3  # violations per contract that get a blame chain and a timeline


@dataclass
class Violation:
    t0: int
    t1: int
    measured_ns: int
    limit_ns: int
    victim: Optional[Key] = None
    note: str = ""
    blame: Optional[dict] = None
    explanation: str = ""
    late_ns: Optional[int] = None  # period contracts: how much later than expected the activation came


@dataclass
class Result:
    id: str
    type: str
    description: str
    status: str = "PASS"  # PASS | FAIL | ERROR | INCONCLUSIVE
    measured: str = ""
    limit: str = ""
    samples: int = 0
    error: str = ""
    violations: list[Violation] = field(default_factory=list)
    n_violations: int = 0


def evaluate(model: Model, config: cfg.Config) -> list[Result]:
    results = []
    for contract in config.contracts:
        res = Result(contract.id, contract.type, contract.description)
        try:
            _EVALUATORS[contract.type](model, contract, res)
        except ContractError as exc:
            res.status, res.error = "ERROR", str(exc)
        else:
            res.n_violations = len(res.violations)
            if res.violations:
                res.status = "FAIL"
                res.violations.sort(key=lambda v: -abs(v.measured_ns - v.limit_ns))
                res.violations = res.violations[:DETAILED]
                for v in res.violations:
                    if v.victim is not None:
                        v.blame = blame(model, v.victim, v.t0, v.t1, late_ns=v.late_ns)
                        v.explanation = explain(v.blame)
            elif model.dropped > 0:
                res.status = "INCONCLUSIVE"
                res.error = f"{model.dropped} trace events were dropped; a pass cannot be trusted"
        results.append(res)
    return results


def overall(results: list[Result]) -> str:
    statuses = {r.status for r in results}
    for s in ("ERROR", "FAIL", "INCONCLUSIVE"):
        if s in statuses:
            return s
    return "PASS"


class ContractError(Exception):
    pass


def _threads(model: Model, pattern: str) -> list[Key]:
    keys = model.select(pattern)
    if not keys:
        raise ContractError(f"selector '{pattern}' matched no threads")
    return keys


def _points(model: Model, sel: cfg.EventSel, role: str) -> list[tuple[int, Key]]:
    if sel.mark is not None:
        pts = [(m.t, m.key) for m in model.marks if m.name == sel.mark]
        what = f"mark '{sel.mark}'"
    else:
        assert sel.thread_state is not None
        keys = _threads(model, sel.thread_state.thread)
        state = sel.thread_state.state.upper()
        pts = sorted((iv.start, k) for k in keys for iv in model.intervals.get(k, []) if iv.state == state)
        what = f"state {state} of '{sel.thread_state.thread}'"
    if not pts:
        raise ContractError(f"{role} selector matched no events ({what})")
    return pts


def _latency(model: Model, c: cfg.Latency, res: Result) -> None:
    starts, ends = _points(model, c.from_, "from"), _points(model, c.to, "to")
    end_times = [t for t, _ in ends]
    samples: list[int] = []
    for t, _ in starts:
        i = bisect.bisect_left(end_times, t)
        if i < len(ends):
            d = ends[i][0] - t
            samples.append(d)
            if d > c.max:
                res.violations.append(Violation(t, ends[i][0], d, c.max, ends[i][1]))
        elif model.t1 - t > c.max:
            d = model.t1 - t
            samples.append(d)
            res.violations.append(Violation(t, model.t1, d, c.max, ends[-1][1],
                                            note="no end event before the capture ended"))
    res.samples = len(samples)
    res.measured = f"{fmt_ns(max(samples))} worst" if samples else "no samples"
    res.limit = fmt_ns(c.max)


def _period(model: Model, c: cfg.Period, res: Result) -> None:
    gaps: list[int] = []
    for key in _threads(model, c.thread):
        acts: list[int] = []
        armed = False
        for iv in model.intervals.get(key, []):
            if iv.state in VOLUNTARY:
                armed = True
            elif iv.state == "RUNNING" and armed:
                acts.append(iv.start)
                armed = False
        for a, b in zip(acts, acts[1:]):
            gap = b - a
            gaps.append(gap)
            if abs(gap - c.every) > c.jitter:
                res.violations.append(Violation(a, b, gap, c.every + c.jitter if gap > c.every else c.every - c.jitter,
                                                key if gap > c.every else None,
                                                note="" if gap > c.every else "activated early",
                                                late_ns=gap - c.every if gap > c.every else None))
    if not gaps:
        raise ContractError(f"fewer than two activations of '{c.thread}' in the capture")
    res.samples = len(gaps)
    worst = max(gaps, key=lambda g: abs(g - c.every))
    res.measured = f"{fmt_ns(worst)} worst gap"
    res.limit = f"{fmt_ns(c.every)} ± {fmt_ns(c.jitter)}"


def _max_blocked(model: Model, c: cfg.MaxBlocked, res: Result) -> None:
    states = {s.upper() for s in c.states}
    worst = 0
    for key in _threads(model, c.thread):
        for iv in model.intervals.get(key, []):
            if iv.state in states:
                res.samples += 1
                worst = max(worst, iv.length)
                if iv.length > c.max:
                    res.violations.append(Violation(iv.start, iv.end, iv.length, c.max, key))
    res.measured = f"{fmt_ns(worst)} worst"
    res.limit = fmt_ns(c.max)


def _no_inversion(model: Model, c: cfg.NoPriorityInversion, res: Result) -> None:
    worst = 0
    for key in _threads(model, c.thread):
        for iv in model.intervals.get(key, []):
            if iv.state not in BLOCKING:
                continue
            res.samples += 1
            # Only a wait on a lower-priority holder can be inverted; waiting for work or a
            # signal is idle time (blame.inversion_holder).
            if inversion_holder(model, key, iv) is None:
                continue
            # Lower-priority work on the CPU where the thread blocked. Work on other CPUs
            # did not compete with it (known limit: a holder on another CPU is not followed).
            inverted = sum(r.end - r.start for r in model.running_between(iv.start, iv.end)
                           if r.key != key and r.cpu == iv.cpu and r.prio < iv.prio
                           and not model.is_idle(r.key, r.prio))
            worst = max(worst, inverted)
            if inverted > c.max:
                res.violations.append(Violation(iv.start, iv.end, inverted, c.max, key))
    res.measured = f"{fmt_ns(worst)} worst"
    res.limit = fmt_ns(c.max)


def _cpu_budget(model: Model, c: cfg.CpuBudget, res: Result) -> None:
    if model.t1 - model.t0 < c.window:
        raise ContractError(f"capture is shorter than the {fmt_ns(c.window)} window")
    worst_pct, worst_at = 0.0, model.t0
    for key in _threads(model, c.thread):
        runs = [iv for iv in model.intervals.get(key, []) if iv.state == "RUNNING"]
        for i, first in enumerate(runs):
            end = first.start + c.window
            if end > model.t1:
                break
            used = 0
            for iv in runs[i:]:
                if iv.start >= end:
                    break
                used += min(iv.end, end) - iv.start
            res.samples += 1
            pct = 100.0 * used / c.window
            if pct > worst_pct:
                worst_pct, worst_at = pct, first.start
    res.measured = f"{worst_pct:.0f} %"
    res.limit = f"{c.max_percent:g} %"
    if worst_pct > c.max_percent:
        used_ns = int(worst_pct / 100 * c.window)
        res.violations.append(Violation(worst_at, worst_at + c.window, used_ns,
                                        int(c.max_percent / 100 * c.window)))


_EVALUATORS = {
    "latency": _latency,
    "period": _period,
    "max_blocked": _max_blocked,
    "no_priority_inversion": _no_inversion,
    "cpu_budget": _cpu_budget,
}
