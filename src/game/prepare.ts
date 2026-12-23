// The country ahead of a body, worked out before it gets there: a piece at a time, in what a frame has to spare.
import type { V2 } from '../geom';
import type { Land } from '../land/types';
import { len } from '../maths';
import type { Shares, Stand } from '../model';
import { plantOf, VARIANTS } from '../flora';
import { ROCK_VARIANTS, rockOf } from '../rocks';
import { PLOT, strew } from '../scatter';
import { lieOf } from '../scatter/lie';
import { bodiesOf, CELL, CLOSE, isKnown, isMeasured, isTold, reachIn, SOLID, worksIn, worksTold } from './bodies';

/** Of each land, how many layers of a plot have been strewn for this; and by the wild land's heights, what of its kinds is still to be grown. */
const strewn = new WeakMap<Land, Map<string, number>>(), ungrown = new WeakMap<Float32Array, [kind: string, make: () => void][]>();
function growing(land: Land): [kind: string, make: () => void][] {
  let list = ungrown.get(land.height);
  if (list) {
    // (whoever asked about a solid meanwhile has had to grow them all)
    while (list.length && isMeasured(list[list.length - 1][0])) list.pop();
    return list;
  }
  const { countries, sea } = lieOf(land), ids = (of: (s: Stand) => Shares[]): string[] => [...new Set([...countries, sea].flatMap((c) => of(c.kind.stand).flat().map(([id]) => id)))];
  // (half of the forms of a kind at a time)
  const half = (id: string, n: number, make: (kind: string, variant: number) => unknown): [string, () => void][] => [0, 1].map((h) => [id, () => {
    for (let v = h; v < n; v += 2) make(id, v);
  }]);
  list = [...ids((s) => [s.rocks.of, s.stones.of]).flatMap((id) => half(id, ROCK_VARIANTS, rockOf)), ...ids((s) => [s.trees, s.under]).flatMap((id) => half(id, VARIANTS, plantOf))];
  ungrown.set(land.height, list);
  return list;
}
/**
 * Does one piece of what `floorAt`, `collidersIn` and the rest would have to work out when first asked about the country within `far` metres of a
 * place, and says how many pieces are left: some milliseconds each, so that nobody waits for a whole plot in the frame that comes to it. First the
 * plants and rocks of the land are grown, a few at a time (how far its solids go is known from them, and no solid can be found before that), then
 * what a work brings, then the country, the nearest first.
 */
export function prepare(land: Land, at: V2, far: number): number {
  const more = growing(land), { left, next, done } = missing(land, at, far, more.length > 0);
  if (more.length) return more.pop()![1](), left + more.length;
  if (!next) return 0;
  const key = next.join(), n = done.get(key) ?? 0;
  if (n < SOLID.length) strew(land, SOLID[n], ...next), done.set(key, n + 1);
  else bodiesOf(land, ...next), done.delete(key);
  return left - 1;
}
/** Whether there is nothing left for `prepare` to do there: whoever asks about that country is answered at once. */
export const prepared = (land: Land, at: V2, far: number): boolean => !growing(land).length && missing(land, at, far, false).left === 0;
/** How many pieces are not worked out yet of the country round a place, and the plot of the next. */
function missing(land: Land, [x, z]: V2, far: number, young: boolean): { left: number; next: V2 | null; done: Map<string, number> } {
  // (until they are grown the plots are counted as if the widest were a fig with its roots)
  // (and whoever asks about a place is told of the whole square it is in)
  const side = (young ? 21 : reachIn(land)) + CELL + CLOSE, by = far + side, done = strewn.get(land) ?? new Map<string, number>(), most = SOLID.length + 1;
  strewn.set(land, done);
  if (!young && !worksTold(land)) worksIn(land);
  let left = 0, best = Infinity, next: V2 | null = null;
  for (let pz = Math.floor((z - by) / PLOT); pz <= Math.floor((z + by) / PLOT); pz++) for (let px = Math.floor((x - by) / PLOT); px <= Math.floor((x + by) / PLOT); px++) {
    const ex = Math.max(px * PLOT - x, 0, x - (px + 1) * PLOT), ez = Math.max(pz * PLOT - z, 0, z - (pz + 1) * PLOT), off = len(ex, ez);
    // (a land with one more house on it has every other plot from the land it was)
    if (len(Math.max(0, ex - side), Math.max(0, ez - side)) > far || (!young && (isTold(land, px, pz) || isKnown(land, px, pz)))) continue;
    left += most - (done.get(`${px},${pz}`) ?? 0);
    if (off < best) (best = off), (next = [px, pz]);
  }
  return { left, next, done };
}
