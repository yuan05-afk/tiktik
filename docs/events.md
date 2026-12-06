# Normalized event stream

The agent prints one JSON object per line (NDJSON). The host accepts `.ndjson` and `.ndjson.gz`. Only the agent knows raw kernel event layouts; everything else consumes this format.

## Records

| `k` | Fields | Meaning |
|---|---|---|
| `meta` | `os`, `release`, `machine`, `cpus`, `cps`, optional `virtual`, `source`, `capture` (`traceevent`: kernel filtered by the agent; `tracelogger`: unfiltered fallback) | One per capture, first line |
| `proc` | `pid`, `name` | Process name |
| `thr` | `pid`, `tid`, optional `pname`, `tname`, `prio` | Thread name and base priority; may appear more than once, later fields win |
| `ev` | `t`, `cpu`, `c`, `e`, `pid`, `tid`, optional `prio`, `a` | One event; `t` is nanoseconds since capture start |
| `end` | `events`, `dropped` | Last line |

## Events (`c` / `e`)

| Class | Event | Arguments (`a`) | Kernel source |
|---|---|---|---|
| `THREAD` | `THRUNNING`, `THREADY`, `THMUTEX`, `THSEM`, `THCONDVAR`, `THSEND`, `THREPLY`, `THRECEIVE`, `THNANOSLEEP`, … | `prio` at top level when known | Thread-state events |
| `SYNC` | `MUTEX_LOCK`, `MUTEX_UNLOCK`, `SEM_WAIT`, `SEM_POST` | `obj`: opaque sync object id, compared as a string. `"0x…"` is the address in the calling process; `"shm:<dev>:<ino>:<offset>"` is an object in shared memory, the same in every process | Entry of the matching kernel call |
| `COMM` | `SND_MESSAGE` | `to_pid`, optional `rcvid` | Message send |
| `COMM` | `REC_MESSAGE` | `rcvid`, optional `from_pid`, `from_tid` | Message receive (emitted by the server thread). The QNX agent sends only `rcvid`; the host pairs it with the `SND_MESSAGE` that has the same `rcvid` |
| `COMM` | `REPLY_MESSAGE` | `to_pid`, optional `to_tid` | Reply (emitted by the server thread) |
| `USER` | `MARK` | `name` | `TIKTIK_MARK()` → `trace_logf()` |

Notes:

- The host strips the `TH` prefix to get the state name (`THSEM` → `SEM`).
- An uncontended mutex lock stays in user space and produces no event. The blame engine therefore identifies a mutex holder by who releases it (medium confidence) unless an acquire event agrees (high confidence).
- `SYNC`, `COMM` and `USER` events carry no thread id in the kernel trace. The agent attributes them to the thread last seen running on that CPU.
- The kernel records a sync object by its virtual address, which differs per process for shared memory. The agent resolves shared addresses with `DCMD_PROC_MAPINFO` on `/proc/<pid>/as` while the processes are still alive (right after the capture). `tiktik-agent parse` on an old file whose processes have exited falls back to addresses.
- `THCREATE` and `THDESTROY` are not emitted: they mark a thread's lifecycle, not a state it waits in.

## Mapping to raw kernel events

Source: QNX SDP 8.0 SAT User's Guide, appendix "Current Trace Events and Data". `d[n]` is the n-th word of the traceparser `darray`. The last column says whether the row has been checked against real `traceprinter` output on a QNX 8.0 target (2026-12-06, QEMU x86_64; `scripts/check_agent_vs_traceprinter.py`). Evidence lives in `docs/m0-findings.md`.

| Normalized | Kernel class / event | Fast | Wide | Agent reads | On target |
|---|---|---|---|---|---|
| (timebase) | `_NTO_TRACE_CONTROL` / `_NTO_TRACE_CONTROLTIME` | msb, lsb | same | `d[0]` msb, `d[1]` lsb | yes |
| `end.dropped` | `_NTO_TRACE_CONTROL` / `_NTO_TRACE_CONTROLDROPPED` | dropped_events | same | sum of `d[0]`, plus events seen before the first CONTROLTIME | yes |
| `proc` | `_NTO_TRACE_PROCESS` / `_NTO_TRACE_PROCCREATE_NAME` | ppid, pid, name | same | `d[1]` pid, name from `d[2]` | yes |
| `thr` | `_NTO_TRACE_PROCESS` / `_NTO_TRACE_PROCTHREAD_NAME` | pid, tid, name | same | `d[0]` pid, `d[1]` tid, name from `d[2]` | yes |
| `THREAD` / `TH*` | `_NTO_TRACE_THREAD` / `_NTO_TRACE_TH*` (one per state) | pid, tid | pid, tid, priority, policy | `d[0]` pid, `d[1]` tid, `d[2]` prio when present | yes |
| `COMM` / `SND_MESSAGE` | `_NTO_TRACE_COMM` / `_NTO_TRACE_COMM_SMSG` | rcvid, pid | same | `d[0]` rcvid, `d[1]` → `to_pid` (the server the message goes to) | yes |
| `COMM` / `REC_MESSAGE` | `_NTO_TRACE_COMM` / `_NTO_TRACE_COMM_RMSG` | rcvid, pid | same | `d[0]` rcvid only. `d[1]` is the receiver's own pid, not the sender's, so it is not used | yes |
| `COMM` / `REPLY_MESSAGE` | `_NTO_TRACE_COMM` / `_NTO_TRACE_COMM_REPLY` | tid, pid | same | `d[0]` → `to_tid`, `d[1]` → `to_pid` | yes |
| `SYNC` / `MUTEX_LOCK` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_MUTEX_LOCK` | sync_p, owner | sync_p, count, owner | `d[0]` → `obj` | yes |
| `SYNC` / `MUTEX_UNLOCK` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_MUTEX_UNLOCK` | sync_p, owner | sync_p, count, owner | `d[0]` → `obj` | yes |
| `SYNC` / `SEM_WAIT` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_SEM_WAIT` | sync_p, count | sync_p, try, count, owner | `d[0]` → `obj` | yes |
| `SYNC` / `SEM_POST` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_SEM_POST` | sync_p, count | sync_p, count, owner | `d[0]` → `obj` | yes |
| `SYNC` / same four, 64-bit | same events `\| _NTO_TRACE_KERCALL64` | sync_p (64) … | sync_p (64), … | `d[1]<<32 \| d[0]` → `obj` (low word first) | yes |
| `USER` / `MARK` | `_NTO_TRACE_USER` / code `_NTO_TRACE_USERFIRST + 77` (`trace_logf`) | string | string | string from `d[0]`, bounded by the event length (an 8-byte name has no NUL) | yes |
