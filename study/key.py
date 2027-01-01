"""Settles the answer key. Takes the model's first pass and the reader's list, keeps every entry both
agree on, and checks each disputed one against the page's own text, counting how often the words
really stand there. What the count cannot settle is printed for a person, whose verdicts are below."""
import json, pathlib, re, subprocess, sys
ROOT = pathlib.Path("../mycroft-ref")   # the reports, kept out of the repository
SETS = {"dev": ("reports", "geo", "labels-dev"), "sealed 1": ("heldout", "geo-held", "labels-held"), "sealed 2": ("sealed2", "geo-sealed2", "labels-sealed2")}
SKIP = set(json.loads((ROOT / "skip.json").read_text()))   # two invented samples, two excerpts
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
BOILER = re.compile(r"^(?:testing|thetest)ofthecontrolactivitydisclosedthat")
def same(a, b):
    a, b = sorted((BOILER.sub("", norm(a)), BOILER.sub("", norm(b))), key=len)
    if not a: return False
    if a[:45] in b: return True
    grams = lambda s: {s[i:i + 12] for i in range(max(1, len(s) - 11))}
    return len(grams(a) & grams(b)) >= 0.8 * len(grams(a))
# decided with the page open: (report, page, start of the text) -> keep or drop, with the reason
VERDICTS = json.loads(pathlib.Path(ROOT / "verdicts.json").read_text()) if (ROOT / "verdicts.json").exists() else {}
key, open_ = {}, []
for split, (pdfs, geo, lab) in SETS.items():
    for pdf in sorted((ROOT / pdfs).glob("*.pdf")):
        n = pdf.stem
        if n in SKIP: continue
        raw = [norm(t) for t in subprocess.run(["pdftotext", "-raw", str(pdf), "-"], capture_output=True, text=True).stdout.split("\f")]
        labels = []
        for f in sorted((ROOT / lab).glob(n + ".*.json")):
            if f.name.split(".")[0] != n: continue
            for x in json.loads(f.read_text())["items"]:
                if not any(abs(y["page"] - x["page"]) <= 1 and y["control"] == x["control"] and same(y["result"], x["result"]) for y in labels): labels.append(x)
        read = [x for x in json.loads((ROOT / "reader.json").read_text())[n]["results"] if x["kind"] != "clean"]
        used, items = set(), []
        for x in labels:
            k = next((i for i, y in enumerate(read) if i not in used and abs(y["page"] - x["page"]) <= 1 and same(y["text"], x["result"])), None)
            if k is not None:
                used.add(k); y = read[k]; items.append({"page": y["page"], "control": y["control"] or y["criterion"], "kind": x["kind"], "text": x["result"], "by": "both"})
                if x["kind"] != y["kind"]: open_.append((n, x["page"], "KIND", x["kind"], y["kind"], x["result"][:200]))
            else: items.append({"page": x["page"], "control": x["control"], "kind": x["kind"], "text": x["result"], "by": "label"})
        for i, y in enumerate(read):
            if i not in used: items.append({"page": y["page"], "control": y["control"] or y["criterion"], "kind": y["kind"], "text": y["text"], "by": "reader"})
        out = []
        for it in items:
            v = VERDICTS.get(f"{n}|{it['page']}|{norm(it['text'])[:24]}|{it['by']}")
            if v: 
                if v["keep"]: out.append({**it, "kind": v.get("kind", it["kind"])})
                continue
            if it["by"] == "both": out.append(it); continue
            want = norm(it["text"])[:110]; here = sum(t.count(want) for t in raw[max(0, it["page"] - 1):it["page"]])
            mine = sum(1 for o in items if o["page"] == it["page"] and norm(o["text"])[:110] == norm(it["text"])[:110])
            if it["by"] == "reader" and here >= mine > 0 and len(want) > 15: out.append(it)
            else: open_.append((n, it["page"], it["by"], it["control"], f"on page {here}x, listed {mine}x", it["text"][:200]))
        key[n] = {"split": split, "items": out}
(ROOT / "key.json").write_text(json.dumps(key, indent=1))
for o in open_: print(*o, sep=" | ")
print(len(key), "reports", sum(len(k["items"]) for k in key.values()), "entries;", len(open_), "open")
