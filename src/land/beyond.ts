// The country round a place: the same bones raised on a raster four times as wide and worn first, before the place is. So the
// great valleys run on over the edge, rivers come in with the water of all the country behind them, and what one sees past
// the edge is what the place is a part of.
import { clamp, len, lerp, smooth } from '../maths';
import type { Model } from '../model';
import { fbm2, ridged2 } from '../noise';
import { hash } from '../rng';
import type { Flow } from './flow';
import type { Frame } from './raise';
import { cubic } from './raster';
import type { Land } from './types';

/** The raster it lies on: a quarter of its points a side are over the place. */
export function wideFrame(model: Model): Frame {
  const cell = Math.max(model.grid.cell, Math.max(...model.size) / 64);
  return { nx: Math.round((4 * model.size[0]) / cell) + 1, nz: Math.round((4 * model.size[1]) / cell) + 1, cell };
}
/** What is said of the country past the edge laid over the bones: the sea, or mountains. */
export function outskirts(model: Model, { nx, nz, cell }: Frame, h: Float32Array): void {
  if (model.beyond !== 'sea' && model.beyond !== 'ranges') return;
  const [w, d] = model.size, long = Math.max(w, d), seed = hash(model.seed, 'beyond'), crest = ridged2(seed, { octaves: 6, gain: 0.52 }), sway = fbm2(seed + 1, { octaves: 3 }), high = clamp(long * 0.42, 240, 1900);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = (i - (nx - 1) / 2) * cell, z = (j - (nz - 1) / 2) * cell, far = len(Math.max(0, Math.abs(x) - w / 2), Math.max(0, Math.abs(z) - d / 2)) / long;
    if (far <= 0) continue;
    const u = x / long, v = z / long, n = sway(u * 1.7, v * 1.7);
    if (model.beyond === 'sea') h[k] = lerp(h[k], Math.min(h[k], -18 - 90 * smooth(0.2, 1.2, far)), smooth(0.07, 0.42, far + n * 0.2));
    else if (h[k] > 0 || !model.waters.sea) h[k] += high * smooth(0.12, 0.95, far + n * 0.35) * (0.18 + 0.95 * crest(u * 1.25 + n * 0.3, v * 1.25));
  }
}
/** Where water comes in over the edge of a raster from a wider one, and how much: raster points, each the lowest near by, and m² of country. */
export function comesIn(wide: Frame, flow: Flow, area: Float32Array, to: Frame & { h: Float32Array; sea: Uint8Array }): [k: number, area: number][] {
  const hx = ((to.nx - 1) * to.cell) / 2, hz = ((to.nz - 1) * to.cell) / 2, X = (k: number): number => ((k % wide.nx) - (wide.nx - 1) / 2) * wide.cell, Z = (k: number): number => (((k / wide.nx) | 0) - (wide.nz - 1) / 2) * wide.cell, holds = (k: number): boolean => k >= 0 && Math.abs(X(k)) < hx && Math.abs(Z(k)) < hz, out: [number, number][] = [], least = wide.cell * wide.cell * 8;
  for (let j = 1; j < wide.nz - 1; j++) for (let i = 1; i < wide.nx - 1; i++) {
    const k = j * wide.nx + i, t = flow.to[k];
    if (area[k] < least || holds(k) || !holds(t)) continue;
    // (one that only cuts a corner is none)
    let q = t, n = 0;
    while (n < 5 && holds(q)) (q = flow.to[q]), n++;
    if (n < 5) continue;
    const ax = X(k), az = Z(k), bx = X(t), bz = Z(t), s = Math.max(Math.abs(ax) > hx ? (Math.abs(ax) - hx) / Math.abs(ax - bx) : 0, Math.abs(az) > hz ? (Math.abs(az) - hz) / Math.abs(az - bz) : 0), r = Math.ceil((1.6 * wide.cell) / to.cell);
    const u = clamp(Math.round((lerp(ax, bx, s) + hx) / to.cell), 0, to.nx - 1), v = clamp(Math.round((lerp(az, bz, s) + hz) / to.cell), 0, to.nz - 1), side = u === 0 || u === to.nx - 1;
    let best = -1;
    for (let e = -r; e <= r; e++) {
      const p = side ? u : clamp(u + e, 0, to.nx - 1), m = side ? clamp(v + e, 0, to.nz - 1) : v, c = m * to.nx + p;
      if (!to.sea[c] && (best < 0 || to.h[c] < to.h[best])) best = c;
    }
    if (best >= 0) out.push([best, area[k]]);
  }
  return out;
}

/** The raster of the country round, bent so that it meets the finished place at its edge, and holding the place itself within. */
export function meet(model: Model, wide: Frame & { h: Float32Array }, place: Frame & { h: Float32Array }): void {
  const [w, d] = model.size, { nx, nz, cell, h } = wide, at = (f: Float32Array, r: Frame, x: number, z: number): number => cubic(f, r.nx, r.nz, x / r.cell + (r.nx - 1) / 2, z / r.cell + (r.nz - 1) / 2), over = 0.4 * Math.max(w, d);
  // how much the two differ all along the edge, summed up on the way round it, so that the mean of any stretch is quickly told
  const long = 2 * (w + d), many = Math.ceil((long / cell) * 2), sum = new Float64Array(3 * many + 1), along = (x: number, z: number): number => (z <= -d / 2 ? x + w / 2 : x >= w / 2 ? w + z + d / 2 : z >= d / 2 ? w + d + w / 2 - x : 2 * w + d + d / 2 - z);
  for (let i = 0; i < 3 * many; i++) {
    const s = ((i % many) / many) * long, [x, z] = s < w ? [s - w / 2, -d / 2] : s < w + d ? [w / 2, s - w - d / 2] : s < 2 * w + d ? [w / 2 - (s - w - d), d / 2] : [-w / 2, d / 2 - (s - 2 * w - d)];
    sum[i + 1] = sum[i] + at(place.h, place, x, z) - at(h, wide, x, z);
  }
  const mean = (s: number, half: number): number => {
    const c = (s / long) * many + many, r = clamp((half / long) * many, 0.5, many / 2), a = Math.round(c - r), b = Math.round(c + r) + 1;
    return (sum[b] - sum[a]) / (b - a);
  };
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = (i - (nx - 1) / 2) * cell, z = (j - (nz - 1) / 2) * cell, ex = clamp(x, -w / 2, w / 2), ez = clamp(z, -d / 2, d / 2), far = len(x - ex, z - ez);
    if (far === 0) continue;
    // (the farther out, the wider the stretch it goes by: what is small along the edge is soon forgotten)
    if (far < over) h[k] += mean(along(ex, ez), far * 0.8) * (1 - smooth(0, over, far));
  }
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = (i - (nx - 1) / 2) * cell, z = (j - (nz - 1) / 2) * cell;
    if (Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2) h[k] = at(place.h, place, x, z);
  }
}
/**
 * How high the country is past the edge of a place, metres over the sea, with the ice on it: the coarse raster there, and right at the edge what
 * the place's own is, so that the two meet with no step. Without country round it (`void`), the height at the edge goes on.
 */
export function beyondAt(land: Land, x: number, z: number): number {
  const [w, d] = land.model.size, ex = clamp(x, -w / 2, w / 2), ez = clamp(z, -d / 2, d / 2), b = land.beyond, u = (ex + w / 2) / land.cell, v = (ez + d / 2) / land.cell, own = cubic(land.height, land.nx, land.nz, u, v) + Math.max(0, cubic(land.ice, land.nx, land.nz, u, v));
  if (!b) return own;
  const read = (px: number, pz: number): number => cubic(b.height, b.nx, b.nz, px / b.cell + (b.nx - 1) / 2, pz / b.cell + (b.nz - 1) / 2), far = len(x - ex, z - ez), near = 1 - smooth(0, 3 * b.cell, far);
  return near > 0 ? read(x, z) + (own - read(ex, ez)) * near : read(x, z);
}
