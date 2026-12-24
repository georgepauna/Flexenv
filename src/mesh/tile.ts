// A tile of ground made ready to be drawn: the mesh of it, packed small, and at every vertex what a picture of it goes by
// that no mesh tells: how it faces at the next level up, how snow, puddles and damp take to it, what water it lies by, and
// which wood stands on it. None of it is the moment's: what the snow is just now a shader works out from these.
import { LATTICE, NONE, SEA, type Land, type Tile } from '../land';
import { RIMMED, rimmedOf, wet, wetAt } from '../land/sample';
import { clamp, smooth } from '../maths';
import { treesOver } from '../scatter';
import { countriesAt, lieOf, pointOf, read8 } from '../scatter/lie';
import { BAYS, HOLLOWS, noisesOf, roofed, snowLies } from '../sky/lying';
import { landAt } from './around';
import { groundLaid, topLevel } from './ground';
import type { Mesh } from './types';

/** Metres the snow's line is thrown up or down by where `lies` holds 0 or 255, and what its second number stands for at 255. */
export const RAGGED = 80, FOLD = 2.4;
/** What there is of a tile for whoever draws it. All but `position` and `index` are numbers a vertex, small ones: -1 to 1 in 16 bits, or 0 to 1 in 8. */
export interface GroundTile {
  position: Float32Array;
  index: Uint16Array | Uint32Array;
  /** Four a vertex: the way it faces, and 0. */
  normal: Int16Array;
  /** x and z of the way the next level up faces there, and its height there, metres. */
  above: Int16Array;
  morph: Float32Array;
  /** Eight a vertex, of the surfaces in `palette`; and what they come to at the next level up. */
  share: Uint8Array;
  over: Uint8Array;
  palette: string[];
  /** Four a vertex: how far the snow's line is thrown up (`RAGGED`), how much gathers beside level open ground (`FOLD`; 0 under a roof), how low it lies for puddles, how damp it is. */
  lies: Uint8Array;
  /** Four a vertex: how much light the country round it lets come there; whether the sea is its water; how near it is to the water of a lake or a river, 1 at its edge; how much the trees over it shut out. */
  place: Uint8Array;
  /** Four a vertex, for ground that is seen from past where trees are drawn: which country of the model (its number), and how high its trees are (255: 40 m); 0, 0. */
  wood?: Uint8Array;
  /** The least and greatest height, at either level. */
  low: number;
  high: number;
  /** Upright faces of what was built, with paints, if there are any. */
  walls?: Mesh;
}
export interface TileOptions {
  /** With the woods on it, for where no tree is drawn. */
  wood?: boolean;
  /** It goes on over the edge of the place, as far as `aroundOf`. */
  past?: boolean;
}

const CLEAR = { lying: { snow: 1, line: -1e9 } } as Parameters<typeof snowLies>[5];
const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)), short = (v: number): number => Math.round(clamp(v, -1, 1) * 32767);

/**
 * Fills `lies`, `place` and `wood` for places `step` metres apart. What is finer than that is left out of the noises, or far hills would glitter with it.
 * The first of them are a lattice of `m` by `m`: what changes slowly from place to place is asked for at every second point and is between two what lies between.
 * The rest hang from one of those before them (`from`) or, at -1, are asked for themselves. `at` is where on the land each lies, `past` whether some lie past its edge.
 */
export function lying(land: Land, at: Float32Array, step: number, wood: boolean, m: number, from: readonly number[], past = false): Pick<GroundTile, 'lies' | 'place' | 'wood'> {
  const n = at.length / 3, M = m * m, { ragged: r, puddles: p } = noisesOf(land), lies = new Uint8Array(n * 4), place = new Uint8Array(n * 4), woods = wood ? new Uint8Array(n * 4) : undefined, seen = (long: number): number => 1 - smooth(0.45, 1.3, step / long);
  const [[A, a], [B, b], [C, c]] = BAYS.map(([long, by]) => [long, by * seen(long)]), [[D, d], [E, e]] = HOLLOWS.map(([long, by]) => [long, by * seen(long)]), covers = land.laid.some((w) => w.work.kind === 'cover'), fine = step <= land.cell;
  let on = land, l = lieOf(on);
  // (how snow is blown about goes by the land's raster, and changes from one of its points to the next)
  const gathers = (k: number, x: number, y: number, z: number): void => void (lies[k * 4 + 1] = Math.max(1, byte(snowLies(on, x, z, y, 1, CLEAR) / FOLD)));
  const slow = (k: number, x: number, y: number, z: number): void => {
    const q = k * 4;
    fine || gathers(k, x, y, z), (lies[q + 3] = byte(smooth(150, 250, read8(on, on.damp, x, z)) * 0.6)), (place[q] = byte(read8(on, on.open, x, z) / 255));
    if (!woods) return;
    const [shut, high] = treesOver(on, x, z), here = countriesAt(l, x, z);
    let best = 0;
    for (let i = 1; i < here.n; i++) if (here.share[i] > here.share[best]) best = i;
    (place[q + 3] = byte(shut)), (woods[q] = here.at[best]), (woods[q + 1] = byte(high / 40));
  };
  for (let k = 0; k < n; k++) {
    if (k >= M && from[k - M] >= 0) continue;
    const q = k * 4, x = at[k * 3], y = at[k * 3 + 1], z = at[k * 3 + 2];
    if (past) ((g) => g !== on && ((on = g), (l = lieOf(g))))(landAt(land, x, z));
    if (k >= M || (!((k % m) & 1) && !(((k / m) | 0) & 1))) slow(k, x, y, z);
    if (fine) gathers(k, x, y, z);
    lies[q] = byte(0.5 + (r(x / A, z / A) * a + r(x / B, z / B) * b + (c > 0.3 ? r(x / C, z / C) * c : 0)) / (2 * RAGGED));
    if (d > 0) lies[q + 2] = byte(0.5 + 0.5 * (p(x / D, z / D) * d + (e > 0 ? p(x / E, z / E) * e : 0)));
    if (!l.near[pointOf(on, x, z)]) continue;
    const who = wetAt(on, x, z);
    if (who === SEA) place[q + 1] = 255;
    else if (who !== NONE) place[q + 2] = byte(1 - (y - wet.level) / 0.5);
  }
  const half = (m + 1) / 2, whole = (c: number): number => (((c / half) | 0) * 2 * m + (c % half) * 2) * 4;
  between(half, (o, p, q) => {
    if (p === q) return;
    const u = whole(p), v = whole(q), w = o * 4;
    fine || (lies[w + 1] = (lies[u + 1] + lies[v + 1]) >> 1), (lies[w + 3] = (lies[u + 3] + lies[v + 3]) >> 1), (place[w] = (place[u] + place[v]) >> 1), (place[w + 3] = (place[u + 3] + place[v + 3]) >> 1);
    if (woods) (woods[w] = woods[u]), (woods[w + 1] = (woods[u + 1] + woods[v + 1]) >> 1);
  });
  // (a skirt hangs from the tops of a wood to the ground: a level beside it has them at other heights)
  for (let k = M; k < n; k++) if (from[k - M] >= 0) for (let i = 0, q = k * 4, f = from[k - M] * 4; i < 4; i++) (lies[q + i] = lies[f + i]), (place[q + i] = place[f + i]), woods && (woods[q + i] = i === 1 ? 0 : woods[f + i]);
  if (covers) for (let k = 0; k < n; k++) if (roofed(land, at[k * 3], at[k * 3 + 2], at[k * 3 + 1])) lies[k * 4 + 1] = lies[k * 4 + 2] = 0;
  return { lies, place, ...(woods ? { wood: woods } : {}) };
}

/** The way the ground faces at the points of a tile on the triangles of the next level up, x and z. */
function facing(land: Land, t: Tile): Int16Array {
  const f = rimmedOf(land, { level: t.level + 1, i: t.i >> 1, j: t.j >> 1 }), m = LATTICE + 1, half = LATTICE / 2 + 1, s = 4 * land.step * (1 << t.level), a = (t.i & 1) * (LATTICE / 2) + 1, b = (t.j & 1) * (LATTICE / 2) + 1, nx = new Float32Array(half * half), nz = new Float32Array(half * half), out = new Int16Array(m * m * 2);
  for (let j = 0, k = 0; j < half; j++) for (let i = 0; i < half; i++, k++) {
    const q = (b + j) * RIMMED + a + i, dx = (f[q + 1] - f[q - 1]) / s, dz = (f[q + RIMMED] - f[q - RIMMED]) / s, l = Math.sqrt(dx * dx + 1 + dz * dz);
    (nx[k] = -dx / l), (nz[k] = -dz / l);
  }
  between(half, (o, p, q) => ((out[o * 2] = short((nx[p] + nx[q]) / 2)), (out[o * 2 + 1] = short((nz[p] + nz[q]) / 2))));
  return out;
}
/** Every point of a lattice with the two of the next one up it lies between there (twice the same where it is one of them): on its own squares' one diagonal. */
export function between(half: number, f: (at: number, p: number, q: number) => void): void {
  const m = half * 2 - 1;
  for (let j = 0, o = 0; j < m; j++) for (let i = 0; i < m; i++, o++) {
    const c = (j >> 1) * half + (i >> 1);
    i & 1 ? (j & 1 ? f(o, c + 1, c + half) : f(o, c, c + 1)) : j & 1 ? f(o, c, c + half) : f(o, c, c);
  }
}
/** Shares of a lattice's points as the next level up has them, which lies on every second one. What is past the lattice (cut edges, skirts) keeps its own. */
export function sharesAbove(share: Uint8Array, m: number): Uint8Array {
  const out = share.slice(), at = (c: number, half: number): number => (((c / half) | 0) * 2 * m + (c % half) * 2) * 8, half = (m + 1) / 2;
  between(half, (o, p, q) => {
    if (p === q) return;
    const a = at(p, half), b = at(q, half);
    for (let e = 0; e < 8; e++) out[o * 8 + e] = (share[a + e] + share[b + e]) >> 1;
  });
  return out;
}
export const packed = (index: Uint32Array, points: number): Uint16Array | Uint32Array => (points < 65536 ? Uint16Array.from(index) : index);
/** The same directions in 16 bits, four numbers each. */
export function shorts(normal: Float32Array): Int16Array {
  const n = normal.length / 3, out = new Int16Array(n * 4);
  for (let k = 0; k < n; k++) (out[k * 4] = short(normal[k * 3])), (out[k * 4 + 1] = short(normal[k * 3 + 1])), (out[k * 4 + 2] = short(normal[k * 3 + 2]));
  return out;
}

export function groundTile(land: Land, tile: Tile, o: TileOptions = {}): GroundTile {
  const { mesh, from } = groundLaid(land, tile, { past: o.past }), g = mesh.groups[0], b = g.parts.ground, n = b.position.length / 3, M = (LATTICE + 1) * (LATTICE + 1), above = new Int16Array(n * 2), morph = b.morph!;
  const own = shorts(b.normal);
  for (let k = 0; k < n; k++) (above[k * 2] = own[k * 4]), (above[k * 2 + 1] = own[k * 4 + 2]);
  if (tile.level < topLevel(land, o.past)) above.set(facing(land, tile));
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < M; k++) (low = Math.min(low, b.position[k * 3 + 1], morph[k])), (high = Math.max(high, b.position[k * 3 + 1], morph[k]));
  for (let k = M; k < n; k++) low = Math.min(low, b.position[k * 3 + 1]);
  const walls = mesh.groups[1];
  return {
    position: b.position, index: packed(b.index!, n), normal: own, above, morph, share: b.share!, over: sharesAbove(b.share!, LATTICE + 1), palette: g.palette!, ...lying(land, b.position, land.step * (1 << tile.level), !!o.wood, LATTICE + 1, from, o.past), low, high,
    ...(walls ? { walls: { groups: [walls], paints: Object.fromEntries(Object.keys(walls.parts).map((p) => [p, mesh.paints[p]])), triangles: mesh.triangles - b.index!.length / 3, lod: tile.level } } : {}),
  };
}
