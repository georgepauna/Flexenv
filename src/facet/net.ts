// The net that ground and water of the faceted look are cut from: at each level a lattice whose points lie loose, each square cut one way or the
// other, so that four triangles of a level are one of the next.
import type { Land } from '../land/types';
import type { V2 } from '../geom';
import { lerp, smooth } from '../maths';
import { hash, hash2 } from '../rng';

/** Squares along the side of a tile, whatever its level; and along that of a block, the least of it that is drawn or left out by itself. */
export const SIDE = 16, BLOCK = 4;
/** How far a point lies from where a regular net has it, along x and along z, in squares: with a little more a triangle could turn over. */
export const LOOSE = 0.24;
/** How far an edge may fall, in squares, before it is folded: a triangle twice as long as it is wide is still one and no streak. */
export const STEEP = 1.3;
/**
 * The same for squares of so many metres. Those that are only seen from a hundred metres on are folded on any slope: level ground lies there drawn together to nothing, but a hillside turns its whole
 * face to the eye, and would be a few large triangles among small ones.
 */
export const steepOf = (s: number): number => lerp(STEEP, 0.3, smooth(4, 14, s));
/** No level is higher than this: which way a square is cut goes by those over it. */
export const HIGHEST = 18;

/** Metres along a square of a level. Below level 0 squares are finer than those that are walked. */
export function facetStep(land: Land, level: number): number {
  let s = land.step;
  for (let l = level; l > 0; l--) s *= 2;
  for (let l = level; l < 0; l++) s /= 2;
  return s;
}
/** The level whose squares are about half a metre, or the first above it that the land has something to say to. */
export function finestOf(land: Land): number {
  let l = 0;
  while (facetStep(land, l) > 0.71) l--;
  return l;
}
/** The seed of a level's chances. */
export const netSeed = (land: Land, of: string, level: number): number => hash(hash(land.model.seed, of), String(level));

type Three = [number, number, number];
/** A stretch of a net, `n` squares a side: its points, row by row, and how each square is cut. */
export class Net {
  /** (n + 1) x (n + 1) places in plan; and of n x n squares whether each is cut from (i, j) to (i + 1, j + 1), or else from (i + 1, j) to (i, j + 1). */
  readonly x: number[] = [];
  readonly z: number[] = [];
  readonly cut: Uint8Array;
  readonly level: number;
  readonly i0: number;
  readonly j0: number;
  readonly n: number;
  readonly s: number;
  constructor(land: Land, level: number, i0: number, j0: number, n: number) {
    (this.level = level), (this.i0 = i0), (this.j0 = j0), (this.n = n);
    const seed = netSeed(land, 'facet points', level);
    (this.s = facetStep(land, level)), (this.cut = cutsOf(land, level, i0, j0, n, n));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const p = looseBy(seed, i0 + i, j0 + j); this.x.push(p[0] * this.s), this.z.push(p[1] * this.s); }
  }
  /** The three points of the triangle `t` (0 or 1) of a square, seen from above the way the clock does not go. */
  corners(i: number, j: number, t: number): Three {
    const a = j * (this.n + 1) + i, b = a + 1, c = a + this.n + 1, d = c + 1;
    return this.cut[j * this.n + i] ? (t ? [a, d, b] : [a, c, d]) : t ? [b, c, d] : [a, c, b];
  }
  /** Which triangle of the next net (its number there, two to a square) one of this lies in. */
  over(up: Net, i: number, j: number, t: number): number {
    const gi = this.i0 + i, gj = this.j0 + j, u = (gi >> 1) - up.i0, v = (gj >> 1) - up.j0, q = v * up.n + u;
    // (the middle of it where the net is regular, in sixths of the square over it)
    const mine = !!this.cut[j * this.n + i], a = (gi & 1) * 3 + (t ? 2 : 1), b = (gj & 1) * 3 + (mine === !!t ? 1 : 2);
    return q * 2 + (up.cut[q] ? (b > a ? 0 : 1) : a + b < 6 ? 0 : 1);
  }
  /** The two points of the next net that a point of this lies between there; twice the same where it is one of them. */
  between(up: Net, i: number, j: number): [number, number] {
    const gi = this.i0 + i, gj = this.j0 + j, u = (gi >> 1) - up.i0, v = (gj >> 1) - up.j0, m = up.n + 1, a = v * m + u;
    if (gi & 1) return gj & 1 ? (up.cut[v * up.n + u] ? [a, a + m + 1] : [a + 1, a + m]) : [a, a + 1];
    return gj & 1 ? [a, a + m] : [a, a];
  }
}
/** Where a point lies, in squares. */
function looseBy(seed: number, i: number, j: number): V2 {
  const h = hash2(seed, i, j);
  return [i + ((h & 0xffff) / 65536 - 0.5) * 2 * LOOSE, j + ((h >>> 16) / 65536 - 0.5) * 2 * LOOSE];
}
/** How the squares from (i0, j0) on are cut, `ni` by `nj` of them: as the square over each wants it where its own cut runs through, and else along the shorter way. */
function cutsOf(land: Land, level: number, i0: number, j0: number, ni: number, nj: number): Uint8Array {
  const out = new Uint8Array(ni * nj), seed = netSeed(land, 'facet points', level), u0 = i0 >> 1, v0 = j0 >> 1, nu = ((i0 + ni - 1) >> 1) - u0 + 1;
  const over = level < HIGHEST ? cutsOf(land, level + 1, u0, v0, nu, ((j0 + nj - 1) >> 1) - v0 + 1) : null;
  for (let j = j0, k = 0; j < j0 + nj; j++) for (let i = i0; i < i0 + ni; i++, k++) {
    if (over) {
      const same = (i & 1) === (j & 1) ? 1 : 0, up = over[((j >> 1) - v0) * nu + (i >> 1) - u0];
      if (same === up) { out[k] = up; continue; }
    }
    const a = looseBy(seed, i, j), b = looseBy(seed, i + 1, j), c = looseBy(seed, i, j + 1), d = looseBy(seed, i + 1, j + 1);
    out[k] = (d[0] - a[0]) * (d[0] - a[0]) + (d[1] - a[1]) * (d[1] - a[1]) < (c[0] - b[0]) * (c[0] - b[0]) + (c[1] - b[1]) * (c[1] - b[1]) ? 1 : 0;
  }
  return out;
}
/** Gives every triangle a first corner that is no other's: the corners of a mesh and three a triangle in, the points it stands for (some twice) and the triangles in their new numbers out. The first of a triangle's new three is its own. */
export function ownCorners(points: number, index: readonly number[]): { from: number[]; index: number[] } {
  const from = Array.from({ length: points }, (_, i) => i), out: number[] = [], taken = new Uint8Array(points);
  for (let t = 0; t < index.length; t += 3) {
    let e = 0, first: number;
    while (e < 3 && taken[index[t + e]]) e++;
    if (e < 3) (first = index[t + e]), (taken[first] = 1);
    else (e = 0), (first = from.length), from.push(index[t]);
    out.push(first, index[t + ((e + 1) % 3)], index[t + ((e + 2) % 3)]);
  }
  return { from, index: out };
}
