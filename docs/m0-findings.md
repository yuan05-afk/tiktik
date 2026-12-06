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

### What actually happened (2026-12-06)

- Licence: requested 2026-11-10, issued later ("QNX SDP 8.0 – Perpetual – Developer License – Non-Commercial Single-User"). It had to be **accepted and then deployed to our own email** in the myQNX License Manager before downloads worked.
- QNX Software Center 2.0.4 for Linux hosts (`qnx-setup-2.0.4-202501021438-linux.run`, Makeself archive, MD5 checked by `--check`) installed into `~/qnx/qnxsoftwarecenter` with `agree-to-license-terms disable-auto-start ~/qnx`.
- **The command-line client could not log in.** `qnxsoftwarecenter_clt -myqnx.user … -myqnx.password … -installBaseline com.qnx.qnx800` failed with `Authentication failed, check credentials and try again` (its log shows `POST /account/plogin.html` → 200 but the login treated as failed) although the same password worked on qnx.com. The **GUI** (`~/qnx/qnxsoftwarecenter/qnxsoftwarecenter`, shown on Windows through WSLg) logged in fine and installed "QNX Software Development Platform 8.0 (8.0 Build 141)" into `~/qnx800` (3.6 GB, target architectures x86, x86_64, aarch64le). Worth asking about in the QNX Discord.
- `source ~/qnx800/qnxsdp-env.sh && qcc` → `cc: no files to process`. Present: `mkqnximage`, host `traceprinter`, target `tracelogger`, `libtraceparser.a/.so`, `<sys/traceparser.h>`.
- QEMU networking: `mkqnximage` needs `qemu-bridge-helper` setuid root, `allow virbr0` in `/etc/qemu/bridge.conf`, and libvirt's `default` network active (dnsmasq for DHCP). A stale `virbr0` without dnsmasq had to be deleted before `virsh net-start default` worked. The SDP's own `host/common/mkqnximage/qemu/net.sh` does the helper and bridge.conf part.
- Image: `mkdir -p ~/qnx-images/qemu && cd ~/qnx-images/qemu && mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --hostname=tiktik-qemu --noprompt`, then `mkqnximage --run=-h`. Defaults: 2 CPUs, 1 GB, DHCP, kernel `procnto-smp-instr` (instrumented). **Root ssh needs `--ssh-ident`** (sshd disallows password logins). `tracelogger` is in the image; `traceprinter` and `libtraceparser.so` are not (the agent links traceparser statically; traceprinter runs on the host).
- Boot console (`output/qemu.out`) ends with `Startup complete`; `mkqnximage --getip` → `192.168.122.123`; `ssh root@…  uname -a` → `QNX tiktik-qemu 8.0.0 2026/10/30-09:10:05EDT x86pc x86_64`; `pidin info` → 2 × 2688 MHz, 1023 MB.
- `/data` is a 63 MB read-write partition; `/tmp` links to `/data/var/tmp`; `/dev/shmem` (RAM) is used for `.kev` files.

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

## 5. On the target (2026-12-06, QNX 8.0.0 QEMU x86_64, 2 CPUs, KVM inside WSL2)

### Build

`hello`, `block10`, the four demo programs and the agent all compile with `qcc -Vgcc_ntox86_64 -std=gnu11 -O2 -Wall -Wextra -Werror`. `hello` prints `hello from QNX 8.0.0 x86pc`.

### First hand capture: 3.1 million events dropped

`tracelogger -w -s 4 -f /dev/shmem/m0.kev` while `block10` ran, then host `traceprinter -f m0.kev`:

```
TRACE_CYCLES_PER_SEC:: 2688392121
TRACE_CPU_NUM:: 2
TRACE_KERNEL_VERSION:: 2.8.0
...
t:0x7cb6669f4e CPU:00 CONTROL :DROPPED dropped_events = 165558      (20 such events, 3,123,708 in total)
 38062 KER_CALL CLOCK_TIME/65        <- all from block10's holder thread
```

Cause: `clock_gettime(CLOCK_THREAD_CPUTIME_ID)` is a `ClockTime()` kernel call on QNX (`KER_CALL CLOCK_TIME/65 id:4`). The CPU-burn loop polled it, flooding the trace. The demo used the same loop, so every demo capture would have been INCONCLUSIVE. Fixed with a calibrated loop that makes no kernel calls (`examples/common/spin.h`). Same capture afterwards: **0 dropped**.

Second calibration finding: a 0.3 ms calibration window falls between two 1 ms clock ticks, but a 25 ms burn pays for ~25 tick interrupts, which under nested virtualization cost ~20 % (748 vs ~600 loops/µs; `burn_us(25000)` took 31 ms). Calibrating over ~20 ms windows brings it to 25 ms ± host noise.

### What the trace shows for block10 (known answer)

```
USREVENT :EVENT:77  STR:"wait_begin" ...
KER_CALL :SYNC_MUTEX_LOCK/80  sync_p:0x0000002c2be09008
THREAD   :THMUTEX   pid:1077271 tid:3 priority:30          <- waiter blocks
THREAD   :THREADY   pid:1077271 tid:2 priority:30          <- holder (prio 10) boosted to 30: priority inheritance
USREVENT :EVENT:77  , d0:0x646c6f68 d1:0x646e655f           <- "hold_end": 8 chars, no terminator, traceprinter prints no STR
```

### Answers to every open item (checked, not from docs)

| Question | Answer on the target |
|---|---|
| Thread names of threads that already exist at trace start | Emitted: `_NTO_TRACE_START` writes `PROCCREATE_NAME` and `PROCTHREAD_NAME` for every process and thread (`idle_cpu_0`, `holder`, …). No `/proc` snapshot needed for names. |
| COMM pid direction | `SND_MESSAGE rcvid, pid`: pid = the server it goes to. **`REC_MESSAGE rcvid, pid`: pid = the receiving server itself, not the sender.** `REPLY_MESSAGE tid, pid`: the client. The first draft read the REC pid as the sender, which would have broken every message-passing blame chain. The host now pairs receive with send by `rcvid`. |
| KERCALL64 `sync_p` word order | Low word first (agent output equals traceprinter's 64-bit `sync_p`, whose high bits are non-zero). |
| `trace_logf` string location | String starts at `darray[0]`; NUL only if it does not fill the last word. |
| `_syspage_ptr->num_cpu` | Works; equals `TRACE_CPU_NUM`. |
| `tracelogger -n 32` with `-s` | Does not end a timed capture: 175 buffers, full 4.0 s. |
| Thread states missing from the agent | `THTRACEBUFFER`, `THMUON_MUTEX`, `THSEND_NOTIFY` appear on a plain target. The agent now registers every blocking state in the 8.0 `<sys/trace.h>`. |
| Class name of user events in traceprinter | `USREVENT`, event `EVENT:77`. |
| `libtraceparser.so` on the target | Not in the default image; agent links `libtraceparser.a`. |

### Agent output equals traceprinter

`scripts/check_agent_vs_traceprinter.py <traceprinter.txt> <agent.ndjson>` rebuilds every record from traceprinter text and compares pid, tid, priority, sync object, rcvid, mark name and time:

```
block10 capture:   6811 of 6811 records match, worst time difference 0 ns
sem-lock demo:    16445 of 16445 records match, worst time difference 0 ns
                  (929 sends, 929 receives, 903 replies, 800 marks, 847 semaphore calls)
```

### Shared sync objects have a different address in every process

In the sem-lock demo the same shared semaphore appeared as `0x37e4ac9008` in brake_ctrl and `0x39f54c5008` in diag_logger (ASLR), so the holder was "an unidentified thread". `DCMD_PROC_MAPINFO` on `/proc/<pid>/as` returns, for both, `flags=0x1000301 (MAP_SHARED) dev=1 ino=10931795870810203278 offset=0`. The agent now prints such objects as `shm:<dev>:<ino>:<offset>`, identical across processes.

### The demo had to change: timers fire on the tick

The draft had telemetry wake 0.5 ms into diag_logger's critical section. QNX timers expire on the 1 ms tick, so telemetry woke after the lock was released and the inversion never happened (worst wait 580 µs instead of ~25 ms). diag_logger now wakes telemetry through a shared semaphore while it holds the lock; the critical section is 200 µs.

### Multi-CPU: idle on CPU 1 is not a cause

The target has 2 CPUs and the demo is pinned to CPU 0. The blame engine compared telemetry's 30.8 ms on CPU 0 with 32.4 ms of idle on CPU 1 and answered "unknown"; the inversion contract counted io-sock on CPU 1 against brake_ctrl. Both now look only at the CPU(s) involved. Regression tests in `host/tests/test_model_contracts.py`.

### Deploy right after a run

Immediately after a run, `scp` over the demo binaries failed with `scp: dest open "/data/tiktik/demo/telemetry": Failure` although no demo process was left (`pidin`). Uploading to a staging directory and renaming over the old files works every time.

### Results on the target

`tiktik doctor`: all 7 checks pass. Back-to-back soak (`tiktik run`, 5 s captures, 0 events dropped in every run):

| Scenario | Runs | Result |
|---|---|---|
| `none` | 5 | 4 × all 5 contracts pass. 1 × sensor-period fails: one sample gap of 3.34 ms (timer jitter, see below). brake-latency 0.57–1.25 ms, ctrl-blocked 0.21–0.95 ms, no-inversion 0 ns. |
| `sem-lock` | 3 | 3 × "unbounded priority inversion": brake_ctrl waited 25–41 ms on the semaphore held by diag_logger/main (prio 10) while telemetry/compress (prio 20) ran. |
| `fixed-prio` | 1 | "server without priority inheritance": 27.65 ms waiting for diag_logger/status_srv at prio 10. |
| `hog` | 1 | sensor-period: "cpu starvation by higher priority", telemetry at prio 50 for 32.7 ms. brake-latency also misses by 0.28 ms and is labelled "bounded blocking" (weak label, see STATUS). |

**10-run soak of `none` (2026-12-06, session 4)**, back to back, 5 s captures, 0 events dropped in every run: 9 × all 5 contracts pass. 1 × brake-latency fails in 2 of 770 samples (worst 2.33 ms against 2 ms): brake_ctrl was READY for 544 µs while `procnto-smp-instr/clock_cpu_0` (prio 254), the kernel's clock thread, held the CPU for 393 µs. A 0.4 ms clock-tick handler is emulation overhead, not an application bug. Tiktik's hint at the time told the user to review that thread's priority; it now says the kernel itself held the CPU (regression test added). Ranges over the 10 runs: brake-latency 615 µs–2.33 ms, sensor-period worst gap 4.15–5.83 ms, ctrl-blocked 226–916 µs, no-inversion 0 ns in all.

Timer jitter: with nothing competing for CPU 0, the 5 ms pulse to `pedal_sensor` (prio 45) arrived up to ~1.7 ms off schedule. This is the cost of a QEMU guest under Hyper-V + WSL2 + KVM; every Tiktik verdict on this target is labelled "indicative". The demo contract uses `jitter: 1ms` instead of 500 µs.

## 6. Capture through the kernel trace API, and `/dev/tiktik` (2026-12-07, same target)

Until now the agent ran `tracelogger -w -s N`, which enables every event class. The agent now drives the trace itself with `TraceEvent()` (`agent/src/tracectl.c`), and `tiktik-agent serve` exposes it as a resource manager (`agent/src/resmgr.c`). Every point below was measured with throwaway probes (`TraceEvent()` calls around `tracelogger -d1`) while the `sem-lock` demo ran. The probes are not in the repo.

### What daemon mode really does

The SDP 8.0 docs (`tracelogger`, and the SAT page "tracelogger's modes of operation") say: with `-d1` the program controls tracing with `TraceEvent()`; `-E` makes tracelogger honour its other options; logging ends at `_NTO_TRACE_STOP`, when tracelogger is terminated, or when the duration expires. On the target:

| Test | Result |
|---|---|
| `tracelogger -d1 -f x.kev`, filters, START, 1 s, STOP | 18 of 18 trials: tracelogger still running 3 s after STOP, whether `_NTO_TRACE_FLUSHBUFFER` came before STOP, after it, or not at all |
| Same, 2 s | 2 of 5 exited "after STOP". They had filled tracelogger's default 32 buffers (`-n 32`, about 510 KB); they did not react to STOP |
| SIGINT to the waiting tracelogger | It exits, but its last buffers are lost **and not counted as dropped**: 688 user marks in a 2 s capture instead of about 800, with `dropped: 0`. A silent loss, so this is never used |
| `tracelogger -d1 -E -w -n 0 -s 1`, filters, START, no STOP | 3 of 3 exit by themselves 1.002 s after START, status 0, at full rate (400 marks/s, the same as plain tracelogger) |
| `TraceEvent(_NTO_TRACE_START)` right after spawning tracelogger | `EINVAL` until tracelogger has attached its buffers (2–3 tries, about 4 ms), then succeeds. Retrying START is the readiness check |
| Filters set before tracelogger attaches, with `-E` | Overwritten: 557 KB for 1 s, the unfiltered size |
| Filters set right after START succeeds (12–16 µs later) | Hold in 3 of 3: 252–255 KB for 1 s against 552 KB unfiltered |
| Kernel filter state between runs | Global and persistent. The agent writes the full set every time: `DELALLCLASSES`; clear the pid/tid limits on KERCALL, THREAD, COMM and SYSTEM; `SETALLCLASSESWIDE`; add PROCESS, THREAD, COMM and USER, and `KERCALLENTER` for the four sync calls |

Same content in half the size. Filtered captures of 1, 2 and 3 s were 257, 502 and 738 KB, against 541, 1,094 and 1,628 KB unfiltered, with the same process and thread names (92, 94, 96) and the same THREAD, COMM, SYNC and USER rates.

### Agent output still equals traceprinter

`TIKTIK_KEEP_KEV=1 tiktik-agent capture --duration 2000` on `sem-lock`, then host `traceprinter -f` on the same file and `scripts/check_agent_vs_traceprinter.py`. traceprinter saw 20,689 events, 19,371 of them kinds the agent emits; the agent emitted 19,371. **MATCH, every record agrees.** 94 % of the kernel's events are now ones Tiktik uses, against 56 % in today's unfiltered capture (13,026 of 23,096). Files: `video/runs/check-traceevent-*`.

### Under a kernel-call storm

Setup: one thread calling `clock_gettime(CLOCK_THREAD_CPUTIME_ID)` in a loop (a kernel call on QNX; see bug 1), plus the `sem-lock` demo. 3 s captures, two of each:

| Capture | Events | Dropped |
|---|---|---|
| `TIKTIK_LOGGER=plain` (tracelogger enables everything) | 43,527 / 45,466 | **40,428,398 / 41,511,142** (INCONCLUSIVE) |
| default (`TraceEvent()` filters) | 32,797 / 32,721 | **0 / 0** |

### `/dev/tiktik`

`tiktik-agent serve` attaches `/dev/tiktik/{ctl,events,status}` with `resmgr_attach()` as character devices (ctl 0200; status and events 0444), then detaches with `procmgr_daemon()`. A timer (`timer_create` with `SIGEV_PULSE`) delivers a pulse to the dispatch loop when the window ends. Checked on the target:

- `echo start 2000 > /dev/tiktik/ctl`, then `cat /dev/tiktik/status` 0.7 s later, shows `state capturing, 0.7 of 2.0 s`. A second `start` fails with EBUSY, `echo bogus > ctl` fails with EINVAL, and writing to `status` is refused.
- `cat /dev/tiktik/events` during the capture stays REPLY-blocked until the capture is decoded (1.4 s here), then streams the NDJSON. A failed capture answers the waiting reader with EIO and removes the old events.
- `/dev/shmem` does not implement `rename()` (ENOSYS), so the events file is written in place. That is safe because decoding runs in the single dispatch thread.
- Three back-to-back captures: 3 done, 0 failed, 0 dropped.
- `tiktik run` restarts the server after each deploy and captures through it (`via /dev/tiktik` in the log). `sem-lock`: 4 fail, brake-latency 25.50 ms, 37,176 events, 0 dropped. `none`: 5/5 pass, 569 µs. After the run, `cat /dev/tiktik/status` on the target shows the host's five verdicts.

## 7. Contracts on QNX's own network stack (2026-12-07, same target)

Goal: run Tiktik on code it did not write. `examples/qnx-services/tiktik.yaml` puts three contracts on `io-sock` (QNX 8.0's network stack, 11 threads at priority 21) and on the stock `ping`. `target/run.sh` starts `ping -i 0.01 -c 700 192.168.122.1` and, for `hog-low`/`hog-high`, one bounded busy loop per CPU with `on -p <prio> -C <cpu> sh -c '...'` (600,000 shell iterations, about 1.9 s; measured 319 ms per 100,000). Nothing is instrumented, so the contracts select threads and kernel states only.

```
$ ssh root@<target> "pidin -p io-sock -F '%a %b %N %p %J %e'" | head -5
     pid tid name               prio STATE             ppid
  163853   1 io-sock             21r SIGWAITINFO          1
  163853   2 io-sock             21r SIGWAITINFO          1
  163853   3 io-sock             21r SEM                  1
  163853   4 io-sock             21r SEM                  1
```

First pass (agent as of commit 4b0a7fb):

```
$ tiktik run -c examples/qnx-services/tiktik.yaml --bug none
... 46,527 events · 0 dropped
 ✓ net-stack-cpu-wait   72 µs worst            limit 2.00 ms
 ✗ net-stack-inversion  8.30 ms worst          limit 1.00 ms   (25 of 313 samples)
 ✓ ping-cpu-wait        153 µs worst           limit 5.00 ms
$ ... --bug hog-low
... 51,377 events · 0 dropped
 ✗ net-stack-inversion  2.05 s worst           limit 1.00 ms   (49 of 314 samples)
$ ... --bug hog-high
... 39,608 events · 1023 dropped
 ✗ net-stack-cpu-wait   2.07 s worst           limit 2.00 ms   (4 of 500 samples)
 ✗ net-stack-inversion  7.23 ms worst          limit 1.00 ms   (24 of 191 samples)
 ✗ ping-cpu-wait        1.99 s worst           limit 5.00 ms   (1 of 2194 samples)
```

Two findings, both Tiktik bugs (STATUS bugs 21 and 22):

1. **Idle workers are not inverted.** The inversion verdicts blamed `io-sock/softirq_0` "waiting 5.00 s on a semaphore held by an unidentified thread". The `io-sock` workers sit in `SEM` waiting for work; no thread took that semaphore, so no thread holds it, and lower-priority threads running meanwhile delay nothing. Fix: a wait counts toward `no_priority_inversion` only when blame finds a lower-priority holder (`blame.inversion_holder`): a mutex owner, a thread that took the semaphore before the wait, or a message server. The seeded demo bug, where `diag_logger` takes the semaphore first, is still caught (sem-lock: 26.70 ms).
2. **The logger must outrank the load.** `tracelogger` was spawned at the default priority 10. With both CPUs held by priority-30 loops it could not save buffers, the kernel dropped 1,023 events, and the inversion contract went INCONCLUSIVE. Fix: `trace_begin()` spawns it with `posix_spawnattr_setschedparam()` + `POSIX_SPAWN_SETSCHEDPARAM` (both in SDP 8.0 `spawn.h`) at priority 63, clamped to `sched_get_priority_min/max(SCHED_RR)`; `TIKTIK_LOGGER_PRIO` overrides.

Second pass, after both fixes (files in `samples/qnx-services/`):

```
$ tiktik run -c examples/qnx-services/tiktik.yaml --bug none
... 46,375 events · 0 dropped
 ✓ net-stack-cpu-wait   258 µs worst           limit 2.00 ms
 ✓ net-stack-inversion  0 ns worst             limit 1.00 ms
 ✓ ping-cpu-wait        154 µs worst           limit 5.00 ms
$ ... --bug hog-low
... 51,164 events · 0 dropped
 ✓ net-stack-cpu-wait   157 µs worst           limit 2.00 ms
 ✓ net-stack-inversion  0 ns worst             limit 1.00 ms
 ✓ ping-cpu-wait        4.04 ms worst          limit 5.00 ms
$ ... --bug hog-high
... 38,591 events · 0 dropped
 ✗ net-stack-cpu-wait   2.32 s worst           limit 2.00 ms   (2 of 475 samples)
 ✓ net-stack-inversion  0 ns worst             limit 1.00 ms
 ✗ ping-cpu-wait        2.32 s worst           limit 5.00 ms   (1 of 1967 samples)
✗ net-stack-cpu-wait — cpu starvation by higher priority
  io-sock/clock (0) (prio 21) waited 2.32 s for the CPU while it was ready to run. sh/tid1 (prio 30) ran for
2.28 s at an equal or higher priority and kept the CPU.
  Same root cause: ping-cpu-wait
```

The demo was re-run with the new agent: `sem-lock` 4 fail (brake-latency 28.48 ms, unbounded priority inversion), `none` 5/5 (1.02 ms), 0 dropped in both. One run per scenario; the priority-30 loops also starve `sshd`, which is why they end by themselves instead of being stopped by `stop.sh`.
