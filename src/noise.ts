// Noise as functions of a place. Each is made from a seed, knows no grid and gives the same number to whoever asks,
// so a tile can be made without its neighbours and still meet them. All of it is exact arithmetic (see `maths.ts`).
import { hash2 } from './rng';

export type Noise2 = (x: number, y: number) => number;
export type Noise3 = (x: number, y: number, z: number) => number;

const G2: number[] = [];
{
  // sixteen even ways round, written out as numbers made by the exact root alone
  const a = 0.9238795325112867, b = 0.3826834323650898, c = 0.7071067811865476;
  for (const [x, y] of [[1, 0], [a, b], [c, c], [b, a], [0, 1], [-b, a], [-c, c], [-a, b], [-1, 0], [-a, -b], [-c, -c], [-b, -a], [0, -1], [b, -a], [c, -c], [a, -b]]) G2.push(x, y);
}
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** Gradient noise, about -1 to 1, 0 at every lattice point; one swell to a unit. */
export function noise2(seed: number): Noise2 {
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const g00 = (hash2(seed, i, j) & 15) * 2, g10 = (hash2(seed, i + 1, j) & 15) * 2, g01 = (hash2(seed, i, j + 1) & 15) * 2, g11 = (hash2(seed, i + 1, j + 1) & 15) * 2;
    const a = G2[g00] * u + G2[g00 + 1] * v, b = G2[g10] * (u - 1) + G2[g10 + 1] * v;
    const c = G2[g01] * u + G2[g01 + 1] * (v - 1), d = G2[g11] * (u - 1) + G2[g11 + 1] * (v - 1);
    const s = fade(u), t = fade(v), p = a + (b - a) * s, q = c + (d - c) * s;
    return (p + (q - p) * t) * 1.5;
  };
}

const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1];
/** The same in space, for what has no plan: a boulder, a cliff's face. */
export function noise3(seed: number): Noise3 {
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k;
    const g = (a: number, b: number, c: number): number => {
      const h = (hash2(seed + Math.imul(k + c, 0x2545f491), i + a, j + b) & 15) * 3;
      return G3[h] * (u - a) + G3[h + 1] * (v - b) + G3[h + 2] * (w - c);
    };
    const s = fade(u), t = fade(v), r = fade(w), mix = (a: number, b: number, q: number) => a + (b - a) * q;
    return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), s), mix(g(0, 1, 0), g(1, 1, 0), s), t), mix(mix(g(0, 0, 1), g(1, 0, 1), s), mix(g(0, 1, 1), g(1, 1, 1), s), t), r);
  };
}

export interface Octaves {
  octaves?: number;
  /** How much finer each octave is than the last (2.03 unless said: not 2, or the lattices fall on one another). */
  lacunarity?: number;
  /** How much weaker (0.5). */
  gain?: number;
}
/** Octaves of noise added up, about -1 to 1: rolling ground. */
export function fbm2(seed: number, o: Octaves = {}): Noise2 {
  const { octaves = 5, lacunarity = 2.03, gain = 0.5 } = o, layers = Array.from({ length: octaves }, (_, i) => noise2(seed + i * 7919));
  let total = 0;
  for (let i = 0, a = 1; i < octaves; i++, a *= gain) total += a;
  return (x, y) => {
    let s = 0, a = 1 / total;
    for (let i = 0; i < octaves; i++, a *= gain, x = x * lacunarity + 17.13, y = y * lacunarity - 9.77) s += layers[i](x, y) * a;
    return s;
  };
}
export function fbm3(seed: number, o: Octaves = {}): Noise3 {
  const { octaves = 4, lacunarity = 2.03, gain = 0.5 } = o, layers = Array.from({ length: octaves }, (_, i) => noise3(seed + i * 7919));
  let total = 0;
  for (let i = 0, a = 1; i < octaves; i++, a *= gain) total += a;
  return (x, y, z) => {
    let s = 0, a = 1 / total;
    for (let i = 0; i < octaves; i++, a *= gain, x = x * lacunarity + 17.13, y = y * lacunarity - 9.77, z = z * lacunarity + 5.31) s += layers[i](x, y, z) * a;
    return s;
  };
}
/** Creases instead of swells, 0 to 1 with the ridges at 1: crests, and sharper where the last octave was high. */
export function ridged2(seed: number, o: Octaves = {}): Noise2 {
  const { octaves = 5, lacunarity = 2.03, gain = 0.5 } = o, layers = Array.from({ length: octaves }, (_, i) => noise2(seed + i * 7919));
  let total = 0;
  for (let i = 0, a = 1; i < octaves; i++, a *= gain) total += a;
  return (x, y) => {
    let s = 0, a = 1 / total, last = 1;
    for (let i = 0; i < octaves; i++, a *= gain, x = x * lacunarity + 17.13, y = y * lacunarity - 9.77) {
      let v = 1 - Math.abs(layers[i](x, y));
      v *= v * last;
      last = v < 0 ? 0 : v > 1 ? 1 : v;
      s += v * a;
    }
    return s;
  };
}

export interface Cell {
  /** How far the nearest point is, and the next nearest. */
  near: number;
  next: number;
  /** Which cell it is: the same whole number for every place in it. */
  id: number;
  /** The point itself. */
  x: number;
  y: number;
}
/** A point to a unit square, thrown off the middle by `jitter` (0 to 1): stones, cracked mud, parcels of land. `out` is filled and given back. */
export function cells2(seed: number, jitter = 0.9): (x: number, y: number, out?: Cell) => Cell {
  return (x, y, out = { near: 0, next: 0, id: 0, x: 0, y: 0 }) => {
    const i = Math.floor(x), j = Math.floor(y);
    let a = Infinity, b = Infinity;
    for (let q = -1; q <= 1; q++)
      for (let p = -1; p <= 1; p++) {
        const h = hash2(seed, i + p, j + q), px = i + p + 0.5 + (((h & 0xffff) / 65536) - 0.5) * jitter, py = j + q + 0.5 + ((h >>> 16) / 65536 - 0.5) * jitter;
        const d = (px - x) * (px - x) + (py - y) * (py - y);
        if (d < a) (b = a), (a = d), (out.id = h), (out.x = px), (out.y = py);
        else if (d < b) b = d;
      }
    out.near = Math.sqrt(a);
    out.next = Math.sqrt(b);
    return out;
  };
}
