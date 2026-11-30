import { describe, expect, it } from 'vitest';
import { LAB_LEVELS, labCells, labExercise, markLab } from '../src/content/lab';
import { position } from '../src/engine/books';

const perfect = (ex: ReturnType<typeof labExercise>) => Object.fromEntries(labCells(ex).map((r) => [r.key, r.value]));
const find = (ex: ReturnType<typeof labExercise>, key: string) => ex.statements.flatMap((s) => s.rows).find((r) => r.key === key);

describe('the Lab', () => {
  it('every set exercise builds, and typing the right figures marks every cell right', () => {
    for (const L of LAB_LEVELS)
      for (let n = 1; n <= L.count; n++) {
        const ex = labExercise(L.level, n);
        const m = markLab(ex, perfect(ex));
        expect(Object.values(m).every((x) => x === 'ok'), `level ${L.level} #${n}`).toBe(true);
        expect(ex.story.length).toBeGreaterThan(3);
      }
  });

  it('300 fresh businesses per level: statements agree with each other', () => {
    for (const L of LAB_LEVELS)
      for (let s = 1; s <= 300; s++) {
        const ex = labExercise(L.level, 0, 50000 + s);
        const v = (k: string) => find(ex, k)?.value;
        const p = position(ex.book);
        if (ex.show.includes('bs')) {
          expect(v('bs.te')).toBeCloseTo(p.equity, 6);
          const na = v('bs.na') ?? v('bs.ta');
          expect(na).toBeCloseTo(p.equity, 6);
        }
        if (ex.show.includes('cf') && ex.show.includes('bs')) expect(v('cf.close')).toBeCloseTo(v('bs.cash')!, 6);
        if (ex.show.includes('cf') && ex.show.includes('is')) expect(v('cf.profit')).toBeCloseTo((v('is.op') ?? v('is.np'))!, 6);
        expect(Object.values(markLab(ex, perfect(ex))).every((x) => x === 'ok')).toBe(true);
      }
  });

  it('every cell has its own key, in every level and 200 fresh businesses each', () => {
    for (const L of LAB_LEVELS)
      for (let s = 0; s <= 200; s++) {
        const ex = s ? labExercise(L.level, 0, 90000 + s) : labExercise(L.level, 1);
        const keys = ex.statements.flatMap((st) => st.rows.map((r) => r.key));
        expect(new Set(keys).size, `level ${L.level} seed ${s}: ${keys.join(',')}`).toBe(keys.length);
      }
  });

  it('a slip carried forward consistently still earns the later cells', () => {
    const ex = labExercise(2, 1);
    const typed: Record<string, number | null> = perfect(ex);
    typed['is.cos'] = (typed['is.cos'] as number) + 1000;
    typed['is.gp'] = (typed['is.gp'] as number) - 1000;
    typed['is.np'] = (typed['is.np'] as number) - 1000;
    typed['cf.profit'] = (typed['cf.profit'] as number) - 1000;
    typed['bs.re'] = (typed['bs.re'] as number) - 1000;
    const m = markLab(ex, typed);
    expect(m['is.cos']).toBe('bad');
    expect(m['is.gp']).toBe('ecf');
    expect(m['is.np']).toBe('ecf');
    expect(m['cf.profit']).toBe('ecf');
    expect(m['bs.re']).toBe('ecf');
  });

  it('cash flow signs matter: money out typed as a plus is wrong', () => {
    const ex = labExercise(2, 2);
    const out = ex.statements.find((s) => s.id === 'cf')!.rows.find((r) => r.kind === 'line' && r.value < 0)!;
    const typed = { ...perfect(ex), [out.key]: -out.value };
    expect(markLab(ex, typed)[out.key]).toBe('bad');
  });

  it('a first year in full looks like the exam’s template', () => {
    const ex = labExercise(4, 1);
    const keys = ex.statements.flatMap((s) => s.rows.map((r) => r.key));
    for (const k of ['is.rev', 'is.cos', 'is.gp', 'is.admin', 'is.dep', 'is.opex', 'is.op', 'is.int', 'is.pbt', 'is.tax', 'is.np', 'bs.cost', 'bs.ad', 'bs.nbv', 'bs.tca', 'bs.tcl', 'bs.nca', 'bs.ta', 'bs.loan', 'bs.na', 'bs.sc', 'bs.re', 'bs.te', 'cf.dep', 'cf.inv', 'cf.rec', 'cf.pay', 'cf.acc', 'cf.int'])
      expect(keys, k).toContain(k);
  });
});
