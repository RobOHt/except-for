"""Compares today's reader with the settled key, entry by entry. The key is not touched."""
import json, pathlib, re
ROOT = pathlib.Path("../mycroft-ref"); key = json.loads((ROOT / "key.json").read_text()); read = json.loads((ROOT / "reader.json").read_text()); flat = lambda s: re.sub(r"[^a-z0-9]", "", s.lower()); bad = 0
for n, v in key.items():
    R = [r for r in read[n]["results"]]; used = set()
    for k in v["items"]:
        i = next((i for i, r in enumerate(R) if i not in used and abs(r["page"] - k["page"]) <= 1 and (flat(r["text"]) == flat(k["text"]) or len(flat(k["text"])) > 24 and len(flat(r["text"])) > 24 and (flat(k["text"])[:110] in flat(r["text"]) or flat(r["text"])[:110] in flat(k["text"])))), None)
        if i is None: bad += 1; print("LOST ", n, k["page"], k["control"], k["kind"], k["text"][:120]); continue
        used.add(i); r = R[i]
        if r["kind"] != k["kind"]: bad += 1; print("KIND ", n, k["page"], k["kind"], "->", r["kind"], k["text"][:150])
        c = r["control"] or r["criterion"]
        if c != k["control"]: print("  id ", n, k["page"], k["control"], "->", c)
    for i, r in enumerate(R):
        if i not in used and r["kind"] != "clean": bad += 1; print("EXTRA", n, r["page"], r["control"], r["kind"], r["text"][:120])
print(bad, "differences")
