# YouTube upload copy (v5)

Published: https://youtu.be/tCl4n11rR9Y (2026-12-07).

Upload `tiktik-v5.mp4`, the thumbnail `tiktik-v5-thumbnail.png` and the captions `tiktik-v5.en.srt` (Subtitles → Upload file → With timing, English). Visibility: **Public** (the Devpost form rejects unlisted, private and password-protected videos). Nothing is burned in; YouTube shows the captions.

When YouTube asks about altered or synthetic content, answer **Yes**. The narration is a synthetic voice (ElevenLabs) and the score was generated with ElevenLabs Music.

## Title (63 characters)

Tiktik: unit tests for deadlines on QNX 8.0 | QNX Global Hackathon

## Description

In July 1997, a spacecraft on Mars kept resetting itself because of a priority inversion. I wrote the same bug into a brake-by-wire demo on QNX 8.0. The brake command is due in 2 ms and leaves after 24.

Tiktik checks deadlines on QNX the way unit tests check code. You write each deadline as a timing contract. Tiktik reads the kernel's own trace and tells you which thread made you late, and why. It works because QNX is a microkernel: drivers, the network stack and your app are separate processes talking through the kernel, so the kernel sees every message, lock and switch.

- Runs on the target as a QNX resource manager (/dev/tiktik) and captures through the kernel trace API (TraceEvent).
- Decodes traces exactly as QNX's traceprinter does: 19,371 of 19,371 events match.
- Under a kernel-call storm, plain tracing dropped 40,428,398 events; Tiktik's filtered capture dropped none. If a trace drops events, the result is INCONCLUSIVE, never a pass.
- Includes MCP tools, so a coding agent can run the contracts, read the blame chain and fix the code. In this demo the agent went from red to green in 36 seconds.
- Not only for cars: the contracts (latency, period, max blocked time, no priority inversion, CPU budget) fit any QNX 8.0 program with a deadline, such as robot arms, infusion pumps, rail signals, drones and grid protection relays.
- Fixed rules decide each verdict. A model only explains it, and every name, number and API it writes is checked against the trace and the QNX 8.0 headers.

Code (Apache-2.0): https://github.com/yuan05-afk/tiktik
Codelab, Catch a priority inversion on QNX 8.0: https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md
Submitted to the QNX codelabs: https://github.com/qnx/codelabs/pull/104

Chapters
00:00 Mars, 1997
00:22 The same bug on QNX 8.0
00:40 Tiktik: timing contracts and blame
01:00 Why QNX: a microkernel
01:13 Running on the QNX 8.0 target
01:25 A coding agent fixes it
01:41 24 ms to 594 µs: priority inheritance
01:57 Anywhere a deadline matters
02:14 Rules decide, a model explains

Every number in this film comes from a capture committed to the repository; see video/film/NOTE.md. The terminal at 1:13 is a recording of a real run on the target, played at 4x; the agent's clock is sped up and labelled. The Mars, road, microkernel and use-case pictures are illustrations and are labelled as such; the deadlines shown for robot arms, pumps, rail, drones and grid relays are examples, not measurements. Timings were measured on a QEMU target, so durations are indicative.
Narration: synthetic voice (ElevenLabs). Music: original score generated with ElevenLabs Music; sound design synthesized for the film. Type: Archivo and JetBrains Mono (SIL OFL).

Built for the QNX Global Hackathon 2026.

## Tags

QNX, QNX 8.0, real-time, RTOS, microkernel, priority inversion, kernel tracing, timing analysis, embedded, MCP, developer tools, robotics, medical devices, rail, drones, power grid
