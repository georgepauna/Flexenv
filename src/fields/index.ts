// The land people keep: what is level enough and not too wet, cut into fields. It is worked out once from the wild land;
// what is built later lies over it, and a field is not cut anew for a house put down in it. What a game is told
// (`parcelsOf`) has the works taken out.
import pc from 'polygon-clipping';
import { boxOf, grown, inside, meets, type Poly, type Rect, type Ring, type V2 } from '../geom';
import { cubic, blur } from '../land/raster';
import { wildGoing } from '../game/wild';
import { bodyAt, riversAt, wildAt } from '../land/sample';
import { LAKE, NONE, SEA, type Laid, type Land } from '../land/types';
import { atan2, clamp, len, lerp, PI, smooth } from '../maths';
import type { Use } from '../model';
import { hash, hash2, roll2 } from '../rng';
import { lieOf, pointOf, type Lie } from '../scatter/lie';
import { slow } from '../scatter/slow';
import { GATE, mainland, wanting } from './pens';
import { hang, layout, TRACK, type Layout, type Plot } from './plots';
import { rings, thinned, turnOf } from './trace';
import { cropOf, steepest, type Bound, type Field } from './types';

export { shutBy } from './pens';
export { cropOf, type Bound, type Crop, type Field } from './types';

const BUCKET = 32;
const key = (i: number, j: number): number => (i + 32768) * 65536 + j + 32768, bucketOf = (x: number, z: number): number => key(Math.floor(x / BUCKET), Math.floor(z / BUCKET));
const NONE_NEAR: readonly never[] = [];
interface Steps {
  rise: number;
  smooth: Float32Array;
  /** Pieces of a step, by the number of the step and of the two cuts across it. */
  kept: Map<string, Field>;
  seed: number;
  long: number;
}
interface Kept {
  use: Use;
  fields: Field[];
  steps?: Steps;
  /** Which fields, and which hedges and tracks, come near a bucket of ground. */
  near: Map<number, Field[]>;
  bounds: Map<number, Bound[]>;
  gates: Map<number, V2[]>;
}
const NOBODY = new Set(['icecap', 'snowfield', 'highrock', 'tundra', 'beach', 'palmshore', 'mangrove', 'swampwood', 'saltflat', 'seafloor', 'reef', 'volcanic', 'burnt', 'gloomwood', 'elderwood', 'deadland', 'barren', 'redwaste', 'crystalwaste', 'otherworld']);
const told = new WeakMap<Laid[], Field[]>();

const isTilled = ({ model: { use } }: Land): boolean => use !== undefined && use.share > 0;
/** Fields are cut in so many goes: one for each four hectares there may be of them. */
const goes = ({ model: { size, use } }: Land): number => Math.max(1, Math.ceil((size[0] * size[1] * clamp(use!.share)) / 40000));
const kept = slow((land) => goes(land) + 7, share, (k: Kept, land) => k.use === land.model.use);
/** How many steps it still takes to know the fields of a land, and one of them. */
export const fieldsLeft = (land: Land): number => (isTilled(land) ? kept.left(land) : 0), fieldsStep = kept.step;
const keptOf = (land: Land): Kept | null => (isTilled(land) ? kept.of(land) : null);
/** How good each point of the land is for a field, 0 to 255. */
function goodness(l: Lie, use: Use): Uint8Array {
  const { land } = l, { nx, nz, height, soil, damp, body, lakes } = land, out = new Uint8Array(nx * nz), steep = use.lay === 'terrace' ? 0.5 : Math.max(...use.crops.map(([c]) => steepest(cropOf(c)))), paddies = use.crops.some(([c]) => c === 'paddy');
  // (a raster may run on past the edge of the place: what lies there is nobody's, and no part of what there is to share)
  const main = mainland(land), ni = Math.min(nx, Math.floor(land.model.size[0] / land.cell) + 1), nj = Math.min(nz, Math.floor(land.model.size[1] / land.cell) + 1);
  for (let k = 0; k < out.length; k++) {
    if (k % nx >= ni || k >= nj * nx || !main[k]) continue;
    const c = l.countries[l.kind[k]], b = body[k], y = height[k], wet = damp[k] / 255;
    if (NOBODY.has(c.biome.id) || (b !== NONE && y < (b === SEA ? 1.6 : lakes[b - LAKE].level + 0.7)) || land.ice[k] > 0 || l.slope[k] > steep) continue;
    const warm = c.line === Infinity ? 1 : smooth(60, 240, c.line - y);
    out[k] = 255 * smooth(steep, steep * 0.45, l.slope[k]) * smooth(0.14, 0.27, wet) * (paddies ? 1 : smooth(0.98, 0.86, wet)) * smooth(0.15, 0.5, soil[k]) * warm;
  }
  return out;
}
function* share(land: Land): Generator<undefined, Kept> {
  const l = lieOf(land), use = land.model.use!;
  wildGoing(land);
  yield;
  mainland(land);
  yield;
  const good = goodness(l, use), k: Kept = { use, fields: [], near: new Map(), bounds: new Map(), gates: new Map() };
  let all = 0;
  yield;
  for (const g of good) all += g / 255;
  const want = clamp(use.share) * all * land.cell * land.cell, rate = (x: number, z: number, wide: number): number => {
    const u = (x + land.model.size[0] / 2) / land.cell, v = (z + land.model.size[1] / 2) / land.cell;
    if (u < wide || v < wide || u > land.model.size[0] / land.cell - wide || v > land.model.size[1] / land.cell - wide) return 0;
    return good[Math.round(v) * land.nx + Math.round(u)] / 255;
  };
  // (people settle together: what is kept lies in a few great patches, and what is left over is as whole)
  const settled = (x: number, z: number, r: number): number => l.wide(x / 620 + 71, z / 620) * 1.1 + r * 0.12;
  if (use.lay === 'terrace') yield* terraces(l, use, k, want, rate, settled);
  else yield* shared(l, use, k, want, good, rate, settled);
  return k;
}
/** The crop of a field, by share, by how it lies, and by what its neighbours have. */
function cropFor(use: Use, seed: number, a: number, b: number, slope: number, wet: number): string {
  let total = 0;
  const w = use.crops.map(([id, s]) => {
    const c = cropOf(id), v = s * clamp(1 + c.steep * (clamp(slope / 0.12) * 2 - 1), 0.1, 2) * clamp(1 + c.wet * (wet * 2 - 1), 0.1, 2) * (use.lay === 'terrace' ? 1 : smooth(steepest(c) * 1.1, steepest(c) * 0.75, slope) + 0.01);
    return (total += v), v;
  });
  let r = roll2(seed, a, b) * total, i = 0;
  while (i < w.length - 1 && (r -= w[i]) > 0) i++;
  return use.crops[i]?.[0] ?? 'pasture';
}
/** Mostly a little, now and then a good deal. */
const thinOf = (seed: number, a: number, b: number): number => {
  const r = roll2(seed + 7, a, b);
  return 0.62 * r * r;
};
const put = <T>(m: Map<number, T[]>, box: Rect, t: T): void => {
  for (let i = Math.floor(box[0] / BUCKET); i <= Math.floor(box[2] / BUCKET); i++) for (let j = Math.floor(box[1] / BUCKET); j <= Math.floor(box[3] / BUCKET); j++) {
    const k = key(i, j), l = m.get(k);
    l ? l.push(t) : m.set(k, [t]);
  }
};
/** The point of the land's rasters in the middle of a box. */
const middleOf = (land: Land, box: Rect): number => {
  const [hx, hz] = land.model.size, i = clamp(Math.round(((box[0] + box[2]) / 2 + hx / 2) / land.cell), 0, land.nx - 1), j = clamp(Math.round(((box[1] + box[3]) / 2 + hz / 2) / land.cell), 0, land.nz - 1);
  return j * land.nx + i;
};

// ---- fields between tracks ----
function* shared(l: Lie, use: Use, k: Kept, want: number, good: Uint8Array, rate: (x: number, z: number, wide: number) => number, settled: (x: number, z: number, r: number) => number): Generator<undefined, void> {
  const { land } = l, { seed, size } = land.model, turn = hang(land.height, good, land.nx, land.nz), lay = layout(seed, use, turn, [size[0] / 2, size[1] / 2]), cropSeed = hash(seed, 'fields/crops'), strip = use.lay === 'strip';
  // the best ground first, until there is enough of it
  const rated = lay.plots.map((p, at) => {
    let s = 0, least = 1;
    for (let q = 0; q < 16; q++) {
      const [x, z] = lay.to(lerp(p.u0, p.u1, ((q & 3) + 0.5) / 4), lerp(p.v0, p.v1, ((q >> 2) + 0.5) / 4)), g = rate(x, z, 1);
      (s += g / 16), (least = Math.min(least, g));
    }
    const [x, z] = lay.to((p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2);
    return { p, at, g: s, ok: s > 0.5 && (least > 0.12 || s > 0.78), rank: s * 0.5 + settled(x, z, roll2(cropSeed + 5, p.bi * 64 + p.n, p.bj)) };
  }).filter((r) => r.ok).sort((a, b) => b.rank - a.rank || a.at - b.at);
  const mine = new Map<number, Plot[]>(), order = new Map<Plot, number>();
  let has = 0;
  for (const r of rated) {
    if (has >= want) break;
    has += (r.p.u1 - r.p.u0) * (r.p.v1 - r.p.v0);
    order.set(r.p, r.at);
    const b = key(r.p.bi, r.p.bj), list = mine.get(b);
    list ? list.push(r.p) : mine.set(b, [r.p]);
  }
  const inset = use.bounds === 'none' ? 0.25 : use.bounds === 'trees' ? 1.4 : 0.9, gateSeed = hash(seed, 'fields/gates');
  const fit: Fit = (x, z) => {
    const i = Math.round((x + size[0] / 2) / land.cell), j = Math.round((z + size[1] / 2) / land.cell), at = j * land.nx + i, b = land.body[at];
    return i >= 0 && j >= 0 && i < land.nx && j < land.nz && l.slope[at] < 0.4 && (b === NONE || land.height[at] > (b === SEA ? 0 : land.lakes[b - LAKE].level) + 0.5);
  };
  let number = 0;
  const main = mainland(land), lies = (ring: Ring): boolean => {
    // (what a river cuts off can be a strip between it and a cliff)
    const [x0, z0, x1, z1] = boxOf(ring);
    let on = 0, all = 0;
    for (let q = 0; q < 64; q++) {
      const x = lerp(x0, x1, ((q & 7) + 0.5) / 8), z = lerp(z0, z1, ((q >> 3) + 0.5) / 8);
      if (inside(ring, x, z)) all++, (on += main[pointOf(land, x, z)]);
    }
    return on * 2 > all;
  };
  yield;
  const each = Math.ceil(order.size / goes(land));
  for (const [at, p] of [...order.keys()].sort((a, b) => order.get(a)! - order.get(b)!).entries()) {
    if (at && at % each === 0) yield;
    const side = (b: number): number => (strip && !(p.edge & b) ? 0.2 : inset), r: Rect = [p.u0 + side(1), p.v0 + side(4), p.u1 - side(2), p.v1 - side(8)], outline = around(lay, r), box = boxOf(outline), id = `field.${p.bi}.${p.bj}.${p.n}`;
    const m = middleOf(land, box), slope = l.slope[m], wet = land.damp[m] / 255, crop = strip && roll2(cropSeed + 1, p.bi * 64 + p.n, p.bj) < 0.72 ? cropFor(use, cropSeed + 2, p.bi, p.bj, slope, wet) : cropFor(use, cropSeed, p.bi * 64 + p.n, p.bj, slope, wet);
    const a = lay.to((p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2), b = lay.to((p.u0 + p.u1) / 2 + (p.down ? 0 : 6), (p.v0 + p.v1) / 2 + (p.down ? 6 : 0)), turnOfField = atan2(b[0] - a[0], b[1] - a[1]);
    // a gate, onto a track where there is one
    const sides = [1, 2, 4, 8].filter((s) => (p.track || p.edge) & s && (!p.track || p.track & s)), s = sides.length ? sides[Math.floor(roll2(gateSeed, p.bi * 64 + p.n, p.bj) * sides.length)] : 1, t = lerp(0.2, 0.8, roll2(gateSeed + 1, p.bi * 64 + p.n, p.bj));
    const gate = lay.to(s === 1 ? p.u0 : s === 2 ? p.u1 : lerp(p.u0, p.u1, t), s === 4 ? p.v0 : s === 8 ? p.v1 : lerp(p.v0, p.v1, t));
    if (use.bounds !== 'none') gated(k, gate);
    for (const [n, ring] of dry(land, outline, box).entries()) if (lies(ring)) {
      const f: Field = { id: n ? `${id}.${n}` : id, outline: ring, crop, bounds: use.bounds, gates: [], turn: turnOfField, thin: thinOf(cropSeed, p.bi * 64 + p.n, p.bj), box: boxOf(ring) };
      k.fields.push(f), put(k.near, f.box, f);
    }
    if (use.bounds !== 'none') number = edges(lay, k, fit, mine, order, p, use.bounds, strip, number);
  }
  for (const t of lay.tracks) {
    const by = (bi: number, bj: number): boolean => mine.has(key(bi, bj));
    if (!by(t.bi, t.bj) && !(t.down ? by(t.bi - 1, t.bj) : by(t.bi, t.bj - 1))) continue;
    number = line(lay, k, fit, 'track', t.a, t.b, TRACK, number);
  }
  if (use.bounds === 'none') return;
  yield;
  if (use.bounds === 'hedge' || use.bounds === 'wall') for (const at of yield* wanting(land, [...new Set([...k.bounds.values()].flat())], (x, z) => k.gates.get(bucketOf(x, z)) ?? NONE_NEAR, (x, z) => k.bounds.get(bucketOf(x, z)) ?? NONE_NEAR, (x, z) => k.near.get(bucketOf(x, z))?.some((f) => holds(f, x, z)) ?? false)) gated(k, at);
  // (each field is told of all that are open in what is round it, a neighbour's too, and of none that a river has cut off from it)
  for (const f of k.fields) for (const at of new Set(gatesIn(k, f.box))) if (within(f.outline, ...at, EDGE, true) < EDGE) f.gates.push({ at, width: GATE });
}
/** A gate stands no farther than this from the outline of a field it opens, metres. */
const EDGE = 2.4;
const gated = (k: Kept, at: V2): void => put(k.gates, grown([at[0], at[1], at[0], at[1]], GATE), at);
function gatesIn(k: Kept, box: Rect): V2[] {
  const out: V2[] = [];
  for (let i = Math.floor(box[0] / BUCKET); i <= Math.floor(box[2] / BUCKET); i++) for (let j = Math.floor(box[1] / BUCKET); j <= Math.floor(box[3] / BUCKET); j++) out.push(...(k.gates.get(key(i, j)) ?? NONE_NEAR));
  return out;
}
/** The outline of a rectangle of the plane on the ground, with a point every 14 m or less. */
function around(lay: Layout, [u0, v0, u1, v1]: Rect): Ring {
  const out: Ring = [], go = (a: V2, b: V2): void => {
    const n = Math.max(1, Math.ceil((Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])) / 14));
    for (let i = 0; i < n; i++) out.push(lay.to(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)));
  };
  go([u0, v0], [u1, v0]), go([u1, v0], [u1, v1]), go([u1, v1], [u0, v1]), go([u0, v1], [u0, v0]);
  return out;
}
/** Whether a hedge or a track goes over a place: not through water, nor up what is steep. */
type Fit = (x: number, z: number) => boolean;
/** Settles a line of the plane on the ground, cut into lengths of a bucket or so. Gives the number the next one begins at. */
function line(lay: Layout, k: Kept, fit: Fit, kind: Bound['kind'], a: V2, b: V2, width: number, number: number): number {
  const long = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), n = Math.max(1, Math.ceil(long / 42));
  for (let i = 0; i < n; i++) {
    const at = (t: number): V2 => lay.to(lerp(a[0], b[0], (i + t) / n), lerp(a[1], b[1], (i + t) / n)), l: V2[] = [];
    for (let q = 0; q <= 6; q++) l.push(at(q / 6));
    if (!l.every(([x, z], q) => q % 2 || fit(x, z))) continue;
    const w: Bound = { kind, line: l, width, number };
    put(k.bounds, grown(boxOf(l), width / 2 + 1.5), w), (number += 64);
  }
  return number;
}
/** What stands on the sides of a field: on one it shares with an earlier field, that one's hedge. */
function edges(lay: Layout, k: Kept, fit: Fit, mine: Map<number, Plot[]>, order: Map<Plot, number>, p: Plot, kind: Exclude<Use['bounds'], 'none'>, strip: boolean, number: number): number {
  for (const s of [1, 2, 4, 8]) {
    if (strip && !(p.edge & s)) continue;
    const down = s < 4, on = s === 1 ? p.u0 : s === 2 ? p.u1 : s === 4 ? p.v0 : p.v1;
    let runs: V2[] = [down ? [p.v0, p.v1] : [p.u0, p.u1]];
    for (const [i, j] of [[0, 0], down ? [s === 1 ? -1 : 1, 0] : [0, s === 4 ? -1 : 1]]) for (const q of mine.get(key(p.bi + i, p.bj + j)) ?? []) {
      if (order.get(q)! >= order.get(p)! || (down ? (s === 1 ? q.u1 : q.u0) : s === 4 ? q.v1 : q.v0) !== on) continue;
      const [a, b] = down ? [q.v0, q.v1] : [q.u0, q.u1];
      runs = runs.flatMap(([c, d]) => (b <= c || a >= d ? [[c, d] as V2] : ([[c, a], [b, d]] as V2[]).filter(([e, f]) => f - e > 1)));
    }
    for (const [a, b] of runs) number = line(lay, k, fit, kind, down ? [on, a] : [a, on], down ? [on, b] : [b, on], kind === 'ditch' ? 1.4 : 1, number);
  }
  return number;
}
/** A line made as wide as twice `half` for each of its points: boxes along it and a six-sided joint at every bend. */
function ribbon(points: readonly V2[], half: (i: number) => number): Poly[] {
  const out: Poly[] = [];
  for (let i = 0; i < points.length; i++) {
    const [ax, az] = points[i], r = half(i);
    out.push([[[ax + r, az], [ax + r / 2, az + r * 0.866], [ax - r / 2, az + r * 0.866], [ax - r, az], [ax - r / 2, az - r * 0.866], [ax + r / 2, az - r * 0.866]]]);
    if (i + 1 === points.length) break;
    const [bx, bz] = points[i + 1], q = half(i + 1), l = len(bx - ax, bz - az) || 1, x = -(bz - az) / l, z = (bx - ax) / l;
    out.push([[[ax + x * r, az + z * r], [bx + x * q, bz + z * q], [bx - x * q, bz - z * q], [ax - x * r, az - z * r]]]);
  }
  return out;
}
const areaOf = (r: Ring): number => Math.abs(turnOf(r)) / 2;
/**
 * What clipping leaves of a ring: pieces worth the name, the greatest first; the ring itself where nothing was cut. A hole
 * in the middle of a field is no edge of it and is left out. The clipper loses its way among edges that all but fall
 * together, as those of a river's many short stretches do: so everything is put on a grid, on a coarser one if it
 * still does, and a field that cannot be cut is no field, rather than a place that cannot be made.
 */
function without(ring: Ring, cuts: Poly[]): Ring[] {
  if (!cuts.length) return [ring];
  for (const g of [32, 8, 2]) {
    const on = (r: Ring): Ring => r.map(([x, z]) => [Math.round(x * g) / g, Math.round(z * g) / g]), from = on(ring), whole = areaOf(from);
    try {
      const left = pc.difference([from], ...cuts.map((c) => c.map(on) as Poly)).map((poly) => poly[0].slice(0, -1) as Ring).filter((r) => areaOf(r) > Math.min(whole * 0.12, 400)).sort((a, b) => areaOf(b) - areaOf(a));
      return left.length === 1 && Math.abs(areaOf(left[0]) - whole) < 1e-6 ? [ring] : left;
    } catch {
      continue;
    }
  }
  return [];
}
/** A field without the rivers that run through it and their banks. */
function dry(land: Land, ring: Ring, box: Rect): Ring[] {
  const cuts: Poly[] = [];
  for (const r of land.rivers) {
    let run: number[] = [];
    const done = (): void => void (run.length > 1 && cuts.push(...ribbon(run.map((i) => r.line[i]), (i) => r.width[run[i]] / 2 + r.bank[run[i]] * 0.6 + 2.5)), (run = []));
    let last = -1e9;
    for (let i = 0; i < r.line.length; i++) {
      const [x, z] = r.line[i], reach = r.width[i] / 2 + r.bank[i] + 24;
      if (x < box[0] - reach || x > box[2] + reach || z < box[1] - reach || z > box[3] + reach) done(), (last = -1e9);
      else if (last < 0 || len(x - r.line[last][0], z - r.line[last][1]) > 7 || i === r.line.length - 1) run.push(i), (last = i);
    }
    done();
  }
  return without(ring, cuts.filter((c) => meets(boxOf(c[0]), box)));
}

// ---- steps along the hill ----
interface Step {
  b: number;
  p: number;
  q: number;
}
/** Which piece of which step a place is on, and how far it is to the piece's edge, metres. */
function stepAt(l: Lie, s: Steps, x: number, z: number, out: Step): number {
  const { land } = l, { nx, nz, cell } = land, u = (x + land.model.size[0] / 2) / cell, v = (z + land.model.size[1] / 2) / cell, h = cubic(s.smooth, nx, nz, u, v) / s.rise, b = Math.floor(h), e = 1.5 / cell;
  const gx = cubic(s.smooth, nx, nz, u + e, v) - cubic(s.smooth, nx, nz, u - e, v), gz = cubic(s.smooth, nx, nz, u, v + e) - cubic(s.smooth, nx, nz, u, v - e), fall = Math.max(0.012, Math.sqrt(gx * gx + gz * gz) / 3);
  // each step is cut across at places of its own, so that no cut runs on down the hill
  const c = 0.86, d = 0.51, pu = (x * c + z * d) / s.long + roll2(s.seed, b, 1), pv = (z * c - x * d) / s.long + roll2(s.seed, b, 2), p = Math.floor(pu), q = Math.floor(pv);
  (out.b = b), (out.p = p), (out.q = q);
  // (a step ends where the ground itself leaves the evened-out hill the steps are drawn on, as it does into a gully, at the edge of the place, and short of any water)
  const y = cubic(land.height, nx, nz, u, v), [wx, wz] = land.model.size, off = Math.min((2 - Math.abs(y - h * s.rise)) * 2, wx / 2 - Math.abs(x) - 1, wz / 2 - Math.abs(z) - 1, ((h - b) * s.rise) / fall, ((b + 1 - h) * s.rise) / fall, (pu - p) * s.long, (p + 1 - pu) * s.long, (pv - q) * s.long, (q + 1 - pv) * s.long);
  // (by a river the ground falls away to its bed in less than the raster shows)
  return off > 0 && l.near[pointOf(land, x, z)] ? Math.min(off, offWater(land, x, z, y), (1.1 - Math.abs(wildAt(land, x, z) - h * s.rise)) * 1.4) : off;
}
/** How far off any water and its banks a place is, metres or thereabouts; below 0 in it. */
function offWater(land: Land, x: number, z: number, y: number): number {
  const b = bodyAt(land, x, z);
  let off = b === NONE ? Infinity : (y - (b === SEA ? 1 : land.lakes[b - LAKE].level) - 0.6) * 3;
  for (const r of riversAt(land, x, z)) off = Math.min(off, r.far - r.width / 2 - r.bank * 0.6 - 1.5);
  return off;
}
const named = (s: Step): string => `${s.b}.${s.p}.${s.q}`;
function* terraces(l: Lie, use: Use, k: Kept, want: number, rate: (x: number, z: number, wide: number) => number, settled: (x: number, z: number, r: number) => number): Generator<undefined, void> {
  const { land } = l, { seed, size } = land.model, s: Steps = { rise: clamp(use.parcel * 0.06, 0.8, 2.5), smooth: blur(land.height, land.nx, land.nz, Math.max(1, Math.round(9 / land.cell))), kept: new Map(), seed: hash(seed, 'fields/steps'), long: use.parcel * 1.8 };
  const near = Math.max(3, use.parcel / 6), pieces = new Map<string, { step: Step; n: number; g: number; x: number; y: number; z: number; low: number; high: number; box: Rect }>(), at: Step = { b: 0, p: 0, q: 0 };
  const each = Math.ceil(size[1] / near / goes(land));
  for (let z = -size[1] / 2 + near, row = 1; z < size[1] / 2; z += near, row++) {
    if (row % each === 0) yield;
    for (let x = -size[0] / 2 + near; x < size[0] / 2; x += near) {
      const g = rate(x, z, 1);
      if (g < 0.1) continue;
      if (stepAt(l, s, x, z, at) <= 0) continue;
      const id = named(at), e = pieces.get(id), y = cubic(land.height, land.nx, land.nz, (x + size[0] / 2) / land.cell, (z + size[1] / 2) / land.cell);
      if (e) e.n++, (e.g += g), (e.x += x), (e.y += y), (e.z += z), (e.low = Math.min(e.low, y)), (e.high = Math.max(e.high, y)), (e.box = [Math.min(e.box[0], x), Math.min(e.box[1], z), Math.max(e.box[2], x), Math.max(e.box[3], z)]);
      else pieces.set(id, { step: { ...at }, n: 1, g, x, y, z, low: y, high: y, box: [x, z, x, z] });
    }
  }
  // (over broken ground no step is level)
  const cropSeed = hash(seed, 'fields/crops'), rated = [...pieces].filter(([, e]) => e.g / e.n > 0.3 && e.n > 2 && e.high - e.low < s.rise * 2.5).map(([id, e]) => ({ id, e, rank: settled(e.x / e.n, e.z / e.n, 0) + (e.g / e.n) * 0.3 })).sort((a, b) => b.rank - a.rank || (a.id < b.id ? -1 : 1));
  let has = 0;
  for (const { id, e } of rated) {
    if (has >= want) break;
    has += e.n * near * near;
    const box = grown(e.box, near * 1.5), m = middleOf(land, box), slope = l.slope[m], wet = land.damp[m] / 255, c = hash2(s.seed, e.step.b * 911 + e.step.p, e.step.q);
    const f: Field = { id: `field.${id}`, outline: [], crop: cropFor(use, cropSeed, c, 0, slope, wet), bounds: use.bounds, gates: [], turn: along(land, s, e.x / e.n, e.z / e.n), level: e.y / e.n, thin: thinOf(cropSeed, c, 1), box };
    s.kept.set(id, f), k.fields.push(f), put(k.near, box, f);
  }
  k.steps = s;
}
/** The outline of a piece of a step, where it is asked for: what `stepAt` says, walked round. */
function traced(l: Lie, s: Steps, f: Field, id: string): Ring[] {
  const at: Step = { b: 0, p: 0, q: 0 }, want = id.split('.').map(Number);
  return rings((x, z) => {
    const off = stepAt(l, s, x, z, at);
    return (at.b === want[0] && at.p === want[1] && at.q === want[2] ? off : -Math.abs(off)) - BUND;
  }, f.box, 2.5).filter((r) => turnOf(r) > 120).map((r) => thinned(r, 0.25)).sort((a, b) => areaOf(b) - areaOf(a));
}
/** Half of the low bank between two steps, metres. */
const BUND = 0.45;

// ---- asked of a place ----
const here: Step = { b: 0, p: 0, q: 0 };
let last: Field | null = null, lastOf: Kept | null = null;
function holds({ box, outline }: Field, x: number, z: number): boolean {
  if (!(x > box[0] && x < box[2] && z > box[1] && z < box[3])) return false;
  let is = false;
  for (let i = 0, a = outline[outline.length - 1]; i < outline.length; i++) {
    const b = outline[i];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) is = !is;
    a = b;
  }
  return is;
}
/** The field a place is in, by the wild land: works lie over it. */
export function fieldAt(land: Land, x: number, z: number): Field | null {
  const k = keptOf(land);
  if (!k) return null;
  if (k.steps) return stepAt(lieOf(land), k.steps, x, z, here) < BUND ? null : (k.steps.kept.get(named(here)) ?? null);
  // (who asks for one place asks next for the one beside it, and no two fields lie over one another: so the last one found is tried first)
  if (last && lastOf === k && holds(last, x, z)) return last;
  const list = k.near.get(bucketOf(x, z));
  if (list) for (let i = 0; i < list.length; i++) if (list[i] !== last && holds(list[i], x, z)) return (lastOf = k), (last = list[i]);
  return null;
}
/** On the steps of a hill: how far a place is from the edge of the piece it is on, metres, or -1 where neither it nor what lies across that edge is kept. */
export function stepEdge(land: Land, x: number, z: number): number {
  const s = keptOf(land)?.steps;
  if (!s) return -1;
  const off = stepAt(lieOf(land), s, x, z, here);
  return s.kept.has(named(here)) ? off : -1;
}
/** How far a place is from a line, or `by` where it is farther than that: most of a long line is passed over at a glance. */
export function within(line: readonly V2[], x: number, z: number, by: number, closed = false): number {
  let best = by * by, [ax, az] = line[closed ? line.length - 1 : 0];
  for (let i = closed ? 0 : 1; i < line.length; i++) {
    const [bx, bz] = line[i], x0 = ax, z0 = az;
    (ax = bx), (az = bz);
    if ((x0 < bx ? x < x0 - by || x > bx + by : x < bx - by || x > x0 + by) || (z0 < bz ? z < z0 - by || z > bz + by : z < bz - by || z > z0 + by)) continue;
    const dx = bx - x0, dz = bz - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)), ex = x0 + dx * t - x, ez = z0 + dz * t - z;
    best = Math.min(best, ex * ex + ez * ez);
  }
  return Math.sqrt(best);
}
/** Whether a place is on kept land or nearer than `by` to it: on a field, a bank between two, a track. */
export function isKept(land: Land, x: number, z: number, by: number): boolean {
  const k = keptOf(land);
  if (!k) return false;
  if (k.steps) {
    for (let q = 0; q < 5; q++) {
      const off = stepAt(lieOf(land), k.steps, x + (q === 1 ? by : q === 2 ? -by : 0), z + (q === 3 ? by : q === 4 ? -by : 0), here);
      if (off > -1 && k.steps.kept.has(named(here))) return true;
      if (by <= 0) return false;
    }
    return false;
  }
  const at = bucketOf(x, z);
  for (const f of k.near.get(at) ?? []) {
    if (x < f.box[0] - by || x > f.box[2] + by || z < f.box[1] - by || z > f.box[3] + by) continue;
    if (inside(f.outline, x, z) || (by > 0 && within(f.outline, x, z, by, true) < by)) return true;
  }
  for (const b of k.bounds.get(at) ?? []) if (within(b.line, x, z, b.width / 2 + by * 0.5) < b.width / 2 + by * 0.5) return true;
  return false;
}
export const fieldsNear = (land: Land, x: number, z: number): readonly Field[] => keptOf(land)?.near.get(bucketOf(x, z)) ?? NONE_NEAR;
export const boundsNear = (land: Land, x: number, z: number): readonly Bound[] => keptOf(land)?.bounds.get(bucketOf(x, z)) ?? NONE_NEAR;
/** The gates about a place, each where it stands in its hedge or wall. */
export const gatesNear = (land: Land, x: number, z: number): readonly V2[] => keptOf(land)?.gates.get(bucketOf(x, z)) ?? NONE_NEAR;
/** Whether a place on a hedge or a wall is left open for a gate. */
export const isGate = (land: Land, x: number, z: number): boolean => gatesNear(land, x, z).some(([gx, gz]) => (gx - x) * (gx - x) + (gz - z) * (gz - z) < (GATE / 2) * (GATE / 2));
/** The way the furrows run at a place, as a turn about +Y that lays +Z along them; null where nothing is ploughed. */
export function furrowAt(land: Land, x: number, z: number): number | null {
  const f = fieldAt(land, x, z), s = keptOf(land)?.steps;
  if (!f || !s) return f ? f.turn : null;
  return along(land, s, x, z);
}
/** The turn that goes along the hill a step is cut from. */
function along(land: Land, s: Steps, x: number, z: number): number {
  const { nx, nz, cell, model } = land, u = (x + model.size[0] / 2) / cell, v = (z + model.size[1] / 2) / cell, e = 3 / cell;
  return atan2(cubic(s.smooth, nx, nz, u + e, v) - cubic(s.smooth, nx, nz, u - e, v), cubic(s.smooth, nx, nz, u, v + e) - cubic(s.smooth, nx, nz, u, v - e)) + PI / 2;
}

/** Every field of the land, as a map draws them and a game asks for them: without the ways, floors and pools that lie on them now. */
export function parcelsOf(land: Land): Field[] {
  const k = keptOf(land);
  if (!k) return [];
  let out = told.get(land.laid);
  if (out) return out;
  if (k.steps) for (const [id, f] of k.steps.kept) if (!f.outline.length) {
    const l = lieOf(land), [first, ...rest] = traced(l, k.steps, f, id);
    if (!first) continue;
    (f.outline = first), (f.box = boxOf(first));
    // (a step that comes round a hill twice is two fields to a game)
    for (const [n, r] of rest.entries()) k.fields.push({ ...f, id: `${f.id}.${n + 1}`, outline: r, box: boxOf(r) });
  }
  const cuts = new Map<number, Cut[]>();
  for (const l of land.laid) for (const c of cutsOf(l)) put(cuts, c.box, c);
  out = [];
  for (const f of k.fields) {
    if (!f.outline.length) continue;
    const near = new Set<Cut>();
    if (cuts.size) for (let i = Math.floor(f.box[0] / BUCKET); i <= Math.floor(f.box[2] / BUCKET); i++) for (let j = Math.floor(f.box[1] / BUCKET); j <= Math.floor(f.box[3] / BUCKET); j++) for (const c of cuts.get(key(i, j)) ?? []) if (meets(c.box, f.box)) near.add(c);
    if (!near.size) {
      out.push(f);
      continue;
    }
    // (to clip is dear, and one more house in a town is by few of its fields)
    const by = [...near];
    let had = left.get(f);
    if (!had || had.by.length !== by.length || had.by.some((c, i) => c !== by[i])) left.set(f, (had = { by, of: without(f.outline, by.map((c) => c.poly)).map((r, n) => (r === f.outline ? f : { ...f, id: n ? `${f.id}/${n}` : f.id, outline: r, box: boxOf(r), gates: f.gates.filter(({ at }) => within(r, ...at, EDGE, true) < EDGE) })) }));
    out.push(...had.of);
  }
  told.set(land.laid, out);
  return out;
}
/** A piece of what a work takes out of the fields it lies on; and what was left of a field when it was last asked about, by the pieces that were near it. */
interface Cut {
  poly: Poly;
  box: Rect;
}
const taken = new WeakMap<Laid, Cut[]>(), left = new WeakMap<Field, { by: Cut[]; of: Field[] }>();
function cutsOf(l: Laid): Cut[] {
  let c = taken.get(l);
  if (!c) {
    const w = l.work, polys: Poly[] = w.kind === 'level' || w.kind === 'pool' || w.kind === 'pit' ? [[w.outline]] : w.kind === 'way' || w.kind === 'channel' ? ribbon(few(l.line ?? w.line), () => w.width / 2 + 0.5) : [];
    taken.set(l, (c = polys.map((poly) => ({ poly, box: boxOf(poly[0]) }))));
  }
  return c;
}
const few = (l: readonly V2[]): V2[] => l.filter((_, i) => i % 3 === 0 || i === l.length - 1);
