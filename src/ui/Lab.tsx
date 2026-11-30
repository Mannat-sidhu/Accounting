// The Lab: fill in a small business's statements cell by cell from a list of what happened. Practice mode has cell
// notes and checks whenever you like; test conditions have a clock, no notes and one check at the end.
import { useEffect, useMemo, useRef, useState } from 'react';
import { LAB_LEVELS, type CellMark, type LabExercise, type LabRow, type StatementId, labCells, labExercise, markLab } from '../content/lab';
import { parseNumber } from '../engine/format';
import { newSeed } from '../engine/rng';
import { bumpStreak, useGame } from './store';

const fmt = (n: number) => (Math.round(n) < 0 ? `(${Math.abs(Math.round(n)).toLocaleString('en-GB')})` : Math.round(n).toLocaleString('en-GB'));
const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.max(0, secs % 60)).padStart(2, '0')}`;
const ST_CLASS: Record<StatementId, string> = { is: 'st-is', cf: 'st-cf', bs: 'st-bs' };

export const labId = (level: number, n: number) => (n > 0 ? `${level}-${n}` : `${level}-fresh`);

// ---------------------------------------------------------------- hub

export function LabHub() {
  const { save, go } = useGame();
  const [test, setTest] = useState(false);
  const lab = save.lab ?? {};
  return (
    <>
      <section className="hero">
        <h1>The Lab</h1>
        <p>
          One small business, a numbered list of what happened, and the statements to fill in, cell by cell. Start with one statement, then link all three, then the working capital that pulls profit and cash apart, then a whole year as the exam sets it.
        </p>
        <div className="lab-mode" role="radiogroup" aria-label="How to play">
          <button type="button" role="radio" aria-checked={!test} className={!test ? 'on' : ''} onClick={() => setTest(false)}>
            Practice <span>cell notes, check as often as you like</span>
          </button>
          <button type="button" role="radio" aria-checked={test} className={test ? 'on' : ''} onClick={() => setTest(true)}>
            Test conditions <span>a clock, no notes, one check</span>
          </button>
        </div>
      </section>
      <div className="lab-levels">
        {LAB_LEVELS.map((L) => {
          const fresh = lab[labId(L.level, 0)];
          return (
            <article className="lab-level" key={L.level}>
              <div className="lab-level-head">
                <span className="lab-level-num">Level {L.level}</span>
                <h2>{L.title}</h2>
              </div>
              <p className="muted">{L.blurb}</p>
              <div className="lab-chips">
                {Array.from({ length: L.count }, (_, i) => i + 1).map((n) => {
                  const r = lab[labId(L.level, n)];
                  return (
                    <button
                      type="button"
                      key={n}
                      className={`lab-chip${r ? (r.best >= 0.999 ? ' full' : ' tried') : ''}`}
                      aria-label={`Level ${L.level}, exercise ${n}${r ? `, best ${Math.round(r.best * 100)}%` : ''}`}
                      onClick={() => go({ name: 'lab-play', level: L.level, n, seed: L.level * 1000 + n, test })}
                    >
                      {n}
                      {r && <small>{Math.round(r.best * 100)}%</small>}
                    </button>
                  );
                })}
                <button type="button" className="btn ghost small" onClick={() => go({ name: 'lab-play', level: L.level, n: 0, seed: newSeed(), test })}>
                  A fresh business →
                </button>
              </div>
              {fresh && <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>Fresh businesses: {fresh.tries} played · best {Math.round(fresh.best * 100)}%</p>}
            </article>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- one exercise

function Statement({ s, typed, marks, reveal, locked, onType, onFocus, inputRef, active }: {
  s: LabExercise['statements'][number];
  typed: Record<string, string>;
  marks: Record<string, CellMark> | null;
  reveal: boolean;
  locked: boolean;
  onType: (key: string, v: string) => void;
  onFocus: (key: string) => void;
  inputRef: (key: string) => (el: HTMLInputElement | null) => void;
  active: string | null;
}) {
  return (
    <section className={`lab-st ${ST_CLASS[s.id]}`} aria-label={s.title}>
      <header>
        <h2>{s.title}</h2>
        <p>{s.sub}</p>
      </header>
      <table>
        <thead>
          <tr>
            <th scope="col">€</th>
            <th scope="col" className="amt">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {s.rows.map((r) => {
            if (r.kind === 'head')
              return (
                <tr key={r.key} className="head">
                  <th colSpan={2} scope="rowgroup">
                    {r.label}
                  </th>
                </tr>
              );
            if (r.kind === 'given')
              return (
                <tr key={r.key} className="given" onClick={() => onFocus(r.key)}>
                  <td>{r.label}</td>
                  <td className="amt">{fmt(r.value)}</td>
                </tr>
              );
            const m = marks?.[r.key];
            const show = reveal && m && m !== 'ok' && m !== 'ecf';
            return (
              <tr key={r.key} className={`${r.kind === 'total' ? 'total' : ''}${active === r.key ? ' active' : ''}`}>
                <td>{r.label}</td>
                <td className={`amt cell${m ? ` m-${m}` : ''}`}>
                  <input
                    ref={inputRef(r.key)}
                    inputMode="decimal"
                    autoComplete="off"
                    aria-label={`${s.title}: ${r.label}`}
                    value={typed[r.key] ?? ''}
                    readOnly={locked}
                    onChange={(e) => onType(r.key, e.target.value)}
                    onFocus={() => onFocus(r.key)}
                  />
                  {show && <span className="lab-answer">{fmt(r.value)}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function LabPlayer({ level, n, seed, test }: { level: number; n: number; seed: number; test: boolean }) {
  const { save, setSave, go } = useGame();
  const ex = useMemo(() => labExercise(level, n, seed), [level, n, seed]);
  const meta = LAB_LEVELS[level - 1];
  const cells = useMemo(() => labCells(ex), [ex]);
  const rowsByKey = useMemo(() => Object.fromEntries(ex.statements.flatMap((s) => s.rows).map((r) => [r.key, r])) as Record<string, LabRow>, [ex]);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, CellMark> | null>(null);
  const [reveal, setReveal] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [endsAt] = useState(() => Date.now() + ex.minutes * 60_000);
  const [now, setNow] = useState(Date.now());
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const locked = test && marks !== null;

  const numbers = () => Object.fromEntries(cells.map((r) => [r.key, parseNumber(typed[r.key] ?? '')]));
  const score = marks ? cells.filter((r) => marks[r.key] === 'ok' || marks[r.key] === 'ecf').length : 0;

  const check = () => {
    const m = markLab(ex, numbers());
    setMarks(m);
    const got = cells.filter((r) => m[r.key] === 'ok' || m[r.key] === 'ecf').length / cells.length;
    const id = labId(level, n);
    setSave((s) => {
      const prev = s.lab?.[id];
      return bumpStreak({ ...s, lab: { ...s.lab, [id]: { best: Math.max(prev?.best ?? 0, got), at: Date.now(), tries: (prev?.tries ?? 0) + 1, testBest: test ? Math.max(prev?.testBest ?? 0, got) : prev?.testBest } } });
    });
  };

  useEffect(() => {
    if (!test || marks) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [test, marks]);
  useEffect(() => {
    if (test && !marks && now >= endsAt) check();
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const order = cells.map((r) => r.key);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    const i = order.indexOf(active ?? '');
    const next = order[i + 1];
    if (next) refs.current[next]?.focus();
  };

  const note = (() => {
    if (!active) return null;
    const r = rowsByKey[active];
    if (!r) return null;
    const m = marks?.[active];
    if (r.kind === 'given') return { title: r.label, text: r.how };
    if (marks && (m === 'ok' || m === 'ecf')) return { title: r.label, text: `${m === 'ecf' ? 'Right for your own figures. ' : ''}${r.why}`, tone: 'good' };
    if (marks && reveal) return { title: r.label, text: `${r.how} ${r.why}`, tone: 'bad' };
    if (test && !marks) return { title: r.label, text: 'Notes are off under test conditions.' };
    return { title: r.label, text: r.how };
  })();

  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  const total = LAB_LEVELS[level - 1].count;
  const nextN = n > 0 && n < total ? n + 1 : 0;
  const pct = marks ? Math.round((score / cells.length) * 100) : 0;

  return (
    <div className="lab" onKeyDown={onKey}>
      <aside className="lab-brief">
        <div className="spread">
          <div className="eyebrow">
            Level {level}: {meta.title} · {n > 0 ? `exercise ${n} of ${total}` : 'a fresh business'}
            {test ? ' · test conditions' : ''}
          </div>
          {test && !marks && <span className={`exam-clock${left < 120 ? ' low' : ''}`}>⏱ {clock(left)}</span>}
        </div>
        <h1>{ex.title}</h1>
        <p className="lab-lead">{ex.lead}</p>
        <h3>What happened</h3>
        <p className="muted" style={{ margin: '0 0 6px', fontSize: 13.5 }}>
          {ex.business.name} is {ex.business.what}. This is {ex.period}.
        </p>
        <ol className="lab-story">
          {ex.story.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        {ex.opening && (
          <table className="lab-opening">
            <caption>Balance sheet at 1 January (€)</caption>
            <tbody>
              {ex.opening.map(([label, v]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td className="amt">{fmt(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {ex.notes.map((t, i) => (
          <p key={i} className="lab-note">
            {t}
          </p>
        ))}
        <div className={`lab-cellnote${note?.tone ? ` ${note.tone}` : ''}`} aria-live="polite">
          <h3>Cell notes</h3>
          {note ? (
            <>
              <strong>{note.title}</strong>
              <p>{note.text}</p>
            </>
          ) : (
            <p>Click any cell to see how it’s built. After you check, correct cells explain themselves.</p>
          )}
        </div>
        <div className="lab-actions">
          {!locked && (
            <button type="button" className="btn" onClick={check}>
              {marks ? 'Check again' : test ? 'Hand it in' : 'Check'}
            </button>
          )}
          {marks && (
            <button type="button" className="btn ghost" onClick={() => setReveal((r) => !r)}>
              {reveal ? 'Hide the answers' : 'Show the answers'}
            </button>
          )}
        </div>
        {marks && (
          <div className={`lab-score${pct >= 80 ? ' good' : ''}`} role="status">
            <strong>
              {score} of {cells.length} cells right
            </strong>{' '}
            ({pct}%).{' '}
            {pct === 100 ? 'Every cell. The three statements tell one story.' : pct >= 80 ? 'Nearly there: click a red cell to see how it’s built.' : 'Click a red cell for its note, then try again.'}
            {Object.values(marks).includes('ecf') && ' Amber cells were wrong only because of an earlier slip, so they still count.'}
          </div>
        )}
        <div className="lab-actions">
          <button type="button" className="link" onClick={() => go({ name: 'lab' })}>
            ← The Lab
          </button>
          <span className="spacer" />
          {marks && (
            <button type="button" className="btn ghost small" onClick={() => go({ name: 'lab-play', level, n: nextN, seed: nextN ? level * 1000 + nextN : newSeed(), test })}>
              {nextN ? `Exercise ${nextN} →` : 'A fresh business →'}
            </button>
          )}
        </div>
        {save.lab?.[labId(level, n)] && !marks && <p className="muted" style={{ fontSize: 12.5 }}>Your best here so far: {Math.round(save.lab[labId(level, n)].best * 100)}%.</p>}
      </aside>
      <div className={`lab-sheets n${ex.statements.length}`}>
        {ex.statements.map((s) => (
          <Statement
            key={s.id}
            s={s}
            typed={typed}
            marks={marks}
            reveal={reveal}
            locked={locked}
            active={active}
            onType={(k, v) => setTyped((t) => ({ ...t, [k]: v }))}
            onFocus={setActive}
            inputRef={(k) => (el) => {
              refs.current[k] = el;
            }}
          />
        ))}
        <p className="lab-small">{ex.business.name} is a made-up business; all figures are illustrative.</p>
      </div>
    </div>
  );
}
