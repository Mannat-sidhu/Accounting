// Mock exams: pick a paper, sit it under exam conditions with one clock, then mark your written answers
// and read where the marks went, with a link back to the cheat card for every weak spot.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ACTS, CONCEPTS, PROBLEMS } from '../content';
import { CHAPTER_PREFIX, PAPER_KINDS, QUESTION_SETS, REVIEW_PREFIX, paperKind, totalMarks, type Paper, type PaperKind } from '../content/papers';
import { markBrief } from '../engine/grading';
import { TEST_OUT_PASS, testOutChapter } from '../engine/mastery';
import { newSeed } from '../engine/rng';
import type { BriefProblem, ConceptId } from '../engine/types';
import { Bubble } from './Chat';
import { RoundRunner, SelfMark, type RoundResult } from './Rounds';
import { bumpStreak, useGame } from './store';

const pctOf = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.max(0, secs % 60)).padStart(2, '0')}`;
const dayLabel = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const marks = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// ---------------------------------------------------------------- hub

export function ExamHub() {
  const { save } = useGame();
  const daysLeft = Math.ceil((new Date(save.settings.examDate + 'T09:00:00').getTime() - Date.now()) / 86_400_000);
  return (
    <>
      <section className="hero">
        <h1>Practice papers</h1>
        <p>
          Every paper and question here can be played two ways. <strong>Play it</strong>: help on, feedback after every move, no clock. <strong>Test conditions</strong>: one clock, no tips, no feedback until the end, then see where every mark went.
          {daysLeft > 0 ? ` ${daysLeft} days to your exam: Friday 11 December, 1 to 3pm, Blackrock Examination Hall.` : ''}
        </p>
        <p className="muted" style={{ fontSize: 14 }}>
          The real paper has four questions of 25 marks in 120 minutes. Three are computational with some written analysis (drawn from accounts, liquidity and ratios, CVP, cash budgeting and variances); the fourth is written, and you choose one of two options. The sheet gives you the ratios and the variance formulae, but <strong>not</strong> the CVP ones.
        </p>
      </section>
      <h2 className="section-title">Question by question</h2>
      <p className="muted" style={{ fontSize: 13.5, maxWidth: 620 }}>
        One 25-mark question at a time, each shaped like a question in your sample papers, with new numbers every time. About half an hour each under test conditions.
      </p>
      <div className="paper-list">
        {QUESTION_SETS.map((k) => (
          <PaperCard key={k.id} k={k} eyebrow={`Like ${k.like}`} />
        ))}
      </div>
      <h2 className="section-title">Whole papers</h2>
      <div className="paper-list">
        {PAPER_KINDS.map((k) => {
          const tries = save.exams.filter((e) => e.paper === k.id);
          const best = tries.reduce((m, e) => Math.max(m, pctOf(e.score, e.max)), 0);
          return (
            <article className="paper-card" key={k.id}>
              <div>
                <h2>{k.title}</h2>
                <p className="muted">{k.blurb}</p>
                {tries.length > 0 && (
                  <p className="muted" style={{ fontSize: 13 }}>
                    {tries.length} {tries.length === 1 ? 'attempt' : 'attempts'} · best {best}% · last {pctOf(tries[0].score, tries[0].max)}%
                  </p>
                )}
              </div>
              <PlayButtons kind={k.id} seed={() => (k.fixed ? 1 : newSeed())} tried={tries.length > 0} />
            </article>
          );
        })}
      </div>
      <h2 className="section-title">Mixed reviews: everything so far</h2>
      <p className="muted" style={{ fontSize: 13.5, maxWidth: 600 }}>
        Each one covers Chapter I up to the chapter named, with questions that don’t say which chapter they come from, and cases that need several topics at once. New numbers every time.
      </p>
      <div className="paper-list">
        {ACTS.filter((a) => a.number >= 2 && !a.draft).map((a) => {
          const id = `${REVIEW_PREFIX}${a.number}`;
          const k = paperKind(id)!;
          const tries = save.exams.filter((e) => e.paper === id);
          const best = tries.reduce((m, e) => Math.max(m, pctOf(e.score, e.max)), 0);
          return (
            <article className="paper-card" key={id}>
              <div>
                <h2>{k.title.replace('Review: ', '')}</h2>
                <p className="muted">About {k.minutes} minutes.</p>
                {tries.length > 0 && (
                  <p className="muted" style={{ fontSize: 13 }}>
                    {tries.length} {tries.length === 1 ? 'attempt' : 'attempts'} · best {best}% · last {pctOf(tries[0].score, tries[0].max)}%
                  </p>
                )}
              </div>
              <PlayButtons kind={id} seed={newSeed} tried={tries.length > 0} />
            </article>
          );
        })}
      </div>
      {save.exams.length > 0 && (
        <>
          <h2 className="section-title">Your attempts</h2>
          <table className="marks-table">
            <tbody>
              {save.exams.slice(0, 10).map((e) => (
                <tr key={e.at}>
                  <td>
                    {dayLabel(e.at)} · {e.title}
                    <span className="tagline">{Math.round(e.seconds / 60)} min</span>
                  </td>
                  <td className="num-tab">
                    {marks(e.score)} / {e.max} · {pctOf(e.score, e.max)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h2 className="section-title">Questions to try on paper</h2>
      <p className="muted" style={{ fontSize: 13.5, maxWidth: 560 }}>
        The game’s papers use new numbers. These are the questions from your own folder: do them yourself, then check your answers against the answer sheets.
      </p>
      <ul className="muted" style={{ fontSize: 14, maxWidth: 620, lineHeight: 1.6 }}>
        <li>Whole papers: Sample Exam One (Relax Ltd, ABC Ltd, Eureka Ltd, and the Irish Postal Service scorecard) and Sample Exam Two (Planning Ltd, Practice Ltd, Cashflow Ltd, and the annual report question). Sit them in 120 minutes.</li>
        <li>Variances: the Beltra Fine Foods class question, then Big Change and Tricky (Week 10, VA1 to VA15).</li>
        <li>Cash budgets: Week 9, BUD1 to BUD3.</li>
        <li>CVP: Week 6, CVP1 to CVP11 (remember the CVP formulae aren’t on the sheet).</li>
        <li>Liquidity: Week 5, Slowpay, Fastpay and Sluggish (LM1 to LM12).</li>
        <li>Preparing accounts: Week 1 to 4, DEF Limited.</li>
      </ul>
      <p className="muted" style={{ marginTop: 24, fontSize: 13.5, maxWidth: 560 }}>
        On the day you’ll have a non-programmable calculator and the sheet of key ratios and formulae. The sheet is the ƒ button at the top, as on the paper.
      </p>
    </>
  );
}

function PlayButtons({ kind, seed, tried }: { kind: string; seed: () => number; tried: boolean }) {
  const { go } = useGame();
  return (
    <div className="play-buttons">
      <button type="button" className="btn" onClick={() => go({ name: 'paper', kind, seed: seed(), test: false })}>
        {tried ? 'Play again' : 'Play it'} →
      </button>
      <button type="button" className="btn ghost small" onClick={() => go({ name: 'paper', kind, seed: seed(), test: true })}>
        Test conditions
      </button>
    </div>
  );
}

function PaperCard({ k, eyebrow }: { k: PaperKind; eyebrow?: string }) {
  const { save } = useGame();
  const tries = save.exams.filter((e) => e.paper === k.id);
  const best = tries.reduce((m, e) => Math.max(m, pctOf(e.score, e.max)), 0);
  return (
    <article className="paper-card">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{k.title}</h2>
        <p className="muted">{k.blurb}</p>
        {tries.length > 0 && (
          <p className="muted" style={{ fontSize: 13 }}>
            Under test conditions: {tries.length} {tries.length === 1 ? 'attempt' : 'attempts'} · best {best}% · last {pctOf(tries[0].score, tries[0].max)}%
          </p>
        )}
      </div>
      <PlayButtons kind={k.id} seed={newSeed} tried={tries.length > 0} />
    </article>
  );
}

// ---------------------------------------------------------------- sitting a paper

interface PartResult {
  score: number;
  max: number;
  written?: string;
  ticks: number[];
  review?: ReactNode;
  notReached?: boolean;
}

export function PaperPlayer({ kind, seed, test = true }: { kind: string; seed: number; test?: boolean }) {
  const { setSave, go, openLesson } = useGame();
  const def = paperKind(kind)!;
  const review = kind.startsWith(REVIEW_PREFIX);
  const chapter = kind.startsWith(CHAPTER_PREFIX) ? ACTS[Number(kind.slice(CHAPTER_PREFIX.length)) - 1] : null;
  const paper: Paper = useMemo(() => def.build(seed), [def, seed]);
  const parts = useMemo(() => paper.questions.flatMap((q, qi) => q.parts.map((p, pi) => ({ q, qi, p, pi }))), [paper]);
  const [phase, setPhase] = useState<'intro' | 'sitting' | 'report'>('intro');
  const [queue, setQueue] = useState<number[]>(() => parts.map((_, i) => i));
  const [results, setResults] = useState<Record<number, PartResult>>({});
  const [startedAt, setStartedAt] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [saved, setSaved] = useState(false);
  // Where the paper offers a choice (“answer A or B”), which option was picked.
  const [chosen, setChosen] = useState<Record<string, number>>({});
  /** Is this part one that counts? Before a choice is made, both options are open; in the report, an unmade choice counts option A. */
  const isActive = (i: number, report: boolean) => {
    const q = parts[i].q;
    if (!q.choice) return true;
    const c = chosen[q.choice.group];
    return c === undefined ? (report ? q.choice.option === 0 : true) : c === q.choice.option;
  };

  useEffect(() => {
    if (phase !== 'sitting') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const finishPaper = (res: Record<number, PartResult>) => {
    // Anything not attempted scores nothing.
    const filled = { ...res };
    parts.forEach((_, i) => {
      if (!filled[i]) filled[i] = { score: 0, max: 1, ticks: [], notReached: true };
    });
    setResults(filled);
    setStoppedAt(Date.now());
    setPhase('report');
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (test && phase === 'sitting' && now >= endsAt) finishPaper(results);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  const cur = queue[0];
  const part = cur !== undefined ? parts[cur] : null;

  const onPart = (r: RoundResult) => {
    const next = { ...results, [cur]: { score: r.score, max: r.max, written: r.written, ticks: [], review: r.review } };
    setResults(next);
    const rest = queue.slice(1);
    setQueue(rest);
    if (!rest.length) finishPaper(next);
    else window.scrollTo({ top: 0 });
  };

  // ---- intro
  if (phase === 'intro') {
    return (
      <div className="play-main narrow">
        <header className="session-head">
          <div className="eyebrow">{chapter ? 'Chapter test' : review ? 'Mixed review' : QUESTION_SETS.some((q) => q.id === kind) ? 'One question' : 'Mock exam'}{test ? ' · test conditions' : ' · practice run'}</div>
          <h1>{paper.title}</h1>
        </header>
        {!test && (
          <section className="panel">
            <Bubble beat={{ who: 'margaux', mood: 'happy', text: 'Same kind of questions as the real paper, new numbers, and no pressure. I’ll help as you go: tips, the formula menu, and how each move went. Take as long as you like.' }} />
            <ul className="rules">
              <li>
                <strong>{paper.questions.filter((q) => !q.choice || q.choice.option === 0).length} {paper.questions.length === 1 ? 'question' : 'questions'}</strong>, {marks(totalMarks(paper))} marks. No clock.
              </li>
              <li>Feedback after every move. Written answers you mark yourself at the end against the mark scheme.</li>
              <li>Ready for the real thing? Go back and choose “Test conditions” instead.</li>
            </ul>
            <div className="step-actions">
              <button type="button" className="btn ghost" onClick={() => go({ name: chapter ? 'map' : 'exam' })}>
                Not now
              </button>
              <span className="spacer" />
              <button
                type="button"
                className="btn"
                autoFocus
                onClick={() => {
                  const t = Date.now();
                  setStartedAt(t);
                  setNow(t);
                  setEndsAt(Number.MAX_SAFE_INTEGER);
                  setPhase('sitting');
                }}
              >
                Let’s play →
              </button>
            </div>
          </section>
        )}
        {test && (
        <section className="panel">
          <ul className="rules">
            <li>
              <strong>{paper.questions.filter((q) => !q.choice || q.choice.option === 0).length} questions</strong>, {marks(totalMarks(paper))} marks, <strong>{paper.minutes} minutes</strong>. The clock starts when you press the button and doesn’t stop.
            </li>
            {review && (
              <li>
                <strong>Nothing says which chapter a question comes from.</strong> Working out which tool a question needs is part of the test, and some questions need two or three chapters at once.
              </li>
            )}
            {!chapter && paper.minutes >= 45 && (
              <li>
                Aim for about <strong>a mark a minute</strong>: roughly 30 minutes a question, and use the marks to decide how much to write.
                {paper.questions.some((q) => q.choice) && ' The last question is written, and you choose one of two options.'}
              </li>
            )}
            {chapter && (
              <li>
                <strong>Score {Math.round(TEST_OUT_PASS * 100)}% or more and Chapter {chapter.numeral} is ticked off</strong>: its episodes and boss count as done, and you move straight on. Miss it and nothing is lost; the report shows what to revisit.
              </li>
            )}
            <li>No tips and no feedback. Written answers you type yourself; you’ll mark them against the mark scheme at the end.</li>
            <li>You can skip any part. Skipped parts come back at the end if there’s time. Press “Done with this part” on a calculation when you’re finished with it.</li>
            <li>The sheet of key ratios and formulae is the ƒ button at the top, as on the paper. Bring your own calculator.</li>
            <li>When time’s up, it’s pens down: parts not reached score nothing.</li>
          </ul>
          <div className="step-actions">
            <button type="button" className="btn ghost" onClick={() => go({ name: chapter ? 'map' : 'exam' })}>
              Not now
            </button>
            <span className="spacer" />
            <button
              type="button"
              className="btn"
              autoFocus
              onClick={() => {
                const t = Date.now();
                setStartedAt(t);
                setNow(t);
                setEndsAt(t + paper.minutes * 60_000);
                setPhase('sitting');
              }}
            >
              Start the clock →
            </button>
          </div>
        </section>
        )}
      </div>
    );
  }

  // ---- sitting
  if (phase === 'sitting' && part && part.q.choice && chosen[part.q.choice.group] === undefined) {
    const group = part.q.choice.group;
    const options = paper.questions.map((q, qi) => ({ q, qi })).filter(({ q }) => q.choice?.group === group);
    const choose = (option: number) => {
      setChosen((c) => ({ ...c, [group]: option }));
      setQueue((q) => q.filter((i) => !(parts[i].q.choice?.group === group && parts[i].q.choice?.option !== option)));
      window.scrollTo({ top: 0 });
    };
    return (
      <div className="play-main narrow">
        <header className="session-head">
          <div className="spread">
            <div className="eyebrow">
              {paper.title} · {queue.length} {queue.length === 1 ? 'part' : 'parts'} left
            </div>
            {test && <span className={`exam-clock${left < 600 ? ' low' : ''}`}>⏱ {clock(left)}</span>}
          </div>
          <h1>Question {options[0].qi + 1}: answer ONE</h1>
        </header>
        <p className="exam-stem">Read both, then choose. The one you don’t choose isn’t marked.</p>
        {options.map(({ q }) => (
          <section className="panel" key={q.title} style={{ marginBottom: 12 }}>
            <h3 className="step-title">{q.title}</h3>
            <p className="muted" style={{ fontSize: 14 }}>
              {q.stem.replace(/^Answer ONE of the two written questions, A or B\.\s*/, '')}
            </p>
            <p className="muted" style={{ fontSize: 13 }}>
              {q.parts.length} parts · {marks(q.parts.reduce((t, x) => t + x.marks, 0))} marks
            </p>
            <div className="step-actions">
              <span className="spacer" />
              <button type="button" className="btn" onClick={() => choose(q.choice!.option)}>
                Answer this one →
              </button>
            </div>
          </section>
        ))}
        {queue.length > 1 && (
          <div className="step-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="link"
              onClick={() => {
                setQueue((q) => [...q.slice(1), q[0]]);
                window.scrollTo({ top: 0 });
              }}
            >
              Skip this question for now
            </button>
          </div>
        )}
      </div>
    );
  }

  if (phase === 'sitting' && part) {
    const problem = PROBLEMS[part.p.problem];
    const firstOfQ = part.pi === 0;
    return (
      <div className="play-main narrow">
        <header className="session-head">
          <div className="spread">
            <div className="eyebrow">
              {paper.title} · {queue.length} {queue.length === 1 ? 'part' : 'parts'} left
            </div>
            {test && <span className={`exam-clock${left < 600 ? ' low' : ''}`}>⏱ {clock(left)}</span>}
          </div>
          <h1>{part.q.title}</h1>
          <div className="progress-dots" aria-hidden>
            {parts.map((_, i) => (isActive(i, false) ? <span key={i} className={results[i] ? 'done' : i === cur ? 'here' : ''} /> : null))}
          </div>
        </header>
        {firstOfQ && part.q.stem && <p className="exam-stem">{part.q.stem}</p>}
        <RoundRunner
          key={cur}
          problem={problem}
          params={part.p.params}
          tier={test ? 'exam' : 'guided'}
          seed={seed + cur}
          noCall
          silent={test}
          intro={
            <div className="pop-quiz">
              <span className="pop-tag">{part.p.label ? `Part ${part.p.label}` : `Question ${part.qi + 1} of ${paper.questions.length}`}</span>{' '}
              {marks(part.p.marks)} {part.p.marks === 1 ? 'mark' : 'marks'}
            </div>
          }
          onDone={onPart}
        />
        {queue.length > 1 && (
          <div className="step-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="link"
              onClick={() => {
                setQueue((q) => [...q.slice(1), q[0]]);
                window.scrollTo({ top: 0 });
              }}
            >
              Skip this part for now
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---- report
  const fraction = (i: number) => {
    const r = results[i];
    if (!r) return 0;
    const p = PROBLEMS[parts[i].p.problem];
    if (p.kind === 'brief' && r.written !== undefined) {
      const m = markBrief((p as BriefProblem).cards, r.ticks, (p as BriefProblem).cap);
      return m.max ? m.score / m.max : 0;
    }
    return r.max ? r.score / r.max : 0;
  };
  const live = (i: number) => isActive(i, true);
  const got = (i: number) => (live(i) ? parts[i].p.marks * fraction(i) : 0);
  const total = parts.reduce((s, x, i) => s + (live(i) ? x.p.marks : 0), 0);
  const score = parts.reduce((s, _, i) => s + got(i), 0);
  const seconds = Math.round(((stoppedAt ?? now) - startedAt) / 1000);
  const timedOut = test && stoppedAt !== null && stoppedAt - startedAt >= paper.minutes * 60_000 - 1500;
  const written = parts.map((x, i) => ({ x, i })).filter(({ i }) => live(i) && results[i]?.written !== undefined);

  const byConcept: Record<ConceptId, { got: number; of: number }> = {};
  parts.forEach((x, i) => {
    if (!live(i)) return;
    const c = x.p.concept ?? PROBLEMS[x.p.problem].concept;
    byConcept[c] = { got: (byConcept[c]?.got ?? 0) + got(i), of: (byConcept[c]?.of ?? 0) + x.p.marks };
  });
  const weak = Object.entries(byConcept)
    .map(([c, v]) => ({ c, lost: v.of - v.got, pct: v.of ? v.got / v.of : 1 }))
    .filter((w) => w.pct < 0.6)
    .sort((a, b) => b.lost - a.lost);

  const passed = !!chapter && total > 0 && score / total >= TEST_OUT_PASS;

  const saveAndLeave = () => {
    if (!test) {
      if (!saved) setSave((s) => bumpStreak(s));
      setSaved(true);
      go({ name: chapter ? 'map' : 'exam' });
      return;
    }
    if (!saved) {
      setSaved(true);
      setSave((s) => {
        let next = bumpStreak({
          ...s,
          exams: [{ at: Date.now(), paper: def.id, title: paper.title, score: Math.round(score * 10) / 10, max: total, seconds, byConcept }, ...s.exams].slice(0, 30),
        });
        if (chapter && passed)
          next = testOutChapter(next, { sessionIds: chapter.sessions.map((x) => x.id), boss: chapter.boss ? chapter.number : null, concepts: chapter.concepts }, byConcept, Date.now());
        return next;
      });
    }
    go({ name: chapter ? 'map' : 'exam' });
  };

  const tick = (i: number, ticks: number[]) => setResults((r) => ({ ...r, [i]: { ...r[i], ticks } }));
  const pct = pctOf(score, total);

  return (
    <div className="play-main narrow">
      <header className="session-head">
        <div className="eyebrow">{timedOut ? 'Pens down: time’s up' : test ? 'Paper finished' : 'Practice run finished'}</div>
        <h1>{paper.title}</h1>
      </header>
      <section className="finale">
        <div className="big-number">
          {marks(Math.round(score * 10) / 10)} <span className="muted" style={{ fontSize: 24 }}>/ {total}</span>
        </div>
        <div className="muted">
          {pct}% · {test ? `${Math.round(seconds / 60)} of ${paper.minutes} minutes` : `${Math.max(1, Math.round(seconds / 60))} minutes, at your own pace`}
        </div>
        <Bubble
          beat={{
            who: 'margaux',
            mood: pct >= 70 ? 'happy' : pct >= 50 ? 'neutral' : 'worried',
            text:
              written.length && !written.every(({ i }) => results[i].ticks.length)
                ? 'That’s the calculations marked. Now mark your written answers below, honestly: they’re worth a lot of this paper.'
                : chapter
                  ? passed
                    ? `That’s ${pct}%. You know this chapter, so I’ll tick it off and we move on. Anything shaky is listed below.`
                    : `${pct}% today, and ${Math.round(TEST_OUT_PASS * 100)}% ticks the chapter off. Nothing lost: the list below is exactly what to revisit, then try again.`
                : pct >= 70
                  ? 'A strong paper. Read the weak spots below and close them.'
                  : pct >= 50
                    ? 'A pass, with marks left on the table. The list below is where they went.'
                    : 'Not there yet, but now you know exactly where. Start with the first item below.',
          }}
        />
      </section>

      {paper.questions.map((q, qi) => {
        const idx = parts.map((x, i) => ({ x, i })).filter(({ x }) => x.qi === qi);
        if (idx.length && !live(idx[0].i)) return null;
        const qGot = idx.reduce((s, { i }) => s + got(i), 0);
        const qMax = idx.reduce((s, { x }) => s + x.p.marks, 0);
        return (
          <section className="panel" key={qi} style={{ marginTop: 16 }}>
            <div className="spread">
              <h3 className="step-title">{q.title}</h3>
              <span className="points num-tab">
                {marks(Math.round(qGot * 10) / 10)} / {marks(qMax)}
              </span>
            </div>
            {idx.map(({ x, i }) => {
              const r = results[i];
              const prob = PROBLEMS[x.p.problem];
              const isWritten = r.written !== undefined;
              return (
                <details className={`part-review${fraction(i) >= 0.8 ? ' ok' : fraction(i) < 0.5 ? ' bad' : ''}`} key={i} open={isWritten}>
                  <summary>
                    <span>
                      {x.p.label ? `${x.p.label} · ` : ''}
                      {CONCEPTS[x.p.concept ?? prob.concept].name}
                      {r.notReached && <span className="tagline">not reached</span>}
                    </span>
                    <span className="num-tab">
                      {marks(Math.round(got(i) * 10) / 10)} / {marks(x.p.marks)}
                    </span>
                  </summary>
                  {isWritten ? (
                    <>
                      <p className="muted" style={{ fontSize: 13.5 }}>
                        {(prob as BriefProblem).question}
                      </p>
                      <blockquote className="your-answer">{r.written}</blockquote>
                      <SelfMark problem={prob as BriefProblem} ticks={r.ticks} onChange={(t) => tick(i, t)} />
                      <Bubble beat={{ who: 'margaux', text: 'Here’s how I’d write it up:' }}>
                        <p className="model-answer">{(prob as BriefProblem).model}</p>
                      </Bubble>
                    </>
                  ) : (
                    r.review ?? <p className="muted">Not attempted.</p>
                  )}
                </details>
              );
            })}
          </section>
        );
      })}

      <h2 className="section-title">Where the marks went</h2>
      {weak.length === 0 ? (
        <p className="muted">{chapter ? 'Nothing below 60%. Nothing to revisit here.' : 'Nothing below 60%. Sit a fresh paper next.'}</p>
      ) : (
        <ul className="weak-list">
          {weak.map((w) => (
            <li key={w.c}>
              <div>
                <strong>{CONCEPTS[w.c].name}</strong>
                <span className="muted">
                  {' '}
                  · Chapter {ACTS[CONCEPTS[w.c].act - 1].numeral} · {marks(Math.round(w.lost * 10) / 10)} marks lost
                </span>
              </div>
              <div className="row">
                <button type="button" className="btn ghost small" onClick={() => openLesson(w.c)}>
                  Cheat card
                </button>
                <button type="button" className="btn small" onClick={() => go({ name: 'practice', concept: w.c })}>
                  Practise
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="scene-controls" style={{ marginTop: 20 }}>
        <span />
        <span />
        <button type="button" className="btn" onClick={saveAndLeave}>
          {chapter ? (passed ? `Tick off Chapter ${chapter.numeral} and move on →` : 'Back to the map →') : 'Save this attempt →'}
        </button>
      </div>
    </div>
  );
}
