"""Glue: records + config -> result dict (the single artefact every output is rendered from)."""

from __future__ import annotations

from typing import Iterable

from . import __version__
from .config import Config
from .contracts import Result, Violation, evaluate, overall
from .model import Key, Model

_MAX_LANE_INTERVALS = 400


def analyse(records: Iterable[dict], config: Config, source: str = "") -> dict:
    model = Model.build(records)
    results = evaluate(model, config)
    capture_ns = model.t1 - model.t0
    virtual = bool(model.meta.get("virtual", config.target.virtual))
    return {
        "tiktik": __version__,
        "overall": overall(results),
        "meta": {
            "target": config.target.name,
            "os": model.meta.get("os", "?"),
            "release": model.meta.get("release", "?"),
            "machine": model.meta.get("machine", "?"),
            "cpus": model.meta.get("cpus", "?"),
            "virtual": virtual,
            "source": model.meta.get("source", "target"),
            "capture": source,
            "capture_ns": capture_ns,
            "events": model.n_events,
            "dropped": model.dropped,
        },
        "threads": _thread_table(model, capture_ns),
        "contracts": [_result(model, r) for r in results],
    }


def _thread_table(model: Model, capture_ns: int) -> list[dict]:
    rows = []
    for key, info in sorted(model.threads.items()):
        ran = sum(iv.length for iv in model.intervals.get(key, []) if iv.state == "RUNNING")
        rows.append({"thread": info.name, "pid": key[0], "tid": key[1], "prio": _usual_prio(model, key),
                     "cpu_pct": round(100 * ran / capture_ns, 2) if capture_ns else 0})
    return rows


def _usual_prio(model: Model, key: Key) -> int:
    """On QNX the thread-name event carries no priority; use the one the thread mostly ran at."""
    prio = model.threads[key].prio
    if prio:
        return prio
    by_prio: dict[int, int] = {}
    for iv in model.intervals.get(key, []):
        if iv.state == "RUNNING":
            by_prio[iv.prio] = by_prio.get(iv.prio, 0) + iv.length
    return max(by_prio, key=by_prio.get) if by_prio else 0


def _result(model: Model, r: Result) -> dict:
    return {
        "id": r.id, "type": r.type, "description": r.description, "status": r.status,
        "measured": r.measured, "limit": r.limit, "samples": r.samples,
        "n_violations": r.n_violations, "error": r.error,
        "violations": [_violation(model, v) for v in r.violations],
    }


def _violation(model: Model, v: Violation) -> dict:
    out = {
        "t0": v.t0, "t1": v.t1, "measured_ns": v.measured_ns, "limit_ns": v.limit_ns,
        "victim": model.name(v.victim) if v.victim else None, "note": v.note,
        "explanation": v.explanation, "blame": None, "timeline": None,
    }
    lanes: list[tuple[Key, str]] = []
    lo, hi = v.t0, v.t1
    if v.blame:
        b = dict(v.blame)
        members = [tuple(k) for k in b.pop("member_keys", [])]
        interferers = [tuple(k) for k in b.pop("interference_keys", [])]
        out["blame"] = b
        if b.get("wait"):
            lo, hi = min(lo, b["wait"]["t0"]), max(hi, b["wait"]["t1"])
        if v.victim:
            lanes.append((v.victim, "victim"))
        lanes += [(k, "holder") for k in members if k != v.victim]
        lanes += [(k, "interference") for k in interferers[:3]]
    elif v.victim:
        lanes.append((v.victim, "victim"))
    if lanes:
        margin = max((hi - lo) // 6, 200_000)
        a, z = max(model.t0, lo - margin), min(model.t1, hi + margin)
        out["timeline"] = {
            "t0": a, "t1": z, "focus": [lo, hi],
            "lanes": [{
                "thread": model.name(k), "role": role, "prio": _usual_prio(model, k),
                "intervals": [[max(iv.start, a), min(iv.end, z), iv.state, iv.prio]
                              for iv in model.overlapping(k, a, z)][:_MAX_LANE_INTERVALS],
            } for k, role in lanes],
            "marks": [[m.t, m.name, model.name(m.key)] for m in model.marks if a <= m.t <= z][:200],
        }
    return out
