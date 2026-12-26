// What comes down where a river falls, as big flat triangles, and what leaps up at its foot. Its triangles stand still: the light and the dark
// of them run down it as fast as water falls.
import type { P3 } from '../geom';
import { streamsOf } from '../land/sample';
import type { Land } from '../land/types';
import { fallsOf, stepsOn, strandsOf, type Step } from '../mesh/water';
import { hash, hash2, rng } from '../rng';

/** Every triangle has three corners that are no other's. */
export interface FallFacets {
  /** Three a vertex: where it is; the middle of its triangle; and the way that faces, or for a splash the way it leaps, m/s. */
  at: Float32Array;
  mid: Float32Array;
  way: Float32Array;
  /** Two a vertex: seconds that the water has been falling when it is there; or for a splash how many a leap takes, and how much of one it is ahead of others, 0 to 1. */
  down: Float32Array;
  /** Two a vertex: how light it is beside others, and 1 for a splash. */
  tone: Uint8Array;
  /** Six a fall: its first vertex and how many are its own, the middle of it and how far round that it reaches. */
  each: number[];
}
export function fallFacets(land: Land): FallFacets {
  const at: number[] = [], mid: number[] = [], way: number[] = [], down: number[] = [], tone: number[] = [], each: number[] = [], seed = hash(land.model.seed, 'facet falls');
  const put = (p: P3[], m: P3, w: P3, d: number, e: number, light: number, leaps: number): void => {
    for (const q of p) at.push(...q), mid.push(...m), way.push(...w), down.push(d, e), tone.push(light, leaps);
  };
  let n = 0;
  for (const s of streamsOf(land)) for (const f of fallsOf(s.river)) {
    const drop = f.top - f.foot, wide = s.half[f.at] * 2, cols = Math.min(14, Math.max(2, Math.ceil(wide / 1.2))), rows = Math.min(24, Math.max(2, Math.ceil(drop / 1.4))), { way: w, v, half, strands } = strandsOf(land, s, f, cols), first = at.length / 3, r = rng(hash2(seed, n++, 0));
    // (loose in its own sheet, and a hand before the rock, which is as uneven as this)
    const points = strands.map(({ x, z, path }) => stepsOn(path, rows).map((p: Step, q): P3 => {
      const side = (r() - 0.5) * 0.55 * (wide / cols), on = q > 0 && q < rows ? (r() - 0.5) * 0.55 * (path[path.length - 1][0] + drop) / rows : 0, out = p.e + (p.out / p.long) * on + 0.2 + 0.25 * r();
      return [x + w[0] * out - w[1] * side, p.y + (p.up / p.long) * on + (q ? 0.1 : 0.04), z + w[1] * out + w[0] * side];
    }));
    for (let c = 0; c < cols; c++) for (let q = 0; q < rows; q++) {
      const a = points[c][q], b = points[c + 1][q], d = points[c][q + 1], e = points[c + 1][q + 1];
      for (const [i, j, k] of r() < 0.5 ? [[a, b, d], [d, b, e]] : [[a, b, e], [a, e, d]]) {
        const m: P3 = [(i[0] + j[0] + k[0]) / 3, (i[1] + j[1] + k[1]) / 3, (i[2] + j[2] + k[2]) / 3], ux = j[0] - i[0], uy = j[1] - i[1], uz = j[2] - i[2], vx = k[0] - i[0], vy = k[1] - i[1], vz = k[2] - i[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, turn = nx * w[0] + nz * w[1] + ny < 0 ? -l : l;
        put([i, j, k], m, [nx / turn, ny / turn, nz / turn], Math.sqrt(Math.max(0, f.top - m[1]) / 4.905), 0, (r() * 256) | 0, 0);
      }
    }
    // what leaps up where it comes down
    const hard = Math.min(1, drop / 9), many = drop > 1 ? Math.min(160, Math.max(8, Math.round(wide * (3 + 5 * hard)))) : 0;
    for (let q = 0; q < many; q++) {
      const u = r() * 2 - 1, k = Math.min(cols, Math.round(((u + 1) / 2) * cols)), end = strands[k].path[strands[k].path.length - 1][0] + 0.3, x = s.x[f.at] - w[1] * half * u + w[0] * end, z = s.z[f.at] + w[0] * half * u + w[1] * end;
      const high = 0.8 + (1.2 + 3.4 * hard) * r(), size = (0.1 + 0.22 * r()) * (1 + 1.6 * hard), p: P3 = [x, f.foot, z], sx = r() - 0.5, sy = r() - 0.5, out = 0.4 + v * 0.35 * r(), aside = (r() - 0.5) * 2.4;
      put([[x - w[1] * size, f.foot + sx * size, z + w[0] * size], [x + w[1] * size * 0.8, f.foot + sy * size, z - w[0] * size * 0.8], [x + w[0] * sx * size, f.foot + size * 1.5, z + w[1] * sx * size]], p, [w[0] * out - w[1] * aside, high, w[1] * out + w[0] * aside], high / 4.905, r(), (128 + r() * 128) | 0, 1);
    }
    let far = 0;
    const m = [s.x[f.at], (f.top + f.foot) / 2, s.z[f.at]];
    for (let q = first * 3; q < at.length; q += 3) far = Math.max(far, (at[q] - m[0]) * (at[q] - m[0]) + (at[q + 1] - m[1]) * (at[q + 1] - m[1]) + (at[q + 2] - m[2]) * (at[q + 2] - m[2]));
    each.push(first, at.length / 3 - first, m[0], m[1], m[2], Math.sqrt(far) + 2);
  }
  return { at: Float32Array.from(at), mid: Float32Array.from(mid), way: Float32Array.from(way), down: Float32Array.from(down), tone: Uint8Array.from(tone), each };
}
