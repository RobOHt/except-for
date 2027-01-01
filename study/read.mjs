// Runs the reader on every cached report and writes one JSON file.
import fs from 'node:fs'; import { readReport } from '../reader/report.js';
const [, , out, ...dirs] = process.argv; const all = {};
for (const d of dirs) for (const f of fs.readdirSync(d)) all[f.replace('.json', '')] = readReport(JSON.parse(fs.readFileSync(`${d}/${f}`)));
fs.writeFileSync(out, JSON.stringify(all));
