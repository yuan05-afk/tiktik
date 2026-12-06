# Normalized event stream

The agent prints one JSON object per line (NDJSON). The host accepts `.ndjson` and `.ndjson.gz`. Only the agent knows raw kernel event layouts; everything else consumes this format.

## Records

| `k` | Fields | Meaning |
|---|---|---|
| `meta` | `os`, `release`, `machine`, `cpus`, `cps`, optional `virtual`, `source` | One per capture, first line |
| `proc` | `pid`, `name` | Process name |
| `thr` | `pid`, `tid`, optional `pname`, `tname`, `prio` | Thread name and base priority; may appear more than once, later fields win |
| `ev` | `t`, `cpu`, `c`, `e`, `pid`, `tid`, optional `prio`, `a` | One event; `t` is nanoseconds since capture start |
| `end` | `events`, `dropped` | Last line |

## Events (`c` / `e`)

| Class | Event | Arguments (`a`) | Kernel source |
|---|---|---|---|
| `THREAD` | `THRUNNING`, `THREADY`, `THMUTEX`, `THSEM`, `THCONDVAR`, `THSEND`, `THREPLY`, `THRECEIVE`, `THNANOSLEEP`, … | `prio` at top level when known | Thread-state events |
| `SYNC` | `MUTEX_LOCK`, `MUTEX_UNLOCK`, `SEM_WAIT`, `SEM_POST` | `obj`: sync object address | Entry of the matching kernel call |
| `COMM` | `SND_MESSAGE` | `to_pid`, optional `rcvid` | Message send |
| `COMM` | `REC_MESSAGE` | `rcvid`, optional `from_pid`, `from_tid` | Message receive (emitted by the server thread). The QNX agent sends only `rcvid`; the host pairs it with the `SND_MESSAGE` that has the same `rcvid` |
| `COMM` | `REPLY_MESSAGE` | `to_pid`, optional `to_tid` | Reply (emitted by the server thread) |
| `USER` | `MARK` | `name` | `TIKTIK_MARK()` → `trace_logf()` |

Notes:

- The host strips the `TH` prefix to get the state name (`THSEM` → `SEM`).
- An uncontended mutex lock stays in user space and produces no event. The blame engine therefore identifies a mutex holder by who releases it (medium confidence) unless an acquire event agrees (high confidence).
- `SYNC`, `COMM` and `USER` events carry no thread id in the kernel trace. The agent attributes them to the thread last seen running on that CPU.

## Mapping to raw kernel events

Source: QNX SDP 8.0 SAT User's Guide, appendix "Current Trace Events and Data". `d[n]` is the n-th word of the traceparser `darray`. The last column says whether the row has been checked against real `traceprinter` output on a QNX 8.0 target; until it says yes, the row is documentation only. Evidence lives in `docs/m0-findings.md`.

| Normalized | Kernel class / event | Fast | Wide | Agent reads | On target |
|---|---|---|---|---|---|
| (timebase) | `_NTO_TRACE_CONTROL` / `_NTO_TRACE_CONTROLTIME` | msb, lsb | same | `d[0]` msb, `d[1]` lsb | pending |
| `end.dropped` | `_NTO_TRACE_CONTROL` / `_NTO_TRACE_CONTROLDROPPED` | dropped_events | same | sum of `d[0]`, plus events seen before the first CONTROLTIME | pending |
| `proc` | `_NTO_TRACE_PROCESS` / `_NTO_TRACE_PROCCREATE_NAME` | ppid, pid, name | same | `d[1]` pid, name from `d[2]` | pending |
| `thr` | `_NTO_TRACE_PROCESS` / `_NTO_TRACE_PROCTHREAD_NAME` | pid, tid, name | same | `d[0]` pid, `d[1]` tid, name from `d[2]` | pending |
| `THREAD` / `TH*` | `_NTO_TRACE_THREAD` / `_NTO_TRACE_TH*` (one per state) | pid, tid | pid, tid, priority, policy | `d[0]` pid, `d[1]` tid, `d[2]` prio when present | pending |
| `COMM` / `SND_MESSAGE` | `_NTO_TRACE_COMM` / `_NTO_TRACE_COMM_SMSG` | rcvid, pid | same | `d[0]` rcvid, `d[1]` → `to_pid` (direction open) | pending |
| `COMM` / `REC_MESSAGE` | `_NTO_TRACE_COMM` / `_NTO_TRACE_COMM_RMSG` | rcvid, pid | same | `d[0]` rcvid only. `d[1]` is the receiver's own pid, not the sender's, so it is not used | pending |
| `COMM` / `REPLY_MESSAGE` | `_NTO_TRACE_COMM` / `_NTO_TRACE_COMM_REPLY` | tid, pid | same | `d[0]` → `to_tid`, `d[1]` → `to_pid` | pending |
| `SYNC` / `MUTEX_LOCK` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_MUTEX_LOCK` | sync_p, owner | sync_p, count, owner | `d[0]` → `obj` | pending |
| `SYNC` / `MUTEX_UNLOCK` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_MUTEX_UNLOCK` | sync_p, owner | sync_p, count, owner | `d[0]` → `obj` | pending |
| `SYNC` / `SEM_WAIT` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_SEM_WAIT` | sync_p, count | sync_p, try, count, owner | `d[0]` → `obj` | pending |
| `SYNC` / `SEM_POST` | `_NTO_TRACE_KERCALLENTER` / `__KER_SYNC_SEM_POST` | sync_p, count | sync_p, count, owner | `d[0]` → `obj` | pending |
| `SYNC` / same four, 64-bit | same events `\| _NTO_TRACE_KERCALL64` | sync_p (64) … | sync_p (64), … | `d[1]<<32 \| d[0]` → `obj` (word order open) | pending |
| `USER` / `MARK` | `_NTO_TRACE_USER` / code `_NTO_TRACE_USERFIRST + 77` (`trace_logf`) | string | string | string from `d[0]` (location open) | pending |
