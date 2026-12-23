// The ground at a place. `heightAt` is the one rule every part of the library asks; `groundAt` is what is drawn at the
// nearest level and what is walked: the same rule at the points of a lattice, flat between them, cut into the same
// triangles. So a foot stands on what is seen, and a physics engine's heightfield, the walker and the mesh agree.
//
// What is worked out to answer fast lies beside a land and not in it: from its rasters and rivers (`Wild`, shared by every
// land that differs in its works only) and from its works (`Index`), each found by the 32 m square a place is in.
import { biomeOf } from '../catalogue/biomes';
import { meets, type P3, type Rect, type V2 } from '../geom';
import { clamp, len, lerp, smooth } from '../maths';
import type { Layer, Work } from '../model';
import { noise2, type Noise2 } from '../noise';
import { hash } from '../rng';
import { frozenAt } from '../sky/lying';
import type { Now } from '../sky/types';
import { beyondAt } from './beyond';
import { blur, cubic, linear } from './raster';
import { clayOf, rockAt, rockworkOf, treadAt, type Rockwork } from './rock';
import { DRY, LAKE, NONE, SEA, type Changed, type Laid, type Land, type River, type Tile, type Water } from './types';
import { boxesOf, cutAt, evenly, floorOf, heighten, offFlat, ready, settle, wetIn, type Before, type Done, type Piece } from './works';

export { evenly, turnTo, worksFor, type Footprint, type Placed } from './works';

const BUCKET = 32;
const at = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
const key = (x: number, z: number): number => at(Math.floor(x / BUCKET), Math.floor(z / BUCKET));
const buckets = (r: Rect, f: (k: number) => void): void => {
  for (let i = Math.floor(r[0] / BUCKET); i <= Math.floor(r[2] / BUCKET); i++) for (let j = Math.floor(r[1] / BUCKET); j <= Math.floor(r[3] / BUCKET); j++) f(at(i, j));
};
/** Adds a stretch of a line to those of a list, growing the last if it goes on from there. */
const stretch = (runs: number[], from: number, to: number): void => void (runs.length && runs[runs.length - 1] === from ? (runs[runs.length - 1] = to) : runs.push(from, to));

// ---- what the rasters and the rivers give --------------------------------------------------------------------
/** A river made ready to be asked of many places. */
export interface Stream {
  river: River;
  x: Float64Array;
  z: Float64Array;
  /** Metres along it, half its width as the lattice can hold it, its bank and its depth with the pools under falls. */
  at: Float64Array;
  half: Float64Array;
  bank: Float64Array;
  depth: Float64Array;
  /** Of each stretch, how many falls are above it, and the level at its start and its end. */
  leg: Uint8Array;
  from: Float64Array;
  to: Float64Array;
  /** Which stream it runs into, or -1; and whether it comes to the sea in the end, so that tide goes up it. */
  into: number;
  tidal: boolean;
  /** `slimTo`, by size of square. */
  slim: Map<number, number>;
}
interface Near {
  n: number;
  runs: number[];
}
interface Wild {
  land: Land;
  /** The small unevenness of soft ground: its octaves, and how many swells of each to a metre. */
  octaves: Noise2[];
  fine: number[];
  /** What the bare rock is cut into, and four numbers to each point of the raster: how high soft ground swells there, how much of it is rock, and how the ground rises along x and z, evened a little. */
  rock: Rockwork;
  lie: Float32Array;
  icy: boolean;
  body: Uint16Array;
  /** The water each point stands over, farther up the rock beside it than `Land.body` goes. */
  over: Uint16Array;
  /** How far down the rock by a river may be cut. */
  least: Float32Array;
  streams: Stream[];
  near: Map<number, Near[]>;
  /** The least tide at which the sea comes to a point of the raster, made when a tide is first asked about. */
  tides?: Float32Array;
}

/** How uneven ground of a surface is beside turf: sand is laid smooth by wind and water, fields by the plough. */
const UNEVEN: Record<string, number> = { sand: 0.15, wetsand: 0.05, dune: 0.15, coral: 0.15, blacksand: 0.2, salt: 0.03, cracked: 0.2, mud: 0.3, paddy: 0, plough: 0.2, wheat: 0.2, pasture: 0.5, snow: 0.4, firn: 0.4, glacier: 0.6, ash: 0.6, regolith: 0.8, rust: 0.6, seabed: 0.4, gravel: 0.6, lichen: 1.3, heath: 1.3, peat: 1.2, scree: 1.6 };

function lieOf(land: Land): Float32Array {
  const { nx, nz, cell, height: h, soil, body, kind, ice } = land, even = blur(h, nx, nz, 1, 1), out = new Float32Array(nx * nz * 4), of = land.model.kinds.map((k) => {
    let s = 0, t = 0;
    for (const [id, share] of biomeOf(k.biome).floor) (s += (UNEVEN[id] ?? 1) * share), (t += share);
    return t ? s / t : 1;
  }), kept = land.model.use?.share ?? 0;
  for (let j = 0, k = 0; j < nz; j++)
    for (let i = 0; i < nx; i++, k++) {
      const i0 = i > 0 ? 1 : 0, i1 = i < nx - 1 ? 1 : 0, j0 = j > 0 ? 1 : 0, j1 = j < nz - 1 ? 1 : 0, dx = (even[k + i1] - even[k - i0]) / ((i0 + i1) * cell), dz = (even[k + j1 * nx] - even[k - j0 * nx]) / ((j0 + j1) * cell), slope = Math.sqrt(dx * dx + dz * dz), bare = 1 - clamp(soil[k] / 0.8), level = body[k] === NONE ? DRY : body[k] === SEA ? 0 : land.lakes[body[k] - LAKE].level;
      // (still where the water's edge runs, so that a shore is a line and not a string of puddles)
      const shore = level === DRY ? 1 : smooth(0.1, 1.6, Math.abs(h[k] - level)), tame = (of[kind[k]] ?? 1) * (1 - 0.7 * kept * (1 - smooth(0.06, 0.2, slope)));
      // (the brink of a wall is as level as what lies behind it: the least of the ways it goes down or up says how much of a face it is)
      const y = h[k], w = i > 0 ? Math.abs(y - h[k - 1]) : 1e9, e = i < nx - 1 ? Math.abs(y - h[k + 1]) : 1e9, n = j > 0 ? Math.abs(y - h[k - nx]) : 1e9, m = j < nz - 1 ? Math.abs(y - h[k + nx]) : 1e9, a = Math.min(w, e), b = Math.min(n, m), face = Math.sqrt(a * a + b * b) / cell;
      (out[k * 4 + 2] = dx), (out[k * 4 + 3] = dz);
      // (ice is as smooth as it lies, whatever is under it)
      if (ice[k] > 0) continue;
      out[k * 4] = 0.012 * tame * shore * (1 - bare);
      out[k * 4 + 1] = Math.min(1, 0.5 + tame) * (0.2 + 0.8 * shore) * bare * Math.max(smooth(0.02, 0.45, face), 0.5 * smooth(0.4, 0.1, slope));
    }
  return out;
}
/**
 * The raster of bodies with what is no part of them left out: `Land.body` goes on under the banks, and past a thin bank, below
 * the lip of an outlet or behind a dyke, there is ground lower than the water that the water does not come to.
 */
function joined(land: Land): Uint16Array {
  const { nx, nz, cell, body, height: h } = land, N = nx * nz, out = Uint16Array.from(body), far = Math.max(2, Math.ceil(24 / cell)), hang = new Uint8Array(N), list: number[] = [];
  const level = (b: number): number => (b === SEA ? 0 : land.lakes[b - LAKE].level), under = (k: number): boolean => body[k] !== NONE && h[k] < level(body[k]);
  const round = (k: number, f: (q: number) => void): void => {
    const i = k % nx, j = (k - i) / nx;
    for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) if (a !== i || b !== j) f(b * nx + a);
  };
  const flood = (): void => {
    for (let c = 0; c < list.length; c++) round(list[c], (q) => !hang[q] && body[q] === body[list[c]] && under(q) && ((hang[q] = 1), list.push(q)));
  }, seed = (k: number): void => void (!hang[k] && under(k) && ((hang[k] = 1), list.push(k)));
  for (let i = 0; i < nx; i++) for (const k of [i, (nz - 1) * nx + i]) if (body[k] === SEA) seed(k);
  for (let j = 0; j < nz; j++) for (const k of [j * nx, j * nx + nx - 1]) if (body[k] === SEA) seed(k);
  land.lakes.forEach((l, n) => {
    const i = clamp(Math.round((l.middle[0] + land.model.size[0] / 2) / cell), 0, nx - 1), j = clamp(Math.round((l.middle[1] + land.model.size[1] / 2) / cell), 0, nz - 1);
    if (body[j * nx + i] === LAKE + n) seed(j * nx + i);
  });
  flood();
  // what lies farther from the rest than a bank goes is water of its own (a lagoon behind its reef), and stays
  const steps = new Uint8Array(N).fill(255);
  let edge = list.slice();
  for (const k of edge) steps[k] = 0;
  for (let d = 1; d <= far; d++) {
    const next: number[] = [];
    for (const k of edge) round(k, (q) => steps[q] === 255 && ((steps[q] = d), next.push(q)));
    edge = next;
  }
  list.length = 0;
  for (let k = 0; k < N; k++) if (steps[k] === 255) seed(k);
  flood();
  for (let k = 0; k < N; k++) if (!hang[k] && under(k)) out[k] = NONE;
  // and a rim that goes down on its other side has the water on this side only (a square with wet ground at a corner is the water's all
  // the same, and what lies between points of a rim by a cliff dips under them)
  for (let k = 0; k < N; k++) {
    if (body[k] !== NONE && hang[k]) continue;
    const i = k % nx, j = (k - i) / nx;
    for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) {
      const q = b * nx + a;
      if (out[q] !== NONE && !hang[q] && h[k] < level(body[q])) out[q] = NONE;
    }
  }
  return out;
}
function overOf(land: Land): Uint16Array {
  const { nx, nz, cell, body, height: h, lakes } = land, out = Uint16Array.from(body), level = (b: number): number => (b === SEA ? 0 : lakes[b - LAKE].level);
  let front: number[] = [];
  for (let k = 0; k < out.length; k++) if (out[k] !== NONE && h[k] >= level(out[k])) front.push(k);
  for (let pass = Math.ceil(56 / cell); pass > 0 && front.length; pass--) {
    const next: number[] = [];
    for (const k of front) {
      const i = k % nx, j = (k - i) / nx, y = level(out[k]);
      for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) {
        const q = b * nx + a;
        if (out[q] === NONE && h[q] >= y && h[q] < y + 60) (out[q] = out[k]), next.push(q);
      }
    }
    front = next;
  }
  return out;
}
function streamOf(land: Land, r: River): Stream {
  const n = r.line.length, step = land.step, s: Stream = { river: r, x: Float64Array.from(r.line, (p) => p[0]), z: Float64Array.from(r.line, (p) => p[1]), at: new Float64Array(n), half: Float64Array.from(r.width, (w) => Math.max(w / 2, step * 1.05)), bank: Float64Array.from(r.bank, (b) => Math.max(b, step * 3.2)), depth: Float64Array.from(r.depth, (d) => Math.max(d, 0.3)), leg: new Uint8Array(n), from: Float64Array.from(r.level), to: new Float64Array(n), into: -1, tidal: false, slim: new Map() };
  for (let i = 1; i < n; i++) s.at[i] = s.at[i - 1] + len(s.x[i] - s.x[i - 1], s.z[i] - s.z[i - 1]);
  for (let i = 0; i < n; i++) s.to[i] = r.level[Math.min(n - 1, i + 1)];
  for (const f of r.falls) {
    if (f.at + 1 >= n) continue;
    if (f.at) s.to[f.at - 1] = f.top;
    s.from[f.at] = s.to[f.at] = f.foot;
    for (let i = f.at; i < n; i++) s.leg[i]++;
    // the pool it has beaten out under it
    // (of the river's own width: that of the pool it lies in would grow from each step of a cascade to the next)
    const wide = Math.max(r.width[f.at] / 2, step * 1.05), long = wide * 2 + f.pool * 2;
    for (let i = f.at + 1; i < n && s.at[i] - s.at[f.at + 1] < long; i++) {
      const k = 1 - smooth(long * 0.4, long, s.at[i] - s.at[f.at + 1]);
      (s.depth[i] = Math.max(s.depth[i], f.pool * k)), (s.half[i] = Math.max(s.half[i], wide * lerp(1, 1.5, k)));
    }
  }
  return s;
}
/** How low the clefts of rock may go by a river: not under its water as far as ten metres off, and from there down at a slope. Else it would run along a dam between two pits. */
function leastOf({ rivers, nx, nz, cell }: Land): Float32Array {
  const out = new Float32Array(nx * nz).fill(-1e9), off = new Float32Array(nx * nz).fill(22), hx = (nx - 1) / 2, hz = (nz - 1) / 2;
  for (const { line, level } of rivers) for (let i = 0; i < line.length; i++) {
    const [x, z] = line[i], u = x / cell + hx, v = z / cell + hz, r = 22 / cell;
    for (let b = Math.max(0, Math.ceil(v - r)); b <= Math.min(nz - 1, v + r); b++) for (let a = Math.max(0, Math.ceil(u - r)); a <= Math.min(nx - 1, u + r); a++) {
      const k = b * nx + a, d = Math.sqrt((a - u) * (a - u) + (b - v) * (b - v)) * cell;
      if (d < off[k]) (off[k] = d), (out[k] = level[i] - Math.max(0, d - 10));
    }
  }
  return out;
}
/** The stone most of its bare rock is of. */
function stoneOf(land: Land): string {
  const { kinds } = land.model, many = new Float64Array(kinds.length);
  for (let k = 0; k < land.kind.length; k += 3) if (land.soil[k] < 0.4 && many.length) many[land.kind[k]]++;
  const all = new Map<string, number>();
  kinds.forEach((k, i) => all.set(k.stone, (all.get(k.stone) ?? 0) + many[i]));
  let best = kinds[0]?.stone ?? '', most = 0;
  for (const [id, n] of all) if (n > most) (most = n), (best = id);
  return best;
}
const wilds = new WeakMap<Float32Array, Wild>();
function wildOf(land: Land): Wild {
  // (the same rasters and rivers under another list of works give the same)
  const known = wilds.get(land.height), was = known?.land;
  if (known && was && was.rivers === land.rivers && was.lakes === land.lakes && was.body === land.body && was.ice === land.ice && was.soil === land.soil && was.kind === land.kind && was.beyond === land.beyond && was.step === land.step && was.model.seed === land.model.seed) return known;
  const { cell, step } = land, w: Wild = { land, octaves: [], fine: [], rock: rockworkOf(land.model.seed, stoneOf(land), cell, step, clayOf(land.model)), lie: lieOf(land), least: leastOf(land), icy: land.ice.some((v) => v > 0), body: joined(land), over: overOf(land), streams: [], near: new Map() }, seed = hash(land.model.seed, 'bumps');
  // from the lengths the raster leaves out down to what the lattice can carry
  for (let l = Math.max(10, cell * 3), k = 0; k < 5 && (k < 1 || l > step * 3.5); l /= 2.03, k++) w.octaves.push(noise2(seed + k * 7919)), w.fine.push(1 / l);
  w.streams = land.rivers.filter((r) => r.line.length > 1).map((r) => streamOf(land, r));
  const number = new Map(w.streams.map((s, n) => [s.river.id, n]));
  w.streams.forEach((s, n) => {
    s.into = number.get(s.river.into) ?? -1;
    let t = n, c = 0;
    while (w.streams[t].river.into !== 'sea' && number.has(w.streams[t].river.into) && c++ < 64) t = number.get(w.streams[t].river.into)!;
    s.tidal = w.streams[t].river.into === 'sea';
    for (let i = 0; i + 1 < s.x.length; i++) {
      const reach = Math.max(s.half[i], s.half[i + 1]) + Math.max(s.half[i], s.half[i + 1], s.bank[i], s.bank[i + 1]) + step * 2;
      buckets([Math.min(s.x[i], s.x[i + 1]) - reach, Math.min(s.z[i], s.z[i + 1]) - reach, Math.max(s.x[i], s.x[i + 1]) + reach, Math.max(s.z[i], s.z[i + 1]) + reach], (k) => {
        let list = w.near.get(k);
        if (!list) w.near.set(k, (list = []));
        if (!list.length || list[list.length - 1].n !== n) list.push({ n, runs: [] });
        stretch(list[list.length - 1].runs, i, i + 1);
      });
    }
  });
  wilds.set(land.height, w);
  return w;
}

/** Where a place is on a river: the stretch, how far along it, how far from the middle and past the edge, and what it is there. */
interface Hit {
  n: number;
  s: Stream;
  i: number;
  t: number;
  far: number;
  off: number;
  half: number;
  bank: number;
  level: number;
  depth: number;
}
// (eight rivers never meet; the places are used again for every question, so that none makes garbage)
const HITS: Hit[] = Array.from({ length: 8 }, () => ({ n: 0, s: null as unknown as Stream, i: 0, t: 0, far: 0, off: 0, half: 0, bank: 0, level: 0, depth: 0 }));
/** Every river near a place, one hit to each, into `HITS`; gives how many. A little past the banks they are told too. */
function hitsAt(w: Wild, px: number, pz: number): number {
  const list = w.near.get(key(px, pz));
  if (list === undefined) return 0;
  let n = 0;
  for (let q = 0; q < list.length && n < HITS.length; q++) {
    const { n: number, runs } = list[q], s = w.streams[number], { x, z } = s;
    let best = Infinity, bi = 0, bt = 0;
    for (let r = 0; r < runs.length; r += 2)
      for (let i = runs[r]; i < runs[r + 1]; i++) {
        const ax = x[i], az = z[i], dx = x[i + 1] - ax, dz = z[i + 1] - az, l2 = dx * dx + dz * dz, qx = px - ax, qz = pz - az;
        let t = l2 > 0 ? (qx * dx + qz * dz) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = qx - dx * t, ez = qz - dz * t, f = ex * ex + ez * ez;
        if (f < best) (best = f), (bi = i), (bt = t);
      }
    const h = HITS[n], a = bi, b = bi + 1;
    h.half = lerp(s.half[a], s.half[b], bt);
    h.bank = lerp(s.bank[a], s.bank[b], bt);
    h.far = Math.sqrt(best);
    h.off = h.far - h.half;
    if (h.off > Math.max(h.half, h.bank) + w.land.step * 2) continue;
    (h.n = number), (h.s = s), (h.i = bi), (h.t = bt), (h.level = lerp(s.from[a], s.to[a], bt)), (h.depth = lerp(s.depth[a], s.depth[b], bt));
    n++;
  }
  // one that runs into another comes to the other's level by the time it is in it
  for (let a = 0; a < n && n > 1; a++)
    for (let b = 0; b < n; b++) {
      const p = HITS[a], m = HITS[b];
      if (p.s.into !== m.n || m.off >= m.bank || p.level <= m.level || p.s.at[p.s.at.length - 1] - p.s.at[p.i] > 4 * (m.half + m.bank) + 10) continue;
      p.level = m.off <= 0 ? m.level : lerp(m.level, p.level, smooth(0, m.bank, m.off));
    }
  return n;
}
export interface OnRiver {
  river: River;
  /** How far from its middle line, how far along in points of the line, and there: its level, width, bank, depth, way and speed. */
  far: number;
  at: number;
  level: number;
  width: number;
  bank: number;
  depth: number;
  way: V2;
  speed: number;
}
/** Every river whose water or banks a place is on, the nearest by its edge first. */
export function riversAt(land: Land, x: number, z: number): OnRiver[] {
  const n = hitsAt(indexOf(land).wild, x, z), out: OnRiver[] = [];
  for (let q = 0; q < n; q++) {
    const h = HITS[q], r = h.s.river, i = h.i, dx = h.s.x[i + 1] - h.s.x[i], dz = h.s.z[i + 1] - h.s.z[i], l = len(dx, dz) || 1;
    if (h.off < h.bank) out.push({ river: r, far: h.far, at: i + h.t, level: h.level, width: h.half * 2, bank: h.bank, depth: h.depth, way: [dx / l, dz / l], speed: lerp(r.speed[i], r.speed[i + 1], h.t) });
  }
  return out.sort((a, b) => a.far - a.width / 2 - (b.far - b.width / 2));
}
export const riverAt = (land: Land, x: number, z: number): OnRiver | null => riversAt(land, x, z)[0] ?? null;

function bodyOf(w: Wild, x: number, z: number, b: Uint16Array = w.body): number {
  const { nx, nz, cell, model } = w.land, u = (x + model.size[0] / 2) / cell, v = (z + model.size[1] / 2) / cell;
  if (u < 0 || v < 0 || u > nx - 1 || v > nz - 1) {
    const o = w.land.beyond;
    if (!o) return model.waters.sea ? SEA : NONE;
    const i = clamp(Math.round((x / o.cell) + (o.nx - 1) / 2), 0, o.nx - 1), j = clamp(Math.round((z / o.cell) + (o.nz - 1) / 2), 0, o.nz - 1);
    return o.body[j * o.nx + i];
  }
  const i = Math.min(Math.floor(u), nx - 2), j = Math.min(Math.floor(v), nz - 2), k = j * nx + i, s = u - i, t = v - j, a = b[k], c = b[k + 1], d = b[k + nx], e = b[k + nx + 1];
  // (the same at all four points, as nearly everywhere)
  if (a === c && a === d && a === e) return a;
  let best: number = NONE, far = Infinity;
  for (let q = 0; q < 4; q++) {
    const m = q === 0 ? a : q === 1 ? c : q === 2 ? d : e, p = s - (q & 1), r = t - (q >> 1), f = p * p + r * r;
    if (m !== NONE && f < far) (far = f), (best = m);
  }
  return best;
}
/** The same for a place by a river: past the edge that is what it is at the edge, so that the bed of a river that leaves goes on as it was. */
const nearBody = (w: Wild, x: number, z: number): number => {
  const [a, b] = w.land.model.size;
  return bodyOf(w, clamp(x, -a / 2, a / 2), clamp(z, -b / 2, b / 2));
};
/** Whose water is over a place, by the nearest raster point that has any: `NONE`, `SEA` or `LAKE + n`. */
export const bodyAt = (land: Land, x: number, z: number): number => bodyOf(indexOf(land).wild, x, z);
const levelOf = (land: Land, body: number): number => (body === NONE ? DRY : body === SEA ? 0 : (land.lakes[body - LAKE]?.level ?? DRY));

/** How far the ground beside a river that stands higher than it is banked up over its water, and to how many steps of the lattice from its edge. */
const FREE = 0.2, CREST = 1.6;
/** How far below a lake a river that leaves it runs, before the lake is behind it. */
const LEFT = 0.1;
/** How thick the ice is at a place in points of the raster. */
const iceWithin = ({ ice, nx, nz }: Land, u: number, v: number): number => (linear(ice, nx, nz, u, v) <= 0 ? 0 : Math.max(0, cubic(ice, nx, nz, u, v)));
/** The raster with its small unevenness, before any river. */
function bare(w: Wild, x: number, z: number): number {
  const { land, lie } = w, { nx, nz, cell } = land, u = (x + land.model.size[0] / 2) / cell, v = (z + land.model.size[1] / 2) / cell, off = u < 0 || v < 0 || u > nx - 1 || v > nz - 1;
  let h = off ? beyondAt(land, x, z) : cubic(land.height, nx, nz, u, v), under = 0, near = 1;
  // (past the edge the ice is in the height, and the rock is soon as smooth as so coarse a raster has it)
  if (off) (under = w.icy ? iceWithin(land, clamp(u, 0, nx - 1), clamp(v, 0, nz - 1)) : 0), (near = 1 - smooth(0, 90, len(u - clamp(u, 0, nx - 1), v - clamp(v, 0, nz - 1)) * cell));
  const i = clamp(Math.floor(u), 0, nx - 2), j = clamp(Math.floor(v), 0, nz - 2), s = clamp(u - i), t = clamp(v - j), a = (1 - s) * (1 - t), b = s * (1 - t), c = (1 - s) * t, d = s * t, k = (j * nx + i) * 4, q = k + nx * 4;
  const soft = lie[k] * a + lie[k + 4] * b + lie[q] * c + lie[q + 4] * d, hard = (lie[k + 1] * a + lie[k + 5] * b + lie[q + 1] * c + lie[q + 5] * d) * near;
  // turf swells, and bare rock stands in steps and ribs
  const up = hard > 0.01 ? rockAt(w.rock, h - under, x, z, lie[k + 2] * a + lie[k + 6] * b + lie[q + 2] * c + lie[q + 6] * d, lie[k + 3] * a + lie[k + 7] * b + lie[q + 3] * c + lie[q + 7] * d, hard) : 0;
  if (soft > 1e-4) for (let o = 0; o < w.octaves.length; o++) h += (w.octaves[o](x * w.fine[o], z * w.fine[o]) * soft) / w.fine[o];
  if (up > -0.1) return h + up;
  // (no cleft of a face goes down below the water beside it: it would be a well in the rock)
  const { least } = w, low = least[k >> 2] * a + least[(k >> 2) + 1] * b + least[q >> 2] * c + least[(q >> 2) + 1] * d;
  if (h + up < low) return Math.min(h, low);
  const still = levelOf(land, bodyOf(w, x, z, w.over));
  return h > still && still > DRY / 2 ? Math.max(h + up, still + Math.min(h - still, 0.4)) : h + up;
}
/** Where a place lies on a face of rock: 1 on a ledge, where earth, stones and snow come to lie, 0 on the wall between two; and 1 wherever there is no such face. */
export function ledgeAt(land: Land, x: number, z: number): number {
  const { rock, lie } = indexOf(land).wild, { nx, nz, cell } = land, u = clamp((x + land.model.size[0] / 2) / cell, 0, nx - 1), v = clamp((z + land.model.size[1] / 2) / cell, 0, nz - 1), k = Math.round(v) * nx + Math.round(u), slope = len(lie[k * 4 + 2], lie[k * 4 + 3]), on = lie[k * 4 + 1] * smooth(0.3, 0.75, slope);
  return on < 0.05 ? 1 : lerp(1, treadAt(rock, cubic(land.height, nx, nz, u, v), x, z), on);
}
const iceOf = (w: Wild, x: number, z: number): number => {
  const { nx, nz, cell, model } = w.land, u = (x + model.size[0] / 2) / cell, v = (z + model.size[1] / 2) / cell;
  return u < 0 || v < 0 || u > nx - 1 || v > nz - 1 ? 0 : iceWithin(w.land, u, v);
};
/** Rivers come down to a lake or the sea with the shore: over its last metre of height their level goes over into that of what they come to. */
function meet(n: number, still: number, dry: number): void {
  if (still < DRY / 2) return;
  const t = smooth(still, still + 1, dry);
  for (let q = 0; q < n; q++) if (HITS[q].level > still) HITS[q].level = lerp(still, HITS[q].level, t);
}
/** How much a bank of what is built may change the place `wildest` was last asked about: nothing in a river and to the crest of its own bank, then more and more. */
let room = Infinity;
/** And how much ice was there: none in a river, which has melted its way through, and less on its banks. */
let frost = 0;
/** The rock and earth as they were before anything was done to them: the raster, its small unevenness, and the beds of rivers. */
function wildest(w: Wild, x: number, z: number): number {
  const dry = bare(w, x, z), n = hitsAt(w, x, z), over = w.icy ? iceOf(w, x, z) : 0;
  (room = Infinity), (frost = over);
  if (n === 0) return dry;
  const still = levelOf(w.land, nearBody(w, x, z)), { step } = w.land;
  meet(n, still, dry + over);
  const h = banked(n, still, dry, step);
  if (over > 0) frost = Math.max(0, banked(n, still, dry + over, step) - h);
  return h;
}
/** A height by the rivers of the last question: under them their beds, beside them their banks. */
function banked(n: number, still: number, dry: number, step: number): number {
  let h = dry;
  for (let q = 0; q < n; q++) {
    // a bank comes down to the water, steepest at its edge
    const { off, bank, level } = HITS[q];
    if (off < bank) room = Math.min(room, off <= step * CREST ? 0 : (1.2 * (off - step * CREST) * bank) / (bank - off));
    if (off < 0 || off >= bank || dry <= level) continue;
    const r = 1 - off / bank;
    h = Math.min(h, level + (dry - level) * (1 - r * r));
  }
  for (let q = 0; q < n; q++) {
    // and holds the water in where the ground beside it is lower, unless that is a lake's or the sea's
    const { off, bank, level } = HITS[q];
    if (off < 0 || off >= bank || dry >= level + FREE) continue;
    const crest = lerp(level + FREE * smooth(0, step * 0.7, off), dry, smooth(step * CREST, bank, off)), lift = still > DRY / 2 ? smooth(still, still + 0.4, dry) : 1;
    if (crest > dry) h = Math.max(h, lerp(dry, crest, lift));
  }
  for (let q = 0; q < n; q++) {
    const { off, far, half, level, depth } = HITS[q];
    if (off >= 0) continue;
    const r = (far / half) * (far / half);
    h = Math.min(h, level - depth * (1 - r) * (1 + 0.35 * r));
  }
  return h;
}
export const wildAt = (land: Land, x: number, z: number): number => wildest(indexOf(land).wild, x, z);
/** Ice that lies there the year round, metres thick. */
export const iceAt = (land: Land, x: number, z: number): number => (wildAt(land, x, z), frost);

// ---- with the works on it -------------------------------------------------------------------------------------
interface Index {
  wild: Wild;
  /** Of each bucket: what changes heights, what cuts the ground, what holds water. */
  acts: Map<number, Piece[]>;
  cuts: Map<number, Done[]>;
  wets: Map<number, Piece[]>;
  order: Map<Done, number>;
  /** Tiles that were made, those that are walked apart from those seen from afar, each with a rim one point wide round it; and how often a tile not made yet was asked about. */
  walked: Map<number, Float32Array>;
  seen: Map<number, Float32Array>;
  asked: Map<number, number>;
  /** Of what cuts the ground, whether water that was there before stands over it. */
  under: Map<Done, boolean>;
  last: number;
  tile: Float32Array | null;
}
const kept = new WeakMap<Land, Index>();
const indexFor = (wild: Wild): Index => ({ wild, acts: new Map(), cuts: new Map(), wets: new Map(), order: new Map(), walked: new Map(), seen: new Map(), asked: new Map(), under: new Map(), last: -1, tile: null });
/** Which buckets a work reaches, and with which stretches of its line: the same in every land it is in. */
const reached = new WeakMap<Done, Map<number, Piece>>();
function enlist(x: Index, l: Laid): void {
  const d = ready(l, x.wild.land.step), push = <T>(m: Map<number, T[]>, k: number, v: T): void => void (m.has(k) ? m.get(k)!.push(v) : m.set(k, [v]));
  x.order.set(d, x.order.size);
  if (!d.shapes && !d.cuts && !d.wets) return;
  let map = reached.get(d);
  if (!map) {
    map = new Map();
    for (const { box, from, to } of boxesOf(d, 1)) if (Number.isFinite(box[0])) buckets(box, (k) => {
      if (!map!.has(k)) map!.set(k, { done: d, runs: [] });
      if (to > from) stretch(map!.get(k)!.runs, from, to);
    });
    reached.set(d, map);
  }
  for (const [k, p] of map) {
    if (d.shapes) push(x.acts, k, p);
    if (d.cuts) push(x.cuts, k, d);
    if (d.wets) push(x.wets, k, p);
  }
}
function indexOf(land: Land): Index {
  let x = kept.get(land);
  if (x) return x;
  x = indexFor(wildOf(land));
  for (const l of land.laid) enlist(x, l);
  kept.set(land, x);
  return x;
}
/** The rock and earth with what was done to them, but as if nothing had cut them: what goes on to the edge of a pit or of a wall. */
function uncut(x: Index, px: number, pz: number): number {
  const h = wildest(x.wild, px, pz), list = x.acts.size ? x.acts.get(key(px, pz)) : undefined;
  return list === undefined ? h : heighten(list, h, px, pz, x.wild.land.step, room);
}
const cutOf = (x: Index, px: number, pz: number): Done | null => {
  const list = x.cuts.size ? x.cuts.get(key(px, pz)) : undefined;
  return list === undefined ? null : cutAt(list, px, pz);
};
const walled = (d: Done | null): d is Done => d !== null && d.laid.work.kind !== 'pit';
/** The rock and earth: the bed, where there is water or ice. */
export function bedAt(land: Land, x: number, z: number): number {
  const ix = indexOf(land), c = cutOf(ix, x, z);
  return walled(c) ? floorOf(c) : uncut(ix, x, z);
}
/** How high the ground is, metres over the sea: the earth, or the ice on it. Snow and frozen water are the moment's and not in it. */
export function heightAt(land: Land, x: number, z: number): number {
  const ix = indexOf(land), c = cutOf(ix, x, z);
  return walled(c) ? floorOf(c) : uncut(ix, x, z) + frost;
}

// ---- the lattice ----------------------------------------------------------------------------------------------
/** Squares along the side of a tile, whatever its level. */
export const LATTICE = 64;
export const stepOf = (land: Land, t: Tile): number => land.step * (1 << t.level);
/** Points along the side of a tile as it is kept: its own and a rim of one round them, which normals are taken from. */
export const RIMMED = LATTICE + 3;
/**
 * The heights of any points of a level's lattice, `mi` by `mj` of them from point (i0, j0) on. At level 0 they are the ground's own.
 * Above it they are bent to what must stay true from afar: a level that something stands on stays level under it, and a river
 * narrower than a square is not buried by one.
 */
export function latticeOf(land: Land, level: number, i0: number, j0: number, mi: number, mj: number): Float32Array {
  const x = indexOf(land), s = land.step * (1 << level), out = new Float32Array(mi * mj);
  for (let j = 0, k = 0; j < mj; j++)
    for (let i = 0; i < mi; i++, k++) {
      const px = (i0 + i) * s, pz = (j0 + j) * s, c = cutOf(x, px, pz);
      // (well inside a wall it is the floor; near one, the ground outside, which the wall's own line cuts)
      out[k] = walled(c) && offFlat(c.ring, px, pz) < -1.5 * s ? floorOf(c) : uncut(x, px, pz) + frost;
    }
  if (level) press(x, s, i0, j0, mi, mj, out), hold(x, s, i0, j0, mi, mj, out);
  return out;
}
/** Whether a river's water can be seen at a point of its line, or something was laid over it. */
export const buried = (land: Land, s: Stream, i: number): boolean => uncut(indexOf(land), s.x[i], s.z[i]) > s.river.level[i] + 0.02;
/**
 * The point of a river's line down to which squares of a size are too coarse for it, so that it is drawn as a ribbon along the line
 * and the ground is pressed down under it: past that point it is three squares wide or more to its end.
 */
export function slimTo(s: Stream, step: number): number {
  let i = s.slim.get(step);
  if (i !== undefined) return i;
  i = s.x.length;
  while (i > 0 && s.half[i - 1] * 2 >= step * 3) i--;
  s.slim.set(step, i);
  return i;
}
/** Every river's line, for those who draw it. */
export const streamsOf = (land: Land): readonly Stream[] => indexOf(land).wild.streams;
function press(x: Index, s: number, i0: number, j0: number, mi: number, mj: number, out: Float32Array): void {
  const land = x.wild.land, diag = s * 1.45, r: Rect = [i0 * s, j0 * s, (i0 + mi - 1) * s, (j0 + mj - 1) * s], sunk = 0.1 + 0.12 * s;
  let near: Float32Array | null = null, low: Float32Array | null = null;
  for (const st of x.wild.streams) {
    const n = Math.min(st.x.length, slimTo(st, s) + 1);
    for (let c = 0; c + 1 < n; c += 16) {
      const to = Math.min(n - 1, c + 16);
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, half = 0;
      for (let i = c; i <= to; i++) (x0 = Math.min(x0, st.x[i])), (x1 = Math.max(x1, st.x[i])), (z0 = Math.min(z0, st.z[i])), (z1 = Math.max(z1, st.z[i])), (half = Math.max(half, st.half[i]));
      if (x0 - half - diag > r[2] || x1 + half + diag < r[0] || z0 - half - diag > r[3] || z1 + half + diag < r[1]) continue;
      for (let i = c, ahead = c, under = buried(land, st, c); i < to; i++) {
        const was = under;
        under = buried(land, st, i + 1);
        if ((was && under) || st.leg[i] !== (i ? st.leg[i - 1] : 0)) continue;
        if (ahead <= i) ahead = i + 1;
        while (ahead + 1 < n && st.at[ahead] < st.at[i + 1] + diag && st.leg[ahead] === st.leg[i]) ahead++;
        // (as low as the water a square farther down, so that no triangle that crosses it stands out of it)
        const lo = st.river.level[ahead] - sunk, ax = st.x[i], az = st.z[i], bx = st.x[i + 1], bz = st.z[i + 1], h = Math.max(st.half[i], st.half[i + 1]), d = h + diag, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-12;
        const ia = Math.max(0, Math.ceil((Math.min(ax, bx) - d) / s) - i0), ib = Math.min(mi - 1, Math.floor((Math.max(ax, bx) + d) / s) - i0), ja = Math.max(0, Math.ceil((Math.min(az, bz) - d) / s) - j0), jb = Math.min(mj - 1, Math.floor((Math.max(az, bz) + d) / s) - j0);
        for (let j = ja; j <= jb; j++)
          for (let q = ia; q <= ib; q++) {
            const k = j * mi + q, px = (i0 + q) * s - ax, pz = (j0 + j) * s - az, t = clamp((px * dx + pz * dz) / l2), ex = px - dx * t, ez = pz - dz * t, far = Math.sqrt(ex * ex + ez * ez) - h;
            if (far > diag) continue;
            if (!near || !low) (near = new Float32Array(mi * mj).fill(diag)), (low = new Float32Array(mi * mj).fill(1e9));
            // (each point goes by the stretch it is nearest to: above a fall it stays above)
            if (far <= near[k]) (near[k] = Math.max(far, 0)), (low[k] = far <= 0 ? Math.min(low[k], lo) : lo);
          }
      }
    }
  }
  if (low) for (let k = 0; k < out.length; k++) if (out[k] > low[k]) {
    // (but by a shore not under the level of the sea, which would come up it)
    const still = levelOf(land, bodyOf(x.wild, (i0 + (k % mi)) * s, (j0 + Math.floor(k / mi)) * s));
    out[k] = out[k] > still ? Math.max(low[k], still + 0.05) : low[k];
  }
}
function hold(x: Index, s: number, i0: number, j0: number, mi: number, mj: number, out: Float32Array): void {
  const r: Rect = [i0 * s, j0 * s, (i0 + mi - 1) * s, (j0 + mj - 1) * s];
  let best: Float32Array | null = null;
  for (const d of x.order.keys()) {
    const b = d.laid.box;
    if (d.laid.work.kind !== 'level' || d.cuts || !meets(b, r)) continue;
    best ??= new Float32Array(mi * mj).fill(s * 1.5);
    for (let j = Math.max(0, Math.ceil(b[1] / s) - j0); j <= Math.min(mj - 1, Math.floor(b[3] / s) - j0); j++)
      for (let i = Math.max(0, Math.ceil(b[0] / s) - i0); i <= Math.min(mi - 1, Math.floor(b[2] / s) - i0); i++) {
        const k = j * mi + i, off = offFlat(d.ring, (i0 + i) * s, (j0 + j) * s) - ((d.laid.work as { margin?: number }).margin ?? 0);
        // (the nearest to a point has it: two houses side by side each keep their own height)
        if (off <= best[k]) (best[k] = Math.max(off, 0)), (out[k] = d.y);
      }
  }
}
const WALKED = 700, SEEN = 300;
const fineKey = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
/** A tile with the rim round it, `RIMMED` points a side, kept while it is asked for. */
export function rimmedOf(land: Land, t: Tile): Float32Array {
  const x = indexOf(land), fine = t.level === 0, map = fine ? x.walked : x.seen, k = fine ? fineKey(t.i, t.j) : fineKey(t.i, t.j) * 16 + t.level;
  let f = map.get(k);
  // (the one asked for last goes last)
  if (f) map.delete(k);
  else {
    f = latticeOf(land, t.level, t.i * LATTICE - 1, t.j * LATTICE - 1, RIMMED, RIMMED);
    if (map.size >= (fine ? WALKED : SEEN)) map.delete(map.keys().next().value!);
    if (fine) x.asked.delete(k);
  }
  map.set(k, f);
  return f;
}
const trimmed = new WeakMap<Float32Array, Float32Array>();
/** The heights of a tile's points, 65 x 65, kept while they are asked for. Every square of every level is cut from (i + 1, j) to (i, j + 1), as physics engines cut a heightfield. */
export function tileOf(land: Land, t: Tile): Float32Array {
  const f = rimmedOf(land, t), m = LATTICE + 1;
  let out = trimmed.get(f);
  if (!out) {
    out = new Float32Array(m * m);
    for (let j = 0; j < m; j++) out.set(f.subarray((j + 1) * RIMMED + 1, (j + 1) * RIMMED + 1 + m), j * m);
    trimmed.set(f, out);
  }
  return out;
}
/** Whether a square of the finest lattice is open for what stands in it: the one rule for holes. */
export function squareOpen(land: Land, i: number, j: number): boolean {
  return openAt(land, (i + 0.5) * land.step, (j + 0.5) * land.step);
}
/** Whether the ground is open at a place: in a pit. */
export function openAt(land: Land, x: number, z: number): boolean {
  const c = cutOf(indexOf(land), x, z);
  return c !== null && !walled(c);
}
/** The outlines that cut the ground somewhere in a box: pits, and what has walls. */
export function cutsIn(land: Land, r: Rect): Done[] {
  const x = indexOf(land), out: Done[] = [];
  if (x.cuts.size) for (const d of x.order.keys()) if (d.cuts && meets(d.laid.box, r)) out.push(d);
  return out;
}
/** The ground as its triangles lie, as if nothing had cut it. */
function lattice(land: Land, x: Index, px: number, pz: number): number {
  const s = land.step, i = Math.floor(px / s), j = Math.floor(pz / s), ti = Math.floor(i / LATTICE), tj = Math.floor(j / LATTICE), u = px / s - i, v = pz / s - j, k = fineKey(ti, tj);
  if (x.last !== k) {
    let f = x.walked.get(k);
    if (f === undefined) {
      // a tile is worth making for whoever keeps asking about it, and not for one who asks once
      const n = (x.asked.get(k) ?? 0) + 1;
      if (n < 256) {
        const g = (a: number, b: number): number => {
          const qx = (i + a) * s, qz = (j + b) * s, c = cutOf(x, qx, qz);
          return Math.fround(walled(c) && offFlat(c.ring, qx, qz) < -1.5 * s ? floorOf(c) : uncut(x, qx, qz) + frost);
        }, b = g(1, 0), c = g(0, 1);
        x.asked.set(k, n);
        if (u + v < 1) {
          const a = g(0, 0);
          return a + (b - a) * u + (c - a) * v;
        }
        const d = g(1, 1);
        return d + (c - d) * (1 - u) + (b - d) * (1 - v);
      }
    }
    f = rimmedOf(land, { level: 0, i: ti, j: tj });
    (x.last = k), (x.tile = f);
  }
  const t = x.tile!, q = (j - tj * LATTICE + 1) * RIMMED + i - ti * LATTICE + 1, b = t[q + 1], c = t[q + RIMMED];
  if (u + v < 1) return t[q] + (b - t[q]) * u + (c - t[q]) * v;
  const d = t[q + RIMMED + 1];
  return d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
/** The ground under a foot: on the drawn triangles; in an open pit, its floor. */
export function groundAt(land: Land, x: number, z: number): number {
  const ix = indexOf(land), c = cutOf(ix, x, z);
  return c ? floorOf(c) : lattice(land, ix, x, z);
}
/** The way the ground faces, a unit vector: of the smooth land, not of one triangle. */
export function normalAt(land: Land, x: number, z: number, e = land.step): P3 {
  const dx = (heightAt(land, x + e, z) - heightAt(land, x - e, z)) / (2 * e), dz = (heightAt(land, x, z + e) - heightAt(land, x, z - e)) / (2 * e), l = len(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}

/** An upright face that holds the ground: the sides of a level or a pool that has a wall. */
export interface Wall {
  /** The work it is of, and what it is faced with. */
  of: string;
  surface: string;
  /** Its line in plan, a point every 2 m or less, going round the work so that the work lies to the left; closed if it goes all the way round. */
  line: V2[];
  closed: boolean;
  /** At each point, the height of its upper edge and of its foot; and whether the work's side is the higher (it holds the work up) or the lower (it holds the land back). */
  top: number[];
  foot: number[];
  holds: 'work' | 'land';
}
/** Every wall of the land's works as data: what is drawn of them is in the mesh of the ground. */
export function wallsOf(land: Land): Wall[] {
  const x = indexOf(land), out: Wall[] = [];
  for (const d of x.order.keys()) {
    const w = d.laid.work;
    if (!walled(d) || !d.cuts || (w.kind !== 'level' && w.kind !== 'pool')) continue;
    let area = 0;
    w.outline.forEach(([ax, az], i) => ((area += ax * w.outline[(i + 1) % w.outline.length][1] - w.outline[(i + 1) % w.outline.length][0] * az)));
    const ring = area > 0 ? [...w.outline].reverse() : w.outline, line = evenly([...ring, ring[0]], Math.min(2, land.step * 2)), y = floorOf(d), g = line.map(([a, b]) => {
      // (just outside it: another level against this one has a height of its own)
      const c = cutAt((x.cuts.get(key(a, b)) ?? []).filter((q) => q !== d && walled(q)), a, b);
      return c ? floorOf(c) : lattice(land, x, a, b);
    });
    let run: Wall | null = null;
    line.forEach((p, i) => {
      const holds = g[i] > y ? 'land' : 'work', near = Math.abs(g[i] - y) < 0.05;
      if (run && !near && run.holds === holds) run.line.push(p), run.top.push(Math.max(g[i], y)), run.foot.push(Math.min(g[i], y));
      else {
        if (run) run.line.length > 1 && out.push(run);
        run = near ? null : { of: w.id, surface: w.wall!, line: [p], closed: false, top: [Math.max(g[i], y)], foot: [Math.min(g[i], y)], holds };
      }
    });
    if (run && (run as Wall).line.length > 1) (run as Wall).closed = (run as Wall).line.length === line.length, out.push(run);
  }
  return out;
}

// ---- water ------------------------------------------------------------------------------------------------------
/** Whose water it is, as a number: a body's own (`SEA`, `LAKE + n`), or from these on a river's (32 legs to each, a leg between two falls) and a work's. */
export const RIVER = 1 << 17;
export const DUG = 1 << 27;
const dug: { done: Done | null; level: number; way: V2 | null } = { done: null, level: 0, way: null };
/** The answer of `wetAt`: the level there, and of a river the hit. */
export const wet: { level: number; hit: Hit | null; dug: Done | null; way: V2 | null } = { level: DRY, hit: null, dug: null, way: null };
/** The least tide that brings the sea to each point of the raster by a way under water all along: 1e9 where none of 12 m does. */
function tidesOf(w: Wild): Float32Array {
  if (w.tides) return w.tides;
  const { nx, nz, height: h } = w.land, N = nx * nz, out = new Float32Array(N).fill(1e9), bins: number[][] = Array.from({ length: 97 }, () => []);
  for (let k = 0; k < N; k++) if (w.body[k] === SEA && h[k] < 0) (out[k] = 0), bins[0].push(k);
  for (let b = 0; b < bins.length; b++)
    for (let c = 0; c < bins[b].length; c++) {
      const k = bins[b][c], i = k % nx, j = (k - i) / nx;
      if (Math.ceil(out[k] * 8) < b) continue;
      for (let q = 0; q < 4; q++) {
        const a = i + (q === 0 ? 1 : q === 1 ? -1 : 0), e = j + (q === 2 ? 1 : q === 3 ? -1 : 0), m = e * nx + a;
        if (a < 0 || e < 0 || a >= nx || e >= nz) continue;
        const y = Math.max(out[k], h[m]);
        if (y < out[m] && y < 12) (out[m] = y), bins[Math.min(96, Math.max(b, Math.ceil(y * 8)))].push(m);
      }
    }
  return (w.tides = out);
}
function floodedBy(w: Wild, tide: number, x: number, z: number): boolean {
  const { nx, nz, cell, model } = w.land, t = tidesOf(w), i = clamp(Math.floor((x + model.size[0] / 2) / cell), 0, nx - 2), j = clamp(Math.floor((z + model.size[1] / 2) / cell), 0, nz - 2), k = j * nx + i;
  return t[k] <= tide || t[k + 1] <= tide || t[k + nx] <= tide || t[k + nx + 1] <= tide;
}
/** Whether a pit or a floor in walls lies under the sea, a lake or a river, that go on over it as if it were a deep place in their bed. */
export function drowned(land: Land, d: Done): boolean {
  const { under, wild: w } = indexOf(land), { work } = d.laid;
  if (work.kind !== 'pit' && work.kind !== 'level') return false;
  let is = under.get(d);
  if (is === undefined) {
    const n = work.outline.length, [x, z] = work.outline.reduce(([a, b], [p, q]) => [a + p / n, b + q / n], [0, 0]);
    is = levelOf(land, bodyOf(w, x, z)) > d.y;
    for (let q = hitsAt(w, x, z) - 1; q >= 0; q--) is ||= HITS[q].off < 0 && HITS[q].level > d.y;
    under.set(d, is);
  }
  return is;
}
/** Whose water stands at a place, or would if the ground there were low enough, into `wet`; 0 for none. Never a mean of two: it is one water's or another's. With `squares` of a size, no river too narrow for them. */
export function wetAt(land: Land, x: number, z: number, now?: Now, squares = 0): number {
  const ix = indexOf(land), w = ix.wild, tide = now?.state.tide ?? 0, flood = now?.state.flood ?? 0, list = ix.wets.size ? ix.wets.get(key(x, z)) : undefined;
  (wet.hit = null), (wet.dug = null), (wet.way = null), (wet.level = DRY);
  if (list !== undefined && wetIn(list, x, z, land.step, dug) && !drowned(land, dug.done!)) {
    const tied = dug.done!.laid.tied;
    (wet.dug = dug.done), (wet.way = dug.way), (wet.level = dug.level + (tied === undefined ? 0 : tied === 'sea' ? tide : flood));
    return DUG + ix.order.get(dug.done!)!;
  }
  // (a cellar by a lake is dry, though the lake goes on under its bank as far as there)
  const cut = cutOf(ix, x, z);
  if (cut && !cut.wets && !drowned(land, cut)) return NONE;
  const n = hitsAt(w, x, z), body = bodyOf(w, x, z), still = levelOf(land, body), dry = n && still > DRY / 2 ? bare(w, x, z) : 0;
  let h: Hit | null = null;
  if (n) meet(n, still, dry);
  for (let q = 0; q < n; q++) {
    const c = HITS[q];
    if (c.off >= c.bank || (squares > 0 && c.i < slimTo(c.s, squares) - 1)) continue;
    // (where two meet the one the other runs into has the place, once in it)
    if (h === null || (c.off < 0 && h.s.into === c.n) || (c.off < h.off && !(h.off < 0 && c.s.into === h.n))) h = c;
  }
  // a river has its own bed as far as the crest of its bank, and past that, where it has left a lake and runs lower, there is neither's
  if (h !== null && (still < DRY / 2 || (h.off < 0 && dry > still) || h.level < still - LEFT)) {
    if (h.off < land.step * CREST) {
      (wet.hit = h), (wet.level = h.level + flood);
      if (h.s.tidal && tide > wet.level) wet.level = tide;
      return RIVER + h.n * 32 + Math.min(31, h.s.leg[h.i]);
    }
  } else if (still > DRY / 2) {
    wet.level = still + (body === SEA ? tide : flood);
    return body;
  }
  if (tide > 0 && land.model.waters.sea && floodedBy(w, tide, x, z)) {
    wet.level = tide;
    return SEA;
  }
  return NONE;
}
/** The level of a river's water as it would go on at a place beside it, on one leg of it; NaN if it is nowhere near. */
export function levelBeside(land: Land, who: number, x: number, z: number): number {
  const n = hitsAt(indexOf(land).wild, x, z), s = (who - RIVER) >> 5, leg = (who - RIVER) & 31;
  for (let q = 0; q < n; q++) {
    const h = HITS[q];
    if (h.n !== s) continue;
    if (h.s.leg[h.i] === leg) return h.level;
    // (on the other side of a fall: the level at the lip, or at the foot)
    const f = h.s.river.falls;
    for (const g of f) if (h.s.leg[g.at] === leg + 1 && h.s.leg[h.i] > leg) return g.top;
    for (const g of f) if (h.s.leg[g.at] === leg && h.s.leg[h.i] < leg) return g.foot;
  }
  return NaN;
}
/** The level of the water at a place, or `DRY`. It goes on a little under the banks: whether a place is under water is `waterAt`'s to say. */
export const levelAt = (land: Land, x: number, z: number): number => (wetAt(land, x, z) === NONE ? DRY : wet.level);
// (how thick ice is depends on what water it is on, which is asked here again)
let freezing = false;
function iceOver(land: Land, x: number, z: number, now: Now | undefined): number {
  if (!now || freezing) return 0;
  freezing = true;
  try {
    return frozenAt(land, x, z, now);
  } finally {
    freezing = false;
  }
}
/** The water at a place, or null where it is dry; with `now`, as tide, flood and frost have it. */
export function waterAt(land: Land, x: number, z: number, now?: Now): Water | null {
  const who = wetAt(land, x, z, now);
  if (who === NONE) return null;
  const { hit, dug: done, way } = wet, liquid = land.model.waters.of;
  let { level } = wet, depth = level - groundAt(land, x, z);
  if (depth <= 0) return null;
  if (hit) {
    // (over the edge of a fall it runs down the rock and does not stand out into the air)
    const { s, i, far, half } = hit, { river } = s, most = hit.depth * 1.5 + 0.3;
    if (river.falls.length && depth > most) (level += most - depth), (depth = most);
    const v = river.speed[i] * clamp(1 - (far / half) * (far / half), 0.1, 1), dx = s.x[i + 1] - s.x[i], dz = s.z[i + 1] - s.z[i], l = len(dx, dz) || 1;
    return { kind: 'river', of: river.id, liquid, level, depth, flow: [(dx / l) * v, (dz / l) * v], ice: iceOver(land, x, z, now) };
  }
  if (done) return { kind: 'pool', of: done.laid.work.id, liquid, level, depth, flow: way ?? [0, 0], ice: iceOver(land, x, z, now) };
  return { kind: who === SEA ? 'sea' : 'lake', of: who === SEA ? 'sea' : land.lakes[who - LAKE].id, liquid, level, depth, flow: [0, 0], ice: iceOver(land, x, z, now) };
}

// ---- laying works and taking them up --------------------------------------------------------------------------------
/** The land as it is with the works an index knows so far. */
function before(x: Index): Before {
  const w = x.wild, height = (px: number, pz: number): number => {
    const c = cutOf(x, px, pz);
    return walled(c) ? floorOf(c) : uncut(x, px, pz) + frost;
  }, land = w.land;
  return {
    step: land.step, height, water(px, pz) {
      const list = x.wets.get(key(px, pz));
      if (list && wetIn(list, px, pz, land.step, dug)) {
        const level = dug.level, done = dug.done!, bed = height(px, pz);
        return bed < level ? { of: done.laid.work.id, level, bed } : null;
      }
      const n = hitsAt(w, px, pz), body = bodyOf(w, px, pz), still = levelOf(land, body);
      if (n && still > DRY / 2) meet(n, still, bare(w, px, pz));
      let level = still, of = body === SEA ? 'sea' : body === NONE ? '' : land.lakes[body - LAKE].id, off = Infinity;
      for (let q = 0; q < n; q++) {
        const h = HITS[q];
        if (h.off < h.bank && h.off < off && (still < DRY / 2 || h.off < 0 || h.level < still - LEFT)) (off = h.off), (level = h.level), (of = h.off < land.step * CREST ? h.s.river.id : '');
      }
      if (!of) return null;
      const bed = height(px, pz);
      return bed < level ? { of, level, bed } : null;
    },
  };
}
/** Settles what works leave open, each against the land with those before it. */
export function lay(land: Land, works: readonly Work[]): Laid[] {
  if (!works.length) return [];
  const x = indexFor(indexOf(land).wild), b = before(x);
  return works.map((work) => {
    const l = settle(work, b);
    enlist(x, l);
    return l;
  });
}
/** A work with the height it was settled at said in it: a model that is kept gives the same ground however the works before it have changed. */
const said = (w: Work, l: Laid): Work => (l.y === undefined ? w : (w.kind === 'level' || w.kind === 'pit') && w.y === undefined ? { ...w, y: l.y } : w.kind === 'pool' && w.level === undefined ? { ...w, level: l.y } : w);
/**
 * The same land with other works on it, and where the ground may be other than it was. Nothing is made again but what they
 * touch, and what was settled once stays as it is: the model of the land that is given has it written in.
 */
export function withWorks(land: Land, works: Work[]): Changed {
  const old = indexOf(land), x = indexFor(old.wild), b = before(x), had = new Map<Work, number>(), named = new Map<string, number>(), laid: Laid[] = [], dirty: Rect[] = [], stays = new Uint8Array(land.laid.length);
  land.laid.forEach((l, i) => (had.set(l.work, i), named.set(l.work.id, i)));
  const touch = (l: Laid): void => void boxesOf(ready(l, land.step), 24).forEach((q) => Number.isFinite(q.box[0]) && dirty.push(q.box));
  const were = works.map((work) => {
    let i = had.get(work) ?? -1;
    if (i < 0) {
      // (one that came through JSON, or from before it was settled)
      const k = named.get(work.id), l = k === undefined ? undefined : land.laid[k];
      if (l && JSON.stringify(said(work, l)) === JSON.stringify(said(l.work, l))) i = k!;
    }
    return i < 0 || stays[i] ? -1 : ((stays[i] = 1), i);
  });
  // what is other than it was under those that come after it
  const other: Rect[] = [];
  let last = -1, seen = 0;
  works.forEach((work, n) => {
    const i = were[n], was = i < 0 ? null : land.laid[i];
    for (; seen < i; seen++) if (!stays[seen]) other.push(land.laid[seen].box);
    let l = was ?? settle(work, b);
    // (what stood on it is settled again, but for the heights its model says: the saved model would have it so)
    if (was && (i < last || other.some((r) => meets(r, was.box)))) {
      const again = settle(said(was.work, was), b);
      if (i < last || JSON.stringify(again) !== JSON.stringify({ ...was, work: again.work })) touch(was), (l = again);
    }
    const w = said(l.work, l);
    if (w !== l.work) l = { ...l, work: w };
    // (over another now that was over it)
    if (l !== was && (!was || l.y !== was.y || l.box !== was.box)) touch(l), other.push(l.box);
    last = Math.max(last, i);
    enlist(x, l), laid.push(l);
  });
  land.laid.forEach((l, i) => stays[i] || touch(l));
  const next: Land = { ...land, model: { ...land.model, works: laid.map((l) => l.work) }, laid };
  const keep = (from: Map<number, Float32Array>, to: Map<number, Float32Array>, fine: boolean): void => {
    for (const [k, f] of from) {
      const level = fine ? 0 : k % 16, q = fine ? k : (k - level) / 16, j = (q % 8192) - 4096, i = Math.floor(q / 8192) - 4096, s = land.step * (1 << level), r: Rect = [(i * LATTICE - 1) * s, (j * LATTICE - 1) * s, ((i + 1) * LATTICE + 1) * s, ((j + 1) * LATTICE + 1) * s];
      if (!dirty.some((d) => meets(d, r))) to.set(k, f);
    }
  };
  keep(old.walked, x.walked, true), keep(old.seen, x.seen, false);
  kept.set(next, x);
  return { land: next, dirty };
}
/** The same land without some of its things: no height changes. */
export function withGone(land: Land, gone: { layer: Layer; at: V2 }[]): Changed {
  const next: Land = { ...land, model: { ...land.model, gone } }, name = (g: { layer: Layer; at: V2 }): string => `${g.layer}/${g.at[0]}/${g.at[1]}`, had = new Set(land.model.gone.map(name)), has = new Set(gone.map(name));
  kept.set(next, indexOf(land));
  return { land: next, dirty: [...land.model.gone.filter((g) => !has.has(name(g))), ...gone.filter((g) => !had.has(name(g)))].map(({ at: [x, z] }) => [x - 1, z - 1, x + 1, z + 1] as Rect) };
}
