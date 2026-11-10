"""Deterministic scheduler simulator that emits Tiktik's normalized event stream.

THIS IS NOT QNX. It is a single-CPU, fixed-priority, preemptive model with
QNX-like rules (mutex priority inheritance, ownerless semaphores, message-passing
priority inheritance, fixed-priority channels). It exists so the analysis engine
can be developed and tested without a target, and so anyone can try `tiktik check`
without installing the SDP. Captures produced here are labelled "source": "simulator".
Replace them with real captures from a QNX 8.0 target before submission.
"""

from __future__ import annotations

import gzip
import json
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Optional

US = 1_000
MS = 1_000_000
SEC = 1_000_000_000


@dataclass(eq=False)
class SimThread:
    pid: int
    tid: int
    pname: str
    tname: str
    base: int
    policy: str = "RR"
    fixed: bool = False  # server channel created with the fixed-priority flag
    state: str = "NEW"
    prio: int = 0
    msg_prio: Optional[int] = None
    remaining: int = 0
    wake: Optional[int] = None
    gen: Any = None
    result: Any = None
    inbox: Optional["SimThread"] = None
    queue: list["SimThread"] = field(default_factory=list)
    owned: list[dict] = field(default_factory=list)
    seq: int = 0


class Sim:
    def __init__(self, seed: int = 7) -> None:
        self.now = 0
        self.rng = random.Random(seed)
        self.threads: list[SimThread] = []
        self.events: list[dict] = []
        self.sems: dict[str, dict] = {}
        self.mutexes: dict[str, dict] = {}
        self.idle = SimThread(1, 1, "procnto", "idle", 0)
        self.running: Optional[SimThread] = None
        self._seq = 0

    # ------------------------------------------------------------ building
    def spawn(self, pid: int, tid: int, pname: str, tname: str, prio: int,
              behaviour: Callable[[SimThread], Any], policy: str = "RR", fixed: bool = False) -> SimThread:
        th = SimThread(pid, tid, pname, tname, prio, policy, fixed)
        th.prio = prio
        th.gen = behaviour(th)
        self.threads.append(th)
        return th

    def jit(self, ns: int, pct: float = 0.04) -> int:
        return max(1, int(ns * (1 + self.rng.uniform(-pct, pct))))

    # ------------------------------------------------------------- events
    def _emit(self, th: SimThread, cls: str, name: str, args: Optional[dict] = None, prio: bool = False) -> None:
        ev: dict = {"k": "ev", "t": self.now, "cpu": 0, "c": cls, "e": name, "pid": th.pid, "tid": th.tid}
        if prio:
            ev["prio"] = th.prio
        if args:
            ev["a"] = args
        self.events.append(ev)

    def _set(self, th: SimThread, state: str) -> None:
        if th.state == state:
            return
        th.state = state
        if state == "READY":
            self._seq += 1
            th.seq = self._seq
        self._emit(th, "THREAD", "TH" + state, prio=True)

    def _recompute(self, th: SimThread) -> None:
        prio = th.msg_prio if th.msg_prio is not None else th.base
        for m in th.owned:
            for w in m["waiters"]:
                prio = max(prio, w.prio)
        th.prio = prio

    # ---------------------------------------------------------- scheduling
    def _pick(self) -> SimThread:
        best = None
        for th in self.threads:
            if th.state not in ("READY", "RUNNING"):
                continue
            rank = (th.prio, th is self.running, -th.seq)
            if best is None or rank > best[0]:
                best = (rank, th)
        return best[1] if best else self.idle

    def _next_wake(self) -> Optional[int]:
        wakes = [th.wake for th in self.threads if th.state == "NANOSLEEP" and th.wake is not None]
        return min(wakes) if wakes else None

    def run(self, duration: int) -> list[dict]:
        for th in self.threads:
            self._set(th, "READY")
        self._set(self.idle, "READY")
        while self.now < duration:
            for th in self.threads:
                if th.state == "NANOSLEEP" and th.wake is not None and th.wake <= self.now:
                    th.wake = None
                    self._set(th, "READY")
            cur = self._pick()
            if cur is not self.running:
                if self.running is not None and self.running.state == "RUNNING":
                    self._set(self.running, "READY")
                self.running = cur
            self._set(cur, "RUNNING")
            if cur is self.idle:
                nxt = self._next_wake()
                self.now = min(duration, nxt) if nxt is not None else duration
                continue
            if cur.remaining > 0:
                until = self.now + cur.remaining
                nxt = self._next_wake()
                if nxt is not None and nxt < until:
                    until = nxt
                until = min(until, duration)
                cur.remaining -= until - self.now
                self.now = until
                continue
            self._step(cur)
        return self.events

    # ------------------------------------------------------------- actions
    def _step(self, th: SimThread) -> None:
        if th.inbox is not None:
            client, th.inbox = th.inbox, None
            self._emit(th, "COMM", "REC_MESSAGE", {"from_pid": client.pid, "from_tid": client.tid})
            th.result = client
        try:
            act = th.gen.send(th.result)
        except StopIteration:
            self._set(th, "DEAD")
            return
        th.result = None
        op = act[0]
        if op == "run":
            th.remaining = act[1]
        elif op == "sleep_until":
            if act[1] > self.now:
                th.wake = act[1]
                self._set(th, "NANOSLEEP")
        elif op == "mark":
            self._emit(th, "USER", "MARK", {"name": act[1]})
        elif op == "sem_wait":
            sem = self.sems.setdefault(act[1], {"count": 1, "waiters": []})
            self._emit(th, "SYNC", "SEM_WAIT", {"obj": act[1]})
            if sem["count"] > 0:
                sem["count"] -= 1
            else:
                sem["waiters"].append(th)
                self._set(th, "SEM")
        elif op == "sem_post":
            sem = self.sems[act[1]]
            self._emit(th, "SYNC", "SEM_POST", {"obj": act[1]})
            if sem["waiters"]:
                nxt = max(sem["waiters"], key=lambda w: w.prio)
                sem["waiters"].remove(nxt)
                self._set(nxt, "READY")
            else:
                sem["count"] += 1
        elif op == "lock":
            m = self.mutexes.setdefault(act[1], {"owner": None, "waiters": [], "name": act[1]})
            if m["owner"] is None:  # uncontended: stays in user space, no kernel event
                m["owner"] = th
                th.owned.append(m)
            else:
                self._emit(th, "SYNC", "MUTEX_LOCK", {"obj": act[1]})
                m["waiters"].append(th)
                self._set(th, "MUTEX")
                self._recompute(m["owner"])  # priority inheritance
        elif op == "unlock":
            m = self.mutexes[act[1]]
            th.owned.remove(m)
            if m["waiters"]:
                self._emit(th, "SYNC", "MUTEX_UNLOCK", {"obj": act[1]})
                nxt = max(m["waiters"], key=lambda w: w.prio)
                m["waiters"].remove(nxt)
                m["owner"] = nxt
                nxt.owned.append(m)
                self._set(nxt, "READY")
            else:
                m["owner"] = None
            self._recompute(th)
        elif op == "send":
            server: SimThread = act[1]
            self._emit(th, "COMM", "SND_MESSAGE", {"to_pid": server.pid})
            if server.state == "RECEIVE":
                server.inbox = th
                if not server.fixed:
                    server.msg_prio = th.prio
                    self._recompute(server)
                self._set(th, "REPLY")
                self._set(server, "READY")
            else:
                server.queue.append(th)
                if not server.fixed and th.prio > server.prio:
                    server.msg_prio = th.prio
                    self._recompute(server)
                self._set(th, "SEND")
        elif op == "receive":
            if th.queue:
                client = max(th.queue, key=lambda c: c.prio)
                th.queue.remove(client)
                if not th.fixed:
                    th.msg_prio = client.prio
                    self._recompute(th)
                self._set(client, "REPLY")
                self._emit(th, "COMM", "REC_MESSAGE", {"from_pid": client.pid, "from_tid": client.tid})
                th.result = client
            else:
                self._set(th, "RECEIVE")
        elif op == "reply":
            client = act[1]
            self._emit(th, "COMM", "REPLY_MESSAGE", {"to_pid": client.pid, "to_tid": client.tid})
            self._set(client, "READY")
        else:
            raise ValueError(f"unknown action {op!r}")


BUGS = ("none", "sem-lock", "fixed-prio", "hog")


def brake_by_wire(bug: str = "none", duration: int = 5 * SEC, seed: int = 7) -> list[dict]:
    """The demo system: pedal sensor -> brake controller, with telemetry and diagnostics."""
    if bug not in BUGS:
        raise ValueError(f"unknown bug '{bug}', choose one of: {', '.join(BUGS)}")
    sim = Sim(seed)
    period = 5 * MS
    state_lock = "0x80a3c10"
    take, give = ("sem_wait", "sem_post") if bug == "sem-lock" else ("lock", "unlock")
    refs: dict[str, SimThread] = {}

    def sensor(me: SimThread):
        nxt = period
        while True:
            yield ("sleep_until", nxt)
            while nxt <= sim.now:
                nxt += period
            yield ("run", sim.jit(20 * US))
            yield ("mark", "pedal_sample")
            yield ("send", refs["ctrl"])
            yield ("run", sim.jit(10 * US))

    def ctrl(me: SimThread):
        while True:
            client = yield ("receive",)
            yield ("run", sim.jit(150 * US))
            yield (take, state_lock)
            yield ("run", sim.jit(30 * US))
            yield (give, state_lock)
            yield ("send", refs["status"])
            yield ("mark", "brake_cmd_out")
            yield ("reply", client)

    def telemetry(me: SimThread):
        nxt = 1500 * US
        while True:
            yield ("sleep_until", nxt)
            nxt += 200 * MS
            yield ("run", sim.jit(25 * MS))

    def logger(me: SimThread):
        nxt = 1 * MS
        while True:
            yield ("sleep_until", nxt)
            nxt += 200 * MS
            yield (take, state_lock)
            yield ("run", sim.jit(1000 * US, 0.02))
            yield (give, state_lock)
            yield ("run", sim.jit(100 * US))

    def status_srv(me: SimThread):
        while True:
            client = yield ("receive",)
            yield ("run", sim.jit(100 * US))
            yield ("reply", client)

    sim.spawn(4090, 1, "pedal_sensor", "sample", 45, sensor)
    refs["ctrl"] = sim.spawn(4101, 2, "brake_ctrl", "ctrl_loop", 40, ctrl)
    if bug == "hog":
        sim.spawn(4120, 1, "telemetry", "compress", 50, telemetry, policy="FIFO")
    else:
        sim.spawn(4120, 1, "telemetry", "compress", 20, telemetry)
    sim.spawn(4133, 1, "diag_logger", "main", 10, logger)
    refs["status"] = sim.spawn(4133, 2, "diag_logger", "status_srv", 10, status_srv, fixed=(bug == "fixed-prio"))

    events = sim.run(duration)
    records: list[dict] = [{
        "k": "meta", "os": "QNX", "release": "8.0.0", "machine": "x86_64", "cpus": 1,
        "virtual": True, "source": "simulator", "scenario": f"brake-by-wire/{bug}",
    }]
    for th in [sim.idle, *sim.threads]:
        records.append({"k": "thr", "pid": th.pid, "tid": th.tid, "pname": th.pname,
                        "tname": th.tname, "prio": th.base, "policy": th.policy})
    records.extend(events)
    records.append({"k": "end", "events": len(events), "dropped": 0})
    return records


def write_ndjson(records: list[dict], path: str | Path) -> None:
    path = Path(path)
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "wt", encoding="utf-8") as fh:
        for rec in records:
            fh.write(json.dumps(rec, separators=(",", ":")) + "\n")
