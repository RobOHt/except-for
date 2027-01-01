// What a wrong reading does to Headstart's own result: runs its model twice per report, once on what
// its scanner fills in and once on the answer key, and counts the indicators that change state.
import fs from 'node:fs'; import path from 'node:path';
const H = process.env.HEADSTART || '../mycroft-ref/headstart-fedramp'; const J = f => JSON.parse(fs.readFileSync(f));
const C = await import(path.resolve(H, 'src/core.js')); const fed = J(`${H}/data/fedramp.json`), map = J(`${H}/data/mapping-soc2.json`), tsc = J(`${H}/data/tsc.json`);
const head = J('../mycroft-ref/headstart.json'), key = J('../mycroft-ref/key.json'), read = J('../mycroft-ref/reader.json');
const model = input => C.buildModel(fed, map, tsc.criteria, C.soc2Entries(input, tsc), 'c', 'soc2');
const crit = s => /^(CC\d\.\d|A1\.\d|C1\.\d|PI1\.\d|P\d\.\d)/.exec(String(s).replace(/\s/g, ''))?.[1];
let changed = 0, total = 0, phantom = 0, hidden = 0, cleanReports = 0, cleanWithFlags = 0, scope = 0; const rows = [];
for (const [n, k] of Object.entries(key)) {
  const h = head[n], r = read[n]; const real = k.items.filter(i => i.kind === 'exception' || i.kind === 'no-evidence');
  const cats = r.categories.value.split(', ').map(c => (c === 'processing integrity' ? 'processing' : c));
  const a = model({ reportType: h.reportType, categories: h.categories, exceptions: h.exceptions.filter(e => e.criterion) });
  const b = model({ reportType: r.type.value, categories: cats, exceptions: real.map(i => ({ criterion: crit(i.control), text: i.text })).filter(e => e.criterion) });
  const diff = a.ksis.filter((x, i) => x.state !== b.ksis[i].state).length, ph = a.ksis.filter((x, i) => x.state === 'flag' && b.ksis[i].state !== 'flag').length, hi = a.ksis.filter((x, i) => x.state !== 'flag' && b.ksis[i].state === 'flag').length;
  changed += diff; total += a.ksis.length; phantom += ph; hidden += hi; const sc = [...h.categories].sort().join() !== [...cats].sort().join(); scope += sc;
  if (!real.length) { cleanReports++; if (ph) cleanWithFlags++; }
  rows.push([n, diff, ph, hi, sc ? `scope ${h.categories.length} vs ${cats.length}` : '']);
}
for (const r of rows) console.log(r.join(' | '));
console.log({ changed, total, phantom, hidden, cleanReports, cleanWithFlags, scopeWrong: scope, typeUnknown: Object.keys(key).filter(n => head[n].reportType !== read[n].type.value).length, periodMissing: Object.keys(key).filter(n => !head[n].period).length });
