# YouTube upload copy

Upload `tiktik-pitch.mp4`, the thumbnail `youtube-thumbnail.png` and the captions `tiktik-pitch.en.srt` (Subtitles → Upload file → With timing, English). Visibility: **Public** (the Devpost form rejects unlisted, private and password-protected videos). The captions are also burned in.

When YouTube asks about altered or synthetic content, answer **Yes**. The narration is a synthetic voice (ElevenLabs).

## Title (66 characters)

Tiktik: unit tests for deadlines on QNX 8.0 | QNX Global Hackathon

## Description

In 1997, Mars Pathfinder kept resetting itself because of a priority inversion. I wrote the same bug into a brake-by-wire demo on QNX 8.0. The brake command is due in 2 ms and leaves after 24.

Tiktik checks deadlines on QNX the way unit tests check code. You write each deadline as a timing contract. Tiktik reads the kernel's own trace and tells you which thread made you late, and why.

- Runs on the target as a QNX resource manager (/dev/tiktik) and captures through the kernel trace API (TraceEvent).
- Decodes traces exactly as QNX's traceprinter does: 19,371 of 19,371 events match.
- If a trace drops events, the result is INCONCLUSIVE, never a pass.
- Includes MCP tools, so a coding agent can run the contracts, read the blame chain and fix the code. In this demo the agent went from red to green in 36 seconds.
- Fixed rules decide each verdict. A model only explains it, and every name, number and API it writes is checked against the trace and the QNX 8.0 headers.

Code (Apache-2.0): https://github.com/yuan05-afk/tiktik
Codelab, Catch a priority inversion on QNX 8.0: https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md
Submitted to the QNX codelabs: https://github.com/qnx/codelabs/pull/104

Chapters
00:00 Mars Pathfinder, 1997
00:17 The same bug on QNX 8.0
00:31 Tiktik: timing contracts and blame
00:59 Running on the QNX 8.0 target
01:26 QNX's own network stack
01:43 A coding agent fixes it
02:04 24 ms to 594 µs: priority inheritance
02:22 Rules decide, a model explains

Every number in this film comes from a capture committed to the repository; see video/film/NOTE.md. The terminal at 1:00 is a recording of a real run on the target, played at 2x. The Mars sequences are illustrations. Timings were measured on a QEMU target, so durations are indicative.
Narration: synthetic voice (ElevenLabs). Type: IBM Plex (SIL OFL).

Built for the QNX Global Hackathon 2026.

## Tags

QNX, QNX 8.0, real-time, RTOS, priority inversion, kernel tracing, timing analysis, embedded, Mars Pathfinder, MCP, developer tools
