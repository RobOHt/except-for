// Reads the results column of a SOC 2 report's Section 4, cell by cell.
//
// The idea: do not look for the word "exception". Read every result the auditor wrote, set aside the
// ones that say nothing was found, and show the rest. Auditors phrase a clean result in a handful of
// ways. They phrase a finding in any way they like.
import { squash, resultHeaders, isResultHeader, columnLeft, columnRight, cutAt } from './layout.js';

/** @typedef {import('./layout.js').Seg} Seg */
/** @typedef {'clean'|'exception'|'no-evidence'|'not-tested'} Kind */
/** @typedef {{ kind: Kind, text: string, criterion: string, control: string, test: string, detail?: string, page: number, boxes: { page: number, x: number, y: number, r: number, b: number }[] }} Result */

const NOUN = '(?:exceptions?|deviations?|issues?|findings?)';
const SEEN = '(?:noted|identified|found|observed|reported|detected)';
const CLEAN = new RegExp(`^(?:result\\s*:\\s*)?(?:no\\s+(?:relevant\\s+|reportable\\s+)?${NOUN}(?:\\s+(?:were|was|have been))?(?:\\s+${SEEN})?|none(?:\\s+${SEEN})?|without\\s+exception|operating\\s+effectively|control\\s+operated\\s+effectively|pass(?:ed)?|satisfactory)(?:\\s+(?:during|as a result of|in|for|upon|by)\\b[^.]{0,80})?\\s*[.*†‡\\d\\s()\\[\\]]*$`, 'i');
const CLEAN_START = new RegExp(`^no\\s+(?:relevant\\s+)?${NOUN}(?:\\s+(?:were|was))?\\s+${SEEN}\\b`, 'i');
const TURN = /\b(?:however|except|but|although|not|fail(?:ed|ure)?|with(?:out)? the exception)\b/i;
// "no incidents occurred" means there was nothing to test. "no review was performed" is a finding.
const QUIET = '(?:incidents?|requests?|changes?|breach(?:es)?|failures?|deviations?|disposals?|terminations?|terminated|gaps?|vulnerabilit(?:y|ies)|deletions?|disasters?|violations?|events?|(?:new\\s+)?hires?|new\\s+(?:employees?|contractors?|vendors?|customers?)|purchases?|transfers?|outages?|threats?|restor(?:es|ations?)|alerts?|complaints?|disclosures?|activations?)';
const NOTHING_HAPPENED = new RegExp(`\\b(?:disclosed|noted|determined|confirmed|inquiry|indicated)\\s+that\\s+(?:there\\s+(?:were|was)\\s+)?no\\s+(?:[\\w/,'-]+\\s+){0,5}?${QUIET}\\b`, 'i');
const NOT_TESTED = /\b(?:responsibility\s+of\s+the\s+(?:subservice|user)\b|(?:implemented|maintained|managed|operated|performed|provided)\s+by\s+(?:the\s+|its\s+|a\s+)?subservice\b|not\s+tested|no\s+test(?:ing|s)?\s+(?:was|were|of\s+operating\s+effectiveness)?|unable\s+to\s+(?:test|determine|conclude|validate)|(?:could|can)\s*not\s+(?:be\s+)?(?:test(?:ed)?|conclude|determine)|did\s+not\s+(?:operate|occur)\b|no\s+(?:occurrences?|instances?|events?|activity|population|samples?)\b|there\s+(?:were|was)\s+no\b|not\s+applicable|n\/a\b|carved?[- ]out|control\s+has\s+not\s+operated|not\s+(?:been\s+)?(?:triggered|invoked))/i;
const WIDE_NOTE = /^not\s+applicable\b|\bno\s+testing\b[^.]*\bperformed\b|\bresponsibility\s+of\s+the\s+(?:subservice|user)\b|\bnot\s+tested\b|\bcriterion\s+is\s+not\s+applicable\b/i;
const COUNTED = /\b\d+\s+of\s+(?:the\s+)?\d+\b/i;
const NO_EVIDENCE = /\b(?:did\s+not|was\s+not|were\s+not|could\s+not|unable\s+to)\s+(?:be\s+)?(?:provided?|maintain(?:ed)?|retain(?:ed)?|suppl(?:y|ied)|available)\b/i;
const EXCEPTION = new RegExp(`\\b(?:${NOUN}\\s*(?::|${SEEN}|(?:is|was|were)\\s+${SEEN}))`, 'i');

/** @returns {Kind} */
export function classify(text) {
  const t = squash(text);
  if (CLEAN.test(t)) return 'clean';
  if (CLEAN_START.test(t) && !TURN.test(t.replace(CLEAN_START, ''))) return 'clean';
  const rest = t.replace(new RegExp(`\\bno\\s+(?:relevant\\s+|other\\s+|further\\s+)?${NOUN}(?:\\s+(?:were|was))?\\s+${SEEN}\\b`, 'gi'), ' ');
  if (/^(?:no\s+occurrences?|not\s+tested|not\s+applicable|no\s+testing\s+(?:was\s+)?performed)\b/i.test(t)) return 'not-tested';
  if (EXCEPTION.test(rest)) return 'exception';
  if (NOTHING_HAPPENED.test(t)) return 'not-tested';
  // a count of misses next to "unable to test" is still a finding
  if (NOT_TESTED.test(t) && !COUNTED.test(t)) return NO_EVIDENCE.test(t) ? 'no-evidence' : 'not-tested';
  return 'exception';
}

const ID = /^((?:CC|PI|A|C|P)\s?\d{1,2}\.\d{1,2})((?:[.\-]\s?(?:\d{1,2}|[A-Z]{1,2}))*)(?![\w.]*\d)/;
const RULE_ID = /^(?:§\s*)?(16[04]\.\d{3}\s?(?:\([\w]{1,4}\)\s?)*)/;
const OWN_ID = /^([A-Z]{2,8}[- ]?\d{1,3}(?:\.\d{1,2}){0,2})\b/;
const BARE_ID = /^([1-9])\.(\d)\.(\d{1,2})$/; // "1.4.2" under a heading such as "1.0 Control environment"
const isCriterion = id => /^(?:CC[1-9]\.[1-9]|A1\.[1-3]|C1\.[12]|PI1\.[1-5]|P[1-8]\.[1-9])$/.test(id);

/**
 * @param {Seg[][]} pages segments per page, running headers and footers already dropped
 * @param {{ width: number }[]} sizes
 */
export function readResults(pages, sizes) {
  // 1. the tables: every heading on every page, and where the last column under it starts and ends
  const heads = pages.map(p => resultHeaders(p));
  const flat = heads.flatMap((list, i) => list.map((h, k) => ({ ...h, page: i, end: list[k + 1] ? list[k + 1].y - 4 : Infinity })));
  const under = h => pages[h.page].filter(s => s.y > h.b && s.y < h.end);
  /** @type {{ left: number, right: number, from: number, to: number }[][]} */ const cols = pages.map(() => []);
  for (const h of flat) {
    // every table with the same heading in the same place counts, so one wide row cannot hide the gap
    const same = flat.filter(o => Math.abs(o.x - h.x) < 3 && Math.abs(o.r - h.r) < 3 && sizes[o.page].width === sizes[h.page].width);
    const left = columnLeft(same.map(under), h, sizes[h.page].width);
    if (left == null) continue;
    const right = columnRight(pages[h.page], h);
    // body text starts a little left of a centred heading, so measure the next column by its own text
    const next = right === Infinity ? [] : same.flatMap(o => under(o).filter(s => s.x > right - 30 && s.x > h.r - 10)).map(s => s.x).sort((a, b) => a - b);
    cols[h.page].push({ left, right: next.length ? Math.min(right, next[0] - 2) : right, from: h.b, to: h.end });
  }
  // a table that runs on from the page before, above the first heading of this one
  for (let i = 1; i < pages.length; i++) {
    const last = cols[i - 1][cols[i - 1].length - 1]; if (!last || sizes[i].width !== sizes[i - 1].width) continue;
    const to = heads[i].length ? heads[i][0].y - 14 : Infinity; const above = pages[i].filter(s => s.y < to);
    const inCol = above.filter(s => s.x > last.left && s.x < last.right);
    const crossing = above.filter(s => s.x < last.left - 2 && s.r > last.left + 8).length;
    if (inCol.length && crossing <= Math.max(2, above.length * (heads[i].length ? 0.25 : 0.08))) cols[i].unshift({ left: last.left, right: last.right, from: -1, to });
  }
  const colAt = (i, s) => cols[i].find(c => s.y >= c.from && s.y < c.to);

  pages = pages.map((segs, i) => (cols[i].length ? segs.flatMap(s => { const c = colAt(i, s); return c ? cutAt(s, c.left) : [s]; }) : segs));

  // 2. walk the pages in drawing order and collect each run of text inside the column
  /** @type {Result[]} */ const results = [];
  let criterion = '', control = '', row = [], cell = null, wide = [], open = null, freshPage = false;
  const responses = responsePages(pages, cols.findIndex(c => c.length));
  const close = () => {
    if (!cell) return;
    const text = squash(cell.segs.map(s => s.s).join(' '));
    const page = cell.segs[0].page, segs = cell.segs; cell = null;
    if (!/[a-z]{2}/i.test(text) || /^(?:test\s+)?results?(?:\s+of\s+tests?)?$/i.test(text)) return;
    // a cell cut in two by the end of a page
    if (open && open.page === page - 1 && (freshPage || /^[a-z]/.test(text)) && !/^(?:no|none|not)\b/i.test(text)) {
      open.text = squash(open.text + ' ' + text); open.kind = classify(open.text); open.boxes.push(...boxes(segs)); open.test = squash(open.test + ' ' + row.join(' ')).slice(-900);
      open = { ...open }; results[results.length - 1] = open; open = null; freshPage = false; row = []; return;
    }
    freshPage = false;
    results.push({ kind: classify(text), text, criterion, control, test: squash(row.join(' ')).slice(-900), page, boxes: boxes(segs) });
    row = [];
  };
  pages.forEach((segs, i) => {
    close();
    if (responses.has(i + 1) || !cols[i].length) { criterion = ''; control = ''; row = []; open = null; return; }
    const prev = results[results.length - 1];
    open = prev && prev.page === i && !/[.!?)\]"*]$/.test(prev.text) && !CLEAN_START.test(prev.text) ? prev : null;
    freshPage = true;
    wide = [];
    for (const s of inRows(segs, cols[i][0].left)) {
      const col = colAt(i, s); if (!col) { if (cell) close(); continue; }
      if (s.x > col.right) { if (cell) close(); continue; }
      if (s.x > col.left || (s.x > col.left - 25 && (s.x + s.r) / 2 > col.left + 8)) {
        if (isResultHeader(s.s) && (!cell || CLEAN.test(squash(cell.segs.map(q => q.s).join(' '))))) { close(); continue; }          // the heading again, further down the page
        const last = cell?.segs[cell.segs.length - 1];
        const done = cell && CLEAN.test(squash(cell.segs.map(q => q.s).join(' '))) && /[.\]]$/.test(last.s) && (/^no\b/i.test(s.s) || s.y - last.b > s.h * 0.75);
        const jump = last && last.page === s.page && (s.y - last.b > s.h * 2.4 || s.y < last.y - s.h * 2);
        if (cell && (done || jump)) close();
        cell ??= { segs: [] }; cell.segs.push(s);
        continue;
      }
      // text left of the column: the cell is finished, and this belongs to the next row
      if (cell) close();
      // one sentence printed across the test and result cells, as in "... no testing was performed."
      const crosses = s.r > col.left + 12;
      const lastWide = wide[wide.length - 1];
      if (crosses || (lastWide && Math.abs(lastWide.x - s.x) < 3 && s.y - lastWide.b < s.h && s.y > lastWide.y)) {
        if (!lastWide || Math.abs(lastWide.x - s.x) >= 3 || s.y - lastWide.b >= s.h) wide = [];
        wide.push(s);
        const t = squash(wide.map(w => w.s).join(' '));
        if (WIDE_NOTE.test(t) && /\.$/.test(t)) { results.push({ kind: 'not-tested', text: t, criterion, control, test: squash(row.join(' ')).slice(-900), page: i + 1, boxes: boxes(wide) }); wide = []; row = []; continue; }
      } else wide = [];
      const m = ID.exec(s.s);
      if (m) {
        const id = m[1].replace(/\s/g, '');
        if (isCriterion(id)) { criterion = id; control = m[2] ? (m[1] + m[2]).replace(/\s/g, '') : ''; freshPage = false; }
      } else if (BARE_ID.test(s.s) && s.x < sizes[i].width * 0.2) { const b = BARE_ID.exec(s.s); control = s.s; const id = `CC${b[1]}.${b[2]}`; criterion = isCriterion(id) ? id : ''; freshPage = false;
      } else if (RULE_ID.test(s.s)) { criterion = ''; control = squash(RULE_ID.exec(s.s)[1]); freshPage = false;
      } else if (s.x < sizes[i].width * 0.4) { const o = OWN_ID.exec(s.s); if (o && s.s.length < 24 && !/^(?:AES|TLS|SSL|SHA|RSA|SOC|ISO|NIST|FIPS|PCI|TSP|COSO)\b/i.test(o[1])) { control = o[1]; freshPage = false; } }
      row.push(s.s);
    }
  });
  close();
  if (!results.length) labelled(pages, results);
  for (const r of results) if (r.kind === 'exception' && r.text.length < 40) r.detail = detailFrom(r.test);
  return { results, tablePages: cols.map((c, i) => (c.length && !responses.has(i + 1) ? i + 1 : 0)).filter(Boolean), responsePages: [...responses] };
}

/** Some auditors write only "Exceptions noted." and put what they found at the end of the test's own text. */
function detailFrom(test) {
  const all = test.split(/(?<=[.!?])\s+(?=[A-Z])/);
  const hit = all.filter(t => /\b(?:not|no|without|late|failed|missing|lacked|exceeded|un\w+ed)\b/i.test(t) && /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|noted|sampled?)\b/i.test(t));
  return hit.pop() || '';
}

/** Reports without a table: each control is a block of text with a "Results" line above the verdict. */
function labelled(pages, results) {
  let criterion = '', control = '';
  pages.forEach((segs, i) => {
    for (let k = 0; k < segs.length; k++) {
      const s = segs[k]; const own = OWN_ID.exec(s.s), m = ID.exec(s.s);
      if (m && isCriterion(m[1].replace(/\s/g, ''))) { criterion = m[1].replace(/\s/g, ''); control = (m[1] + (m[2] || '')).replace(/\s/g, ''); } else if (own && s.s.length < 90) control = own[1];
      const c = /criteria\s*:\s*((?:CC|PI|A|C|P)\d\.\d)/i.exec(s.s); if (c) criterion = c[1];
      const label = /^(?:\S ){3,}\S$/.test(s.s) ? s.s.replace(/ /g, '') : s.s; // letter-spaced capitals
      if (!/^(?:test\s*)?results?(?:\s+of\s+test(?:s|ing))?\s*:?$/i.test(label)) continue;
      const got = [];
      for (let j = k + 1; j < segs.length; j++) { const n = segs[j], prev = got[got.length - 1] || s; if (n.y - prev.b > n.h * 1.9 || n.y < s.y || OWN_ID.test(n.s) && got.length) break; got.push(n); }
      const text = squash(got.map(g => g.s).join(' '));
      if (/[a-z]{2}/i.test(text)) results.push({ kind: classify(text), text, criterion, control, test: '', page: i + 1, boxes: boxes(got) });
    }
  });
}

const idAt = s => ID.test(s.s) || BARE_ID.test(s.s) || RULE_ID.test(s.s);

/**
 * Most reports draw a table row by row. Some draw a page column by column, which would glue the
 * results of different rows together. Those pages are put back into rows, using the control numbers.
 */
function inRows(segs, left) {
  const ids = segs.map((s, i) => ({ s, i })).filter(o => o.s.x < left * 0.5 && idAt(o.s));
  const shuffled = ids.some(({ s, i }) => segs.slice(0, i).some(r => r.x > left && r.y > s.y + s.h * 2.5));
  if (!shuffled) return segs;
  const tops = ids.map(o => o.s.y).sort((a, b) => a - b);
  const row = s => tops.filter(t => t <= s.y + 2).length;
  return segs.map((s, i) => ({ s, i, row: row(s), res: s.x > left ? 1 : 0 })).sort((a, b) => a.row - b.row || a.res - b.res || a.i - b.i).map(o => o.s);
}

/** Pages where management answers the findings. They repeat the findings, so they are not counted again. */
export function responsePages(pages, firstTable) {
  const out = new Set();
  let on = false;
  pages.forEach((segs, i) => {
    if (firstTable < 0 || i <= firstTable) return;
    const head = segs.find(s => s.s.length < 110 && /^(?:section\s+\S+\s*[-:–—]?\s*)?management(?:'s|s|s')?\s+responses?\b/i.test(s.s) && !/\.{4}/.test(s.s));
    const title = segs.slice(0, 14).some(s => s.s.length < 110 && /^(?:section\s+(?:5|v)\b|other\s+information\s+provided)/i.test(s.s));
    if (head || title) on = true;
    if (on) out.add(i + 1);
  });
  return out;
}

function boxes(segs) {
  const out = [];
  for (const s of segs) { const b = out.find(o => o.page === s.page); if (b) { b.x = Math.min(b.x, s.x); b.y = Math.min(b.y, s.y); b.r = Math.max(b.r, s.r); b.b = Math.max(b.b, s.b); } else out.push({ page: s.page, x: s.x, y: s.y, r: s.r, b: s.b }); }
  return out;
}
