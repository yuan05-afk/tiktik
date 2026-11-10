# PRD: Tiktik — Timing Contracts for QNX 8.0

> **One-liner:** Unit tests for real-time behaviour. Write a deadline as a contract, run it against a live QNX 8.0 target, and get a pass/fail verdict with the exact blocking chain that caused any miss — explained in plain language and exposed to AI coding agents so they can fix it.

| | |
|---|---|
| **Hackathon** | QNX Global Hackathon (qnx.devpost.com) |
| **Track** | Developer Tooling & Host Tools |
| **Bonus targets** | Best Use of QNX-specific Technologies, Best Codelab / Tutorial |
| **Builder** | Solo, 4th-year student, Philippines |
| **Hard deadline** | Dec 15, 2026, 2:00 pm EST = **Dec 16, 2026, 3:00 am Manila time** |
| **Planned submit** | Dec 14, 2026 (evening, Manila) — one full day of buffer |
| **Targets** | QNX 8.0 on QEMU x86_64 (required), Raspberry Pi 4/5 (optional, strongly recommended for the video) |
| **License** | Apache-2.0 |

*Name:* "tiktik" is Tagalog for detective, and it sounds like a clock. A timing detective. The name is a placeholder and can be changed in one search-and-replace; do not put "QNX" inside the product name.

---

## 1. Why this project, and why this track

### 1.1 Track choice

| Track | Verdict | Reason |
|---|---|---|
| Robotics & Medical | Skip | Most crowded; winners will have physical robots and sensors on camera. Hard to beat without hardware and a team. |
| Automotive & Mobility | Skip | Same problem; a simulated dashboard is the most predictable entry in the field. |
| Low-level Software | Skip | Needs the Driver Development Kit plus real peripherals to write a driver for. High risk for a first QNX project. |
| Open-Source Ports | Backup only | Achievable, but a port is hard to make exciting in a 3-minute video and scores weakly on "Innovation & AI Creativity". |
| **Developer Tooling & Host Tools** | **Chosen** | Pure software, QEMU is a first-class target, the rules explicitly allow host tools, the field is thinner, and most judges work in developer ecosystem, tooling, open source and developer relations — they feel this pain personally. |

### 1.2 The gap this fills

- QNX already ships a System Profiler (in the VS Code toolkit and Momentics). It is an **interactive viewer**: a human opens a kernel trace and hunts through a timeline.
- There is no **automated, declarative** way to say "this thread must respond within 2 ms and must never suffer priority inversion" and have a machine check it on every build.
- Prior QNX hackathon winners were process monitors and container runtimes. A dashboard that lists processes is the obvious entry. Tiktik is deliberately not that.
- Timing bugs pass every functional test. They are found late, on hardware, by senior engineers reading timelines. In the markets QNX serves (automotive, medical, robotics, industrial), a missed deadline is a safety event, and standards such as ISO 26262 and IEC 62304 expect evidence that timing requirements are verified.

**Before building:** post a one-paragraph description in the QNX Discord and ask whether an equivalent tool exists. If something close exists, differentiate on the blame chain and the agent loop (sections 6.4 and 6.7).

### 1.3 How Tiktik maps to the judging criteria (equal weight, ~25% each)

| Criterion | What judges ask | How Tiktik answers |
|---|---|---|
| **Technological Implementation** | Well built? Effective use of QNX 8.0? | On-target C agent using `TraceEvent()`, the instrumented kernel, the traceparser library, `/proc` devctls, user trace events, pulses, and a resource manager. Host engine with a tested state machine over kernel events. Reproducible one-command demo. |
| **Design** | A complete product, not a proof of concept? | Full loop: `init` → write contract → `run` → verdict → HTML report → explanation → fix → green. Clean CLI, a polished report, docs, a codelab, a sample project. |
| **Potential Impact** | Real problem in a QNX market? Why real-time? | Turns timing requirements into regression tests for safety-critical teams. Only meaningful on a deterministic RTOS — the product exists *because* QNX makes timing guarantees worth checking. |
| **Innovation & AI Creativity** | Creative, non-obvious use of QNX? | Treats the kernel trace as a test oracle. AI is grounded in trace evidence, not guessing: English → contract, violation → causal explanation, and an MCP server that lets a coding agent run contracts on a QNX target and iterate until they pass. |

### 1.4 Honest constraints

- Nobody can guarantee a win. This plan maximises the score on each criterion and minimises the risk of not finishing.
- QEMU is not a hard-real-time machine. Absolute numbers measured there are indicative only. Tiktik must label runs on virtual targets clearly. Causal findings (who blocked whom, inversions, ordering) remain valid on QEMU. Real numbers come from a Raspberry Pi.
- Items marked **VERIFY** are facts to confirm against the QNX 8.0 docs or on the target during Milestone 0, before any design depends on them.

---

## 2. Hackathon compliance checklist

Treat this as acceptance criteria for the whole project.

- [ ] Builder is 18+ and not resident in an excluded country (Philippines is not on the exclusion list).
- [ ] **New public repository** created after Nov 2, 2026 on GitHub. Not a fork.
- [ ] `LICENSE` file (Apache-2.0) at repo root so GitHub shows it in the About panel.
- [ ] Project genuinely builds for and runs on **QNX 8.0** — C code compiled with `qcc`, running on a QNX target. Not just a README mention.
- [ ] README states: QNX version (SDP 8.0), target (QEMU x86_64, optionally Raspberry Pi), toolchain (`qcc` from SDP 8.0, Python 3.11+ on host).
- [ ] README has an **"Evidence of QNX use"** section pointing to exact files, functions and sample output (template in section 12.2).
- [ ] **No QNX SDP files, headers, libraries or images committed.** Users install the SDP with their own free QNX Everywhere licence.
- [ ] All third-party dependencies are open source with compatible licences; listed in `NOTICE` or README.
- [ ] Demo video < 3:00, public on YouTube, shows the tool running against a real QNX 8.0 target, no copyrighted music, no third-party logos.
- [ ] Devpost form: track = Developer Tooling & Host Tools; text description; repo URL; video URL; codelab URL (bonus).
- [ ] Everything in English.
- [ ] Repo stays public and unchanged in access until judging ends (Jan 29, 2027).
- [ ] Codelab/tutorial written during the submission period and linked.

---

## 3. Users and core scenarios

**Primary user — embedded engineer on a QNX project.** Has timing requirements in a spec document and no automated way to enforce them. Wants a failing check in CI the day someone breaks a deadline.

**Secondary user — student or newcomer via QNX Everywhere.** Is learning what priority inversion, message passing and scheduling actually look like. Wants to see cause and effect, not a wall of trace events.

**Tertiary user — AI coding agent.** Is asked to change real-time code. Needs a tool that returns ground truth about timing so it can verify its own change.

### Core scenarios

1. **Catch a regression.** Engineer runs `tiktik run`. A contract fails. The report shows the control thread was blocked 31 ms behind a low-priority logger while a mid-priority thread ran. Engineer fixes it; re-run is green.
2. **Write a contract from a requirement.** Engineer types `tiktik draft "brake command must leave within 2 ms of the pedal sample"` and gets a valid YAML contract to review.
3. **Agent closes the loop.** An AI agent calls Tiktik's MCP tools, reads the violation and blame chain, edits the C source, rebuilds, redeploys, re-runs, and stops when the contracts pass.
4. **Evidence for review.** Engineer attaches the HTML report and JUnit XML to a pull request or a safety review.

---

## 4. Scope

### P0 — must ship (this is the submission)

1. On-target capture agent (C, QNX 8.0).
2. Host CLI: `doctor`, `init`, `run`, `check`, `report`.
3. Contract language (YAML) with five contract types.
4. Analysis engine: thread-state reconstruction, contract evaluation, blame chain.
5. Self-contained HTML report with a timeline and blame chain.
6. Demo system-under-test ("brake-by-wire") with switchable seeded bugs.
7. Deterministic plain-language explanation (no API key needed).
8. README, evidence section, one-command demo script.
9. Video and Devpost write-up.

### P1 — should ship (this is what wins)

10. AI: `explain` (LLM narrative grounded in trace evidence) and `draft` (English → contract).
11. MCP server exposing run / inspect tools to coding agents.
12. Agent-loop demo (scenario 3) recorded for the video.
13. Resource manager interface on target (`/dev/tiktik`).
14. Codelab: "Catch your first priority inversion on QNX 8.0".
15. JUnit XML output and a sample CI workflow for a self-hosted runner.
16. Raspberry Pi run with real numbers.

### P2 — only if everything above is done and tested

17. `watch` mode (live streaming verdicts).
18. VS Code task/problem-matcher integration.
19. Contract inference: propose contracts from a known-good baseline trace.
20. aarch64 QEMU target.

### Out of scope

- Replacing the System Profiler or building a general trace viewer.
- Formal schedulability analysis or WCET proofs.
- Windows-native host support (document WSL2 as best effort).
- Any cloud backend, accounts, or telemetry.

---

## 5. System overview

```
 HOST (Ubuntu 22.04/24.04)                      TARGET (QNX 8.0: QEMU or Raspberry Pi)
┌───────────────────────────────┐   ssh/scp   ┌────────────────────────────────────────┐
│ tiktik CLI (Python)           │────────────▶│ tiktik-agent (C)                       │
│  ├─ target: deploy, run       │             │  ├─ TraceEvent(): filters, start, stop │
│  ├─ ingest: NDJSON → events   │◀────────────│  ├─ capture kernel event buffers       │
│  ├─ model: thread state machine│  NDJSON    │  ├─ traceparser → normalized NDJSON    │
│  ├─ contracts: evaluate       │   stream    │  ├─ /proc snapshot (names, priorities) │
│  ├─ blame: causal chain       │             │  └─ /dev/tiktik resource manager (P1)  │
│  ├─ report: HTML, JUnit, JSON │             │                                        │
│  ├─ ai: explain, draft (P1)   │             │ system under test                      │
│  └─ mcp: server for agents(P1)│             │  └─ libtiktik marks → trace_logf()     │
└───────────────────────────────┘             │                                        │
                                              │ procnto-smp-instr (instrumented kernel)│
                                              └────────────────────────────────────────┘
```

**Design principles**

- The kernel trace is the single source of truth. Every claim in a report must be traceable to specific events with timestamps.
- AI never invents facts. It only rewrites a structured, already-computed blame chain into prose, or converts prose into a schema-validated contract.
- Everything works offline and without an API key. AI features are additive.
- One command reproduces the demo from a clean checkout.

---

## 6. Functional requirements

### 6.1 Target agent — `tiktik-agent` (C, QNX 8.0)

**Purpose:** configure and capture a kernel event trace, enrich it with process/thread metadata, and emit a compact, stable event stream the host can consume without reverse-engineering the `.kev` binary format.

**Requirements**

- A-1. Built with `qcc` for `x86_64` and `aarch64le` via a plain Makefile (`make TARGET=x86_64`).
- A-2. `tiktik-agent capture --duration <ms> [--classes ...] [--out <path>|-]`
  - Configures tracing with `TraceEvent()`: clear filters, add the classes needed (thread state, communication, selected kernel calls, user events, process/thread naming), choose wide mode where argument detail is required.
  - Starts and stops tracing around the capture window.
  - Captures the kernel buffers. Implementation choice, in order of preference: (a) drive `tracelogger` in daemon mode and control it with `TraceEvent()`; (b) spawn `tracelogger -n/-s` for a bounded capture. **VERIFY** which is most reliable on the QEMU image.
  - Parses the capture with the **traceparser library** callbacks and writes one JSON object per line (schema in 7.1).
  - **Fallback if traceparser cannot be linked on the target:** ship the raw `.kev` to the host and parse the text output of `traceprinter`. Keep the same normalized schema so nothing downstream changes.
- A-3. `tiktik-agent snapshot` — walks `/proc`, and for every process/thread emits pid, tid, process name, thread name, base priority, scheduling policy, state (via the documented procfs devctls). Emitted as the first lines of every capture so the host knows names and priorities for threads that produced no naming event during the window.
- A-4. `tiktik-agent info` — prints OS release, machine, CPU count, cycles-per-second, and whether the target is virtual (best-effort detection; host may also set this from config).
- A-5. Requires root (or the tracing ability). Detect and print a clear error otherwise.
- A-6. Never leaves tracing running on exit or on SIGINT/SIGTERM (signal handler stops tracing and flushes).
- A-7. Overhead note: report the number of events captured and dropped; refuse to give a PASS verdict if events were dropped inside an evaluated window (host enforces; agent reports).

**P1 — resource manager**

- A-8. `tiktik-agent serve` registers `/dev/tiktik` using the QNX resource-manager framework:
  - `echo "start 5000" > /dev/tiktik/ctl` starts a capture; `cat /dev/tiktik/events` streams NDJSON; `cat /dev/tiktik/status` returns state and counters.
  - Uses a timer delivering a **pulse** to end the capture window.
  - This is the showcase for "Best Use of QNX-specific Technologies": message passing, pulses, resource manager, instrumented kernel, all in one small component.

### 6.2 Instrumentation library — `libtiktik` (header-only C)

- L-1. `TIKTIK_MARK(name)` inserts a named user trace event via `trace_logf()` (user event class). Zero dependencies beyond libc.
- L-2. `TIKTIK_SPAN_BEGIN(name)` / `TIKTIK_SPAN_END(name)` for durations.
- L-3. Compiles to nothing when `TIKTIK_DISABLE` is defined.
- L-4. Marks are optional. Thread-state contracts work on unmodified binaries; marks are only needed for application-level latency contracts.

### 6.3 Contract language

File: `tiktik.yaml` at the project root. Validated against a JSON Schema shipped in the repo (`schema/tiktik.schema.json`).

```yaml
version: 1

target:
  name: qemu
  host: auto            # auto = ask `mkqnximage --getip` in image_dir; or an IP / hostname
  image_dir: ~/qnx800/images/qemu/qemu
  user: root
  virtual: true         # labels all durations as indicative

deploy:
  - {from: build/x86_64/, to: /data/tiktik/demo/}

workload:
  start: /data/tiktik/demo/run.sh
  stop:  /data/tiktik/demo/stop.sh
  warmup: 500ms
  duration: 5s

contracts:
  - id: brake-latency
    description: Brake command leaves within 2 ms of the pedal sample
    type: latency
    from: {mark: pedal_sample}
    to:   {mark: brake_cmd_out}
    max: 2ms

  - id: ctrl-period
    type: period
    thread: brake_ctrl/ctrl_loop
    every: 5ms
    jitter: 500us

  - id: no-inversion
    type: no_priority_inversion
    thread: brake_ctrl/*
    max: 200us

  - id: ctrl-blocked
    type: max_blocked
    thread: brake_ctrl/ctrl_loop
    states: [MUTEX, SEM, SEND, REPLY]
    max: 500us

  - id: telemetry-budget
    type: cpu_budget
    thread: telemetry/*
    max_percent: 30
    window: 100ms
```

**Contract types (P0)**

| Type | Meaning | Violated when |
|---|---|---|
| `latency` | Time from a start event to the next matching end event | Any (or the configured percentile of) measured interval exceeds `max`; or a start has no end |
| `period` | A thread starts running once per period | Gap between consecutive activations falls outside `every ± jitter` |
| `max_blocked` | Upper bound on time spent in listed blocked states | A single blocked interval exceeds `max` |
| `no_priority_inversion` | A thread must not wait while lower-priority work runs in its place | Inversion interval (definition in 7.3) exceeds `max` |
| `cpu_budget` | Upper bound on CPU share in a sliding window | Running time in any window exceeds `max_percent` |

**Selectors**

- Threads: `process/thread` using names; `*` wildcard; or `pid:tid`.
- Events: `{mark: name}`, `{thread_state: {thread: ..., state: RUNNING}}`, `{msg_send: {from: ..., to: ...}}`, `{msg_reply: {...}}`.
- Durations accept `ns`, `us`, `ms`, `s`.

**Validation**

- Unknown keys, bad units, and selectors matching zero threads are **errors**, not silent passes. A contract that matched nothing is reported as `ERROR: selector matched no threads`.

### 6.4 Analysis engine (host)

- E-1. **Ingest** NDJSON into typed events; sort by timestamp per CPU; reconstruct 64-bit timestamps if the agent emits split values; convert cycles to nanoseconds with the reported cycles-per-second.
- E-2. **Thread model:** for each thread, a timeline of intervals `[start, end, state, cpu, effective_priority]`. States at least: RUNNING, READY, MUTEX, SEM, CONDVAR, SEND, REPLY, RECEIVE, NANOSLEEP, other.
- E-3. **Message model:** pair send → receive → reply using the communication-class events, yielding client thread, server thread, and three timestamps.
- E-4. **Contract evaluation:** each contract type is a pure function `(model, contract) → list[Violation]` with measured value, limit, time window, and the events that bound it.
- E-5. **Blame chain:** for every violation, compute a structured causal explanation (algorithm in 7.3). Output is data, not prose:
  ```json
  {
    "victim": {"thread": "brake_ctrl/ctrl_loop", "prio": 40},
    "waited_ns": 31200000,
    "blocked_on": {"kind": "SEM", "object": "0x80a3c10"},
    "holder": {"thread": "diag_logger/main", "prio": 10},
    "interference": [
      {"thread": "telemetry/compress", "prio": 20, "ran_ns": 30800000}
    ],
    "classification": "unbounded_priority_inversion",
    "evidence": [{"t_ns": 1812300400, "event": "THREAD SEM brake_ctrl/ctrl_loop"}, "..."],
    "confidence": "high"
  }
  ```
- E-6. **Classification rules** produce one of: `unbounded_priority_inversion`, `bounded_blocking`, `cpu_starvation_by_higher_priority`, `server_without_priority_inheritance`, `late_wakeup`, `unknown`. Each classification has a fixed remediation hint list (for example: replace the semaphore used as a lock with a mutex, which inherits priority by default on QNX; remove the fixed-priority channel flag; correct the thread priority).
- E-7. **Deterministic explanation:** a template renders the blame chain into 3–5 plain sentences with no AI. This is the default output.
- E-8. **Integrity:** if events were dropped during an evaluated window, the verdict for affected contracts is `INCONCLUSIVE`, never `PASS`.
- E-9. **Virtual-target labelling:** when `target.virtual` is true, every duration in CLI and report is tagged as indicative, and the report header carries a visible banner.

### 6.5 CLI

| Command | Behaviour |
|---|---|
| `tiktik doctor` | Checks host prerequisites (SDP env sourced, `qcc` found, ssh reachable, agent present on target, root access, tracing works with a 200 ms test capture). Prints a green/red checklist with a fix hint for each failure. |
| `tiktik init` | Creates a commented `tiktik.yaml` and copies `libtiktik.h` into the project. |
| `tiktik run [-c tiktik.yaml] [--report out.html] [--junit out.xml] [--json out.json]` | Deploy → start workload → warm up → capture → stop → analyse → print verdicts. Exit code 0 pass, 1 violations, 2 error/inconclusive. |
| `tiktik check <capture.ndjson\|.kev> -c tiktik.yaml` | Offline analysis of a saved capture. Lets judges try the tool with **no QNX install** using sample captures in the repo. |
| `tiktik report <result.json>` | Regenerates the HTML report. |
| `tiktik explain <result.json> [--violation id]` | P1. LLM narrative from the blame chain. Falls back to the deterministic text when no key is set. |
| `tiktik draft "<requirement in English>"` | P1. Emits a schema-valid contract; prints it for review; never writes without `--write`. |
| `tiktik mcp` | P1. Starts the MCP server over stdio. |
| `tiktik demo [--bug sem-lock\|fixed-prio\|hog\|none]` | Builds, deploys and runs the bundled demo with the chosen seeded bug. |

**CLI output requirements**

- Test-runner style: one line per contract, ✓ / ✗ / ?, measured vs limit, total time.
- On failure, print the deterministic explanation and the path to the HTML report.
- Colour via `rich`; `--no-color` and non-TTY detection.
- Example:
  ```
  tiktik · target qemu (QNX 8.0, x86_64, virtual) · 5.0 s capture · 412,880 events · 0 dropped

   ✓ ctrl-period        5.00 ms ± 0.09 ms      limit ± 0.50 ms
   ✗ brake-latency      31.4 ms worst          limit 2.00 ms      (3 of 1000 samples)
   ✗ no-inversion       30.8 ms                limit 0.20 ms
   ✓ telemetry-budget   22 %                   limit 30 %

  ✗ no-inversion — unbounded priority inversion
    brake_ctrl/ctrl_loop (prio 40) waited 31.2 ms on a semaphore held by
    diag_logger/main (prio 10). While it waited, telemetry/compress (prio 20)
    ran for 30.8 ms and kept the holder off the CPU. A semaphore has no owner,
    so the kernel could not boost the holder's priority.
    Likely fix: guard this data with a mutex (priority inheritance is the default).

  2 failed, 2 passed · report: ./tiktik-report.html
  ```

### 6.6 HTML report

- R-1. Single self-contained `.html` file (inline CSS/JS, embedded JSON). Opens offline by double-click.
- R-2. Header: project, target, QNX release, capture length, event counts, virtual-target banner, overall verdict.
- R-3. Contract table with verdicts and measured-vs-limit bars.
- R-4. For each violation, a **timeline**: one lane per involved thread, coloured by state, zoomed to the violation window ± margin; markers for user marks and message send/receive/reply; hover shows event detail.
- R-5. **Blame chain diagram** drawn above the timeline: victim → blocked on → holder ← interference, with priorities and durations on the arrows.
- R-6. Explanation text (deterministic, plus AI narrative if generated — clearly labelled as AI-written).
- R-7. "Evidence" disclosure listing the raw events used.
- R-8. Dark theme by default, readable when screen-recorded at 1080p: minimum 16 px body text, high-contrast state colours, colour-blind-safe palette (do not rely on red/green alone — add icons and patterns).
- R-9. No external network requests. No third-party logos.

### 6.7 AI features (P1)

- AI-1. **Provider-agnostic.** A small interface `complete(system, user, schema?) -> str|dict`. Default implementation uses one hosted LLM API selected by env vars (`TIKTIK_LLM_PROVIDER`, `TIKTIK_LLM_API_KEY`, `TIKTIK_LLM_MODEL`). No key → features degrade to deterministic output with a one-line notice.
- AI-2. **`explain`** — input is the blame-chain JSON plus the relevant contract and at most ~40 evidence events. The prompt forbids introducing any thread, number or cause not present in the input. Output: what happened, why, how to fix, how to confirm the fix. Post-check: every thread name and number in the output must appear in the input, otherwise fall back to deterministic text.
- AI-3. **`draft`** — input is the English requirement plus the list of known thread names and marks from the last capture. Output must validate against the JSON Schema; retry once on failure; otherwise show the error.
- AI-4. **MCP server** tools:

  | Tool | Input | Output |
  |---|---|---|
  | `tiktik_doctor` | — | Environment checklist |
  | `tiktik_run` | config path, optional bug flag | Verdict summary + result id |
  | `tiktik_list_violations` | result id | Violations with ids |
  | `tiktik_get_blame` | result id, violation id | Blame chain JSON + deterministic explanation |
  | `tiktik_get_timeline` | result id, thread selector, time window | Compact interval list (capped) |
  | `tiktik_list_threads` | result id | Names, priorities, CPU share |
  | `tiktik_build_deploy` | project path | Build log tail + deploy status |

  Tool outputs are concise and capped in size so an agent's context is not flooded. Tools never execute arbitrary shell from model input; build and deploy run fixed, configured commands.
- AI-5. **Agent-loop demo** — a documented prompt and recorded session in which a coding agent is told "make the contracts pass", uses the tools above, edits `brake_ctrl.c`, and reaches green. This is the centrepiece of the video.

### 6.8 Demo system under test — `examples/brake-by-wire`

A small, realistic multi-process QNX application written to show QNX idioms, not just to fail.

| Process / thread | Priority | Role |
|---|---|---|
| `pedal_sensor/sample` | 45 | Periodic 5 ms timer **pulse**; emits `pedal_sample` mark; `MsgSend`s the reading to `brake_ctrl` |
| `brake_ctrl/ctrl_loop` | 40 (inherits) | **Message-passing server**; computes brake force; updates shared state; emits `brake_cmd_out`; replies |
| `telemetry/compress` | 20 | Bursty CPU work every ~200 ms (30 ms bursts) |
| `diag_logger/main` | 10 | Periodically reads shared state to log diagnostics |

All threads named with `pthread_setname_np`. **All demo threads pinned to one CPU** (runmask) so scheduling effects are deterministic on multi-core targets; alternatively run QEMU with one CPU. **VERIFY** the pinning call on QNX 8.0.

**Seeded bugs (selected by env var `TIKTIK_BUG`)**

| Flag | Bug | What Tiktik should report |
|---|---|---|
| `sem-lock` | Shared state guarded by a semaphore used as a lock. Logger takes it, telemetry preempts logger, control loop waits. | `unbounded_priority_inversion`; fix: use a mutex |
| `fixed-prio` | Diagnostics server created with the fixed-priority channel flag at low priority; control loop sends to it and is reply-blocked while telemetry runs. | `server_without_priority_inheritance`; fix: remove the flag |
| `hog` | Telemetry misconfigured above the control loop with FIFO scheduling. | `cpu_starvation_by_higher_priority`; fix: correct the priority |
| `none` | Correct implementation (mutex, default inheritance, sane priorities). | All contracts pass |

Requirements: each bug reproduces within a 5-second capture on QEMU every time (tune burst timing so it does); the fixed version passes every time with comfortable margin; each bug is a 1–5 line diff from the fixed version so the agent-loop fix is legible on screen.

### 6.9 Outputs for CI (P1)

- JUnit XML (one test case per contract) and machine-readable JSON.
- `docs/ci.md` with a sample workflow for a **self-hosted** runner that has the SDP installed under the user's own licence. Do not attempt to install the SDP on hosted runners and do not redistribute it.

---

## 7. Technical specification

### 7.1 Normalized event schema (agent → host, NDJSON)

```json
{"k":"meta","os":"QNX","release":"8.0.0","machine":"x86_64","cpus":1,"cps":2400000000,"virtual":true}
{"k":"thr","pid":4101,"tid":2,"pname":"brake_ctrl","tname":"ctrl_loop","prio":40,"policy":"RR"}
{"k":"ev","t":1812300400123,"cpu":0,"c":"THREAD","e":"THSEM","pid":4101,"tid":2,"prio":40}
{"k":"ev","t":1812300401200,"cpu":0,"c":"THREAD","e":"THRUNNING","pid":4120,"tid":1,"prio":20}
{"k":"ev","t":1812300500000,"cpu":0,"c":"COMM","e":"SND_MESSAGE","pid":4090,"tid":1,"a":{"rcvid":"0x2a0002","to_pid":4101}}
{"k":"ev","t":1812300600000,"cpu":0,"c":"USER","e":"MARK","pid":4101,"tid":2,"a":{"name":"brake_cmd_out"}}
{"k":"end","events":412880,"dropped":0}
```

- `t` is nanoseconds since capture start (agent converts from cycles; if only the low timestamp bits are available per event, the agent reconstructs the full value from the periodic time-control events — **VERIFY** behaviour in the 8.0 trace format).
- Class/event names mirror the kernel's own names so engineers can cross-check with `traceprinter`.
- The exact argument fields available per event depend on fast vs wide mode — **VERIFY** against the "Current Trace Events and Data" appendix in the System Analysis Toolkit guide and record the mapping in `docs/events.md`.

### 7.2 Host stack

- Python 3.11+, packaged with `pyproject.toml`; install via `pipx install .` or `uv tool install .`.
- Libraries: `typer` (CLI), `rich` (output), `pydantic` (models and schema), `pyyaml`, `jinja2` (report), `mcp` (official Python SDK), `pytest`.
- SSH via the system `ssh`/`scp` binaries through `subprocess` (fewer dependencies, respects the user's ssh config). Connection reuse with ControlMaster.
- Report front end: vanilla JS + SVG/canvas, no build step, no framework.
- Type-checked (`pyright` or `mypy`), formatted and linted (`ruff`).

### 7.3 Blame algorithm

Given a victim thread `V` and a wait interval `[t0, t1]`:

1. **Find what V waited on.** From V's state at `t0`:
   - MUTEX / SEM / CONDVAR → resource identified by the sync object address from the preceding kernel-call event.
   - SEND / REPLY → the server: the thread that received V's message (matched by the message pairing in E-3).
   - READY (runnable but not running) → no resource; go to step 3 with "CPU" as the resource.
2. **Find the holder H.**
   - Mutex/semaphore: uncontended locks may never enter the kernel, so ownership cannot always be read directly. Use the **releaser rule**: H is the thread whose unlock/post on the same object immediately precedes V's wake-up at `t1`. Cross-check with any lock/wait events on that object before `t0`. Record confidence `high` if both agree, `medium` if only the releaser rule applies.
   - Server: H is the receiving server thread; if it in turn is blocked, recurse (chain depth limit 5).
3. **Find interference.** For every interval inside `[t0, t1]` on the CPU(s) H is allowed to run on, list threads that were RUNNING and are neither V nor in the holder chain. Sum running time per thread.
4. **Classify.**
   - Interference from threads with priority strictly between `prio(H)` and `prio(V)` and H not boosted → `unbounded_priority_inversion` (or `server_without_priority_inheritance` when the resource is a server whose effective priority did not rise to V's).
   - H itself ran for most of the interval → `bounded_blocking` (long critical section).
   - V was READY and higher-priority threads ran → `cpu_starvation_by_higher_priority`.
   - V was READY and the CPU was idle or running lower-priority threads → `late_wakeup` (flag as a possible virtual-target artefact when `virtual` is true).
   - Otherwise `unknown`, with the raw facts still shown.
5. **Inversion duration** (for the `no_priority_inversion` contract) = total time in `[t0, t1]` during which a thread with priority lower than V's effective priority was running in V's place.

Every classification must be covered by a unit test built from a hand-written synthetic event sequence, plus a golden test from a real capture.

### 7.4 Repository layout

```
tiktik/
├─ README.md                 # pitch, 60-second quickstart, evidence of QNX use, architecture
├─ LICENSE                   # Apache-2.0
├─ NOTICE
├─ tiktik.yaml               # config for the bundled demo
├─ agent/                    # QNX 8.0 target code (C)
│  ├─ Makefile
│  ├─ src/main.c
│  ├─ src/capture.c          # TraceEvent control, buffer capture
│  ├─ src/parse.c            # traceparser callbacks → NDJSON
│  ├─ src/snapshot.c         # /proc walk
│  ├─ src/resmgr.c           # /dev/tiktik (P1)
│  └─ include/tiktik.h       # libtiktik marks
├─ examples/brake-by-wire/   # system under test (C, QNX 8.0)
│  ├─ Makefile
│  ├─ src/{pedal_sensor,brake_ctrl,telemetry,diag_logger}.c
│  └─ run.sh, stop.sh
├─ host/
│  ├─ pyproject.toml
│  ├─ tiktik/{cli,target,ingest,model,contracts,blame,explain,report,ai,mcp_server}.py
│  ├─ tiktik/templates/report.html.j2
│  └─ tests/                 # unit + golden tests
├─ schema/tiktik.schema.json
├─ samples/                  # real captures (NDJSON) for each bug + fixed; used by `tiktik check`
├─ docs/
│  ├─ architecture.md
│  ├─ events.md              # kernel event → schema mapping
│  ├─ contracts.md           # reference for every contract type
│  ├─ ci.md
│  ├─ limitations.md         # QEMU caveats, trace overhead, known gaps
│  └─ codelab/               # the tutorial (P1)
├─ scripts/demo.sh           # one command: build → deploy → run bug → run fixed
└─ .github/workflows/host-tests.yml   # host unit tests only; no SDP in CI
```

### 7.5 Development environment

- Host: Ubuntu 22.04 or 24.04 (native or dual-boot preferred). QEMU with KVM enabled. WSL2 is best-effort.
- Free non-commercial licence via QNX Everywhere → QNX Software Center → SDP 8.0 → Quick Start Target Image for QEMU (or a custom image built with `mkqnximage --type=qemu --arch=x86_64`).
- `source ~/qnx800/qnxsdp-env.sh` before building target code.
- Target must have: sshd reachable, root login for tracing, `tracelogger`/`traceprinter` present, writable `/data` or `/tmp`. **VERIFY** all four on the chosen image; if the Quick Start image lacks any, build a custom image with `mkqnximage` options.
- Optional: Raspberry Pi 4 or 5 with the QNX Everywhere Quick Start image.

---

## 8. Non-functional requirements

- **Reproducibility:** `scripts/demo.sh` succeeds from a clean clone on a machine with the SDP and a running target. `tiktik check samples/sem-lock.ndjson -c tiktik.yaml` works with only Python installed.
- **Performance:** analyse a 5 s capture (~500k events) in under 5 s on a laptop. Report file under 5 MB (downsample lanes outside violation windows).
- **Reliability:** agent always stops tracing; host never hangs on a dead ssh connection (timeouts everywhere); clear error for every failure in `doctor`.
- **Honesty:** INCONCLUSIVE on dropped events; virtual-target banner; `docs/limitations.md` is candid.
- **Security:** MCP tools run only configured commands; no secrets logged; API key only from env.
- **Code quality:** C compiles with `-Wall -Wextra -Werror`; Python typed and linted; ≥ 80% coverage on `model`, `contracts`, `blame`.
- **Accessibility:** report readable without colour perception; CLI usable with `--no-color`.

---

## 9. Testing strategy

| Layer | Tests |
|---|---|
| Thread model | Synthetic event sequences → expected intervals; out-of-order and multi-CPU cases |
| Each contract type | Pass, fail, boundary (exactly at limit), selector matches nothing, missing end event |
| Blame | One synthetic scenario per classification; chain recursion; releaser-rule confidence |
| Golden | Real captures in `samples/` → expected verdicts and classifications; run in CI on every push |
| Agent (on target) | `tiktik doctor` self-test; capture of a trivial two-thread program with a known 10 ms block, assert measured 10 ms ± tolerance |
| End to end | `scripts/demo.sh` — each bug flag yields its expected classification; `none` passes; run 10 times in a row with zero flakes before recording the video |
| AI | Post-check rejects a fabricated thread name; `draft` output always schema-valid or an error |
| Clean-machine | Fresh clone on a second machine or fresh VM following only the README |

---

## 10. Milestones (Manila time)

Deadline maths: Dec 15, 2:00 pm EST = Dec 16, 3:00 am PHT. Plan to submit Dec 14.

| # | Dates | Goal | Exit criteria |
|---|---|---|---|
| **M0** | Nov 10–13 | Setup and de-risking | SDP installed; QEMU target boots; ssh as root works; hello-world built with `qcc` runs on target; manual `tracelogger` capture + `traceprinter` output inspected; **traceparser spike** emits 10 JSON lines on target; Discord joined and idea sanity-checked; repo created with LICENSE |
| **M1** | Nov 14–20 | Capture pipeline | `tiktik-agent capture` and `snapshot` produce valid NDJSON; host ingests it; thread-state timeline for a two-thread test program is correct; `tiktik doctor` works |
| **M2** | Nov 21–27 | Contracts and demo app | Five contract types evaluated with unit tests; `brake-by-wire` runs on target with all four bug modes; `tiktik run` prints verdicts; samples saved |
| **M3** | Nov 28–Dec 3 | Blame and report | All classifications working on real captures; deterministic explanation; HTML report with timeline and blame diagram; `tiktik check` works offline. **This is a complete P0 submission — tag `v0.9`.** |
| **M4** | Dec 4–8 | AI and agent loop | `explain`, `draft`, MCP server; agent-loop session reaches green three times in a row; resource manager `/dev/tiktik` |
| **M5** | Dec 9–11 | Polish and proof | README, docs, codelab published; JUnit output; clean-machine test; Raspberry Pi run if hardware available; 10 consecutive flake-free demo runs |
| **M6** | Dec 12–14 | Video and submission | Record, edit, upload (public); Devpost form complete; submit Dec 14; re-check links from a logged-out browser |
| Buffer | Dec 15 | Fixes only | No new features |

**Cut order if behind schedule:** P2 items → resource manager → Raspberry Pi → `draft` → JUnit. Never cut: blame chain, HTML report, the agent-loop demo, the video.

**Go/no-go at end of M0:** if neither traceparser-on-target nor traceprinter-text parsing yields usable thread-state and message events, stop and escalate in Discord before writing more code.

---

## 11. Risks and mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Trace event arguments differ from older documentation | Medium | M0 spike; document actual fields in `docs/events.md`; keep parsing isolated in one module |
| traceparser not linkable on target | Low–Medium | Fallback to host-side parsing of `traceprinter` text; same schema |
| Mutex ownership invisible for uncontended locks | High | Releaser rule + confidence levels (7.3) |
| QEMU timing noise causes flaky demo | Medium | Single CPU pinning; bug stalls sized 10× over limits; fixed version sized 5× under; 10-run soak before recording |
| Quick Start image lacks root ssh or tools | Medium | Custom `mkqnximage` image; document exact options in README |
| LLM output invents facts on camera | Medium | Post-check + deterministic fallback; record the agent loop several times and keep the cleanest real take |
| Scope creep | High | P0 tagged at M3; cut order fixed above |
| Someone ships a similar idea | Low–Medium | Differentiators: blame chain quality, honest verdict semantics, agent loop, polish, codelab |
| Licence/IP slip (SDP files in repo) | Low | `.gitignore` for images and SDP paths; pre-submit audit of the repo tree |

---

## 12. Submission assets

### 12.1 Devpost description (draft structure)

- **Inspiration** — timing bugs pass every test; a famous spacecraft was nearly lost to a priority inversion; today we still find them by reading timelines.
- **What it does** — three sentences + the CLI screenshot + the report screenshot.
- **How we built it** — on-target C agent using the instrumented kernel and trace APIs; Python analysis engine; MCP server. Include the architecture diagram.
- **Why QNX** — the tool is only meaningful on an OS with real timing guarantees; it uses QNX's own kernel instrumentation, message passing, pulses and resource managers.
- **Challenges** — ownership inference for uncontended mutexes; keeping AI grounded; QEMU honesty.
- **Accomplishments / What we learned / What's next** — contract inference from baselines, VS Code integration, upstreaming the codelab.
- **Try it in 60 seconds** — the `tiktik check samples/...` command that needs no QNX install.

### 12.2 "Evidence of QNX use" (README section — fill with real paths and line numbers)

| QNX 8.0 technology | Where | What it does |
|---|---|---|
| Instrumented kernel + `TraceEvent()` | `agent/src/capture.c` | Configures filters, starts/stops kernel tracing |
| traceparser library | `agent/src/parse.c` | Callbacks turn kernel events into NDJSON |
| User trace events (`trace_logf`) | `agent/include/tiktik.h` | Application marks for latency contracts |
| `/proc` + devctl | `agent/src/snapshot.c` | Thread names, priorities, states |
| Resource manager | `agent/src/resmgr.c` | `/dev/tiktik/{ctl,events,status}` |
| Pulses + timers | `agent/src/resmgr.c`, `examples/.../pedal_sensor.c` | Capture window end; periodic sampling |
| Synchronous message passing + priority inheritance | `examples/.../brake_ctrl.c` | Client/server control path |
| Fixed-priority channel flag (seeded bug) | `examples/.../diag_logger.c` | Demonstrates disabled inheritance |
| `qcc` toolchain, SDP 8.0 | `agent/Makefile`, `examples/.../Makefile` | Build for x86_64 and aarch64le |
| Sample output | `samples/*.ndjson`, `docs/img/*.png` | Real captures from a QNX 8.0 target |

Include a terminal screenshot showing `uname -a` on the target next to a Tiktik run.

### 12.3 Codelab (bonus prize)

**Title:** Catch your first priority inversion on QNX 8.0 in 15 minutes.

Outline: what priority inversion is → boot the QEMU target → build and run the buggy demo → run Tiktik and read the blame chain → look at the same moment in raw `traceprinter` output so the reader learns the kernel events → apply the one-line fix → re-run green → write your own contract. Follow the format of the existing QNX Codelabs. Teaches QNX concepts (message passing, inheritance, tracing) rather than only advertising the tool.

---

## 13. Demo video plan (target length 2:50, hard cap 2:59)

**Why it matters:** the rules allow judges to score from the description and video alone, and they need not watch past 3:00. The video is the product for most judges. Budget two full days for it.

### 13.1 Rules to respect

- Under 3 minutes; public on YouTube; link works logged-out.
- Must show the project **running on the device it was built for**: the host terminal and a real QNX 8.0 target (QEMU console visible; Raspberry Pi on camera if available).
- No copyrighted music. Use no music, self-made audio, or a track whose licence clearly permits this use (keep the licence proof).
- No third-party trademarks: hide browser bookmarks, desktop icons, taskbar, editor and website logos; say "an AI coding agent", not a brand name; no space-agency footage or logos; no car-brand imagery.
- English narration, with burned-in English captions.

### 13.2 Production notes

- Record at 1920×1080, 60 fps for screen; terminal font ≥ 20 pt; dark theme; one clean terminal profile used throughout.
- Narration: your own voice, recorded separately in a quiet room, then laid over the footage. Speak slower than feels natural. ~380 words total.
- Every on-screen run is real. Speed-ups are allowed but must show a "×8" style label and a running clock.
- First 10 seconds decide whether a judge leans in. Last 10 seconds are what they remember when scoring.
- Thumbnail: the red ✗ line and the blame-chain diagram, with the words "Unit tests for deadlines".

### 13.3 Shot-by-shot script

| Time | Visual | Narration |
|---|---|---|
| **0:00–0:10** Hook | Black screen. Text types in: "1997. A spacecraft on Mars keeps rebooting." Then: "The cause: a high-priority task, waiting on a low-priority one." Simple self-made animation of three bars: high waiting, medium running, low stuck. | "In 1997, a spacecraft on Mars kept resetting itself. The cause was one high-priority task stuck waiting behind a low-priority one. A priority inversion." |
| **0:10–0:25** Problem | Split screen: left, a test suite all green; right, a timeline with a visible gap in the control thread. Text: "Every test passed." | "Almost thirty years later, timing bugs still pass every functional test. We find them late, on hardware, by scrolling through timelines. In a car or a ventilator, a missed deadline is a safety problem." |
| **0:25–0:38** Reveal | Title card: "Tiktik — timing contracts for QNX 8.0". Cut to `tiktik.yaml`, highlight the `brake-latency` contract (3 lines). | "This is Tiktik. Unit tests for real-time behaviour on QNX 8.0. You write a deadline as a contract: the brake command must leave within two milliseconds of the pedal sample." |
| **0:38–0:50** It is real QNX | QEMU console booting QNX; `uname -a` showing QNX 8.0. If available: 3-second shot of a Raspberry Pi running the same target. Then the four demo processes listed with priorities. | "Here is a QNX 8.0 target running a small brake-by-wire system: a sensor, a controller, telemetry, and a logger, talking over QNX message passing." |
| **0:50–1:15** Fail | Type `tiktik run`. Real output scrolls: two ✓, two ✗. Hold on the explanation block. Zoom slowly on "waited 31.2 ms … semaphore held by diag_logger". | "One command deploys, captures a kernel trace, and checks every contract. Two fail. And Tiktik does not just say *that* it failed. It says why: the controller waited thirty-one milliseconds on a semaphore held by the logger, while telemetry kept the logger off the CPU." |
| **1:15–1:35** Report | Open the HTML report. Blame-chain diagram animates in; pan across the timeline lanes; hover an event to show raw kernel event evidence. | "The report shows the blame chain and the exact kernel events behind it. Every claim is backed by the trace from QNX's instrumented kernel. Nothing is guessed." |
| **1:35–2:10** Agent loop | Terminal with an AI coding agent. Prompt on screen: "Make the timing contracts pass." Sped up ×8 with clock: agent calls `tiktik_run`, `tiktik_get_blame`; a diff appears — semaphore replaced by a mutex (3 lines); rebuild; `tiktik_run` again; four ✓. Return to normal speed on the final green output. | "Because Tiktik speaks the Model Context Protocol, an AI coding agent can use it too. I ask it to make the contracts pass. It runs them on the target, reads the blame chain, replaces the semaphore with a mutex, which inherits priority on QNX, redeploys, and re-runs. Green. The agent did not guess that its fix worked. It measured it." |
| **2:10–2:30** Under the hood | Architecture diagram builds in three steps. Callouts appear: "TraceEvent()", "traceparser", "resource manager /dev/tiktik", "pulses", "message passing". Brief shot of `cat /dev/tiktik/status` on the target. | "Under the hood, a small C agent on the target controls kernel tracing, parses events, and exposes itself as a QNX resource manager. The analysis engine on the host rebuilds every thread's state and evaluates the contracts." |
| **2:30–2:45** Impact | Three lines appear one by one: "Timing requirements → regression tests", "Evidence for safety reviews", "Works on QEMU and Raspberry Pi with the free QNX licence". Quick flash of JUnit output and the codelab page. | "Tiktik turns timing requirements into regression tests, and gives teams evidence for safety reviews. It is open source, and it comes with a codelab so anyone with the free QNX licence can catch their first priority inversion in fifteen minutes." |
| **2:45–2:52** Close | Title card: "Tiktik. Deadlines, tested." Repo URL. Fade. | "Tiktik. Deadlines, tested." |

### 13.4 Video checklist before upload

- [ ] Total length ≤ 2:59 after export.
- [ ] QNX 8.0 visibly on screen (`uname -a`).
- [ ] Every command shown was actually run; sped-up segments labelled.
- [ ] No logos, bookmarks, usernames, IP addresses of personal networks, or API keys visible.
- [ ] Captions burned in and proofread.
- [ ] Audio levels even; no music or licensed-safe music only.
- [ ] Watched once on a phone: text still readable.
- [ ] Shown to one person who does not know QNX: can they say what it does after one viewing?
- [ ] YouTube visibility = Public; link tested logged-out.

---

## 14. Working agreement for the coding agent (Claude Code)

Read this section before writing any code.

1. **Build in milestone order (section 10).** Do not start a milestone until the previous exit criteria are met and committed.
2. **M0 is investigation, not implementation.** Produce `docs/m0-findings.md` answering every **VERIFY** item in this PRD with the command run and the observed output from the actual QNX 8.0 target. If a finding contradicts this PRD, the finding wins — update the PRD and say what changed.
3. **Never guess a QNX API.** Check signatures, flags and event fields against the QNX SDP 8.0 documentation (C Library Reference, System Analysis Toolkit User's Guide, System Architecture guide) or the headers under `$QNX_TARGET`. QNX 8.0 differs from 7.x in places; do not rely on memory of older releases.
4. **Never commit QNX SDP content** (headers, libraries, binaries, images). Never copy QNX sample code verbatim into the repo; write original code.
5. **Target code is C11**, built with `qcc`, warnings as errors. Keep the agent small and readable — judges will read it.
6. **Parsing lives in one place.** Only `agent/src/parse.c` (or the host fallback parser) knows raw kernel event layouts. Everything else consumes the normalized schema.
7. **Tests first for `model`, `contracts`, `blame`.** Add a synthetic test for every bug fixed.
8. **No silent passes.** Ambiguity, dropped events, or unmatched selectors produce ERROR or INCONCLUSIVE.
9. **AI features are optional paths.** The tool must be fully usable with no network and no key.
10. **Commit small and often** with clear messages; the commit history is evidence the work was done during the submission period.
11. **When blocked on target behaviour for more than an hour,** write the question down with the exact command and output so it can be asked in the QNX Discord.
12. **Keep `README.md` and section 12.2 current** as files are created; fill in real paths and line numbers.

### First session prompt (paste into the coding agent)

> Read `PRD-Tiktik.md` fully. We are at Milestone 0. Do not write product code yet. Help me: (1) verify my host environment and QNX SDP 8.0 install, (2) boot the QEMU target and get root ssh working, (3) build and run a hello-world with `qcc`, (4) capture a 2-second kernel trace of a two-thread test program and inspect it with `traceprinter`, (5) write a minimal on-target spike that uses the traceparser library to print thread-state events as JSON lines. Record every command and result in `docs/m0-findings.md`, and list any place where reality differs from the PRD.

---

## 15. Open questions (resolve in M0)

1. Does the chosen QEMU image allow root ssh and include `tracelogger` and `traceprinter`? If not, which `mkqnximage` options add them?
2. Is the traceparser library available for linking on the target architecture in SDP 8.0, and does it handle wide-mode events?
3. Which event fields identify the sync object and the message receive id in fast vs wide mode?
4. What is the correct QNX 8.0 call for pinning a thread to one CPU?
5. Is a Raspberry Pi 4 or 5 available for the video? If yes, schedule the Pi run in M5.
6. Which LLM provider and key will be used for the P1 features and the agent-loop recording?
7. Final product name — keep "Tiktik" or rename before the repo goes public?

---

## 16. Reference links

- Hackathon overview: https://qnx.devpost.com/
- Rules: https://qnx.devpost.com/rules
- Resources: https://qnx.devpost.com/resources
- QNX Everywhere (free licence): https://qnx.software/en/developers/get-started/qnx-everywhere
- QNX SDP 8.0 documentation: https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html
- System Analysis Toolkit guide (tracing): https://www.qnx.com/developers/docs/8.0/com.qnx.doc.sat/topic/tutorial-intro.html
- `TraceEvent()` reference: https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/traceevent.html
- traceparser library: https://qnx.com/developers/docs/8.0/com.qnx.doc.sat/topic/datainterpretation_traceparser_library.html
- Priority inheritance and messages: https://qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html
- `mkqnximage`: https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/m/mkqnximage.html
- QNX Everywhere docs (QEMU and Raspberry Pi images): https://www.qnx.com/developers/docs/qnxeverywhere/index.html
- QNX Toolkit for VS Code: https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxtoolkit.user_guide/topic/quickstart_guide.html
- QNX Codelabs (format model): https://qnx.github.io/codelabs/
- QNX sample projects: https://gitlab.com/qnx/projects
- QNX Discord: https://discord.gg/Jj4EkkrFTT
