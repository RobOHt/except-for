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
const CLEAN = new RegExp(`^(?:result\\s*:\\s*)?(?:no\\s+(?:relevant\\s+|reportable\\s+)?${NOUN}(?:\\s+(?:were|was|have been))?(?:\\s+${SEEN})?|none(?:\\s+${SEEN})?|without\\s+exception|operating\\s+effectively|control\\s+operated\\s+effectively|pass(?:ed)?|satisfactory)(?:\\s+(?:during|as a result of|in|upon|by)\\b(?![^.]*\\d+\\s+of)[^.]{0,80})?\\s*[.*†‡\\d\\s()\\[\\]]*$`, 'i');
const CLEAN_START = new RegExp(`^no\\s+(?:relevant\\s+)?${NOUN}(?:\\s+(?:were|was))?\\s+${SEEN}\\b`, 'i');
// What may follow "No exceptions noted." without making it a finding: when something was last done.
const HARMLESS = /^[\s.;,*]*(?:(?:the|this|all|an?)\s)?[^.]*\b(?:reviewed|occurred|performed|completed|updated|approved|documented|followed|functioned|considered|configured|handled|removed|comprehensive)\b[^.]*\.?$/i;
const TURN = /\b(?:however|except|excluding|but|although|other\s+than|apart\s+from|with\s+the\s+exception|not|no|nor|never|without|fail\w*|lack\w*|late|later|delay\w*|missing|missed|exceed\w*|overdue|only|un\w+ed|incomplete|insufficient|\d+\s+(?:out\s+)?of)\b/i;

// "no incidents occurred" means there was nothing to test. "no alerts were reviewed" is a finding.
const QUIET = '(?:incidents?|requests?|changes?|breach(?:es)?|failures?|deviations?|disposals?|terminations?|terminated|gaps?|vulnerabilit(?:y|ies)|deletions?|disasters?|violations?|events?|(?:new\\s+)?hires?|new\\s+(?:employees?|contractors?|vendors?|customers?)|employees\\s+(?:were\\s+)?(?:hired|terminated)|purchases?|transfers?|outages?|threats?|restor(?:es|ations?)|alerts?|complaints?|disclosures?|activations?)';
const NOTHING_HAPPENED = new RegExp(`(?:\\b(?:disclosed|noted|determined|confirmed|inquiry|indicated)\\s+that\\s+(?:there\\s+(?:were|was)\\s+)?|\\bthere\\s+(?:were|was)\\s+|^)no\\s+(?:(?!for\\b|by\\b|performed\\b|reviews?\\b|checks?\\b)[\\w/,'-]+\\s+){0,5}?${QUIET}\\b([^.]*)`, 'i');
const LEFT_UNDONE = /^\s*(?:completed|signed|acknowledged|received|passed|attended|had)\b|\b(?:were|was|been|had|have)\s+(?:\w+\s+){0,2}?(?:reviewed|approved|performed|tested|revoked|resolved|remediated|documented|completed|maintained|provided|signed|acknowledged|followed|removed|assessed|monitored|evaluated|communicated|logged|scanned|checked)\b/i;
const BY_OTHERS = /\bresponsibility\s+of\s+the\s+(?:subservice|user)\b|\b(?:implemented|maintained|managed|operated|performed|provided)\s+by\s+(?:the\s+|its\s+|an?\s+)?subservice\b|\bcarved?[- ]out\b/i;
const NO_TEST = /^not\s+(?:tested|applicable)\b|^n\/a\b|^no\s+occurrences?\b|\bno\s+test(?:ing|s)?\b[^.]{0,60}\bperformed\b|\b(?:control|activity|test)\s+(?:(?:was|were|is)\s+)?not\s+tested\b|\bunable\s+to\s+(?:test|conclude|validate|determine)\b|\bcould\s*not\s+(?:be\s+)?(?:test(?:ed)?|conclude)\b|\b(?:control|activity)\s+(?:did\s+not|has\s+not|had\s+not)\s+(?:operated?|occur(?:red)?)\b(?!\s+(?:effectively|as|consistently|throughout))|\bdid\s+not\s+(?:occur|operate)\s+(?:during|in)\b|\bno\s+(?:occurrences?|instances?|events?\s+to\s+test|population)\b|\bno\s+samples?\s+(?:was|were)\s+available\s+to\s+test\b|\bcriterion\s+is\s+not\s+applicable\b|\bnot\s+(?:been\s+)?(?:triggered|invoked)\b/i;
const NO_CAUSE = /\bcircumstances\b[^.]*\b(?:did\s+not|never)\s+(?:require|warrant|occur|arise)/i;
const WIDE_NOTE = /^not\s+applicable\b|\bno\s+testing\b[^.]*\bperformed\b|\bresponsibility\s+of\s+the\s+(?:subservice|user)\b|\b(?:control|activity)\s+(?:was\s+)?not\s+tested\b|\bcriterion\s+is\s+not\s+applicable\b/i;
const COUNTED = /\b\d+\s+(?:out\s+)?of\s+(?:the\s+)?\d+\b/i;
const NO_EVIDENCE = /\b(?:did\s+not|was\s+not|were\s+not|could\s+not|unable\s+to)\s+(?:be\s+)?(?:provided?|maintain(?:ed)?|retain(?:ed)?|suppl(?:y|ied)|available)\b|\bnot\s+(?:provided|retained|maintained)\b|\bno\s+(?:population|evidence|documentation)\b[^.]*\bprovided\b/i;
const EXCEPTION = new RegExp(`\\b(?:${NOUN}\\s*(?::|${SEEN}|(?:is|was|were)\\s+${SEEN}))`, 'i');

/**
 * Anything not recognised is a finding. A reader loses a moment on a false alarm and may never
 * learn of a miss.
 * @returns {Kind}
 */
export function classify(text) {
  const t = squash(text);
  if (/^0$/.test(t) || CLEAN.test(t)) return 'clean';
  if (NO_CAUSE.test(t) && !COUNTED.test(t)) return 'not-tested';
  if (CLEAN_START.test(t)) { const more = t.replace(CLEAN_START, ''); return HARMLESS.test(more) && !TURN.test(more) ? 'clean' : 'exception'; }
  if (COUNTED.test(t)) return 'exception';
  if (NO_TEST.test(t) && !/\bbecause\b/i.test(t)) return NO_EVIDENCE.test(t) ? 'no-evidence' : 'not-tested';
  if (BY_OTHERS.test(t) && !/\b(?:without|not|no)\b/i.test(t)) return 'not-tested';
  if (EXCEPTION.test(t.replace(new RegExp(`\\bno\\s+(?:other\\s+|further\\s+)?${NOUN}(?:\\s+(?:were|was))?\\s+${SEEN}\\b`, 'gi'), ' '))) return 'exception';
  const quiet = NOTHING_HAPPENED.exec(t);
  if (quiet && !LEFT_UNDONE.test(quiet[1])) return 'not-tested';
  return 'exception';
}

const ID = /^((?:CC|PI|A|C|P)\s?\d{1,2}\.\d{1,2})((?:[.\-]\s?(?:\d{1,2}|[A-Z]{1,2}))*)(?![\w.]*\d)/;
const RULE_ID = /^(?:§\s*)?(16[04]\.\d{3}\s?(?:\([\w]{1,4}\)\s?)*)/;
const OWN_ID = /^([A-Z]{2,8}[- ]?\d{1,3}(?:\.\d{1,2}){0,2})\b/;
const NOT_AN_ID = /^(?:AES|TLS|SSL|SHA|RSA|SOC|ISO|NIST|FIPS|PCI|TSP|COSO|MD|IPV|HTTP|PAGE|SECTION|CSOC|CUEC)\b/i;
const BARE_ID = /^([1-9])\.(\d)\.(\d{1,2})$/; // "1.4.2" under a heading such as "1.0 Control environment"
const isCriterion = id => /^(?:CC[1-9]\.[1-9]|A1\.[1-3]|C1\.[12]|PI1\.[1-5]|P[1-8]\.[1-9])$/.test(id);

/**
 * @param {Seg[][]} pages segments per page, running headers and footers already dropped
 * @param {{ width: number }[]} sizes
 */
export function readResults(pages, sizes, skip = null) {
  const given = pages;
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

  const edgeOf = (i, c) => { const n = new Map(); for (const s of pages[i]) if (s.x > c.left && s.x < c.right) { const k = Math.round(s.x); n.set(k, (n.get(k) || 0) + 1); } const top = [...n].sort((a, b) => b[1] - a[1])[0]; return top && top[1] > 1 ? top[0] : NaN; };
  pages = pages.map((segs, i) => (cols[i].length ? segs.flatMap(s => { const c = colAt(i, s); return c ? cutAt(s, c.left, edgeOf(i, c)) : [s]; }) : segs));

  // 2. walk the pages in drawing order and collect each run of text inside the column
  /** @type {Result[]} */ const results = [];
  let criterion = '', control = '', row = [], cell = null, open = null, wide = [], freshPage = false, idRow = null, rule = null;
  const responses = skip ?? responsePages(pages, cols.findIndex(c => c.length), heads);
  const close = () => {
    if (!cell) return;
    const text = squash(cell.segs.map(s => s.s).join(' '));
    const page = cell.segs[0].page, segs = cell.segs; cell = null;
    if (!/[a-z]{2}|^\d{1,3}$/i.test(text) || /^(?:test\s+)?results?(?:\s+of\s+tests?)?$/i.test(text)) return;
    // a cell cut in two by the end of a page
    if (open && open.page === page - 1 && (freshPage || /^[a-z]/.test(text)) && !/^(?:no|none|not)\b/i.test(text) && (open.cut || (!row.length && open.kind !== 'clean'))) {
      open.text = squash(open.text + ' ' + text); open.kind = classify(open.text); open.boxes.push(...boxes(segs)); open.test = squash(open.test + ' ' + words(row)).slice(-900);
      const { cut, ...joined } = open; results[results.length - 1] = joined; open = null; freshPage = false; row = []; return;
    }
    freshPage = false;
    results.push({ kind: classify(text), text, criterion, control, test: words(row).slice(-900), page, boxes: boxes(segs), row });
    row = [];
  };
  pages.forEach((segs, i) => {
    close();
    if (responses.has(i + 1) || !cols[i].length) { criterion = ''; control = ''; row = []; open = null; return; }
    const prev = results[results.length - 1];
    // cut: the sentence stops in the middle. Otherwise only a row with nothing else in it runs on.
    open = prev && prev.page === i && !CLEAN_START.test(prev.text) ? { ...prev, cut: !/[.!?)\]"*]$/.test(prev.text) } : null;
    freshPage = true;
    wide = [];
    for (const s of inRows(segs, cols[i][0].left)) {
      const col = colAt(i, s); if (!col) { if (cell) close(); continue; }
      if (s.x > col.right) { if (cell) close(); continue; }
      if (s.x > col.left || (s.x > col.left - 25 && (s.x + s.r) / 2 > col.left + 8)) {
        if (isResultHeader(s.s) && (!cell || CLEAN.test(squash(cell.segs.map(q => q.s).join(' '))))) { close(); continue; }          // the heading again, further down the page
        const last = cell?.segs[cell.segs.length - 1];
        const done = cell && CLEAN.test(squash(cell.segs.map(q => q.s).join(' '))) && /[.\]]$/.test(last.s) && /^no\b/i.test(s.s);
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
        if (!lastWide || /^not\s+applicable\b/i.test(s.s) || Math.abs(lastWide.x - s.x) >= 3 || s.y - lastWide.b >= s.h) wide = [];
        wide.push(s);
        const t = squash(wide.map(w => w.s).join(' '));
        if (WIDE_NOTE.test(t) && /\.$/.test(t)) { results.push({ kind: 'not-tested', text: t, criterion, control, test: words(row).slice(-900), page: i + 1, boxes: boxes(wide) }); wide = []; row = []; continue; }
      } else wide = [];
      const m = ID.exec(s.s);
      if (m) {
        const id = m[1].replace(/\s/g, '');
        if (isCriterion(id)) {
          const sameRow = !m[2] && idRow && idRow.page === i && Math.abs(idRow.y - s.y) < s.h && control.startsWith(id);
          criterion = id; if (!sameRow) control = m[2] ? (m[1] + m[2]).replace(/\s/g, '') : ''; idRow = { page: i, y: s.y }; freshPage = false;
        }
      } else if (BARE_ID.test(s.s) && s.x < sizes[i].width * 0.2) { const b = BARE_ID.exec(s.s); control = s.s; const id = `CC${b[1]}.${b[2]}`; criterion = isCriterion(id) ? id : ''; freshPage = false;
      } else if (RULE_ID.test(s.s)) { criterion = ''; control = squash(RULE_ID.exec(s.s)[1]); freshPage = false; rule = s;
      } else if (rule && /^\([a-z0-9]{1,4}\)/i.test(s.s) && Math.abs(s.x - rule.x) < 30 && s.y - rule.b < s.h) { control = (control + /^(?:\([a-z0-9]{1,4}\)\s?)+/i.exec(s.s)[0]).replace(/\s/g, ''); rule = s;
      } else if (s.x < sizes[i].width * 0.4) { const o = OWN_ID.exec(s.s); if (o && s.s.length < 24 && !NOT_AN_ID.test(o[1])) { control = o[1]; freshPage = false; } }
      row.push(s);
    }
  });
  close();
  if (!results.length) labelled(pages, results);
  // Pages taken for management's answers repeat the findings. If they hold one that is not in the
  // tests, the guess may be wrong, so everything is read and the reader decides.
  if (!skip && responses.size) {
    const all = readResults(given, sizes, new Set()); const key = r => r.text.toLowerCase().replace(/[^a-z0-9]/g, ''); const seen = results.map(key); const known = r => seen.some(k => k.includes(key(r)) || (k.length > 30 && key(r).includes(k)));
    const extra = all.results.filter(r => responses.has(r.page));
    if (extra.some(r => r.kind === 'clean') || extra.filter(r => r.kind !== 'clean' && r.control).some(r => !known(r))) return { ...all, responsePages: [] };
  }
  for (const r of results) {
    if (r.kind === 'exception' && r.text.length < 40) {
      r.detail = detailFrom(r.test); const plain = squash(r.detail);
      const at = (r.row || []).filter(s => s.s.length > 3 && plain.includes(s.s)); if (at.length) r.boxes.push(...boxes(at));
    }
    delete r.row;
  }
  return { results, tablePages: cols.map((c, i) => (c.length && !responses.has(i + 1) ? i + 1 : 0)).filter(Boolean), responsePages: [...responses], unread: unreadControls(pages, results, responses) };
}

const words = row => squash(row.map(s => s.s).join(' '));

/** Some auditors write only "Exceptions noted." and put what they found at the end of the test's own text. */
function detailFrom(test) {
  const all = test.split(/(?<=[.!?])\s+(?=[A-Z])/);
  const hit = all.filter(t => /\b(?:not|no|without|late|failed|missing|lacked|exceeded|un\w+ed)\b/i.test(t) && /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|noted|sampled?)\b/i.test(t));
  return hit.pop() || '';
}

/**
 * Controls in the test section for which no result was read. Better to name them than to stay quiet.
 * @returns {{ control: string, page: number }[]}
 */
function unreadControls(pages, results, responses) {
  if (!results.length) return [];
  const read = new Set(results.flatMap(r => r.boxes.map(b => b.page))); const first = Math.min(...read), last = Math.max(...read);
  const done = new Set(results.map(r => r.control).filter(Boolean)); const out = new Map();
  pages.forEach((segs, i) => {
    if (i + 1 < first || i > last + 3 || responses.has(i + 1)) return;
    for (const s of segs) {
      const m = ID.exec(s.s); const id = m ? (m[2] ? (m[1] + m[2]).replace(/\s/g, '') : '') : OWN_ID.test(s.s) && s.s.length < 14 && !NOT_AN_ID.test(s.s) ? OWN_ID.exec(s.s)[1] : '';
      // the number opens a row: it stands alone or the row's own text follows it
      if (id && s.x < 200 && !done.has(id) && !out.has(id)) out.set(id, { control: id, page: i + 1 });
    }
  });
  return [...out.values()];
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

/**
 * Pages where management answers the findings, at the end of the report. They repeat the findings, so
 * they are not counted again. A page with its own results heading only counts when a section title says so.
 */
export function responsePages(pages, firstTable, heads) {
  const out = new Set(); let on = false, last = false; // last: the closing section has begun, and lasts to the end
  pages.forEach((segs, i) => {
    if (firstTable < 0 || i <= firstTable) return;
    const top = segs.slice(0, 14).filter(s => s.s.length < 110);
    const title = top.some(s => /^section\s+(?:5|v)\s*(?:$|[-:–—.|]|other|management|additional|unaudited)/i.test(s.s) || /^other\s+information\s+provided\s+by/i.test(s.s));
    const answer = !heads[i].length && top.some(s => /^(?:section\s+\S+\s*[-:–—]?\s*)?management(?:'s|s|s')?\s+responses?\b/i.test(s.s) && !/\.{4}/.test(s.s));
    if (title) last = true; else if (answer) on = true; else if (heads[i].length) on = false;
    if (on || last) out.add(i + 1);
  });
  return out;
}

function boxes(segs) {
  const out = [];
  for (const s of segs) { const b = out.find(o => o.page === s.page); if (b) { b.x = Math.min(b.x, s.x); b.y = Math.min(b.y, s.y); b.r = Math.max(b.r, s.r); b.b = Math.max(b.b, s.b); } else out.push({ page: s.page, x: s.x, y: s.y, r: s.r, b: s.b }); }
  return out;
}
