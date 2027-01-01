// Runs Mycroft's own scanner, unchanged, on the same files. HEADSTART points at a checkout of
// github.com/Mycroft-io/headstart-fedramp; text comes from its own line rebuilding (src/pdftext.js).
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
const H = process.env.HEADSTART || '../mycroft-ref/headstart-fedramp';
const [, , out, ...dirs] = process.argv;
if (isMainThread) {
  const files = dirs.flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.pdf')).map(f => path.join(d, f))); const all = {};
  const next = () => { const f = files.shift(); if (!f) return; const w = new Worker(fileURLToPath(import.meta.url), { workerData: f }); w.on('message', r => { all[path.basename(f, '.pdf')] = r; }); w.on('exit', () => { next(); if (!files.length) fs.writeFileSync(out, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1)); }); };
  for (let i = 0; i < os.cpus().length - 4; i++) next();
} else {
  const { scanReport } = await import(path.resolve(H, 'src/scanner.js')); const pdfjs = await import(path.resolve(H, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(workerData)), isEvalSupported: false, useSystemFonts: true, verbosity: 0 }).promise; const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent(); let lastY = null, line = [], lines = [];
    for (const it of c.items) { if (!('str' in it)) continue; const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 3) { lines.push(line.join(' ')); line = []; } line.push(it.str); lastY = y; if (it.hasEOL) { lines.push(line.join(' ')); line = []; lastY = null; } }
    if (line.length) lines.push(line.join(' ')); pages.push(lines.join('\n'));
  }
  const s = scanReport(pages); parentPort.postMessage(s);
}
