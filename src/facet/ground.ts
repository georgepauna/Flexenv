// The ground as big flat triangles, each a patch of one colour: a net whose points lie loose, so that no two triangles are alike and no row of
// them is straight. A net twice as wide goes with every doubling of the distance, and every triangle knows the one it becomes a part of there:
// its points slide to their places on that and its colour to that one's, so that a change of level is a slow one and leaves no crack.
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
import { BLOCK, finestOf, Net, netSeed, SIDE, STEEP, steepOf } from './net';

/** What is told of a triangle, by its number: which way it faces, its middle, and small numbers. */
export interface GroundFacets {
  /** Three a vertex: metres from the tile's corner along x and z, and over the sea; and where that is on the net of the next level. */
  at: Float32Array;
  to: Float32Array;
  /** Two a vertex: where a regular net has it, in squares from the tile's corner. How far off that is says how far it has gone to the next level: the same for both tiles that share it. */
  grid: Uint8Array;
  /**
   * What follows is of the triangle whose first corner the vertex is; no two triangles have the same first corner, and what other vertices hold here nobody reads.
   * The middle of the triangle, as `at` has places, and that of the one it goes into.
   */
  mid: Float32Array;
  over: Float32Array;
  /** Four a vertex, -1 to 1 in 16 bits: x and z of the way it faces, and of the way the next one does. */
  normal: Int16Array;
  /** Eight a vertex, four of the triangle and four of the next one: its surface, by its place in `SURFACE_IDS`; how light and how warm it is beside others; how far it goes towards the surface's other colour. */
  kind: Uint8Array;
  /** As `GroundTile` has them, four of the triangle and four of the next one: how things lie; and the place. The place's second number is how much of the wood over it is drawn by nobody else. */
  lies: Uint8Array;
  place: Uint8Array;
  /** Three a triangle, the first its own. The blocks follow one another as `z` does (0, 1 over 2, 3, and so on inward); `blocks` says where each begins, and the end. */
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

interface Face { mid: P3; way: P3; kind: number[]; lies: Uint8Array; place: Uint8Array }
/** A stretch of a level's ground: its net, how high its points are, and what each of its triangles is. */
interface Stretch { land: Land; net: Net; y: number[]; faces: Face[]; folds: number }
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
  const x = (p[0] + q[0]) / 2 + ((h & 255) - 127.5) * by, z = (p[2] + q[2]) / 2 + (((h >>> 16) & 255) - 127.5) * by, up = falls > STEEP * net.s ? 0.3 * falls : 0.14 * falls;
  return [x, (p[1] + q[1]) / 2 + ((((h >>> 8) & 255) - 127.5) / 255) * up + (falls > STEEP * net.s ? 0 : trueAt(s.land, x, z) - (trueAt(s.land, p[0], p[2]) + trueAt(s.land, q[0], q[2])) / 2), z];
}
/** The pieces that folds cut a triangle into: their corners (0 to 2 its own, 3 to 5 the folds of its edges, each after the corner of that number less three), and which piece each quarter of it lies in: those at its corners, and the middle one. */
interface Cut { pieces: number[][]; quarters: number[] }
const CUTS: Cut[] = Array.from({ length: 8 }, (_, m): Cut => {
  const many = (m & 1) + ((m >> 1) & 1) + (m >> 2);
  // (turned so that the folds come first)
  let r = 0;
  if (many === 1) while (!((m >> r) & 1)) r++;
  if (many === 2) while ((m >> ((r + 2) % 3)) & 1) r++;
  const a = r, b = (r + 1) % 3, c = (r + 2) % 3, ab = a + 3, bc = b + 3, quarters = [0, 0, 0, 0];
  if (many === 0) return { pieces: [[0, 1, 2]], quarters };
  if (many === 1) return (quarters[b] = 1), (quarters[3] = 1), { pieces: [[a, ab, c], [ab, b, c]], quarters };
  if (many === 2) return (quarters[a] = 1), (quarters[c] = 2), (quarters[3] = 1), { pieces: [[ab, b, bc], [a, ab, bc], [a, bc, c]], quarters };
  return { pieces: [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]], quarters: [0, 1, 2, 3] };
});
/** A triangle of a stretch with its folds: the places of its corners and of those, and what each of its pieces is. */
interface Folded { at: (P3 | null)[]; cut: Cut; faces: Face[] }
function foldedOf(s: Stretch, i: number, j: number, t: number): Folded {
  const c = s.net.corners(i, j, t), f = s.faces[(j * s.net.n + i) * 2 + t], at: (P3 | null)[] = [...c.map((k) => pointOf(s, k)), ...c.map((k, e) => foldOf(s, k, c[(e + 1) % 3]))], m = (at[3] ? 1 : 0) | (at[4] ? 2 : 0) | (at[5] ? 4 : 0), cut = CUTS[m];
  if (!m) return { at, cut, faces: [f] };
  return { at, cut, faces: cut.pieces.map((p, k) => {
    const a = at[p[0]]!, b = at[p[1]]!, d = at[p[2]]!, u: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: P3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], l = Math.sqrt(nx * nx + ny * ny + nz * nz), h = hash2(s.folds + 1, ((s.net.i0 + i) * 2 + t) * 4 + k, s.net.j0 + j);
    return { ...f, mid: [a[0] + (u[0] + v[0]) / 3, a[1] + (u[1] + v[1]) / 3, a[2] + (u[2] + v[2]) / 3], way: [nx / l, ny / l, nz / l], kind: [f.kind[0], h & 255, (h >>> 8) & 255, f.kind[3]] };
  }) };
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
  const net = new Net(land, level, i0, j0, n), high = highOf(land, net), M = (n + 1) * (n + 1), F = n * n * 2;
  const rough = netSeed(land, 'facet bumps', level), pick = netSeed(land, 'facet kinds', level), tones = netSeed(land, 'facet tones', level), how: CoverOptions = { wide: net.s }, y: number[] = [], faces: Face[] = [];
  for (let k = 0; k < M; k++) {
    const x = net.x[k], z = net.z[k], h = high(x, z), c = coverAt(landAt(land, x, z), x, z, how);
    let by = 1;
    for (let q = 0; q < c.size; q++) by = Math.min(by, bumpsOf(c.ids[q]) + (1 - c.shares[q]) * 0.12);
    y.push(h + (roll2(rough, i0 + (k % (n + 1)), j0 + ((k / (n + 1)) | 0)) - 0.5) * by * Math.min(net.s, 8));
  }
  // (patches of the other colour: some a field wide, some a few steps)
  const at = new Float32Array(F * 3), wide = noise2(hash(land.model.seed, 'facet fields')), near = noise2(hash(land.model.seed, 'facet patches')), fades = 1 - smooth(4, 16, net.s);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) for (let t = 0; t < 2; t++, k++) {
    const c = net.corners(i, j, t), a: P3 = [net.x[c[0]], y[c[0]], net.z[c[0]]], p: P3 = [net.x[c[1]] - a[0], y[c[1]] - a[1], net.z[c[1]] - a[2]], q: P3 = [net.x[c[2]] - a[0], y[c[2]] - a[1], net.z[c[2]] - a[2]];
    const nx = p[1] * q[2] - p[2] * q[1], ny = p[2] * q[0] - p[0] * q[2], nz = p[0] * q[1] - p[1] * q[0], l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const mid: P3 = [a[0] + (p[0] + q[0]) / 3, a[1] + (p[1] + q[1]) / 3, a[2] + (p[2] + q[2]) / 3], [x, , z] = mid;
    if (level <= 0) how.y = mid[1];
    const cover = coverAt(landAt(land, x, z), x, z, how);
    // (one of what lies there, the likelier the more of it there is: a border between two is toothed)
    let all = 0, left = roll2(pick, (i0 + i) * 2 + t, j0 + j), id = cover.ids[0];
    for (const v of cover.shares) all += v * v * v;
    for (let e = 0; e < cover.size; e++) { left -= (cover.shares[e] * cover.shares[e] * cover.shares[e]) / all; if (left <= 0) { id = cover.ids[e]; break; } }
    const h = hash2(tones, (i0 + i) * 2 + t, j0 + j);
    faces.push({ mid, way: [nx / l, ny / l, nz / l], kind: [id, h & 255, (h >>> 8) & 255, byte(0.5 + 0.55 * wide(x / 61, z / 61) + 0.45 * near(x / 13, z / 13) * fades + (((h >>> 16) & 255) / 255 - 0.5) * 0.3)], lies: at as never, place: at as never });
    for (let e = 0; e < 3; e++) at[k * 3 + e] = mid[e];
  }
  const { lies, place } = lying(land, at, net.s, true, 0, new Array<number>(F).fill(-1), true);
  faces.forEach((f, k) => ((f.lies = lies.subarray(k * 4, k * 4 + 4)), (f.place = place.subarray(k * 4, k * 4 + 4))));
  return { land, net, y, faces, folds: netSeed(land, 'facet folds', level) };
}

export function groundFacets(land: Land, tile: Tile): GroundFacets {
  const own = stretchOf(land, tile.level, tile.i * SIDE, tile.j * SIDE, SIDE), up = stretchOf(land, tile.level + 1, (tile.i * SIDE) / 2, (tile.j * SIDE) / 2, SIDE / 2), { net } = own, over = up.net;
  const x0 = tile.i * SIDE * net.s, z0 = tile.j * SIDE * net.s, m = SIDE + 1, at: number[] = [], to: number[] = [], grid: number[] = [], index: number[] = [], blocks: number[] = [], said: [number, Face, Face][] = [];
  let low = Infinity, high = -Infinity;
  const put = (a: P3, b: P3, gi: number, gj: number): number => {
    at.push(a[0] - x0, a[1], a[2] - z0), to.push(b[0] - x0, b[1], b[2] - z0), grid.push(gi, gj);
    (low = Math.min(low, a[1], b[1])), (high = Math.max(high, a[1], b[1]));
    return at.length / 3 - 1;
  };
  const pointAt = (k: number): P3 => pointOf(own, k), goesTo = (k: number): P3 => {
    const [p, q] = net.between(over, k % m, (k / m) | 0);
    return (p !== q && foldOf(up, p, q)) || [(over.x[p] + over.x[q]) / 2, (up.y[p] + up.y[q]) / 2, (over.z[p] + over.z[q]) / 2];
  };
  for (let k = 0; k < m * m; k++) put(pointAt(k), goesTo(k), k % m, (k / m) | 0);
  // each triangle takes for its first corner one that is no other's, or a new one in the same place
  // (of folds likewise: `foldAt` has the corner of each edge that has one)
  const taken = new Set<number>(), foldAt = new Map<number, number>(), tri = (i: number, j: number, t: number): void => {
    // what it goes to: the piece of the triangle over it that holds the quarter that it is
    const c = net.corners(i, j, t), f = foldedOf(own, i, j, t), q = net.over(over, i, j, t), n = over.n, gi = (q >> 1) % n, gj = ((q >> 1) / n) | 0, g = foldedOf(up, gi, gj, q & 1), d = over.corners(gi, gj, q & 1);
    let quarter = 3;
    for (const k of c) { const b = net.between(over, k % m, (k / m) | 0); if (b[0] === b[1] && d.indexOf(b[0]) >= 0) quarter = d.indexOf(b[0]); }
    const then = g.faces[g.cut.quarters[quarter]], { pieces } = f.cut;
    // (a fold goes to the middle of what its edge goes to, at the time of that end of it that comes first)
    const fresh = (v: number): number => {
      if (v < 3) return put(f.at[v]!, goesTo(c[v]), c[v] % m, (c[v] / m) | 0);
      const p = c[v - 3], r = c[(v - 2) % 3], a = goesTo(p), b = goesTo(r), end = Math.min(p, r);
      return put(f.at[v]!, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], end % m, (end / m) | 0);
    };
    const at = [...c, -1, -1, -1];
    for (let e = 0; e < 3; e++) if (f.at[e + 3]) {
      const a = c[e], b = c[(e + 1) % 3], key = Math.min(a, b) * m * m + Math.max(a, b);
      if (!foldAt.has(key)) foldAt.set(key, fresh(e + 3));
      at[e + 3] = foldAt.get(key)!;
    }
    pieces.forEach((p, k) => {
      let e = 0, first: number;
      while (e < 3 && taken.has(at[p[e]])) e++;
      if (e < 3) (first = at[p[e]]), taken.add(first);
      else (e = 0), (first = fresh(p[0]));
      said.push([first, f.faces[k], then]), index.push(first, at[p[(e + 1) % 3]], at[p[(e + 2) % 3]]);
    });
  };
  const finest = tile.level === finestOf(land), blades = netSeed(land, 'facet grass', tile.level);
  // a few blades of grass that stand up, each one triangle: where the squares are no longer the finest they have sunk into the ground
  const grass = (i: number, j: number, t: number, k: number): void => {
    const f = own.faces[k], g = up.faces[net.over(over, i, j, t)], tall = grassOf(f.kind[0]);
    if (tall <= 0 || f.way[1] < 0.75) return;
    const thick = net.s * net.s * 1.3 * smooth(0.35, 0.8, f.kind[3] / 255) + 0.05, r = rng(hash2(blades, (net.i0 + i) * 2 + t, net.j0 + j));
    if (r() > thick) return;
    const c = net.corners(i, j, t), cx = r(), cz = r(), turn = r() * TAU, u = Math.min(cx, 1 - cx), v = Math.min(cz, 1 - cz), a = pointAt(c[0]), b = pointAt(c[1]), d = pointAt(c[2]);
    const foot: P3 = [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v - 0.03, a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v], many = 2 + ((r() * 3) | 0);
    for (let e = 0; e < many; e++) {
      const w = turn + e * 2.2 + r() * 0.8, high = tall * lerp(0.16, 0.42, r()), half = lerp(0.045, 0.1, r()), out = high * lerp(0.15, 0.6, r()), sx = cos(w), sz = sin(w), off = 0.07 * r(), mid: P3 = [foot[0] + sx * off, foot[1], foot[2] + sz * off];
      const lx = sx * 0.45 + f.way[0], ly = f.way[1], lz = sz * 0.45 + f.way[2], l = Math.sqrt(lx * lx + ly * ly + lz * lz), light = (40 + r() * 215) | 0, warm = (r() * 255) | 0;
      const p = put([mid[0] - sz * half, mid[1], mid[2] + sx * half], foot, i, j), q = put([mid[0] + sz * half, mid[1], mid[2] - sx * half], foot, i, j), top = put([mid[0] + sx * out, mid[1] + high, mid[2] + sz * out], foot, i, j);
      said.push([p, { ...f, mid: [mid[0], mid[1] + high * 0.4, mid[2]], way: [lx / l, ly / l, lz / l], kind: [f.kind[0], light, warm, f.kind[3]] }, g]), index.push(p, q, top);
    }
  };
  const B = SIDE / BLOCK;
  for (let z = 0; z < B * B; z++) {
    const bi = (z & 1) | ((z >> 1) & 2), bj = ((z >> 1) & 1) | ((z >> 2) & 2);
    blocks.push(index.length);
    for (let j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (let t = 0; t < 2; t++) {
      const k = (j * SIDE + i) * 2 + t;
      tri(i, j, t);
      if (finest) grass(i, j, t, k);
    }
  }
  blocks.push(index.length);
  const n = at.length / 3, o: GroundFacets = { at: Float32Array.from(at), to: Float32Array.from(to), grid: Uint8Array.from(grid), mid: new Float32Array(n * 3), over: new Float32Array(n * 3), normal: new Int16Array(n * 4), kind: new Uint8Array(n * 8), lies: new Uint8Array(n * 8), place: new Uint8Array(n * 8), index: Uint16Array.from(index), blocks, low, high };
  for (const [v, f, g] of said) {
    for (let e = 0; e < 3; e++) (o.mid[v * 3 + e] = f.mid[e] - (e === 0 ? x0 : e === 2 ? z0 : 0)), (o.over[v * 3 + e] = g.mid[e] - (e === 0 ? x0 : e === 2 ? z0 : 0));
    o.normal.set([short(f.way[0]), short(f.way[2]), short(g.way[0]), short(g.way[2])], v * 4), o.kind.set(f.kind, v * 8), o.kind.set(g.kind, v * 8 + 4), o.lies.set(f.lies, v * 8), o.lies.set(g.lies, v * 8 + 4), o.place.set(f.place, v * 8), o.place.set(g.place, v * 8 + 4);
  }
  return o;
}
