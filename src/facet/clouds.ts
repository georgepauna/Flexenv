// A heap of cloud as a mesh of loose triangles: heads one over and beside another on a level foot, under one skin.
import type { P3 } from '../geom';
import { clamp, lerp } from '../maths';
import { ball, cross, unit } from '../mesh/build';
import { hash, rng, roll2 } from '../rng';

/** How many heaps there are that are not alike. */
export const HEAPS = 6;
export interface CloudFacets {
  /** Three a vertex: where it is, about 1 out from its middle and its foot at 0; and the way it faces between all its triangles. */
  at: Float32Array;
  way: Float32Array;
  index: Uint16Array;
}
/** `cuts` 3 for one near by, 2 for one far off. */
export function cloudFacets(which: number, cuts: number): CloudFacets {
  const seed = hash(which, 'facet cloud'), r = rng(seed), heads: { at: P3; r: number }[] = [];
  // (a long one is drawn out along x; its highest head stands somewhere about the middle)
  const top = r.range(-0.3, 0.3), tall = r.range(0.42, 0.78);
  for (let i = 0; i < 9; i++) {
    const x = lerp(-0.8, 0.8, (i + r()) / 9), off = Math.abs(x - top), big = lerp(0.36, 0.13, clamp(off * 1.1)) * r.range(0.8, 1.2), z = r.range(-0.2, 0.2) * (1 - off * 0.7);
    heads.push({ at: [x, big * 0.35, z], r: big });
  }
  for (let i = 0; i < 6; i++) {
    const up = r.range(0.45, 1), x = top + r.range(-0.4, 0.4) * (1.25 - up), y = tall * up, z = r.range(-0.14, 0.14), big = r.range(0.13, 0.23);
    heads.push({ at: [x, y, z], r: big });
  }
  const { ways, faces } = ball(cuts), n = ways.length, from: P3 = [top * 0.6, 0.12, 0], far: number[] = [], beside = new Array<number>(n).fill(0), many = new Array<number>(n).fill(0);
  const way = ways.map((v, i): P3 => {
    const w = unit([(v[0] + (roll2(seed, i, 1) - 0.5) * 0.13) * 1.7, v[1] + (roll2(seed, i, 2) - 0.5) * 0.13, v[2] + (roll2(seed, i, 3) - 0.5) * 0.13]);
    // as far that way as the last of the heads it goes through
    let out = 0.16;
    for (const h of heads) {
      const d = [h.at[0] - from[0], h.at[1] - from[1], h.at[2] - from[2]], along = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], left = h.r * h.r - (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - along * along);
      if (left > 0) out = Math.max(out, along + Math.sqrt(left));
    }
    far.push(out);
    return w;
  });
  // (from one head to the next it goes over a saddle, and not down to where they meet)
  for (const f of faces) for (let e = 0; e < 3; e++) { const p = f[e], q = f[(e + 1) % 3]; (beside[p] += far[q]), (beside[q] += far[p]), many[p]++, many[q]++; }
  const points = way.map((w, i): P3 => {
    const l = lerp(far[i], beside[i] / many[i], 0.3) * (0.97 + 0.06 * roll2(seed, i, 4)), y = from[1] + w[1] * l;
    return [from[0] + w[0] * l, y < 0 ? y * 0.15 : y, from[2] + w[2] * l];
  });
  const faced = points.map((): P3 => [0, 0, 0]);
  for (const f of faces) {
    const [a, b, c] = f.map((v) => points[v]), up = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    for (const v of f) for (let e = 0; e < 3; e++) faced[v][e] += up[e];
  }
  return { at: Float32Array.from(points.flat()), way: Float32Array.from(faced.flatMap((v) => unit(v))), index: Uint16Array.from(faces.flat()) };
}
