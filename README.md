# Tiktik — timing contracts for QNX 8.0

**Unit tests for deadlines.** Write a timing requirement as a contract, run it against a QNX 8.0 target, and get a pass/fail verdict with the chain of threads that caused any miss.

```yaml
- id: brake-latency
  type: latency
  from: {mark: pedal_sample}
  to:   {mark: brake_cmd_out}
  max: 2ms
```

```
 ✗ brake-latency     22.95 ms worst         limit 2.00 ms   (10 of 369 samples)

✗ brake-latency — unbounded priority inversion
  brake_ctrl/ctrl_loop (prio 45) waited 22.67 ms on a semaphore held by
  diag_logger/main (prio 10). While it waited, telemetry/compress (prio 20) ran
  for 22.19 ms and kept the holder off the CPU. A semaphore has no owner, so the
  kernel could not boost the holder's priority.
  Likely fix: Guard this data with a mutex instead of a semaphore.
```

*Tiktik* is Tagalog for "detective", and it sounds like a clock.

> **Project status: early development.** The analysis engine, CLI, report and tests work today against simulated captures. The on-target agent and the demo application are first drafts that have not yet been compiled with the QNX SDP. See [docs/STATUS.md](docs/STATUS.md) for exactly what is and is not verified.

## Try it in 60 seconds (no QNX install needed)

```sh
pip install -e host
tiktik check samples/simulated/sem-lock.ndjson.gz --report report.html   # fails, explains why
tiktik check samples/simulated/none.ndjson.gz                            # passes
```

The captures under `samples/simulated/` come from Tiktik's built-in scheduler model, not from a QNX target, and every output says so.

## Run it on a QNX 8.0 target

Requirements: QNX SDP 8.0 (free non-commercial licence through QNX Everywhere), a running QNX 8.0 target with root ssh (QEMU x86_64 or Raspberry Pi), Python 3.11+ on an Ubuntu 22.04/24.04 host.

```sh
source ~/qnx800/qnxsdp-env.sh
make -C agent                      # qcc, x86_64; add TARGET=aarch64le for Raspberry Pi
make -C examples/brake-by-wire
tiktik doctor                      # checks toolchain, ssh, root, tracelogger, agent
tiktik run --bug sem-lock          # deploy, capture a kernel trace, check contracts
tiktik run --bug none
```

| | |
|---|---|
| QNX version | QNX SDP 8.0 |
| Targets | QEMU x86_64 (`mkqnximage`), Raspberry Pi 4/5 (aarch64le) |
| Toolchain | `qcc` from SDP 8.0 for target code; Python 3.11+ on the host |

## How it works

```
 HOST                                   TARGET (QNX 8.0)
 tiktik CLI ── ssh ──▶ tiktik-agent ──▶ TraceEvent / tracelogger ──▶ instrumented kernel
     ▲                      │ traceparser callbacks
     └──── NDJSON events ───┘
 model → contracts → blame chain → CLI / HTML / JUnit
```

1. **Agent** (`agent/`, C): captures a kernel event trace on the target and prints a normalized event stream.
2. **Model** (`host/tiktik/model.py`): rebuilds every thread's state over time and pairs message send, receive and reply.
3. **Contracts** (`host/tiktik/contracts.py`): `latency`, `period`, `max_blocked`, `no_priority_inversion`, `cpu_budget`.
4. **Blame** (`host/tiktik/blame.py`): for each violation, finds what the thread waited on, who held it, and who ran instead, then classifies the cause.
5. **Outputs**: terminal summary, self-contained HTML report, JUnit XML, JSON.

Rules the tool holds itself to:

- A selector that matches nothing is an **error**, never a silent pass.
- If trace events were dropped, a pass becomes **inconclusive**.
- Durations from a virtual target are labelled **indicative**.
- Explanations are generated from trace events by fixed rules. No language model is involved in any verdict.

## Evidence of QNX use

| QNX 8.0 technology | Where | Purpose |
|---|---|---|
| Instrumented kernel, `tracelogger` | `agent/src/tiktik_agent.c` `capture()` | Capture kernel events |
| traceparser library | `agent/src/tiktik_agent.c` `on_*()` callbacks | Decode thread, communication, kernel-call and user events |
| User trace events (`trace_logf`) | `agent/include/tiktik.h` | Application marks for latency contracts |
| Synchronous message passing | `examples/brake-by-wire/src/brake_ctrl.c`, `pedal_sensor.c` | Sensor → controller path with priority inheritance |
| Pulses and timers | `examples/brake-by-wire/src/pedal_sensor.c` | 5 ms periodic sampling |
| `_NTO_CHF_FIXED_PRIORITY` | `examples/brake-by-wire/src/diag_logger.c` | Seeded bug: server without priority inheritance |
| Mutex priority inheritance vs semaphore | `examples/brake-by-wire/src/common.h` | Seeded bug: semaphore used as a lock |

Real target output (trace captures, screenshots) will be added under `samples/qnx/` once the agent has run on a target.

## Repository layout

```
agent/                 target-side C code (QNX 8.0)
examples/brake-by-wire demo application with switchable timing bugs (QNX 8.0)
host/                  Python analysis engine, CLI, tests
samples/simulated/     simulated captures for trying the tool
schema/                JSON Schema for tiktik.yaml
docs/                  PRD, status, event format
```

## Licence

Apache-2.0. This repository contains no QNX SDP files; install the SDP under your own licence.
