import fs from 'node:fs'; import { readReport } from '../reader/report.js';
const [, , dir] = process.argv;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) { const r = readReport(JSON.parse(fs.readFileSync(dir + '/' + f))); const s = x => (x ? `${x.value} (p${x.page})` : '-');
  const n = k => r.results.filter(x => x.kind === k).length;
  console.log(`${f.replace('.json', '').padEnd(20)} ${s(r.type)} | ${s(r.period)} | ${s(r.categories)} | ${s(r.opinion)} | ${s(r.auditor)} | clean ${n('clean')} exc ${n('exception')} noev ${n('no-evidence')} nt ${n('not-tested')}${r.readable ? '' : ' UNREADABLE'}${r.isSoc2 ? '' : ' NOTSOC2'}`);
  if (r.opinion && r.opinion.value !== 'unqualified') console.log('     basis p' + r.opinion.basisPage, r.opinion.basis.slice(0, 260)); }
