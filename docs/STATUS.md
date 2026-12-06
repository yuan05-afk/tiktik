# Status

Last updated: 2026-12-06 (session 3: Milestone 0 finished on a real QNX 8.0 target). Keep this file honest; it is the handover between sessions.

## Verified on a QNX 8.0 target

Target: QNX SDP 8.0 (Build 141) QEMU x86_64 image from `mkqnximage`, 2 CPUs, KVM inside WSL2 on the Acer Nitro 5. Evidence and raw output: `docs/m0-findings.md` §3 and §5.

| Piece | Evidence |
|---|---|
| Toolchain | `qcc` builds the agent, the four demo programs and `examples/m0` with `-Wall -Wextra -Werror` |
| Agent `tiktik-agent` (`info`, `parse`, `capture`) | Runs on the target. Output equals QNX's own `traceprinter` record for record: 6,811/6,811 (block10) and 16,445/16,445 (sem-lock demo), time error 0 ns. `scripts/check_agent_vs_traceprinter.py` |
| Shared sync object identity | Agent resolves shared-memory addresses with `DCMD_PROC_MAPINFO`; one semaphore shows as one `shm:` object in every process |
| `tiktik doctor` | All 7 checks pass against the target |
| `tiktik run --bug sem-lock` | 3/3 runs: "unbounded priority inversion", brake_ctrl waited 25–41 ms on diag_logger's semaphore while telemetry ran |
| `tiktik run --bug none` | 4/5 back-to-back runs pass all five contracts; 1 run failed sensor-period on timer jitter (see gaps) |
| `tiktik run --bug fixed-prio` | 1/1: "server without priority inheritance" (status_srv stuck at prio 10) |
| `tiktik run --bug hog` | 1/1: sensor-period "cpu starvation by higher priority" (telemetry at prio 50) |
| Real captures | `samples/qnx/{none,sem-lock,fixed-prio,hog,m0-block10}.ndjson.gz`, 0 events dropped; `tiktik check` reproduces the verdicts offline |
| Host engine | `cd host && pytest -q` → 50 pass (44 original + 6 regression tests from bugs found on the target). `make -C agent test` passes |

## Bugs the target exposed (all fixed, each with a regression test or a measurement)

1. Demo CPU-burn loop polled `clock_gettime(CLOCK_THREAD_CPUTIME_ID)`, a kernel call on QNX: 3.1 million trace events dropped in 4 s, so every demo run would have been INCONCLUSIVE. Now a calibrated loop with no kernel calls.
2. `REC_MESSAGE`'s pid is the receiver, not the sender; the draft agent labelled it `from_pid`. Host now pairs receive and send by `rcvid`.
3. Three thread states (`THTRACEBUFFER`, `THMUON_MUTEX`, `THSEND_NOTIFY`) were not registered; blocked threads looked RUNNING. All 8.0 blocking states are registered now.
4. `libtraceparser.so` is not in the target image: agent now links it statically.
5. `host/tiktik/target.py` had a syntax error: `tiktik doctor` and `tiktik run` crashed on import. No test imported the module.
6. Shared semaphore had a different address per process (ASLR): holder unidentified.
7. Demo relied on sub-tick timing; QNX timers fire on the 1 ms tick, so the seeded inversion never happened on the target.
8. Blame and the inversion contract counted work and idle time on other CPUs.
9. Deploying right after a run failed (`dest open ... Failure`); deploy now uploads to a staging directory and renames.
10. Spin calibration over 0.3 ms missed the clock-tick cost (~20 % under nested virtualization).

## Known gaps

- **Timer jitter on this QEMU setup** (Hyper-V + WSL2 + KVM): the 5 ms sensor pulse arrived up to ~1.7 ms off schedule with nothing competing. The demo's sensor-period jitter is 1 ms (500 µs on hardware), and 1 in 5 `none` runs still failed it. Before recording: quiet host, 10-run soak.
- **Blame for period misses is weak**: a late timer pulse (sensor waiting in RECEIVE) gets attributed to the longest normal wait in the window ("bounded blocking"). Same weak label for hog's small brake-latency miss. Needs a `late_activation` rule in `blame.py`.
- `no_priority_inversion` and blame look only at the CPU where the thread blocked or the holder ran; a holder migrating between CPUs is not followed.
- `tiktik-agent parse` on an old `.kev` whose processes have exited shows shared objects as addresses again.
- Agent drives `tracelogger` through `system()`; no `TraceEvent()` filtering yet, so a workload with many kernel calls could still drop events (dropped events make a pass INCONCLUSIVE, so this cannot cause a false pass).
- Not started (M1–M4): resource manager (`/dev/tiktik`), AI `explain`/`draft`, MCP server, codelab, host-side traceprinter fallback parser.
- The QNX Software Center command-line client failed to log in with correct credentials; the GUI worked (m0-findings §3). Ask in Discord if CLI installs are needed.
- `pip install` setuptools deprecation warnings (licence table, templates package); harmless.
- No public GitHub repo yet; required for submission.

## Where things are

- Repo: `~/tiktik` in WSL Ubuntu (`\\wsl$\Ubuntu\home\yuan\tiktik`). Host venv: `~/tiktik/.venv`.
- SDP: `~/qnx800` (`source ~/qnx800/qnxsdp-env.sh`). Software Center: `~/qnx/qnxsoftwarecenter`.
- Target image: `~/qnx-images/qemu`. Start: `cd ~/qnx-images/qemu && mkqnximage --run=-h`; IP: `mkqnximage --getip`; stop: `mkqnximage --stop`. If networking fails after a WSL restart: `sudo virsh net-start default`.
- Scratch captures from this session: `~/m0work` (not in the repo).
- An old copy remains at `C:\Users\Yuan\documents\qnx hackathon\tiktik`; do not edit it.

## Next steps

Milestone 0 is done (step 7 passes on the target). The plan is behind the PRD dates; submission target is Dec 14 (deadline Dec 16, 3:00 am Manila).

1. Create the public GitHub repo (new repo, Apache-2.0 visible in About) and push. Needs your go-ahead.
2. `late_activation` blame rule for period misses (M3 quality).
3. Report polish with real captures; README screenshots from `samples/qnx`.
4. 10-run soak on a quiet host; then record the video (M6).
5. Codelab "Catch your first priority inversion on QNX 8.0" (bonus prize) using the real block10 and demo captures.
6. If time remains: `/dev/tiktik` resource manager or MCP server (cut order in PRD §10).
