import type { ReactNode } from 'react';
import study from '../study/results.json';
import { text } from './content';

/** Turns [words](https://...) into links. Nothing else in content.md is markup. */
export function Words({ line }: { line: string }): ReactNode {
  return line.split(/(\[[^\]]+\]\(https?:[^)]+\))/).map((part, i) => {
    const m = /^\[([^\]]+)\]\((https?:[^)]+)\)$/.exec(part);
    return m ? <a key={i} href={m[2]} target="_blank" rel="noreferrer">{m[1]}</a> : part;
  });
}
const Paras = ({ name }: { name: string }) => <>{text(name).map((l, i) => <p key={i}><Words line={l} /></p>)}</>;

export function Study() {
  const rows = study.reports.filter(r => r.findings > 0).sort((a, b) => b.findings - a.findings);
  return (
    <section className="study" id="study">
      <div className="prose"><h2>{text('why-title')[0]}</h2><Paras name="why" /></div>
      <figure className="chart">
        <figcaption><h3>{text('chart-title')[0]}</h3><p>{text('chart-note')[0]}</p>
          <ul className="legend"><li><i className="sq found" /> Both read it ({study.totals.headstart})</li><li><i className="sq missed" /> Only this reader ({study.totals.reader - study.totals.headstart})</li></ul>
        </figcaption>
        <p className="chart-head">Found by Headstart</p>
        <ol>
          {rows.map(r => (
            <li key={r.name}>
              <span className="chart-name">{r.name}{r.opinion !== 'unqualified' && <em> qualified opinion</em>}</span>
              <span className="squares" role="img" aria-label={`${r.findings} failed tests, Headstart found ${r.headstart}`}>
                {Array.from({ length: r.findings }, (_, i) => <i key={i} className={`sq ${i < r.headstart ? 'found' : 'missed'}`} />)}
              </span>
              <span className="chart-n">{r.headstart} of {r.findings}</span>
            </li>
          ))}
        </ol>
      </figure>
      <div className="prose"><Paras name="sealed" /><Paras name="effect" /><Paras name="gemma" /><h2>{text('limits-title')[0]}</h2><Paras name="limits" /><Paras name="reports" /></div>
    </section>
  );
}
