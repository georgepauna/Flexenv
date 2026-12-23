// What a game is given once of a place, and what it asks of it as it runs: what stops a body and what it stands on, where
// one can build and how one gets there, what is worth a name, what is seen from where.
import type { Rect } from '../geom';
import { parcelsOf } from '../fields';
import { groundAt } from '../land';
import type { Laid, Land, River } from '../land/types';
import { cos, len, sin } from '../maths';
import { STEP } from './bodies';
import { marksOf } from './marks';
import type { Crossing, GameData } from './types';

export * from './types';
export { STEP } from './bodies';
export { boxed, collidersIn, ledgesIn, type Plot } from './colliders';
export { BEARS, floorAt, footing, keepOut } from './footing';
export { groundTriangles, heightfield, type Heightfield } from './heightfield';
export { pathFor, type Path, type PathOptions } from './path';
export { prepare, prepared } from './prepare';
export { rayGround, rayThings, sees, type Met, type MetThing } from './rays';
export { reach, type Reached, type ReachOptions } from './reach';
export { routeFor, type Route, type RouteOptions, type Way } from './route';
export { sitesFor, workFor, type SiteOptions } from './sites';

/** The points of a river a map needs: no more of it is left out than shows at its own width. */
function mapped(r: River): GameData['rivers'][number] {
  const keep: number[] = [0], n = r.line.length, falls = new Set(r.falls.flatMap((f) => [f.at, f.at + 1]));
  for (let i = 1, a = 0; i < n; i++) {
    let far = 0;
    const [ax, az] = r.line[a], [bx, bz] = r.line[i], l = len(bx - ax, bz - az) || 1;
    for (let q = a + 1; q < i; q++) far = Math.max(far, Math.abs((r.line[q][0] - ax) * (bz - az) - (r.line[q][1] - az) * (bx - ax)) / l);
    if (i === n - 1 || falls.has(i) || falls.has(i - 1) || far > Math.max(0.6, r.width[i] * 0.12) || i - a > 24) {
      const k = i === n - 1 || falls.has(i) ? i : i - 1;
      if (k > a) keep.push(k), (a = k);
      if (k < i && i === n - 1) keep.push(i);
    }
  }
  return { id: r.id, from: r.from, line: keep.map((i) => [r.line[i][0], r.level[i], r.line[i][1]]), width: keep.map((i) => r.width[i]), into: r.into };
}
/** A deck goes on over its bank as far as this for a place a foot can step onto it from, metres. */
const SOUGHT = 8;
const crossed = (land: Land, { work, crossings }: Laid, wide: number): Crossing[] => (crossings ?? []).map(({ of, from, to, at: [x, z], turn, level, deep, over }, i) => {
  const y = level + over, [s, c] = [sin(turn), cos(turn)], reach = (e: number): number => {
    const least = (to - from) / 2 + 0.8;
    for (let d = least; d < least + SOUGHT; d += 0.4) if (y - groundAt(land, x + s * d * e, z + c * d * e) < STEP - 0.05) return d;
    return least;
  };
  return { id: `crossing/${work.id}.${i + 1}`, way: work.id, of, at: [x, y, z], turn, span: to - from, wide, reach: [reach(-1), reach(1)], level, deep };
});
/** What a game is given once of a place, as plain data: what a map shows and what is worth a name. Asked again after a change, it costs only what changed. */
export function derive(land: Land): GameData {
  const [w, d] = land.model.size, rect: Rect = [-w / 2, -d / 2, w / 2, d / 2];
  return {
    bounds: { rect, low: land.low, high: land.high },
    marks: marksOf(land),
    parcels: parcelsOf(land).map(({ id, outline, crop, bounds, gates }) => ({ id, outline, crop, bounds, gates })),
    rivers: land.rivers.map(mapped),
    lakes: land.lakes.map(({ id, middle, level, deep, area }) => ({ id, middle, level, deep, area })),
    crossings: land.laid.flatMap((l) => (l.work.kind === 'way' ? crossed(land, l, l.work.width) : [])),
  };
}
