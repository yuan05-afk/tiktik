# Tiktik pitch film: what is real and what is designed

2:44.86, 1920×1080, 60 fps, H.264 + AAC. Remotion 4.0.539, narrated by ElevenLabs (voice "Brian", eleven_v4, one take), type IBM Plex Sans and Mono (SIL OFL). Voice only, no music. Burned-in English captions (PRD 13.1) plus `tiktik-pitch.en.srt` / `.vtt`. Script: `video/SCRIPT.md` (v3); the text sent to ElevenLabs: `video/voice/vo-v3.txt`.

## Ledger

| On screen | Kind | Source |
|---|---|---|
| Mars Pathfinder lanes (high / low / medium; and the fix) | **Illustration**, labelled on screen | Drawn to explain the story, not data |
| "System resets" squares | **Designed** | Three marks for "again and again" |
| brake_ctrl / diag_logger / telemetry lanes, 24.60 ms, "worst of 897", 2 ms deadline | Real capture, re-drawn | `video/runs/film-sem-lock.json` and `.ndjson.gz` (QNX 8.0 QEMU, 6 Dec 2026), lanes from the report's own timeline |
| `tiktik.yaml` brake-latency contract | Real | `tiktik.yaml` |
| The Tiktik report, rings and underline | Real UI (screenshot of `video/runs/film-sem-lock.html`); the marks are drawn on top | `tiktik check` output |
| Terminal at 1:00–1:09 (`uname -a`, `tiktik run --bug sem-lock`, `cat /dev/tiktik/status`) | **Recorded footage** of a real session against the QNX 8.0 QEMU target, 7 Dec 2026, played ×2 with a running clock. Recorded byte for byte with `script --log-timing` and drawn by the film's terminal panel; nothing edited. Its numbers (25.71 ms, 34,011 events) are that run's own | `video/runs/rec-session.log`, `rec-session.tm`, `rec-demo.sh` (the script types each command at a fixed pace, then runs it) |
| 19,371 = 19,371, 0 ns time error | Real | `video/runs/check-traceevent-result.txt` |
| Storm: 40,428,398 dropped vs 0 | Real | `docs/m0-findings.md` §6 (3 s captures) |
| `net-stack-cpu-wait` contract | Real | `examples/qnx-services/tiktik.yaml` |
| io-sock/clock (0) and sh/tid1 lanes, 2.32 s | Real capture, re-drawn | `samples/qnx-services/hog-high.json`; the sh/tid1 lane was rebuilt from `hog-high.ndjson.gz` with `tiktik.model` because the report keeps only a lane's first 400 intervals (sub-ms slivers folded; it ran 2.28 s inside the wait) |
| INCONCLUSIVE line | Real wording, re-set | Tiktik's verdict text for the plain-tracelogger storm run |
| Agent tool calls, diff lines | Real calls, abbreviated | `docs/agent-loop.md` (Claude Code headless, `claude-sonnet-5-5`, 13 turns) |
| Agent clock 0 → 36 s | Real total, **sped up**, labelled; intermediate ticks are keyed to the narration | `docs/agent-loop.md` |
| Five contracts before / after; 24.36 ms → 594 µs | Real | `docs/agent-loop.md` table |
| `MutexCreate()` rejected | Real model answer (Groq `openai/gpt-oss-120b`, live run); the guard now rejects it | `README.md` (AI section), `host/tests/test_ai.py`, STATUS bug 18 |
| Rules / model diagram ("Model: optional, any provider") | **Designed** | Describes `host/tiktik/blame.py`, `contracts.py` and the explain guard |
| GitHub repo and codelab pages | Real UI (screenshots, 7 Dec 2026) | github.com/yuan05-afk/tiktik |

No third-party brand appears in the picture (PRD 13.1): the model provider and the voice service are named only here and in the upload copy.

The voice says "twenty-four" for both the hook (this capture: 24.60 ms) and the agent run (24.36 ms); the screen shows each number with its own source.

## Rebuild

```sh
npm install
python tools/check_cues.py           # every picture cue lands on its word; a missing word fails
npx tsc --noEmit
node tools/stills.mjs Film look/sheet.png 5 30 60 90 120 150    # contact sheet
npm run final                        # out/tiktik-pitch.mp4 (Remotion's JPEG frames come out full range, yuvj420p)
ffmpeg -i out/tiktik-pitch.mp4 -vf "scale=in_range=pc:out_range=tv,format=yuv420p" -c:v libx264 -crf 16 -preset slow \n  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a copy -movflags +faststart out/final.mp4
npx remotion still src/index.ts Thumb out/youtube-thumbnail.png
python tools/srt.py captions.txt src/words.json 0 out/tiktik-pitch.en.srt
python ~/.claude/skills/avp-video-playbook/scripts/qc_render.py out/tiktik-pitch.mp4 --expect-duration 164.86 --fps 60 --size 1920x1080
```

Real screenshots are taken with `node tools/capture.mjs` (Edge headless, 1600×1000 at DPR 2). Audio: `tools/master.py` builds `public/audio/vo-master-rt.wav` from the take, `tools/align.py` re-times the words.
