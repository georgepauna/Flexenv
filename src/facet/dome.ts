// The sky as flat triangles: a half ball cut into pieces of about four degrees that lie as loose as the ground's, and what closes it below.
import type { P3 } from '../geom';
import { hash, hash2 } from '../rng';
import { LOOSE, ownCorners } from './net';

/** Squares along the side of the sheet that is folded over the sky. */
const FOLDS = 36;
export interface SkyFacets {
  /** Three a vertex: the way there from the eye, a unit vector; and the way to the middle of the triangle whose first corner it is (each has one of its own). */
  at: Float32Array;
  mid: Float32Array;
  /** Two a vertex: how light and how warm that triangle is beside others. */
  tone: Uint8Array;
  index: Uint16Array;
}
/** The same sky every time. */
export function skyFacets(seed: number): SkyFacets {
  const loose = hash(seed, 'facet sky'), tones = hash(seed, 'facet sky tones'), m = FOLDS + 1, points: P3[] = [], index: number[] = [];
  // (a square folded into a pyramid and blown up to a half ball: its middle is over the eye and its rim the horizon)
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const h = hash2(loose, i, j), ei = i === 0 || i === FOLDS, ej = j === 0 || j === FOLDS;
    const u = ((i + (ei ? 0 : ((h & 0xffff) / 65536 - 0.5) * 2.4 * LOOSE)) / FOLDS) * 2 - 1, v = ((j + (ej ? 0 : ((h >>> 16) / 65536 - 0.5) * 2.4 * LOOSE)) / FOLDS) * 2 - 1;
    const x = (u + v) / 2, z = (u - v) / 2, y = Math.max(0, 1 - Math.abs(x) - Math.abs(z)), l = Math.sqrt(x * x + y * y + z * z);
    points.push([x / l, y / l, z / l]);
  }
  const far = (a: number, b: number): number => { const p = points[a], q = points[b]; return (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]); };
  for (let j = 0; j < FOLDS; j++) for (let i = 0; i < FOLDS; i++) {
    const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
    if (far(a, d) < far(b, c)) index.push(a, b, d, a, d, c);
    else index.push(a, b, c, b, d, c);
  }
  // under the horizon it goes on for a little and is shut there: one who stands high looks down on where land and air end
  const rim: number[] = [];
  for (let i = 0; i < FOLDS; i++) rim.push(i);
  for (let j = 0; j < FOLDS; j++) rim.push(j * m + FOLDS);
  for (let i = FOLDS; i > 0; i--) rim.push(FOLDS * m + i);
  for (let j = FOLDS; j > 0; j--) rim.push(j * m);
  const n = rim.length, low = points.length;
  for (const r of rim) { const p = points[r], l = Math.sqrt(p[0] * p[0] + p[2] * p[2] + 0.09); points.push([p[0] / l, -0.3 / l, p[2] / l]); }
  points.push([0, -1, 0]);
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; index.push(rim[k], low + k, rim[k1], rim[k1], low + k, low + k1, low + k, low + n, low + k1); }
  const own = ownCorners(points.length, index), at = Float32Array.from(own.from.flatMap((f) => points[f])), mid = new Float32Array(at.length), tone = new Uint8Array(own.from.length * 2);
  for (let t = 0; t < own.index.length; t += 3) {
    const sum = [0, 0, 0], v = own.index[t], h = hash2(tones, t / 3, 0);
    for (let e = 0; e < 3; e++) { const p = points[own.from[own.index[t + e]]]; for (let c = 0; c < 3; c++) sum[c] += p[c]; }
    const l = Math.sqrt(sum[0] * sum[0] + sum[1] * sum[1] + sum[2] * sum[2]);
    for (let c = 0; c < 3; c++) mid[v * 3 + c] = sum[c] / l;
    (tone[v * 2] = h & 255), (tone[v * 2 + 1] = (h >>> 8) & 255);
  }
  return { at, mid, tone, index: Uint16Array.from(own.index) };
}
