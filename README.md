# Except for

Reads a SOC 2 report for what the auditor actually found: the opinion, every failed test, and every test that never ran, each one marked on its page. The PDF is read in the browser and never leaves it.

**Live: https://roboht.github.io/except-for/** (open the State of Illinois example, or drop in [PostHog's report](https://posthog.com/security/soc2-report-2026.pdf), which they publish for anyone)

![A failed test from the State of Illinois' report, marked on its page](docs/uat/wide-4-finding.png)

## Why

Mycroft's [Headstart 20x](https://github.com/Mycroft-io/headstart-fedramp) reads a SOC 2 report and shows how far it gets a company toward FedRAMP 20x. Its README says it was tested on fictional samples only. I ran it, unchanged, on 37 real reports that are public on the web.

| | Headstart 1.3.0 | This reader |
|---|---|---|
| Failed tests listed, of 103 | 26 | 103 |
| Listed lines that are not about a failed test | 44 | 0 |
| Reports with failed tests where it listed none of them | 8 of 15 | 0 |
| Right scope (security, availability, ...) | 19 of 37 | 37 |
| Qualified opinions reported | not read | 4 of 4, one after a fix |

The right-hand column is the reader after I fixed what these reports taught me. The fair test is the first try on reports it had not seen:

- **First sealed set, 14 reports:** 18 of 18 failed tests found, 148 false alarms, nearly all on three table layouts it had never met. 16 of the 18 are in one report, by an auditor whose layout I already knew from the 16 reports I worked on.
- **Second sealed set, 7 reports:** 10 of 10 found, 9 false alarms, all in one report.


After that, a separate AI agent, told only to break it, attacked the reader with made up reports and found layouts where it missed failed tests in silence, and rows with the wrong control number. Those cases are now in `test/`, and the page names every control it found no result for. I then tried it on two more unseen reports. Neither had a failed test. One was read without a false alarm, the other gave 16, all from one sentence I had not met. These two are not in the table.

The tags `frozen-1`, `frozen-2` and `frozen-3` are the code as it was before I looked at each set.

Of the 77 failed tests Headstart did not list, 67 are a matter of wording. The other ten are in one report that does say "Exceptions noted", but pdf.js returns it in pieces ("Exception s   noted") and `src/pdftext.js` joins the pieces with spaces, so the search fails. Joining them by position, as `reader/layout.js` does, fixes that.

Besides the 44 lines, Headstart lists 10 sentences from qualified opinions and 6 lines from management's answers. They are about real findings, so they are not held against it.

Headstart also has an optional step that runs Google's Gemma model in the browser. I ran that on five of the reports, four of them ones where the scanner alone had found nothing. It found 6 of their 11 different findings, where the scanner alone found 1, and listed about 60 lines where nothing was wrong. It also led me to an opinion this reader had got wrong: a report with a section "Basis for Qualified Opinion" whose opinion sentence leaves out the words "except for". The reader now reports the contradiction.

## How it works

Headstart searches the text for phrases such as "exception noted". Many auditors never write that, and many controls do ("Exceptions noted in vendor assessments are evaluated").

`reader/` does it the other way round:

1. `pdf.js` gives every word with its position on the page (`reader/pdf.js`).
2. The "Test Results" heading and the white strip beside it give the edges of the results column (`reader/layout.js`).
3. Every cell in that column is read, also when it runs over a page break or the page was drawn column by column (`reader/results.js`).
4. Cells that say nothing was found are set aside. Auditors phrase that in a handful of ways. Everything else is shown.
5. The opinion, period, type and scope come from the front of the report, with the page for each (`reader/report.js`).

There is no model in it and no server behind it. The page's security policy blocks requests to any other site.

## In Headstart itself

[RobOHt/headstart-fedramp, branch `read-results-column`](https://github.com/RobOHt/headstart-fedramp/tree/read-results-column) adds the same reader to Headstart. Its own tests pass, there are new ones for the layouts above, and reports without a results column keep the reading they have today.

## How the answer key was made

`study/label.py` had Claude Sonnet read every page that could hold a result and list each result that is not clean, without seeing the reader's output. `study/key.py` compared that with the reader's list. Where the two disagreed, the words were counted on the page, and what that could not settle was decided by hand with the page open, about ten entries. Type, period, scope and opinion were checked by hand against the front of all 37 reports. `study/blindspot.py` then searched for wording of findings, and for clean results, that neither had listed.

A failed test is one row of the results table. The same failed test is often printed under several criteria, and each row counts. Matching is generous to Headstart: one line of its output gets credit for every row with the same words.

The reports are not in this repository. Most are marked for restricted use even though they are on public websites, so the results name only PostHog's and the State of Illinois' and quote none of the others. Four files I found were left out: two samples with invented companies and two excerpts.

## Limits

- It cannot read a scan without text. It says so.
- If it finds no results column it says so, and does not claim that the tests passed. If only some controls have no result, it names them.
- Reports by the same few audit firms look alike. On a layout it has not met, expect false alarms, and check the controls it names.
- It reads what the auditor wrote. Whether a failed test matters is for the reader to judge.

## Run it

```
npm install
npm run dev
npm test         # the reader on invented reports in real layouts, and the numbers in the text
npm run build
node tools/shot.mjs http://localhost:5199/ /tmp/shots   # the walk through every screen
```

The words on the page are in `content.md`.

Apache 2.0. `vendor/headstart/scanner.js` is copyright Mycroft Technologies Inc. and unchanged. `public/illinois-doit-fy2021.pdf` is a [public audit report](https://auditor.illinois.gov/Audit-Reports/DoIT.asp) of the State of Illinois. Made by Robin Zhong. Not a Mycroft product.
