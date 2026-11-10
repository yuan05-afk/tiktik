# Milestone 0 findings

Every entry records the command that was run and what was observed. Where a finding contradicts the PRD, the finding wins and the PRD change is listed at the end.

## 1. Host environment (2026-11-10)

| Item | Observed |
|---|---|
| Machine | Acer Nitro AN515-57, i5-11400H (6 cores / 12 threads), 15.8 GB RAM |
| Windows | Windows 11 Home 10.0.26200 |
| Linux host | WSL2 2.5.10, kernel `6.6.87.2-microsoft-standard-WSL2`, Ubuntu 24.04.4 LTS, systemd on, WSLg on, NAT networking |
| WSL resources | 7.6 GiB RAM (WSL default of half the host), 12 vCPUs, 954 GB free on `/` |
| Repo location | `~/tiktik` on the WSL ext4 filesystem (moved from `C:\Users\Yuan\documents\qnx hackathon\tiktik`) |

### Nested KVM inside WSL2

```
$ grep -c -w vmx /proc/cpuinfo
24
$ cat /sys/module/kvm_intel/parameters/nested
Y
$ ls -l /dev/kvm
crw-rw---- 1 root kvm 10, 232 Nov 10 09:35 /dev/kvm
$ zcat /proc/config.gz | grep -E '^CONFIG_(TUN|BRIDGE|KVM|KVM_INTEL)='
CONFIG_KVM=m
CONFIG_KVM_INTEL=m
CONFIG_BRIDGE=m
CONFIG_TUN=m
```

`/dev/kvm` was initially not usable (`PermissionError: [Errno 13]`) because the user was not in the `kvm` group. After `sudo usermod -aG kvm $USER` and `wsl --shutdown`, a direct ioctl test succeeds:

```
$ python3 kvmtest.py          # opens /dev/kvm, KVM_GET_API_VERSION, KVM_CREATE_VM
KVM_GET_API_VERSION = 12
KVM_CREATE_VM fd = 4 -> KVM usable
```

Windows WMI reports `VirtualizationFirmwareEnabled: False`; that is expected while Hyper-V owns VT-x and is not a problem.

**Decision: WSL2, not dual-boot.** Everything needed works without repartitioning. Risk: the QNX guest runs under nested virtualization (Hyper-V → WSL2 → KVM), which adds timing jitter. Durations on QEMU are already labelled indicative; if the 10-run soak is flaky, dual-boot is the fallback.

### Host packages

`build-essential`, `python3-venv`, `python3-pip`, `qemu-system-x86` installed with apt. QEMU 8.2.2, GNU Make 4.3, gcc 13.3.0, Python 3.12.3. Ubuntu 24.04 refuses system-wide `pip install` (PEP 668), so the host package lives in `~/tiktik/.venv`.

## 2. Host side baseline

```
$ python3 -m venv .venv && . .venv/bin/activate && pip install -e "host[dev]"
$ cd host && pytest -q
44 passed in 0.66s
$ scripts/demo.sh sim
sem-lock: 1 pass, 4 fail (brake-latency classified unbounded priority inversion)
none:     5 pass
exit=0
```

`pip install` prints setuptools deprecation warnings: `project.license` as a TOML table is deprecated, and `tiktik.templates` is not listed in `packages`. Harmless today; the licence table stops being supported by setuptools on 2027-02-18.

## 3. SDP install and QEMU target

Sources used (official): QNX blog "Using QNX SDP 8.0 with WSL2 on Windows"; QNX Everywhere "Quick Start Target Image for QEMU Guide"; `mkqnximage` in the SDP 8.0 Utilities Reference.

Facts taken from the `mkqnximage` reference (to be confirmed on the running image):

- QEMU on an Ubuntu host is supported for x86_64 and AArch64 guests.
- Images include users `root`, `qnxuser`, `user1`..`user6`; each password equals the user name. sshd permits root logins.
- `--run=-h` runs headless with console output in `output/qemu.out`; `--getip` waits for boot and prints the IP; `--stop` stops it.
- Filesystems: `/system` (may be read-only) and `/data` (always read-write). Nothing is mounted at `/` except possibly the IFS.

_Pending: install log, image options, boot output, ssh check._

Licence status (2026-11-10): myQNX account created; free non-commercial SDP 8.0 licence requested, not yet issued. The licence manager shows "No Data to Display" until QNX processes it.

## 4. Documentation pre-check of every VERIFY item (no SDP yet)

Done while waiting for the licence. Source: QNX SDP 8.0 online docs (C Library Reference; SAT User's Guide, appendix "Current Trace Events and Data", pages updated June 2026). Documentation is not the headers: everything below still has to compile with `qcc` and match `traceprinter`, but nothing below is a guess any more except where marked **open**.

### traceparser API (C Library Reference)

| Item | Documented | Draft | Result |
|---|---|---|---|
| `traceparser_init(struct traceparser_state *)` | returns state or NULL | `traceparser_init(NULL)` | matches |
| `traceparser_cs(state, userdata, tracep_callb_func_t, unsigned class, unsigned event)` | per-event callback | not used | now used for every event |
| `traceparser_cs_range(state, userdata, fn, class, first, last)` | inclusive range in one class; event may be ORed with `_NTO_TRACE_KERCALL64` to match only 64-bit kernel-call events | used for all classes | kept only for the user-event range |
| Callback | `int fn(struct traceparser_state *, void *userdata, unsigned header, unsigned timestamp, unsigned *darray, unsigned darray_count)`; timestamp is the low 32 bits | first parameter typed `tp_state_t` | changed to the documented `struct traceparser_state *` |
| `traceparser(state, userdata, filename)` | 0 / -1 | matches | matches |
| `traceparser_destroy(struct traceparser_state **)` | | `traceparser_destroy(&tp)` | matches |
| `traceparser_get_info()` | `_TRACEPARSER_INFO_CYCLES_PER_SEC`, `_CPU_NUM`, `_SYS_RELEASE`, `_MACHINE`, … from the trace file header | not used | **open**: return types not documented; check `<sys/traceparser.h>`. Would let `tiktik check` trust the file instead of the live syspage. |
| Link | `-l traceparser` | `LDLIBS = -ltraceparser` | matches |

### Event data layouts (SAT appendix; `ev[n]` = `darray[n]`)

| Event | Fast | Wide | Draft | Result |
|---|---|---|---|---|
| `_NTO_TRACE_CONTROLTIME` | msbtime, lsbtime | same | `ev[0]` = msb | matches |
| `_NTO_TRACE_CONTROLDROPPED` | dropped_events | same | not handled; agent printed `dropped: 0` always | **fixed**: agent now sums it |
| `_NTO_TRACE_PROCCREATE_NAME` | ppid, pid, name | same | pid `ev[1]`, name from `ev[2]` | matches; name now copied into a bounded, terminated buffer before `basename()` |
| `_NTO_TRACE_PROCTHREAD_NAME` (PROCESS class) | pid, tid, name | same | matches | matches |
| All `_NTO_TRACE_TH*` states | pid, tid | pid, tid, priority, policy | `ev[2]` = priority in wide | matches. `THWAITPAGE` was missing; added |
| `_NTO_TRACE_COMM_SMSG` | rcvid, pid | same | `to_pid` = `ev[1]` | **open**: docs do not say whose pid |
| `_NTO_TRACE_COMM_RMSG` | rcvid, pid | same | `from_pid` = `ev[1]` | **open**: same question |
| `_NTO_TRACE_COMM_REPLY` | tid, pid | same | `to_tid`, `to_pid` | matches order; direction **open** |
| `__KER_SYNC_MUTEX_LOCK` entry | sync_p, owner | sync_p, count, owner | `ev[0]` = object | matches for 32-bit events |
| `__KER_SYNC_MUTEX_UNLOCK` entry | sync_p, owner | sync_p, count, owner | | matches |
| `__KER_SYNC_SEM_WAIT` entry | sync_p, count | sync_p, try, count, owner | | matches |
| `__KER_SYNC_SEM_POST` entry | sync_p, count | sync_p, count, owner | | matches |
| Same four `\|_NTO_TRACE_KERCALL64` | sync_p (64) [, owner] | sync_p (64), … | **not registered at all** | **fixed**: registered separately; pointer = `ev[1]<<32 \| ev[0]`, word order **open** |

Probable bug found: on a 64-bit target the sync calls are likely to arrive only in their `_NTO_TRACE_KERCALL64` form, so the first draft's sync callback may never have fired on QEMU x86_64, and every semaphore/mutex object address would have been missing from the blame chain.

Useful for later (not used yet): wide `SYNC_MUTEX_LOCK` carries the mutex **owner**, and the wide exit event of `MsgReceivev` carries the sender's `info->pid`, `info->tid` and `info->priority`. Both would let the blame engine name the holder directly instead of inferring it. Adding them means new optional fields in `docs/events.md`; deferred until the basic stream works.

### Timestamps (SAT "Timestamps", "Control class")

- Each event carries only the 32 LSB of the 64-bit clock; `CONTROLTIME` carries msb and lsb and is emitted on rollover **and** at every new buffer.
- Events are not guaranteed to be in time order; combine events may be interlaced and buffer overruns scramble blocks.
- The first draft applied the newest `CONTROLTIME` msb to every later event. An event stamped just before a rollover but delivered after it would jump forward by 2^32 cycles (about 1.8 s at 2.4 GHz). **Fixed** in `agent/src/timebase.h`: each event takes the high bits that put it closest to the previous event. Events before the first `CONTROLTIME` are counted into `dropped`, never guessed. Host unit test: `make -C agent test` (also in CI); the test fails against the old logic.

### tracelogger (Utilities Reference)

- Must run as root; only one instance at a time; QNX 8.0 ships only instrumented `procnto`.
- `-w` wide; `-s num` seconds (whole seconds only); `-f file` (default `/dev/shmem/tracebuffer.kev`; `-f -` streams to stdout); `-F num` disables a class (1 kernel calls, 2 interrupts, 3 process, 4 thread, 6 comm, 7 system); `-k` kernel buffers per CPU (default 8 × ~16 KB); `-b` logger buffers (default 64); `-M -S size` writes to shared memory.
- Without daemon mode, tracelogger clears filters and enables **all** classes, then applies `-F` and `-w`.
- **Open:** the default mode is iterations with `-n 32` buffers. Whether `-s 5` alone still stops after 32 buffers (~512 KB) is not stated. A busy wide-mode capture could fill that in well under 5 s and end early without an error. First on-target test: compare the last event time with the requested duration.
- `TraceEvent(_NTO_TRACE_START)` emits initial system state ("thread IDs and names of processes"); `_NTO_TRACE_STARTNOSTATE` suppresses it. **Open:** whether thread names (not only process names) for threads named before the capture appear. The demo names its threads during warm-up, so if they do not, the agent needs the `/proc` snapshot (PRD A-3) before `tiktik run` can show `brake_ctrl/ctrl_loop`.

### Other APIs used by the agent and the demo

| API | Documented (8.0) | Draft | Result |
|---|---|---|---|
| `ThreadCtl(_NTO_TCTL_RUNMASK, (void *)runmask)` | runmask is a `uint64_t` cast to `void *`; must match a CPU cluster defined by the system | `(void *)0x1`, return value ignored | matches; now checked, cast via `uintptr_t` |
| `pthread_setname_np(pthread_t, const char *)` | returns EOK / E2BIG / EPERM / ESRCH; max `_NTO_THREAD_NAME_MAX` | return ignored | now checked |
| `ChannelCreate(_NTO_CHF_FIXED_PRIORITY)` | "Suppress priority inheritance when receiving messages" | seeded bug | matches the intended bug |
| Default mutex protocol | `PTHREAD_PRIO_INHERIT` (`pthread_mutexattr_init`) | relied on by the `none` build | matches |
| `rcvid_t MsgReceive(int, void *, size_t, struct _msg_info *)` | | | matches |
| `int MsgReceivePulse(int, void *, size_t, struct _msg_info *)` | | | matches |
| `int MsgReply(rcvid_t, long, const void *, size_t)` | | | matches |
| `int ConnectAttach(uint32_t, pid_t, int, unsigned, int)` | | | matches |
| `SYSPAGE_ENTRY(qtime)->cycles_per_sec` | `uint64_t` | | matches |
| `_syspage_ptr->num_cpu` | docs prefer `SYSPAGE_ENTRY()`/functions over `_syspage_ptr` | | **open**: check the header |
| `trace_logf(int code, const char *fmt, ...)` | code in `_NTO_TRACE_USERFIRST.._NTO_TRACE_USERLAST`; class `_NTO_TRACE_USER`; no floating-point formats | `USERFIRST + 77` | **open**: range limits and where the string sits in `darray` |
| `CLOCK_THREAD_CPUTIME_ID` | supported | `burn_us()` relies on it for 10–150 µs bursts | **open**: resolution on the target |

### On-target checklist (in order, once the image boots)

1. `uname -a`; `pidin info`; `ls /system/bin/tracelogger /system/bin/traceprinter` (or `which`).
2. Build `examples/m0` with `qcc`; run `hello` on the target.
3. Run `block10` under `tracelogger -w -s 3 -f /dev/shmem/m0.kev`; `traceprinter -f /dev/shmem/m0.kev > m0.txt`. Expect `waiter` in `THMUTEX` ~8 ms per round and `holder` boosted to 30.
4. In `m0.txt`, answer each **open** row above: COMM pid direction, KERCALL64 word order, user-string payload, thread names for pre-existing threads, last event time vs `-s`.
5. Compile the agent with `-Wall -Wextra -Werror`; run it on the same `.kev`; diff its NDJSON against `traceprinter` event by event.
