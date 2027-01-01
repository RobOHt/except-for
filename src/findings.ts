import type { Report, Result } from './load';

export type Group = { key: string; kind: Result['kind']; words: string; cells: Result[] };

const LEAD = /^(?:result\s*:\s*)?(?:the\s+test(?:ing)?|testing|tests)\s+of\s+the\s+control\s+activity\s+disclosed\s+that\s+/i;
const VERDICT = /^(?:exceptions?|deviations?)\s+(?:was\s+|were\s+)?(?:noted|identified|found)\s*[:.\-–]?\s*/i;

/** The finding in the auditor's own words, without the opening every row repeats. */
export function plain(r: Result): string {
  const base = (r.detail || r.text).replace(LEAD, '').replace(VERDICT, '').trim() || r.text;
  return base[0].toUpperCase() + base.slice(1);
}

/** The same failed test is usually printed once per criterion it supports. Shown once, with every place it appears. */
export function group(results: Result[]): Group[] {
  const out = new Map<string, Group>();
  for (const r of results) {
    const words = plain(r); const bare = /^(?:exceptions?|deviations?) noted\.?$/i.test(words);
    const key = r.kind + words.toLowerCase().replace(/[^a-z0-9]/g, '') + (bare ? r.control + r.page : '');
    const g = out.get(key); if (g) g.cells.push(r); else out.set(key, { key, kind: r.kind, words, cells: [r] });
  }
  return [...out.values()];
}

export const needsReading = (r: Report) => r.results.filter(x => x.kind === 'exception' || x.kind === 'no-evidence');

export function toCsv(r: Report): string {
  const cell = (v: string | number) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const rows = [['Kind', 'Criterion', 'Control', 'Page', 'Result, as printed', 'Test'], ...r.results.filter(x => x.kind !== 'clean').map(x => [x.kind, x.criterion, x.control, x.page, x.text, x.test])];
  return '\ufeff' + rows.map(x => x.map(cell).join(',')).join('\r\n') + '\r\n';
}
