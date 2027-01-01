import fs from 'node:fs'; import { segments, dropRunningText } from '../reader/layout.js'; import { readResults } from '../reader/results.js';
const [, , dir, only] = process.argv;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && (!only || f.includes(only)))) {
  const P = JSON.parse(fs.readFileSync(dir + '/' + f)); const S = dropRunningText(P.map((p, i) => segments(p, i + 1)), P);
  const { results, tablePages } = readResults(S, P); const c = k => results.filter(r => r.kind === k);
  console.log(`\n## ${f} tables ${tablePages.length} (${tablePages[0]}-${tablePages.at(-1)}) clean ${c('clean').length} exc ${c('exception').length} nt ${c('not-tested').length} nocrit ${results.filter(r => !r.criterion).length}`);
  const g = new Map(); for (const r of results) if (r.kind !== 'clean') { const k = r.kind + '|' + r.text.slice(0, 170); (g.get(k) || g.set(k, []).get(k)).push(`p${r.page}:${r.control || r.criterion}`); }
  for (const [k, v] of [...g].slice(0, only ? 200 : 14)) console.log('  ', v.length, v.slice(0, 4).join(' '), k);
}
