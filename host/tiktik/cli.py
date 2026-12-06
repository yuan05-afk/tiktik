"""Command-line interface."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Optional

import typer
from pydantic import ValidationError
from rich.console import Console
from rich.markup import escape as esc

from . import __version__, sim
from .config import Config, json_schema, load_config
from .engine import analyse
from .model import read_records
from .report import render_html, render_junit
from .units import fmt_ns, parse_duration

app = typer.Typer(add_completion=False, no_args_is_help=True,
                  help="Tiktik: timing contracts for QNX 8.0. Unit tests for deadlines.")
console = Console(highlight=False)

EXIT = {"PASS": 0, "FAIL": 1, "ERROR": 2, "INCONCLUSIVE": 2}
_STYLE = {"PASS": ("✓", "green"), "FAIL": ("✗", "red"), "ERROR": ("!", "yellow"), "INCONCLUSIVE": ("?", "yellow")}

ConfigOpt = typer.Option("tiktik.yaml", "--config", "-c", help="Contract file.")
ReportOpt = typer.Option(None, "--report", help="Write a self-contained HTML report here.")
JsonOpt = typer.Option(None, "--json", help="Write the machine-readable result here.")
JunitOpt = typer.Option(None, "--junit", help="Write JUnit XML here.")


def _load(path: Path) -> Config:
    try:
        return load_config(path)
    except FileNotFoundError:
        console.print(f"[red]error:[/] no contract file at {path}. Run `tiktik init` to create one.")
    except ValidationError as exc:
        console.print(f"[red]error:[/] {path} is not valid:")
        for err in exc.errors():
            loc = ".".join(str(p) for p in err["loc"])
            console.print(f"  {esc(loc)}: {esc(err['msg'])}")
    except Exception as exc:  # yaml syntax errors and the like
        console.print(f"[red]error:[/] could not read {path}: {esc(str(exc))}")
    raise typer.Exit(2)


def _finish(result: dict, report: Optional[Path], json_out: Optional[Path], junit: Optional[Path]) -> None:
    _print(result)
    if json_out:
        json_out.write_text(json.dumps(result, indent=1), encoding="utf-8")
    if junit:
        junit.write_text(render_junit(result), encoding="utf-8")
    if report:
        report.write_text(render_html(result), encoding="utf-8")
        console.print(f"report: {report}")
    raise typer.Exit(EXIT[result["overall"]])


def _print(result: dict) -> None:
    m = result["meta"]
    kind = "simulated" if m["source"] == "simulator" else "virtual" if m["virtual"] else "hardware"
    console.print(f"[bold]tiktik[/] · target {m['target']} ({m['os']} {m['release']}, {m['machine']}, {kind}) · "
                  f"{fmt_ns(m['capture_ns'])} capture · {m['events']:,} events · {m['dropped']} dropped\n")
    width = max(len(c["id"]) for c in result["contracts"])
    for c in result["contracts"]:
        icon, colour = _STYLE[c["status"]]
        if c["status"] == "ERROR":
            detail = esc(c["error"])
        else:
            detail = f"{c['measured']:<22} limit {c['limit']}"
            if c["status"] == "FAIL":
                detail += f"   ({c['n_violations']} of {c['samples']} samples)"
            elif c["status"] == "INCONCLUSIVE":
                detail += f"   {esc(c['error'])}"
        console.print(f" [{colour}]{icon}[/] {c['id']:<{width}}  {detail}")
    console.print()
    causes: dict[tuple, list] = {}
    for c in result["contracts"]:
        if c["status"] != "FAIL" or not c["violations"]:
            continue
        v = c["violations"][0]
        b = v["blame"]
        root = (b["classification"], b["chain"][-1]["holder"] if b["chain"] else None,
                b["interference"][0]["thread"] if b["interference"] else None) if b else (c["id"],)
        causes.setdefault(root, []).append((c, v))
    for group in causes.values():
        c, v = group[0]
        title = v["blame"]["classification"].replace("_", " ") if v["blame"] else "limit exceeded"
        console.print(f"[red]✗[/] [bold]{c['id']}[/] — {title}")
        if v["explanation"]:
            console.print(f"  {esc(v['explanation'])}")
        if len(group) > 1:
            console.print(f"  [dim]Same root cause: {', '.join(g[0]['id'] for g in group[1:])}[/]")
        console.print()
    counts = {s: sum(c["status"] == s for c in result["contracts"]) for s in _STYLE}
    summary = ", ".join(f"{n} {s.lower()}" for s, n in counts.items() if n)
    if m["virtual"]:
        summary += " · durations are indicative on a virtual target"
    console.print(summary)


@app.command()
def check(capture: Path = typer.Argument(..., help="Saved capture (.ndjson or .ndjson.gz)."),
          config: Path = ConfigOpt, report: Optional[Path] = ReportOpt,
          json_out: Optional[Path] = JsonOpt, junit: Optional[Path] = JunitOpt) -> None:
    """Check a saved capture against the contracts. Needs no target and no QNX install."""
    cfg = _load(config)
    try:
        result = analyse(read_records(capture), cfg, source=str(capture))
    except (OSError, ValueError) as exc:
        console.print(f"[red]error:[/] {esc(str(exc))}")
        raise typer.Exit(2)
    _finish(result, report, json_out, junit)


@app.command()
def run(config: Path = ConfigOpt, report: Optional[Path] = typer.Option(Path("tiktik-report.html"), "--report"),
        json_out: Optional[Path] = JsonOpt, junit: Optional[Path] = JunitOpt,
        keep: Optional[Path] = typer.Option(None, "--keep", help="Save the raw capture here."),
        bug: Optional[str] = typer.Option(None, "--bug", help="Demo only: sets TIKTIK_BUG for the workload.")) -> None:
    """Deploy, run the workload on the target, capture a kernel trace, and check the contracts."""
    from .runner import RunError, run_on_target

    cfg = _load(config)
    capture_path = keep or Path(tempfile.mkstemp(suffix=".ndjson")[1])
    try:
        result = run_on_target(cfg, capture_path, bug=bug, log=console.print)
    except RunError as exc:
        console.print(f"[red]error:[/] {esc(str(exc))}")
        raise typer.Exit(2)
    _finish(result, report, json_out, junit)


@app.command()
def doctor(config: Path = ConfigOpt) -> None:
    """Check that the host and target are ready."""
    from .runner import doctor_checks

    ok = True
    for passed, what, hint in doctor_checks(_load(config)):
        ok &= passed
        console.print(f" [{'green' if passed else 'red'}]{'✓' if passed else '✗'}[/] {esc(what)}"
                      + (f"\n     → {esc(hint)}" if hint and not passed else ""))
    raise typer.Exit(0 if ok else 2)


def _result_from(path: Path, config: Path) -> dict:
    """A saved result (--json) or a capture to analyse now."""
    if path.suffix == ".json":
        return json.loads(path.read_text(encoding="utf-8"))
    cfg = _load(config)
    try:
        return analyse(read_records(path), cfg, source=str(path))
    except (OSError, ValueError) as exc:
        console.print(f"[red]error:[/] {esc(str(exc))}")
        raise typer.Exit(2)


@app.command()
def explain(source: Path = typer.Argument(..., help="Capture (.ndjson[.gz]) or result JSON from --json."),
            config: Path = ConfigOpt,
            contract: Optional[str] = typer.Option(None, "--contract", help="Only this contract."),
            json_out: Optional[Path] = JsonOpt) -> None:
    """Explain each failure in plain language. Uses a language model when a key is set; every
    thread and number it writes is checked against the trace, otherwise the deterministic
    explanation is shown."""
    from .ai import get_llm
    from .explain import explain_result

    result = _result_from(source, config)
    llm, why_off = get_llm()
    items = explain_result(result, llm, why_off, only=contract)
    if not items:
        console.print("[green]Nothing to explain:[/] no contract failed." if not contract
                      else f"[red]error:[/] contract '{contract}' did not fail or does not exist")
        raise typer.Exit(0 if not contract else 2)
    for e in items:
        console.print(f"[red]✗[/] [bold]{', '.join(e.contract_ids)}[/] — {e.classification.replace('_', ' ')}")
        if e.ai:
            console.print(f"  [bold]{esc(e.ai['headline'])}[/]")
            for label, key in (("What happened", "what_happened"), ("Why", "why"), ("Fix", "fix"),
                               ("Verify", "verify")):
                console.print(f"  [cyan]{label}:[/] {esc(e.ai[key])}")
            console.print(f"  [dim]Written by {e.model} from the trace evidence; every thread and number "
                          "above was checked against the capture. The verdict itself is rule-based.[/]")
        else:
            console.print(f"  {esc(e.deterministic)}")
            if e.notice:
                console.print(f"  [dim]{esc(e.notice)}[/]")
        console.print()
    if json_out:
        json_out.write_text(json.dumps([e.__dict__ for e in items], indent=1, ensure_ascii=False), encoding="utf-8")


@app.command()
def draft(requirement: str = typer.Argument(..., help='e.g. "the brake command must follow each pedal sample within 2 ms"'),
          capture: Optional[Path] = typer.Option(None, "--capture", help="A capture to take thread and mark names from, and to test the contract on."),
          config: Path = ConfigOpt,
          append: bool = typer.Option(False, "--append", help="Add the contract to the contract file.")) -> None:
    """Draft a contract from a requirement in English. The model proposes; Tiktik validates the
    contract and runs it on the capture before showing it."""
    from .ai import get_llm
    from .draft import append_to_file, capture_summary, draft_contract
    from .model import Model

    existing = _load(config) if config.exists() else None
    model = None
    if capture:
        try:
            model = Model.build(read_records(capture))
        except (OSError, ValueError) as exc:
            console.print(f"[red]error:[/] {esc(str(exc))}")
            raise typer.Exit(2)
    llm, why_off = get_llm()
    if llm is None:
        console.print(f"[yellow]draft needs a language model:[/] {esc(why_off)}.")
        if model is not None:
            s = capture_summary(model)
            console.print("Names you can use in a contract written by hand:")
            console.print("  threads: " + esc(", ".join(t["thread"] for t in s["threads"])))
            console.print("  marks:   " + (esc(", ".join(m["name"] for m in s["marks"])) or "none"))
        console.print("Contract reference: tiktik schema, or docs in README.md.")
        raise typer.Exit(2)
    d = draft_contract(requirement, llm, model, existing)
    if not d.ok:
        console.print(f"[red]error:[/] no usable contract after {d.attempts} attempt(s): {esc(d.error)}")
        if d.yaml_text:
            console.print(f"[dim]last proposal:[/]\n{esc(d.yaml_text)}")
        raise typer.Exit(2)
    console.print(esc(d.yaml_text))
    for a in d.assumptions:
        console.print(f"  [dim]assumption: {esc(a)}[/]")
    if d.verdict:
        icon, colour = _STYLE[d.verdict["status"]]
        console.print(f" [{colour}]{icon}[/] on {capture}: {d.verdict['measured']}, limit {d.verdict['limit']}"
                      + (f" ({d.verdict['violations']} of {d.verdict['samples']} samples fail)"
                         if d.verdict["violations"] else ""))
    console.print(f"[dim]Drafted by {d.model}; validated by Tiktik"
                  + (" and run on the capture." if d.verdict else ". Give --capture to test it on real data.") + "[/]")
    if append:
        try:
            append_to_file(config, d.contract)
        except Exception as exc:
            console.print(f"[red]error:[/] could not add it to {config}: {esc(str(exc))}")
            raise typer.Exit(2)
        console.print(f"added to {config}")


@app.command()
def mcp() -> None:
    """Run the MCP server on stdio, so a coding agent can run and inspect contracts."""
    try:
        from .mcp_server import main
    except ImportError:
        console.print("[red]error:[/] the MCP server needs the mcp package: " + esc("pip install -e 'host[mcp]'"))
        raise typer.Exit(2)

    main()


@app.command()
def simulate(out: Path = typer.Option(..., "--out", "-o", help="Where to write the capture."),
             bug: str = typer.Option("none", help=f"One of: {', '.join(sim.BUGS)}."),
             duration: str = typer.Option("5s"), seed: int = 7) -> None:
    """Write a SIMULATED capture of the brake-by-wire demo. Not QNX; for trying the tool and for tests."""
    try:
        records = sim.brake_by_wire(bug, parse_duration(duration), seed)
    except ValueError as exc:
        console.print(f"[red]error:[/] {esc(str(exc))}")
        raise typer.Exit(2)
    sim.write_ndjson(records, out)
    console.print(f"wrote {len(records):,} records to {out} (simulated, not from a QNX target)")


@app.command()
def report(result: Path = typer.Argument(..., help="Result JSON written by --json."),
           out: Path = typer.Option(Path("tiktik-report.html"), "--out", "-o")) -> None:
    """Regenerate the HTML report from a saved result."""
    out.write_text(render_html(json.loads(result.read_text(encoding="utf-8"))), encoding="utf-8")
    console.print(f"report: {out}")


@app.command()
def init(force: bool = typer.Option(False, "--force")) -> None:
    """Create a starter tiktik.yaml in the current directory."""
    dst = Path("tiktik.yaml")
    if dst.exists() and not force:
        console.print("[red]error:[/] tiktik.yaml already exists (use --force to overwrite)")
        raise typer.Exit(2)
    dst.write_text((Path(__file__).parent / "templates" / "tiktik.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    console.print("created tiktik.yaml")


@app.command()
def schema() -> None:
    """Print the JSON Schema for tiktik.yaml."""
    print(json.dumps(json_schema(), indent=2))


@app.command()
def version() -> None:
    """Print the version."""
    print(__version__)


if __name__ == "__main__":
    app()
