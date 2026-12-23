// The country ahead of a body, worked out before it gets there: a piece at a time, in what a frame has to spare.
import type { V2 } from '../geom';
import { fieldsLeft, fieldsStep } from '../fields';
import { heightAt } from '../land';
import type { Land } from '../land/types';
import { len } from '../maths';
import type { Shares, Stand } from '../model';
import { plantOf, VARIANTS } from '../flora';
import { ROCK_VARIANTS, rockOf } from '../rocks';
import { PLOT, strew } from '../scatter';
import { countriesOf, lying } from '../scatter/lie';
import { bodiesOf, CELL, CLOSE, isKnown, isMeasured, isTold, PLOTS, reachIn, SOLID, worksIn, worksTold } from './bodies';

/** Of each land, how many layers of a plot have been strewn for this; and by the wild land's heights, what of its kinds is still to be grown. */
const strewn = new WeakMap<Land, Map<string, number>>(), ungrown = new WeakMap<Float32Array, [kind: string, make: () => void][]>(), trodden = new WeakSet<Float32Array>();
function growing(land: Land): [kind: string, make: () => void][] {
  let list = ungrown.get(land.height);
  if (!list) {
    const { countries, sea } = countriesOf(land), ids = (of: (s: Stand) => Shares[]): string[] => [...new Set([...countries, sea].flatMap((c) => of(c.kind.stand).flat().map(([id]) => id)))];
    // (half of the forms of a kind at a time)
    const half = (id: string, n: number, make: (kind: string, variant: number) => unknown): [string, () => void][] => [0, 1].map((h) => [id, () => {
      for (let v = h; v < n; v += 2) make(id, v);
    }]);
    list = [...ids((s) => [s.rocks.of, s.stones.of]).flatMap((id) => half(id, ROCK_VARIANTS, rockOf)), ...ids((s) => [s.trees, s.under]).flatMap((id) => half(id, VARIANTS, plantOf))];
    ungrown.set(land.height, list);
  }
  // (whoever asked about a solid meanwhile has had to grow them all)
  while (list.length && isMeasured(list[list.length - 1][0])) list.pop();
  return list;
}
/** What is made once for a land and its works, a step at a time: how many steps are left of each part of it, and one of them. */
const once: [left: (land: Land) => number, step: (land: Land, at: V2) => void][] = [
  // (the ground between the points of the raster: whoever asks for one height waits for it)
  [(land) => (lying.left(land) && !trodden.has(land.height) ? 1 : 0), (land, [x, z]) => (heightAt(land, x, z), trodden.add(land.height))],
  [lying.left, lying.step],
  [(land) => growing(land).length, (land) => growing(land).pop()![1]()],
  [fieldsLeft, fieldsStep],
  [(land) => (worksTold(land) ? 0 : 1), worksIn],
];
/**
 * Does one piece of what `floorAt`, `collidersIn` and the rest would have to work out when first asked about the country within `far` metres of a
 * place, and says how many pieces are left: some milliseconds each, so that nobody waits for a whole plot in the frame that comes to it. First what is
 * made once for a land: how it lies, its plants and rocks, a few at a time (how far its solids go is known from them, and no solid can be found before
 * that), its fields, what its works bring; then the country, the nearest first.
 */
export function prepare(land: Land, at: V2, far: number): number {
  const first = once.find(([left]) => left(land) > 0);
  if (first) {
    first[1](land, at);
    return once.reduce((s, [left]) => s + left(land), missing(land, at, far).left);
  }
  const { left, next, done } = missing(land, at, far);
  if (!next) return 0;
  const key = next.join(), n = done.get(key) ?? 0;
  if (n < SOLID.length) strew(land, SOLID[n], ...next), done.set(key, n + 1);
  else bodiesOf(land, ...next), done.delete(key);
  return left - 1;
}
/** Whether there is nothing left for `prepare` to do there: whoever asks about that country is answered at once. */
export const prepared = (land: Land, at: V2, far: number): boolean => once.every(([left]) => left(land) === 0) && missing(land, at, far).left === 0;
/** Of each land, the plots of the country asked about last, the nearest first: a loading screen asks about the same some thousand times. */
const asked = new WeakMap<Land, { x: number; z: number; by: number; plots: V2[] }>();
/** The plots anything within `far` metres of a place may have to do with, which has solids up to `side` metres from its foot: no more of them than are kept, and none that is all outside the land. */
function round(land: Land, [x, z]: V2, far: number, side: number): readonly V2[] {
  const by = far + side, had = asked.get(land), [hx, hz] = [land.model.size[0] / 2 + side, land.model.size[1] / 2 + side], all: { off: number; plot: V2 }[] = [];
  if (had && had.x === x && had.z === z && had.by === by) return had.plots;
  for (let pz = Math.floor(Math.max(z - by, -hz) / PLOT); pz <= Math.floor(Math.min(z + by, hz) / PLOT); pz++) for (let px = Math.floor(Math.max(x - by, -hx) / PLOT); px <= Math.floor(Math.min(x + by, hx) / PLOT); px++) {
    const ex = Math.max(px * PLOT - x, 0, x - (px + 1) * PLOT), ez = Math.max(pz * PLOT - z, 0, z - (pz + 1) * PLOT);
    if (len(Math.max(0, ex - side), Math.max(0, ez - side)) <= far) all.push({ off: len(ex, ez), plot: [px, pz] });
  }
  const plots = all.sort((a, b) => a.off - b.off).slice(0, PLOTS).map((q) => q.plot);
  asked.set(land, { x, z, by, plots });
  return plots;
}
/** How many pieces are not worked out yet of the country round a place, and the plot of the next. */
function missing(land: Land, at: V2, far: number): { left: number; next: V2 | null; done: Map<string, number> } {
  // (until the plants are grown the plots are counted as if the widest were a fig with its roots)
  // (and whoever asks about a place is told of the whole square it is in)
  const young = lying.left(land) > 0 || growing(land).length > 0, plots = round(land, at, far, (young ? 21 : reachIn(land)) + CELL + CLOSE), done = strewn.get(land) ?? new Map<string, number>(), most = SOLID.length + 1;
  strewn.set(land, done);
  let left = 0, next: V2 | null = null;
  // (the nearest last: it is then the next, and of all these the last to be thrown out when others are wanted)
  for (let i = plots.length; i--; ) {
    const [px, pz] = plots[i];
    // (a land with one more house on it has every other plot from the land it was)
    if (!young && (isTold(land, px, pz) || isKnown(land, px, pz))) continue;
    (left += most - (done.get(`${px},${pz}`) ?? 0)), (next = plots[i]);
  }
  return { left, next, done };
}
