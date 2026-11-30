// App shell: status bar, news line, and the screens.
import { useEffect, useMemo, useRef, useState } from 'react';
import { chStyle } from './theme';
import { ACTS, ALL_CONCEPT_IDS, CHARACTERS, CONCEPTS, findSession } from '../content';
import { chapterTest, reviewTest } from '../content/papers';
import { eur, eurSigned } from '../engine/format';
import { newSeed } from '../engine/rng';
import { conceptState, intervalScale, isDue, stageOf, weakest } from '../engine/mastery';
import { STARTING_VALUE, exportSave, freshSave, importSave } from '../engine/save';
import type { Act, Stage } from '../engine/types';
import { DrillPlayer } from './Drill';
import { LabHub, LabPlayer } from './Lab';
import { ExamHub, PaperPlayer } from './Exam';
import { Notes } from './Notes';
import { Overlays, STAGE_LABEL } from './Overlays';
import { BossPlayer, PracticePlayer, SessionPlayer } from './Play';
import { Portrait } from './Portrait';
import { Stars, starsFor } from './Stars';
import { useGame, useTicker, type Screen } from './store';

/** Floating +€/−€ chip whenever the house's value moves. */
function useValueToast(value: number) {
  const [toast, setToast] = useState<{ delta: number; key: number } | null>(null);
  const prev = useRef(value);
  useEffect(() => {
    const d = value - prev.current;
    prev.current = value;
    if (Math.abs(d) < 0.5) return;
    setToast({ delta: d, key: Date.now() });
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [value]);
  return toast;
}

function TopBar() {
  const { save, screen, go, back, canGoBack, openFormulas } = useGame();
  const toast = useValueToast(save.value);
  const value = useTicker(save.value);
  const cash = useTicker(save.cash);
  const latest = save.news[0];
  const playing = screen.name === 'play' ? findSession(screen.sessionId) : null;
  const navItem = (label: string, target: Screen, active: boolean, className?: string) => (
    <button type="button" className={className} aria-current={active ? 'page' : undefined} onClick={() => go(target)}>
      {label}
    </button>
  );
  return (
    <header className="topbar">
      <div className="topbar-inner">
        {canGoBack && (
          <button type="button" className="back-btn" onClick={back} aria-label="Back">
            ←
          </button>
        )}
        <button type="button" className="brand" onClick={() => go({ name: 'map' })}>
          <small>{playing ? `Chapter ${playing.act.numeral} · ${playing.session.title}` : 'A fashion house'}</small>
          {save.houseName}
        </button>
        <div className="metrics" aria-live="polite">
          <div className="metric primary">
            <div className="label">House value</div>
            <div className="value">{eur(value)}</div>
            {toast && (
              <span key={toast.key} className={`value-toast ${toast.delta > 0 ? 'up' : 'down'}`}>
                {eurSigned(toast.delta)}
              </span>
            )}
          </div>
          <div className="metric">
            <div className="label">Cash</div>
            <div className="value">{eur(cash)}</div>
          </div>
          <div className="metric">
            <div className="label">Streak</div>
            <div className="value">
              {save.streak.count > 0 ? '🔥 ' : ''}
              {save.streak.count} {save.streak.count === 1 ? 'day' : 'days'}
            </div>
          </div>
        </div>
        <button type="button" className="fab-formulas" onClick={() => openFormulas(true)}>
          <span className="f">ƒ</span> Formulas
        </button>
        <nav className="nav" aria-label="Main">
          {navItem('Map', { name: 'map' }, screen.name === 'map', 'nav-map')}
          {navItem('Lab', { name: 'lab' }, screen.name === 'lab' || screen.name === 'lab-play')}
          {navItem('Notes', { name: 'notes' }, screen.name === 'notes')}
          {navItem('Exam', { name: 'exam' }, screen.name === 'exam' || screen.name === 'paper')}
          {navItem('Progress', { name: 'progress' }, screen.name === 'progress')}
          {navItem('Settings', { name: 'settings' }, screen.name === 'settings')}
        </nav>
      </div>
      {latest && (
        <div className="newsline">
          <div className="newsline-inner">
            <span className="tag">Latest</span>
            <span className="text">{latest.news}</span>
            {latest.delta !== 0 && (
              <span className={`delta ${latest.delta > 0 ? 'up' : 'down'}`}>
                {eurSigned(latest.delta)} ({latest.delta > 0 ? '+' : '−'}
                {Math.abs((latest.delta / Math.max(1, save.value - latest.delta)) * 100).toFixed(1)}%)
              </span>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

// ---------------------------------------------------------------- act map

function actProgress(act: Act, sessions: Record<string, unknown>) {
  const done = act.sessions.filter((s) => sessions[s.id]).length;
  return { done, total: act.sessions.length };
}

function Cast() {
  const ids = ['margaux', 'theo', 'idris', 'aoife', 'niamh', 'ferriter'] as const;
  return (
    <div className="cast">
      {ids.map((id) => (
        <div className="cast-card" key={id}>
          <Portrait who={id} size={56} />
          <div>
            <strong>{CHARACTERS[id].name}</strong>
            <span className="muted">{CHARACTERS[id].role}</span>
            <p>{CHARACTERS[id].vibe}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Three doors for the day: the drill, a mock paper, the notes. */
function Today() {
  const { save, go } = useGame();
  const now = Date.now();
  const due = ALL_CONCEPT_IDS.filter((id) => isDue(save, id, now)).length;
  const met = ALL_CONCEPT_IDS.filter((id) => stageOf(save, id) !== 'locked').length;
  const daysLeft = Math.ceil((new Date(save.settings.examDate + 'T09:00:00').getTime() - now) / 86_400_000);
  const last = save.exams[0];
  return (
    <div className="today" aria-label="Today">
      <button type="button" className="today-card" disabled={met === 0} onClick={() => go({ name: 'drill' })}>
        <span className="today-tag">Today · 5 minutes</span>
        <strong>Daily drill</strong>
        <span>{met === 0 ? 'Unlocks after your first episode' : `Six quick questions on what needs it most${due ? ` · ${due} pop ${due === 1 ? 'quiz' : 'quizzes'} due` : ''}`}</span>
      </button>
      <button type="button" className="today-card" onClick={() => go({ name: 'exam' })}>
        <span className="today-tag">{daysLeft > 0 ? `${daysLeft} days to go` : 'Exam practice'}</span>
        <strong>Mock exam</strong>
        <span>{last ? `Last attempt: ${Math.round((last.score / last.max) * 100)}%` : 'Sit a full paper against the clock'}</span>
      </button>
      <button type="button" className="today-card" onClick={() => go({ name: 'notes' })}>
        <span className="today-tag">Look it up</span>
        <strong>Notes</strong>
        <span>Every idea in plain English, plus a jargon buster</span>
      </button>
    </div>
  );
}

function ActMap() {
  const { save, go } = useGame();
  const resume = save.resume ? findSession(save.resume.sessionId) : null;
  const testMinutes = useMemo(() => Object.fromEntries(ACTS.map((a) => [a.number, a.draft ? 0 : chapterTest(a, 1).minutes])), []);
  const reviewMinutes = useMemo(() => Object.fromEntries(ACTS.map((a) => [a.number, a.draft || a.number < 2 ? 0 : reviewTest(a.number, 1).minutes])), []);
  // Topics up to the mid-term are refreshers, so the suggested start is the first unplayed core episode (cash flow).
  const firstOpen =
    ACTS.filter((a) => !a.draft && !a.refresher)
      .flatMap((a) => a.sessions)
      .find((s) => !save.sessions[s.id]) ??
    ACTS.filter((a) => !a.draft)
      .flatMap((a) => a.sessions)
      .find((s) => !save.sessions[s.id]);
  return (
    <>
      <section className="hero">
        <h1>{save.houseName}</h1>
        <p>Year one is over. Now read the books: where the profit came from, where the cash went, and what to do next. Every good call moves the house’s value.</p>
        <p className="muted" style={{ fontSize: 14 }}>
          Chapters I–III are quick refreshers; play them in any order, or skip them. Chapter IV starts cash flow from scratch. Know a chapter already? Take its test and, if you pass, you move straight on.
        </p>
        {resume ? (
          <button type="button" className="btn big" onClick={() => go({ name: 'play', sessionId: resume.session.id })}>
            Carry on: {resume.session.title} →
          </button>
        ) : firstOpen ? (
          <button type="button" className="btn big" onClick={() => go({ name: 'play', sessionId: firstOpen.id })}>
            {save.sessionsPlayed === 0 ? 'Start here' : 'Play'}: {firstOpen.title} →
          </button>
        ) : null}
      </section>
      <Today />

      <div className="chapters">
        {ACTS.map((act) => {
          const { done, total } = actProgress(act, save.sessions);
          const open = !act.draft;
          const bossOpen = open && act.boss && done === total;
          if (!open)
            return (
              <article key={act.number} className="chapter locked" style={chStyle(act.number)}>
                <span className="chapter-n">{act.numeral}</span>
                <div>
                  <h2>{act.title}</h2>
                  <p className="muted">{act.blurb}</p>
                </div>
                <span className="soon">Coming soon</span>
              </article>
            );
          return (
            <article key={act.number} className="chapter open" style={chStyle(act.number)}>
              <div className="chapter-head">
                <span className="chapter-n">{act.numeral}</span>
                <div>
                  <div className="eyebrow">
                    Chapter {act.numeral} · {done} of {total} episodes{act.refresher ? ' · refresher' : ''}
                  </div>
                  <h2>{act.title}</h2>
                  <p className="muted">{act.blurb}</p>
                </div>
              </div>
              <ol className="path">
                {act.sessions.map((s, i) => {
                  const rec = save.sessions[s.id];
                  // Every chapter is open from the start (the player chooses the order); episodes within one run in order.
                  const unlocked = i === 0 || !!save.sessions[act.sessions[i - 1].id] || !!rec;
                  const current = unlocked && !rec;
                  return (
                    <li key={s.id} className={`node${rec ? ' done' : ''}${current ? ' current' : ''}${!unlocked ? ' locked' : ''}`}>
                      <button
                        type="button"
                        className="node-dot"
                        disabled={!unlocked}
                        onClick={() => go({ name: 'play', sessionId: s.id })}
                        aria-label={`${rec ? 'Replay' : 'Play'} episode ${i + 1}: ${s.title}`}
                      >
                        {rec ? '✓' : unlocked ? i + 1 : '🔒'}
                      </button>
                      <div className="node-title">{s.title}</div>
                      <div className="node-sub">{rec ? rec.testedOut ? 'Tested out ✓' : <Stars n={starsFor(rec.score, rec.max)} /> : s.blurb}</div>
                    </li>
                  );
                })}
                {act.boss && (
                  <li className={`node boss${save.bosses[act.number] ? ' done' : ''}${bossOpen && !save.bosses[act.number] ? ' current' : ''}${!bossOpen ? ' locked' : ''}`}>
                    <button
                      type="button"
                      className="node-dot"
                      disabled={!bossOpen}
                      onClick={() => go({ name: 'boss', act: act.number })}
                      aria-label={`Boss level: ${act.boss.title}`}
                    >
                      {bossOpen ? '♛' : '🔒'}
                    </button>
                    <div className="node-title">Boss: {act.boss.title}</div>
                    <div className="node-sub">
                      {save.bosses[act.number] ? (
                        save.bosses[act.number].testedOut ? 'Tested out ✓' : <Stars n={starsFor(save.bosses[act.number].score, save.bosses[act.number].max)} />
                      ) : (
                        'No help from Margaux.'
                      )}
                    </div>
                  </li>
                )}
              </ol>
              {done > 0 && act.number >= 2 && !act.draft && (
                <div className="test-out">
                  <div>
                    <strong>Mixed review.</strong>
                    <span className="muted"> Chapters I to {act.numeral} together, about {reviewMinutes[act.number]} minutes. The questions don’t say which chapter they’re from, and some need several at once.</span>
                  </div>
                  <button type="button" className="btn ghost small" onClick={() => go({ name: 'paper', kind: `review-${act.number}`, seed: newSeed() })}>
                    Review I–{act.numeral}
                  </button>
                </div>
              )}
              {!(done === total && (!act.boss || save.bosses[act.number])) && (
                <div className="test-out">
                  <div>
                    <strong>Already know this?</strong>
                    <span className="muted"> One question on every idea, about {testMinutes[act.number]} minutes. Score 75% and the chapter is ticked off.</span>
                  </div>
                  <button type="button" className="btn ghost small" onClick={() => go({ name: 'paper', kind: `chapter-${act.number}`, seed: newSeed() })}>
                    Test out of Chapter {act.numeral}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <h2 className="section-title">The cast</h2>
      <Cast />
    </>
  );
}

// ---------------------------------------------------------------- progress

function Progress() {
  const { save, openLesson, go } = useGame();
  const now = Date.now();
  const stages: Stage[] = ['new', 'practising', 'common'];
  const due = ALL_CONCEPT_IDS.filter((id) => isDue(save, id, now));
  const weak = weakest(save, ALL_CONCEPT_IDS);
  const daysLeft = Math.ceil((new Date(save.settings.examDate + 'T09:00:00').getTime() - now) / 86_400_000);
  return (
    <>
      <section className="hero">
        <h1>How you’re doing</h1>
        <p>
          {daysLeft > 0 ? `${daysLeft} days to go.` : 'The big day has passed.'} Pop quizzes come round every so often to keep things fresh
          {intervalScale(save.settings.examDate, now) < 1 ? ', a bit more often as the date gets closer' : ''}.
        </p>
      </section>
      {ACTS.filter((a) => a.concepts.length).map((a) => (
        <section key={a.number}>
          <div className="eyebrow">
            Chapter {a.numeral} · {a.title}
          </div>
          <div className="stat-grid">
            {stages.map((st) => (
              <div key={st}>
                <div className={`stage ${st}`}>{STAGE_LABEL[st]}</div>
                <div className="big-number">{a.concepts.filter((id) => stageOf(save, id) === st).length}</div>
              </div>
            ))}
            <div>
              <div className="stage locked">Not yet met</div>
              <div className="big-number">{a.concepts.filter((id) => stageOf(save, id) === 'locked').length}</div>
            </div>
          </div>
        </section>
      ))}
      <div className="play" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 32 }}>
        <section>
          <h2 style={{ fontSize: 22 }}>Pop quizzes waiting</h2>
          {due.length ? (
            <ul className="ledger" style={{ listStyle: 'none', padding: 0 }}>
              {due.map((id) => (
                <li key={id} className="spread" style={{ padding: '10px 0', borderBottom: '1px solid var(--rule)' }}>
                  <span>{CONCEPTS[id].name}</span>
                  <button type="button" className="btn small" onClick={() => go({ name: 'practice', concept: id })}>
                    Take it
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing waiting. They’ll pop up at the end of episodes.</p>
          )}
        </section>
        <section>
          <h2 style={{ fontSize: 22 }}>Shakiest ideas</h2>
          {weak.length ? (
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {weak.map(({ id, c }) => (
                <li key={id} className="spread" style={{ padding: '10px 0', borderBottom: '1px solid var(--rule)' }}>
                  <button type="button" className="link" onClick={() => openLesson(id)}>
                    {CONCEPTS[id].name}
                  </button>
                  <span className="muted num-tab" style={{ fontSize: 13 }}>
                    {c.cleanAttempts}/{c.attempts} clean{c.lapses ? ` · ${c.lapses} slipped` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing played yet.</p>
          )}
        </section>
      </div>
      <p className="muted" style={{ marginTop: 28, fontSize: 13 }}>
        Value since you opened: {eurSigned(save.value - STARTING_VALUE)} · Episodes played: {save.sessionsPlayed} · Ideas met:{' '}
        {ALL_CONCEPT_IDS.filter((id) => conceptState(save, id).stage !== 'locked').length} of {ALL_CONCEPT_IDS.length}
      </p>
    </>
  );
}

// ---------------------------------------------------------------- settings

function Settings() {
  const { save, setSave, go } = useGame();
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <section className="hero">
        <h1>Settings</h1>
      </section>
      <div className="form-row">
        <label htmlFor="house">Name of the house</label>
        <input
          id="house"
          className="text-input"
          value={save.houseName}
          maxLength={40}
          onChange={(e) => setSave((s) => ({ ...s, houseName: e.target.value || 'Atelier Noor' }))}
        />
      </div>
      <div className="form-row">
        <label htmlFor="exam">Your accounts deadline (pop quizzes speed up as it gets close)</label>
        <input
          id="exam"
          type="date"
          className="text-input"
          value={save.settings.examDate}
          onChange={(e) => e.target.value && setSave((s) => ({ ...s, settings: { ...s.settings, examDate: e.target.value } }))}
        />
      </div>
      <div className="form-row">
        <label htmlFor="theme">Appearance</label>
        <select
          id="theme"
          className="text-input"
          value={save.settings.theme}
          onChange={(e) => setSave((s) => ({ ...s, settings: { ...s.settings, theme: e.target.value as 'system' } }))}
        >
          <option value="system">Match this device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>

      <h2 style={{ fontSize: 22, marginTop: 34 }}>Your save file</h2>
      <p className="muted" style={{ maxWidth: 560 }}>
        Progress saves in this browser. Export a copy to keep it safe, or to carry on in another browser.
      </p>
      <div className="row">
        <button type="button" className="btn" onClick={() => exportSave(save)}>
          Export progress
        </button>
        <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
          Import progress
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const data = await importSave(f);
              if (!window.confirm('Replace the progress on this device with the imported file?')) return;
              setSave(() => data);
              setMsg('Progress imported.');
            } catch {
              setMsg('That file could not be read as progress for this game. (Finance-game saves are kept separately.)');
            }
            e.target.value = '';
          }}
        />
      </div>
      {msg && (
        <p className="muted" role="status" style={{ marginTop: 10 }}>
          {msg}
        </p>
      )}

      <h2 style={{ fontSize: 22, marginTop: 34 }}>The classic version</h2>
      <p className="muted" style={{ maxWidth: 560 }}>
        The game as it was before the linked books, with its separate case companies. It keeps its own progress, so nothing you do there changes this version.
      </p>
      <a className="btn ghost" href="./v1/">
        Open the classic version
      </a>

      <h2 style={{ fontSize: 22, marginTop: 34 }}>Start again</h2>
      <p className="muted">Wipes all progress on this device. Export first if you might want it back.</p>
      <button
        type="button"
        className="btn ghost"
        onClick={() => {
          if (window.confirm('Delete all progress on this device and start again?')) {
            setSave(() => freshSave(save.houseName));
            go({ name: 'map' });
          }
        }}
      >
        Reset progress
      </button>
    </>
  );
}

// ---------------------------------------------------------------- welcome

function Welcome() {
  const { save, setSave, go } = useGame();
  return (
    <main className="page welcome">
      <div className="welcome-cast">
        {(['niamh', 'margaux', 'aoife'] as const).map((id) => (
          <Portrait key={id} who={id} size={id === 'margaux' ? 108 : 84} mood="happy" />
        ))}
      </div>
      <h1>Your fashion house has a year of books to read.</h1>
      <p className="welcome-lede">
        A record year, a thin bank account, a bank that wants ratios and an auditor who wants evidence. Read the accounts, find the cash, make the calls. Every good call moves the house’s value.
      </p>
      <div className="form-row" style={{ margin: '28px auto 18px' }}>
        <label htmlFor="name">Name your house</label>
        <input id="name" className="text-input" value={save.houseName} maxLength={40} onChange={(e) => setSave((s) => ({ ...s, houseName: e.target.value }))} />
      </div>
      <button
        type="button"
        className="btn big"
        onClick={() => {
          setSave((s) => ({ ...s, houseName: s.houseName.trim() || 'Atelier Noor', createdAt: Date.now() }));
          go({ name: 'map' });
        }}
      >
        Open the doors →
      </button>
    </main>
  );
}

export function App() {
  const { screen } = useGame();
  if (screen.name === 'welcome') return <Welcome />;
  return (
    <div className="shell">
      <TopBar />
      <main className={`page${screen.name === 'lab-play' ? ' wide' : ''}`}>
        {screen.name === 'map' && <ActMap />}
        {screen.name === 'play' && <SessionPlayer key={screen.sessionId} sessionId={screen.sessionId} />}
        {screen.name === 'boss' && <BossPlayer actNumber={screen.act} />}
        {screen.name === 'practice' && <PracticePlayer key={screen.concept} concept={screen.concept} />}
        {screen.name === 'progress' && <Progress />}
        {screen.name === 'notes' && <Notes />}
        {screen.name === 'exam' && <ExamHub />}
        {screen.name === 'paper' && <PaperPlayer key={`${screen.kind}-${screen.seed}-${screen.test !== false}`} kind={screen.kind} seed={screen.seed} test={screen.test !== false} />}
        {screen.name === 'drill' && <DrillPlayer />}
        {screen.name === 'lab' && <LabHub />}
        {screen.name === 'lab-play' && <LabPlayer key={`${screen.level}-${screen.n}-${screen.seed}-${screen.test}`} level={screen.level} n={screen.n} seed={screen.seed} test={screen.test} />}
        {screen.name === 'settings' && <Settings />}
      </main>
      <Overlays />
    </div>
  );
}
