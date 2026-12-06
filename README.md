# Tiktik — timing contracts for QNX 8.0

**Unit tests for deadlines.** Write a timing requirement as a contract, run it against a QNX 8.0 target, and get a pass/fail verdict with the chain of threads that caused any miss.

```yaml
- id: brake-latency
  type: latency
  from: {mark: pedal_sample}
  to:   {mark: brake_cmd_out}
  max: 2ms
```

Output from a real QNX 8.0 target (`samples/qnx/sem-lock.ndjson.gz`):

```
 ✗ brake-latency     25.96 ms worst         limit 2.00 ms   (21 of 837 samples)

✗ brake-latency — unbounded priority inversion
  brake_ctrl/ctrl_loop (prio 45) waited 25.37 ms on a semaphore held by
  diag_logger/main (prio 10). While it waited, telemetry/compress (prio 20) ran
  for 24.64 ms and kept the holder off the CPU. A semaphore has no owner, so the
  kernel could not boost the holder's priority.
  Likely fix: Guard this data with a mutex instead of a semaphore.
```

The HTML report (`--report report.html`, one self-contained file) shows the same finding with the blame chain and a timeline of the threads involved:

![Tiktik HTML report: one card for an unbounded priority inversion, with the blame chain brake_ctrl → diag_logger ← telemetry and a timeline of the four threads](docs/img/report-sem-lock.png)

*Tiktik* is Tagalog for "spy", and it sounds like a clock.

> **Project status: runs on QNX 8.0.** The agent, the demo, `tiktik run` and the MCP server work end to end on a QNX SDP 8.0 QEMU x86_64 target, and the agent's output matches QNX's own `traceprinter` record for record. A coding agent has fixed the demo's priority inversion on the target through the MCP tools ([docs/agent-loop.md](docs/agent-loop.md)). Not yet verified: `explain` and `draft` against a live model (tested with a scripted model only), Raspberry Pi hardware. See [docs/STATUS.md](docs/STATUS.md) for exactly what is and is not verified.
>
> **New to priority inversion or QNX tracing?** The codelab [Catch a priority inversion on QNX 8.0](codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md) walks through it step by step, raw `tracelogger` output included.

## Try it in 60 seconds (no QNX install needed)

```sh
pip install -e host
tiktik check samples/qnx/sem-lock.ndjson.gz --report report.html   # fails, explains why
tiktik check samples/qnx/none.ndjson.gz                            # passes
```

The captures under `samples/qnx/` were recorded on a QNX 8.0 target (QEMU x86_64) with `tiktik run --keep`. Durations from a virtual machine are labelled indicative. `samples/simulated/` holds captures from Tiktik's built-in scheduler model, and every output says so.

## Run it on a QNX 8.0 target

Requirements: QNX SDP 8.0 (free non-commercial licence through QNX Everywhere), Python 3.11+ on an Ubuntu 22.04/24.04 host (tested: Ubuntu 24.04 in WSL2 with nested KVM), `qemu-system-x86 bridge-utils libvirt-clients libvirt-daemon-system`.

1. Install SDP 8.0 into `~/qnx800` with the QNX Software Center (deploy the licence to yourself in the myQNX License Manager first).
2. Build and boot a QEMU target with root ssh (`--ssh-ident` is what enables root login):

   ```sh
   source ~/qnx800/qnxsdp-env.sh
   test -f ~/.ssh/id_ed25519 || ssh-keygen -q -t ed25519 -N '' -f ~/.ssh/id_ed25519
   mkdir -p ~/qnx-images/qemu && cd ~/qnx-images/qemu
   mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --hostname=tiktik-qemu
   mkqnximage --run=-h && mkqnximage --getip
   ```

   QEMU networking needs libvirt's `default` network running (`sudo virsh net-start default`); the first `--run` asks for sudo to allow the bridge helper.
3. Build, check and run (from the repo root):

   ```sh
   python3 -m venv .venv && . .venv/bin/activate && pip install -e host
   make -C agent                      # qcc, x86_64; add TARGET=aarch64le for Raspberry Pi
   make -C examples/brake-by-wire
   tiktik doctor                      # toolchain, ssh, root, tracelogger, agent
   tiktik run --bug sem-lock          # deploy, capture a kernel trace, check contracts
   tiktik run --bug none
   ```

`tiktik.yaml` finds the target with `mkqnximage --getip` in `target.image_dir` (`~/qnx-images/qemu`), or set `target.host` to an IP.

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
- Verdicts and causes come from trace events by fixed rules. No language model is involved in any verdict.

## AI, on a short leash

The trace decides; the model explains and drafts. Each AI feature is wrapped in a check the model cannot talk its way past, and each one falls back to deterministic output when there is no API key.

| Command | What the model does | What Tiktik checks before you see it |
|---|---|---|
| `tiktik explain <capture>` | Rewrites the rule-based blame chain as *what happened, why, fix, how to verify* | Every duration, number and thread name in the answer must appear in the trace evidence. One retry with the problems listed, then the deterministic explanation. |
| `tiktik draft "<requirement>" --capture <c>` | Turns an English requirement into a contract | Schema-valid, unique id, and it must **run** on the capture: a thread or mark that does not exist is rejected, never saved. Shows how the new contract fares on that capture. `--append` adds it to `tiktik.yaml`. |
| `tiktik mcp` | A coding agent (Claude Code, any MCP client) runs contracts on the QNX target, reads blame chains and timelines, edits code, rebuilds, redeploys, reruns | Outputs are capped; paths stay inside the project; build and workload commands come from `tiktik.yaml`, never from the model. |

```sh
pip install -e 'host[ai,mcp]'
export ANTHROPIC_API_KEY=...          # model: claude-opus-5-5 by default (TIKTIK_LLM_MODEL)
tiktik explain samples/qnx/sem-lock.ndjson.gz
tiktik draft "the brake command must leave within 2 ms of every pedal sample" --capture samples/qnx/none.ndjson.gz
claude mcp add tiktik -- ./scripts/tiktik-mcp.sh   # then ask: "make the timing contracts pass"
```

MCP tools: `tiktik_doctor`, `tiktik_run`, `tiktik_check`, `tiktik_list_violations`, `tiktik_get_blame`, `tiktik_get_timeline`, `tiktik_list_threads`, `tiktik_build_deploy`. See [docs/agent-loop.md](docs/agent-loop.md) for a recorded session in which a coding agent finds and fixes a priority inversion on the QNX target with nothing but these tools.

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
| procfs `DCMD_PROC_MAPINFO` on `/proc/<pid>/as` | `agent/src/tiktik_agent.c` `maps_of()`, `print_obj()` | One identity for a shared semaphore whose address differs per process |
| `ClockCycles()`, `SYSPAGE_ENTRY(qtime)` | `examples/common/spin.h` | CPU work without kernel calls, so the trace does not overflow |
| `mkqnximage`, `qcc`, host `traceprinter` | `tiktik doctor`, Makefiles, `scripts/check_agent_vs_traceprinter.py` | Build the target, build the code, check the agent against QNX's own decoder |

Proof it runs on QNX 8.0:

- `samples/qnx/`: real captures from a QNX 8.0.0 QEMU x86_64 target for all four demo scenarios, 0 events dropped; `tiktik check` on them reproduces the verdicts (`none` passes, the three bugs fail with their causes). `m0-block10` is the known-answer capture used to validate the agent; the demo contracts do not apply to it.
- The agent's output equals `traceprinter`'s, record for record (16,445 of 16,445 events in a demo capture, 0 ns time difference).
- [docs/m0-findings.md](docs/m0-findings.md) has the commands and raw output, including ten behaviours of the real target that the first draft got wrong and how each was fixed.

## Repository layout

```
agent/                 target-side C code (QNX 8.0)
examples/brake-by-wire demo application with switchable timing bugs (QNX 8.0)
host/                  Python analysis engine, CLI, tests
examples/m0            known-answer test (priority inheritance) used to validate the agent
samples/qnx/           real captures from a QNX 8.0 target
samples/simulated/     simulated captures for trying the tool
scripts/               agent-vs-traceprinter checker, bug seeder, MCP launcher
schema/                JSON Schema for tiktik.yaml
codelab/               step-by-step tutorial (QNX codelab format)
docs/                  PRD, status, event format, agent-loop record
```

## Licence

Apache-2.0. This repository contains no QNX SDP files; install the SDP under your own licence.
