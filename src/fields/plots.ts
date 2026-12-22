// Land shared out: blocks between tracks, each block cut into parcels. It is laid out on a plane of its own, square and in
// metres, and carried over to the ground by one bent map, so that two parcels side by side share a crooked edge to the
// last digit and long lines run on from field to field as they do where land was shared out once and ploughed since.
import type { V2 } from '../geom';
import { atan2, clamp, cos, sin } from '../maths';
import type { Use } from '../model';
import { noise2 } from '../noise';
import { hash, hash2, rng, roll2, type Rng } from '../rng';

/** A parcel on the plane it is laid out on, and which of its sides (least u, greatest u, least v, greatest v) lie along a track. */
export interface Plot {
  bi: number;
  bj: number;
  n: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** Bits: 1 the least u, 2 the greatest u, 4 the least v, 8 the greatest v. */
  track: number;
  /** Which sides are the edge of its block. */
  edge: number;
  /** Its furrows run along v rather than u. */
  down: boolean;
}
export interface Layout {
  plots: Plot[];
  /** From the plane to the ground. */
  to(u: number, v: number): V2;
  /** Tracks, as lines on the plane. */
  tracks: { a: V2; b: V2; bi: number; bj: number; down: boolean }[];
}
export const TRACK = 2.8;

export function layout(seed: number, use: Use, turn: number, half: V2): Layout {
  const p = use.parcel, strip = use.lay === 'strip', square = use.lay === 'square', S = p * (strip ? 3 : square ? 2.6 : 3), c = cos(turn), s = sin(turn), far = Math.sqrt(half[0] * half[0] + half[1] * half[1]) + S;
  const big = noise2(hash(seed, 'fields/bend')), fine = noise2(hash(seed, 'fields/kink')), wild = square ? 0 : strip ? 0.6 : 1, lineSeed = hash(seed, 'fields/lines'), trackSeed = hash(seed, 'fields/tracks'), cutSeed = hash(seed, 'fields/cut');
  const to = (u: number, v: number): V2 => {
    const k = S * 3.1, f = p * 2.1, du = (big(u / k, v / k) * 0.42 * S + fine(u / f, v / f) * 0.34 * p) * wild, dv = (big(u / k + 31.7, v / k - 12.3) * 0.42 * S + fine(u / f - 17.1, v / f + 5.3) * 0.34 * p) * wild;
    return [(u + du) * c + (v + dv) * s, -(u + du) * s + (v + dv) * c];
  };
  const N = Math.ceil(far / S), at = (axis: number, i: number): number => (i + (square ? 0 : (roll2(lineSeed + axis, i, 7) - 0.5) * 0.44)) * S, isTrack = (axis: number, i: number): boolean => roll2(trackSeed + axis, i, 3) < (square ? 1 : 0.62), out: Layout = { plots: [], to, tracks: [] };
  const reach = (u: number, v: number): boolean => {
    const [x, z] = to(u, v);
    return Math.abs(x) < half[0] + S && Math.abs(z) < half[1] + S;
  };
  for (let bj = -N; bj < N; bj++)
    for (let bi = -N; bi < N; bi++) {
      let u0 = at(0, bi), u1 = at(0, bi + 1), v0 = at(1, bj), v1 = at(1, bj + 1);
      if (!reach((u0 + u1) / 2, (v0 + v1) / 2)) continue;
      const left = isTrack(0, bi), right = isTrack(0, bi + 1), top = isTrack(1, bj), under = isTrack(1, bj + 1), side = TRACK / 2 + 1.6, r = rng(hash2(cutSeed, bi, bj));
      if (left) out.tracks.push({ a: [u0, v0], b: [u0, v1], bi, bj, down: true });
      if (top) out.tracks.push({ a: [u0, v0], b: [u1, v0], bi, bj, down: false });
      (u0 += left ? side : 0), (u1 -= right ? side : 0), (v0 += top ? side : 0), (v1 -= under ? side : 0);
      const way = (left ? 1 : 0) | (right ? 2 : 0) | (top ? 4 : 0) | (under ? 8 : 0), here: Plot[] = [], down = r() < 0.3;
      const add = (a: number, b: number, e: number, d: number, dn: boolean): void => {
        const edge = (a === u0 ? 1 : 0) | (b === u1 ? 2 : 0) | (e === v0 ? 4 : 0) | (d === v1 ? 8 : 0);
        here.push({ bi, bj, n: here.length, u0: a, u1: b, v0: e, v1: d, track: edge & way, edge, down: dn });
      };
      if (strip) strips(add, u0, u1, v0, v1, clamp(p * 0.24, 7, 20), down, r);
      else halve(add, u0, u1, v0, v1, p * p, square ? 0 : 0.17, r);
      out.plots.push(...here);
    }
  return out;
}
type Add = (u0: number, u1: number, v0: number, v1: number, down: boolean) => void;
/** Long acres side by side, now and then two or three in one hand. */
function strips(add: Add, u0: number, u1: number, v0: number, v1: number, wide: number, down: boolean, r: Rng): void {
  const a = down ? u0 : v0, b = down ? u1 : v1, n = Math.max(1, Math.round((b - a) / wide));
  for (let i = 0; i < n; ) {
    const k = Math.min(n - i, r() < 0.22 ? 2 : r() < 0.06 ? 3 : 1), p = i ? a + ((b - a) * i) / n : a, q = i + k === n ? b : a + ((b - a) * (i + k)) / n;
    down ? add(p, q, v0, v1, true) : add(u0, u1, p, q, false);
    i += k;
  }
}
/** Halved and halved again across its longer side, not quite in the middle, until it is about the size asked for. */
function halve(add: Add, u0: number, u1: number, v0: number, v1: number, area: number, off: number, r: Rng): void {
  const w = u1 - u0, h = v1 - v0, enough = r.range(0.75, 1.9), t = 0.5 + r.range(-off, off), lean = r.range(0.8, 1.25);
  if (w * h < area * enough) return add(u0, u1, v0, v1, h > w);
  if (w * lean > h) halve(add, u0, u0 + w * t, v0, v1, area, off, r), halve(add, u0 + w * t, u1, v0, v1, area, off, r);
  else halve(add, u0, u1, v0, v0 + h * t, area, off, r), halve(add, u0, u1, v0 + h * t, v1, area, off, r);
}
/** The way most of the good ground falls, as a turn: fields are ploughed along the hill and not down it. */
export function hang(height: ArrayLike<number>, good: Uint8Array, nx: number, nz: number): number {
  let a = 0, b = 0;
  // (a slope to the east and one to the west ask for the same furrows, so the ways are added up at twice their angle)
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    if (good[k] < 90) continue;
    const dx = height[k + 1] - height[k - 1], dz = height[k + nx] - height[k - nx];
    (a += dx * dx - dz * dz), (b += 2 * dx * dz);
  }
  const l = Math.sqrt(a * a + b * b);
  if (l < 1e-9) return 0;
  // half the angle of (a, b), by the exact root, as a turn: u runs across the fall
  return atan2(Math.sqrt((1 + a / l) / 2), (b < 0 ? -1 : 1) * Math.sqrt((1 - a / l) / 2));
}
