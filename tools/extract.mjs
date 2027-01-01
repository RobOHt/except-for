// PDF files -> cached geometry (one JSON per report). Runs one worker per file, a few at a time.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
const [, , inDir, outDir] = process.argv;
if (isMainThread) {
  fs.mkdirSync(outDir, { recursive: true });
  const files = fs.readdirSync(inDir).filter(f => f.endsWith('.pdf') && !fs.existsSync(path.join(outDir, f.replace('.pdf', '.json'))));
  const next = () => { const f = files.shift(); if (!f) return; new Worker(fileURLToPath(import.meta.url), { workerData: { f, inDir, outDir }, argv: [inDir, outDir] }).on('error', e => { console.log('ERR', f, e.message); next(); }).on('exit', c => { if (c === 0) next(); }); };
  for (let i = 0; i < Math.max(2, os.cpus().length - 4); i++) next();
} else {
  const { readGeometry } = await import('../reader/pdf.js');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { f, inDir, outDir } = workerData;
  const pages = await readGeometry(pdfjs, new Uint8Array(fs.readFileSync(path.join(inDir, f))));
  fs.writeFileSync(path.join(outDir, f.replace('.pdf', '.json')), JSON.stringify(pages));
  console.log(f, pages.length);
}
