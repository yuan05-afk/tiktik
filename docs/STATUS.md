# Status

Last updated: 2026-12-06 (session 4: public repo, late-wakeup blame, AI layer, MCP server, recorded agent loop, codelab). Keep this file honest; it is the handover between sessions.

Public repo: https://github.com/yuan05-afk/tiktik (Apache-2.0). Commits use the GitHub noreply address.

## Verified on a QNX 8.0 target

Target: QNX SDP 8.0 (Build 141) QEMU x86_64 image from `mkqnximage`, 2 CPUs, KVM inside WSL2 on the Acer Nitro 5. Evidence and raw output: `docs/m0-findings.md` §3 and §5.

| Piece | Evidence |
|---|---|
| Toolchain | `qcc` builds the agent, the four demo programs and `examples/m0` with `-Wall -Wextra -Werror` |
| Agent `tiktik-agent` (`info`, `parse`, `capture`) | Runs on the target. Output equals QNX's own `traceprinter` record for record: 6,811/6,811 (block10) and 16,445/16,445 (sem-lock demo), time error 0 ns. `scripts/check_agent_vs_traceprinter.py` |
| Shared sync object identity | Agent resolves shared-memory addresses with `DCMD_PROC_MAPINFO`; one semaphore shows as one `shm:` object in every process |
| `tiktik doctor` | All 7 checks pass against the target |
| `tiktik run --bug sem-lock` | 3/3 runs: "unbounded priority inversion", brake_ctrl waited 25–41 ms on diag_logger's semaphore while telemetry ran |
| `tiktik run --bug none` | 10-run soak (session 4): 9/10 pass all five contracts; 1 run missed brake-latency in 2 of 770 samples (2.33 ms) while the kernel's clock thread held the CPU for 393 µs (QEMU overhead). Earlier 5-run soak: 4/5 |
| `tiktik run --bug fixed-prio` | 1/1: "server without priority inheritance" (status_srv stuck at prio 10) |
| `tiktik run --bug hog` | 1/1: sensor-period "cpu starvation by higher priority" (telemetry at prio 50) |
| Real captures | `samples/qnx/{none,sem-lock,fixed-prio,hog,m0-block10}.ndjson.gz`, 0 events dropped; `tiktik check` reproduces the verdicts offline |
| HTML report | Rendered from the real `sem-lock`, `hog` and `none` captures and checked in a headless browser at 1440×900 and 390×844: no console errors, no sideways scroll on mobile, one card per root cause. Screenshot: `docs/img/report-sem-lock.png` |
| Host engine | `cd host && pytest -q` → 71 pass (44 original, regression tests for every bug below, AI and MCP tests). `make -C agent test` passes |
| MCP server (`tiktik mcp`) | All 8 tools listed and called over real stdio by an MCP client; `tiktik_build_deploy` + `tiktik_run` drive the real target |
| Agent loop | A coding agent (headless, MCP tools plus Read/Edit/Grep/Glob, no shell) took the seeded sem-lock build from 4 failing contracts to 5 passing in 13 turns, 36 s, on the target. Full record: `docs/agent-loop.md` |
| Codelab | `codelab/catch-priority-inversion-qnx8/` (QNX codelab format). Every command and output re-run from a fresh clone of the public repo on the target, including the raw `tracelogger`/`traceprinter` step |
| Late-wakeup blame | A period miss where the thread was barely blocked is labelled `late_wakeup` (timer delivered late) instead of being pinned on a short wait. Regression tests |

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

Found in session 4 (each fixed with a regression test):

11. The thread table showed priority 0 for threads whose name event carried no priority (seen by the agent-loop run: `telemetry/compress` "prio 0"). It now uses the priority the thread mostly ran at.
12. The grounding check for model explanations rejected correct answers ending a sentence with a thread name (`diag_logger/main.`).
13. MCP tool errors reached the agent as "Error executing tool" with no reason.
14. The CLI printed `pip install -e 'host'` for `host[ai]`: rich read `[ai]` as markup. All dynamic text is escaped now.
15. When the kernel's own clock thread (procnto, prio 254) starved a thread, the hint said to review that thread's priority. Starvation by the kernel now says so and points at emulation overhead or interrupt load.
16. The HTML report labelled every timeline lane "base prio 0" (same cause as 11, different code path), repeated one card per failing contract when they shared a root cause, let a long shared-memory object id run under the next card, scrolled sideways on a phone, and listed 127 threads in pid order. All fixed; the lane priority has a regression test on the real capture, the rest was checked in the browser.

## Known gaps

- **Timing noise on this QEMU setup** (Hyper-V + WSL2 + KVM): the 5 ms sensor pulse arrived up to ~1.7 ms off schedule with nothing competing, and the kernel clock tick occasionally takes ~0.4 ms. The demo's sensor-period jitter is 1 ms (500 µs on hardware). About 1 in 10 healthy runs still misses one contract by a few hundred µs; Tiktik labels these honestly (late wake-up, kernel held the CPU). For the video: record a few green runs and pick one; do not edit outputs.
- **`explain` and `draft` have not been run against a live model.** No API key on the dev machine; both are tested with a scripted model (grounding check, retry, fallback, validation, append). Needs one live run before the video.
- The agent-loop record used a clone on the Windows disk because Claude Code on Windows refuses edits under `\\wsl.localhost` (two earlier runs diagnosed correctly but could not edit). Documented in `docs/agent-loop.md`.
- In the `hog` capture, brake-latency's small miss (0.28 ms) is labelled "bounded blocking"; the real cause is telemetry hogging the CPU at prio 50, which the sensor-period card names. The label is weak, not wrong about who held what.
- `no_priority_inversion` and blame look only at the CPU where the thread blocked or the holder ran; a holder migrating between CPUs is not followed.
- `tiktik-agent parse` on an old `.kev` whose processes have exited shows shared objects as addresses again.
- Agent drives `tracelogger` through `system()`; no `TraceEvent()` filtering yet, so a workload with many kernel calls could still drop events (dropped events make a pass INCONCLUSIVE, so this cannot cause a false pass).
- Not started: resource manager (`/dev/tiktik`), host-side traceprinter fallback parser, Raspberry Pi run.
- The QNX Software Center command-line client failed to log in with correct credentials; the GUI worked (m0-findings §3). Ask in Discord if CLI installs are needed.
- `pip install` setuptools deprecation warnings (licence table, templates package); harmless.
- Codelab not yet submitted to `qnx/codelabs` (needs your go-ahead; the bonus prize needs its URL on the form). Its `authors:` field holds the GitHub handle; change it if you want your name there.

## Where things are

- Repo: `~/tiktik` in WSL Ubuntu. Host venv: `~/tiktik/.venv`.
- SDP: `~/qnx800` (`source ~/qnx800/qnxsdp-env.sh`). Software Center: `~/qnx/qnxsoftwarecenter`.
- Target image: `~/qnx-images/qemu`. Start: `cd ~/qnx-images/qemu && mkqnximage --run=-h`; IP: `mkqnximage --getip`; stop: `mkqnximage --stop`. If networking fails after a WSL restart: `sudo virsh net-start default`.
- Scratch captures from this session: `~/m0work` (not in the repo).

## Next steps

Submission target is Dec 14 (deadline Dec 16, 3:00 am Manila).

1. One live run of `tiktik explain` and `tiktik draft` with an API key; record the output.
2. Video (PRD §13): agent loop as the centrepiece, under 2:59, captions, no brand names.
3. Open the codelab PR to `qnx/codelabs` (your go-ahead) and put its URL on the form.
4. Devpost write-up (PRD §12.1).
5. If time remains: `/dev/tiktik` resource manager, Raspberry Pi run.
