# Agent loop: a coding agent fixes a priority inversion on QNX 8.0

A coding agent got one instruction and Tiktik's MCP tools. Nothing else told it what was wrong.

> The brake-by-wire demo in this repository (examples/brake-by-wire) misses its timing contracts on our QNX 8.0 target. Use the tiktik MCP tools to run the contracts, find out why they fail, fix the C code, rebuild and redeploy, and run again until every contract passes. Do not change tiktik.yaml or the contracts. When you are done, summarise the root cause and your fix in a few sentences.

**Result (2026-12-06, QNX 8.0.0 QEMU x86_64 target):** red to green in 13 turns and 36 seconds. The agent ran the contracts on the target, read the blame chain, replaced the semaphore with the priority-inheriting mutex, rebuilt and redeployed through Tiktik, and measured the fix:

| Contract | Before | After |
|---|---|---|
| brake-latency | 24.36 ms | 594 µs |
| no-inversion | 23.66 ms | 0 ns |
| ctrl-blocked | 24.01 ms | 238 µs |
| sensor-period (worst gap) | 30.13 ms | 5.36 ms |
| telemetry-budget | 27 % | 28 % |

The agent did not guess that its fix worked. It ran the contracts again on the target and read the verdict.

## Setup

- The bug was written into the source as ordinary code with `python3 scripts/seed_bug.py`: the shared-state lock in `examples/brake-by-wire/src/common.h` becomes a semaphore, with no run-time switch and no comment naming it.
- Agent: Claude Code 2.1.334 in headless mode (model `claude-sonnet-5-5`). Tools allowed: the eight `tiktik_*` MCP tools plus Read, Edit, Grep and Glob. Shell tools were disallowed, so every build, deploy and run went through Tiktik.
- MCP server: `scripts/tiktik-mcp.sh` (runs `tiktik mcp` with the QNX SDP environment). `tiktik_build_deploy` only runs the `build:` commands from `tiktik.yaml`.

```sh
python3 scripts/seed_bug.py
claude mcp add tiktik -- ./scripts/tiktik-mcp.sh
claude -p "<the instruction above>" --permission-mode acceptEdits \
  --allowedTools "mcp__tiktik__*,Read,Edit,Grep,Glob" --disallowedTools "Bash,Write"
git checkout -- examples/brake-by-wire/src/common.h examples/brake-by-wire/src/diag_logger.c   # undo
```

## What happened before this run (kept for honesty)

- **Run 1** diagnosed the cause correctly, but its edit was refused: Claude Code on Windows treats files under `\\wsl.localhost\...` as sensitive. The same run showed that `tiktik_list_threads` reported `telemetry/compress` as priority 0, because QNX thread-name events carry no priority. Fixed in the engine with a regression test.
- **Run 2** used `--add-dir` and `acceptEdits`, diagnosed the cause in 10 turns, and was refused for the same reason.
- **Run 3** (below) used a clone of the repository on the Windows disk, with the MCP server in WSL working on that same clone through `/mnt/c`. The make "clock skew" warning in the log comes from that cross-filesystem setup; the new binaries were built and deployed, as the green run shows.

## The session, step by step

Tool calls and results as recorded (`--output-format stream-json`), with paths made relative to the repository and long outputs cut to 14 lines.

**1. Grep** `{"pattern": ".", "path": "examples/brake-by-wire", "output_mode": "count"}`

```
examples/brake-by-wire/Makefile:18
examples/brake-by-wire/run.sh:9
examples/brake-by-wire/src/brake_ctrl.c:31
examples/brake-by-wire/src/common.h:112
examples/brake-by-wire/src/diag_logger.c:42
examples/brake-by-wire/src/pedal_sensor.c:36
examples/brake-by-wire/src/telemetry.c:17
examples/brake-by-wire/stop.sh:5

Found 270 total occurrences across 8 files.
```

**2. tiktik_run** `{}`

```
result r20261206-160648: FAIL · QNX 8.0.0 x86pc (virtual) · 5.00 s capture · 35886 events · 0 dropped
  FAIL brake-latency: 24.36 ms worst (limit 2.00 ms) (22 of 841 samples)
  FAIL sensor-period: 30.13 ms worst gap (limit 5.00 ms ± 1.00 ms) (21 of 751 samples)
  FAIL no-inversion: 23.66 ms worst (limit 200 µs) (22 of 862 samples)
  FAIL ctrl-blocked: 24.01 ms worst (limit 1.00 ms) (22 of 862 samples)
  PASS telemetry-budget: 27 % (limit 40 %)
Next: tiktik_list_violations, then tiktik_get_blame.
```

**3. tiktik_list_violations** `{"result_id": "r20261206-160648"}`

```
brake-latency#0: 24.36 ms vs limit 2.00 ms, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
brake-latency#1: 24.29 ms vs limit 2.00 ms, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
brake-latency#2: 23.94 ms vs limit 2.00 ms, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
sensor-period#0: 30.13 ms vs limit 6.00 ms, thread pedal_sensor/sample, cause unbounded_priority_inversion
sensor-period#1: 30.12 ms vs limit 6.00 ms, thread pedal_sensor/sample, cause unbounded_priority_inversion
sensor-period#2: 30.06 ms vs limit 6.00 ms, thread pedal_sensor/sample, cause unbounded_priority_inversion
no-inversion#0: 23.66 ms vs limit 200 µs, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
no-inversion#1: 23.33 ms vs limit 200 µs, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
no-inversion#2: 23.30 ms vs limit 200 µs, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
ctrl-blocked#0: 24.01 ms vs limit 1.00 ms, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
ctrl-blocked#1: 23.59 ms vs limit 1.00 ms, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
ctrl-blocked#2: 23.58 ms vs limit 1.00 ms, thread brake_ctrl/ctrl_loop, cause unbounded_priority_inversion
```

**4. tiktik_get_blame** `{"result_id": "r20261206-160648", "violation_id": "brake-latency#0"}`

```
brake_ctrl/ctrl_loop (prio 45) waited 24.01 ms on a semaphore held by diag_logger/main (prio 10). While it waited, telemetry/compress (prio 20) ran for 23.41 ms and kept the holder off the CPU. A semaphore has no owner, so the kernel could not boost the holder's priority. Likely fix: Guard this data with a mutex instead of a semaphore. QNX mutexes use priority inheritance by default; a semaphore has no owner to boost.

{
 "classification": "unbounded_priority_inversion",
 "confidence": "high",
 "victim": {
  "thread": "brake_ctrl/ctrl_loop",
  "prio": 45
 },
 "wait": {
  "t0": 2581800798,
  "t1": 2605811381,
  "ns": 24010583,
  "state": "SEM"
... (54 more lines)
```

**5. Read** `{"file_path": "examples/brake-by-wire/src/common.h"}`

```
1	/*
2	 * Brake-by-wire demo for Tiktik (QNX 8.0). Shared definitions.
3	 *
4	 * Four processes:
5	 *   pedal_sensor  prio 45  samples every 5 ms (timer pulse), MsgSend to brake_ctrl
6	 *   brake_ctrl    prio 40  message-passing server; inherits the sender's priority
7	 *   telemetry     prio 20  compresses each diagnostic record: a 25 ms CPU burst
8	 *   diag_logger   prio 10  every 200 ms takes the state lock, writes a record and hands it
9	 *                          to telemetry; also runs a status server
10	 *
11	 * All threads run on CPU 0. The logger wakes telemetry while it still holds the state
12	 * lock, so telemetry preempts it inside the critical section every time. Timers on QNX
13	 * fire on the system tick (1 ms), so an earlier draft that relied on telemetry *waking*
14	 * 0.5 ms into the critical section never hit it on a real target.
... (114 more lines)
```

**6. Grep** `{"pattern": "mtx|sem_init|pthread_mutex|state_lock|state_unlock|\\.sem|->sem", "path": "examples/brake-by-wire/src", "output_mode": "content"}`

```
examples/brake-by-wire/src/brake_ctrl.c:27:        state_lock(st);
examples/brake-by-wire/src/brake_ctrl.c:32:        state_unlock(st);
examples/brake-by-wire/src/common.h:50:    pthread_mutex_t mtx;
examples/brake-by-wire/src/common.h:117:static inline void state_lock(bbw_state_t *s)
examples/brake-by-wire/src/common.h:119:    sem_wait(&s->sem);
examples/brake-by-wire/src/common.h:122:static inline void state_unlock(bbw_state_t *s)
examples/brake-by-wire/src/common.h:124:    sem_post(&s->sem);
examples/brake-by-wire/src/diag_logger.c:27:    pthread_mutexattr_t ma;
examples/brake-by-wire/src/diag_logger.c:31:    pthread_mutexattr_init(&ma);
examples/brake-by-wire/src/diag_logger.c:32:    pthread_mutexattr_setpshared(&ma, PTHREAD_PROCESS_SHARED);
examples/brake-by-wire/src/diag_logger.c:33:    pthread_mutex_init(&st->mtx, &ma); /* default protocol: priority inheritance */
examples/brake-by-wire/src/diag_logger.c:34:    if (sem_init(&st->sem, 1, 1) == -1 || sem_init(&st->kick, 1, 0) == -1) die("sem_init");
examples/brake-by-wire/src/diag_logger.c:42:        state_lock(st);
examples/brake-by-wire/src/diag_logger.c:45:        state_unlock(st);
```

**7. Edit** `examples/brake-by-wire/src/common.h`

```diff
-     sem_wait(&s->sem);
- }
+     pthread_mutex_lock(&s->mtx);
+ }
```

**8. Edit** `examples/brake-by-wire/src/common.h`

```diff
-     sem_post(&s->sem);
- }
+     pthread_mutex_unlock(&s->mtx);
+ }
```

**9. Edit** `examples/brake-by-wire/src/diag_logger.c`

```diff
-     pthread_mutex_init(
+     pthread_mutexattr_setprotocol(&ma, PTHREAD_PRIO_INHERIT);
+     pthread_mutex_init(
```

**10. tiktik_build_deploy** `{}`

```
BUILD AND DEPLOY OK
$ make -C agent
make: Entering directory 'agent'
make: 'build/x86_64/tiktik-agent' is up to date.
make: Leaving directory 'agent'
$ make -C examples/brake-by-wire
make: Entering directory 'examples/brake-by-wire'
qcc -Vgcc_ntox86_64 -std=gnu11 -O2 -Wall -Wextra -Werror -I../../agent/include -I../common -o build/x86_64/diag_logger src/diag_logger.c
qcc -Vgcc_ntox86_64 -std=gnu11 -O2 -Wall -Wextra -Werror -I../../agent/include -I../common -o build/x86_64/brake_ctrl src/brake_ctrl.c
qcc -Vgcc_ntox86_64 -std=gnu11 -O2 -Wall -Wextra -Werror -I../../agent/include -I../common -o build/x86_64/pedal_sensor src/pedal_sensor.c
qcc -Vgcc_ntox86_64 -std=gnu11 -O2 -Wall -Wextra -Werror -I../../agent/include -I../common -o build/x86_64/telemetry src/telemetry.c
make: Leaving directory 'examples/brake-by-wire'
make: Warning: File 'src/diag_logger.c' has modification time 21 s in the future
make: warning:  Clock skew detected.  Your build may be incomplete.
... (2 more lines)
```

> Rebuilt and redeployed with the mutex fix. Now I'm re-running the contracts.

**11. tiktik_run** `{}`

```
result r20261206-160708: PASS · QNX 8.0.0 x86pc (virtual) · 5.00 s capture · 33485 events · 0 dropped
  PASS brake-latency: 594 µs worst (limit 2.00 ms)
  PASS sensor-period: 5.36 ms worst gap (limit 5.00 ms ± 1.00 ms)
  PASS no-inversion: 0 ns worst (limit 200 µs)
  PASS ctrl-blocked: 238 µs worst (limit 1.00 ms)
  PASS telemetry-budget: 28 % (limit 40 %)
```

> All five contracts now pass (r20261206-160708).
> 
> **Root cause:** The shared-state lock in `common.h` (`state_lock` and `state_unlock`) used a POSIX semaphore, and a semaphore has no owner. `diag_logger` (prio 10) took it, and `telemetry` (prio 20) was woken inside the critical section and preempted it. `brake_ctrl` (prio 45) then blocked for about 24 ms on the held lock. The kernel had no owner to boost, so this was unbounded priority inversion. It also made `pedal_sensor` miss its period.
> 
> **Fix:**
> - `state_lock` and `state_unlock` now use the process-shared `pthread_mutex_t` that already sat in `bbw_state_t`.
> - In `diag_logger.c` I set `PTHREAD_PRIO_INHERIT` on that mutex explicitly, so the holder is boosted to the waiter's priority.
> 
> I didn't touch `tiktik.yaml` or the contracts.
> 
> **Results:**
> 
> | Contract | Before | After |
> |---|---|---|
> | brake-latency | 24.36 ms | 594 µs |
> | no-inversion | 23.66 ms | 0 ns |
> | ctrl-blocked | 24.01 ms | 238 µs |
> | sensor-period (worst gap) | 30.13 ms | 5.36 ms |
> 
> The `telemetry-budget` contract passed both times, at 27% and then 28%.
> 
> `common.h` already had uncommitted changes when I started. I edited it in place and didn't commit anything.
> 
> The build log warned about clock skew (`src/diag_logger.c` showed a modification time 21 s in the future). The build still completed and the new binaries ran, so I don't think it affected the result.

_Finished: 13 turns, 36 s._
