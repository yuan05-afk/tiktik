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
| `COMM` | `REC_MESSAGE` | `from_pid`, optional `from_tid`, `rcvid` | Message receive (emitted by the server thread) |
| `COMM` | `REPLY_MESSAGE` | `to_pid`, optional `to_tid` | Reply (emitted by the server thread) |
| `USER` | `MARK` | `name` | `TIKTIK_MARK()` → `trace_logf()` |

Notes:

- The host strips the `TH` prefix to get the state name (`THSEM` → `SEM`).
- An uncontended mutex lock stays in user space and produces no event. The blame engine therefore identifies a mutex holder by who releases it (medium confidence) unless an acquire event agrees (high confidence).
- `SYNC`, `COMM` and `USER` events carry no thread id in the kernel trace. The agent attributes them to the thread last seen running on that CPU.

## Mapping to raw kernel events

To be filled in during Milestone 0 from real `traceprinter` output: for each row above, the kernel class and event name, fast vs wide mode, and which data word holds each argument.
