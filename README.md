# Tiktik

**Unit tests for deadlines on QNX 8.0. Write a timing requirement as a contract, run it against a real QNX target, and get pass or fail plus the chain of threads that made you late.**

[![QNX SDP 8.0](https://img.shields.io/badge/QNX_SDP-8.0-000000)](https://www.qnx.com/developers/docs/8.0/)
[![C](https://img.shields.io/badge/Agent-C_·_qcc-555555?logo=c&logoColor=white)](agent/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)](host/)
[![Tests](https://img.shields.io/badge/host_tests-92_passing-3A3A3C)](host/tests/)
[![MCP](https://img.shields.io/badge/MCP-8_tools-2C2C2E)](docs/agent-loop.md)
[![QNX Global Hackathon](https://img.shields.io/badge/QNX_Global_Hackathon-2026-000000)](https://qnx.devpost.com/)
[![Licence: Apache-2.0](https://img.shields.io/badge/Licence-Apache--2.0-596069)](LICENSE)

**QNX Global Hackathon** submission. Built by **Yuan Andrei C. Mariano**.

<p align="center">
  <a href="https://youtu.be/tCl4n11rR9Y"><img src="docs/img/video.png" width="640" alt="Watch the 2:34 demo film: The bug that reset Mars. 24 ms became 594 µs, caught and fixed on QNX 8.0." /></a>
</p>

<p align="center"><b><a href="https://youtu.be/tCl4n11rR9Y">Watch the demo film (2:34)</a></b>: the 1997 Mars bug, recreated on QNX 8.0, caught by Tiktik and fixed by a coding agent.</p>

<p align="center">
  <img src="docs/img/report-finding.png" width="880" alt="Tiktik report for a real QNX 8.0 capture: unbounded priority inversion. brake_ctrl/ctrl_loop (prio 45) waited 25.37 ms on a semaphore held by diag_logger/main (prio 10) while telemetry/compress (prio 20) ran for 24.64 ms. Below, a timeline of the four threads involved." />
</p>

**Everything on this page was run on QNX 8.0.** The captures, screenshots and numbers come from a QNX SDP 8.0 QEMU x86_64 target and are checked into `samples/qnx/`. Durations from a virtual machine are labelled indicative in every output. What is and is not verified is listed in [`docs/STATUS.md`](docs/STATUS.md).

---

## Overview

Timing bugs pass every functional test. A lock that is a semaphore instead of a mutex still gives correct mutual exclusion and compiles cleanly. On QNX it can also let a priority-45 control loop wait **25 ms** behind a priority-10 logger, because a semaphore has no owner for the kernel to boost. Mars Pathfinder kept resetting itself in 1997 because of this kind of priority inversion. Today the usual way to find one is to capture a kernel trace and read a timeline by hand, after someone has already noticed a missed deadline.

**Tiktik** makes timing a test you write before anything goes wrong:

1. You state requirements in `tiktik.yaml`: latency between two trace marks, a period with jitter, maximum blocked time, no priority inversion, CPU budget.
2. `tiktik run` builds and deploys your code to a QNX 8.0 target, records a kernel trace with the instrumented kernel, and checks every contract.
3. For each miss it reads the trace to find **what the late thread waited on, who held it, and who ran instead**, and names the cause by fixed rules.
4. Results go to the terminal, a one-file HTML report, JUnit XML for CI, JSON, and an MCP server that lets a coding agent fix the bug on the target.

```yaml
- id: brake-latency
  description: Brake command leaves within 2 ms of the pedal sample
  type: latency
  from: {mark: pedal_sample}
  to:   {mark: brake_cmd_out}
  max: 2ms
```

```
 ✗ brake-latency     25.96 ms worst         limit 2.00 ms   (21 of 837 samples)

✗ brake-latency — unbounded priority inversion
  brake_ctrl/ctrl_loop (prio 45) waited 25.37 ms on a semaphore held by
  diag_logger/main (prio 10). While it waited, telemetry/compress (prio 20) ran
  for 24.64 ms and kept the holder off the CPU. A semaphore has no owner, so the
  kernel could not boost the holder's priority.
  Likely fix: Guard this data with a mutex instead of a semaphore.
```

*Tiktik* is Tagalog for "spy", and it sounds like a clock.

---

## Try it now

No QNX install needed. The captures in `samples/qnx/` were recorded on a QNX 8.0 target.

```sh
pip install -e host
tiktik check samples/qnx/sem-lock.ndjson.gz --report report.html   # fails, and says why
tiktik check samples/qnx/none.ndjson.gz                            # passes
```

| Capture | What was running | Verdict |
| --- | --- | --- |
| [`none`](samples/qnx/none.ndjson.gz) | The brake-by-wire demo, healthy | 5 of 5 pass. Brake latency 989 µs worst against 2 ms |
| [`sem-lock`](samples/qnx/sem-lock.ndjson.gz) | Shared data guarded by a semaphore instead of a mutex | 4 fail: **unbounded priority inversion**, 25.96 ms worst |
| [`fixed-prio`](samples/qnx/fixed-prio.ndjson.gz) | Diagnostics server channel created with `_NTO_CHF_FIXED_PRIORITY` | 4 fail: **server without priority inheritance**, 28.48 ms worst |
| [`hog`](samples/qnx/hog.ndjson.gz) | Telemetry raised to prio 50 | 2 fail: **CPU starvation by higher priority**, sensor gap 39.03 ms |

**New to priority inversion or QNX tracing?** The codelab [Catch a priority inversion on QNX 8.0](codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md) goes from booting a QEMU target to writing your own contract, with raw `tracelogger` output along the way. It is submitted to the QNX codelabs site as [qnx/codelabs#104](https://github.com/qnx/codelabs/pull/104).

---

## What makes this different

### 1. It reads the kernel, not your logs

A small C agent on the target drives the kernel's own trace through `TraceEvent()` ([`agent/src/tracectl.c`](agent/src/tracectl.c)): `tracelogger` only saves the buffers, and the agent filters the kernel down to the events Tiktik reads. It decodes the `.kev` file with QNX's traceparser library and prints one normalized event stream ([`docs/events.md`](docs/events.md)). It resolves shared-memory addresses through procfs (`DCMD_PROC_MAPINFO`), so a semaphore shared by three processes is one object even though its address differs in each. The agent's output equals QNX's own `traceprinter` record for record: **19,371 of 19,371 events, 0 ns difference** ([`scripts/check_agent_vs_traceprinter.py`](scripts/check_agent_vs_traceprinter.py)).

Filtering is what keeps a busy system measurable. With a thread hammering a kernel call, plain `tracelogger` dropped **40 million events in 3 s**, so no verdict was possible. Through `TraceEvent()` the same capture dropped **none** ([`docs/m0-findings.md`](docs/m0-findings.md) §6).

On the target the agent is also a QNX resource manager, `/dev/tiktik` ([`agent/src/resmgr.c`](agent/src/resmgr.c)). `tiktik run` captures through it, and anything on the target can read the result:

```console
# cat /dev/tiktik/status
state     idle
captures  1 done, 0 failed
last      34846 events, 0 dropped, 5.000 s window, kernel filtered with TraceEvent()
verdicts  (posted by the host after its last run)
PASS  brake-latency     1.02 ms worst        limit 2.00 ms
PASS  sensor-period     5.38 ms worst gap    limit 5.00 ms ± 1.00 ms
PASS  no-inversion      0 ns worst           limit 200 µs
PASS  ctrl-blocked      641 µs worst         limit 1.00 ms
PASS  telemetry-budget  28 %                 limit 40 %
```

`echo start 5000 > /dev/tiktik/ctl` starts a capture; a timer pulse ends it; `cat /dev/tiktik/events` waits, REPLY-blocked on the resource manager, until the trace is decoded.

### 2. It names the cause, not just the miss

For every violation, [`host/tiktik/blame.py`](host/tiktik/blame.py) follows the chain: the waiting thread, the object it waited on, the holder, and the threads that ran while the holder could not. It then classifies the cause: unbounded priority inversion, server without priority inheritance, CPU starvation, bounded blocking or late wake-up. When the kernel's own clock thread held the CPU, it says so, instead of telling you to change an application priority.

### 3. No silent passes

- A selector that matches no thread or mark is an **error**, never a pass.
- If the trace dropped events, a pass becomes **inconclusive** (exit code 2).
- Durations from a virtual target are labelled **indicative**.
- No language model is involved in any verdict.

### 4. A coding agent can fix timing bugs on the target

`tiktik mcp` exposes eight tools: run contracts on the target, list violations, get the blame chain and timeline, list threads, rebuild and redeploy. In a recorded session a coding agent was told only *"the demo misses its timing contracts, make them pass"*. With these tools and a file editor, and no shell, it found the semaphore, replaced it with the priority-inheriting mutex, rebuilt, redeployed and re-ran: **4 failing contracts to 5 passing in 13 turns and 36 s**. Worst brake latency went from **24.36 ms to 594 µs** ([`docs/agent-loop.md`](docs/agent-loop.md)).

### 5. AI on a short leash

The trace decides; a model only explains and drafts, and each answer passes a check it cannot talk its way past ([`host/tiktik/explain.py`](host/tiktik/explain.py), [`host/tiktik/draft.py`](host/tiktik/draft.py)):

- `tiktik explain`: every duration, number and thread name in the answer must appear in the trace evidence, and every API it names must be on a list checked against the SDP 8.0 headers. Otherwise the model gets one retry, then you get the deterministic explanation.
- `tiktik draft "<requirement>"`: the proposed contract must validate **and run** on a capture. A thread that is not in the capture is reported as missing, never swapped for another one.

The API check exists because of the first live runs (Groq, `openai/gpt-oss-120b`): the model suggested `MutexCreate`, which QNX 8.0 does not have, and the number check let it through. Now an unknown API name is rejected like an invented number, with a regression test.

### 6. It runs on code it did not write

[`examples/qnx-services/`](examples/qnx-services/tiktik.yaml) puts contracts on QNX 8.0's own network stack, `io-sock`, while the stock `ping` sends 100 packets a second. Nothing in the workload is Tiktik code and nothing is instrumented: the contracts select threads (`io-sock/*`) and kernel states (`READY`), not marks. The load is stock `on -p <prio>` busy loops, one per CPU:

| `--bug` | Load | Result on the target (0 events dropped in each) |
| --- | --- | --- |
| `none` | `ping` only | 3/3 pass; `io-sock` waited at most 258 µs for a CPU |
| `hog-low` | busy loops at priority 10, below `io-sock`'s 21 | 3/3 pass; `io-sock` 157 µs, `ping` 4.04 ms worst |
| `hog-high` | busy loops at priority 30, above `io-sock` | 2 fail: `io-sock` waited **2.32 s** for a CPU, and blame names `sh` at priority 30 |

Running it found two bugs in Tiktik, both fixed with tests. `io-sock`'s idle workers wait on a semaphore for work, and Tiktik counted that as priority inversion (a false 2.05 s); a wait now counts only when a lower-priority thread holds what it needs. And under the priority-30 load the trace logger itself was starved and 1,023 events were dropped, so the agent now starts it at priority 63. Captures and reports: [`samples/qnx-services/`](samples/qnx-services/).

---

## How it works

<p align="center">
  <img src="docs/img/pipeline.png" width="900" alt="Pipeline: on the QNX 8.0 target, the instrumented kernel procnto-smp-instr feeds tiktik-agent, which decodes with traceparser. Normalized events go over ssh to the host, where a Python model rebuilds thread states, contracts from tiktik.yaml are checked, and fixed rules assign blame. Outputs: terminal and HTML report for people, exit code, JUnit and JSON for CI, and an MCP server with 8 tools for coding agents." />
</p>

| Step | Where | What it does |
| --- | --- | --- |
| **Capture** | [`agent/`](agent/) (C, `qcc`) | Starts and filters the instrumented kernel's trace with `TraceEvent()`, decodes with traceparser, prints normalized NDJSON; serves it at `/dev/tiktik` |
| **Model** | [`host/tiktik/model.py`](host/tiktik/model.py) | Rebuilds every thread's state over time; pairs message send, receive and reply |
| **Contracts** | [`host/tiktik/contracts.py`](host/tiktik/contracts.py) | `latency`, `period`, `max_blocked`, `no_priority_inversion`, `cpu_budget` |
| **Blame** | [`host/tiktik/blame.py`](host/tiktik/blame.py) | Who waited, on what, who held it, who ran instead; classifies the cause |
| **Report** | [`host/tiktik/templates/report.html`](host/tiktik/templates/report.html) | One self-contained HTML file, no network, works offline and as a CI artifact |

---

## Product walkthrough

From a contract table to the thread that took the CPU. Screenshots of the HTML report for the real QNX 8.0 captures in `samples/qnx/`.

<table>
<tr>
<td width="50%" valign="top">

<strong>1. Contracts at a glance</strong><br/>
<img src="docs/img/report-contracts.png" width="420" alt="Report header and contract table for sem-lock: verdict FAIL, 4 fail and 1 pass, each with a margin gauge against its limit" /><br/>
<sub>Target, event count and dropped events up front. Each contract shows measured against limit, with a gauge: brake latency at 13× its limit, no-inversion at 124×.</sub>

</td>
<td width="50%" valign="top">

<strong>2. One finding per root cause</strong><br/>
<img src="docs/img/report-finding.png" width="420" alt="Finding: unbounded priority inversion with the blame chain and timeline" /><br/>
<sub>Four failing contracts, one cause. The chain reads left to right: who waited, on which semaphore, who held it, and who kept the holder off the CPU.</sub>

</td>
</tr>
<tr>
<td width="50%" valign="top">

<strong>3. A different bug, a different answer</strong><br/>
<img src="docs/img/report-starvation.png" width="420" alt="Finding: CPU starvation by higher priority. pedal_sensor/sample waited 33.90 ms while telemetry/compress at prio 50 ran 32.69 ms" /><br/>
<sub>In the <code>hog</code> capture nothing is locked. The sensor was ready for 33.90 ms while telemetry ran at a higher priority, and the report says that instead of blaming a lock.</sub>

</td>
<td width="50%" valign="top">

<strong>4. The healthy run, and on a phone</strong><br/>
<img src="docs/img/report-pass.png" width="420" alt="Report for the healthy capture: verdict PASS, all five contracts within their limits" /><br/>
<img src="docs/img/report-phone.png" width="190" alt="The sem-lock report on a phone" /><br/>
<sub>The healthy build passes all five contracts, with the margin left on each. Below it, the failing <code>sem-lock</code> report on a phone: the layout reflows and the timeline scrolls sideways instead of shrinking.</sub>

</td>
</tr>
</table>

---

## Evidence

| Evidence | Where |
| --- | --- |
| Agent output equals QNX `traceprinter`: 19,371/19,371, 16,445/16,445 and 6,811/6,811 events, 0 ns time error | [`docs/STATUS.md`](docs/STATUS.md), [`scripts/check_agent_vs_traceprinter.py`](scripts/check_agent_vs_traceprinter.py) |
| `tiktik run --bug sem-lock` names the inversion in 3 of 3 runs on the target | [`docs/STATUS.md`](docs/STATUS.md) |
| Healthy build: 9 of 10 soak runs pass all contracts; the 1 miss (2.33 ms, 2 of 770 samples) is labelled as the kernel clock holding the CPU | [`docs/STATUS.md`](docs/STATUS.md) |
| Under a kernel-call storm: 0 events dropped with `TraceEvent()` filtering, 40 million with plain `tracelogger` | [`docs/m0-findings.md`](docs/m0-findings.md) §6 |
| On QNX's own network stack, with no Tiktik code in the load: passes beside a priority-10 load, and names the priority-30 `sh` that kept `io-sock` off the CPU for 2.32 s | [`examples/qnx-services/`](examples/qnx-services/tiktik.yaml), [`docs/m0-findings.md`](docs/m0-findings.md) §7 |
| 22 bugs found by running on real QNX and against a live model, each listed with its fix | [`docs/STATUS.md`](docs/STATUS.md) |
| Every place the real target contradicted the first design, with the exact commands and output | [`docs/m0-findings.md`](docs/m0-findings.md) |
| 92 host tests, no QNX install needed | [`host/tests/`](host/tests/) |
| A coding agent fixed the inversion on the target through MCP alone | [`docs/agent-loop.md`](docs/agent-loop.md) |
| A step-by-step codelab in the QNX codelab format, every step run from a fresh clone | [`codelab/`](codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md) |

### QNX 8.0 technology used

| Technology | Where | Purpose |
| --- | --- | --- |
| Kernel trace API `TraceEvent()`, instrumented kernel, `tracelogger -d1` | [`agent/src/tracectl.c`](agent/src/tracectl.c) `trace_begin()`, `apply_filters()` | Start the trace and filter it to the events Tiktik reads |
| Resource manager (`resmgr_attach`, `iofunc_*`, `dispatch_*`, `procmgr_daemon`) | [`agent/src/resmgr.c`](agent/src/resmgr.c) `serve()` | `/dev/tiktik/{ctl,status,events}` on the target |
| traceparser library | [`agent/src/tiktik_agent.c`](agent/src/tiktik_agent.c) `on_*()` | Decode thread, communication, kernel-call and user events |
| User trace events (`trace_logf`) | [`agent/include/tiktik.h`](agent/include/tiktik.h) | Application marks for latency contracts |
| Synchronous message passing | [`examples/brake-by-wire/src/`](examples/brake-by-wire/src/) | Sensor to controller path with priority inheritance |
| Pulses and timers | [`pedal_sensor.c`](examples/brake-by-wire/src/pedal_sensor.c), [`resmgr.c`](agent/src/resmgr.c) `on_pulse()` | 5 ms periodic sampling; the end of a capture window |
| `_NTO_CHF_FIXED_PRIORITY` | [`diag_logger.c`](examples/brake-by-wire/src/diag_logger.c) | Seeded bug: server without priority inheritance |
| Mutex priority inheritance vs semaphore | [`common.h`](examples/brake-by-wire/src/common.h) | Seeded bug: semaphore used as a lock |
| procfs `DCMD_PROC_MAPINFO` | [`agent/src/tiktik_agent.c`](agent/src/tiktik_agent.c) `maps_of()` | One identity for a semaphore shared across processes |
| `ClockCycles()`, `SYSPAGE_ENTRY(qtime)` | [`examples/common/spin.h`](examples/common/spin.h) | CPU work without kernel calls, so the trace does not overflow |
| `mkqnximage`, `qcc`, `traceprinter` | `tiktik doctor`, Makefiles, checker script | Build the target and the code; check the agent against QNX's decoder |

### Tech stack

| Layer | Tools |
| --- | --- |
| Target | QNX SDP 8.0, C (`qcc`), traceparser, QEMU x86_64 via `mkqnximage`. The Makefiles also build for Raspberry Pi (`aarch64le`); not yet run on hardware |
| Host engine | Python 3.11+, Typer, Rich, Pydantic, PyYAML |
| Outputs | Self-contained HTML, JUnit XML, JSON, exit codes for CI |
| Agents | MCP server (`tiktik mcp`) for Claude Code or any MCP client |
| Optional AI | Anthropic (`claude-opus-5-5`) or Groq (`openai/gpt-oss-120b`), strict JSON-schema output |

---

## Run it on a QNX 8.0 target

You need QNX SDP 8.0 (free non-commercial licence through QNX Everywhere) and an Ubuntu 22.04 or 24.04 host with Python 3.11+. Tested on Ubuntu 24.04 in WSL2 with nested KVM.

```sh
sudo apt install qemu-system-x86 bridge-utils libvirt-clients libvirt-daemon-system
sudo virsh net-start default
```

**1. Build and boot a QEMU target with root ssh** (`--ssh-ident` enables root login; the first `--run` asks for sudo to allow the bridge helper):

```sh
source ~/qnx800/qnxsdp-env.sh
test -f ~/.ssh/id_ed25519 || ssh-keygen -q -t ed25519 -N '' -f ~/.ssh/id_ed25519
mkdir -p ~/qnx-images/qemu && cd ~/qnx-images/qemu
mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --hostname=tiktik-qemu
mkqnximage --run=-h && mkqnximage --getip
```

**2. Build, check and run** from the repo root:

```sh
python3 -m venv .venv && . .venv/bin/activate && pip install -e host
make -C agent                      # add TARGET=aarch64le for Raspberry Pi
make -C examples/brake-by-wire
tiktik doctor                      # toolchain, ssh, root, tracelogger, agent
tiktik run --bug sem-lock          # deploy, capture a kernel trace, check contracts
tiktik run --bug none
```

`tiktik.yaml` finds the target with `mkqnximage --getip` in `target.image_dir`, or set `target.host` to an IP.

**3. Optional: AI and MCP**

```sh
pip install -e 'host[ai,mcp]'
export GROQ_API_KEY=...            # or ANTHROPIC_API_KEY; with neither, output stays deterministic
tiktik explain samples/qnx/sem-lock.ndjson.gz
tiktik draft "the pedal sensor must be sampled every 5 ms" --capture samples/qnx/none.ndjson.gz
claude mcp add tiktik -- ./scripts/tiktik-mcp.sh   # then ask: "make the timing contracts pass"
```

### Repository layout

```
agent/                  target-side C agent (QNX 8.0)
examples/brake-by-wire  demo with switchable timing bugs (QNX 8.0)
examples/m0             known-answer test used to validate the agent
examples/qnx-services   contracts on QNX's own network stack (io-sock), no Tiktik code in the load
host/                   Python engine, CLI, MCP server, tests
samples/qnx/            real captures from a QNX 8.0 target
samples/qnx-services/   captures, JSON and reports from the io-sock runs
samples/simulated/      captures from Tiktik's scheduler model, labelled simulated
schema/                 JSON schema for tiktik.yaml
scripts/                agent-vs-traceprinter checker, MCP launcher, demo helpers
codelab/                step-by-step tutorial in the QNX codelab format
docs/                   PRD, status, event format, findings, agent-loop record, Devpost text
video/                  demo film: script, Remotion source, captions, recorded target runs
```

---

## Hackathon fit and what's next

Tiktik is built on what makes QNX different: a microkernel whose instrumented build records every scheduling decision, message passing with priority inheritance, and mutexes that boost their holder. Tiktik turns those into a test a team can run in CI.

**Next:**

- Run on Raspberry Pi 4/5 hardware, where durations are no longer indicative.
- A resource-manager contract type (`io_*` handler latency).
- Follow a lock holder that migrates between CPUs. Today blame looks only at the CPU where the thread blocked or the holder ran.

Known limits are listed in [`docs/STATUS.md`](docs/STATUS.md).

## Licence

Apache-2.0. This repository contains no QNX SDP files; install the SDP under your own licence.
