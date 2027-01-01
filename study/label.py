"""First pass of the answer key: a model reads every page of every report and lists each test result
that is not a plain "nothing found". It sees text from pdftotext, not the output of the reader, and
it is never told what the reader found. A person settles the differences afterwards (study/key.py)."""
import concurrent.futures as cf, json, os, pathlib, re, subprocess, sys, tempfile
SRC, OUT, STEP = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), 6
OUT.mkdir(parents=True, exist_ok=True)
SCHEMA = {"type": "object", "properties": {"clean": {"type": "integer"}, "items": {"type": "array", "items": {"type": "object", "properties": {
    "page": {"type": "integer"}, "control": {"type": "string"}, "kind": {"type": "string", "enum": ["exception", "no-evidence", "not-tested"]}, "result": {"type": "string"}},
    "required": ["page", "control", "kind", "result"]}}}, "required": ["clean", "items"]}
SYSTEM = """You read pages of a SOC 2 or SOC 1 audit report. Pages are marked [[PAGE n]]. Somewhere in the report there are tables with the auditor's tests of controls and a column of test results.
List every entry of the RESULTS column that is anything other than a plain statement that nothing was found ("No exceptions noted.", "No deviations noted." and the like). Copy the result word for word, in full, even if it runs over the page break.
kind: "exception" if the auditor found that something was not done or went wrong, in whatever words, including a bare cross reference to another failed test; "no-evidence" if the auditor could not test because the organization did not provide or keep the evidence; "not-tested" if it was not tested for an innocent reason (nothing happened in the period, not applicable, handled by a subservice organization).
Give the control number of the row, or the criterion if rows have no number. One entry per result cell, also when the same words appear again on another row.
Only the results column counts. Ignore descriptions of controls, the descriptions of tests, tables of contents, the system description, the opinion, and management's own responses after the tests.
"clean" is the number of results on these pages that say nothing was found. If there is no results table on these pages, return 0 and an empty list."""
ENV = {k: v for k, v in os.environ.items() if not re.match(r"CLAUDE|ANTHROPIC|AWS", k)}

def ask(job):
    name, a, b, text = job
    f = OUT / f"{name}.{a:03d}.json"
    if f.exists(): return 0
    with tempfile.TemporaryDirectory(dir="/private/tmp") as d:
        sysf = pathlib.Path(d, "s.txt"); sysf.write_text(SYSTEM)
        for _ in range(3):
            r = subprocess.run(["claude", "-p", "--model", "claude-sonnet-5-6", "--system-prompt-file", str(sysf), "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--output-format", "json", "--json-schema", json.dumps(SCHEMA)], input=text, capture_output=True, text=True, cwd=d, env=ENV, timeout=400)
            try:
                o = json.loads(r.stdout); res = o["structured_output"]
                f.write_text(json.dumps({"from": a, "to": b, **res}, indent=1)); return o.get("total_cost_usd", 0)
            except Exception: err = (r.stdout + r.stderr)[-300:]
    print("FAILED", name, a, err); return 0

jobs = []
for pdf in sorted(SRC.glob("*.pdf")):
    if open(pdf, "rb").read(4) != b"%PDF": continue
    pages = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True).stdout.split("\f")[:-1]
    pages = [re.sub(r" {3,}", "   ", re.sub(r"\n\s*\n+", "\n", p)) for p in pages]
    # only stretches that mention a result at all; one page of overlap so nothing falls into a gap
    for a in range(0, len(pages), STEP):
        chunk = pages[a:a + STEP + 1]
        if not re.search(r"(?i)exception|deviation|not\s+tested|no\s+testing|disclosed|result", "\n".join(chunk)): continue
        jobs.append((pdf.stem, a + 1, a + len(chunk), "\n".join(f"[[PAGE {a + i + 1}]]\n{p}" for i, p in enumerate(chunk))))
print(len(jobs), "requests")
with cf.ThreadPoolExecutor(20) as ex: print("cost $%.2f" % sum(ex.map(ask, jobs)))
