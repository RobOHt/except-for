<!-- The words on the page. Edit freely: one line per paragraph, keep the ## names. -->

## title
What did the auditor actually find?

## lead
Drop in a SOC 2 report. You get the auditor's opinion, every failed test and every test that never ran, each one marked on its page.

## private
The file is read inside this browser tab and never sent anywhere.

## posthog
Or try PostHog's, which they publish for anyone: download it, then drop it here.

## why-title
Why I made this

## why
Mycroft's open source [Headstart 20x](https://github.com/Mycroft-io/headstart-fedramp) reads a SOC 2 report and shows how far it gets you toward FedRAMP. Its README says it was tested on fictional samples only. So I ran it on 37 real reports that are public on the web.

The main gap is wording. Headstart searches for phrases like "exception noted". Some auditors, including two firms that do a lot of SOC 2 work, write "Testing of the control activity disclosed that" instead, and then what went wrong. The State of Illinois' auditor just says it: "5 of 8 agencies' risk assessments selected were not conducted." A search for the word finds nothing. Wording explains 67 of the 77 it missed. The other ten are in one report that does say "Exceptions noted", but its text comes out of the PDF as "Exception s noted".

This reader turns the question around. It finds the results column by where it sits on the page, reads every cell, sets aside the ones that say nothing was found, and shows you the rest.

## chart-title
103 failed tests in 15 of the 37 reports

## chart-note
One square per failed test, one row per report. The other 22 reports had none.

## sealed
I wrote the rules on 16 reports and kept the rest sealed. On the first 14 sealed reports the reader found all 18 failed tests, and raised 148 false alarms, nearly all on three table layouts it had never met. 16 of those 18 were in one report, by an auditor whose layout I already knew. I fixed the false alarms and opened seven more: 10 of 10 found, 9 false alarms, all in one report. Those are fixed too, so the chart shows a reader that has now seen every report in it.

Then I had a separate AI agent try to break it with made up reports, and it could: on a few layouts it missed failed tests without a word. Those are fixed and are now tests in the code. It also names any control it found no result for.

## effect
It matters for the result. Headstart gives 46 readings for each report, 1,702 in all. If nobody corrects its form by hand, 158 of them change once the right findings, scope and report type are filled in, and 49 that carried no warning turn into "Exception noted". It also doesn't tell you when the auditor's opinion was qualified, which it was in four of the 37.

## gemma
Headstart has an optional step that runs Google's Gemma model in the browser. I switched it on for five of the reports, four of them ones where the scanner alone had found nothing. It found 6 of their 11 different findings, where the scanner alone found 1, and it also listed about 60 lines where nothing was wrong. It earned its place once: it led me to a report with a section called "Basis for Qualified Opinion" whose opinion sentence forgets the words "except for". My reader had believed the sentence. Now it tells you when the two disagree.

## limits-title
What it can't do

## limits
It can't read a scanned report with no text in it. It reads what the auditor wrote down and doesn't judge whether a failed test matters. The answer key was made by a language model and by this reader, compared with each other and with the words on the page, so a failed test that both of them overlooked would be missing from it. I looked for those by searching the pages for every wording of a finding I know and by counting the clean results, and found none.

## reports
Most of these reports are marked for restricted use, even though they are on public websites. So I name only two, PostHog's and the one the State of Illinois' auditor published, and quote none of the others.
