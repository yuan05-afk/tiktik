# Script draft v2, storyline A "The 25 ms bar" (not voiced)

v2 (2026-12-07): beat 4 names the resource manager and the kernel trace API, now built; beat 5 uses QNX's own network stack (`examples/qnx-services`) instead of the demo's `hog` bug, to show Tiktik on code it did not write.

**One metric carries the film:** the worst brake latency (pedal_sample → brake_cmd_out). The bar on screen is that span, from the same run the voice quotes. `{LAT_BUG}`, `{LAT_FIX}` and the other `{…}` values are filled from the capture-day runs in `video/runs/`. Current sample values are given in brackets for scale only.

About 325 words. At 2.5 words/s plus designed pauses this is about 2:25–2:30.

| # | Time | Picture | Voice | Words |
|---|---|---|---|---|
| 1 | 0:00–0:12 | Flat paper ground. One bar draws left to right, labelled `brake-latency`; a thin tick at 2 ms; the bar runs on to `{LAT_BUG}` [25.96 ms] | "{LAT_BUG_WORDS}. That's how late a brake command was, on a QNX 8.0 system with a deadline of two." | 19 |
| 2 | 0:12–0:25 | Two lanes appear above the bar: brake_ctrl prio 45 (blocked, accent), diag_logger prio 10 (ready, hatched) | "The controller ran at priority forty-five. The thread it was waiting for ran at priority ten. Every functional test still passed. This kind of bug, a priority inversion, once kept a spacecraft on Mars resetting itself." | 36 |
| 3 | 0:25–0:45 | Camera pulls back: the lanes are the report's timeline; the blame chain rises above them. Word "Tiktik" set on the report masthead | "This is Tiktik: unit tests for deadlines on QNX. You write the deadline as a contract. Tiktik reads the kernel trace and tells you who made you late. The controller waited on a semaphore held by the logger, while telemetry, at priority twenty, kept the logger off the CPU. A semaphore has no owner, so the kernel could not boost it." | 62 |
| 4 | 0:45–1:05 | Pull back again: the report came from a terminal (`tiktik run --bug sem-lock`, real output re-typeset, `via /dev/tiktik` line visible), beside the target's `cat /dev/tiktik/status` | "Every number comes from the kernel. One command deploys to a QNX 8.0 target, where Tiktik runs as a resource manager, drives the kernel trace API, and checks every contract. And it decodes the trace exactly as QNX's own tools do: {EVENTS_WORDS} events, not one different." | 47 |
| 5 | 1:05–1:25 | `examples/qnx-services/tiktik.yaml` (three contracts on `io-sock/*`), then the `hog-high` report: CPU starvation, `io-sock` prio 21 vs `sh` prio 30, 2.32 s | "And it works on code it didn't write. Here the contracts are on QNX's own network stack. Put a busy loop above it, and Tiktik shows the stack waiting two seconds for a CPU, and names the loop. If a trace drops events, it's never a pass." | 45 |
| 6 | 1:25–1:55 | One line on a flat page: "make the timing contracts pass". The agent's real tool calls tick by (sped up, labelled ×N, running clock): run → 4 red, get_blame, edit `common.h` (3-line diff), build_deploy, run | "Then I gave the bug to an AI coding agent, with one instruction: make the timing contracts pass. No shell, only Tiktik's tools on the target. It ran the contracts, read the blame chain, swapped the semaphore for a mutex that inherits priority, rebuilt, redeployed, and ran them again." | 49 |
| 7 | 1:55–2:10 | Back to the opening bar. It shrinks from `{LAT_BUG}` to `{LAT_FIX}`, well inside the 2 ms tick. Contract table: 5 of 5 pass | "{LAT_BUG_WORDS} became {LAT_FIX_WORDS}. Five contracts, five passes. The agent didn't guess that its fix worked. It measured it, on QNX." | 22 |
| 8 | 2:10–2:25 | Pipeline figure builds in three steps; then the codelab page | "A model can explain a finding, but it never decides one: every name and number it writes is checked against the trace. Tiktik is open source, with a step-by-step codelab for anyone with the free QNX licence." | 38 |
| 9 | 2:25–2:30 | End card: "Tiktik. Deadlines, tested." github.com/yuan05-afk/tiktik · Yuan Andrei C. Mariano · QNX Global Hackathon | "Tiktik. Deadlines, tested." | 3 |

ElevenLabs text notes: write "QNX" as "cue-nix" and "Tiktik" as "Tick-tick" in the voice text only; captions keep the real spelling. Spell units out ("milliseconds").

## Claims table

| Line | Claim | Backed by |
|---|---|---|
| 1 | Brake command `{LAT_BUG}` late, deadline 2 ms | capture-day `tiktik run --bug sem-lock` output; `tiktik.yaml` brake-latency `max: 2ms` |
| 2 | Controller prio 45, holder prio 10 | blame chain in the same run (sample: brake_ctrl/ctrl_loop prio 45, diag_logger/main prio 10) |
| 2 | Every functional test still passed | **Needs evidence or rewording.** The demo has no functional test suite. Safe alternative: "The code compiles cleanly, and the lock still works." |
| 2 | Priority inversion kept a spacecraft on Mars resetting itself | Mars Pathfinder, 1997 (public record); words only, no footage |
| 3 | Waited on a semaphore held by the logger; telemetry prio 20 kept it off the CPU; a semaphore has no owner | blame explanation text of the same run (`host/tiktik/blame.py`) |
| 4 | One command deploys, records a trace from the instrumented kernel, checks every contract | `tiktik run` (`host/tiktik/cli.py`, `target.py`) |
| 4 | Runs as a resource manager, drives the kernel trace API | `agent/src/resmgr.c` `serve()`, `agent/src/tracectl.c` `trace_begin()`; `via /dev/tiktik` in `video/runs/run-*.txt` |
| 4 | Decodes the trace exactly as QNX's tools do, `{EVENTS}` events | `scripts/check_agent_vs_traceprinter.py` re-run on the capture-day trace (TraceEvent capture: 19,371/19,371) |
| 5 | Contracts on QNX's own network stack; a busy loop above it; stack waited two seconds for a CPU; the loop is named | `examples/qnx-services/tiktik.yaml`; `samples/qnx-services/run-hog-high.txt` (2.32 s, `sh` prio 30). Re-run on capture day |
| 5 | Dropped events never pass | `docs/STATUS.md` rules; inconclusive exit code 2 |
| 6 | One instruction, no shell, only Tiktik tools; ran, read blame, swapped for a mutex, rebuilt, redeployed, re-ran | capture-day agent-loop log (sample: `docs/agent-loop.md`) |
| 7 | `{LAT_BUG}` → `{LAT_FIX}`, 5 of 5 pass | the agent's final `tiktik_run` output |
| 8 | A model never decides a verdict; names and numbers checked | `host/tiktik/explain.py` `check_grounded`, `KNOWN_APIS` |
| 8 | Open source, codelab, free QNX licence | LICENSE (Apache-2.0); `codelab/`; QNX Everywhere non-commercial licence |

### Wording to avoid
- Any brand name for the agent or model on screen or in the voice.
- "Real-time guarantee", "certified", "safety-proven". Tiktik gives evidence; it certifies nothing.
- Absolute timing claims without "on a virtual target" where durations are the point (add a small "QEMU, durations indicative" note on screen in beats 1 and 7).
- "Raspberry Pi" (never run on hardware).
- Calling `io-sock` slow or buggy: the busy loop is ours and runs above it on purpose; the point is that Tiktik names it.
