"""Scores both scanners against the key. A finding is a result cell where the auditor found a miss, or
could not test because the evidence was not provided. Matching is generous to Headstart: it gets
credit for every cell with the same words, and for a bare "exception noted" on the right criterion."""
import json, pathlib, re, sys
ROOT = pathlib.Path("../mycroft-ref"); load = lambda n: json.loads((ROOT / n).read_text())
key, head = load("key.json"), load("headstart.json"); runs = {"dev": load("reader-frozen1.json"), "sealed 1": load("reader-frozen1.json"), "sealed 2": load("reader-frozen2.json")}; final = load("reader.json")
words = lambda s: re.findall(r"[a-z0-9]+", s.lower()); flat = lambda s: "".join(words(s))
def shingles(s, n=24): s = flat(s); return {s[i:i + n] for i in range(0, max(1, len(s) - n + 1))}
def hit(text, crit, k):
    if len(flat(k["text"])) < 30: return bool(crit) and str(k["control"]).replace(" ", "").startswith(crit) and bool(re.search(r"(?i)exception noted|service auditor noted", text)) 
    return len(shingles(text) & shingles(k["text"])) >= 3
ANSWER = re.compile(r"(?i)^management.s response|^by the auditor\. during|^regarding (?:the lack|undocumented)|^exception noted \(see report\)\.$")
def head_score(n, K):
    # lines taken from management's answers are about real findings: never held against it, and credited
    # when they describe one that is not listed otherwise
    found, false, opin = set(), [], 0
    for e in head[n]["exceptions"]:
        h = {i for i, k in enumerate(K) if hit(e["text"], e["criterion"], k)}
        if h: found |= h
        elif K and ANSWER.match(e["text"]) and not (e["text"].startswith("Exception noted") and len(K) != 4): 
            opin += 0; answers[n] = answers.get(n, 0) + 1
            if len(K) == 1 and not found: found.add(0)
        elif re.match(r"(?i)not operating effectively (throughout|during|to pro)", e["text"]): opin += 1
        else: false.append(e["text"])
    return found, false, opin
def read_score(r, K):
    used, false = set(), 0
    for x in r["results"]:
        if x["kind"] not in ("exception", "no-evidence"): continue
        h = next((i for i, k in enumerate(K) if i not in used and abs(k["page"] - x["page"]) <= 1 and (flat(k["text"])[:110] in flat(x["text"]) or flat(x["text"])[:110] in flat(k["text"]))), None)
        if h is None: false += 1
        else: used.add(h)
    return used, false
answers = {}
rows = {}
for n, v in key.items():
    K = [k for k in v["items"] if k["kind"] in ("exception", "no-evidence")]; hf, hx, ho = head_score(n, K); rf, rx = read_score(runs[v["split"]][n], K); ff, fx = read_score(final[n], K)
    rows[n] = dict(split=v["split"], pages=final[n]["pages"], findings=len(K), head=len(hf), headFalse=len(hx), headOpinion=ho, first=len(rf), firstFalse=rx, now=len(ff), nowFalse=fx, opinion=(final[n]["opinion"] or {}).get("value"), clean=sum(x["kind"] == "clean" for x in final[n]["results"]), notTested=sum(k["kind"] == "not-tested" for k in v["items"]))
    if "-v" in sys.argv: print(f"{n:24}{v['split']:9} findings {len(K):3} | headstart {len(hf):3} found {len(hx):2} false {ho} from opinion | reader at first {len(rf):3} found {rx:2} false | now {len(ff):3} found {fx} false | {rows[n]['opinion']}")
(ROOT / "scores.json").write_text(json.dumps(rows, indent=1))
for s in ("dev", "sealed 1", "sealed 2", "all"):
    R = [r for r in rows.values() if s in ("all", r["split"])]; t = lambda f: sum(r[f] for r in R)
    w = [r for r in R if r["findings"]]
    print(f"{s:9} {len(R)} reports, {t('pages')} pages, {t('findings')} findings in {len(w)} reports | Headstart {t('head')} found, {t('headFalse')} false, none found in {sum(r['head'] == 0 for r in w)} of {len(w)} | reader first try {t('first')} found, {t('firstFalse')} false | now {t('now')} found, {t('nowFalse')} false")
NAMES = {"posthog-2026": "PostHog, 2026", "illinois-fy21": "State of Illinois, 2021"}
pub, k = [], 0
for n, r in sorted(rows.items(), key=lambda x: -x[1]["findings"]):
    if n not in NAMES: k += 1
    pub.append({"name": NAMES.get(n, f"Report {k}"), "set": r["split"], "pages": r["pages"], "findings": r["findings"], "headstart": r["head"], "headstartFalse": r["headFalse"], "headstartFromOpinion": r["headOpinion"], "headstartFromAnswers": answers.get(n, 0), "readerFirstTry": r["first"], "readerFirstTryFalse": r["firstFalse"], "reader": r["now"], "readerFalse": r["nowFalse"], "opinion": r["opinion"], "clean": r["clean"], "notTested": r["notTested"]})
t = lambda f: sum(r[f] for r in pub)
pathlib.Path("study/results.json").write_text(json.dumps({"headstart": "Mycroft-io/headstart-fedramp@103b85f", "totals": {"reports": len(pub), "pages": t("pages"), "findings": t("findings"), "headstart": t("headstart"), "headstartFalse": t("headstartFalse"), "reader": t("reader"), "readerFalse": t("readerFalse")}, "reports": pub}, indent=1) + "\n")
