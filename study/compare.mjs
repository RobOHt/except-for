// Lists where the model's first pass and the reader disagree, for a person to settle with the page open.
import fs from 'node:fs'; import { readReport } from '../reader/report.js';
const [, , geo, labels, only] = process.argv;
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const same = (a, b) => { a = norm(a); b = norm(b); if (!a || !b) return false; const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.includes(s.slice(0, 60)) || l.includes(s.slice(-40)); };
for (const f of fs.readdirSync(geo).filter(f => !only || f.includes(only))) {
  const name = f.replace('.json', ''); const L = [];
  for (const g of fs.readdirSync(labels).filter(g => g.startsWith(name + '.'))) for (const x of JSON.parse(fs.readFileSync(`${labels}/${g}`)).items) if (!L.some(y => Math.abs(y.page - x.page) <= 1 && y.control === x.control && same(y.result, x.result))) L.push(x);
  const r = readReport(JSON.parse(fs.readFileSync(`${geo}/${f}`))).results.filter(x => x.kind !== 'clean');
  const used = new Set(); const miss = [];
  for (const x of L) { const k = r.findIndex((y, i) => !used.has(i) && Math.abs(y.page - x.page) <= 1 && same(y.text, x.result)); if (k < 0) miss.push(x); else { used.add(k); if (r[k].kind !== x.kind) miss.push({ ...x, note: 'reader says ' + r[k].kind }); } }
  const extra = r.filter((_, i) => !used.has(i));
  console.log(`## ${name}: labels ${L.length}, reader ${r.length}, both ${used.size}`);
  for (const x of miss) console.log(`   label p${x.page} ${x.control} [${x.kind}] ${x.note || 'NOT IN READER'}: ${x.result.slice(0, 170)}`);
  for (const x of extra) console.log(`   reader p${x.page} ${x.control || x.criterion} [${x.kind}] NOT IN LABELS: ${x.text.slice(0, 170)}`);
}
