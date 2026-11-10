# Status

Last updated: 2026-11-10 (session 2: Milestone 0, waiting for the QNX licence). Keep this file honest; it is the handover between sessions.

## Verified (run and tested; no QNX involved)

| Piece | Evidence |
|---|---|
| Contract file loading and validation (`host/tiktik/config.py`) | Unit tests; unknown keys, bad units, duplicate ids are rejected |
| Thread-state model and message pairing (`model.py`) | Hand-written event sequences with known answers |
| Five contract types (`contracts.py`) | Pass, fail, boundary, missing end event, selector matching nothing, dropped events |
| Blame chain and classification (`blame.py`) | All four demo scenarios produce the expected root cause; chain recursion tested |
| CLI `check`, `simulate`, `report`, `init`, `schema` (`cli.py`) | Exit codes 0 / 1 / 2 tested |
| HTML report, JUnit XML (`report.py`) | Rendered in headless Chrome and inspected; no network requests |
| Scheduler simulator (`sim.py`) | Deterministic; used for samples and tests |
| Agent timestamp reconstruction (`agent/src/timebase.h`) | Host C unit test `make -C agent test`, including a regression case that fails against the first draft's logic |
| Dev environment | WSL2 Ubuntu 24.04 on the Acer Nitro 5; nested KVM works (`KVM_CREATE_VM` succeeds). See `docs/m0-findings.md` §1 |

`cd host && pytest -q` → 44 tests pass (re-run on 2026-11-10 in WSL2, Python 3.12.3). `scripts/demo.sh sim` → sem-lock 4 fail / 1 pass, none 5 pass. `make -C agent test` → pass.

## Checked against the QNX 8.0 documentation, NOT compiled or run

The QNX licence was requested on 2026-11-10 and has not been issued yet, so no `qcc`, no headers, no target. Every QNX API the agent and demo use was checked against the SDP 8.0 online documentation instead; the evidence table is in `docs/m0-findings.md` §4.

| Piece | Risk | First thing to do |
|---|---|---|
| `agent/src/tiktik_agent.c` | **High until compiled.** Callback signature, registrations and event layouts now follow the documentation. 6 `VERIFY` tags remain, each a question the docs leave open (COMM pid direction, KERCALL64 word order, user-string location, `num_cpu`, tracelogger `-n` limit). Syntax-checked with host gcc against throwaway stub headers only. | `make -C agent` with `qcc`; then `tiktik-agent parse` on a hand capture and diff against `traceprinter` |
| `examples/brake-by-wire/src/*.c` | Medium. All message-passing signatures match the 8.0 docs; `thread_setup()` now checks every call. One `VERIFY`: CPU-time clock resolution for 10 µs bursts. | Compile, run, confirm the four threads appear in `pidin` with the right names and priorities |
| `examples/m0/` (`hello`, `block10`) | Low. New M0 programs; `block10` gives a known ~8 ms mutex block per round. | Build and run first on the target |
| `host/tiktik/target.py`, CLI `run` and `doctor` | Medium. ssh/scp plumbing never exercised. | `tiktik doctor` against the QEMU image |
| Timing of the seeded bugs on a real target | Medium. Phases are tuned in the simulator; QEMU under nested virtualization may need wider margins. | Run each bug 10 times; adjust burst lengths |

## Changes made this session from documentation evidence

- Agent registers one callback per event instead of ranges, so nothing depends on the numeric order of event codes.
- Agent also registers the `_NTO_TRACE_KERCALL64` form of the sync calls. On a 64-bit target the first draft probably never saw a mutex or semaphore event.
- Agent counts `_NTO_TRACE_CONTROLDROPPED` (and events it cannot time) into `end.dropped`; it no longer prints `dropped: 0` unconditionally.
- Timestamp rebuild handles out-of-order events around a 32-bit rollover (first draft could jump +2^32 cycles).
- `THWAITPAGE` state added; process names copied into a bounded buffer before `basename()`.
- New `tiktik-agent parse <file.kev>` so the agent can be diffed against `traceprinter` on the same capture.

## Known gaps against the PRD

- No `/proc` snapshot in the agent. The docs say `_NTO_TRACE_START` emits process names and thread IDs at trace start; whether thread names of already-running threads appear is unconfirmed. If not, `tiktik run` cannot name the demo threads until the snapshot exists.
- `tracelogger` default iterations limit (`-n 32`) may end a busy capture early; unconfirmed.
- Agent drives `tracelogger` through `system()`; direct `TraceEvent()` control and filtering are not implemented.
- A thread whose priority is boosted while it is already running on another CPU produces no event, so the model keeps its old priority for that interval.
- Not started: resource manager (`/dev/tiktik`), AI `explain` / `draft`, MCP server, codelab, `tiktik explain`, host-side `traceprinter` fallback parser, real samples.
- Demo contract limits differ slightly from the PRD example (`ctrl-blocked` is 1 ms, period contract is on the sensor).
- `pip install` warns that `project.license` as a TOML table is deprecated (setuptools drops it on 2027-02-18) and that `tiktik.templates` is not listed in `packages`. Harmless for the hackathon.

## Where things are

- Repo: `~/tiktik` inside WSL Ubuntu (`\\wsl$\Ubuntu\home\yuan\tiktik` from Windows). Host venv: `~/tiktik/.venv`.
- An old copy remains at `C:\Users\Yuan\documents\qnx hackathon\tiktik`; do not edit it.

## Next steps (Milestone 0, in order)

1. Licence: accept and deploy it in the myQNX License Manager when it arrives; download QNX Software Center for Linux.
2. Install the Software Center and SDP 8.0 into `~/qnx800` (commands in the session log and `docs/m0-findings.md` §3).
3. `source ~/qnx800/qnxsdp-env.sh && qcc` → expect `cc: no files to process`.
4. Build a QEMU image with `mkqnximage --type=qemu --arch=x86_64` in `~/qnx-images/qemu`; boot headless; `ssh root@$(mkqnximage --getip)`.
5. Work through the on-target checklist in `docs/m0-findings.md` §4.
6. Compile the agent with `-Wall -Wextra -Werror`; resolve the remaining `VERIFY` tags; diff `tiktik-agent parse` against `traceprinter`.
7. `tiktik doctor`, then `tiktik run --bug sem-lock` and `--bug none`; save captures in `samples/qnx/`; mark the mapping rows in `docs/events.md` as confirmed.
