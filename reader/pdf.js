// Turns a PDF into text with positions. Works the same in the browser and in Node, so the numbers in
// the study come from the code the page runs. Coordinates are in PDF points from the top left corner.

/** @typedef {{ s: string, x: number, y: number, w: number, h: number }} Item */
/** @typedef {{ width: number, height: number, items: Item[] }} Page */

/**
 * @param {any} pdfjs the pdf.js module
 * @param {Uint8Array} bytes
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<Page[]>}
 */
export async function readGeometry(pdfjs, bytes, onProgress) {
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    pages.push(await pageGeometry(pdfjs, page));
    page.cleanup();
    onProgress?.(n, doc.numPages);
  }
  await doc.destroy();
  return pages;
}

/** @returns {Promise<Page>} */
export async function pageGeometry(pdfjs, page) {
  const view = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = [];
  for (const it of content.items) {
    if (!('str' in it) || !it.str.trim()) continue;
    const m = pdfjs.Util.transform(view.transform, it.transform);
    const h = Math.hypot(m[2], m[3]) || it.height || 10;
    // text turned on its side (stamps, watermarks) is not part of a table
    if (Math.abs(m[1]) > Math.abs(m[0])) continue;
    items.push({ s: it.str, x: round(m[4]), y: round(m[5] - h), w: round(it.width), h: round(h) });
  }
  return { width: round(view.width), height: round(view.height), items };
}
const round = v => Math.round(v * 10) / 10;
