import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { pageGeometry } from '../reader/pdf.js';
import { readReport } from '../reader/report.js';
import { scanReport } from '../vendor/headstart/scanner.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type Box = { page: number; x: number; y: number; r: number; b: number };
export type Result = { kind: 'clean' | 'exception' | 'no-evidence' | 'not-tested'; text: string; detail?: string; criterion: string; control: string; test: string; page: number; boxes: Box[] };
export type Fact = { value: string; page: number; quote: string } | null;
export type Opinion = { value: 'unqualified' | 'qualified' | 'adverse' | 'disclaimer'; page: number; quote: string; basis: string; basisPage: number; conflict: boolean; emphasisPage: number } | null;
export type Report = { pages: number; readable: boolean; isSoc2: boolean; sideways: boolean; unread: { control: string; page: number }[]; type: Fact; period: Fact; categories: Fact; auditor: Fact; opinion: Opinion; results: Result[]; tablePages: number[]; responsePages: number[] };
export type HeadstartScan = { reportType: string; period: string; categories: string[]; exceptions: { criterion: string; text: string; confidence: string }[]; cleanCount: number };
export type Loaded = { name: string; doc: pdfjs.PDFDocumentProxy; report: Report; headstart: HeadstartScan | null; ms: number };

/** Headstart's own way of turning a page into lines (src/pdftext.js), so its scanner sees what it would see at home. */
function headstartLines(items: any[]): string {
  let lastY: number | null = null, line: string[] = []; const lines: string[] = [];
  for (const it of items) {
    if (!('str' in it)) continue;
    const y = Math.round(it.transform[5]);
    if (lastY !== null && Math.abs(y - lastY) > 3) { lines.push(line.join(' ')); line = []; }
    line.push(it.str); lastY = y;
    if (it.hasEOL) { lines.push(line.join(' ')); line = []; lastY = null; }
  }
  if (line.length) lines.push(line.join(' '));
  return lines.join('\n');
}

export async function load(name: string, bytes: Uint8Array, onProgress: (done: number, total: number) => void): Promise<Loaded> {
  const t0 = performance.now();
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, standardFontDataUrl: new URL('standard_fonts/', document.baseURI).href, verbosity: 0 }).promise;
  const geometry = []; const lines: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n); const content = await page.getTextContent();
    geometry.push(await pageGeometry(pdfjs, page, content)); lines.push(headstartLines(content.items)); page.cleanup();
    if (n % 4 === 0 || n === doc.numPages) { onProgress(n, doc.numPages); await new Promise(r => setTimeout(r)); }
  }
  const report = readReport(geometry) as Report;
  let headstart: HeadstartScan | null = null;
  try { headstart = scanReport(lines) as HeadstartScan; } catch { /* the comparison is optional */ }
  return { name, doc, report, headstart, ms: performance.now() - t0 };
}
