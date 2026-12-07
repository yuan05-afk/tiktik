# Tiktik pitch film: intake and plan (draft for approval)

Status: **built** (2026-12-07). The film follows `SCRIPT.md` v3; source, captions and upload copy are in `video/film/`, and `video/film/NOTE.md` lists what is real and what is designed. This file is kept as the plan of record.

## 1. Intake

| Item | Answer | Source |
|---|---|---|
| Title on screen | **Tiktik**, tagline "Unit tests for deadlines on QNX 8.0" | README |
| Credit | "Yuan Andrei C. Mariano", QNX Global Hackathon, track Developer Tooling & Host Tools | README, PRD §2 |
| Venue and viewers | Devpost judges, on a laptop or phone, may stop at 3:00 | PRD §13 |
| Length | **Target 2:30**, hard cap 2:59 | Yuan; PRD §13.1 |
| Format | 1920×1080, 60 fps, H.264 + AAC, -14 LUFS; public YouTube link | playbook §3; PRD §13.1 |
| Hero message | Tiktik makes timing a test you can write: it reads the QNX kernel trace and names the thread chain that made you late, and a coding agent can fix it on the target | Yuan |
| Voice | ElevenLabs (audition 3 voices on the hardest line before generating) | Yuan |
| Music | Undecided; the winner used none. No copyrighted music in any case | PRD §13.1 |
| Look | The report's own paper-datasheet tokens: frame #1c1b18, paper #f3eee4, ink #23211d, accent #c4461c; system sans for words, mono for numbers and names. Flat ground, no gradients or glow | report.html |
| Engine | **Remotion** (playbook default; same stack as the winning Harvester film) | playbook §0 |
| Captions | Burned in, in their own bar under the picture, plus an SRT | PRD §13.1, playbook mistake 3 |

### Rules to respect (Official Rules §4, pasted by Yuan 2026-12-07)

- "should be less than three (3) minutes. Judges are not required to watch beyond three minutes."
- "should include footage that shows the Project functioning on the device for which it was built": the QEMU console running QNX 8.0 and the host terminal driving it.
- Uploaded to YouTube and public (the form rejects unlisted, private and password-protected videos).
- "must not include third party trademarks, or copyrighted music or other material unless the Entrant has permission": no browser chrome, taskbar, editor or app logos; say "an AI coding agent", not a product name. No space-agency footage.
- All materials in English.
- AI voices are not restricted by the rules. Disclose the synthetic voice anyway, as Harvester did.
- Submission period ends Dec 15, 2:00 pm ET (Dec 16, 3:00 am Manila). Drafts can be saved and edited until then; nothing can change after.

## 2. Real data the film may use (scouted 2026-12-07)

**One figure per thing on screen.** Different runs give different numbers, so each beat takes its numbers from one source and never mixes sources in one frame.

| Source | Numbers |
|---|---|
| `samples/qnx/sem-lock.ndjson.gz` (report and terminal beats) | 4 of 5 contracts fail; brake-latency 25.96 ms worst against 2.00 ms (21 of 837); ctrl_loop prio 45 waited 25.37 ms on a semaphore held by diag_logger/main prio 10; telemetry/compress prio 20 ran 24.64 ms |
| `samples/qnx/none.ndjson.gz` | 5 of 5 pass; brake-latency 989 µs worst |
| `samples/qnx/hog.ndjson.gz` | CPU starvation: pedal_sensor waited 33.90 ms while telemetry at prio 50 ran 32.69 ms |
| `docs/agent-loop.md` (agent beat) | 4 failing to 5 passing, 13 turns, 36 s; brake-latency 24.36 ms to 594 µs |
| Agent vs QNX `traceprinter` | 16,445 of 16,445 events, 0 ns difference |
| Live AI guard (session 5) | The model suggested `MutexCreate`, which QNX 8.0 does not have; now rejected |

Recommendation: re-run the agent loop once during capture, with a fresh sem-lock run, so the terminal, report and agent beats all come from the same day. Otherwise state on screen which run each number comes from.

### Claims the old PRD script (§13.3) makes that are no longer true

| PRD line | Reality | Use instead |
|---|---|---|
| "waited 31.2 ms" / "Two fail" | 25.37 ms waited, 4 fail (sem-lock sample) | Numbers from the table above |
| "exposes itself as a QNX resource manager", `cat /dev/tiktik/status` | Built and verified on the target (commit 4b0a7fb, m0-findings §6); `tiktik run` captures through it | Allowed. Use the real `video/runs/status-after-none.txt` |
| "`TraceEvent()`" callout | Built: the agent starts and filters the trace with `TraceEvent()`; 0 dropped under a kernel-call storm where plain `tracelogger` dropped 40 million (m0-findings §6) | Allowed, with those numbers |
| Raspberry Pi shot, "works on Raspberry Pi" | Never run on hardware | Drop, or "QEMU today" |
| "first priority inversion in fifteen minutes" | Not timed | "step by step" |
| "Dark theme" | Report is now light, by Yuan's request | Report as it is |
| "four ✓" | Five contracts | "five pass" |

## 3. Three storylines (pick one)

### A. "The 25 milliseconds" (one object carries the film)
Opens on a single real bar from the sem-lock timeline: the brake controller, blocked, 25.37 ms long, against a 2 ms tick mark. The voice asks why a priority-45 thread waited behind a priority-10 one. The camera pulls back from that bar into the report's blame chain, then into the terminal that produced it, then to the QEMU console running QNX 8.0. The same bar comes back in the agent beat: an AI coding agent reads it, swaps the semaphore for a mutex, re-runs, and the bar shrinks to under a millisecond on screen. Ends on the bar, now tiny, and the URL.
*Why it could win:* one image the judge remembers, real data animated honestly (the winner's map trick), and the agent beat is the climax.
*Risk:* the shrink must use numbers from one run (re-record).

### B. "It passed every test" (before/after, problem-first)
Opens on a green functional test run, then the same build on the QNX target under Tiktik: four red lines. Mars Pathfinder told in one sentence over plain type (no footage). Then the product tour in order: contract YAML, `tiktik run`, the report, the hog capture showing a different cause, then the agent beat, then "under the hood" with the pipeline figure, and the codelab. Ends on "Deadlines, tested."
*Why it could win:* the clearest for a judge who doesn't know real-time systems; follows the judging criteria in order.
*Risk:* the most conventional shape; many entries will look like this.

### C. "Hand it to the agent" (the agent's 36 seconds are the spine)
Opens cold on one instruction on a flat page: "the demo misses its timing contracts, make them pass", with a clock. The film follows the recorded session turn by turn (sped up and labelled), and at each tool call it cuts away to show what Tiktik gave back: the contract table, the blame chain, the timeline, the rebuild, then the green run. The product is explained through what the agent saw. Close on the honest point: the agent measured its fix on QNX instead of guessing, and the verdict never came from a model.
*Why it could win:* strongest on "Innovation & AI Creativity"; nobody else will have a recorded agent fixing a real-time bug on a QNX target.
*Risk:* a judge new to priority inversion may not follow; needs a 10 s primer up front.

**Recommendation: A**, with C's agent beat as its climax. It is the most memorable, it carries one real object across every seam, and it still gives the agent the biggest moment.

## 4. Decisions (Yuan, 2026-12-07)

1. Storyline: **A, "The 25 ms bar"**, with the agent beat as the climax.
2. "QNX" is said **"cue-nix"**; "Tiktik" as "TICK-tick" (write phonetically in the ElevenLabs text if needed).
3. Music: **none**.
4. **Re-record** on capture day: a fresh `tiktik run --bug sem-lock`, `--bug none`, and the agent loop, so every number in the film comes from one day. The VO numbers are filled in from those runs, so the data runs happen **before** the voice is generated.
5. Still open: your name on the end card (default: yes, as in the README).
6. Voice: **the Harvester Risk Atlas voice**, ElevenLabs premade **Brian** ("Deep, Resonant and Comforting") on **eleven_v4**. No auditions; one generation. Same light polish chain as Harvester (`video/NOTE.md` there): `highpass=f=60:poles=2, deesser=i=0.2:m=0.5:f=0.5, acompressor=threshold=-24dB:ratio=1.8:attack=10:release=160:knee=6:makeup=1.2, alimiter=limit=0.89:attack=4:release=60`, 48 kHz mono. Harvester cost 2,380 credits for 2:48; expect about 2,100 for 2:30. Disclose in the YouTube text and Devpost as Harvester did ("an ElevenLabs synthetic voice").

### Revised order for storyline A
1. Boot the VM; data runs (sem-lock, none, hog via `check` on the sample, agent loop). Save the outputs under `video/runs/`.
2. Fill the script's numbers from those runs; claims table complete.
3. One generation with Brian on eleven_v4 (decided; no auditions), then measure word timing.
4. Film capture (terminal casts, report at 60 fps, QEMU console).
5. Build, audit, critique, render, QC, deliver.

## 5. Capture list (after approval)

| Shot | How | Notes |
|---|---|---|
| QEMU console booting QNX 8.0, `uname -a` | Real terminal, recorded | Boot the VM first; hide hostnames and IPs |
| `tiktik run --bug sem-lock`, `--bug none` | Real terminal, asciinema cast re-typeset in the film's mono font from the real output | Declared as "real output, re-typeset" in NOTE.md |
| HTML report (sem-lock, hog, none) | Playwright, frame-exact 60 fps, real scroll and clicks | Already rendered locally; no personal data in it |
| Agent session | From the recorded stream-json log, re-typeset; no product UI or logos | "an AI coding agent" in VO |
| `tiktik explain` (Groq) | Real terminal | No key on screen; env var set off-camera |

## 6. Build order and acceptance

Script → 3 voice auditions → one generation, measured word timing → captures → animatic on stills → audit → critique (max 3 rounds) → final render → `qc_render.py` → watch once with sound → delivery set (1080p60 master, SRT, thumbnail, YouTube text with chapters, NOTE.md real-vs-designed ledger).

Accept when: duration ≤ 2:59 (target 2:30) exact; every product beat is real footage or real output; every VO sentence is in the claims table; no logos, keys, IPs or personal data; captions equal the script; -14 LUFS ±1; legible on a phone.

Time budget: Dec 8–9 script, voice and captures; Dec 10–12 build and audits; Dec 13 final and upload; submit Dec 14.
