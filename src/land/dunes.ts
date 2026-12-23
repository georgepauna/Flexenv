// Sand as the wind lays it: long on the side it blows from, and on the lee as steep as sand can lie, with an edge between.
import { boxOf, type V2 } from '../geom';
import { clamp, cos, sin, smooth, TAU } from '../maths';
import type { Form, Model } from '../model';
import { fbm2, noise2 } from '../noise';
import { hash2, rng } from '../rng';
import { Line } from './line';
import type { Former } from './raise';

/** The tangent of 32 degrees: how steep dry sand lies on the lee of a dune. */
const LEE = 0.6248693519093275;

export function dunes(f: Extract<Form, { kind: 'dunes' }>, seed: number, model: Model): Former {
  const H = f.height, L = f.length, [ux, uz] = f.to, ring = f.within && new Line(f.within, true), fade = f.fade ?? 50, r = rng(seed), ox = r.range(-50, 50), oz = r.range(-50, 50), sea = model.waters.sea, rough = fbm2(seed + 7, { octaves: 3 });
  const high = f.shape === 'barchan' ? barchans(H, L, seed) : f.shape === 'line' ? lines(H, L, seed) : stars(H, L, seed);
  return {
    ...(f.within ? { box: boxOf(f.within) } : {}),
    late: 'sand',
    lay(x, z, s) {
      let share = ring ? 1 - smooth(-fade, 0, ring.off(x, z)) : 1;
      // (no dune goes on under the sea)
      if (sea) share *= smooth(1.5, 6, s.h);
      if (share <= 0) return;
      const u = x * ux + z * uz, v = -x * uz + z * ux, y = high(u + ox * L, v + oz * L);
      s.h += share * (y + rough((u / L) * 1.3, (v / L) * 0.9) * H * 0.1);
    },
  };
}

/** Crescents across the wind, their horns before them; where sand is plenty they join into one another. */
function barchans(H: number, L: number, seed: number): (u: number, v: number) => number {
  const wide = L * 1.25, lay = fbm2(seed, { octaves: 2 }), much = noise2(seed + 1), ripple = noise2(seed + 2);
  return (u0, v0) => {
    const u = u0 + lay(u0 / L / 3.2, v0 / L / 3.2) * L * 0.9, v = v0 + lay(v0 / L / 3.7 + 9, u0 / L / 3.7) * L * 0.6, n = Math.floor(u / L);
    let best = 0;
    for (let i = n - 1; i <= n + 1; i++) {
      const shift = ((hash2(seed, i, 777) & 1023) / 1023) * wide, m = Math.floor((v - shift) / wide);
      for (let j = m - 1; j <= m + 1; j++) {
        const h = hash2(seed + 11, i, j), a = (h & 255) / 255, b = ((h >>> 8) & 255) / 255, c = ((h >>> 16) & 255) / 255, cv = (j + 0.5 + (a - 0.5) * 0.3) * wide + shift, cu = (i + 0.62 + (b - 0.5) * 0.3) * L, sand = clamp(0.72 + 0.7 * much(cu / L / 4, cv / L / 4)), size = (0.55 + 0.5 * c) * smooth(0.18, 0.62, sand);
        if (size <= 0.05) continue;
        const half = wide * (0.42 + 0.36 * size), w = (v - cv) / half;
        if (w <= -1 || w >= 1) continue;
        // the crest bends back in the middle; the height goes off to the horns
        const top = H * size * (1 - w * w) * (1 - 0.35 * w * w), d = cu + half * 0.62 * w * w - u, back = L * (0.5 + 0.38 * size);
        const y = d >= 0 ? (d >= back ? 0 : top * stoss(1 - d / back)) : top + d * LEE;
        if (y > best) best = y;
      }
    }
    // (small ones ride on the backs of the great)
    return best > 0 ? best + Math.min(1, best / (0.5 * H)) * 0.05 * H * ripple(u / (L * 0.16), v / (L * 0.4)) : 0;
  };
}
/** The side the wind blows on, from its foot 0 to the edge 1: hollow at first, then rising evenly, nearly level before the edge. */
const stoss = (t: number): number => t * t * (2.2 - 1.2 * t);

/** Long ridges the way the wind goes, winding a little, each side steep by turns. */
function lines(H: number, L: number, seed: number): (u: number, v: number) => number {
  const bend = fbm2(seed, { octaves: 3 }), much = noise2(seed + 1), snake = noise2(seed + 2);
  return (u, v) => {
    const p = v / L + bend(u / L / 5, v / L / 2.6) * 0.85, i = Math.floor(p);
    let best = 0;
    for (let k = i - 1; k <= i + 1; k++) {
      const a = (hash2(seed, k, 5) & 1023) / 1023, wind = snake(u / L / 0.9 + k * 7.3, k * 3.1) * 0.13, d = (p - k - 0.5 - (a - 0.5) * 0.36 - wind) * L, high = H * clamp(0.82 + 0.5 * much(u / L / 2.3 + k * 5.7, k * 1.7), 0.12, 1.15);
      // the crest leans to the side the wind last came from
      const lean = snake(u / L / 1.8 + k * 2.9, 40) * 1.6, side = d * lean > 0 ? 1 : 0.55 + 0.45 * (1 - Math.min(1, Math.abs(lean))), q = Math.abs(d), run = high / (LEE * side), t = 1 - q / (run * 1.5), y = t <= 0 ? 0 : high * (t > 0.4 ? 1 - (1 - t) * 1.2222 : t * t * 1.6667);
      if (y > best) best = y;
    }
    return best;
  };
}

/** Great heaps where the wind goes round with the year: three to five crests wind down from each top, steep by them and ever flatter to a broad foot. */
function stars(H: number, L: number, seed: number): (u: number, v: number) => number {
  const warp = fbm2(seed, { octaves: 3 }), snake = noise2(seed + 1), made = new Map<number, { x: number; y: number; high: number; arms: { way: V2; bend: number; long: number }[] }>();
  const star = (i: number, j: number) => {
    const key = (i + 4096) * 8192 + j + 4096, was = made.get(key);
    if (was) return was;
    const r = rng(hash2(seed, i, j)), many = r.int(3, 5), turn = r() * TAU, one = { x: (i + 0.5 + r.range(-0.3, 0.3)) * L, y: (j + 0.5 + r.range(-0.3, 0.3)) * L, high: H * r.range(0.45, 1), arms: Array.from({ length: many }, (_, k) => {
      const a = turn + ((k + r.range(-0.28, 0.28)) / many) * TAU;
      return { way: [cos(a), sin(a)] as V2, bend: r.range(-0.55, 0.55), long: L * r.range(0.55, 0.95) };
    }) };
    made.set(key, one);
    return one;
  };
  return (u0, v0) => {
    const u = u0 + warp(u0 / L / 0.9, v0 / L / 0.9) * L * 0.2, v = v0 + warp(v0 / L / 0.9 + 5, u0 / L / 0.9) * L * 0.2, i = Math.floor(u / L), j = Math.floor(v / L);
    let best = 0;
    for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
      const s = star(p, q), dx = u - s.x, dz = v - s.y;
      for (const { way: [ax, az], bend, long } of s.arms) {
        const along = dx * ax + dz * az, t = clamp(along / long), side = dx * az - dz * ax - bend * long * t * t - snake(along / (H * 2.2) + p * 3.1 + ax * 9, q * 5.3 + az * 9) * H * 0.55 * smooth(0, 0.25, t), over = Math.max(0, along - long), off = Math.sqrt(side * side + (along < 0 ? along * along : over * over)), top = s.high * (1 - 0.86 * t) * (1 - 0.25 * t);
        const k = 1 + (off * LEE * 0.5) / Math.max(1e-6, top), y = top / (k * k);
        if (y > best) best = y;
      }
    }
    return best;
  };
}
