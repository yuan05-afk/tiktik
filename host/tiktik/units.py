"""Duration parsing and formatting. All internal times are integer nanoseconds."""

from __future__ import annotations

import re

_UNITS = {"ns": 1, "us": 1_000, "µs": 1_000, "ms": 1_000_000, "s": 1_000_000_000}
_RE = re.compile(r"\s*(\d+(?:\.\d+)?)\s*(ns|us|µs|ms|s)\s*")


def parse_duration(value: object) -> int:
    """Parse '500us', '2ms', '5s' into nanoseconds. Bare numbers are rejected on purpose."""
    match = _RE.fullmatch(str(value))
    if not match or isinstance(value, (int, float)):
        raise ValueError(f"bad duration {value!r}: write a number with a unit, e.g. 500us, 2ms, 5s")
    return int(round(float(match[1]) * _UNITS[match[2]]))


def fmt_ns(ns: float) -> str:
    """Human-readable duration."""
    mag = abs(ns)
    if mag >= 1e9:
        return f"{ns / 1e9:.2f} s"
    if mag >= 1e6:
        return f"{ns / 1e6:.2f} ms"
    if mag >= 1e3:
        return f"{ns / 1e3:.0f} µs"
    return f"{int(ns)} ns"
