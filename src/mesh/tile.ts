// A tile of ground made ready to be drawn: the mesh of it, packed small, and at every vertex what a picture of it goes by
// that no mesh tells: how it faces at the next level up, how snow, puddles and damp take to it, what water it lies by, and
// which wood stands on it. None of it is the moment's: what the snow is just now a shader works out from these.
import { LATTICE, NONE, SEA, type Land, type Tile } from '../land';
import { RIMMED, rimmedOf, wet, wetAt } from '../land/sample';
import { clamp, smooth } from '../maths';
import { noise2, type Noise2 } from '../noise';
import { hash } from '../rng';
import { treesOver } from '../scatter';
import { countriesAt, lieOf, pointOf, read } from '../scatter/lie';
import { roofed, snowLies } from '../sky/lying';
import { groundMesh, topLevel } from './ground';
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
}

interface Local {
  ragged: Noise2;
  puddles: Noise2;
}
const kept = new WeakMap<Land, Local>(), CLEAR = { lying: { snow: 1, line: -1e9 } } as Parameters<typeof snowLies>[5];
const local = (land: Land): Local => {
  let l = kept.get(land);
  if (!l) kept.set(land, (l = { ragged: noise2(hash(land.model.seed, 'snowline')), puddles: noise2(hash(land.model.seed, 'puddles')) }));
  return l;
};
const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)), short = (v: number): number => Math.round(clamp(v, -1, 1) * 32767);

/** Fills `lies`, `place` and `wood` for places `step` metres apart. What is finer than that is left out of the noises, or far hills would glitter with it. */
export function lying(land: Land, position: Float32Array, step: number, wood: boolean): Pick<GroundTile, 'lies' | 'place' | 'wood'> {
  const n = position.length / 3, { ragged: r, puddles: p } = local(land), l = lieOf(land), lies = new Uint8Array(n * 4), place = new Uint8Array(n * 4), woods = wood ? new Uint8Array(n * 4) : undefined, seen = (long: number): number => 1 - smooth(0.45, 1.3, step / long);
  const a = 55 * seen(61), b = 16 * seen(17), c = 5 * seen(4.3), d = 0.65 * seen(7), e = 0.35 * seen(2.3), covers = land.laid.some((w) => w.work.kind === 'cover');
  for (let k = 0, q = 0; k < n; k++, q += 4) {
    const x = position[k * 3], y = position[k * 3 + 1], z = position[k * 3 + 2], dry = covers && roofed(land, x, z, y);
    lies[q] = byte(0.5 + (r(x / 61, z / 61) * a + r(x / 17, z / 17) * b + (c > 0.3 ? r(x / 4.3, z / 4.3) * c : 0)) / (2 * RAGGED));
    if (!dry) (lies[q + 1] = Math.max(1, byte(snowLies(land, x, z, y, 1, CLEAR) / FOLD))), (lies[q + 2] = byte(0.5 + 0.5 * (p(x / 7, z / 7) * d + p(x / 2.3, z / 2.3) * e)));
    lies[q + 3] = byte(smooth(150, 250, read(land, land.damp, x, z)) * 0.6);
    place[q] = byte(read(land, land.open, x, z) / 255);
    if (l.near[pointOf(land, x, z)]) {
      const who = wetAt(land, x, z);
      if (who === SEA) place[q + 1] = 255;
      else if (who !== NONE) place[q + 2] = byte(1 - (y - wet.level) / 0.5);
    }
    if (woods) {
      const [shut, high] = treesOver(land, x, z);
      (place[q + 3] = byte(shut)), (woods[q + 1] = byte(high / 40));
      const here = countriesAt(l, x, z);
      let best = 0;
      for (let m = 1; m < here.n; m++) if (here.share[m] > here.share[best]) best = m;
      woods[q] = here.at[best];
    }
  }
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
  const mesh = groundMesh(land, tile), g = mesh.groups[0], b = g.parts.ground, n = b.position.length / 3, M = (LATTICE + 1) * (LATTICE + 1), above = new Int16Array(n * 2), morph = b.morph!;
  const own = shorts(b.normal);
  for (let k = 0; k < n; k++) (above[k * 2] = own[k * 4]), (above[k * 2 + 1] = own[k * 4 + 2]);
  if (tile.level < topLevel(land)) above.set(facing(land, tile));
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < M; k++) (low = Math.min(low, b.position[k * 3 + 1], morph[k])), (high = Math.max(high, b.position[k * 3 + 1], morph[k]));
  for (let k = M; k < n; k++) low = Math.min(low, b.position[k * 3 + 1]);
  const walls = mesh.groups[1];
  return {
    position: b.position, index: packed(b.index!, n), normal: own, above, morph, share: b.share!, over: sharesAbove(b.share!, LATTICE + 1), palette: g.palette!, ...lying(land, b.position, land.step * (1 << tile.level), !!o.wood), low, high,
    ...(walls ? { walls: { groups: [walls], paints: Object.fromEntries(Object.keys(walls.parts).map((p) => [p, mesh.paints[p]])), triangles: mesh.triangles - b.index!.length / 3, lod: tile.level } } : {}),
  };
}
