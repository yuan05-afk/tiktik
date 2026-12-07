# Tiktik pitch film v2: what is real and what is designed

2:47.88, 1920×1080, 60 fps, H.264 + AAC. Remotion 4.0.539 (`src/v2/`), look "Telemetry" (graphite, signal lime for on time and for Tiktik, red only for a missed deadline, amber only for INCONCLUSIVE). Type: Archivo (wide) and JetBrains Mono, both SIL OFL. No captions in the picture: YouTube shows `tiktik-v2.en.srt` / `.vtt`.

- **Narration**: ElevenLabs, voice "Sully", `eleven_v4`, one take of `voice/vo-v4.txt` (153.7 s). `tools/master_v4.py` adds designed pauses at nine beat words and sets the stem to -16 LUFS (`public/audio/vo-v4-master.wav`); `tools/align.py` transcribes the master, and those word times (`src/words.json`) key every picture cue (`src/v2/cues.ts` throws on a missing word).
- **Score**: ElevenLabs Music (`music_v1`), an original instrumental from a composition plan with one section per act (`music/req.json`). Take 1 faded out after 2:10, so the payoff and close were generated again as one 41 s piece (`music/req-tail.json`) and joined at the agent-to-payoff edge (126.73 s) with a 40 ms crossfade.
- **Sound design**: synthesized in `tools/mix.py` from sine waves and noise (clock ticks, reset glitches, hits, whooshes, key clicks, pass blips). No samples.
- **Mix**: `tools/mix.py`. The score is ducked under the voice (about 13 dB while it speaks); the final mix is -14.0 LUFS, true peak -1.3 dBFS (`public/audio/mix-v2.wav`).

## Ledger

| On screen | Kind | Source |
|---|---|---|
| Lander, horizon, uptime counter, watchdog resets | **Illustration**, labelled | Drawn for the story; no agency marks |
| High / medium / low task lanes, 1997, and the fix with priority inheritance | **Illustration**, labelled | Drawn to explain the story, not data |
| Road, car, zebra crossing, +61 cm | **Illustration**, labelled with its arithmetic | 60 mph = 26.82 m/s × (24.60 − 2) ms = 0.61 m |
| 2 ms deadline, the 24.60 ms bar | Real | `video/runs/film-sem-lock.json` (QNX 8.0 QEMU) |
| `tiktik.yaml` brake-latency contract | Real text | `tiktik.yaml` |
| Kernel event stream around the miss (131 events, SEM_WAIT highlighted) | Real records, names resolved by `tiktik.model` | `video/runs/film-sem-lock.ndjson.gz`, extracted by `tools/stream.py` (run in the repo's WSL checkout) |
| The Tiktik HTML report's finding (on "tells you who made you late") | Real UI, screenshot of `video/runs/film-sem-lock.html`, cropped to the finding | `tiktik check` output for the same capture |
| brake_ctrl / telemetry / diag_logger lanes, 24.24 ms wait, 23.57 ms interference, blame chain | Real capture, re-drawn | `video/runs/film-sem-lock.json` |
| "Boost the holder to priority 45?" / "no owner" | **Designed** annotation of the report's own explanation | same file, `explanation` |
| Microkernel diagram, message pulses, MSG / LOCK / SWITCH | **Diagram**, labelled; process names are real (from the QNX 8.0 target's trace) | `samples/qnx-services/hog-high.json` thread list |
| Terminal at 1:18 (`uname -a`, `tiktik run --bug sem-lock`, `cat /dev/tiktik/status`) | **Recorded footage** of a real session, 7 Dec 2026, played ×3 with a running clock; nothing edited | `video/runs/rec-session.log`, `rec-session.tm`, `rec-demo.sh` |
| traceprinter = tiktik-agent rows; 19,371 of 19,371, 0 ns | Real matched records (THREAD class, 28 consecutive pairs) and real totals | `video/runs/check-traceevent-*`, extracted by `tools/pairs.py`; `check-traceevent-result.txt` |
| Storm: 40,428,398 dropped vs 0; falling lines | Numbers real, lines **designed** | `docs/m0-findings.md` §6 (3 s captures) |
| io-sock/clock (0) and sh/tid1 lanes, 2.32 s, "ran 2.28 s" | Real capture, re-drawn | `samples/qnx-services/hog-high.json`; sh/tid1 lane rebuilt from `hog-high.ndjson.gz` (the report keeps a lane's first 400 intervals) |
| The INCONCLUSIVE rule and its message, "exit code 2" | Real code and real message text, typed on | `host/tiktik/contracts.py` (`res.error`), `host/tiktik/cli.py` (`EXIT`) |
| The instruction to the agent | Real prompt, excerpt | `docs/agent-loop.md` |
| The eight `tiktik_*` tools, the tool calls, diff lines | Real, abbreviated | `docs/agent-loop.md`, `host/tiktik/mcp_server.py` |
| Agent clock 0 → 36 s | Real total, intermediate ticks keyed to the narration; labelled "durations indicative" | `docs/agent-loop.md` |
| 24.36 ms → 594 µs, five contracts before / after, 13 turns, 36 s | Real | `docs/agent-loop.md` table |
| Car stopping on the line | **Illustration**, labelled | |
| name / number / API checks; `MutexCreate()` rejected | Real model answer from a live run, rejected by `check_grounded()` | `host/tests/test_ai.py`, `README.md` (AI section) |
| GitHub repo and codelab pages | Real UI (screenshots, 7 Dec 2026), cropped below the site header so no third-party logo shows | github.com/yuan05-afk/tiktik |

No third-party brand is in the picture: the voice and music service and the model providers are named only here and in the upload copy.

The voice says "twenty-four" for both the hook (this capture: 24.60 ms) and the agent run (24.36 ms); the screen shows each number with its own source.

## Rebuild

```sh
npm install
npx tsc --noEmit
python tools/mix.py                                      # public/audio/mix-v2.wav
node tools/stills.mjs Film2 look/sheet.png 5 30 60 90 120 150
npx remotion render src/index.ts Film2 out/tiktik-v2-raw.mp4 --codec=h264 --crf=16 --audio-codec=aac --audio-bitrate=320k
ffmpeg -i out/tiktik-v2-raw.mp4 -vf "scale=in_range=pc:out_range=tv,format=yuv420p" -c:v libx264 -crf 16 -preset slow \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a copy -movflags +faststart out/tiktik-v2.mp4
npx remotion still src/index.ts Thumb2 out/tiktik-v2-thumbnail.png
python tools/srt.py voice/captions-v4.txt src/words.json 0 out/tiktik-v2.en.srt
python ~/.claude/skills/avp-video-playbook/scripts/qc_render.py out/tiktik-v2.mp4 --expect-duration 167.88 --fps 60 --size 1920x1080
```

v1 (cream, Brian, burned-in captions) is kept in git history (`video/film/` at b39bf1d).
