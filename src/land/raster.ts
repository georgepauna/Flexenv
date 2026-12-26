// Rasters: reading between the points of one, and the few things done to a whole one.
import { clamp } from '../maths';
import { hash2 } from '../rng';

/**
 * A raster read as a smooth surface through its points (Catmull-Rom), at a place given in points. Outside it, the edge goes on.
 * Between two points it goes no more than some decimetres over the higher or under the lower: beside a wall it would swing by a
 * tenth of the wall's height, and every table of rock would have a rim of teeth. (Asked for by the million: written out, and
 * held by `min` and `max`, as a branch taken now and then costs more than all the rest.)
 */
export function cubic(f: Float32Array, nx: number, nz: number, u: number, v: number): number {
  const i = clamp(Math.floor(u), 0, nx - 2), j = clamp(Math.floor(v), 0, nz - 2), s = clamp(u - i, 0, 1), t = clamp(v - j, 0, 1);
  const s2 = s * s, s3 = s2 * s, t2 = t * t, t3 = t2 * t;
  const a0 = -0.5 * s3 + s2 - 0.5 * s, a1 = 1.5 * s3 - 2.5 * s2 + 1, a2 = -1.5 * s3 + 2 * s2 + 0.5 * s, a3 = 0.5 * s3 - 0.5 * s2;
  const b = j * nx + i, l = i > 0 ? 1 : 0, r = i + 2 < nx ? 2 : 1, a = j > 0 ? b - nx : b, c = b + nx, d = j + 2 < nz ? c + nx : c;
  const b1 = f[b], b2 = f[b + 1], c1 = f[c], c2 = f[c + 1], p = SWING * (s - s2), q = SWING * (t - t2);
  const B = Math.max(Math.min(b1, b2) - p, Math.min(Math.max(b1, b2) + p, f[b - l] * a0 + b1 * a1 + b2 * a2 + f[b + r] * a3)), C = Math.max(Math.min(c1, c2) - p, Math.min(Math.max(c1, c2) + p, f[c - l] * a0 + c1 * a1 + c2 * a2 + f[c + r] * a3));
  const A = f[a - l] * a0 + f[a] * a1 + f[a + 1] * a2 + f[a + r] * a3, D = f[d - l] * a0 + f[d] * a1 + f[d + 1] * a2 + f[d + r] * a3;
  return Math.max(Math.min(B, C) - q, Math.min(Math.max(B, C) + q, A * (-0.5 * t3 + t2 - 0.5 * t) + B * (1.5 * t3 - 2.5 * t2 + 1) + C * (-1.5 * t3 + 2 * t2 + 0.5 * t) + D * (0.5 * t3 - 0.5 * t2)));
}
/** Four times how far, metres. */
const SWING = 2.4;
/** The same read straight between its four nearest points. */
export function linear(f: Float32Array, nx: number, nz: number, u: number, v: number): number {
  const i = clamp(Math.floor(u), 0, nx - 2), j = clamp(Math.floor(v), 0, nz - 2), s = clamp(u - i, 0, 1), t = clamp(v - j, 0, 1), k = j * nx + i;
  const a = f[k] + (f[k + 1] - f[k]) * s, b = f[k + nx] + (f[k + nx + 1] - f[k + nx]) * s;
  return a + (b - a) * t;
}
/** The same of a raster of bytes: one function for both would ask at every read which of the two it has. */
export function linear8(f: Uint8Array, nx: number, nz: number, u: number, v: number): number {
  const i = clamp(Math.floor(u), 0, nx - 2), j = clamp(Math.floor(v), 0, nz - 2), s = clamp(u - i, 0, 1), t = clamp(v - j, 0, 1), k = j * nx + i;
  const a = f[k] + (f[k + 1] - f[k]) * s, b = f[k + nx] + (f[k + nx + 1] - f[k + nx]) * s;
  return a + (b - a) * t;
}
/** Each point the mean of those within `r` points, both ways, `times` over: three is near enough a bell. */
export function blur(f: Float32Array, nx: number, nz: number, r: number, times = 2): Float32Array {
  const a = Float32Array.from(f), b = new Float32Array(f.length), sum = new Float64Array(nx), many = 2 * r + 1;
  // (what lies in reach is summed up as one goes along: a row for itself, the columns all at once, as they lie side by side)
  for (let t = 0; t < times; t++) {
    for (let j = 0, o = 0; j < nz; j++, o += nx) {
      const last = o + nx - 1;
      let s = 0;
      for (let k = -r; k <= r; k++) s += a[o + clamp(k, 0, nx - 1)];
      for (let k = o, come = o + r + 1, go = o - r; k <= last; k++, come++, go++) (b[k] = s / many), (s += a[come < last ? come : last] - a[go > o ? go : o]);
    }
    sum.fill(0);
    for (let k = -r; k <= r; k++) for (let i = 0, o = clamp(k, 0, nz - 1) * nx; i < nx; i++) sum[i] += b[o + i];
    for (let j = 0; j < nz; j++) for (let i = 0, o = j * nx, come = clamp(j + r + 1, 0, nz - 1) * nx, go = clamp(j - r, 0, nz - 1) * nx; i < nx; i++) (a[o + i] = sum[i] / many), (sum[i] += b[come + i] - b[go + i]);
  }
  return a;
}
const WAYS: number[] = [];
{
  const a = 0.9238795325112867, b = 0.3826834323650898, c = 0.7071067811865476;
  for (const [x, y] of [[1, 0], [a, b], [c, c], [b, a], [0, 1], [-b, a], [-c, c], [-a, b], [-1, 0], [-a, -b], [-c, -c], [-b, -a], [0, -1], [b, -a], [c, -c], [a, -b]]) WAYS.push(x, y);
}
/** Rolling noise over a whole raster, about -1 to 1: the first swells `long` metres from one to the next, each octave half as long and `gain` as strong, none finer than the raster can hold. Far cheaper than asking a noise for every point. */
export function grain(seed: number, { nx, nz, cell }: { nx: number; nz: number; cell: number }, long: number, gain: number): Float32Array {
  const out = new Float32Array(nx * nz), hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2;
  let total = 0, high = 1;
  for (let o = 0, l = long; o < 8 && (o === 0 || l > 2 * cell); o++, l /= 2.03, high *= gain) {
    const s = seed + o * 7919, off = 17.13 * (o + 1);
    total += high;
    for (let j = 0, k = 0; j < nz; j++) {
      const y = (j * cell - hz) / l - off, m = Math.floor(y), v = y - m, t = v * v * v * (v * (v * 6 - 15) + 10);
      let last = NaN, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0, dx = 0, dy = 0;
      for (let i = 0; i < nx; i++, k++) {
        const x = (i * cell - hx) / l + off, n = Math.floor(x), u = x - n;
        if (n !== last) {
          const a = (hash2(s, n, m) & 15) * 2, b = (hash2(s, n + 1, m) & 15) * 2, c = (hash2(s, n, m + 1) & 15) * 2, d = (hash2(s, n + 1, m + 1) & 15) * 2;
          (ax = WAYS[a]), (ay = WAYS[a + 1] * v), (bx = WAYS[b]), (by = WAYS[b + 1] * v), (cx = WAYS[c]), (cy = WAYS[c + 1] * (v - 1)), (dx = WAYS[d]), (dy = WAYS[d + 1] * (v - 1)), (last = n);
        }
        const p = ax * u + ay, q = cx * u + cy, w = u * u * u * (u * (u * 6 - 15) + 10), e = p + (bx * (u - 1) + by - p) * w, f = q + (dx * (u - 1) + dy - q) * w;
        out[k] += (e + (f - e) * t) * 1.5 * high;
      }
    }
  }
  for (let k = 0; k < out.length; k++) out[k] /= total;
  return out;
}
