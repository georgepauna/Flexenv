// The ground as a mesh of loose triangles: a net whose points lie so that no two triangles are alike and no row of them is straight. A net twice as
// wide goes with every doubling of the distance, and every point knows where it goes on that and what is there, so that a change of level is a
// slow one and leaves no crack. What it is made of and how it lies is told at its points; the small triangles that are seen on it are a cloth's (`shards.ts`).
import type { P3 } from '../geom';
import { coverAt, type CoverOptions } from '../land/cover';
import { groundAt, heightAt, latticeOf } from '../land/sample';
import type { Land, Tile } from '../land/types';
import { clamp, cos, lerp, sin, smooth, TAU } from '../maths';
import { countryAt, landAt } from '../mesh/around';
import { aroundOf, topLevel } from '../mesh/ground';
import { lying } from '../mesh/tile';
import { noise2 } from '../noise';
import { hash, hash2, rng, roll2 } from '../rng';
import { SURFACE_INFO } from '../surface/ids';
import { BLOCK, finestOf, LIFT, Net, netSeed, onGrid, SIDE, STEEP, steepOf } from './net';

export interface GroundFacets {
  /** Three a vertex: metres from the tile's corner along x and z, and over the sea; and where that is on the net of the next level. */
  at: Float32Array;
  to: Float32Array;
  /** Two a vertex: where a regular net has it, in squares from the tile's corner. How far off that is says how far it has gone to the next level: the same for both tiles that share it. */
  grid: Uint8Array;
  /** Four a vertex, -1 to 1 in 16 bits: x and z of the way the land faces there, whatever the triangles do, and of the way it does as the next level has it. */
  normal: Int16Array;
  /** Four a vertex: what lies there, by its place in `SURFACE_IDS`, and the two things that it becomes half of each; and 1 for a corner of a blade of grass. */
  kind: Uint8Array;
  /** Two a vertex: how far that goes towards its surface's other colour, now and on the next level. */
  other: Uint8Array;
  /** As `GroundTile` has them, four of the place and four of the next level's: how things lie; and the place. The place's second number is how much of the wood over it is drawn by nobody else. */
  lies: Uint8Array;
  place: Uint8Array;
  /** Three a triangle. The blocks follow one another as `z` does (0, 1 over 2, 3, and so on inward); `blocks` says where each begins, and the end. */
  index: Uint16Array;
  blocks: number[];
  low: number;
  high: number;
}
const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)), short = (v: number): number => Math.round(clamp(v, -1, 1) * 32767);

/** How uneven a surface is made beside what the land says, in parts of a square: a road is trodden flat, stones lie as they fell. */
const bumpsOf = (id: number): number => {
  const s = SURFACE_INFO[id], on = s.ground?.sound;
  if (!on) return 0;
  return on === 'paving' || on === 'ice' || on === 'water' ? 0 : s.steep ? 0.11 : on === 'gravel' ? 0.07 : s.id === 'track' ? 0.02 : on === 'sand' || on === 'snow' || on === 'mud' ? 0.03 : 0.05;
};
/** Whether grass stands on it, and how high beside long grass. */
const grassOf = (id: number): number => {
  const s = SURFACE_INFO[id], on = s.ground?.sound;
  return on === 'crop' ? 1.4 : on === 'grass' ? (s.id === 'grass' || s.id === 'pasture' ? 0.6 : 1) : 0;
};

/** What is told of a point: which way the land faces there, what lies there, how far that goes towards its other colour, and how things lie. */
interface Spot { way: P3; id: number; other: number; lies: number[]; place: number[] }
/** A stretch of a level's ground: its net, how high its points are, and what is told of each. */
interface Stretch { land: Land; net: Net; y: number[]; spots: Spot[]; folds: number }
const pointOf = (s: Stretch, k: number): P3 => [s.net.x[k], s.y[k], s.net.z[k]];
/** How high the land is at a place, whatever is drawn there. */
const trueAt = (land: Land, x: number, z: number): number => { const h = aroundOf(land); return Math.abs(x) > h[0] || Math.abs(z) > h[1] ? countryAt(land, x, z) : heightAt(land, x, z); };
/**
 * Where an edge falls so far that its triangles would be drawn out into streaks, a point in its middle, a little beside it: nothing where it does not. It goes by the edge alone, so that both its triangles
 * have the same, and the tiles on either side of it. On a cliff that is a chance; on a hillside far off it is what the land has there beside its ends.
 */
function foldOf(s: Stretch, a: number, b: number): P3 | null {
  const p = pointOf(s, a), q = pointOf(s, b), falls = Math.abs(p[1] - q[1]), { net } = s, m = net.n + 1;
  if (falls <= steepOf(net.s) * net.s) return null;
  const h = hash2(s.folds, net.i0 * 2 + (a % m) + (b % m), net.j0 * 2 + ((a / m) | 0) + ((b / m) | 0)), by = (0.26 * net.s) / 255;
  const x = onGrid((p[0] + q[0]) / 2 + ((h & 255) - 127.5) * by), z = onGrid((p[2] + q[2]) / 2 + (((h >>> 16) & 255) - 127.5) * by), up = falls > STEEP * net.s ? 0.3 * falls : 0.14 * falls;
  return [x, (p[1] + q[1]) / 2 + ((((h >>> 8) & 255) - 127.5) / 255) * up + (falls > STEEP * net.s ? 0 : trueAt(s.land, x, z) - (trueAt(s.land, p[0], p[2]) + trueAt(s.land, q[0], q[2])) / 2), z];
}
/** The pieces that folds cut a triangle into, by which of its edges have one: their corners (0 to 2 its own, 3 to 5 the folds of its edges, each after the corner of that number less three). */
const PIECES = Array.from({ length: 8 }, (_, m): number[][] => {
  const many = (m & 1) + ((m >> 1) & 1) + (m >> 2);
  // (turned so that the folds come first)
  let r = 0;
  if (many === 1) while (!((m >> r) & 1)) r++;
  if (many === 2) while ((m >> ((r + 2) % 3)) & 1) r++;
  const a = r, b = (r + 1) % 3, c = (r + 2) % 3, ab = a + 3, bc = b + 3;
  return many === 0 ? [[0, 1, 2]] : many === 1 ? [[a, ab, c], [ab, b, c]] : many === 2 ? [[ab, b, bc], [a, ab, bc], [a, bc, c]] : [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]];
});
/** What is half the one and half the other; of two surfaces it has the first. */
function between(a: Spot, b: Spot): Spot {
  const w = a.way.map((v, e) => v + b.way[e]), l = Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]), half = (p: number[], q: number[]): number[] => p.map((v, e) => (v + q[e]) / 2);
  return { way: [w[0] / l, w[1] / l, w[2] / l], id: a.id, other: (a.other + b.other) / 2, lies: half(a.lies, b.lies), place: half(a.place, b.place) };
}
/** How high the ground is at any place of a stretch: on the triangles that are walked, or on those as wide as this level's, which keep level what was built and do not bury a brook. */
function highOf(land: Land, n: Net): (x: number, z: number) => number {
  const { level, s } = n, i0 = n.i0 - 1, j0 = n.j0 - 1, m = n.n + 3, half = aroundOf(land);
  const own = level >= 0 && level <= topLevel(land, true) + 1 && (i0 + m) * s > -half[0] && i0 * s < half[0] && (j0 + m) * s > -half[1] && j0 * s < half[1] ? latticeOf(land, level, i0, j0, m, m) : null;
  return (x, z) => {
    if (Math.abs(x) > half[0] || Math.abs(z) > half[1]) return countryAt(land, x, z);
    if (!own) return level < 0 ? groundAt(land, x, z) : heightAt(land, x, z);
    const u = Math.min(m - 1.001, Math.max(0, x / s - i0)), v = Math.min(m - 1.001, Math.max(0, z / s - j0)), i = u | 0, j = v | 0, q = j * m + i, a = u - i, b = v - j, h0 = own[q + 1], h1 = own[q + m];
    if (a + b < 1) { const h = own[q]; return h + (h0 - h) * a + (h1 - h) * b; }
    const h = own[q + m + 1];
    return h + (h1 - h) * (1 - a) + (h0 - h) * (1 - b);
  };
}
function stretchOf(land: Land, level: number, i0: number, j0: number, n: number): Stretch {
  const net = new Net(land, level, i0, j0, n), high = highOf(land, net), M = (n + 1) * (n + 1), rough = netSeed(land, 'facet bumps', level), pick = netSeed(land, 'facet kinds', level), how: CoverOptions = { wide: net.s }, ys: number[] = [], spots: Spot[] = [], at = new Float32Array(M * 3);
  // (patches of the other colour: some a field wide, some a few steps)
  const wide = noise2(hash(land.model.seed, 'facet fields')), near = noise2(hash(land.model.seed, 'facet patches')), fades = 1 - smooth(4, 16, net.s), e = net.s * 0.7;
  for (let k = 0; k < M; k++) {
    const i = i0 + (k % (n + 1)), j = j0 + ((k / (n + 1)) | 0), x = net.x[k], z = net.z[k], y = high(x, z);
    if (level <= 0) how.y = y;
    const c = coverAt(landAt(land, x, z), x, z, how);
    let by = 1, all = 0, left = roll2(pick, i, j), id = c.ids[0];
    for (let q = 0; q < c.size; q++) (by = Math.min(by, bumpsOf(c.ids[q]) + (1 - c.shares[q]) * 0.12)), (all += c.shares[q] * c.shares[q] * c.shares[q]);
    // (one of what lies there, the likelier the more of it there is: a border between two is toothed)
    for (let q = 0; q < c.size; q++) { left -= (c.shares[q] * c.shares[q] * c.shares[q]) / all; if (left <= 0) { id = c.ids[q]; break; } }
    ys.push(y + (roll2(rough, i, j) - 0.5) * by * Math.min(net.s, 8));
    const dx = (high(x - e, z) - high(x + e, z)) / (2 * e), dz = (high(x, z - e) - high(x, z + e)) / (2 * e), l = Math.sqrt(dx * dx + 1 + dz * dz);
    spots.push({ way: [dx / l, 1 / l, dz / l], id, other: clamp(0.5 + 0.55 * wide(x / 61, z / 61) + 0.45 * near(x / 13, z / 13) * fades), lies: [], place: [] });
    (at[k * 3] = x), (at[k * 3 + 1] = ys[k]), (at[k * 3 + 2] = z);
  }
  const { lies, place } = lying(land, at, net.s, true, 0, new Array<number>(M).fill(-1), true), four = (b: Uint8Array, k: number): number[] => [0, 1, 2, 3].map((q) => b[k * 4 + q] / 255);
  spots.forEach((s, k) => ((s.lies = four(lies, k)), (s.place = four(place, k))));
  return { land, net, y: ys, spots, folds: netSeed(land, 'facet folds', level) };
}
/** What a vertex is now, and the two that it becomes half of each. */
interface Then { now: Spot; a: Spot; b: Spot }

export function groundFacets(land: Land, tile: Tile): GroundFacets {
  const own = stretchOf(land, tile.level, tile.i * SIDE, tile.j * SIDE, SIDE), up = stretchOf(land, tile.level + 1, (tile.i * SIDE) / 2, (tile.j * SIDE) / 2, SIDE / 2), { net } = own, over = up.net;
  const x0 = tile.i * SIDE * net.s, z0 = tile.j * SIDE * net.s, m = SIDE + 1, at: number[] = [], to: number[] = [], grid: number[] = [], normal: number[] = [], kind: number[] = [], other: number[] = [], lies: number[] = [], place: number[] = [], index: number[] = [], blocks: number[] = [];
  let low = Infinity, high = -Infinity;
  const put = (a: P3, b: P3, gi: number, gj: number, s: Then, blade = 0): number => {
    const next = between(s.a, s.b);
    at.push(a[0] - x0, a[1], a[2] - z0), to.push(b[0] - x0, b[1], b[2] - z0), grid.push(gi, gj);
    (low = Math.min(low, a[1], b[1])), (high = Math.max(high, a[1], b[1]));
    normal.push(short(s.now.way[0]), short(s.now.way[2]), short(next.way[0]), short(next.way[2])), kind.push(s.now.id, s.a.id, s.b.id, blade), other.push(byte(s.now.other), byte(next.other));
    for (const p of [s.now, next]) lies.push(...p.lies.map(byte)), place.push(...p.place.map(byte));
    return at.length / 3 - 1;
  };
  const pointAt = (k: number): P3 => pointOf(own, k), overOf = (k: number): [number, number] => net.between(over, k % m, (k / m) | 0) as [number, number], goesTo = (k: number): P3 => {
    const [p, q] = overOf(k);
    return (p !== q && foldOf(up, p, q)) || [(over.x[p] + over.x[q]) / 2, (up.y[p] + up.y[q]) / 2 + (p === q ? 0 : LIFT * net.s), (over.z[p] + over.z[q]) / 2];
  };
  const thenOf = (k: number): Then => { const [p, q] = overOf(k); return { now: own.spots[k], a: up.spots[p], b: up.spots[q] }; };
  for (let k = 0; k < m * m; k++) put(pointAt(k), goesTo(k), k % m, (k / m) | 0, thenOf(k));
  // (`foldAt` has the vertex of each edge that has a fold: it goes to the middle of what its edge goes to, at the time of that end of it that comes first)
  const foldAt = new Map<number, number>(), tri = (i: number, j: number, t: number): void => {
    const c = net.corners(i, j, t), v = [...c, -1, -1, -1];
    let folds = 0;
    for (let e = 0; e < 3; e++) {
      const p = foldOf(own, c[e], c[(e + 1) % 3]);
      if (!p) continue;
      const first = Math.min(c[e], c[(e + 1) % 3]), last = Math.max(c[e], c[(e + 1) % 3]), key = first * m * m + last;
      if (!foldAt.has(key)) {
        const a = goesTo(first), b = goesTo(last), s = thenOf(first), n = thenOf(last);
        foldAt.set(key, put(p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + LIFT * net.s, (a[2] + b[2]) / 2], first % m, (first / m) | 0, { now: between(s.now, n.now), a: between(s.a, s.b), b: between(n.a, n.b) }));
      }
      (v[e + 3] = foldAt.get(key)!), (folds |= 1 << e);
    }
    for (const p of PIECES[folds]) for (const e of p) index.push(v[e]);
  };
  const finest = tile.level === finestOf(land), blades = netSeed(land, 'facet grass', tile.level);
  // a few blades of grass that stand up, each one triangle: where the squares are no longer the finest they have sunk into the ground
  const grass = (i: number, j: number, t: number): void => {
    const c = net.corners(i, j, t), s = thenOf(c[0]), { way: up_ } = s.now, tall = grassOf(s.now.id);
    if (tall <= 0 || up_[1] < 0.75) return;
    const thick = net.s * net.s * 1.3 * smooth(0.35, 0.8, s.now.other) + 0.05, r = rng(hash2(blades, (net.i0 + i) * 2 + t, net.j0 + j));
    if (r() > thick) return;
    const cx = r(), cz = r(), turn = r() * TAU, u = Math.min(cx, 1 - cx), v = Math.min(cz, 1 - cz), a = pointAt(c[0]), b = pointAt(c[1]), d = pointAt(c[2]);
    const foot: P3 = [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v - 0.03, a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v], many = 2 + ((r() * 3) | 0);
    for (let e = 0; e < many; e++) {
      const w = turn + e * 2.2 + r() * 0.8, high = tall * lerp(0.16, 0.42, r()), half = lerp(0.045, 0.1, r()), out = high * lerp(0.15, 0.6, r()), sx = cos(w), sz = sin(w), off = 0.07 * r(), mid: P3 = [foot[0] + sx * off, foot[1], foot[2] + sz * off];
      const lx = sx * 0.3 + up_[0], ly = up_[1], lz = sz * 0.3 + up_[2], l = Math.sqrt(lx * lx + ly * ly + lz * lz), n: Then = { ...s, now: { ...s.now, way: [lx / l, ly / l, lz / l], other: r() } };
      for (const p of [[mid[0] - sz * half, mid[1], mid[2] + sx * half], [mid[0] + sz * half, mid[1], mid[2] - sx * half], [mid[0] + sx * out, mid[1] + high, mid[2] + sz * out]] as P3[]) index.push(put(p, foot, i, j, n, 1));
    }
  };
  const B = SIDE / BLOCK;
  for (let z = 0; z < B * B; z++) {
    const bi = (z & 1) | ((z >> 1) & 2), bj = ((z >> 1) & 1) | ((z >> 2) & 2);
    blocks.push(index.length);
    for (let j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (let t = 0; t < 2; t++) {
      tri(i, j, t);
      if (finest) grass(i, j, t);
    }
  }
  blocks.push(index.length);
  return { at: Float32Array.from(at), to: Float32Array.from(to), grid: Uint8Array.from(grid), normal: Int16Array.from(normal), kind: Uint8Array.from(kind), other: Uint8Array.from(other), lies: Uint8Array.from(lies), place: Uint8Array.from(place), index: Uint16Array.from(index), blocks, low, high };
}
