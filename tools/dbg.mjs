import fs from 'node:fs'; import { segments, dropRunningText } from '../reader/layout.js'; import { readResults } from '../reader/results.js';
const [, , file, from, to, minx = 0] = process.argv; const P = JSON.parse(fs.readFileSync(file)); const S = dropRunningText(P.map((p, i) => segments(p, i + 1)), P); const R = readResults(S, P);
console.log('tables', R.tablePages.join(' '), 'responses', R.responsePages.join(' '));
for (let p = +from; p <= +to; p++) { console.log('--- p' + p, P[p - 1].width); for (const s of S[p - 1]) if (s.x >= +minx) console.log(s.x, s.y, s.r, s.s.slice(0, 90)); for (const r of R.results.filter(r => r.page === p)) console.log('   =>', r.kind, r.control || r.criterion, r.text.slice(0, 300)); }
