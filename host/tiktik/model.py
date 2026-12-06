"""Rebuilds what every thread was doing from the normalized event stream.

Input: an iterable of dict records (see docs/events.md):
  {"k":"meta",...}  {"k":"thr",...}  {"k":"ev",...}  {"k":"end",...}
"""

from __future__ import annotations

import bisect
import fnmatch
import gzip
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable, Iterator, Optional

Key = tuple[int, int]  # (pid, tid)


@dataclass(frozen=True)
class Interval:
    start: int
    end: int
    state: str
    cpu: int
    prio: int

    @property
    def length(self) -> int:
        return self.end - self.start


@dataclass
class ThreadInfo:
    pid: int
    tid: int
    pname: str
    tname: str
    prio: int = 0

    @property
    def name(self) -> str:
        return f"{self.pname}/{self.tname}"


@dataclass(frozen=True)
class Mark:
    t: int
    name: str
    key: Key


@dataclass(frozen=True)
class Sync:
    t: int
    key: Key
    op: str  # SEM_WAIT, SEM_POST, MUTEX_LOCK, MUTEX_UNLOCK
    obj: str


@dataclass
class Message:
    client: Key
    to_pid: Optional[int]
    t_send: int
    server: Optional[Key] = None
    t_recv: Optional[int] = None
    t_reply: Optional[int] = None
    rcvid: Optional[int] = None


@dataclass(frozen=True)
class Run:
    start: int
    end: int
    key: Key
    prio: int
    cpu: int = 0


def read_records(path: str | Path) -> Iterator[dict]:
    """Read NDJSON, optionally gzip-compressed."""
    path = Path(path)
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, 1):
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{lineno}: not valid JSON ({exc.msg})") from exc


@dataclass
class Model:
    meta: dict = field(default_factory=dict)
    threads: dict[Key, ThreadInfo] = field(default_factory=dict)
    intervals: dict[Key, list[Interval]] = field(default_factory=dict)
    marks: list[Mark] = field(default_factory=list)
    syncs: list[Sync] = field(default_factory=list)
    messages: list[Message] = field(default_factory=list)
    runs: list[Run] = field(default_factory=list)
    t0: int = 0
    t1: int = 0
    n_events: int = 0
    dropped: int = 0
    _run_starts: list[int] = field(default_factory=list)

    # ---------------------------------------------------------------- build
    @classmethod
    def build(cls, records: Iterable[dict]) -> "Model":
        m = cls()
        events: list[dict] = []
        procs: dict[int, str] = {}
        for rec in records:
            kind = rec.get("k")
            if kind == "meta":
                m.meta = {k: v for k, v in rec.items() if k != "k"}
            elif kind == "thr":
                key = (rec["pid"], rec["tid"])
                old = m.threads.get(key)
                m.threads[key] = ThreadInfo(
                    rec["pid"], rec["tid"], rec.get("pname") or (old.pname if old else ""),
                    rec.get("tname") or (old.tname if old else f"tid{rec['tid']}"),
                    rec.get("prio", old.prio if old else 0),
                )
            elif kind == "proc":
                procs[rec["pid"]] = str(rec.get("name") or f"pid{rec['pid']}")
            elif kind == "ev":
                events.append(rec)
            elif kind == "end":
                m.dropped = int(rec.get("dropped", 0))
        if not events:
            raise ValueError("capture contains no events")
        events.sort(key=lambda e: e["t"])
        for info in m.threads.values():
            info.pname = info.pname or procs.get(info.pid, f"pid{info.pid}")
        m.n_events = len(events)
        m.t0, m.t1 = events[0]["t"], events[-1]["t"]

        open_: dict[Key, tuple[int, str, int, int]] = {}
        pending: dict[Key, Message] = {}

        for ev in events:
            key = (ev["pid"], ev["tid"])
            info = m.threads.get(key)
            if info is None:
                info = m.threads[key] = ThreadInfo(key[0], key[1], procs.get(key[0], f"pid{key[0]}"), f"tid{key[1]}")
            t, cls_, name, args = ev["t"], ev.get("c"), ev.get("e", ""), ev.get("a") or {}

            if cls_ == "THREAD":
                state = name[2:] if name.startswith("TH") else name
                prev = open_.get(key)
                if prev is not None and t > prev[0]:
                    m.intervals.setdefault(key, []).append(Interval(prev[0], t, prev[1], prev[2], prev[3]))
                prio = ev.get("prio")
                if prio is None:
                    prio = prev[3] if prev else info.prio
                open_[key] = (t, state, ev.get("cpu", 0), prio)
            elif cls_ == "SYNC":
                m.syncs.append(Sync(t, key, name, str(args.get("obj", "?"))))
            elif cls_ == "USER" and name == "MARK":
                m.marks.append(Mark(t, str(args.get("name", "")), key))
            elif cls_ == "COMM":
                if name == "SND_MESSAGE":
                    msg = Message(key, args.get("to_pid"), t, rcvid=args.get("rcvid"))
                    pending[key] = msg
                    m.messages.append(msg)
                elif name == "REC_MESSAGE":
                    msg = _match_recv(pending, key, args)
                    if msg is not None:
                        msg.server, msg.t_recv = key, t
                elif name == "REPLY_MESSAGE":
                    msg = _match_reply(pending, key, args)
                    if msg is not None:
                        msg.t_reply = t
                        pending.pop(msg.client, None)

        for key, (start, state, cpu, prio) in open_.items():
            if m.t1 > start:
                m.intervals.setdefault(key, []).append(Interval(start, m.t1, state, cpu, prio))

        m.runs = sorted(
            (Run(iv.start, iv.end, key, iv.prio, iv.cpu)
             for key, ivs in m.intervals.items() for iv in ivs if iv.state == "RUNNING"),
            key=lambda r: r.start,
        )
        m._run_starts = [r.start for r in m.runs]
        return m

    # -------------------------------------------------------------- queries
    def name(self, key: Key) -> str:
        return self.threads[key].name

    def select(self, pattern: str) -> list[Key]:
        """Match 'process/thread' with * wildcards, a bare process name, or 'pid:tid'."""
        if ":" in pattern and pattern.replace(":", "").isdigit():
            pid, tid = (int(x) for x in pattern.split(":"))
            return [(pid, tid)] if (pid, tid) in self.threads else []
        if "/" not in pattern:
            pattern += "/*"
        return sorted(k for k, info in self.threads.items() if fnmatch.fnmatchcase(info.name, pattern))

    def overlapping(self, key: Key, a: int, b: int) -> list[Interval]:
        """Intervals of one thread that intersect [a, b] (unclipped)."""
        return [iv for iv in self.intervals.get(key, []) if iv.end > a and iv.start < b]

    def running_between(self, a: int, b: int) -> list[Run]:
        """RUNNING slices of all threads clipped to [a, b]."""
        out: list[Run] = []
        i = bisect.bisect_left(self._run_starts, a)
        j = i
        steps = 0
        while j > 0 and steps < 64:  # catch runs that started before a (one per CPU, with slack)
            j -= 1
            steps += 1
            r = self.runs[j]
            if r.end > a:
                out.append(Run(a, min(r.end, b), r.key, r.prio, r.cpu))
        while i < len(self.runs) and self.runs[i].start < b:
            r = self.runs[i]
            out.append(Run(r.start, min(r.end, b), r.key, r.prio, r.cpu))
            i += 1
        return out

    def is_idle(self, key: Key, prio: int) -> bool:
        return prio == 0 or self.threads[key].tname.startswith("idle")


def _match_recv(pending: dict[Key, Message], server: Key, args: dict) -> Optional[Message]:
    # On QNX the kernel's REC_MESSAGE names the receiver, not the sender; the rcvid it
    # shares with SND_MESSAGE is what identifies the message.
    rcvid = args.get("rcvid")
    if rcvid is not None:
        same = [m for m in pending.values() if m.server is None and m.rcvid == rcvid]
        if same:
            return min(same, key=lambda m: m.t_send)
    pid, tid = args.get("from_pid"), args.get("from_tid")
    if pid is not None and tid is not None:
        msg = pending.get((pid, tid))
        return msg if msg is not None and msg.server is None else None
    candidates = [m for m in pending.values()
                  if m.server is None and (pid is None or m.client[0] == pid)
                  and (m.to_pid is None or m.to_pid == server[0])]
    return min(candidates, key=lambda m: m.t_send) if candidates else None


def _match_reply(pending: dict[Key, Message], server: Key, args: dict) -> Optional[Message]:
    pid, tid = args.get("to_pid"), args.get("to_tid")
    if pid is not None and tid is not None:
        msg = pending.get((pid, tid))
        if msg is not None:
            return msg
    candidates = [m for m in pending.values() if m.server == server and (pid is None or m.client[0] == pid)]
    return min(candidates, key=lambda m: m.t_send) if candidates else None
