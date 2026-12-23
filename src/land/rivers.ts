// Rivers as lines: the ways water takes over the raster, from the greatest down, each drawn smooth, wound where the ground
// lies level, given a level that never rises and the falls it needs, and cut into the raster so that its valley holds it.
import type { V2 } from '../geom';
import { clamp, cos, len, lerp, pow, sin, smooth, TAU } from '../maths';
import type { Model } from '../model';
import { noise2 } from '../noise';
import { hash } from '../rng';
import { DI, DJ } from './flow';
import { Line } from './line';
import { cubic } from './raster';
import type { River } from './types';
import { runoff, type Lying } from './waters';
import type { Ground } from './wear';

/** Metres across of a river that drains so many m² of country with so much rain. */
const widthOf = (area: number, rain: number): number => clamp(0.9 + 6.2 * Math.sqrt((area / 1e6) * runoff(rain)), 1, 160);
/** How much country it takes to make a river so wide, m². */
export const areaOf = (width: number, rain: number): number => {
  const w = Math.max(0, width - 0.9) / 6.2;
  return Math.min(4e10, ((w * w) / runoff(Math.max(0.15, rain))) * 1e6);
};
const depthOf = (width: number): number => clamp(0.16 * pow(width, 0.72), 0.15, 7);

/** Of a river, as the lattice can hold it: metres along it, half its width and its depth, with the pools under its falls. */
export function bedOf(r: River, step: number): { at: Float64Array; half: Float64Array; depth: Float64Array } {
  const n = r.line.length, at = new Float64Array(n), half = Float64Array.from(r.width, (w) => Math.max(w / 2, step * 1.05)), depth = Float64Array.from(r.depth, (d) => Math.max(d, 0.3));
  for (let i = 1; i < n; i++) at[i] = at[i - 1] + len(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]);
  for (const f of r.falls) {
    if (f.at + 1 >= n) continue;
    // the pool it has beaten out under it
    // (of the river's own width: that of the pool it lies in would grow from each step of a cascade to the next)
    const wide = Math.max(r.width[f.at] / 2, step * 1.05), long = wide * 2 + f.pool * 2;
    for (let i = f.at + 1; i < n && at[i] - at[f.at + 1] < long; i++) {
      const k = 1 - smooth(long * 0.4, long, at[i] - at[f.at + 1]);
      (depth[i] = Math.max(depth[i], f.pool * k)), (half[i] = Math.max(half[i], wide * lerp(1, 1.5, k)));
    }
  }
  return { at, half, depth };
}
/** How high over a river one that runs into it may stand so many metres from that one's edge: it is level with it when it gets there, and farther off no lower for it than a river may be steep. */
export const above = (off: number): number => (off <= 0 ? 0 : off * (0.12 + 0.02 * off));
/** Steeper than this a river falls, metres to a metre along. */
const STEEP = 0.62;

/** The raster points a line goes over, each next to the last. */
export function track(line: readonly V2[], g: Pick<Ground, 'nx' | 'nz' | 'cell'>): number[] {
  const { nx, nz, cell } = g, out: number[] = [], hx = (nx - 1) / 2, hz = (nz - 1) / 2;
  for (let s = 0; s + 1 < line.length; s++) {
    const ax = line[s][0] / cell + hx, az = line[s][1] / cell + hz, bx = line[s + 1][0] / cell + hx, bz = line[s + 1][1] / cell + hz, n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az))));
    for (let i = 0; i <= n; i++) {
      const u = Math.round(lerp(ax, bx, i / n)), v = Math.round(lerp(az, bz, i / n));
      if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
      const k = v * nx + u;
      if (out[out.length - 1] !== k) out.push(k);
    }
  }
  return out;
}
/**
 * Keeps the way of rivers that were said, so that all the wear works with the river where it is: the water of a point on one goes
 * to the next. Gives the points of the edge where they come in.
 */
export function keepSaid(model: Model, g: Ground): number[] {
  const comes: number[] = [], { nx, nz } = g;
  if (!model.waters.said.length) return comes;
  const forced = (g.forced = new Int32Array(nx * nz).fill(-1));
  g.ways = [];
  for (const r of model.waters.said) {
    const all = track(r.line, g), ways: number[][] = [[]];
    let own = new Set<number>(), over = false;
    const go = (k: number): boolean => {
      if (!own.has(k)) ways[ways.length - 1].push(k), own.add(k);
      // (one that comes to another ends there)
      return (over = forced[k] >= 0);
    };
    for (let i = 0; i < all.length; i++) {
      const k = all[i], d = i ? k - all[i - 1] : 0;
      // (one that goes out over the edge and comes in again somewhere else begins there anew)
      if (i && (Math.abs((k % nx) - (all[i - 1] % nx)) > 1 || Math.abs(((k / nx) | 0) - ((all[i - 1] / nx) | 0)) > 1)) ways.push([]), (own = new Set()), (over = false);
      else if (over) continue;
      // (by the lower corner and not aslant, or water could slip over between two of its points)
      else if (Math.abs(d) === nx + 1 || Math.abs(d) === nx - 1) {
        const p = all[i - 1] + (d > 0 ? nx : -nx), q = k - (d > 0 ? nx : -nx);
        if (go(g.h[p] < g.h[q] ? p : q)) continue;
      }
      go(k);
    }
    for (const way of ways) {
      if (way.length < 2) continue;
      const s = way[0];
      g.own[s] += areaOf(r.width, model.climate.rain);
      if (s % nx === 0 || s % nx === nx - 1 || s < nx || s >= nx * (nz - 1)) comes.push(s);
      for (let c = 0; c + 1 < way.length; c++) if (forced[way[c]] < 0) forced[way[c]] = way[c + 1];
      g.ways.push(way);
    }
  }
  runDown(g);
  return comes;
}
/** Cuts a bed that never rises along each river that was said. Asked before water is sent over the ground: a way that rose could lead it round in a ring. */
export function runDown(g: Ground): void {
  for (let again = 0; again < 2; again++) for (const way of g.ways ?? []) {
    // (and that stays over the sea until it is there, or the sea would come up it)
    const mouth = way.findIndex((k) => g.sea[k] === 1);
    let y = Infinity;
    way.forEach((k, i) => {
      // (over a lake that is held it goes at the water's level, and its bed stays)
      const lake = g.still !== undefined && g.still[k] > g.h[k];
      y = Math.min(y - 0.002, lake ? g.still![k] : g.h[k]);
      if (!lake) g.h[k] = i < mouth ? Math.max(y, 0.002 * (mouth - i)) : y;
    });
  }
}
/** What ice dug under the sea beside a river that was said, that river has filled again: or the sea would stand at the edge it comes in by, and all its bed be cut down to that. */
export function refill(g: Ground, was: Float32Array): void {
  const { h, nx, nz, sea } = g, dug = (k: number): boolean => h[k] < 0 && was[k] >= 0 && !sea[k], list = (g.ways ?? []).flat().filter((k) => !sea[k]);
  for (const k of list) if (dug(k)) h[k] = was[k];
  for (const k of list) for (let e = 0; e < 8; e++) {
    const i = (k % nx) + DI[e], j = ((k / nx) | 0) + DJ[e], p = j * nx + i;
    if (i >= 0 && j >= 0 && i < nx && j < nz && dug(p)) (h[p] = was[p]), list.push(p);
  }
}

interface Way {
  id: string;
  line: V2[];
  from: string;
  /** What it runs into, and the level of that; -Infinity over the edge. */
  into: string;
  end: number;
  /** The level it begins at, where that is another water's. */
  begin: number;
  width: Float32Array | number;
  depth?: number;
}
/** What another river is at a place: its level at the nearest point of its line, and how far off its edge is. */
type Other = (p: V2) => { level: number; off: number };

/** Finds them, and cuts them into the ground. None runs on the ice: they begin where it ends. */
export function rivers(model: Model, g: Ground, w: Lying, ice: Float32Array): River[] {
  const { h, nx, nz, cell, sea, own } = g, { lakes, lakeOf, outlets, flow, area } = w, { to, order } = flow, N = nx * nz, { climate, waters, size } = model, long = Math.max(...size), out: River[] = [], of = new Int32Array(N).fill(-1), hx = (nx - 1) / 2, hz = (nz - 1) / 2;
  const P = (k: number): V2 => [((k % nx) - hx) * cell, (((k / nx) | 0) - hz) * cell], point = ([x, z]: V2): number => clamp(Math.round(z / cell + hz), 0, nz - 1) * nx + clamp(Math.round(x / cell + hx), 0, nx - 1), edge = (k: number): boolean => k % nx === 0 || k % nx === nx - 1 || k < nx || k >= N - nx;
  const wide = (k: number): number => widthOf(area[k], climate.rain), rims = new Map<River, Line>(), lineOf = (r: River): Line => rims.get(r) ?? (rims.set(r, new Line(r.line)), rims.get(r)!), wets = (r: River, p: V2, more = 0): boolean => {
    const l = lineOf(r);
    return l.near(...p) <= r.width[l.at] / 2 + more;
  };
  const beds = new Map<River, Float64Array>(), otherOf = (r: River): Other => {
    const l = lineOf(r), half = beds.get(r) ?? (beds.set(r, bedOf(r, model.grid.step).half), beds.get(r)!);
    return (p) => {
      const far = l.near(...p);
      return { level: r.falls.some((f) => f.at === l.at) ? r.level[l.at + 1] : lerp(r.level[l.at], r.level[l.at + 1], l.t), off: far - lerp(half[l.at], half[l.at + 1], l.t) };
    };
  };
  // the ground next to a lake, which no river but its own may open
  const shore = Int16Array.from(lakeOf);
  for (let t = 0; t < 2; t++) {
    const was = Int16Array.from(shore);
    for (let k = nx + 1; k < N - nx - 1; k++) if (was[k] < 0) for (let d = 0; d < 8 && shore[k] < 0; d++) shore[k] = was[k + DI[d] + DJ[d] * nx];
  }
  /** The lake a point is in or next to, or -1. */
  const beside = (k: number): number => {
    if (lakeOf[k] >= 0 || shore[k] < 0) return lakeOf[k];
    const i = k % nx, j = (k - i) / nx;
    for (let d = 0; d < 8; d++) if (i + DI[d] >= 0 && j + DJ[d] >= 0 && i + DI[d] < nx && j + DJ[d] < nz && lakeOf[k + DI[d] + DJ[d] * nx] >= 0) return lakeOf[k + DI[d] + DJ[d] * nx];
    return -1;
  };
  // (and what another river lies in already)
  const bed = new Float32Array(N).fill(-Infinity);
  const make = (way: Way, main: River | null, parent?: River): void => {
    const half = (typeof way.width === 'number' ? way.width : way.width[way.width.length - 1]) / 2;
    let { end } = way, line = shortened(way.line, 2 * half + 4 * model.grid.step);
    if (main) {
      // it ends on the middle of the river it runs into, where its water first comes to that river's, and never on a fall; one that leaves a lake goes on to where that river has come down to the lake, and if it nowhere does there is none
      const l = lineOf(main), falls = (): boolean => main.falls.some((f) => f.at === l.at), there = (): number => (falls() ? main.level[l.at + 1] : lerp(main.level[l.at], main.level[l.at + 1], l.t));
      let c = 1;
      while (c < line.length - 1 && !(wets(main, line[c], half) && there() <= way.begin)) c++;
      l.near(...line[c]);
      // (less than a span is a ripple where they meet and is drawn as one: no brook is left out for that)
      if (there() > way.begin + 0.2) return;
      const fall = falls();
      (end = Math.min(there(), way.begin)), (line = [...line.slice(0, c), fall ? main.line[l.at + 1] : l.place(l.along)]);
    }
    line = inside(line, size);
    if (line.length < 2) return;
    line = evened(line, clamp((typeof way.width === 'number' ? way.width : way.width[0]) / 2, 2 * model.grid.step, 9) * 0.96);
    const width = Float32Array.from(line, (_, i) => (typeof way.width === 'number' ? way.width : way.width[Math.round((i / (line.length - 1)) * (way.width.length - 1))])), none = new Float32Array(0);
    // it keeps the level of a lake that it leaves as far as the lip of it, and only past that goes down
    const left = lakes.findIndex((l) => l.id === way.from);
    let lip = 0;
    if (left >= 0) for (let i = 0, top = -Infinity; i < line.length && beside(point(line[i])) === left; i++) {
      const y = cubic(h, nx, nz, line[i][0] / cell + hx, line[i][1] / cell + hz);
      if (y >= Math.min(top, way.begin - 0.3)) (lip = i), (top = Math.max(top, y));
    }
    // (which it goes over at the lowest point of the rim, or close by it where it winds)
    if (left >= 0 && outlets[left] >= 0) {
      const [x, z] = P(outlets[left]);
      let near = cell * 1.5;
      for (let i = 0; i < line.length && len(line[i][0] - line[0][0], line[i][1] - line[0][1]) < cell * 4; i++) {
        const d = len(line[i][0] - x, line[i][1] - z);
        if (d < near) (near = d), (lip = Math.max(lip, i));
      }
    }
    // (and that of a river as far as it is in its water)
    const leaves = parent && otherOf(parent);
    if (leaves) while (lip + 2 < line.length && leaves(line[lip + 1]).off <= 0) lip++;
    const r = graded(g, { id: way.id, from: way.from, into: way.into, line, level: none, width, bank: none, depth: Float32Array.from(width, (x) => way.depth ?? depthOf(x)), speed: none, falls: [] }, way.begin, end, lip, main ? otherOf(main) : undefined);
    const least = (k: number): number => {
      if (shore[k] < 0) return bed[k];
      const l = lakes[shore[k]], own = l.id === way.from || l.id === way.into;
      return Math.max(bed[k], own ? (beside(k) >= 0 ? l.level + 0.02 : -Infinity) : l.level + 0.3);
    };
    const own = cutIn(g, r, bed, (k, y) => (ice[k] > 0 || sea[k] ? h[k] : Math.max(y, least(k))), (k) => ice[k] === 0 && !sea[k] && lakeOf[k] < 0 && (shore[k] < 0 || lakes[shore[k]].id === way.from || lakes[shore[k]].id === way.into) && bed[k] === -Infinity);
    // (its points, those in its water and those it goes past the corner of: nothing slips over it between two of them)
    track(r.line, g).forEach((k, i, all) => {
      const d = i ? k - all[i - 1] : 0;
      own.push(k);
      if (Math.abs(d) === nx + 1 || Math.abs(d) === nx - 1) own.push(all[i - 1] + (d > 0 ? nx : -nx), k - (d > 0 ? nx : -nx));
    });
    for (const k of own) if (of[k] < 0) of[k] = out.length;
    out.push(r);
  };
  const water = (k: number): string | null => (lakeOf[k] >= 0 ? lakes[lakeOf[k]].id : sea[k] ? 'sea' : null), levelOf = (id: string): number => (id === 'sea' ? 0 : (lakes.find((l) => l.id === id)?.level ?? -Infinity));

  // those that were said, the widest first, as others may run into them or leave them as arms
  const holds = ([x, z]: V2): boolean => Math.abs(x) <= size[0] / 2 && Math.abs(z) <= size[1] / 2;
  for (const s of [...waters.said].sort((a, b) => b.width - a.width)) {
    // (one that goes out of the place and comes in again is as many rivers as it has stretches in it)
    const line = evened(s.line, cell), runs: V2[] = [], had = out.length;
    line.forEach((p, c) => void (holds(p) && (c && holds(line[c - 1]) ? (runs[runs.length - 1][1] = c) : runs.push([c, c]))));
    for (const [a, last] of runs) for (let c = a; c < last; ) {
      const by = Math.max(cell, s.width / 2), parent = out.find((r) => wets(r, line[c], by)), start = c, first = water(point(line[c])), rim = c > 0 || Math.abs(line[c][0]) > size[0] / 2 - cell || Math.abs(line[c][1]) > size[1] / 2 - cell;
      let from = rim ? 'in' : 'spring', begin = Infinity;
      if (parent) from = parent.id;
      else if (first) (from = first), (begin = levelOf(first));
      while (c <= last && ((parent && wets(parent, line[c], by)) || (first && water(point(line[c])) === first))) c++;
      // (one that never leaves the water it begins in is none)
      if (c > last) break;
      // (it comes in at the edge itself, wherever its first point in the place is)
      const head = parent || first ? Math.max(start, c - 1) : c === a && a > 0 ? a - 1 : start;
      if (parent) begin = otherOf(parent)(line[head]).level;
      const own: V2[] = parent ? [lineOf(parent).place(lineOf(parent).along)] : [];
      let into = 'out', main: River | null = null;
      for (; c <= last; c++) {
        const on = water(point(line[c]));
        if (on && (c + 1 >= line.length || water(point(line[c + 1])) === on)) {
          into = on;
          break;
        }
        if ((main = out.find((r) => wets(r, line[c])) ?? null)) break;
      }
      const go = [...own, ...line.slice(head + (parent ? 1 : 0), Math.min(line.length, c + 1))];
      if (main) into = main.id;
      else if (into === 'out' && c >= line.length && !edge(point(line[line.length - 1]))) {
        // one that ends on dry ground goes on the way the ground lets it
        for (let k = to[point(line[line.length - 1])]; k >= 0; k = to[k]) {
          go.push(P(k));
          if (water(k)) into = water(k)!;
          else if (of[k] >= 0) (main = out[of[k]]), (into = main.id);
          if (into !== 'out') break;
        }
      }
      // (one that only cuts a corner of the shore has not left the lake, and one that only cuts a corner of the place is none)
      if (go.length > 1 && go.length * cell >= (first && into === first ? 60 + 4 * s.width : from === 'in' && into === 'out' ? s.width : 0)) make({ id: `${s.id}/${out.length - had + 1}`, line: go, from, into, begin, end: levelOf(into), width: s.width, depth: s.depth }, main, parent);
      // (one that goes through a lake comes out of it again as another)
      if (into === 'out' || into === 'sea' || main) break;
      while (c < last && water(point(line[c + 1])) === into) c++;
    }
    // the longest of its stretches has its name, and the others that and a number, down the way it goes
    const parts = out.slice(had), long = (r: River): number => lineOf(r).long, name = new Map([...parts].sort((a, b) => long(b) - long(a)).slice(0, 1).map((r) => [r.id, s.id]));
    parts.filter((r) => !name.has(r.id)).forEach((r, i) => name.set(r.id, `${s.id}/${i + 2}`));
    for (const r of parts) (r.id = name.get(r.id)!), (r.from = name.get(r.from) ?? r.from), (r.into = name.get(r.into) ?? r.into);
  }

  // how much country it takes to feed a stream that is worth a line
  const need = waters.rivers <= 0 ? Infinity : ((lerp(0.15, 0.006, pow(waters.rivers, 0.6)) * 0.4e6) / runoff(climate.rain)) * Math.max(1, pow(long / 1024, 0.9)), stream = new Uint8Array(N), begins = new Int32Array(N).fill(-1), up = new Int32Array(N).fill(-1), mouths: number[] = [];
  for (let k = 0; k < N; k++) if (area[k] > need && !sea[k] && lakeOf[k] < 0 && ice[k] === 0) stream[k] = 1;
  if (waters.rivers > 0) outlets.forEach((k, n) => {
    if (k < 0 || sea[k] || lakeOf[k] >= 0 || ice[k] > 0) return;
    begins[k] = n;
    // (a lake that stands full runs over, however small it is)
    for (let q = k; q >= 0 && !sea[q] && lakeOf[q] < 0 && ice[q] === 0 && !stream[q]; q = to[q]) stream[q] = 1;
  });
  for (let c = N - 1; c >= 0; c--) {
    const k = order[c], t = to[k];
    if (t >= 0 && stream[k] && begins[t] < 0 && (up[t] < 0 || area[k] > area[up[t]])) up[t] = k;
  }
  for (let k = 0; k < N; k++) if (stream[k] && of[k] < 0) {
    const t = to[k];
    if (t < 0 || !stream[t] || of[t] >= 0 || up[t] !== k) mouths.push(k);
  }
  // each is followed up from its mouth by its greater arm, the greatest river first
  mouths.sort((a, b) => area[b] - area[a] || a - b);
  let number = 0;
  for (const m of mouths) {
    if (number >= 240) break;
    const all: number[] = [];
    for (let k = m; k >= 0 && lakeOf[k] < 0; k = up[k]) all.push(k);
    all.reverse();
    // (it ends where it first comes to another, though its valley may go on beside that one)
    const a = all.findIndex((k) => of[k] < 0), b = all.findIndex((k, i) => i > a && of[k] >= 0), path = a < 0 ? [] : all.slice(a, b < 0 ? undefined : b);
    if (!path.length) continue;
    let t = b < 0 ? to[m] : all[b];
    // (one that is too short to be drawn is a part of what runs into it)
    while (t >= 0 && of[t] < 0 && !water(t) && ice[t] === 0) path.push(t), (t = to[t]);
    // (water comes out of the ground at the foot of a steep place and not all down it)
    if (begins[path[0]] < 0 && !edge(path[0])) while (path.length > 6 && h[path[0]] - h[path[6]] > 0.45 * 6 * cell) path.shift();
    const first = path[0], lake = begins[first], main = t >= 0 && of[t] >= 0 && !water(t) ? out[of[t]] : null, into = t < 0 ? 'out' : (water(t) ?? main?.id ?? (ice[t] > 0 ? 'ice' : 'out'));
    if (path.length * cell < 36 && lake < 0) continue;
    if (lake >= 0) {
      // (its first point is in the lake it leaves)
      let best = -1;
      for (let d = 0; d < 8; d++) {
        const i = (first % nx) + DI[d], j = ((first / nx) | 0) + DJ[d], q = j * nx + i;
        if (i >= 0 && j >= 0 && i < nx && j < nz && lakeOf[q] === lake && (best < 0 || h[q] < h[best])) best = q;
      }
      if (best >= 0) path.unshift(best);
    }
    const width = Float32Array.from(path, wide);
    for (let i = 1; i < width.length; i++) width[i] = Math.max(width[i], width[i - 1]);
    if (t >= 0) path.push(t);
    if (path.length < 2) continue;
    do number++;
    while (waters.said.some((s) => s.id === `river${number}`));
    make({ id: `river${number}`, line: wind(model, g, path, width[width.length - 1], hash(model.seed, `river/${number}`), wide), from: lake >= 0 ? lakes[lake].id : edge(first) && own[first] > cell * cell * 2 ? 'in' : 'spring', into, begin: lake >= 0 ? lakes[lake].level : Infinity, end: levelOf(into), width: evenedWidth(width) }, main);
  }
  for (const l of lakes) {
    const r = out.find((q) => q.from === l.id);
    if (r) l.out = r.id;
  }
  return out;
}
/** A stream that joins makes a river wider over some way, not at a step. */
function evenedWidth(f: Float32Array): Float32Array {
  const L = f.length, r = Math.max(2, Math.round(L / 40)), s = new Float32Array(L);
  for (let i = 0; i < L; i++) {
    let t = 0, n = 0;
    for (let q = Math.max(0, i - r); q <= Math.min(L - 1, i + r); q++) (t += f[q]), n++;
    s[i] = t / n;
  }
  return s;
}

/** A line with a point at least every `step` metres, evenly. */
function evened(line: readonly V2[], step: number): V2[] {
  const l = new Line(line), n = Math.max(1, Math.ceil(l.long / step)), out: V2[] = [];
  let i = 0;
  for (let c = 0; c <= n; c++) {
    const s = (l.long * c) / n;
    while (i < l.many - 1 && l.gone[i + 1] < s) i++;
    const d = l.gone[i + 1] - l.gone[i], t = d > 0 ? clamp((s - l.gone[i]) / d) : 0;
    out.push([lerp(line[i][0], line[i + 1][0], t), lerp(line[i][1], line[i + 1][1], t)]);
  }
  return out;
}
/** A line without the loops by which it comes back so near to itself that the water breaks through between the two: there it goes straight across. */
function shortened(line: V2[], apart: number): V2[] {
  const { gone } = new Line(line), n = line.length, out: V2[] = [];
  for (let i = 0; i < n; i++) {
    out.push(line[i]);
    for (let j = n - 1; j > i && gone[j] - gone[i] > 3 * apart; j--) if (len(line[j][0] - line[i][0], line[j][1] - line[i][1]) < apart) {
      i = j - 1;
      break;
    }
  }
  return out;
}
/** What of a line is in the place, cut at its edge: from the first point in it to the first out of it again. */
function inside(line: V2[], [w, d]: V2): V2[] {
  const ok = ([x, z]: V2): boolean => Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2, out: V2[] = [];
  const cut = (a: V2, b: V2): V2 => {
    // (from a, in the place, towards b, out of it)
    let t = 1;
    if (Math.abs(b[0]) > w / 2) t = Math.min(t, ((b[0] > 0 ? w / 2 : -w / 2) - a[0]) / (b[0] - a[0]));
    if (Math.abs(b[1]) > d / 2) t = Math.min(t, ((b[1] > 0 ? d / 2 : -d / 2) - a[1]) / (b[1] - a[1]));
    return [clamp(lerp(a[0], b[0], t), -w / 2, w / 2), clamp(lerp(a[1], b[1], t), -d / 2, d / 2)];
  };
  for (let i = 0; i < line.length; i++) {
    if (ok(line[i])) {
      if (!out.length && i > 0) out.push(cut(line[i], line[i - 1]));
      out.push(line[i]);
    } else if (out.length) {
      out.push(cut(line[i - 1], line[i]));
      break;
    }
  }
  return out;
}

/** The way of a river over the raster as a river goes: no corner of the grid left, close to the bottom of a gorge, winding where there is room. */
function wind(model: Model, g: Ground, path: number[], wide: number, seed: number, widthAt: (k: number) => number): V2[] {
  const { nx, nz, cell, h } = g, n = path.length, X = new Float64Array(n), Z = new Float64Array(n), room = new Float64Array(n), W = new Float64Array(n), hx = (nx - 1) / 2, hz = (nz - 1) / 2;
  for (let i = 0; i < n; i++) (X[i] = ((path[i] % nx) - hx) * cell), (Z[i] = (((path[i] / nx) | 0) - hz) * cell), (W[i] = i && widthAt(path[i]) < W[i - 1] ? W[i - 1] : widthAt(path[i]));
  const reach = Math.max(2, Math.round((wide * 2.5) / cell) + 2);
  for (let i = 0; i < n; i++) {
    // how far to either side the ground stays near the level of the water
    const a = Math.max(0, i - reach), b = Math.min(n - 1, i + reach), dx = X[b] - X[a], dz = Z[b] - Z[a], l = len(dx, dz) || 1, y = h[path[i]], far = 4 * wide + 24, at = (s: number): number => cubic(h, nx, nz, (X[i] - (dz / l) * s) / cell + hx, (Z[i] + (dx / l) * s) / cell + hz);
    let free = far;
    for (const side of [-1, 1]) for (let s = cell; s < free; s += cell) if (Math.abs(at(s * side) - y) > 1 + 0.035 * s) free = s;
    room[i] = free;
  }
  const even = (f: Float64Array, r: number, times: number): void => {
    for (let t = 0; t < times; t++) {
      const was = Float64Array.from(f);
      for (let i = 1; i < n - 1; i++) {
        const q = Math.min(r, i, n - 1 - i);
        let s = 0;
        for (let k = -q; k <= q; k++) s += was[i + k];
        f[i] = s / (2 * q + 1);
      }
    }
  };
  even(room, 3, 2);
  const x0 = Float64Array.from(X), z0 = Float64Array.from(Z), r = Math.max(1, Math.round((1.2 * wide) / cell + 1.5));
  even(X, r, 3), even(Z, r, 3);
  for (let i = 0; i < n; i++) {
    const most = Math.max(cell * 0.9, room[i] * 0.8), dx = X[i] - x0[i], dz = Z[i] - z0[i], d = len(dx, dz);
    if (d > most) (X[i] = x0[i] + (dx * most) / d), (Z[i] = z0[i] + (dz * most) / d);
  }
  even(X, 1, 2), even(Z, 1, 2);
  let line = evened(Array.from(X, (x, i): V2 => [x, Z[i]]), Math.max(cell * 0.7, wide * 0.4));
  // bends about eleven widths from one to the next like it, thrown wide where the floor is and lagging behind themselves as real ones do
  const l = new Line(line), many = line.length, turn = noise2(seed), size = noise2(seed + 1), more: V2[] = [];
  let phase = (seed & 255) / 40, last = 0;
  for (let i = 0; i < many; i++) {
    const s = l.gone[Math.min(i, l.many)], p = (s / l.long) * (n - 1), k = Math.min(n - 2, Math.floor(p)), w = lerp(W[k], W[k + 1], p - k), free = lerp(room[k], room[k + 1], p - k), wave = 10 + 11 * w, fall = Math.max(0, h[path[Math.max(0, k - reach)]] - h[path[Math.min(n - 1, k + reach)]]) / (2 * reach * cell), idle = smooth(0.035, 0.004, fall);
    phase += ((s - last) / wave) * TAU * (1 + 0.8 * turn(s / wave / 1.7, 3.3)), (last = s);
    const ends = smooth(0, wave * 0.7, s) * smooth(0, wave * 0.7, l.long - s), a = Math.min(free * 0.75, (w + 1) * 3) * smooth(w * 0.8, w * 3, free) * clamp(0.55 + 0.95 * size(s / wave / 2.1, 7.7)) * lerp(0.25, 1, idle) * ends;
    const b = line[Math.min(many - 1, i + 2)], c = line[Math.max(0, i - 2)], dx = b[0] - c[0], dz = b[1] - c[1], d = len(dx, dz) || 1, side = a * sin(phase), on = -0.32 * a * sin(2 * phase + 0.4 * cos(phase));
    more.push([line[i][0] - (dz / d) * side + (dx / d) * on, line[i][1] + (dx / d) * side + (dz / d) * on]);
  }
  line = more;
  const lim: V2 = [model.size[0] / 2, model.size[1] / 2];
  return line.map(([x, z]) => [clamp(x, -lim[0], lim[0]), clamp(z, -lim[1], lim[1])]);
}

/** Gives a river its level: under its banks, never rising, tied to what it leaves and what it comes to; and where it drops, falls. As far as `lip` it has the level it begins at, and in the water of the `main` river it runs into the level of that. */
function graded(g: Ground, r: River, begin: number, end: number, lip: number, main?: Other): River {
  const { h, nx, nz, cell } = g, hx = (nx - 1) / 2, hz = (nz - 1) / 2, L = r.line.length, at = (x: number, z: number): number => cubic(h, nx, nz, x / cell + hx, z / cell + hz);
  const raw = new Float64Array(L), gone = new Float64Array(L);
  for (let i = 0, top = begin; i < L; i++) {
    const [x, z] = r.line[i];
    if (i) gone[i] = gone[i - 1] + len(x - r.line[i - 1][0], z - r.line[i - 1][1]);
    if (!lip || i > lip) top = Math.min(top, at(x, z) - 0.25 - r.depth[i] * 0.35);
    raw[i] = Math.max(top, end);
  }
  // where it goes over an edge: a fall is not evened into a slope, however wide the river is
  const brink = new Uint8Array(L);
  for (let i = 0; i + 1 < L; i++) {
    let j = i + 1;
    while (j + 1 < L && gone[j + 1] - gone[i] < 14) j++;
    if (raw[i] - raw[j] > 3 && raw[i] - raw[j] > STEEP * (gone[j] - gone[i])) for (let k = i; k <= j; k++) if (raw[Math.max(i, k - 1)] - raw[Math.min(j, k + 1)] > 0.3) brink[k] = 1;
  }
  const from = new Int32Array(L), till = new Int32Array(L);
  for (let i = 0, a = 0; i < L; i++) (from[i] = a), brink[i] && (a = i + 1);
  for (let i = L - 1, b = L; i >= 0; i--) (till[i] = b), brink[i] && (b = i);
  // evened over some widths (a mean of what never rises never rises), but nowhere over the ground
  const span = Math.max(8, Math.min(60, r.width[L - 1] * 5)), lv = new Float64Array(L), sum = new Float64Array(L + 1);
  for (let i = 0; i < L; i++) sum[i + 1] = sum[i] + raw[i];
  for (let i = 0, a = 0, b = 0; i < L; i++) {
    while (b < L && gone[b] <= gone[i] + span) b++;
    while (gone[a] < gone[i] - span) a++;
    const c = Math.max(a, from[i]), d = Math.min(b, till[i]);
    lv[i] = brink[i] || d <= c ? raw[i] : Math.min(raw[i], (sum[d] - sum[c]) / (d - c));
  }
  if (begin < Infinity) for (let i = 0; i < L && gone[i] < gone[lip] + 10; i++) {
    // (it comes down from there no higher than the ground it goes over)
    const y = lerp(begin, lv[i], clamp((gone[i] - gone[lip]) / 10));
    lv[i] = i <= lip ? begin : Math.min(begin, lip ? Math.max(lv[i], Math.min(y, at(...r.line[i]) - 0.1)) : y);
  }
  // a small step at its end is cut back into a slope; a great one is a fall
  if (end > -Infinity) {
    let m = L - 1;
    while (main && m > lip + 1 && main(r.line[m - 1]).off <= 0) m--;
    const low = main ? Math.max(end, main(r.line[m]).level) : end, high = lv[m - 1] - low, tip = Math.max(0.12, begin < Infinity ? (begin - low) / Math.max(1, gone[m] - gone[lip]) : 0);
    for (let i = m; i > lip && gone[m] - gone[i] < 45; i--) lv[i] = Math.max(low, high < 4 ? Math.min(lv[i], low + (gone[m] - gone[i]) * tip) : lv[i]);
    lv.fill(end, m + 1), (lv[m] = low);
  }
  for (let i = 1; i < L; i++) lv[i] = Math.min(lv[i], lv[i - 1]);
  for (let i = 0; i < L; i++) lv[i] = Math.max(lv[i], end);
  // where it goes on steeper than a stream runs over stones, and high enough for a fall: to which point, by the point it begins at
  const falling = new Int32Array(L), sheer = new Uint8Array(L);
  // (over again: a drop that is none is run down to from farther up, and what is lower for it may be the foot of one)
  for (let again = 0, foot = lip; again < 3; again++) {
    falling.fill(0), sheer.fill(0);
    for (let i = 0; i + 1 < L; i++) {
      // (a fall begins where the water goes down, not on the level before it)
      if (lv[i] - lv[i + 1] < 0.02) continue;
      let b = i, last = i;
      while (b + 1 < L && gone[b + 1] - gone[last] < 14) {
        if (lv[b] - lv[b + 1] > STEEP * (gone[b + 1] - gone[b])) last = b + 1;
        b++;
        if (last < b - 3) break;
      }
      // (over the lip of a lake, that stays where it is, also a small one)
      const drop = lv[i] - lv[last];
      if (last === i || drop < (lip && i === lip ? 1.2 : 3) || drop < 0.55 * (gone[last] - gone[i])) continue;
      (falling[i] = last), sheer.fill(1, i, last), (foot = last), (i = last - 1);
    }
    if (again === 2) break;
    // under its last fall it comes to the level of what it runs into as that is come to from any side
    if (main) for (let i = foot + 1; i < L - 1; i++) {
      const { level: y, off } = main(r.line[i]);
      if (off > 0) lv[i] = Math.min(lv[i], y + above(off));
    }
    for (let i = L - 2; i > lip; i--) if (!sheer[i]) lv[i] = Math.min(lv[i], lv[i + 1] + (STEEP - 0.02) * (gone[i + 1] - gone[i]));
  }

  const line: V2[] = [], level: number[] = [], width: number[] = [], depth: number[] = [], falls: River['falls'] = [], apart = Math.max(...gone.map((s, i) => (i ? s - gone[i - 1] : 0))) + 1e-3;
  const put = (p: V2, y: number, k: number): void => {
    // (no farther from the last than its points were before)
    const n = line.length - 1, a = line[n], many = n < 0 || falls.some((f) => f.at === n) ? 1 : Math.ceil(len(p[0] - a[0], p[1] - a[1]) / apart);
    for (let q = 1; q < many; q++) line.push([lerp(a[0], p[0], q / many), lerp(a[1], p[1], q / many)]), level.push(lerp(level[n], y, q / many)), width.push(r.width[k]), depth.push(r.depth[k]);
    line.push(p), level.push(y), width.push(r.width[k]), depth.push(r.depth[k]);
  };
  for (let i = 0; i < L; i++) {
    put(r.line[i], lv[i], i);
    if (!falling[i]) continue;
    const last = falling[i], drop = lv[i] - lv[last];
    // one fall, or some of a height; each lip where the ground comes down to it, and all but level from a foot to the next lip
    const many = Math.max(1, Math.round(drop / 38)), where = (y: number): [number, number] => {
      let c = i;
      while (c < last - 1 && lv[c + 1] > y) c++;
      const d = lv[c] - lv[c + 1];
      return [c, gone[c] + (d > 0 ? clamp((lv[c] - y) / d) : 0) * (gone[c + 1] - gone[c])];
    };
    for (let q = 0, a = lv[i]; q < many; ) {
      let n = q + 1, [k, s] = where(a), [, to] = n < many ? where(lv[i] - (drop * n) / many) : [0, gone[last]];
      const near = clamp((a - (lv[i] - (drop * n) / many)) * 0.1, 0.8, Math.max(1, Math.min(3, apart)));
      // (two lips closer than that are one)
      while (n < many && to - s < near + 1.5) n++, (to = n < many ? where(lv[i] - (drop * n) / many)[1] : gone[last]);
      const foot = lv[i] - (drop * n) / many;
      if (q) put(place(r.line, gone, k, s), a - 0.01, k);
      falls.push({ at: line.length - 1, top: level[level.length - 1], foot, pool: clamp((a - foot) * 0.18, 0.8, 9) });
      const f = Math.min(gone[last] - 0.01, s + near);
      while (k < last - 1 && gone[k + 1] < f) k++;
      put(place(r.line, gone, k, f), foot, k);
      for (let c = k + 1; c < last && gone[c] < to - 0.5; c++) if (gone[c] > f + 0.5) put(r.line[c], foot - 0.002 * (gone[c] - f), c);
      (q = n), (a = foot);
    }
    for (let c = last; c < L && lv[c] > level[level.length - 1]; c++) lv[c] = level[level.length - 1];
    i = last - 1;
  }
  const M = line.length, speed = new Float32Array(M), run = new Float64Array(M);
  // (as was done above, for the points that are new)
  if (main) for (let i = M - 2, there = true; i > (falls.length ? falls[falls.length - 1].at : lip); i--) {
    const { level: y, off } = main(line[i]);
    there &&= off <= 0;
    level[i] = there ? Math.max(level[i + 1], y) : Math.min(level[i], y + above(off));
  }
  for (let i = 1; i < M; i++) (run[i] = run[i - 1] + len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])), (level[i] = Math.max(end, Math.min(level[i], level[i - 1])));
  if (end > -Infinity) level[M - 1] = end;
  for (let i = 0; i < M; i++) {
    let a = i, b = i;
    while (a > 0 && run[i] - run[a] < 12 && !falls.some((f) => f.at === a - 1)) a--;
    while (b < M - 1 && run[b] - run[i] < 12 && !falls.some((f) => f.at === b)) b++;
    speed[i] = clamp(0.25 + 11 * Math.sqrt(Math.max(0, (level[a] - level[b]) / Math.max(1, run[b] - run[a]))) * pow(Math.min(depth[i], 3), 0.66), 0.25, 6);
  }
  for (const f of falls) (f.top = level[f.at]), (f.foot = level[f.at + 1]);
  return { ...r, line, level: Float32Array.from(level), width: Float32Array.from(width), depth: Float32Array.from(depth), bank: Float32Array.from(width, (w) => 1.4 + w * 0.55), speed, falls };
}
const place = (line: readonly V2[], gone: Float64Array, k: number, s: number): V2 => {
  const t = clamp((s - gone[k]) / Math.max(1e-6, gone[k + 1] - gone[k]));
  return [lerp(line[k][0], line[k + 1][0], t), lerp(line[k][1], line[k + 1][1], t)];
};

/** Cuts a river into the raster: no ground stands steep over its banks but where it falls, and none lies under its water beside it. `may` says how low a point may be cut that it would cut to a height, `lift` whether low ground beside the water may be raised over it: the bed of a lake may not. Gives the points it lies on. */
function cutIn(g: Ground, r: River, bed: Float32Array, may: (k: number, y: number) => number, lift: (k: number) => boolean): number[] {
  const { h, nx, nz, cell, rock } = g, hx = (nx - 1) / 2, hz = (nz - 1) / 2, low = new Map<number, number>(), up = new Map<number, number>(), far = new Map<number, number>();
  for (let s = 0; s + 1 < r.line.length; s++) {
    if (r.falls.some((f) => f.at === s)) continue;
    const [ax, az] = r.line[s], [bx, bz] = r.line[s + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, w = r.width[s] / 2, reach = w + r.bank[s] + cell * 3;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach) / cell + hx)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + reach) / cell + hx)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach) / cell + hz)), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + reach) / cell + hz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i - hx) * cell, z = (j - hz) * cell, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), d = len(x - ax - dx * t, z - az - dz * t);
      if (d > reach) continue;
      const k = j * nx + i, y = lerp(r.level[s], r.level[s + 1], t), side = Math.max(0, d - w), most = y + 0.35 + side * lerp(0.75, 1.6, rock[k]) + (side * side) / 40;
      // (by the stretch it is nearest to: what lies over a fall is not cut to the level of its foot)
      if (d >= (far.get(k) ?? Infinity)) continue;
      far.set(k, d), low.set(k, most);
      d < w + r.bank[s] ? up.set(k, y + 0.1 + side * 0.02) : up.delete(k);
    }
  }
  for (const [k, y] of low) {
    const least = up.get(k);
    h[k] = Math.min(h[k], may(k, y));
    if (least === undefined) continue;
    if (h[k] < least && lift(k)) h[k] = Math.min(least, h[k] + 2);
    bed[k] = Math.max(bed[k], least);
  }
  return [...up.keys()];
}
