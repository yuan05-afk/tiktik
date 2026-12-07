# Tiktik: Devpost submission

# Project name

Tiktik: unit tests for deadlines

# Elevator pitch

Write a timing contract, run it on a real QNX 8.0 target, and get pass or fail plus the chain of threads that made you late. A coding agent can fix it too.

# Thumbnail

docs/img/devpost/00-thumbnail.png

# About the project

## Inspiration

In July 1997, a spacecraft on Mars kept resetting itself. Nothing was broken; it was late. A low-priority task held a lock, a high-priority task waited for it, and a medium-priority task kept the first one off the CPU. The fix was priority inheritance.

The same bug still ships today, because timing bugs pass every functional test. A lock that is a semaphore instead of a mutex gives correct mutual exclusion and compiles cleanly. On QNX it can also let a priority-45 brake controller wait 25 ms behind a priority-10 logger, because a semaphore has no owner for the kernel to boost. The usual way to find one is to capture a kernel trace and read a timeline by hand, after someone has already noticed a missed deadline.

Tiktik turns timing into a test you write before anything goes wrong, and run in CI like any other test.

## What it does

You write timing requirements as contracts in `tiktik.yaml`:

```yaml
- id: brake-latency
  description: Brake command leaves within 2 ms of the pedal sample
  type: latency
  from: {mark: pedal_sample}
  to:   {mark: brake_cmd_out}
  max: 2ms
```

There are five contract types: latency between two trace marks, a period with jitter, maximum blocked time, no priority inversion, and a CPU budget.

`tiktik run` builds your code, deploys it to a QNX 8.0 target, records a kernel trace and checks every contract. When one fails, Tiktik reads the trace to find what the late thread waited on, who held it and who ran instead, and names the cause:

```
 ✗ brake-latency     25.29 ms worst         limit 2.00 ms   (23 of 913 samples)

✗ brake-latency — unbounded priority inversion
  brake_ctrl/ctrl_loop (prio 45) waited 24.94 ms on a semaphore held by diag_logger/main
  (prio 10). While it waited, telemetry/compress (prio 20) ran for 24.26 ms and kept the
  holder off the CPU. A semaphore has no owner, so the kernel could not boost the holder's
  priority. Likely fix: Guard this data with a mutex instead of a semaphore.
  Same root cause: sensor-period, no-inversion, ctrl-blocked
```

![Tiktik report for a real QNX 8.0 capture: the unbounded priority inversion and the timeline of the threads involved](https://raw.githubusercontent.com/yuan05-afk/tiktik/main/docs/img/report-finding.png)

Results go to the terminal, a one-file HTML report with the blame chain and a thread timeline, JUnit XML for CI, and JSON. Exit codes are fixed for CI: 0 pass, 1 fail, 2 inconclusive or error.

**It gives a coding agent hands on a real-time target.** `tiktik mcp` is an MCP server with eight tools: run the contracts on the target, check a saved capture, list violations, get the blame chain, get the timeline, list threads, rebuild and redeploy, and check the setup. In a recorded session, a coding agent got one instruction that did not say what was wrong: run the contracts, find out why they fail, fix the C code, and run again until every contract passes. With no shell, only these tools and file read and edit tools, it ran the contracts on the QNX target, read the blame chain, replaced the semaphore with a priority-inheriting mutex, rebuilt, redeployed and re-ran. Four failing contracts became five passing in 13 turns and 36 seconds, and the worst brake latency went from 24.36 ms to 594 µs (`docs/agent-loop.md`).

**It works on code it did not write.** `examples/qnx-services` puts contracts on QNX's own network stack, `io-sock`, with nothing instrumented. Beside a busy loop at priority 10, every contract passes. With the loop at priority 30, Tiktik reports that `io-sock` waited 2.32 s for a CPU and names the priority-30 `sh` that held it.

**It never passes silently.** If the trace dropped events, the result is INCONCLUSIVE, never a pass. A contract whose selector matches no thread is an error.

## Who it is for

QNX runs systems where late is the same as wrong: brakes and steering, infusion pumps, robot arms, rail signalling, drones, grid protection relays. Teams in these markets have to show that their timing requirements hold, and today that evidence usually comes from an engineer reading traces by hand.

Tiktik makes that evidence a test result. The brake-by-wire demo is one example. The contracts are written against trace marks and thread names, so they fit any QNX 8.0 program with a deadline: a robot arm that must stop within a few milliseconds, a pump's dosing period, a signal's command-to-brake time, a drone's control loop, a relay's trip time. Because it runs in CI and through an agent, a timing regression is caught on the commit that caused it, not in a field test.

## Why it has to be QNX

A timing contract means something only on an OS that keeps timing promises. QNX's microkernel also makes the evidence complete: drivers, the network stack and your app are separate processes that talk through the kernel by message passing, so the kernel sees every message, every lock and every switch, and its trace records them. Tiktik is built on that machinery:

- **Kernel tracing:** the agent starts and filters the trace itself with `TraceEvent()` on the instrumented kernel (`agent/src/tracectl.c`, `trace_begin()`, `apply_filters()`) and decodes it with the traceparser library (`agent/src/tiktik_agent.c`). Its output matches QNX's own `traceprinter` record for record: 19,371 of 19,371 events, 0 ns difference (`scripts/check_agent_vs_traceprinter.py`). Filtering keeps a busy system measurable: under a kernel-call storm, plain `tracelogger` dropped 40 million events in 3 s, and Tiktik's filtered capture dropped none (`docs/m0-findings.md`, section 6).
- **A resource manager:** `tiktik-agent serve` attaches `/dev/tiktik/{ctl,status,events}` with `resmgr_attach()` and runs as a daemon via `procmgr_daemon()`. A timer pulse ends each capture window, and `cat /dev/tiktik/status` on the target shows the last verdicts (`agent/src/resmgr.c`).
- **Message passing and priority inheritance:** the demo is four processes using `MsgSend()`/`MsgReceive()`/`MsgReply()`, pulses and timers. Its seeded bugs are QNX-specific: a channel created with `_NTO_CHF_FIXED_PRIORITY`, and a semaphore where a priority-inheriting mutex belongs. The blame rules (`host/tiktik/blame.py`) reason about exactly these mechanisms.
- **procfs:** `DCMD_PROC_MAPINFO` gives one identity to a semaphore shared by several processes, even though its address differs in each (`maps_of()`).
- **User trace events:** `trace_logf()` marks the points that latency contracts measure (`agent/include/tiktik.h`).

The README's "QNX 8.0 technology used" table maps each item to its file.

## How we built it

![Pipeline: the host CLI drives /dev/tiktik on the QNX 8.0 target over ssh; the agent traces with TraceEvent() and returns normalized events; the host checks contracts and builds the blame chain](https://raw.githubusercontent.com/yuan05-afk/tiktik/main/docs/img/pipeline.png)

- **On-target agent (C, built with `qcc` from SDP 8.0):** tracing, decoding, the `/dev/tiktik` resource manager, and a normalized event stream.
- **Host engine (Python):** rebuilds every thread's state over time, pairs message send, receive and reply, evaluates contracts and walks blame chains by fixed rules. 92 tests.
- **Demo (C):** a four-process brake-by-wire system with three seedable timing bugs.
- **Target:** QNX SDP 8.0 through QNX Everywhere, a QEMU x86_64 image built with `mkqnximage`.

## AI that explains but never decides

`tiktik explain` rewrites a blame chain in plain language, and `tiktik draft` turns an English requirement into a contract. A model never decides a verdict: fixed rules do. Every thread name and number a model writes is checked against the trace, and every API name against a list taken from the SDP 8.0 headers. A drafted contract must validate and run on a real capture before it is shown. The API check exists because an early live run suggested `MutexCreate()`, which QNX 8.0 does not have; that answer is now rejected by `check_grounded()` (`host/tiktik/explain.py`) and kept as a regression test (`host/tests/test_ai.py`). Verified live with Groq (`openai/gpt-oss-120b`); Anthropic models are also supported. With no model, the deterministic explanation is used.

## Challenges

- **The real target disagreed with the plan, ten times.** The demo's CPU-burn loop made a kernel call on every iteration and dropped 3.1 million trace events in 4 seconds. `REC_MESSAGE` names the receiver, not the sender. QNX timers fire on the 1 ms tick, so the first demo never actually inverted. A shared semaphore had a different address in every process. Each finding and its fix is in `docs/m0-findings.md`.
- **Finding the holder of a lock nobody owns.** A semaphore has no owner in the kernel. Tiktik works out the holder from who took it and who released it just before the waiter woke, and reports its confidence.
- **Honesty on a virtual target.** Durations from QEMU are labelled indicative. A late timer is labelled a late wake-up, and time taken by the kernel's own clock thread is labelled kernel overhead, instead of blaming whatever thread happened to be nearby.

## Accomplishments

- End to end on a real QNX 8.0 target: deploy, trace, check, explain and fix, with every capture committed to the repository.
- A coding agent fixed a real priority inversion on the target using only Tiktik's tools.
- Contracts on QNX's own network stack found CPU starvation of `io-sock`, and found two bugs in Tiktik on the way, both fixed.
- A codelab that teaches priority inversion and QNX kernel tracing step by step, raw `traceprinter` output included, submitted to the QNX codelabs (qnx/codelabs#104).

## What we learned

The fastest way to understand a real-time OS is to trace it. Every wrong assumption showed up as an event in the trace, not as a guess.

## What's next

- Continuous checking on the target: have `/dev/tiktik` evaluate simple contracts itself between host runs.
- Contract inference: propose contracts from a healthy baseline capture.
- Numbers from Raspberry Pi hardware.
- Getting the codelab merged into the QNX codelabs site.

## Try it in 60 seconds (no QNX install needed)

Real captures from the QNX 8.0 target are in `samples/qnx/`:

```sh
git clone https://github.com/yuan05-afk/tiktik.git && cd tiktik
pip install -e host
tiktik check samples/qnx/sem-lock.ndjson.gz --report report.html   # fails, explains why
tiktik check samples/qnx/none.ndjson.gz                            # passes
```

In the video, 1:13 shows the real session on the QNX 8.0 target and 1:25 shows the coding agent's fix.

# Built with

qnx, qnx-sdp-8.0, qnx-everywhere, qnx-neutrino, qcc, qemu, mkqnximage, tracelogger, traceparser, traceevent, qnx-resource-manager, c, python, typer, rich, pydantic, pyyaml, javascript, html, svg, junit, model-context-protocol, claude-code, groq, ubuntu

# Try it out links

https://github.com/yuan05-afk/tiktik

https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md

# Image gallery

docs/img/devpost/01-finding.png
Real QNX 8.0 capture: the brake controller waited 25.37 ms on a semaphore held by the logger, while telemetry kept the logger off the CPU.

docs/img/devpost/02-contracts.png
Timing report on QNX 8.0: 4 of 5 contracts fail. Worst brake latency 25.96 ms against a 2 ms limit, with 0 trace events dropped.

docs/img/devpost/03-starvation.png
Another bug, another cause: the pedal sensor (prio 45) waited 33.90 ms for the CPU while telemetry (prio 50) kept it.

docs/img/devpost/04-pass.png
With the fix, all 5 contracts pass on the same QNX 8.0 target: worst brake latency 989 µs against a 2 ms limit.

docs/img/devpost/05-pipeline.png
How it works: the agent traces and decodes on the QNX 8.0 target; the host checks contracts and names the cause for people, CI and agents.

# Video demo link

https://youtu.be/tCl4n11rR9Y

# Submitter Type

Individual

# Submitter Country of Residence

Philippines

# If Submitting On Behalf Of An Organization, What Is The Organization Name?

(leave blank)

# Is your project new, or did it exist before November 2, 2026?

New

# If it existed before, explain what already existed and what you built or changed during the submission period

N/A

# Category

Developer Tooling & Host Tools

# Provide a URL to your public code repository on GitHub, GitLab or Bitbucket

https://github.com/yuan05-afk/tiktik

# Build and run instructions: QNX version, target (hardware or QEMU), and toolchain used

```
QNX version: QNX SDP 8.0 (the target reports QNX 8.0.0), through a free non-commercial QNX Everywhere licence.
Target: QEMU x86_64 image built with mkqnximage (tested with 2 CPUs and KVM inside WSL2, Ubuntu 24.04). The Makefiles also build for aarch64le (Raspberry Pi 4/5); not yet run on hardware.
Toolchain: qcc from SDP 8.0 for the on-target agent and the demo (C, -Wall -Wextra -Werror); Python 3.11+ on the host.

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

# Explain how your project meets the main technology requirement

```
Tiktik is a host-based tool for QNX 8.0 with an on-target agent. It builds, deploys, traces and tests software on a real QNX 8.0 target.

- QNX SDP 8.0 through QNX Everywhere: the SDK, toolchain and target image everything is built with.
- qcc: builds the on-target agent and the demo (agent/Makefile, examples/brake-by-wire/Makefile).
- mkqnximage: builds and boots the QEMU x86_64 target; `tiktik doctor` checks it.
- TraceEvent() and the instrumented kernel (procnto-smp-instr): the agent starts the trace and filters the kernel to the events Tiktik reads (agent/src/tracectl.c, trace_begin(), apply_filters()). Under a kernel-call storm it captured with 0 dropped events where plain tracelogger dropped 40 million in 3 s (docs/m0-findings.md, section 6).
- Resource manager: tiktik-agent serve attaches /dev/tiktik/{ctl,status,events} with resmgr_attach(), iofunc_* and a dispatch loop, and runs as a daemon via procmgr_daemon(). A timer pulse ends each capture window; a reader of /dev/tiktik/events stays REPLY-blocked until the trace is decoded (agent/src/resmgr.c).
- traceparser library: the agent decodes the .kev file through traceparser callbacks (agent/src/tiktik_agent.c). Its output equals QNX's traceprinter record for record: 19,371 of 19,371 events, 0 ns difference (scripts/check_agent_vs_traceprinter.py).
- trace_logf() user events: the application marks that latency contracts measure (agent/include/tiktik.h).
- Neutrino message passing (MsgSend/MsgReceive/MsgReply), pulses and timers: the brake-by-wire demo (examples/brake-by-wire/src/).
- Priority inheritance: the seeded bugs are a channel created with _NTO_CHF_FIXED_PRIORITY (diag_logger.c) and a semaphore where a priority-inheriting mutex belongs (common.h). The blame rules (host/tiktik/blame.py) reason about these mechanisms.
- procfs DCMD_PROC_MAPINFO on /proc/<pid>/as: one identity for a semaphore shared by several processes (agent/src/tiktik_agent.c, maps_of()).
- ClockCycles() and SYSPAGE_ENTRY(qtime): CPU work without kernel calls, so the trace does not overflow (examples/common/spin.h).

Evidence: real captures from the QNX 8.0 target in samples/qnx/; commands and raw output in docs/m0-findings.md; verified results in docs/STATUS.md; the README section "QNX 8.0 technology used" maps each item to its file.

In the video (https://youtu.be/tCl4n11rR9Y): 1:13-1:17 the real session on the QNX 8.0 QEMU target over ssh, recorded 7 Dec 2026 and played at 4x (`uname -a` shows QNX 8.0.0, then `tiktik run --bug sem-lock` and `cat /dev/tiktik/status` with 0 dropped events); 1:17-1:21 the agent's decoding against QNX's traceprinter, 19,371 of 19,371 events identical; 1:25-1:57 the coding agent's recorded session on the target, 24.36 ms to 594 µs.
```

# Upstream project URL (Open-Source Contribution & Ports only)

(leave blank)

# Pull request URL, if you opened one (Open-Source Contribution & Ports only)

(leave blank)

# Link to your codelab (Best Codelab / Tutorial only)

https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md

# How likely are you to use QNX again, at work or in your personal projects?

Very likely

# How much did this hackathon help you develop new skills or knowledge?

Significantly

# Which AI tools have you leveraged while working on this project?

```
Claude Code (Anthropic Claude models) as my pair programmer for the host engine, the agent, tests, docs and reviews, and as the AI coding agent in the recorded demo, where it fixes the priority inversion through Tiktik's MCP tools (docs/agent-loop.md).
Groq (openai/gpt-oss-120b) as the live model behind `tiktik explain` and `tiktik draft`; Anthropic models are also supported. Every model answer is checked against the trace and the SDP 8.0 headers before it is shown, and no verdict comes from a model.
ElevenLabs for the video's narration (synthetic voice) and its original music score.
```

# Eligibility checkboxes

- [x] I am at least the age of majority where I reside (18+).
- [x] I am from an eligible jurisdiction to compete (Philippines).
- [x] I am not an employee, representative or agent of the Promotion Entities (sponsor, administrator or any affiliates).
