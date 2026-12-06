# Devpost write-up (draft)

Paste section by section into the Devpost form. Every number below comes from a run recorded in this repository (`docs/agent-loop.md`, `docs/m0-findings.md`, `samples/qnx/`). Fill in the video link marked TODO before submitting.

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

## How we built it

```
 HOST                                   TARGET (QNX 8.0)
 tiktik CLI ── ssh ──▶ tiktik-agent ──▶ tracelogger ──▶ instrumented kernel
     ▲                      │ traceparser callbacks
     └──── NDJSON events ───┘
 model → contracts → blame chain → CLI / HTML / JUnit / MCP
```

- **On-target agent (C, built with `qcc`)**: drives `tracelogger`, decodes the `.kev` file with the QNX traceparser library, and prints a normalized event stream. It resolves shared-memory addresses through procfs (`DCMD_PROC_MAPINFO`), so one semaphore shared by three processes is one object even though its address differs in each. Its output matches QNX's own `traceprinter` record for record (16,445 of 16,445 events, 0 ns difference).
- **Host engine (Python)**: rebuilds every thread's state over time, pairs message send/receive/reply, evaluates the contracts, and walks blame chains by fixed rules. 80 tests.
- **Demo (C)**: a four-process brake-by-wire system using QNX message passing, pulses and timers, a process-shared mutex, and three seedable timing bugs.
- **AI, on a short leash**: `tiktik explain` rewrites a blame chain in plain language and `tiktik draft` turns an English requirement into a contract. The model never decides a verdict. Every number and thread name in an explanation is checked against the trace, every API name against a list taken from the SDP 8.0 headers, and a drafted contract must validate and run on a real capture before it is shown. When no model is available, the deterministic output is used. Verified live with Groq (`openai/gpt-oss-120b`); Anthropic models are also supported.

## Why QNX

A timing contract means something only on an OS that gives timing guarantees. Tiktik is built on QNX's own machinery:

- the instrumented kernel, `tracelogger` and the traceparser library for the evidence,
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
- A codelab that teaches priority inversion and QNX kernel tracing step by step, raw `traceprinter` output included.

## What we learned

The fastest way to understand a real-time OS is to trace it. Every wrong assumption showed up as an event in the trace, not as a guess.

## What's next

- A `/dev/tiktik` resource manager so contracts can be checked continuously on the target.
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
- Video: TODO
- Codelab: https://github.com/qnx/codelabs/pull/104 (repo copy: `codelab/catch-priority-inversion-qnx8/`)

## Built with

QNX SDP 8.0, QNX traceparser, tracelogger, qcc, QEMU, C, Python, Typer, Pydantic, MCP
