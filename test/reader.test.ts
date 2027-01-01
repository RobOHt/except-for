import fs from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { readGeometry } from '../reader/pdf.js';
import { readReport } from '../reader/report.js';
import { classify } from '../reader/results.js';
import { group, needsReading, toCsv } from '../src/findings';
import { scanReport } from '../vendor/headstart/scanner.js';
import type { Report } from '../src/load';

const read = async (f: string) => readReport(await readGeometry(pdfjs, new Uint8Array(fs.readFileSync(f)))) as Report;
const fixture = (n: string) => read(`test/fixtures/${n}.pdf`);
const kinds = (r: Report) => ({ clean: 0, exception: 0, 'no-evidence': 0, 'not-tested': 0, ...Object.fromEntries(Object.entries(Object.groupBy(r.results, x => x.kind)).map(([k, v]) => [k, v!.length])) });

describe('one result cell', () => {
  it.each([
    ['No exceptions noted.', 'clean'], ['No deviations noted', 'clean'], ['None noted.', 'clean'], ['No relevant exceptions were noted.', 'clean'], ['None', 'clean'], ['0', 'clean'],
    ['No exceptions noted. The plan was last updated as usual in the spring of 2024.', 'clean'],
    ['Exception noted: two of four accounts stayed open.', 'exception'], ['Exceptions noted.', 'exception'], ['3', 'exception'],
    ['No exceptions noted for design. However, exceptions noted in operation: two reviews were late.', 'exception'],
    ['No exceptions noted, except that one of five changes was not approved.', 'exception'], ['No exceptions noted other than one late review.', 'exception'],
    ['No exceptions noted. 3 of 25 changes lacked approval.', 'exception'], ['No exceptions noted for 22 of 25 samples. Three changes lacked approval.', 'exception'], ['No exceptions noted. One user kept access for 14 days.', 'exception'],
    ['Testing of the control activity disclosed that the company has no written plan for restoring data.', 'exception'],
    ['The test of the control activity disclosed that no user lists were checked.', 'exception'], ['Testing of the control activity disclosed that no alerts were reviewed.', 'exception'],
    ['5 of 8 risk assessments selected were not conducted.', 'exception'], ['The control did not operate effectively during the period.', 'exception'],
    ['The recovery plan was not tested during the period.', 'exception'], ['There was no formal risk assessment performed during the period.', 'exception'], ['We noted that no new hires completed security training.', 'exception'],
    ['Testing of the control activity disclosed that there were no serious incidents in the period.', 'not-tested'], ['Control did not operate during the period. No leavers.', 'not-tested'],
    ['No deviations noted. Circumstances never required this control.', 'not-tested'],
    ['Not tested. Nobody left the company in the months covered.', 'not-tested'], ['Not applicable.', 'not-tested'], ['No samples were available to test.', 'not-tested'], ['This control is the responsibility of the subservice organization.', 'not-tested'],
    ['The organization did not provide a population of changes. Therefore, the auditor was unable to test this control.', 'no-evidence'], ['No population was provided.', 'no-evidence'],
  ])('%s', (text, kind) => expect(classify(text)).toBe(kind));
});

describe('invented reports in real layouts', () => {
  it('reads findings that never say "exception", and the qualified opinion', async () => {
    const r = await fixture('lakeside');
    expect(r.opinion).toMatchObject({ value: 'qualified', conflict: false }); expect(r.opinion!.basis).toContain('every quarter');
    expect([r.type?.value, r.period?.value, r.categories?.value]).toEqual(['Type 2', 'March 1, 2025 to February 28, 2026', 'security']);
    expect(kinds(r)).toEqual({ clean: 2, exception: 2, 'no-evidence': 0, 'not-tested': 1 });
    expect(needsReading(r).map(x => [x.control, x.page])).toEqual([['CC6.2.1', 3], ['CC6.3.1', 3]]);
    expect(group(needsReading(r))[0].words).toBe('Three of the twelve monthly lists of users were never checked.');
  });
  it('notices a qualified opinion whose own sentence reads clean', async () => {
    const r = await fixture('quarry');
    expect(r.opinion).toMatchObject({ value: 'qualified', conflict: true, basisPage: 2, page: 2, emphasisPage: 2 }); expect(kinds(r).exception).toBe(1);
  });
  it('stops at the column after the results and takes a bare verdict\'s detail from the test', async () => {
    const r = await fixture('harbour');
    expect(r.categories?.value).toBe('security, confidentiality'); expect(r.opinion?.value).toBe('unqualified');
    expect(kinds(r)).toEqual({ clean: 12, exception: 1, 'no-evidence': 0, 'not-tested': 0 });
    expect(needsReading(r)[0].detail).toBe('Two of the 30 people sampled had not finished the course after ten weeks.');
    expect(needsReading(r)[0].boxes.length).toBe(2);
  });
  it('raises no alarm over a control that talks about exceptions', async () => {
    const r = await fixture('birch');
    expect(kinds(r)).toEqual({ clean: 2, exception: 0, 'no-evidence': 0, 'not-tested': 1 });
  });
  it.each([['northwind-soc2-type2', ['CC6.3', 'CC7.1', 'CC8.1']], ['contoso-soc2-type2', null], ['fabrikam-soc2-type2', null]])("does not invent findings in Headstart's own fixture %s", async (n, want) => {
    const r = await fixture(n as string);
    if (want) expect(needsReading(r).map(x => x.criterion)).toEqual(want);
    expect(needsReading(r).every(x => !/^no exceptions/i.test(x.text))).toBe(true);
  });
});

describe('layouts that once hid findings', () => {
  it('keeps reading when a table has its own column for management\'s response', async () => {
    const r = await fixture('orchard');
    expect(kinds(r)).toEqual({ clean: 34, exception: 6, 'no-evidence': 0, 'not-tested': 0 }); expect(r.responsePages).toEqual([]); expect(r.unread).toEqual([]);
  });
  it('keeps the number of the first row on every page', async () => {
    const r = await fixture('orchard'); expect(new Set(r.results.map(x => x.control)).size).toBe(40);
  });
  it('finds "except for" later in the opinion, and names a control it could not read', async () => {
    const r = await fixture('meadow');
    expect(r.opinion?.value).toBe('qualified'); expect(r.unread).toEqual([{ control: 'CC7.1.1', page: 4 }]);
  });
  it('says when a page is turned on its side', async () => { expect((await fixture('sideways')).sideways).toBe(true); });
});

describe('the State of Illinois report on the page', () => {
  it('has the counts the page shows', async () => {
    const r = await read('public/illinois-doit-fy2021.pdf');
    expect(r.opinion).toMatchObject({ value: 'qualified', page: 9 }); expect(r.responsePages[0]).toBe(88);
    expect(needsReading(r).length).toBe(34); expect(kinds(r).clean).toBe(196);
    expect(needsReading(r).every(x => /^[A-Z]{1,2}\d\.\d\.[A-Z]$/.test(x.control))).toBe(true);
    expect(needsReading(r).some(x => /exception|deviation/i.test(x.text))).toBe(false);
    const late = needsReading(r).find(x => x.text.startsWith('28 of 32'))!; expect([late.control, late.page]).toEqual(['CC1.5.A', 52]);
  });
});

it('writes a CSV that a spreadsheet cannot run as a formula', async () => {
  const r = await fixture('lakeside'); r.results[1].text = '=HYPERLINK("x")';
  expect(toCsv(r)).toContain(`"'=HYPERLINK(""x"")"`);
});

it('keeps the numbers in the text in step with the study', () => {
  const t = fs.readFileSync('content.md', 'utf8'); const s = JSON.parse(fs.readFileSync('study/results.json', 'utf8')); const R = s.reports as any[];
  const sum = (set: string, k: string) => R.filter(r => r.set === set).reduce((n, r) => n + r[k], 0); const sealed = (x: string) => R.filter(r => r.set === x).length;
  const withOnes = R.filter(r => r.findings).length;
  for (const line of [`${s.totals.findings} failed tests in ${withOnes} of the ${R.length} reports`, `The other ${R.length - withOnes} reports had none`, `rules on ${sealed('dev')} reports`,
    `first ${sealed('sealed 1')} sealed reports the reader found all ${sum('sealed 1', 'findings')} failed tests, and raised ${sum('sealed 1', 'readerFirstTryFalse')} false alarms`, `${sum('sealed 2', 'readerFirstTry')} of ${sum('sealed 2', 'findings')} found, ${sum('sealed 2', 'readerFirstTryFalse')} false alarms`]) expect(t).toContain(line);
  expect(s.totals.reader).toBe(s.totals.findings); expect(s.totals.readerFalse).toBe(0); expect(R.filter(r => r.opinion === 'qualified').length).toBe(4);
});

it('runs Headstart exactly as published', () => {
  const r = scanReport(['SECTION 4 Tests of controls and results\nCC6.1 Access is limited. Exception noted: one account was shared.']);
  expect(r.exceptions.length).toBe(1);
});
