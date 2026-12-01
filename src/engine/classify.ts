// Which items a sorting round shows. Normally a random handful; with `spread`, the handful is dealt round the
// categories in turn, so every answer turns up and no round is all one category.
import { mulberry32, shuffle } from './rng';
import type { ClassifyProblem } from './types';

export function pickClassifyItems(problem: ClassifyProblem, seed: number, count = problem.show): ClassifyProblem['items'] {
  const rng = mulberry32(seed);
  const pool = shuffle(rng, problem.items);
  if (!problem.spread) return pool.slice(0, count);
  const piles = shuffle(rng, problem.categories.map((c) => pool.filter((it) => it.category === c.id))).filter((p) => p.length);
  const out: ClassifyProblem['items'] = [];
  for (let i = 0; out.length < Math.min(count, pool.length); i++) {
    const pile = piles[i % piles.length];
    const next = pile.shift();
    if (next) out.push(next);
    if (piles.every((p) => !p.length)) break;
  }
  return shuffle(rng, out);
}
