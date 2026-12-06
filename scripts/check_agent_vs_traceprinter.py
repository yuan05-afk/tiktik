#!/usr/bin/env python3
"""Check tiktik-agent output against QNX's own traceprinter, field by field.

Both tools read the same .kev capture:

    traceprinter -f capture.kev > capture.txt          # on the host, from the QNX SDP
    tiktik-agent parse capture.kev > capture.ndjson     # on the target
    python3 scripts/check_agent_vs_traceprinter.py capture.txt capture.ndjson

For every event kind the agent emits, the script rebuilds the same normalized record
from traceprinter text and compares them in order: count, pid, tid, priority, sync
object, message ids, mark names, and time (to the nanosecond). Exit 0 only if every
record matches. traceprinter is the reference; nothing here is guessed from documentation.
"""
import json
import re
import sys
from collections import Counter

HEAD = re.compile(r"^t:0x([0-9a-f]+) CPU:(\d+) (\S+)\s*:(\S+)\s?(.*)$")
FIELD = re.compile(r"([A-Za-z_][\w\[\]\(\)>.-]*):(\"[^\"]*\"|\S+)")
SYNC = {"SYNC_MUTEX_LOCK": "MUTEX_LOCK", "SYNC_MUTEX_UNLOCK": "MUTEX_UNLOCK",
        "SYNC_SEM_WAIT": "SEM_WAIT", "SYNC_SEM_POST": "SEM_POST"}
MARK_CODE = "EVENT:77"  # TIKTIK_EVENT_MARK = _NTO_TRACE_USERFIRST + 77
# Thread lifecycle events, not states a thread waits in; the agent does not emit them.
NOT_STATES = {"THCREATE", "THDESTROY"}


def read_traceprinter(path):
    cps, events, cur = None, [], None
    for line in open(path, errors="replace"):
        if "TRACE_CYCLES_PER_SEC::" in line:
            cps = int(line.split("::")[1])
            continue
        m = HEAD.match(line)
        if m:
            cur = {"cyc": int(m.group(1), 16), "cpu": int(m.group(2)), "cls": m.group(3),
                   "name": m.group(4), "text": m.group(5), "f": dict(FIELD.findall(m.group(5)))}
            events.append(cur)
        elif cur is not None and line.startswith(" "):
            cur["f"].update(FIELD.findall(line))
    return cps, events


def mark_name(e):
    if "STR" in e["f"]:
        return e["f"]["STR"].strip('"')
    raw = b"".join(int(e["f"][f"d{i}"], 16).to_bytes(4, "little") for i in range(8) if f"d{i}" in e["f"])
    return raw.split(b"\0")[0].decode(errors="replace")


def normalize(cps, events):
    """Rebuild what the agent should print, using only traceprinter text."""
    cur, out = {}, []
    for e in events:
        f, cls, name = e["f"], e["cls"], e["name"]
        rec = None
        if cls == "THREAD" and name.startswith("TH") and name not in NOT_STATES and "pid" in f:
            rec = {"c": "THREAD", "e": name, "pid": int(f["pid"]), "tid": int(f["tid"])}
            if "priority" in f:
                rec["prio"] = int(f["priority"])
            if name == "THRUNNING":
                cur[e["cpu"]] = (rec["pid"], rec["tid"])
        elif cls == "COMM" and name in ("SND_MESSAGE", "REC_MESSAGE", "REPLY_MESSAGE"):
            if name == "SND_MESSAGE":
                a = {"rcvid": int(f["rcvid"], 16), "to_pid": int(f["pid"])}
            elif name == "REC_MESSAGE":
                a = {"rcvid": int(f["rcvid"], 16)}
            else:
                a = {"to_tid": int(f["tid"]), "to_pid": int(f["pid"])}
            rec = {"c": "COMM", "e": name, "a": a}
        elif cls == "KER_CALL" and name.split("/")[0] in SYNC:
            rec = {"c": "SYNC", "e": SYNC[name.split("/")[0]], "a": {"obj": int(f["sync_p"], 16)}}
        elif cls == "USREVENT" and name == MARK_CODE:
            rec = {"c": "USER", "e": "MARK", "a": {"name": mark_name(e)}}
        if rec is None:
            continue
        if "pid" not in rec:  # the agent attributes these to the thread running on that CPU
            if e["cpu"] not in cur:
                continue
            rec["pid"], rec["tid"] = cur[e["cpu"]]
        rec["cyc"], rec["cpu"] = e["cyc"], e["cpu"]
        out.append(rec)
    return out


def main(txt, ndjson):
    cps, tp_events = read_traceprinter(txt)
    want = normalize(cps, tp_events)
    got = [r for r in map(json.loads, open(ndjson)) if r["k"] == "ev"]
    shared = 0
    for i, r in enumerate(got):
        if r["c"] != "SYNC":
            continue
        if r["a"]["obj"].startswith("shm:"):
            # The agent replaced the per-process address with the shared memory object
            # identity (procfs); traceprinter only has the address, so copy it across.
            shared += 1
            if i < len(want) and want[i]["c"] == "SYNC":
                r["a"]["obj"] = want[i]["a"]["obj"]
        else:
            r["a"]["obj"] = int(r["a"]["obj"], 16)

    problems = []
    by_kind_w, by_kind_g = Counter((r["c"], r["e"]) for r in want), Counter((r["c"], r["e"]) for r in got)
    for kind in sorted(set(by_kind_w) | set(by_kind_g)):
        if by_kind_w[kind] != by_kind_g[kind]:
            problems.append(f"count {kind}: traceprinter {by_kind_w[kind]}, agent {by_kind_g[kind]}")

    # Time: both sides measured from the same first event.
    w0, g0 = want[0]["cyc"], got[0]["t"]
    worst_ns = 0
    for i, (w, g) in enumerate(zip(want, got)):
        for key in ("c", "e", "cpu", "pid", "tid", "prio", "a"):
            if key in w and w[key] != g.get(key):
                problems.append(f"record {i} {w['c']}/{w['e']}: {key} traceprinter={w[key]!r} agent={g.get(key)!r}")
        want_ns = (w["cyc"] - w0) * 1_000_000_000 // cps
        worst_ns = max(worst_ns, abs((g["t"] - g0) - want_ns))
    if worst_ns > 1:
        problems.append(f"time: worst difference {worst_ns} ns")

    print(f"traceprinter: {len(tp_events)} events, {len(want)} of the kinds the agent emits")
    print(f"agent:        {len(got)} events")
    for kind in sorted(by_kind_w):
        print(f"  {by_kind_w[kind]:6d}  {kind[0]}/{kind[1]}")
    print(f"worst time difference: {worst_ns} ns")
    if shared:
        print(f"{shared} sync events in shared memory: object shown as shm:<dev>:<ino>:<offset>, "
              "address not compared")
    if problems:
        print(f"MISMATCH ({len(problems)}):")
        for p in problems[:30]:
            print("  " + p)
        return 1
    print("MATCH: every record agrees with traceprinter")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1], sys.argv[2]))
