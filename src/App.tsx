import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { text } from './content';
import { group, needsReading, toCsv, type Group } from './findings';
import { load, type Fact, type Loaded, type Result } from './load';
import { Study } from './Study';
import { Viewer, type Target } from './Viewer';

type Status = { step: 'idle' } | { step: 'reading'; name: string; done: number; total: number } | { step: 'failed'; message: string } | { step: 'done'; loaded: Loaded };
type Tab = 'found' | 'not-tested' | 'headstart';
const REPO = 'https://github.com/RobOHt/except-for';
const POSTHOG = 'https://posthog.com/security/soc2-report-2026.pdf';

export function App() {
  const [status, setStatus] = useState<Status>({ step: 'idle' });
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const run = useRef(0);

  const open = useCallback(async (name: string, get: () => Promise<Uint8Array>) => {
    const id = ++run.current;
    setStatus({ step: 'reading', name, done: 0, total: 0 });
    try {
      const loaded = await load(name, await get(), (done, total) => { if (id === run.current) setStatus({ step: 'reading', name, done, total }); });
      if (id !== run.current) return;
      setStatus({ step: 'done', loaded }); window.scrollTo({ top: 0 });
    } catch (e) {
      if (id !== run.current) return;
      const why = e instanceof Error ? e.name : '';
      setStatus({ step: 'failed', message: why === 'PasswordException' ? `${name} is locked with a password. Save a copy without one and try again.` : why === 'InvalidPDFException' ? `${name} isn't a PDF this page can open.` : `${name} could not be read. ${e instanceof Error ? e.message : ''}` });
    }
  }, []);
  const openFile = useCallback((f: File | undefined) => { if (f) void open(f.name, async () => new Uint8Array(await f.arrayBuffer())); }, [open]);
  const openSample = () => void open('State of Illinois, fiscal year 2021', async () => {
    const r = await fetch('illinois-doit-fy2021.pdf'); if (!r.ok) throw new Error('The example did not load. Check the connection and try again.');
    return new Uint8Array(await r.arrayBuffer());
  });

  useEffect(() => {
    const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); setOver(e.type === 'dragover'); if (e.type === 'drop') openFile(e.dataTransfer.files[0]); };
    for (const t of ['dragover', 'dragleave', 'drop'] as const) window.addEventListener(t, drag);
    return () => { for (const t of ['dragover', 'dragleave', 'drop'] as const) window.removeEventListener(t, drag); };
  }, [openFile]);

  const pick = <input ref={input} type="file" accept="application/pdf,.pdf" className="sr" tabIndex={-1} aria-label="Choose a SOC 2 report" onChange={e => { openFile(e.target.files?.[0]); e.target.value = ''; }} />;
  return (
    <div className={over ? 'app over' : 'app'}>
      {pick}
      <header className="top">
        <a className="brand" href="./">Except<mark>for</mark></a>
        <nav><a href="#study">The test</a><a href={REPO} target="_blank" rel="noreferrer">Code</a></nav>
      </header>
      {status.step === 'done' ? (
        <ReportView key={status.loaded.name + status.loaded.ms} loaded={status.loaded} onAnother={() => input.current?.click()} />
      ) : (
        <main className="start"><div className="start-words">
          <h1>{text('title')[0]}</h1>
          <p className="lead">{text('lead')[0]}</p>
          <div className="drop">
            {status.step === 'reading' ? (
              <div className="reading" role="status">
                <p>Reading {status.name}</p>
                <progress max={status.total || 1} value={status.done} />
                <p className="quiet">{status.total ? `Page ${status.done} of ${status.total}` : 'Opening the file'}</p>
              </div>
            ) : (
              <>
                <div className="actions">
                  <button type="button" className="primary" onClick={() => input.current?.click()}>Choose a report</button>
                  <button type="button" onClick={openSample}>Open an example: State of Illinois</button>
                </div>
                <p className="quiet">You can also drop a PDF anywhere on this page. {text('private')[0]}</p>
                <p className="quiet">{text('posthog')[0]} <a href={POSTHOG} target="_blank" rel="noreferrer">PostHog's report (PDF)</a></p>
                {status.step === 'failed' && <p className="error" role="alert">{status.message}</p>}
              </>
            )}
          </div></div>
          <figure className="peek"><img src="example.webp" width="860" height="620" alt="A page of the State of Illinois' report. In the results column, a cell saying that 28 of 32 probationary evaluations were late is marked in yellow." /><figcaption>From the State of Illinois' 2021 report. None of its failed tests uses the words "exception" or "deviation".</figcaption></figure>
        </main>
      )}
      <Study />
      <footer><p>Made by <a href="https://github.com/RobOHt" target="_blank" rel="noreferrer">Robin Zhong</a>. Not a Mycroft product. Headstart's scanner runs here unchanged under its Apache 2.0 licence.</p></footer>
    </div>
  );
}

const OPINION = {
  unqualified: ['Unqualified opinion', 'The auditor signed off without reservations.'],
  qualified: ['Qualified opinion', 'The auditor signed off, except for the matters below.'],
  adverse: ['Adverse opinion', 'The auditor concluded that the controls did not do their job.'],
  disclaimer: ['No opinion', 'The auditor could not form an opinion.'],
} as const;

function ReportView({ loaded, onAnother }: { loaded: Loaded; onAnother: () => void }) {
  const { report } = loaded;
  const found = useMemo(() => group(needsReading(report)), [report]);
  const untested = useMemo(() => group(report.results.filter(r => r.kind === 'not-tested')), [report]);
  const cells = needsReading(report).length, nt = report.results.length ? report.results.filter(r => r.kind === 'not-tested').length : 0;
  const clean = report.results.filter(r => r.kind === 'clean').length;
  const [tab, setTab] = useState<Tab>('found');
  const first: Target = found[0] ? at(found[0].cells[0]) : { page: report.opinion?.page ?? 1, boxes: [] };
  const [target, setTarget] = useState<Target>(first);
  const [sheet, setSheet] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const opener = useRef<HTMLElement | null>(null);
  const show = (t: Target) => { opener.current = document.activeElement as HTMLElement; setTarget(t); setSheet(true); };
  const closeSheet = () => { setSheet(false); opener.current?.focus({ preventScroll: true }); };
  const isShown = (r: Result) => target.boxes === r.boxes;

  const problem = report.sideways ? 'The text in this PDF is turned on its side. Rotate the pages, save a copy and try again.'
    : !report.readable ? 'This PDF has almost no text in it, so it is probably a scan. Run it through text recognition first.'
    : !report.isSoc2 ? "This doesn't look like a SOC 2 report. What follows may not mean much."
    : report.type?.value === 'Type 1' && !report.results.length ? 'This is a Type 1 report. It looks at how controls were designed on one day, so there are no test results to read.'
    : !report.results.length ? 'I could not find a column of test results in this report. That does not mean every test passed. Please read Section 4 yourself.' : '';

  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(report)], { type: 'text/csv' })); a.download = `${loaded.name.replace(/\.pdf$/i, '')} findings.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const op = report.opinion;
  return (
    <main className={sheet ? 'work sheet-open' : 'work'}>
      <div className="read">
        <div className="file"><h1 ref={title} tabIndex={-1}>{loaded.name}</h1><div><button type="button" onClick={onAnother}>Read another</button>{report.results.length > 0 && <button type="button" onClick={save}>Save as CSV</button>}</div></div>
        {problem && <p className="error" role="alert">{problem}</p>}
        {op ? (
          <button type="button" className={`opinion ${op.value}`} onClick={() => show({ page: (op.conflict && op.basisPage) || op.page, boxes: [] })}>
            <strong>{OPINION[op.value][0]}</strong><span>{op.conflict ? 'The report has a section that explains why the opinion is qualified, but the opinion itself reads as if nothing was wrong. Ask the auditor which one holds.' : OPINION[op.value][1]}</span>
            {op.basis && <q>{clip(op.basis, 420)}</q>}
            <small>Page {(op.conflict && op.basisPage) || op.page}</small>
          </button>
        ) : <p className="opinion none"><strong>No opinion found</strong><span>The auditor's opinion may be on a page without readable text.</span></p>}
        <dl className="facts">
          <FactRow label="Report" fact={report.type} show={show} /><FactRow label="Period" fact={report.period} show={show} /><FactRow label="Covers" fact={report.categories} show={show} />{report.auditor && <FactRow label="Auditor" fact={report.auditor} show={show} />}
          {op && op.emphasisPage > 0 && <div><dt>Emphasis of matter</dt><dd><button type="button" className="link" onClick={() => show({ page: op.emphasisPage, boxes: [] })}>page {op.emphasisPage}</button></dd></div>}
          {report.responsePages[0] && <div><dt>Management's answer</dt><dd><button type="button" className="link" onClick={() => show({ page: report.responsePages[0], boxes: [] })}>starts on page {report.responsePages[0]}</button></dd></div>}
        </dl>
        {report.results.length > 0 && (
          <p className="tally">
            {cells ? <><b>{cells}</b> failed {cells === 1 ? 'test' : 'tests'}{found.length < cells && <> ({found.length} different {found.length === 1 ? 'finding' : 'findings'}, some on several rows)</>}. </> : <>No failed tests. </>}
            {nt > 0 && <><b>{nt}</b> not tested. </>}<b>{clean}</b> clean.
          </p>
        )}
        {report.unread.length > 0 && (
          <p className="error" role="alert">I found no result for {report.unread.length === 1 ? 'one control' : `${report.unread.length} controls`}. Please look at {report.unread.slice(0, 6).map((u, i) => <span key={u.control}>{i > 0 && ', '}<button type="button" className="link" onClick={() => show({ page: u.page, boxes: [] })}>{u.control} on page {u.page}</button></span>)}{report.unread.length > 6 && ' and the rest'}.</p>
        )}
        <div className="tabs" role="tablist" aria-label="What to show" onKeyDown={e => {
          const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return;
          const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')]; const next = all[(all.findIndex(b => b.getAttribute('aria-selected') === 'true') + step + all.length) % all.length]; next.focus(); next.click();
        }}>
          <TabButton id="found" tab={tab} set={setTab}>Failed tests</TabButton>
          <TabButton id="not-tested" tab={tab} set={setTab}>Not tested</TabButton>
          {loaded.headstart && <TabButton id="headstart" tab={tab} set={setTab}>Same file in Headstart</TabButton>}
        </div>
        <div role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
          {tab === 'found' && (found.length ? <Groups list={found} show={show} isShown={isShown} /> : <p className="empty">{report.results.length ? `All ${clean} results that were tested came back clean.` : 'Nothing to show.'}</p>)}
          {tab === 'not-tested' && (untested.length ? <><p className="empty">The auditor gave these no verdict, usually because nothing happened in the period or another company runs the control.</p><Groups list={untested} show={show} isShown={isShown} /></> : <p className="empty">{report.results.length ? 'The auditor gave a verdict on every test.' : 'Nothing to show.'}</p>)}
          {tab === 'headstart' && loaded.headstart && <Headstart loaded={loaded} found={cells} />}
        </div>
      </div>
      <Viewer loaded={loaded} target={target} onPage={page => setTarget({ ...target, page })} open={sheet} onClose={closeSheet} />
    </main>
  );
}

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + ' …');
const at = (r: Result): Target => ({ page: r.page, boxes: r.boxes });

function TabButton({ id, tab, set, children }: { id: Tab; tab: Tab; set: (t: Tab) => void; children: React.ReactNode }) {
  return <button type="button" role="tab" id={`tab-${id}`} aria-controls="panel" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => set(id)}>{children}</button>;
}

function FactRow({ label, fact, show }: { label: string; fact: Fact; show: (t: Target) => void }) {
  return <div><dt>{label}</dt><dd>{fact ? <>{fact.value[0].toUpperCase() + fact.value.slice(1)} <button type="button" className="link" onClick={() => show({ page: fact.page, boxes: [] })}>p. {fact.page}</button></> : <span className="quiet">not found</span>}</dd></div>;
}

function Groups({ list, show, isShown }: { list: Group[]; show: (t: Target) => void; isShown: (r: Result) => boolean }) {
  return (
    <ol className="groups">
      {list.map(g => (
        <li key={g.key} className={g.cells.some(isShown) ? 'group on' : 'group'}>
          <button type="button" className="group-words" onClick={() => show(at(g.cells[0]))}>{g.words}</button>
          {g.kind === 'no-evidence' && <p className="note">The auditor was not given what was needed to test this.</p>}
          <ul>
            {g.cells.map((r, i) => <li key={i}><button type="button" className="place" aria-pressed={isShown(r)} onClick={() => show(at(r))}><b>{r.control || r.criterion || 'Row'}</b> p. {r.page}</button>{r.boxes.some(b => b.page === r.page + 1) && <button type="button" className="place" onClick={() => show({ page: r.page + 1, boxes: r.boxes })}>goes on, p. {r.page + 1}</button>}</li>)}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Headstart({ loaded, found }: { loaded: Loaded; found: number }) {
  const h = loaded.headstart!; const n = h.exceptions.length;
  return (
    <div className="headstart">
      <p>This is Mycroft's own scanner, version 1.3.0, running here on the same file without its optional Gemma step.</p>
      <dl className="facts">
        <div><dt>Opinion</dt><dd className="quiet">not reported</dd></div>
        <div><dt>Report</dt><dd>{h.reportType}</dd></div><div><dt>Period</dt><dd>{h.period || <span className="quiet">not found</span>}</dd></div>
        <div><dt>Covers</dt><dd>{h.categories.map(c => (c === 'processing' ? 'processing integrity' : c)).join(', ')}</dd></div>
      </dl>
      <p className="tally"><b>{n}</b> {n === 1 ? 'exception' : 'exceptions'} listed. This reader found <b>{found}</b> failed {found === 1 ? 'test' : 'tests'}.</p>
      {n > 0 && <ol className="groups plain">{h.exceptions.map((e, i) => <li key={i} className="group"><p>{e.text}</p><p className="note">Filed under {e.criterion || 'no criterion'}, {e.confidence} confidence</p></li>)}</ol>}
    </div>
  );
}

