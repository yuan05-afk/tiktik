# Script v5, as recorded (film v5)

v5 (2026-12-07) replaces v4 for a calmer keynote film: true black ground, white accent, one idea per frame. Changes from v4: "Nothing was broken. It was late."; the network-stack act is cut (its 40,428,398 number stays on screen over the INCONCLUSIVE rule); a new act says Tiktik is not only for cars and shows six use cases as labelled illustrations with example deadlines ("any QNX 8.0 program"); the close ends on "with a codelab to try it today". Same voice (ElevenLabs "Sully", eleven_v4, one take, 137.4 s; film 2:34.04). Text sent to ElevenLabs: `video/film/voice/vo-v5.txt`; caption text with real spellings: `video/film/voice/captions-v5.txt`. Every measured number still comes from the sources in the v3 table below; the use-case deadlines are examples, not measurements, and are labelled so on screen. Film ledger: `video/film/NOTE.md`.

> July, 1997. A spacecraft on Mars began resetting itself. Again... and again. Nothing was broken. It was late. A low-priority task held a lock. A high-priority task waited for it. And a task in the middle kept the first one off the CPU.
>
> Today, on QNX 8, I wrote the same bug into a brake-by-wire demo. The brake command is due in 2 milliseconds. It leaves after... 24. At 60 miles an hour, that's two more feet. Nothing crashes. And nothing tells you why.
>
> This is Tiktik. Unit tests for deadlines. You write the deadline as a contract. Tiktik reads the kernel's own trace, and tells you who made you late. The logger held the lock. Telemetry kept it off the CPU. A semaphore has no owner, so nothing could boost it. Mars, all over again.
>
> Why QNX? Because it's a microkernel. Drivers, the network stack, your app: each is its own process, talking through a tiny kernel. So the kernel sees every message, every lock, every switch. Tiktik listens, from a resource manager on the target, and its decoding matches QNX's own tools, event for event. If a trace ever drops events, it never calls that a pass.
>
> Then I handed the brake bug to an AI coding agent, with one instruction: make the contracts pass. No shell. Only Tiktik's tools. It read the blame, swapped the semaphore for a mutex that inherits priority, rebuilt, and ran them again.
>
> 24 milliseconds... became 594 microseconds. Five contracts. All passing. In 36 seconds. The same fix engineers sent to Mars: priority inheritance. This time, caught on the ground.
>
> And it isn't only brakes. A robot arm that has to stop in time. A pump's next dose. A train signal. A drone holding still in the wind. A relay that trips the grid in milliseconds. If it runs on QNX and it has a deadline, Tiktik can test it.
>
> A model can explain a finding, but it never decides one. Every name, number and API it writes is checked against the trace and the QNX headers. Tiktik is open source, with a codelab to try it today.
>
> Tiktik. Deadlines, tested.

# Script v4, as recorded (film v2)

v4 (2026-12-07) replaces v3 after the v1 film was rejected for its look and lack of emotion. Changes: a new voice (ElevenLabs "Sully", eleven_v4, one take), an act that explains why QNX makes Tiktik possible (the microkernel: drivers, the network stack and apps are separate processes talking through a tiny kernel, so the kernel sees every message, lock and switch), the road stakes (60 mph, almost two more feet), an original score and no burned-in captions. The text sent to ElevenLabs is `video/voice/vo-v4.txt` (phonetic spellings: "Cue-nix" for QNX, "Tick-tick" for Tiktik); the caption text with real spellings is `video/film/voice/captions-v4.txt`. Every number still comes from the sources in the v3 table below; the film ledger is `video/film/NOTE.md`.

The v3 plan follows for history.

# Script v3, storyline A "The 24 ms bar", Mars cold open (voice not generated yet)

v3 (2026-12-07): a cold open on Mars Pathfinder (1997), the best-known priority inversion, which has the same shape as the demo's bug and the same fix. The film opens on Mars and closes on "caught on the ground". Every number is now pinned to committed evidence, so capture day cannot contradict the voice:

| Number in the voice | Source (committed) |
|---|---|
| twenty-four ms, 594 µs, 4 failing → 5 passing, 36 s | `docs/agent-loop.md` (2026-12-06 recorded agent session on the target) |
| 19,371 events, not one different | `video/runs/check-traceevent-result.txt` |
| 40 million dropped vs none | `docs/m0-findings.md` §6 (kernel-call storm) |
| network stack starved for over two seconds | `samples/qnx-services/run-hog-high.txt` (2.32 s) |

The terminal and report shots in beats 3–4 must come from the agent session's first run (24.36 ms) or carry a small label naming their run, so no on-screen number disagrees with the voice.

**One metric carries the film:** the worst brake latency (pedal_sample → brake_cmd_out). The bar is that span: 24.36 ms against a 2 ms tick, shrinking to 594 µs in beat 7.

About 400 words of voice. Harvester's Brian read 405 words in 150 s (2.7 words/s), so expect about 2:30 of voice and 2:40 of film, under the 3:00 limit.

| # | Time (est.) | Picture | Voice |
|---|---|---|---|
| 1 | 0:00–0:16 | Cold open. Flat paper ground, small caption "Mars Pathfinder, 1997". Three lanes drawn as an illustration (labelled so): *low* holds a lock (hatched), *high* waits (accent), *medium* runs and keeps *low* off the CPU. A small reset counter ticks. | "In 1997, a spacecraft on Mars began resetting itself, again and again. Nothing was broken. A low-priority task held a lock. A high-priority task waited for it. And a task in the middle kept the first one off the CPU." |
| 2 | 0:16–0:28 | Match cut: the same three lanes, relabelled from real data: diag_logger prio 10, brake_ctrl prio 45, telemetry prio 20. Below them the bar draws to 24.36 ms past the 2 ms tick. Small "QNX 8.0 · QEMU, durations indicative". | "Today, on QNX 8, I wrote the same bug into a brake-by-wire demo. The brake command is due in two milliseconds. It leaves after twenty-four. Nothing crashes. And nothing tells you why." |
| 3 | 0:28–0:55 | Pull back: the lanes are the report's timeline; the blame chain rises above them; "Tiktik" on the report masthead. | "This is Tiktik: unit tests for deadlines on QNX. You write the deadline as a contract. Tiktik reads the kernel's own trace, and tells you who made you late. The brake controller, at priority forty-five, waited on a semaphore held by the logger, at priority ten, while telemetry, at twenty, kept the logger off the CPU. A semaphore has no owner, so the kernel could not boost it. Mars, all over again." |
| 4 | 0:55–1:20 | The terminal (`tiktik run`, `via /dev/tiktik` visible) beside the target's `cat /dev/tiktik/status`; then the traceprinter check line; then two drop counters: 40,400,000 vs 0. | "Every number comes from the kernel. One command deploys to the target, where Tiktik runs as a QNX resource manager and drives the kernel trace API. It decodes the trace exactly as QNX's own tools do: 19,371 events, not one different. And on a system flooded with kernel calls, where plain tracing dropped forty million events, Tiktik's filtered trace dropped none." |
| 5 | 1:20–1:38 | `examples/qnx-services/tiktik.yaml` (contracts on `io-sock/*`), then the `hog-high` finding: io-sock prio 21 ready, `sh` prio 30 running, 2.32 s. | "It works on code it didn't write, too. Point it at QNX's own network stack, run a busy loop above it, and Tiktik shows the stack starved of the CPU for over two seconds, and names the loop. If a trace drops events, it never calls that a pass." |
| 6 | 1:38–2:00 | One line on a flat page: "make the timing contracts pass". The agent's real tool calls tick by (sped up, labelled, running clock): run → 4 red, get_blame, edit `common.h` (3-line diff), build_deploy, run. | "Then I gave the brake bug to an AI coding agent, with one instruction: make the timing contracts pass. No shell. Only Tiktik's tools, on the target. It ran the contracts, read the blame chain, swapped the semaphore for a mutex that inherits priority, rebuilt, redeployed, and ran them again." |
| 7 | 2:00–2:18 | The opening bar shrinks from 24.36 ms to 594 µs, inside the tick. Table: 5 of 5 pass, clock stops at 36 s. Brief return of the Mars caption. | "Twenty-four milliseconds became five hundred ninety-four microseconds. Four failing contracts, five passing, in thirty-six seconds. It's the same fix engineers uploaded to Mars: priority inheritance. This time, it was caught, and fixed, on the ground." |
| 8 | 2:18–2:34 | Pipeline figure builds in three steps; then the codelab page. | "A model can explain a finding, but it never decides one. Every name, number and API it writes is checked against the trace and the QNX headers. Tiktik is open source, with a step-by-step codelab for anyone with a free QNX licence." |
| 9 | 2:34–2:40 | End card: "Tiktik. Deadlines, tested." github.com/yuan05-afk/tiktik · Yuan Andrei C. Mariano · QNX Global Hackathon | "Tiktik. Deadlines, tested." |

The voice text sent to ElevenLabs is `video/voice/vo-v3.txt`: the same words with "QNX" written "Cue-nix", "Tiktik" written "Tick-tick", numbers and units spelled out, and a few delivery tags (`[serious]`, `[confident]`, `[curious]`, `[warmly]`) as in the Harvester voice. Captions keep the real spelling.

## Claims table

| Beat | Claim | Backed by |
|---|---|---|
| 1 | 1997, a spacecraft on Mars reset repeatedly; low-priority task held a lock, high-priority waited, medium kept low off the CPU | Mars Pathfinder, public record (Glenn Reeves, JPL, "What really happened on Mars?", 1997). Illustration, labelled as such; no NASA footage or logos |
| 2 | Same bug in a brake-by-wire demo on QNX 8; due in 2 ms, leaves after 24 | `examples/brake-by-wire` `--bug sem-lock`; `tiktik.yaml` `max: 2ms`; 24.36 ms in `docs/agent-loop.md` |
| 2 | Nothing crashes; nothing tells you why | the demo keeps running in `sem-lock`; it prints no diagnosis |
| 3 | prio 45 controller waited on a semaphore held by prio 10 logger; telemetry prio 20 kept it off the CPU; a semaphore has no owner | blame chain of the same run (`docs/agent-loop.md`, `host/tiktik/blame.py`) |
| 4 | Runs as a resource manager, drives the kernel trace API | `agent/src/resmgr.c` `serve()`, `agent/src/tracectl.c` `trace_begin()`; `via /dev/tiktik` in `video/runs/run-*.txt` |
| 4 | 19,371 events, not one different from QNX's tools | `video/runs/check-traceevent-result.txt` (`traceprinter` vs agent) |
| 4 | Plain tracing dropped forty million, filtered dropped none | `docs/m0-findings.md` §6: 40.4 M dropped vs 0, same storm |
| 5 | QNX's own network stack; busy loop above it; starved over two seconds; loop named | `examples/qnx-services/`; `samples/qnx-services/run-hog-high.txt` (2.32 s, `sh` prio 30) |
| 5 | A trace with dropped events is never a pass | `host/tiktik/contracts.py` INCONCLUSIVE; exit code 2 |
| 6 | One instruction, no shell, only Tiktik tools; the steps listed | `docs/agent-loop.md` |
| 7 | 24 ms → 594 µs, 4 failing → 5 passing, 36 s | `docs/agent-loop.md` |
| 7 | Same fix engineers uploaded to Mars: priority inheritance | Reeves 1997: JPL enabled priority inheritance on the mutex by uploading a patch |
| 8 | Model never decides; names, numbers and APIs checked against the trace and the QNX headers | `host/tiktik/explain.py` `check_grounded`, `KNOWN_APIS`, `ARITY` (SDP 8.0 prototypes) |
| 8 | Open source, codelab, free QNX licence | LICENSE (Apache-2.0); `codelab/`; QNX Everywhere non-commercial licence |

### Wording to avoid
- Any brand name for the agent or model on screen or in the voice.
- "Real-time guarantee", "certified", "safety-proven". Tiktik gives evidence; it certifies nothing.
- Timing numbers without the small "QEMU, durations indicative" note on screen (beats 2 and 7).
- NASA or JPL logos or footage; the Mars beat is a labelled illustration.
- "Raspberry Pi" (never run on hardware).
- Calling `io-sock` slow or buggy: the busy loop is ours and runs above it on purpose; the point is that Tiktik names it.
