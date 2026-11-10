"""Output renderers: self-contained HTML, JUnit XML."""

from __future__ import annotations

import json
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

_TEMPLATE = Path(__file__).parent / "templates" / "report.html"


def render_html(result: dict) -> str:
    payload = json.dumps(result, separators=(",", ":")).replace("</", "<\\/")
    return _TEMPLATE.read_text(encoding="utf-8").replace("__TIKTIK_DATA__", payload)


def render_junit(result: dict) -> str:
    cs = result["contracts"]
    fails = sum(c["status"] == "FAIL" for c in cs)
    errors = sum(c["status"] in ("ERROR", "INCONCLUSIVE") for c in cs)
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           f'<testsuite name="tiktik" tests="{len(cs)}" failures="{fails}" errors="{errors}">']
    for c in cs:
        out.append(f'  <testcase classname={quoteattr("tiktik." + c["type"])} name={quoteattr(c["id"])}>')
        if c["status"] == "FAIL":
            text = "\n\n".join(v["explanation"] or v["note"] for v in c["violations"])
            msg = f'{c["measured"]} (limit {c["limit"]})'
            out.append(f"    <failure message={quoteattr(msg)}>{escape(text)}</failure>")
        elif c["status"] in ("ERROR", "INCONCLUSIVE"):
            out.append(f'    <error message={quoteattr(c["error"])}/>')
        out.append("  </testcase>")
    out.append("</testsuite>")
    return "\n".join(out) + "\n"
