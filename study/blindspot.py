"""Looks for findings that neither the model nor the reader listed: wording of a finding, or a count
of clean results, that the page's own text has more often than the key and the reader do."""
import json, pathlib, re, subprocess
ROOT = pathlib.Path("../mycroft-ref"); key = json.loads((ROOT / "key.json").read_text()); read = json.loads((ROOT / "reader.json").read_text())
FIND = re.compile(r"(?i)control activity disclosed|(?<!no )(?<!no relevant )\bexceptions? (?:was |were |is )?noted|(?<!no )\bdeviations? noted|not tested|no testing|unable to test|did not operate|not applicable")
CLEAN = re.compile(r"(?i)\bno (?:relevant )?(?:exceptions?|deviations?) (?:were )?noted")
for n, k in key.items():
    pdf = next(p for d in ("reports", "heldout", "sealed2") if (p := ROOT / d / f"{n}.pdf").exists())
    raw = [re.sub(r"\s+", " ", t) for t in subprocess.run(["pdftotext", "-raw", str(pdf), "-"], capture_output=True, text=True).stdout.split("\f")]
    r = read[n]; tp = set(r["tablePages"]); c = sum(len(CLEAN.findall(raw[p - 1])) for p in tp); mine = sum(1 for x in r["results"] if x["kind"] == "clean")
    line = []
    for p in tp:
        have = [i for i in k["items"] if abs(i["page"] - p) <= 1]; f = [raw[p - 1][max(0, m.start() - 50):m.end() + 60] for m in FIND.finditer(raw[p - 1])]
        if f and not have: line.append((p, f[0]))
    out = [i + 1 for i, t in enumerate(raw) if i + 1 not in tp and CLEAN.search(t)]
    print(f"{n:24} clean in text {c:4} reader {mine:4} {'' if c == mine else '<<<'}  clean wording outside tables: {out[:8]}")
    for p, f in line: print("      p", p, f)
