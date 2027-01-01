import { useEffect, useRef, useState } from 'react';
import type { Box, Loaded } from './load';

export type Target = { page: number; boxes: Box[] };

/** One page of the PDF with the cell in question marked. Draws again when the column changes width. */
export function Viewer({ loaded, target, open, onPage, onClose }: { loaded: Loaded; target: Target; open: boolean; onPage: (page: number) => void; onClose: () => void }) {
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), mark = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [size, setSize] = useState({ w: 612, h: 792 });
  const [big, setBig] = useState(() => window.innerWidth <= 900);
  const total = loaded.doc.numPages;
  // on a phone the page covers the screen, so it takes the focus and Escape closes it
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open || window.innerWidth > 900) return;
    close.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [open, onClose]);
  // the larger size prints the page a little above its paper size, which is readable on a phone
  const width = room && (big ? Math.max(Math.round(room * 1.5), Math.round(size.w * 1.2)) : room);

  useEffect(() => {
    const el = wrap.current!; const box = el.parentElement!; const pad = parseFloat(getComputedStyle(box).paddingLeft) * 2;
    const ro = new ResizeObserver(() => setRoom(Math.floor(box.clientWidth - pad)));
    ro.observe(box); return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let live = true; let task: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      const page = await loaded.doc.getPage(target.page); if (!live) return;
      const base = page.getViewport({ scale: 1 }); const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const view = page.getViewport({ scale: (width / base.width) * dpr });
      const buffer = document.createElement('canvas'); buffer.width = Math.round(view.width); buffer.height = Math.round(view.height);
      task = page.render({ canvasContext: buffer.getContext('2d')!, viewport: view });
      try { await task.promise; } catch { return; }
      if (!live || !canvas.current) return;
      setSize({ w: base.width, h: base.height });
      canvas.current.width = buffer.width; canvas.current.height = buffer.height; canvas.current.getContext('2d')!.drawImage(buffer, 0, 0);
      requestAnimationFrame(() => {
        // moves the page inside its own frame only, never the window
        const box = wrap.current?.parentElement, m = mark.current; if (!box) return;
        box.scrollTo(m ? { left: m.offsetLeft + m.offsetWidth / 2 - box.clientWidth / 2, top: m.offsetTop + m.offsetHeight / 2 - box.clientHeight / 2 } : { left: 0, top: 0 });
      });
    })();
    return () => { live = false; task?.cancel(); };
  }, [loaded, target, width]);

  const scale = width / size.w;
  const here = target.boxes.filter(b => b.page === target.page);
  return (
    <section className="viewer" aria-label={`Page ${target.page} of the report`}>
      <div className="viewer-bar">
        <button type="button" onClick={() => onPage(target.page - 1)} disabled={target.page <= 1} aria-label="Previous page">←</button>
        <span>Page {target.page} of {total}</span>
        <button type="button" onClick={() => onPage(target.page + 1)} disabled={target.page >= total} aria-label="Next page">→</button>
        <button type="button" onClick={() => setBig(b => !b)}>{big ? 'Fit page' : 'Larger'}</button>
        <button type="button" ref={close} className="viewer-close" onClick={onClose}>Close</button>
      </div>
      <div className="viewer-scroll">
        <div className="sheet" ref={wrap} style={{ width: width || '100%', aspectRatio: `${size.w} / ${size.h}` }}>
          <canvas ref={canvas} role="img" aria-label={`Page ${target.page} of ${loaded.name}`} />
          {here.map((b, i) => (
            <div key={i} ref={i === 0 ? mark : undefined} className="mark" style={{ left: (b.x - 4) * scale, top: (b.y - 3) * scale, width: (b.r - b.x + 8) * scale, height: (b.b - b.y + 7) * scale }} />
          ))}
        </div>
      </div>
    </section>
  );
}
