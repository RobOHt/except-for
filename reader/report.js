// The front of the report: what kind it is, what it covers, and what the auditor concluded.
// Everything returned carries the page it came from.
import { segments, dropRunningText, squash } from './layout.js';
import { readResults } from './results.js';

/** @typedef {{ value: string, page: number, quote: string } | null} Fact */

const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DATE = `(?:${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\s*,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\.?,?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{4})`;
const PERIOD = new RegExp(`(${DATE})\\s*,?\\s*(?:to|through|thru|until|[-–—])\\s*(${DATE})`, 'i');
const AS_OF = new RegExp(`\\bas\\s+of\\s+(${DATE})`, 'i');
const CATS = [['security', /\bsecurity\b/i], ['availability', /\bavailability\b/i], ['processing integrity', /\bprocessing\s+integrity\b/i], ['confidentiality', /\bconfidentiality\b/i], ['privacy', /\bprivacy\b/i]];

/** @param {import('./pdf.js').Page[]} geometry */
export function readReport(geometry) {
  const raw = geometry.map((p, i) => segments(p, i + 1));
  const pages = dropRunningText(raw, geometry);
  const text = pages.map(p => squash(p.map(s => s.s).join(' ')));
  const full = raw.map(p => squash(p.map(s => s.s).join(' ')));
  const chars = text.reduce((n, t) => n + t.length, 0);
  const tests = readResults(pages, geometry);
  const firstTable = tests.tablePages[0] || Math.ceil(text.length * 0.5) + 1;
  const front = text.slice(0, Math.max(3, Math.min(firstTable - 1, 30)));

  const opinion = readOpinion(front);
  const type = readType(full.slice(0, 12), front, tests);
  return {
    pages: geometry.length, readable: chars > geometry.length * 120, sideways: geometry.reduce((n, p) => n + (p.sideways || 0), 0) > chars, isSoc2: /\bsoc\s*2\b|trust\s+services\s+criteria/i.test(text.slice(0, 15).join(' ')),
    type, period: readPeriod(full.slice(0, 12), type), categories: readCategories(full.slice(0, 12), tests), opinion, auditor: readAuditor(front, full),
    results: tests.results, tablePages: tests.tablePages, responsePages: tests.responsePages, unread: tests.unread,
  };
}

const around = (t, at, len, before = 0) => squash(t.slice(Math.max(0, at - before), at + len));

/** @returns {Fact} */
function readType(cover, front, tests) {
  for (const [list, conf] of [[cover.slice(0, 3)], [front]]) for (let i = 0; i < list.length; i++) {
    const m = /\btype\s*(2|1|II|I)\b(?!\s*(?:or|and|\/)\s*(?:type\s*)?(?:2|II)\b)/i.exec(list[i]);
    if (m) return { value: /2|II/i.test(m[1]) ? 'Type 2' : 'Type 1', page: i + 1, quote: around(list[i], m.index, 60, 30) };
  }
  if (tests.results.length > 5) return { value: 'Type 2', page: tests.tablePages[0], quote: 'The report lists test results.' };
  for (let i = 0; i < front.length; i++) { const m = AS_OF.exec(front[i]); if (m) return { value: 'Type 1', page: i + 1, quote: m[0] }; }
  return null;
}

/** @returns {Fact} */
function readPeriod(list, type) {
  for (let i = 0; i < list.length; i++) {
    if (type?.value === 'Type 1') { const a = AS_OF.exec(list[i]); if (a) return { value: 'as of ' + tidyDate(a[1]), page: i + 1, quote: a[0] }; continue; }
    const m = PERIOD.exec(list[i]);
    if (m) return { value: `${tidyDate(m[1])} to ${tidyDate(m[2])}`, page: i + 1, quote: m[0] };
  }
  return null;
}
const tidyDate = d => squash(d).replace(/\s+,/g, ',').replace(/[A-Za-z]{3,}/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase());

/**
 * Scope. Reports define all five categories in passing, so a category counts when the title or the
 * opinion names it, never when the sentence offers a choice ("... confidentiality, or privacy").
 */
function readCategories(list, tests) {
  const votes = new Map();
  const claim = /(?:(?:relevant|related|relating)\s+to|criteria\s+(?:for|relevant\s+to)|criteria\s+(?:set\s+forth\s+)?for\s+the)\s+([^.;:()"]{4,170})/gi;
  for (let i = 0; i < list.length; i++) for (const m of list[i].matchAll(claim)) {
    const names = CATS.filter(([, re]) => re.test(m[1])).map(([n]) => n);
    if (!names.length) continue;
    if (/\bor\s+(?:the\s+)?(?:privacy|confidentiality|processing)/i.test(m[1]) || (names.length === 5 && /\bor\b/i.test(m[1]))) continue;
    const key = names.join(','); const v = votes.get(key) || { n: 0, page: i + 1, quote: squash(m[0]), names }; v.n += i === 0 ? 20 : i < 3 ? 3 : 1; votes.set(key, v);
  }
  const best = [...votes.values()].sort((a, b) => b.n - a.n || b.names.length - a.names.length)[0];
  if (best) return { value: best.names.join(', '), page: best.page, quote: best.quote };
  const tested = new Set(tests.results.map(r => r.criterion.replace(/\d.*$/, '')));
  const names = [['CC', 'security'], ['A', 'availability'], ['PI', 'processing integrity'], ['C', 'confidentiality'], ['P', 'privacy']].filter(([k]) => tested.has(k)).map(([, n]) => n);
  return names.length ? { value: names.join(', '), page: tests.tablePages[0], quote: 'Taken from the criteria that were tested.' } : null;
}

/** What the auditor concluded, with the paragraph that explains it when the opinion is not clean. */
export function readOpinion(front) {
  for (let i = 0; i < front.length; i++) {
    const t = front[i] + ' ' + (front[i + 1] || '').slice(0, 700);
    for (const m of t.matchAll(/\bin\s+our\s+opinion\b/gi)) {
      if (m.index >= front[i].length) break;
      const s = squash(t.slice(m.index, m.index + 420));
      let value = '';
      if (/^in our opinion,?\s*(?:because|due to)\b/i.test(s)) value = 'adverse';
      else if (/^in our opinion,?\s*(?:except\s+for|with\s+the\s+exception)/i.test(s) || /^in our opinion,?\s*in\s+all\s+material\s+respects,?\s*(?:and\s+)?except\s+for/i.test(s)) value = 'qualified';
      else if (/^in our opinion\b[\s\S]{0,120}(?:in\s+all\s+material\s+respects|the\s+description)/i.test(s)) value = /\bexcept\s+for\s+the\s+(?:effects?|matters?|possible)/i.test(s) ? 'qualified' : 'unqualified';
      if (!value) continue;
      const out = { value, page: i + 1, quote: s.slice(0, 300), basis: '', basisPage: 0, conflict: false, emphasisPage: 0 };
      const em = front.slice(0, i + 3).findIndex(x => /\bEmphasis\s+of\s+(?:a\s+)?Matter\b/i.test(x)); if (em >= 0) out.emphasisPage = em + 1;
      // "Except for the matter ..." may come later in the opinion than its first sentence.
      if (value === 'unqualified') { const whole = squash(t.slice(m.index) + ' ' + (front[i + 1] || '')).split(/\b(?:Restricted\s+Use|Emphasis\s+of|Other\s+Matter|Independence\s+and)\b/i)[0].slice(0, 3200); const e = /\bexcept\s+for\s+the\b[^.]{0,60}\b(?:effects?|matters?|modifications?|described|deviations?|exceptions?)\b[^.]*/i.exec(whole); if (e) { out.value = value = 'qualified'; out.quote = e[0].slice(0, 300); } }
      // A section that explains a qualified opinion counts, even when the opinion sentence reads clean.
      const head = front.slice(Math.max(0, i - 3), i + 2).map(x => /\bBasis\s+for\s+(Qualified|Adverse)\s+Opinion\b/.exec(x)).find(Boolean);
      if (value === 'unqualified' && head) { out.value = value = head[1].toLowerCase(); out.conflict = true; }
      if (value !== 'unqualified') {
        const joined = front.slice(Math.max(0, i - 3), i + 2).map((x, k) => ({ x, page: Math.max(0, i - 3) + k + 1 }));
        for (const { x, page } of joined) { const b = /\bbasis\s+for\s+(?:qualified|adverse|modified)\s+opinion\b|\bExplanatory\s+Paragraph\b/i.exec(x); if (b) { out.basis = squash(x.slice(b.index + b[0].length, b.index + 1300).replace(/^\W+/, '')); out.basisPage = page; } }
        if (!out.basis) for (const { x, page } of joined) { const b = /(?:states?\s+in\s+(?:its|the)\s+description|the\s+accompanying\s+description[^.]{0,80}states)/i.exec(x); if (b) { out.basis = squash(x.slice(Math.max(0, x.lastIndexOf('. ', b.index) + 2), b.index + 1100)); out.basisPage = page; break; } }
      }
      return out;
    }
    if (/\bdisclaimer\s+of\s+opinion\b/i.test(front[i]) && /\bdo\s+not\s+express\s+an?\s+opinion\b/i.test(t)) return { value: 'disclaimer', page: i + 1, quote: 'Disclaimer of opinion', basis: '', basisPage: 0 };
  }
  return null;
}

/** @returns {Fact} */
function readAuditor(front, full) {
  const firm = /\b((?:[A-Z][\w&'.-]*,?\s+){1,5}(?:LLP|L\.L\.P\.|LLC|L\.L\.C\.|P\.?C\.?|PLLC|CPAs|Ltd\.?))(?=[\s,.)]|$)/g;
  const seen = new Map();
  for (let i = 0; i < Math.min(full.length, 14); i++) for (const m of full[i].matchAll(firm)) {
    const name = squash(m[1]).replace(/^(?:The|By|Of|To|And|Report|Prepared|From)\s+/i, ''); const near = full[i].slice(Math.max(0, m.index - 220), m.index + 220);
    const score = (/\b(?:audit|assurance|cpa|attest|advisory|advisors)/i.test(name) ? 3 : 0) + (/certified\s+public|service\s+auditor/i.test(near) ? 1 : 0);
    const v = seen.get(name.toLowerCase()) || { value: name, page: i + 1, quote: squash(near).slice(0, 160), score: 0 }; v.score += score; seen.set(name.toLowerCase(), v);
  }
  const title = full[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const best = [...seen.values()].filter(v => v.score > 0 && full.slice(14).filter(x => x.includes(v.value.split(/[ ,]/)[0] + ' ') || x.includes(v.value.split(/[ ,]/)[0] + "'")).length < full.length * 0.15 + (/audit|assur|cpa|attest|advis/i.test(v.value) ? full.length : 0) && !(title.includes(v.value.toLowerCase().replace(/,?\s*(?:llc|llp|ltd|pllc|p\.?c)\.?$/, '').replace(/[^a-z0-9]/g, '')) && !/audit|assur|cpa/i.test(v.value))).sort((a, b) => b.score - a.score)[0];
  return best ? { value: best.value, page: best.page, quote: best.quote } : null;
}
