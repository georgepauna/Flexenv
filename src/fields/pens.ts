// Fields somebody can get into. Each has a gate by lot, and a gate can open on nothing but another field whose own gate opens
// back on the first, or on a lane that ends at a hedge: so the land is gone over on foot from outside, and whatever is shut in
// is given one gate more on the side it is come to from.
import { alongLine, type V2 } from '../geom';
import { crossed, parts, stands, wildGoing, WADE, type Going } from '../game/wild';
import type { Land } from '../land/types';
import { len } from '../maths';
import { hash, roll2 } from '../rng';
import type { Bound } from './types';

/** As a body goes that `reach` sends out: up no more than 40 degrees, in no deeper water. */
const LEGS = { rise: 0.8391, wade: WADE };
/** Points no farther apart than this find their way along a lane, metres. */
const FINE = 4;
/** How wide a gate is, metres. */
export const GATE = 3.6;
/** The least ground that is worth going to, m²: what water and cliffs leave in smaller pieces nobody ploughs, and no gate is made to less than the second. */
const WORTH = 30000, SPECK = 60;

const pieces = new WeakMap<Float32Array, Uint8Array>();
/** Of each point of the land's raster, whether it is of a piece of ground large enough to be kept: 1, or 0 on an islet, a ledge and a bar in a river. */
export function mainland(land: Land): Uint8Array {
  let m = pieces.get(land.height);
  if (m) return m;
  const g = wildGoing(land), { of, sizes } = parts(g, LEGS), least = Math.min(WORTH / (g.cell * g.cell), sizes.reduce((s, [, n]) => s + n, 0) * 0.05), large = new Uint8Array(sizes.length + 1);
  for (const [id, n] of sizes) if (n >= least) large[id] = 1;
  m = new Uint8Array(of.length);
  for (let k = 0; k < m.length; k++) m[k] = large[of[k]];
  pieces.set(land.height, m);
  return m;
}
/** The raster with its points no farther apart than `FINE`, and its rim no ground to go on: nobody gets round a hedge by the edge of the place. */
function fine(g: Going): Going {
  const by = Math.ceil(g.cell / FINE), nx = (g.nx - 1) * by + 1, nz = (g.nz - 1) * by + 1, high = by < 2 ? g.high : new Float32Array(nx * nz), deep = by < 2 ? Float32Array.from(g.deep) : new Float32Array(nx * nz);
  if (by > 1) for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const a = Math.min(g.nx - 2, Math.floor(i / by)), b = Math.min(g.nz - 2, Math.floor(j / by)), u = i / by - a, v = j / by - b, q = b * g.nx + a, { high: h, deep: d } = g;
    (high[k] = (h[q] * (1 - u) + h[q + 1] * u) * (1 - v) + (h[q + g.nx] * (1 - u) + h[q + g.nx + 1] * u) * v), (deep[k] = d[(v < 0.5 ? q : q + g.nx) + (u < 0.5 ? 0 : 1)]);
  }
  for (let i = 0; i < nx; i++) deep[i] = deep[(nz - 1) * nx + i] = Infinity;
  for (let j = 0; j < nz; j++) deep[j * nx] = deep[j * nx + nx - 1] = Infinity;
  return { ...g, nx, nz, cell: g.cell / by, high, deep, built: by < 2 ? g.built : new Uint8Array(nx * nz) };
}
/** A pass between two points of the raster that a hedge or a wall stands across, and where. */
export interface Across {
  k: number;
  way: number;
  from: number;
  to: number;
  at: V2;
  /** Which of the stretches of the line it is on. */
  piece: number;
}
/** Every pass over the raster that a hedge or a wall shuts. One gate opens at least one, though the points be too far apart for any to lead straight through it. */
export function shutBy(g: Going, bounds: Iterable<Bound>, gates: (x: number, z: number) => readonly V2[], f: (c: Across, b: Bound) => void): void {
  for (const b of bounds) {
    if (b.kind !== 'hedge' && b.kind !== 'wall') continue;
    const all: Across[] = [], shut = new Set<Across>(), near = new Set<V2>();
    for (let i = 0; i + 1 < b.line.length; i++) {
      const [ax, az] = b.line[i], [bx, bz] = b.line[i + 1];
      crossed(g, b.line[i], b.line[i + 1], (k, way, from, to, t) => void all.push({ k, way, from, to, at: [ax + (bx - ax) * t, az + (bz - az) * t], piece: i }));
    }
    for (const c of all) shut.add(c);
    for (const [x, z] of b.line) for (const q of gates(x, z)) near.add(q);
    for (const [x, z] of near) {
      let best = g.cell * 1.5, first: Across | null = null;
      for (const c of all) {
        const d = len(c.at[0] - x, c.at[1] - z);
        if (d < GATE / 2) shut.delete(c);
        if (d < best) (best = d), (first = c);
      }
      if (first && alongLine(b.line, x, z).far < 1) shut.delete(first);
    }
    for (const c of shut) f(c, b);
  }
}
/** A place in a hedge at which two pieces of ground meet, and how good a gate it makes: the greater the better. */
interface Pass {
  at: V2;
  worth: number;
}
/**
 * The gates that are wanting: places in hedges and walls that let a body into all that they shut in. `gates` says which there are about a place, `near` which lines pass
 * by it, and `isField` whether it is in a field: a gate is rather made from a lane than from a neighbour's wheat.
 */
export function* wanting(land: Land, bounds: readonly Bound[], gates: (x: number, z: number) => readonly V2[], near: (x: number, z: number) => readonly Bound[], isField: (x: number, z: number) => boolean): Generator<undefined, V2[]> {
  const g = fine(wildGoing(land)), { nx, cell, x0, z0 } = g, bars = new Uint8Array(nx * g.nz), seed = hash(land.model.seed, 'fields/pens'), found: { c: Across; b: Bound }[] = [];
  shutBy(g, bounds, gates, (c, b) => void ((bars[c.k] |= 1 << c.way), found.push({ c, b })));
  if (!found.length) return [];
  yield;
  const { of, sizes } = parts(g, LEGS, bars), size = new Map(sizes), out: V2[] = [];
  yield;
  // which piece meets which, and where best
  const meets = new Map<number, Map<number, Pass>>(), field = (k: number): boolean => isField(x0 + (k % nx) * cell, z0 + ((k / nx) | 0) * cell);
  for (const { c: { k, way, from, to, at: [x, z], piece }, b } of found) {
    const p = of[from], q = of[to];
    if (!p || !q || p === q || Math.min(size.get(p)!, size.get(q)!) * cell * cell < SPECK || Math.abs(g.high[from] - g.high[to]) > LEGS.rise * cell || stands(g, from) > LEGS.rise || stands(g, to) > LEGS.rise) continue;
    // (not in a corner, nor where another hedge comes to this one)
    const dx = b.line[piece + 1][0] - b.line[piece][0], dz = b.line[piece + 1][1] - b.line[piece][1], corner = near(x, z).some((o) => {
      if (o === b || o.kind === 'track') return false;
      const { far, at } = alongLine(o.line, x, z), ex = o.line[at + 1][0] - o.line[at][0], ez = o.line[at + 1][1] - o.line[at][1];
      return far < 3 && Math.abs(ex * dz - ez * dx) > 0.35 * len(ex, ez) * len(dx, dz);
    }), worth = (corner ? 0 : 4) + (field(from) && field(to) ? 0 : 2) + roll2(seed, k * 4 + way, 0);
    for (const [a, e] of [[p, q], [q, p]]) {
      let m = meets.get(a);
      if (!m) meets.set(a, (m = new Map()));
      if ((m.get(e)?.worth ?? -1) < worth) m.set(e, { at: [x, z], worth });
    }
  }
  // from the greatest of what hangs together, then from the next that was not come to: across a river there is another
  const come = new Set<number>();
  for (const [first] of sizes) {
    if (come.has(first)) continue;
    const list = [first];
    come.add(first);
    for (const p of list) for (const [q, { at }] of [...(meets.get(p) ?? [])].sort((a, b) => b[1].worth - a[1].worth || a[0] - b[0])) if (!come.has(q)) come.add(q), list.push(q), out.push(at);
  }
  return out;
}
