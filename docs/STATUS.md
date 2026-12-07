# Status

Last updated: 2026-12-07 (session 5, latest: the pitch film v5, a black-and-white keynote cut with a use-case act, replaces v2 as the film to upload; before that: film v2, live AI runs with Groq, API-name guard, report redesign, README rewrite, codelab PR; then capture through `TraceEvent()`, the `/dev/tiktik` resource manager, a stricter AI guard, contracts on QNX's own network stack). Keep this file honest; it is the handover between sessions.

Public repo: https://github.com/yuan05-afk/tiktik (Apache-2.0). Commits use the GitHub noreply address.

## Verified on a QNX 8.0 target

Target: QNX SDP 8.0 (Build 141) QEMU x86_64 image from `mkqnximage`, 2 CPUs, KVM inside WSL2 on the Acer Nitro 5. Evidence and raw output: `docs/m0-findings.md` §3 and §5.

| Piece | Evidence |
|---|---|
| Toolchain | `qcc` builds the agent, the four demo programs and `examples/m0` with `-Wall -Wextra -Werror` |
| Agent `tiktik-agent` (`info`, `parse`, `capture`, `serve`) | Runs on the target. Output equals QNX's own `traceprinter` record for record: 6,811/6,811 (block10), 16,445/16,445 (sem-lock demo), and 19,371/19,371 on a capture taken through `TraceEvent()`; time error 0 ns. `scripts/check_agent_vs_traceprinter.py` |
| Capture through the kernel trace API | `agent/src/tracectl.c`: `tracelogger -d1` only saves buffers; the agent starts tracing with `TraceEvent()` and filters the kernel to the classes the host reads. Same records, half the file size. Under a kernel-call storm: **0 events dropped** against 40-41 million with plain `tracelogger` (m0-findings §6). `TIKTIK_LOGGER=plain` keeps the old path |
| Resource manager `/dev/tiktik` | `agent/src/resmgr.c`: `ctl`, `status`, `events`; timer pulse ends the window; readers of `events` stay REPLY-blocked until the capture is decoded. `tiktik run` restarts it after each deploy and captures through it; the host posts its verdicts, so `cat /dev/tiktik/status` on the target shows them. Checked on the target (m0-findings §6) |
| Shared sync object identity | Agent resolves shared-memory addresses with `DCMD_PROC_MAPINFO`; one semaphore shows as one `shm:` object in every process |
| `tiktik doctor` | All 7 checks pass against the target |
| `tiktik run --bug sem-lock` | 3/3 runs: "unbounded priority inversion", brake_ctrl waited 25–41 ms on diag_logger's semaphore while telemetry ran |
| `tiktik run --bug none` | 10-run soak (session 4): 9/10 pass all five contracts; 1 run missed brake-latency in 2 of 770 samples (2.33 ms) while the kernel's clock thread held the CPU for 393 µs (QEMU overhead). Earlier 5-run soak: 4/5 |
| `tiktik run --bug fixed-prio` | 1/1: "server without priority inheritance" (status_srv stuck at prio 10) |
| `tiktik run --bug hog` | 1/1: sensor-period "cpu starvation by higher priority" (telemetry at prio 50) |
| Real workload: QNX's network stack | `examples/qnx-services`: contracts on `io-sock` and stock `ping`; the load is stock `on -p` busy loops, no Tiktik code. 1 run each: `none` 3/3 pass (io-sock 258 µs worst CPU wait); `hog-low` (prio 10) 3/3 pass; `hog-high` (prio 30) fails net-stack-cpu-wait at 2.32 s and ping-cpu-wait at 2.32 s, "cpu starvation by higher priority", blame names `sh` (prio 30). 0 dropped in all three. `samples/qnx-services/`, m0-findings §7 |
| Real captures | `samples/qnx/{none,sem-lock,fixed-prio,hog,m0-block10}.ndjson.gz`, 0 events dropped; `tiktik check` reproduces the verdicts offline |
| HTML report | Redesigned in session 5 (light "datasheet" layout, margin gauge per contract, numbered findings). Rendered from the real `sem-lock`, `hog` and `none` captures and checked in a headless browser at 1440×900, 1280×1000 and 390×844: no console errors, no sideways page scroll on mobile (the timeline scrolls inside its own box). Screenshots: `docs/img/report-*.png` |
| Host engine | `cd host && pytest -q` → 92 pass (44 original, regression tests for every bug below, AI, Groq and MCP tests). `make -C agent test` passes |
| Live AI (Groq, `openai/gpt-oss-120b`) | Session 5. `tiktik explain` on `sem-lock`, `fixed-prio` and `hog`: final run, all 4 root-cause groups got a model explanation that passed the guard. Earlier runs in the same session fell back honestly (one rate limit; one invented "30 ms"/prio 55). `tiktik draft`: "pedal sensor never blocked > 500 µs" became a valid `max_blocked` contract that fails on `sem-lock` (25.96 ms); "pedal sensor sampled every 5 ms" became a `period` with a stated 10% jitter; "gearbox controller every 10 ms" is rejected with exit 2 because no such thread exists. Key passed only through the environment; outputs in `~/m0work/live/` (not in the repo) |
| Codelab PR | https://github.com/qnx/codelabs/pull/104 (open). Adds only the markdown; `generate-codelabs.js` 0 warnings, landing tests 41/41. Not rendered with `claat` locally (downloading the binary was blocked by the sandbox) |
| MCP server (`tiktik mcp`) | All 8 tools listed and called over real stdio by an MCP client; `tiktik_build_deploy` + `tiktik_run` drive the real target |
| Agent loop | A coding agent (headless, MCP tools plus Read/Edit/Grep/Glob, no shell) took the seeded sem-lock build from 4 failing contracts to 5 passing in 13 turns, 36 s, on the target. Full record: `docs/agent-loop.md` |
| Codelab | `codelab/catch-priority-inversion-qnx8/` (QNX codelab format). Every command and output re-run from a fresh clone of the public repo on the target, including the raw `tracelogger`/`traceprinter` step |
| Pitch film | `video/film/` (Remotion source in `src/v5/`, mix tool `tools/mix_v5.py`, captions, thumbnail, YouTube copy, `NOTE.md` ledger of real vs designed). **v5**, 2:34.04, 1080p60: keynote look (true black, white accent, red only for late), ElevenLabs narration (voice Sully, one take, script v5) and an original ElevenLabs Music score with synthesized sound design, mixed to -14 LUFS; no burned-in captions (YouTube shows the SRT). Acts: Mars, the brake bug, Tiktik and its blame, why QNX (microkernel), the real target session (`video/runs/rec-session.*`, played whole at ×4), traceprinter match, the INCONCLUSIVE rule, the agent fix (24.36 ms to 594 µs), and a use-case act (brakes, robot arms, infusion pumps, rail signals, drones, grid protection) drawn as labelled illustrations with example deadlines, not measurements. The network-stack scene from v2 was cut for time. Rules pass: under 3 min, original music, no third-party logos, every speed-up labelled. v2 (graphite and lime, 2:47.88) stays in `src/v2/`; v1 lives in git history. The MP4 itself is not committed |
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

Found in session 5 on the first live model runs (each fixed with a regression test):

17. The grounding check compared durations as text, so a correct "6 ms" was rejected against evidence "6.00 ms". Durations now compare as exact values ("6 ms" = "6.00 ms" = "6000 µs"; "39 ms" against "39.03 ms" is still rejected).
18. The model suggested `MutexCreate`, which QNX 8.0 does not have, and the guard let it through. API-like names must now be in `KNOWN_APIS` (`host/tiktik/explain.py`), every entry checked against the SDP 8.0 headers. The prompt also says when not to call something an inversion, that `ThreadCtl` does not set priority and that `SCHED_RR` never helps a lower priority (all three errors appeared in live output). Draft no longer swaps an unknown thread for an unrelated one.

19. `tiktik run --keep x.ndjson.gz` wrote plain NDJSON under a `.gz` name, then failed reading it back ("Not a gzipped file"). Found on the film's capture day; the capture is now gzipped when the name ends in `.gz`. Regression test in `tests/test_target.py`.

20. The guard accepted `ChannelCreate(0, ...)` (one parameter in QNX 8.0) and the made-up constant `SYNC_MUTEX` in a live answer. Calls are now checked against `ARITY`, taken from the SDP 8.0 prototypes, and QNX-style constants must be known or quoted in the evidence. Tests in `tests/test_ai.py`.

21. `no_priority_inversion` counted every lower-priority thread that ran while a thread waited on a semaphore, even when nobody held it. QNX's `io-sock` workers wait on a semaphore for work, so the network-stack contract failed with 8.30 ms on an idle system and 2.05 s beside a priority-10 load. A wait now counts only when a lower-priority holder is identified (`blame.inversion_holder`): a mutex owner, a thread that took the semaphore, or a message server. The seeded sem-lock bug is still caught (26.70 ms). Regression tests in `tests/test_model_contracts.py`.

22. With busy loops at priority 30, `tracelogger` (started at the default priority 10) could not save buffers and the kernel dropped 1,023 events: the run was INCONCLUSIVE instead of showing the starvation. The agent now spawns it at priority 63 (`TIKTIK_LOGGER_PRIO` overrides, clamped to the scheduler's range); the same load then dropped 0. Measured on the target (m0-findings §7); no host-side test, the fix is in the C agent.

Capture day for the film (2026-12-07, outputs in `video/runs/`): `tiktik doctor` 7/7 on the old path. First pass with `tracelogger`: `--bug sem-lock` 4 fail, brake-latency 24.68 ms, 36,607 events; `--bug none` 5/5, 715 µs; agent vs `traceprinter` 13,026/13,026. Second pass through `/dev/tiktik` and `TraceEvent()`: sem-lock 25.50 ms, 37,176 events; none 1.13 ms, 37,394 events; agent vs `traceprinter` on a filtered capture 19,371/19,371 (`check-traceevent-*`, gunzip first). Current files are from the third pass, with the logger at priority 63: `sem-lock` 4 fail, brake-latency 28.48 ms worst, unbounded priority inversion, 36,285 events, 0 dropped; `none` 5/5 pass, brake-latency 1.02 ms, 34,846 events, 0 dropped (`status-after-none.txt` is `cat /dev/tiktik/status` after it).

## Known gaps

- **Timing noise on this QEMU setup** (Hyper-V + WSL2 + KVM): the 5 ms sensor pulse arrived up to ~1.7 ms off schedule with nothing competing, and the kernel clock tick occasionally takes ~0.4 ms. The demo's sensor-period jitter is 1 ms (500 µs on hardware). About 1 in 10 healthy runs still misses one contract by a few hundred µs; Tiktik labels these honestly (late wake-up, kernel held the CPU). For the video: record a few green runs and pick one; do not edit outputs.
- **The AI guard checks names, numbers and call signatures, not reasoning.** It catches invented durations, threads, API names and constants, and calls with the wrong argument count (counts taken from the SDP 8.0 prototypes; the live `ChannelCreate(0, ...)` and `SYNC_MUTEX` are now rejected). It cannot judge whether the advice is right. The verdict is never affected. The stricter guard is tested with recorded answers; not yet re-run against a live model.
- Live AI was verified with Groq only. The Anthropic path is tested with a scripted model; no Anthropic key on the dev machine.
- Groq's free tier rate-limits a burst of calls; the client retries once after `Retry-After` and otherwise falls back to the deterministic explanation.
- PRD R-8 asked for a dark report theme. The report is now light by your request in session 5 (the dark card design looked generated). Status words stay text, not colour alone.
- The agent-loop record used a clone on the Windows disk because Claude Code on Windows refuses edits under `\\wsl.localhost` (two earlier runs diagnosed correctly but could not edit). Documented in `docs/agent-loop.md`.
- In the `hog` capture, brake-latency's small miss (0.28 ms) is labelled "bounded blocking"; the real cause is telemetry hogging the CPU at prio 50, which the sensor-period card names. The label is weak, not wrong about who held what.
- `no_priority_inversion` and blame look only at the CPU where the thread blocked or the holder ran; a holder migrating between CPUs is not followed.
- `tiktik-agent parse` on an old `.kev` whose processes have exited shows shared objects as addresses again.
- The kernel's trace filter state is global. After a Tiktik capture it stays at Tiktik's filters until the next program sets its own (plain `tracelogger` does).
- The trace logger runs at priority 63. While it writes a full buffer it preempts application threads below 63; that time is in the trace like any other thread's. Set `TIKTIK_LOGGER_PRIO` to change it.
- `no_priority_inversion` needs to see the call that started the wait (within 1 ms) to find a holder. If it is missing, the wait is not counted as inversion; `max_blocked` still measures it.
- The resource manager decodes a capture inside its single dispatch thread, so `status` does not answer for the second or two that takes.
- `TraceEvent()` filtering was measured on the QEMU target only. A workload whose own events (user marks, messages, sync calls, thread switches) exceed the buffers can still drop; that makes the run INCONCLUSIVE, never a pass.
- The report's timeline keeps only the first 400 intervals of each lane (`_MAX_LANE_INTERVALS`, `host/tiktik/engine.py`). A thread that switches state thousands of times during a long wait is drawn only for the start: in `samples/qnx-services/hog-high`, the `sh/tid1` lane stops at 17 ms of a 2.32 s wait. Verdicts and blame are unaffected. The film rebuilt that lane from the raw capture. Fix idea: join same-state neighbours and fold sub-pixel slivers before capping.
- Not started: host-side traceprinter fallback parser, Raspberry Pi run (no hardware).
- The QNX Software Center command-line client failed to log in with correct credentials; the GUI worked (m0-findings §3). Ask in Discord if CLI installs are needed.
- `pip install` setuptools deprecation warnings (licence table, templates package); harmless.
- The codelab's `authors:` field holds the GitHub handle (in the repo and in PR #104); other codelabs use a real name. Change it on the PR branch if you want your name there.

## Where things are

- Repo: `~/tiktik` in WSL Ubuntu. Host venv: `~/tiktik/.venv`.
- SDP: `~/qnx800` (`source ~/qnx800/qnxsdp-env.sh`). Software Center: `~/qnx/qnxsoftwarecenter`.
- Target image: `~/qnx-images/qemu`. Start: `cd ~/qnx-images/qemu && mkqnximage --run=-h`; IP: `mkqnximage --getip`; stop: `mkqnximage --stop`. If networking fails after a WSL restart: `sudo virsh net-start default`.
- Scratch captures from this session: `~/m0work` (not in the repo).

## Next steps

Submission target is Dec 14 (deadline Dec 16, 3:00 am Manila).

1. Video: v5 built (`video/film/out/tiktik-v5.mp4`, not committed). Watch it once with sound, then upload to YouTube as **Public** with `video/film/out/YOUTUBE.md` (title, description, chapters, `tiktik-v5.en.srt`, `tiktik-v5-thumbnail.png`; answer Yes to synthetic content).
2. Paste `docs/devpost.md` into the Devpost form; add the video link (the codelab link is filled in).
3. Watch qnx/codelabs#104 for review comments.
4. If time remains: Raspberry Pi run (no hardware so far).
