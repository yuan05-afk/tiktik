# Devpost write-up

Paste section by section into the Devpost form. Every number below comes from a run recorded in this repository (`docs/agent-loop.md`, `docs/m0-findings.md`, `samples/qnx/`).

## Form fields, in the order Devpost asks

### Step 1 · Project overview

- **Project name** (43 of 60): `Tiktik: unit tests for deadlines on QNX 8.0`
- **Elevator pitch** (188 of 200): `Unit tests for deadlines on QNX 8.0. Write a timing contract, run it on a real QNX target, and get pass or fail plus the chain of threads that made you late. A coding agent can fix it too.`
- **Thumbnail** (3:2): `docs/img/devpost/01-finding.png`

### Step 2 · Project details

- **About the project:** paste everything from `## Inspiration` down to the end of `## Try it in 60 seconds` below (stop before `## Links`).
- **Built with** (25 tags): `qnx`, `qnx-sdp-8.0`, `qnx-everywhere`, `qnx-neutrino`, `qcc`, `qemu`, `mkqnximage`, `tracelogger`, `traceparser`, `c`, `python`, `typer`, `rich`, `pydantic`, `pyyaml`, `javascript`, `html`, `svg`, `junit`, `model-context-protocol`, `claude-code`, `groq`, `traceevent`, `qnx-resource-manager`, `ubuntu`
- **Try it out links:**
  - https://github.com/yuan05-afk/tiktik
  - https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md
- **Image gallery** (3:2, in this order): `docs/img/devpost/01-finding.png`, `02-contracts.png`, `03-starvation.png`, `04-pass.png`, `05-pipeline.png`
- **Demo video URL:** https://youtu.be/tCl4n11rR9Y

### Step 3 · Additional info (for judges, not public)

- **Submitter type:** Individual
- **Country of residence:** Philippines
- **Organization:** leave empty
- **New or existing:** New. **Explanation:** `N/A`
- **Category:** Developer Tooling & Host Tools
- **Repository URL:** https://github.com/yuan05-afk/tiktik
- **Upstream project URL / Pull request URL:** leave empty (Ports category only)
- **Codelab link:** https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md (always readable; also submitted upstream as https://github.com/qnx/codelabs/pull/104. If it is merged before Dec 15, switch to its page on qnx.github.io/codelabs)
- **Use QNX again:** Very likely
- **New skills:** Significantly
- **Checkboxes:** tick all three if they are true for you (18+, eligible country, not an employee or agent of BlackBerry/QNX or Devpost)

**Build and run instructions** (paste):

```
QNX version: QNX SDP 8.0 (target reports QNX 8.0.0), installed with a free non-commercial QNX Everywhere licence.
Target: QEMU x86_64 image built with mkqnximage (tested with 2 CPUs and KVM inside WSL2, Ubuntu 24.04). The Makefiles also build for aarch64le (Raspberry Pi 4/5); not yet run on hardware.
Toolchain: qcc from SDP 8.0 for the on-target agent and the demo (C); Python 3.11+ on the host.

Try it without QNX (real captures from the target are in samples/qnx/):
  pip install -e host
  tiktik check samples/qnx/sem-lock.ndjson.gz --report report.html

Run it on a QNX 8.0 target:
  source ~/qnx800/qnxsdp-env.sh
  mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --hostname=tiktik-qemu
  mkqnximage --run=-h
  python3 -m venv .venv && . .venv/bin/activate && pip install -e host
  make -C agent && make -C examples/brake-by-wire
  tiktik doctor
  tiktik run --bug sem-lock     # fails: unbounded priority inversion, with the blame chain
  tiktik run --bug none         # passes
Full steps (libvirt network, ssh key): README, section "Run it on a QNX 8.0 target".
```

**How the project meets the main technology requirement** (paste):

```
Tiktik is a host-based tool for QNX 8.0 with an on-target agent; it runs against a real QNX 8.0 target.

- QNX SDP 8.0 through QNX Everywhere: the SDK, toolchain and target image everything is built with.
- qcc: builds the on-target agent and the demo with -Wall -Wextra -Werror (agent/Makefile, examples/brake-by-wire/Makefile).
- mkqnximage: builds and boots the QEMU x86_64 target; `tiktik doctor` checks it.
- Kernel trace API TraceEvent() and the instrumented kernel (procnto-smp-instr): the agent starts the trace itself and filters the kernel down to the events Tiktik reads; tracelogger -d1 only saves the buffers (agent/src/tracectl.c, trace_begin(), apply_filters()). Under a kernel-call storm this captured with 0 dropped events where plain tracelogger dropped 40 million in 3 s (docs/m0-findings.md section 6).
- Resource manager: tiktik-agent serve attaches /dev/tiktik/{ctl,status,events} with resmgr_attach(), iofunc_* and a dispatch loop, and runs as a daemon via procmgr_daemon(). A timer pulse ends each capture window; a reader of /dev/tiktik/events stays REPLY-blocked until the trace is decoded. tiktik run captures through it and posts the verdicts, so `cat /dev/tiktik/status` on the target shows them (agent/src/resmgr.c).
- traceparser library: the agent decodes the .kev file through traceparser callbacks (agent/src/tiktik_agent.c, on_*() functions). Its output equals QNX's own traceprinter record for record: 19,371 of 19,371 events on a filtered capture, 0 ns difference (scripts/check_agent_vs_traceprinter.py).
- trace_logf user events: the application marks that latency contracts measure (agent/include/tiktik.h).
- Neutrino message passing (MsgSend/MsgReceive/MsgReply), pulses and timers: the brake-by-wire demo (examples/brake-by-wire/src/brake_ctrl.c, pedal_sensor.c, diag_logger.c).
- Priority inheritance: the seeded bugs are QNX-specific: a channel created with _NTO_CHF_FIXED_PRIORITY (diag_logger.c) and a semaphore used where a priority-inheriting mutex belongs (common.h). Tiktik's blame rules (host/tiktik/blame.py) reason about exactly these mechanisms.
- procfs DCMD_PROC_MAPINFO on /proc/<pid>/as: one identity for a semaphore shared by several processes (agent/src/tiktik_agent.c, maps_of()).
- ClockCycles() and SYSPAGE_ENTRY(qtime): CPU work without kernel calls, so the trace does not overflow (examples/common/spin.h).

Evidence: real captures from the QNX 8.0 target in samples/qnx/; commands and raw output in docs/m0-findings.md; verified results in docs/STATUS.md; the README section "QNX 8.0 technology used" maps each item to its file. In the video (https://youtu.be/tCl4n11rR9Y): 1:13-1:17 the real session on the QNX 8.0 QEMU target over ssh, recorded 7 Dec 2026 and played at 4x (`uname -a` shows QNX 8.0.0, then `tiktik run --bug sem-lock` and `cat /dev/tiktik/status` with 0 dropped events); 1:17-1:21 the agent's decoding against QNX's traceprinter, 19,371 of 19,371 events identical; 1:25-1:57 the coding agent's recorded session on the target, 24.36 ms to 594 µs.
```

**Which AI tools have you leveraged** (paste):

```
Claude Code (Anthropic Claude models) as my pair programmer for the host engine, the agent, tests, docs and reviews, and as the AI coding agent in the recorded demo, where it fixes the priority inversion through Tiktik's MCP tools (docs/agent-loop.md).
Groq (openai/gpt-oss-120b) as the live model behind `tiktik explain` and `tiktik draft`; Anthropic models are also supported. Every model answer is checked against the trace before it is shown, and no verdict comes from a model.
ElevenLabs for the video narration.
```

---

## Tiktik: unit tests for deadlines on QNX 8.0

**Tagline:** Write a timing requirement as a contract, run it against a QNX 8.0 target, and get pass/fail plus the chain of threads that made you late.

## Inspiration

Timing bugs pass every functional test. A lock that is a semaphore instead of a mutex gives correct mutual exclusion, compiles cleanly, and still lets a priority-45 control loop wait 25 ms behind a priority-10 logger. A spacecraft on another planet kept resetting itself because of exactly this kind of priority inversion (Mars Pathfinder, 1997). Today the way to find one is still to capture a kernel trace and read a timeline by hand, after someone has already noticed a missed deadline.

Tiktik makes timing a test you can write before anything goes wrong, and run in CI like any other test.

## What it does

You write timing requirements as contracts in `tiktik.yaml`: latency between two trace marks, a period with jitter, maximum blocked time, no priority inversion, CPU budget. `tiktik run` deploys your code to a QNX 8.0 target, records a kernel trace with the instrumented kernel, and checks every contract. When a contract fails, Tiktik reads the trace to find what the late thread waited on, who held it, and who ran instead, and names the cause:

```
 ✗ brake-latency     25.29 ms worst         limit 2.00 ms   (23 of 913 samples)

✗ brake-latency — unbounded priority inversion
  brake_ctrl/ctrl_loop (prio 45) waited 24.94 ms on a semaphore held by diag_logger/main
  (prio 10). While it waited, telemetry/compress (prio 20) ran for 24.26 ms and kept the
  holder off the CPU. A semaphore has no owner, so the kernel could not boost the holder's
  priority. Likely fix: Guard this data with a mutex instead of a semaphore.
  Same root cause: sensor-period, no-inversion, ctrl-blocked
```

[report screenshots: docs/img/report-finding.png, docs/img/report-contracts.png; pipeline: docs/img/pipeline.png]

Output: terminal, a self-contained HTML report with the blame chain and a thread timeline, JUnit XML for CI, and JSON.

It also gives a coding agent hands on a real-time target. `tiktik mcp` is an MCP server with eight tools (run contracts on the target, list violations, get the blame chain, get the timeline, rebuild and redeploy). In a recorded session, a coding agent was told only "the demo misses its timing contracts, make them pass". With no shell, only these tools and a file editor, it ran the contracts on the QNX target, read the blame chain, replaced the semaphore with the priority-inheriting mutex, rebuilt, redeployed and re-ran: 4 failing contracts to 5 passing in 13 turns and 36 seconds. Worst brake latency went from 24.36 ms to 594 µs.

It works on code it did not write. `examples/qnx-services` puts contracts on QNX's own network stack, `io-sock`, while the stock `ping` runs, with nothing instrumented. Beside a busy loop at priority 10 every contract passes; with the loop at priority 30, Tiktik reports that `io-sock` waited 2.32 s for a CPU and names the priority-30 `sh` that held it.

The brake demo is one example, not the limit. The five contract types (latency, period with jitter, maximum blocked time, no priority inversion, CPU budget) are written against trace marks and thread names, so they fit any QNX 8.0 program with a deadline: a robot arm that must stop within a few milliseconds, an infusion pump's dosing period, a rail signal's command-to-brake time, a drone's control loop, a grid protection relay's trip time. Nothing in Tiktik is specific to cars.

## How we built it

```
 HOST                                   TARGET (QNX 8.0)
 tiktik CLI ── ssh ──▶ /dev/tiktik (tiktik-agent serve) ── TraceEvent() ──▶ instrumented kernel
     ▲                      │ tracelogger -d1 saves buffers; traceparser decodes
     └──── NDJSON events ───┘
 model → contracts → blame chain → CLI / HTML / JUnit / MCP
```

- **On-target agent (C, built with `qcc`)**: starts the kernel trace with `TraceEvent()` and filters it to the events Tiktik reads, decodes the `.kev` file with the QNX traceparser library, and prints a normalized event stream. It runs as a resource manager at `/dev/tiktik`, so a capture is `echo start 5000 > /dev/tiktik/ctl` and the result is `cat /dev/tiktik/events`. It resolves shared-memory addresses through procfs (`DCMD_PROC_MAPINFO`), so one semaphore shared by three processes is one object even though its address differs in each. Its output matches QNX's own `traceprinter` record for record (19,371 of 19,371 events, 0 ns difference). Filtering is what keeps a busy system measurable: with a thread hammering a kernel call, plain `tracelogger` dropped 40 million events in 3 seconds; through `TraceEvent()` the same capture dropped none.
- **Host engine (Python)**: rebuilds every thread's state over time, pairs message send/receive/reply, evaluates the contracts, and walks blame chains by fixed rules. 92 tests.
- **Demo (C)**: a four-process brake-by-wire system using QNX message passing, pulses and timers, a process-shared mutex, and three seedable timing bugs.
- **AI, on a short leash**: `tiktik explain` rewrites a blame chain in plain language and `tiktik draft` turns an English requirement into a contract. The model never decides a verdict. Every number and thread name in an explanation is checked against the trace, every API name against a list taken from the SDP 8.0 headers, and a drafted contract must validate and run on a real capture before it is shown. When no model is available, the deterministic output is used. Verified live with Groq (`openai/gpt-oss-120b`); Anthropic models are also supported.

## Why QNX

A timing contract means something only on an OS that gives timing guarantees. Tiktik is built on QNX's own machinery:

- the kernel trace API (`TraceEvent()`), the instrumented kernel, `tracelogger` and the traceparser library for the evidence,
- a resource manager (`/dev/tiktik`), pulses and timers for the on-target service,
- `trace_logf` user events for the application marks,
- priority inheritance through synchronous message passing and QNX mutexes, which is exactly what the blame rules reason about,
- `_NTO_CHF_FIXED_PRIORITY` for the "server without inheritance" bug,
- pulses and timers, `ClockCycles()` and the system page for the demo,
- `mkqnximage` and `qcc` from SDP 8.0 for the target and the build.

The README's "QNX 8.0 technology used" table links each one to the file that uses it.

## Challenges

- **The real target disagreed with the plan, ten times.** Examples: the demo's CPU-burn loop made a kernel call on every iteration and dropped 3.1 million trace events in 4 seconds; `REC_MESSAGE` names the receiver, not the sender; QNX timers fire on the 1 ms tick, so the first demo never actually inverted; a shared semaphore had a different address in every process. Each finding and its fix is written down in `docs/m0-findings.md`.
- **Finding the holder of a lock nobody owns.** A semaphore has no owner in the kernel. Tiktik identifies the holder from who took it and who released it right before the waiter woke, and reports its confidence.
- **Keeping AI grounded.** The model explains; the rules decide. A model answer that mentions a number or a thread that is not in the trace evidence is rejected and replaced by the deterministic explanation. The first live run showed that was not enough: the model suggested `MutexCreate`, a QNX call that does not exist. API names are now checked too, against a list verified in the SDP 8.0 headers.
- **Honesty on a virtual target.** Durations from QEMU are labelled indicative. A late timer is labelled a late wake-up, and time taken by the kernel's own clock thread is labelled as kernel overhead, instead of blaming whatever thread happened to be nearby. Dropped trace events turn a pass into "inconclusive", and a contract that matches no thread is an error, never a silent pass.

## Accomplishments

- End to end on a real QNX 8.0 target: deploy, trace, check, explain, and fix, all verified with captures committed to the repository.
- A coding agent fixed a real priority inversion on the target using only Tiktik's tools.
- Contracts on QNX's own network stack found CPU starvation of `io-sock`, and found two bugs in Tiktik on the way, both fixed.
- A codelab that teaches priority inversion and QNX kernel tracing step by step, raw `traceprinter` output included.

## What we learned

The fastest way to understand a real-time OS is to trace it. Every wrong assumption showed up as an event in the trace, not as a guess.

## What's next

- Continuous checking on the target: have `/dev/tiktik` evaluate simple contracts itself between host runs.
- Contract inference: propose contracts from a healthy baseline capture.
- Raspberry Pi hardware numbers.
- Getting the codelab merged into the QNX codelabs site (submitted as qnx/codelabs#104).

## Try it in 60 seconds (no QNX install needed)

```sh
git clone https://github.com/yuan05-afk/tiktik.git && cd tiktik
pip install -e host
tiktik check samples/qnx/sem-lock.ndjson.gz --report report.html   # fails, explains why
tiktik check samples/qnx/none.ndjson.gz                            # passes
```

## Links

- Code: https://github.com/yuan05-afk/tiktik (Apache-2.0)
- Video (2:34): https://youtu.be/tCl4n11rR9Y
- Codelab: https://github.com/qnx/codelabs/pull/104 (repo copy: `codelab/catch-priority-inversion-qnx8/`)

## Built with

QNX SDP 8.0, TraceEvent(), QNX resource manager framework, QNX traceparser, tracelogger, qcc, QEMU, C, Python, Typer, Pydantic, MCP
