// The water's tiles: which there are, on past the edge of the place where a sea goes on, what a mesh of the core's needs more
// before a shader has it, and how the edge of a tile is drawn along the wider squares of the one beside it.
import type { P3, Rect } from '../geom';
import { bodyAt, heightAt, LATTICE, waterAt, type Land, type Tile } from '../land';
import { latticeOf, wet, wetAt } from '../land/sample';
import { LAKE, SEA } from '../land/types';
import { len, pow } from '../maths';
import { calmAt, calmOver } from '../sky';
import { tilesFor, topLevel } from './ground';
import type { Buffers } from './types';
import { waterMesh } from './water';

/** Metres to the horizon of a sea, near enough, and how far over its level the ground may be where waves still find it. */
const HORIZON = 24000, RISE = 1.2;
const M = LATTICE + 1;
const keyOf = (level: number, i: number, j: number): number => ((i + 32768) * 65536 + j + 32768) * 16 + level + 2;

/** Two to a whole power, which may be under nothing. */
const two = (level: number): number => (level < 0 ? 1 / (1 << -level) : 1 << level);
/** Metres between two points of a tile, and where it lies: also of those under the land's own lattice. */
const stepOf = (land: Land, t: Tile): number => land.step * two(t.level);
export const rectOf = (land: Land, t: Tile): Rect => ((s) => [t.i * s, t.j * s, (t.i + 1) * s, (t.j + 1) * s])(LATTICE * stepOf(land, t));
/** Whether the sea goes on past the edge of a place. */
export const opens = (land: Land): boolean => land.model.waters.sea && land.model.beyond !== 'void';
/**
 * The tiles of all the water there is to see from a place: those of `tilesFor` inside, and with a sea more of the same lattice out to
 * the horizon. They cover it once, two that touch are never more than one level apart, and one that the edge of the place goes
 * through has that edge between its squares. Where the sea is right under the eye they go on below the land's own lattice, to level `least`:
 * waves are shorter than what the ground is told in (`finer`).
 */
export function waterTiles(land: Land, eye: P3, near: number, least = 0): Tile[] {
  if (!opens(land)) return tilesFor(land, eye, near);
  const [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], side = LATTICE * land.step, up = Math.max(0, eye[1] - land.high), put = new Map<number, Tile>();
  let top = 0, most = topLevel(land);
  while (side * two(top) < HORIZON / 2) top++;
  while (most > 0 && (hx % (land.step * two(most)) || hz % (land.step * two(most)))) most--;
  const cut = (t: Tile): Tile[] => [0, 1, 2, 3].map((q) => ({ level: t.level - 1, i: t.i * 2 + (q & 1), j: t.j * 2 + (q >> 1) })), add = (t: Tile): void => {
    const s = side * two(t.level), x = t.i * s, z = t.j * s, dx = Math.max(x - eye[0], 0, eye[0] - x - s), dz = Math.max(z - eye[2], 0, eye[2] - z - s), far = near * two(t.level) * 0.5, inside = x < hx && x + s > -hx && z < hz && z + s > -hz;
    if ((inside && t.level > most) || (t.level > least && dx * dx + up * up + dz * dz < far * far)) for (const c of cut(t)) add(c);
    else put.set(keyOf(t.level, t.i, t.j), t);
  }, n = Math.ceil(HORIZON / (side * two(top)));
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) add({ level: top, i, j });
  const work = [...put.values()];
  while (work.length) {
    const t = work.pop()!;
    if (!put.has(keyOf(t.level, t.i, t.j))) continue;
    for (let q = 0; q < 4; q++) {
      const i = t.i + (q === 0 ? 1 : q === 1 ? -1 : 0), j = t.j + (q === 2 ? 1 : q === 3 ? -1 : 0);
      for (let l = t.level + 2; l <= top; l++) {
        const a = i >> (l - t.level), b = j >> (l - t.level);
        if (!put.delete(keyOf(l, a, b))) continue;
        for (const c of cut({ level: l, i: a, j: b })) put.set(keyOf(c.level, c.i, c.j), c), work.push(c);
        work.push(t);
        break;
      }
    }
  }
  return [...put.values()];
}
/** Which sides of each tile lie along a wider one, a bit to each: 1 west, 2 east, 4 north, 8 south. */
export function seams(tiles: readonly Tile[]): number[] {
  const there = new Set(tiles.map((t) => keyOf(t.level, t.i, t.j)));
  return tiles.map((t) => [[-1, 0], [1, 0], [0, -1], [0, 1]].reduce((s, [a, b], q) => s | (there.has(keyOf(t.level + 1, (t.i + a) >> 1, (t.j + b) >> 1)) ? 1 << q : 0), 0));
}
/** Whether any of a tile is in the place, and any of it out. */
export function lies(land: Land, t: Tile): { inside: boolean; outside: boolean } {
  const [x0, z0, x1, z1] = rectOf(land, t), [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2];
  return { inside: x0 < hx && x1 > -hx && z0 < hz && z1 > -hz, outside: x0 < -hx || x1 > hx || z0 < -hz || z1 > hz };
}

/** What a tile of water is to the graphics card. */
export interface Sheet {
  position: Float32Array;
  depth: Float32Array;
  flow: Float32Array;
  /** Whose it is (0 the sea's, 0.3 a harbour's, 1 a lake's, 2 a river's, 3 dug), how open to the wind, 0 to 1, and how much a fall has beaten it. */
  of: Float32Array;
  index: Uint32Array;
  /** For each side the places in the index that go to another point where the tile beside it has wider squares: place, own point, other point. */
  rims: Uint32Array[];
}
/** The sea of a tile past the edge of the place, or null where there is none. */
export function openSheet(land: Land, t: Tile): Sheet | null {
  const s = stepOf(land, t), x0 = t.i * LATTICE * s, z0 = t.j * LATTICE * s, [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], depth = new Float32Array(M * M), few = 9, by = LATTICE / (few - 1), rough = new Float32Array(few * few);
  let least = Infinity, seas = 0;
  for (let k = 0; k < few * few; k++) {
    const x = x0 + (k % few) * by * s, z = z0 + ((k / few) | 0) * by * s, here = bodyAt(land, x, z) === SEA;
    (rough[k] = here ? -heightAt(land, x, z) : -9), (least = Math.min(least, rough[k])), (seas += +here);
  }
  if (least > 14) {
    // (where it is deep all over nobody can tell how deep)
    for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) {
      const a = Math.min(few - 2, (i / by) | 0), b = Math.min(few - 2, (j / by) | 0), u = i / by - a, v = j / by - b, q = b * few + a;
      depth[k] = (rough[q] * (1 - u) + rough[q + 1] * u) * (1 - v) + (rough[q + few] * (1 - u) + rough[q + few + 1] * u) * v;
    }
  } else {
    const high = latticeOf(land, t.level, t.i * LATTICE, t.j * LATTICE, M, M);
    for (let k = 0; k < M * M; k++) (depth[k] = -high[k]), seas < few * few && depth[k] > 0 && bodyAt(land, x0 + (k % M) * s, z0 + ((k / M) | 0) * s) !== SEA && (depth[k] = -9);
  }
  const index: number[] = [], position = new Float32Array(M * M * 3), of = new Float32Array(M * M * 3), thin = thinOf(land);
  for (let k = 0; k < M * M; k++) (position[k * 3] = x0 + (k % M) * s), (position[k * 3 + 2] = z0 + ((k / M) | 0) * s), (of[k * 3 + 1] = thin);
  for (let j = 0; j < LATTICE; j++) for (let i = 0; i < LATTICE; i++) {
    const a = j * M + i, x = x0 + (i + 0.5) * s, z = z0 + (j + 0.5) * s;
    if ((Math.abs(x) < hx && Math.abs(z) < hz) || Math.max(depth[a], depth[a + 1], depth[a + M], depth[a + M + 1]) < -RISE) continue;
    index.push(a, a + M, a + 1, a + 1, a + M, a + M + 1);
  }
  return index.length ? rimmed({ position, depth, flow: new Float32Array(M * M * 2), of, index: Uint32Array.from(index) }, x0, z0, s) : null;
}
/** Where water comes down a fall, and how far round it is beaten white; the way it runs, its lip and how high and half how wide that is. */
export interface Foot { x: number; z: number; y: number; wide: number; way: readonly [number, number]; lip: readonly [number, number]; top: number; half: number }
const feet = new WeakMap<Land['rivers'], Foot[]>(), openness = new WeakMap<Land, Map<number, number>>();
export function footsOf(land: Land): Foot[] {
  let f = feet.get(land.rivers);
  if (!f) feet.set(land.rivers, (f = land.rivers.flatMap((r) => r.falls.map(({ at, top, foot: first }, n) => {
    const a = r.line[at], b = r.line[at + 1], l = len(b[0] - a[0], b[1] - a[1]) || 1, way = [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as const, reach = (y: number): number => Math.max(l, Math.sqrt((top - y) / 4.905) * Math.min(Math.max(r.speed[at], 0.6), 6) * 0.8);
    // (a ledge that the water shoots out over does not hold it: it goes on to the foot of the next fall)
    let foot = first;
    for (let k = n + 1; k < r.falls.length && r.falls[k].at > at && len(r.line[r.falls[k].at][0] - a[0], r.line[r.falls[k].at][1] - a[1]) < reach(foot); k++) foot = r.falls[k].foot;
    const out = reach(foot);
    return { x: a[0] + way[0] * out, z: a[1] + way[1] * out, y: foot, wide: 1 + r.width[at] * 0.45 + Math.min(6, (top - foot) * 0.12), way, lip: a, top, half: r.width[at] / 2 };
  }))));
  return f;
}
/** How open each lake is to the wind, as `calmOver` has it, by its number in the land's raster. */
function opensOf(land: Land): Map<number, number> {
  let m = openness.get(land);
  if (!m) openness.set(land, (m = new Map(land.lakes.map((l, n) => {
    const w = waterAt(land, l.middle[0], l.middle[1]), full = 1 - calmAt(w?.depth ?? 0);
    return [LAKE + n, w && full > 1e-3 ? (1 - calmOver(land, l.middle[0], l.middle[1])) / full : 0.02];
  }))));
  return m;
}
/** How much of the waves what lies there has: lava and tar are too thick for more than a slow swell. */
const thinOf = (land: Land): number => (land.model.waters.of === 'lava' || land.model.waters.of === 'tar' ? 0.06 : 1);
/** A tile's water as the core makes it, with what the shaders want to know besides. */
export function sheetOf(land: Land, t: Tile, b: Buffers): Sheet {
  const [x0, z0, x1, z1] = rectOf(land, t), n = b.position.length / 3, of = new Float32Array(n * 3), near = footsOf(land).filter((f) => f.x + f.wide * 3 > x0 && f.x - f.wide * 3 < x1 && f.z + f.wide * 3 > z0 && f.z - f.wide * 3 < z1), open = opensOf(land), thin = thinOf(land);
  for (let k = 0; k < n; k++) {
    const x = b.position[k * 3], y = b.position[k * 3 + 1], z = b.position[k * 3 + 2];
    let whose = b.whose![k], wind = (whose === 0 ? 1 : whose === 2 ? 0.03 : 0.015) * thin, beaten = 0;
    if (whose === 1) {
      const l = bodyAt(land, x, z);
      wind = open.get(l) ?? open.get(LAKE + land.lakes.findIndex((q) => Math.abs(q.level - y) < 0.01)) ?? 0.02 * thin;
    } else if (whose === 3 && wetAt(land, x, z)) {
      // (a harbour goes with the tide, and a moat by a river with its flood)
      const tied = wet.dug?.laid.tied;
      if (tied) whose = tied === 'sea' ? 0.3 : 1;
    }
    for (const f of near) {
      const dx = x - f.x, dz = z - f.z, on = dx * f.way[0] + dz * f.way[1];
      // (from its foot the stream runs on down)
      if (y - f.y > 1.5 || f.y - y > 1.5 + 0.5 * Math.max(on, 0)) continue;
      const off = dz * f.way[0] - dx * f.way[1], d = len(on > 0 ? on / 2.4 : on, off) / f.wide;
      beaten = Math.max(beaten, pow(1 - Math.min(1, d), 0.8));
    }
    (of[k * 3] = whose), (of[k * 3 + 1] = wind), (of[k * 3 + 2] = beaten);
  }
  return rimmed({ position: b.position, depth: b.depth!, flow: b.flow!, of, index: b.index! }, x0, z0, stepOf(land, t));
}
/** A quarter of a tile with every triangle of it cut in four: what is said of a point between two is the middle of what is said of them. */
export function finer(land: Land, t: Tile, whole: Sheet): Sheet | null {
  const [x0, z0, x1, z1] = rectOf(land, t), { position: p, depth, flow, of, index } = whole, n = depth.length, out: number[] = [], one: number[] = [], two: number[] = [];
  // (points by the two they lie between, in a table of their own: a map of the language's takes five times as long)
  const SLOTS = 1 << (32 - Math.clz32(index.length)), keys = new Float64Array(SLOTS).fill(-1), at = new Uint32Array(SLOTS);
  const point = (a: number, b: number): number => {
    const lo = Math.min(a, b), key = lo * n + a + b - lo;
    let k = Math.imul(lo, 0x9e3779b1) ^ Math.imul(a + b - lo, 0x85ebca6b);
    for (k ^= k >>> 15; keys[(k &= SLOTS - 1)] !== key; k++) if (keys[k] < 0) return (keys[k] = key), two.push(b), (at[k] = one.push(a) - 1);
    return at[k];
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2], x = (p[a * 3] + p[b * 3] + p[c * 3]) / 3, z = (p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3;
    if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
    const u = point(a, a), v = point(b, b), w = point(c, c), uv = point(a, b), vw = point(b, c), wu = point(c, a);
    out.push(u, uv, wu, uv, v, vw, wu, vw, w, uv, vw, wu);
  }
  if (!out.length) return null;
  const mid = (list: Float32Array, wide: number): Float32Array => {
    const m = new Float32Array(one.length * wide);
    for (let k = 0, o = 0; k < one.length; k++) for (let q = 0; q < wide; q++) m[o++] = (list[one[k] * wide + q] + list[two[k] * wide + q]) / 2;
    return m;
  };
  const s = { position: mid(p, 3), depth: mid(depth, 1), flow: mid(flow, 2), of: mid(of, 3), index: Uint32Array.from(out) };
  // (nothing is half the sea's and half a river's)
  one.forEach((a, k) => (s.of[k * 3] = of[a * 3]));
  return rimmed(s, x0, z0, stepOf(land, t));
}
/** Finds the points of a tile's edges that lie between two of the lattice of twice its step, and which of the two each goes to. */
function rimmed(w: Omit<Sheet, 'rims'>, x0: number, z0: number, s: number): Sheet {
  const p = w.position, span = LATTICE * s, on = [new Map<number, number[]>(), new Map<number, number[]>(), new Map<number, number[]>(), new Map<number, number[]>()];
  for (let k = 0; k < p.length / 3; k++) {
    const x = p[k * 3] - x0, z = p[k * 3 + 2] - z0;
    if (x !== 0 && x !== span && z !== 0 && z !== span) continue;
    for (let q = 0; q < 4; q++) {
      const along = (q < 2 ? z : x) / s;
      if ((q < 2 ? x : z) !== (q & 1 ? span : 0) || along !== Math.round(along)) continue;
      const list = on[q].get(along);
      list ? list.push(k) : on[q].set(along, [k]);
    }
  }
  const rims = on.map((side) => {
    const goes = new Map<number, number>(), out: number[] = [];
    for (const [along, list] of side) if (along % 2) for (const k of list) {
      const to = [...(side.get(along - 1) ?? []), ...(side.get(along + 1) ?? [])].find((q) => Math.abs(p[q * 3 + 1] - p[k * 3 + 1]) < 0.3 && w.of[q * 3] === w.of[k * 3]);
      if (to !== undefined) goes.set(k, to);
    }
    if (goes.size) for (let i = 0; i < w.index.length; i++) {
      const to = goes.get(w.index[i]);
      if (to !== undefined) out.push(i, w.index[i], to);
    }
    return Uint32Array.from(out);
  });
  return { ...w, rims };
}
/** Lays the edges of a tile along the wider squares beside it, or lets them go: `was` and `is` are sides as `seams` tells them. Writes into `index`. */
export function stitch(index: Uint32Array, rims: readonly Uint32Array[], was: number, is: number): void {
  for (let q = 0; q < 4; q++) if (((was ^ is) >> q) & 1) for (let r = rims[q], i = 0; i < r.length; i += 3) index[r[i]] = (is >> q) & 1 ? r[i + 2] : r[i + 1];
}

/** The water of a tile as the graphics card takes it, whole, on the land's own lattice or finer. */
export interface Sheets {
  /** What lies in the place; and what of the open sea past its edge. */
  here: Sheet | null;
  open: Sheet | null;
  /** What falls. It belongs to the tile of the land's own lattice, and is given with that and with the first quarter of it. */
  fall?: Buffers;
}
/** Tiles that finer ones are cut from, the last few of a land: those round the eye are asked for one after the other. */
const kept = new WeakMap<Land, Map<string, Sheets>>(), KEEP = 12;
export function sheetsOf(land: Land, tile: Tile): Sheets {
  const { level, i, j } = tile;
  if (level >= 0) {
    const { inside, outside } = lies(land, tile), { water, fall } = (inside && waterMesh(land, tile)?.groups[0].parts) || {};
    return { here: water?.index?.length ? sheetOf(land, tile, water) : null, open: outside && opens(land) ? openSheet(land, tile) : null, ...(fall ? { fall } : {}) };
  }
  const { here, open, fall } = parentOf(land, { level: level + 1, i: i >> 1, j: j >> 1 });
  return { here: here && finer(land, tile, here), open: open && finer(land, tile, open), ...(fall && !(i & 1) && !(j & 1) ? { fall } : {}) };
}
function parentOf(land: Land, t: Tile): Sheets {
  let of = kept.get(land);
  if (!of) kept.set(land, (of = new Map()));
  const key = `${t.level}/${t.i}/${t.j}`, had = of.get(key) ?? sheetsOf(land, t);
  of.delete(key), of.set(key, had);
  if (of.size > KEEP) of.delete(of.keys().next().value!);
  return had;
}
