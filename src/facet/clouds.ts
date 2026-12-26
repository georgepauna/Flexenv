// A heap of cloud as flat triangles: heads one over and beside another on a level foot, under one skin.
import type { P3 } from '../geom';
import { clamp, lerp } from '../maths';
import { ball, cross, unit } from '../mesh/build';
import { hash, hash2, rng, roll2 } from '../rng';
import { ownCorners } from './net';

/** How many heaps there are that are not alike. */
export const HEAPS = 6;
export interface CloudFacets {
  /** Three a vertex: where it is, about 1 out from its middle and its foot at 0; and of the triangle whose first corner it is the middle, and the way it faces. */
  at: Float32Array;
  mid: Float32Array;
  way: Float32Array;
  /** One a vertex: how light that triangle is beside others. */
  tone: Uint8Array;
  index: Uint16Array;
}
/** `cuts` 2 for one near by, 1 for one far off. */
export function cloudFacets(which: number, cuts: number): CloudFacets {
  const seed = hash(which, 'facet cloud'), r = rng(seed), heads: { at: P3; r: number }[] = [];
  // (a long one is drawn out along x; its highest head stands somewhere about the middle)
  const top = r.range(-0.3, 0.3), tall = r.range(0.34, 0.6);
  for (let i = 0; i < 9; i++) {
    const x = lerp(-0.8, 0.8, (i + r()) / 9), off = Math.abs(x - top), big = lerp(0.36, 0.13, clamp(off * 1.1)) * r.range(0.8, 1.2), z = r.range(-0.2, 0.2) * (1 - off * 0.7);
    heads.push({ at: [x, big * 0.35, z], r: big });
  }
  for (let i = 0; i < 4; i++) {
    const x = top + r.range(-0.24, 0.24), y = tall * r.range(0.55, 1), z = r.range(-0.12, 0.12), big = r.range(0.14, 0.24);
    heads.push({ at: [x, y, z], r: big });
  }
  const { ways, faces } = ball(cuts), from: P3 = [top * 0.6, 0.12, 0], loose = cuts > 1 ? 0.13 : 0.2;
  const points = ways.map((v, i): P3 => {
    const w = unit([(v[0] + (roll2(seed, i, 1) - 0.5) * loose) * 1.7, v[1] + (roll2(seed, i, 2) - 0.5) * loose, v[2] + (roll2(seed, i, 3) - 0.5) * loose]);
    // as far that way as the last of the heads it goes through
    let far = 0.16;
    for (const h of heads) {
      const d = [h.at[0] - from[0], h.at[1] - from[1], h.at[2] - from[2]], along = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], left = h.r * h.r - (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - along * along);
      if (left > 0) far = Math.max(far, along + Math.sqrt(left));
    }
    far *= 0.94 + 0.12 * roll2(seed, i, 4);
    const y = from[1] + w[1] * far;
    return [from[0] + w[0] * far, y < 0 ? y * 0.15 : y, from[2] + w[2] * far];
  });
  const own = ownCorners(points.length, faces.flat()), at = Float32Array.from(own.from.flatMap((f) => points[f])), mid = new Float32Array(at.length), way = new Float32Array(at.length), tone = new Uint8Array(own.from.length);
  for (let t = 0; t < own.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((e) => points[own.from[own.index[t + e]]]), n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])), v = own.index[t];
    for (let e = 0; e < 3; e++) (mid[v * 3 + e] = (a[e] + b[e] + c[e]) / 3), (way[v * 3 + e] = n[e]);
    tone[v] = hash2(seed, t / 3, 9) & 255;
  }
  return { at, mid, way, tone, index: Uint16Array.from(own.index) };
}
