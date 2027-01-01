// Words with positions -> line segments, and the left edge of a table's results column.

/** @typedef {import('./pdf.js').Page} Page */
/** @typedef {{ page: number, s: string, x: number, y: number, r: number, b: number, h: number, parts: { s: string, x: number, r: number }[] }} Seg one printed run of words; r and b are its right and bottom edges */

export const squash = s => String(s ?? '').replace(/[\u00a0\u2000-\u200b\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/[\u2010\u2011]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim();

/** Joins pdf.js items that sit next to each other on one line. Keeps the order they were drawn in. */
export function segments(/** @type {Page} */ page, n) {
  /** @type {Seg[]} */ const out = [];
  let cur = null;
  for (const it of page.items) {
    const right = it.x + it.w, gap = cur ? it.x - cur.r : 0, h = Math.max(it.h, 1);
    const sameLine = cur && Math.abs(it.y + it.h - cur.b) < h * 0.35;
    if (sameLine && gap > -h * 0.6 && gap < h * 0.9) {
      const space = gap > h * 0.12 || /\s$/.test(cur.s) || /^\s/.test(it.s);
      cur.s += (space ? ' ' : '') + it.s; cur.r = Math.max(cur.r, right); cur.y = Math.min(cur.y, it.y); cur.h = Math.max(cur.h, it.h); cur.parts.push({ s: it.s, x: it.x, r: right });
    } else {
      cur = { page: n, s: it.s, x: it.x, y: it.y, r: right, b: it.y + it.h, h, parts: [{ s: it.s, x: it.x, r: right }] };
      out.push(cur);
    }
  }
  for (const s of out) s.s = squash(s.s);
  return out.filter(s => s.s);
}

/** Cuts a run of words that was glued across the edge of a column because the gap was narrow. */
export function cutAt(/** @type {Seg} */ s, left, edge) {
  if (s.x > left - 2 || s.r < left + 8) return [s];
  const k = s.parts.findIndex((q, i) => i && Math.abs(q.x - edge) < 1.5 && q.x - s.parts[i - 1].r > s.h * 0.3);
  if (k < 0) return [s];
  const make = parts => ({ ...s, parts, s: squash(parts.map(q => q.s).join(' ')), x: parts[0].x, r: Math.max(...parts.map(q => q.r)) });
  return [make(s.parts.slice(0, k)), make(s.parts.slice(k))];
}

/** Drops page headers and footers: the same words in the same spot of the margin on many pages. */
export function dropRunningText(/** @type {Seg[][]} */ pages, /** @type {{ height: number }[]} */ sizes) {
  const key = s => `${Math.round(s.y / 4)}|${s.s.replace(/\d+/g, '#')}`;
  const seen = new Map();
  for (const p of pages) for (const k of new Set(p.map(key))) seen.set(k, (seen.get(k) || 0) + 1);
  const limit = Math.max(4, pages.length * 0.25);
  const margin = (s, i) => s.y < sizes[i].height * 0.13 || s.b > sizes[i].height * 0.87;
  return pages.map((p, i) => p.filter(s => !margin(s, i) || KEEP.test(s.s) || !(seen.get(key(s)) >= limit || PAGE_NO.test(s.s))));
}
const KEEP = /^(?:CC|PI|A|C|P)\s?\d\.\d|^[A-Z]{2,8}-\d|^\d\.\d\.\d|\b(?:results?|tests?|controls?|criteria|noted|exceptions?|deviations?)\b|^no\b/i;
const PAGE_NO = /^(?:page\s*)?(?:\|\s*)?\d{1,3}(?:\s*(?:\||of)\s*\d{0,3})?$/i;

const RESULT_HEADER = /^(?:(?:auditor'?s?|service auditor'?s?|summary of)\s+)?(?:tests?|testing)\s+results?(?:\s+of\s+controls?)?$|^results?\s+of\s+(?:the\s+)?(?:(?:service\s+)?auditor'?s?\s+)?(?:tests?|testing)(?:\s+of\s+controls?)?(?:\s+performed)?$|^results?$|^(?:conclusions?|outcomes?)(?:\s+reached)?$|^(?:test(?:ing)?\s+)?(?:results?|conclusion)(?:\s+of\s+test(?:s|ing)?)?$/i;
const OTHER_HEADER = /\b(?:controls?|criteria|criterion|tests?|procedures?|activity|activities|ref|description)\b/i;

export const isResultHeader = s => RESULT_HEADER.test(s);

/** Every "Test Results" heading on the page, top to bottom. A page can hold several tables. */
export function resultHeaders(/** @type {Seg[]} */ segs) {
  const out = []; let rest = segs;
  for (let h = resultHeader(rest); h && out.length < 12; h = resultHeader(rest)) { out.push(h); const b = h; rest = rest.filter(s => !(s.x >= b.x - 1 && s.r <= b.r + 1 && s.y >= b.y - 1 && s.b <= b.b + 1)); }
  return out.sort((a, b) => a.y - b.y);
}

/** The "Test Results" cell of a table header. It may be wrapped over several lines. */
export function resultHeader(/** @type {Seg[]} */ segs) {
  for (let i = 0; i < segs.length; i++) {
    let s = '', box = null;
    for (let j = i; j < Math.min(segs.length, i + 4); j++) {
      const g = segs[j];
      if (box && (g.y < box.y - 2 || g.y - box.b > g.h * 1.2 || g.r < box.x - 20 || g.x > box.r + 20)) break;
      s = squash(s + ' ' + g.s);
      box = box ? { x: Math.min(box.x, g.x), r: Math.max(box.r, g.r), y: Math.min(box.y, g.y), b: Math.max(box.b, g.b) } : { x: g.x, r: g.r, y: g.y, b: g.b };
      if (!RESULT_HEADER.test(s)) continue;
      // take the longest match ("Results" then "of Tests")
      const more = segs[j + 1];
      if (more && more.y >= box.y - 2 && more.y - box.b < more.h * 1.2 && more.x < box.r + 20 && more.r > box.x - 20 && RESULT_HEADER.test(squash(s + ' ' + more.s))) continue;
      const row = segs.filter(o => o.r < box.x && o.b > box.y - 30 && o.y < box.b + 30 && o.s.length < 70 && OTHER_HEADER.test(o.s));
      if (row.length) return box;
    }
  }
  return null;
}

/**
 * Left edge of the results column: walk left from its heading to the first strip of white space that
 * runs down the body of the table. Centred and left-aligned columns both work.
 */
export function columnLeft(/** @type {Seg[][]} */ pages, header, width) {
  const ink = new Uint16Array(Math.ceil(width) + 2); let rows = 0;
  for (const segs of pages) for (const s of segs) {
    if (s.r - s.x > width * 0.42) continue;
    rows++;
    for (let x = Math.max(0, Math.floor(s.x)); x <= Math.min(width, Math.ceil(s.r)); x++) ink[x]++;
  }
  const quiet = Math.max(0, Math.floor(rows * 0.008));
  let x = Math.floor((header.x + header.r) / 2);
  while (x > 0 && ink[x] <= quiet) x--;           // onto the text of the column
  while (x > 0 && ink[x] > quiet) x--;            // and off its left side
  return x > 0 ? x : null;
}

/** Right edge of the results column, when another column follows it ("Applicable Criteria", "Response"). */
export function columnRight(/** @type {Seg[]} */ segs, header) {
  const next = segs.filter(s => s.x > header.r + 4 && s.b > header.y - 30 && s.y < header.b + 30 && s.s.length < 60 && !/^\d+$/.test(s.s)).sort((a, b) => a.x - b.x)[0];
  return next ? (header.r + next.x) / 2 : Infinity;
}
