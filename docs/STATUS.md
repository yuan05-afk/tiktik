# Status

Last updated: 2026-11-10. Keep this file honest; it is the handover between sessions.

## Verified (run and tested in a Linux workspace, no QNX)

| Piece | Evidence |
|---|---|
| Contract file loading and validation (`host/tiktik/config.py`) | Unit tests; unknown keys, bad units, duplicate ids are rejected |
| Thread-state model and message pairing (`model.py`) | Hand-written event sequences with known answers |
| Five contract types (`contracts.py`) | Pass, fail, boundary, missing end event, selector matching nothing, dropped events |
| Blame chain and classification (`blame.py`) | All four demo scenarios produce the expected root cause; chain recursion tested |
| CLI `check`, `simulate`, `report`, `init`, `schema` (`cli.py`) | Exit codes 0 / 1 / 2 tested |
| HTML report, JUnit XML (`report.py`) | Rendered in headless Chrome and inspected; no network requests |
| Scheduler simulator (`sim.py`) | Deterministic; used for samples and tests |

`cd host && pytest -q` → 44 tests pass.

## Written but NOT verified (needs the QNX SDP and a target)

| Piece | Risk | First thing to do |
|---|---|---|
| `agent/src/tiktik_agent.c` | **High.** Written from documentation. Syntax-checked only against stub headers. Event argument layouts, traceparser signatures, class constants and `tracelogger` options are all tagged `VERIFY`. | Compile with `qcc`; fix until it builds; compare its output line by line with `traceprinter` on the same `.kev` |
| `examples/brake-by-wire/src/*.c` | Medium. Standard POSIX plus QNX message passing; not compiled with `qcc`. | Compile, run, confirm the four threads appear in `pidin` with the right names and priorities |
| `host/tiktik/target.py`, CLI `run` and `doctor` | Medium. ssh/scp plumbing never exercised. | `tiktik doctor` against the QEMU image |
| Timing of the seeded bugs on a real target | Medium. Phases are tuned in the simulator; QEMU jitter may need wider margins. | Run each bug 10 times; adjust burst lengths in `common.h` users |

## Known gaps against the PRD

- No `/proc` snapshot in the agent: thread priorities come only from wide-mode thread events, names only from trace name events.
- The agent reports `dropped: 0` unconditionally. Until that is real, the "inconclusive on dropped events" rule is not enforced for live captures.
- Agent drives `tracelogger` through `system()`; direct `TraceEvent()` control and filtering are not implemented.
- A thread whose priority is boosted while it is already running on another CPU produces no event, so the model keeps its old priority for that interval.
- Not started: resource manager (`/dev/tiktik`), AI `explain` / `draft`, MCP server, codelab, `tiktik explain`, host-side `traceprinter` fallback parser, real samples.
- Demo contract limits differ slightly from the PRD example (`ctrl-blocked` is 1 ms, period contract is on the sensor).

## Next steps on the laptop (Milestone 0)

1. Install Ubuntu 22.04 or 24.04, the QNX SDP 8.0 and the QEMU target image; get root ssh working.
2. `pip install -e host && cd host && pytest -q` to confirm the host side still passes.
3. Build a hello-world with `qcc` and run it on the target.
4. Capture a trace by hand: `tracelogger -w -s 2 -f /dev/shmem/t.kev`, then `traceprinter -f /dev/shmem/t.kev | less`. Save a sample of the output in `docs/m0-findings.md`.
5. Work through every `VERIFY` in `agent/src/tiktik_agent.c` against that output and the headers in `$QNX_TARGET/usr/include/sys/`.
6. Build and run `examples/brake-by-wire`; then `tiktik run --bug sem-lock`.
7. Replace `samples/simulated/` with real captures in `samples/qnx/` and update the README.
