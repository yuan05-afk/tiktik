# Tiktik pitch film v5: what is real and what is designed

2:34.04, 1920×1080, 60 fps, H.264 + AAC. Remotion 4.0.539 (`src/v5/`), a keynote look: true black ground, white for Tiktik and for "on time", red only for a missed deadline, amber only for INCONCLUSIVE; centred type, one idea per frame, crossfades instead of wipes, no grain. Type: Archivo and JetBrains Mono, both SIL OFL. No captions in the picture: YouTube shows `tiktik-v5.en.srt` / `.vtt`.

- **Narration**: ElevenLabs, voice "Sully", `eleven_v4`, one take of `voice/vo-v5.txt` (137.4 s). `tools/master_v5.py` adds designed pauses at thirteen beat words and sets the stem to -16 LUFS (`public/audio/vo-v5-master.wav`); `tools/align.py` transcribes the take, and those word times (`src/v5/timeline.json`) key every picture cue (`src/v5/cues.ts` throws on a missing word).
- **Score**: ElevenLabs Music (`music_v1`), an original instrumental from a composition plan with one section per act, generated as two parts (`music/req-v5a2.json`, `music/req-v5b2.json`) and joined at the agent-to-payoff edge (101.6 s) with a 40 ms crossfade.
- **Sound design**: synthesized in `tools/mix_v5.py` from sine waves and noise (clock ticks, reset glitches, low hits, soft whooshes, key clicks, pass blips). No samples, no stamps.
- **Mix**: `tools/mix_v5.py`. The score is ducked under the voice (about 13 dB while it speaks); the final mix is -14.0 LUFS, true peak -1.8 dBFS (`public/audio/mix-v5.wav`).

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
| Terminal at 1:13 (`uname -a`, `tiktik run --bug sem-lock`, `cat /dev/tiktik/status`) | **Recorded footage** of a real session, 7 Dec 2026, played whole at ×4 with a running clock; nothing edited | `video/runs/rec-session.log`, `rec-session.tm`, `rec-demo.sh` |
| traceprinter = tiktik-agent rows; 19,371 of 19,371, 0 ns | Real matched records (THREAD class, 28 consecutive pairs) and real totals | `video/runs/check-traceevent-*`, extracted by `tools/pairs.py`; `check-traceevent-result.txt` |
| 40,428,398 events dropped (counter over the rule) | Real number | `docs/m0-findings.md` §6 (plain tracing under a kernel-call storm, 3 s capture) |
| The INCONCLUSIVE rule and its message, "exit code 2" | Real code and real message text, typed on | `host/tiktik/contracts.py` (`res.error`), `host/tiktik/cli.py` (`EXIT`) |
| The instruction to the agent | Real prompt, excerpt | `docs/agent-loop.md` |
| The eight `tiktik_*` tools, the tool calls, diff lines | Real, abbreviated | `docs/agent-loop.md`, `host/tiktik/mcp_server.py` |
| Agent clock 0 → 36 s | Real total, intermediate ticks keyed to the narration; labelled "durations indicative" | `docs/agent-loop.md` |
| 24.36 ms → 594 µs, five contracts before / after, 13 turns, 36 s | Real | `docs/agent-loop.md` table |
| Car stopping on the line | **Illustration**, labelled | |
| Use cases: brakes, robot arm, infusion pump, rail signal, drone, grid relay; their contract lines (2 ms, 5 ms, next dose on the period, 50 ms, 2.5 ms, 4 ms) | **Illustrations** and **example deadlines**, labelled "illustrations · example deadlines · any QNX 8.0 program". Not measurements; they show which Tiktik contract type each would use | `src/v5/art.tsx` |
| name / number / API checks; `MutexCreate()` rejected | Real model answer from a live run, rejected by `check_grounded()` | `host/tests/test_ai.py`, `README.md` (AI section) |
| GitHub repo and codelab pages | Real UI (screenshots, 7 Dec 2026), cropped below the site header so no third-party logo shows | github.com/yuan05-afk/tiktik |
| The Tiktik HTML report finding (v5 frame) | Real UI in the report's black and white palette | `video/runs/film-sem-lock.html`, screenshot `public/shots/report-finding-v5.png` |

No third-party brand is in the picture: the voice and music service and the model providers are named only here and in the upload copy.

The voice says "twenty-four" for both the hook (this capture: 24.60 ms) and the agent run (24.36 ms); the screen shows each number with its own source.

What changed from v2: new script and voice take; the network-stack scene (io-sock lanes) is cut, its 40,428,398 number stays over the INCONCLUSIVE rule; the target recording now plays whole; a use-case act was added; graphite and lime became black and white.

## Rebuild

```sh
npm install
npx tsc --noEmit
python tools/master_v5.py                                # public/audio/vo-v5-master.wav, src/v5/timeline.json
python tools/mix_v5.py                                   # public/audio/mix-v5.wav
node tools/stills.mjs Film5 look/v5/sheet.png 5 30 60 90 120 150
npx remotion render src/index.ts Film5 out/tiktik-v5-raw.mp4 --codec=h264 --crf=12 --image-format=png --audio-codec=aac --audio-bitrate=320k
ffmpeg -i out/tiktik-v5-raw.mp4 -vf format=yuv420p -c:v libx264 -crf 13 -preset slow -color_range tv -colorspace bt709   -color_primaries bt709 -color_trc bt709 -c:a copy -movflags +faststart out/tiktik-v5.mp4
npx remotion still src/index.ts ThumbYT out/tiktik-v5-thumbnail.png                  # YouTube, 1280x720
npx remotion still src/index.ts ThumbDevpost out/devpost-thumbnail.png --scale=1.6   # Devpost, 2400x1600
python tools/srt.py voice/captions-v5.txt src/v5/timeline.json 0 out/tiktik-v5.en.srt
python ~/.claude/skills/avp-video-playbook/scripts/qc_render.py out/tiktik-v5.mp4 --expect-duration 154.04 --fps 60 --size 1920x1080
```

Audio files (the ElevenLabs voice take, the generated score and the WAV stems) and the rendered MP4 are not committed; the film itself is on YouTube. Everything else needed to rebuild the picture is here. Earlier versions are in git history: v2 (graphite and lime, 2:47.88) at 0fa6fd7, v1 at b39bf1d.
