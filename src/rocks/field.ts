// Solid shapes as fields: a number for every place, below 0 inside, about how many metres it is to the skin. A stone is a few
// planes that cut it, worn round where they meet; what weather does to it is added to the number.
import type { P3 } from '../geom';
import { cos, sin, TAU } from '../maths';
import { hash2, type Rng } from '../rng';

export type Field = (x: number, y: number, z: number) => number;

// Numbers thrown once on a lattice that repeats after 16. Reading them is many times quicker than `noise3`, which hashes at
// each corner, and a stone asks fifty thousand times.
const THROWN = Float64Array.from({ length: 4096 }, (_, i) => (hash2(0x51ed27, i, 7) / 4294967296) * 2 - 1);
/** One of the thrown numbers, -1 to 1, for three whole numbers. */
export const thrown = (i: number, j: number, k: number): number => THROWN[(i & 15) | ((j & 15) << 4) | ((k & 15) << 8)];

/** Swells, about -1 to 1, one to a unit: what is worn. */
export function lump(x: number, y: number, z: number): number {
  const i = Math.floor(x) | 0, j = Math.floor(y) | 0, k = Math.floor(z) | 0, a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const i0 = i & 15, i1 = (i + 1) & 15, j0 = (j & 15) << 4, j1 = ((j + 1) & 15) << 4, k0 = (k & 15) << 8, k1 = ((k + 1) & 15) << 8;
  const p = THROWN[i0 | j0 | k0], q = THROWN[i0 | j1 | k0], r = THROWN[i0 | j0 | k1], s = THROWN[i0 | j1 | k1];
  const e = p + (THROWN[i1 | j0 | k0] - p) * u, f = q + (THROWN[i1 | j1 | k0] - q) * u, g = r + (THROWN[i1 | j0 | k1] - r) * u, h = s + (THROWN[i1 | j1 | k1] - s) * u;
  const m = e + (f - e) * v, n = g + (h - g) * v;
  return m + (n - m) * w;
}
/** The same in flat pieces with an edge between any two, for the numbers run straight from corner to corner of a tetrahedron: what is broken. */
export function chip(x: number, y: number, z: number): number {
  const i = Math.floor(x) | 0, j = Math.floor(y) | 0, k = Math.floor(z) | 0, a = x - i, b = y - j, c = z - k;
  const far = thrown(i + 1, j + 1, k + 1), p = thrown(i, j, k);
  // (which of the six tetrahedra of the cube: by which way is gone farthest, and which next)
  if (a >= b && a >= c) return p * (1 - a) + (b >= c ? thrown(i + 1, j, k) * (a - b) + thrown(i + 1, j + 1, k) * (b - c) + far * c : thrown(i + 1, j, k) * (a - c) + thrown(i + 1, j, k + 1) * (c - b) + far * b);
  if (b >= c) return p * (1 - b) + (a >= c ? thrown(i, j + 1, k) * (b - a) + thrown(i + 1, j + 1, k) * (a - c) + far * c : thrown(i, j + 1, k) * (b - c) + thrown(i, j + 1, k + 1) * (c - a) + far * a);
  return p * (1 - c) + (a >= b ? thrown(i, j, k + 1) * (c - a) + thrown(i + 1, j, k + 1) * (a - b) + far * b : thrown(i, j, k + 1) * (c - b) + thrown(i, j + 1, k + 1) * (b - a) + far * a);
}

/** Planes, four numbers each: the way out of the stone, and how far out along it the plane lies. */
export type Planes = number[];
/** How far out of a stone's planes a place is; far within, if there are none. */
export function within(p: Planes, x: number, y: number, z: number): number {
  let d = -1e9;
  for (let i = 0; i < p.length; i += 4) d = Math.max(d, p[i] * x + p[i + 1] * y + p[i + 2] * z - p[i + 3]);
  return d;
}
export const plane = (n: P3, out: number): Planes => {
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
  return [n[0] / l, n[1] / l, n[2] / l, out / l];
};
/** A plane through a place. */
export const through = (n: P3, at: P3): Planes => plane(n, n[0] * at[0] + n[1] * at[1] + n[2] * at[2]);

/** `count` ways out spread evenly over a ball and each thrown off its place by `loose`. */
export function ways(r: Rng, count: number, loose: number): P3[] {
  const turn = r() * TAU;
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count, s = Math.sqrt(1 - y * y), a = turn + i * 2.399963229728653;
    const x = s * cos(a) + (r() - 0.5) * loose, v = y + (r() - 0.5) * loose, z = s * sin(a) + (r() - 0.5) * loose, l = Math.sqrt(x * x + v * v + z * z) || 1;
    return [x / l, v / l, z / l] as P3;
  });
}
