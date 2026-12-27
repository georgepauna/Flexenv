// Two things no lamp of an engine does, as plain numbers for every renderer: the shade of whole hills as far as one sees, and how the
// look and the moment set the light. Then what of the sky's light a thing takes for white.
import type { P3, V2 } from '../geom';
import type { Land } from '../land';
import { cubic } from '../land/raster';
import type { Look } from '../look';
import { clamp, len, smooth } from '../maths';
import type { Now } from '../sky';
import { lightOf, lumen } from '../sky/tint';

/** Points a side of the sweep of hills. */
export const SWEEP = 256;
/** How much of its colour the sky's light loses on what it falls on. */
const PALE = 0.35;
/** The light from the sky as things take it. (An eye, and a photograph's white, take some of the blue of what the sky lights for white: with all of it shade is slate and not shade.) */
export function paled(above: P3): P3 {
  const white = lumen(above);
  return [above[0] + (white - above[0]) * PALE, above[1] + (white - above[1]) * PALE, above[2] + (white - above[2]) * PALE];
}

/** How high the land stands on a lattice of `SWEEP` a side, the place with as much again round it, for hills outside throw their shade in: metres between two points, and metres from side to side less one of those. */
export function hillsOf(land: Land): { high: Float32Array; wide: number; long: number } {
  const { model, beyond: b, height, ice, nx, nz, cell } = land, [w, d] = model.size, long = Math.max(w, d) * (b ? 1.6 : 1), wide = long / (SWEEP - 1), high = new Float32Array(SWEEP * SWEEP);
  for (let j = 0, k = 0; j < SWEEP; j++) for (let i = 0; i < SWEEP; i++, k++) {
    const x = i * wide - long / 2, z = j * wide - long / 2;
    if (Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2) high[k] = cubic(height, nx, nz, (x + w / 2) / cell, (z + d / 2) / cell) + Math.max(0, cubic(ice, nx, nz, (x + w / 2) / cell, (z + d / 2) / cell));
    else high[k] = b ? cubic(b.height, b.nx, b.nz, x / b.cell + (b.nx - 1) / 2, z / b.cell + (b.nz - 1) / 2) : -1e4;
  }
  return { high, wide, long };
}
/** How far the light may go on before the hills are swept anew, as a share of the length of shadows: whether it has gone farther. (As the sun sinks shadows grow the faster: what counts is how far their ends have gone.) */
export function hasMoved(last: P3, to: P3): boolean {
  const by = 0.012 * Math.max(0.02, to[1]) * (to[1] > 0 ? 1 : 100);
  return Math.abs(last[0] - to[0]) >= by || Math.abs(last[1] - to[1]) >= by || Math.abs(last[2] - to[2]) >= by;
}
/** Fills `out` with two numbers a point: how high the shade stands, metres over the sea, and over how many metres its edge is soft. `to` is the way to the light. */
export function shadeOfHills(h: Float32Array, nx: number, nz: number, cell: number, to: P3, out: Float32Array): void {
  const flat = len(to[0], to[2]), low = to[1] / Math.max(flat, 1e-4), NONE = -1e5;
  if (flat < 0.02 || low <= 0) {
    for (let k = 0; k < nx * nz; k++) (out[k * 2] = to[1] <= 0 && flat >= 0.02 ? 1e5 : NONE), (out[k * 2 + 1] = 1);
    return;
  }
  // a row at a time away from the light, each from the one before it, askew by as much as the light goes sideways meanwhile
  const along = Math.abs(to[0]) >= Math.abs(to[2]), n = along ? nx : nz, m = along ? nz : nx, a = along ? 1 : nx, b = along ? nx : 1, main = along ? to[0] : to[2], side = along ? to[2] : to[0], from = main > 0 ? n - 1 : 0, step = main > 0 ? -1 : 1, slip = side / Math.abs(main), far = cell * Math.sqrt(1 + slip * slip), falls = low * far, soft = 0.009 * far;
  for (let q = 0; q < n; q++) {
    const i = from + q * step;
    for (let j = 0; j < m; j++) {
      const k = i * a + j * b;
      (out[k * 2] = NONE), (out[k * 2 + 1] = 1);
      if (!q) continue;
      const v = j + slip, c = Math.min(m - 2, Math.max(0, Math.floor(v))), t = Math.min(1, Math.max(0, v - c)), was = (i - step) * a, e = was + c * b, f = e + b, over = h[e] + (h[f] - h[e]) * t, shade = out[e * 2] + (out[f * 2] - out[e * 2]) * t;
      if (v < 0 || v > m - 1) continue;
      // (the edge begins sharp at each crest and is the softer the farther it has come)
      if (over > shade) (out[k * 2] = over - falls), (out[k * 2 + 1] = 1 + soft);
      else (out[k * 2] = shade - falls), (out[k * 2 + 1] = out[e * 2 + 1] + (out[f * 2 + 1] - out[e * 2 + 1]) * t + soft);
    }
  }
}

/** How a look takes light, by the names its shaders have for it. `shade`: 0 real, 1 soft, 2 in steps; how many; how soft their edge; hatching. `tint`: what shade is mixed with. `grade`: saturation, contrast, warmth, haze. */
export interface LookTold {
  shade: number[];
  tint: P3;
  grade: number[];
  poster: number;
  line: P3;
}
export const lookTold = (l: Look): LookTold => ({ shade: [l.shade === 'real' ? 0 : l.shade === 'soft' ? 1 : 2, l.bands, l.edge, l.hatch], tint: lightOf(l.shadow), grade: [l.saturation, l.contrast, l.warm, l.haze], poster: l.poster, line: lightOf(l.lineColor) });
/** Of a look and a moment: how much shade is mixed with its tint, and how much lighter it is kept. `floor` is how low the land goes, or the sea. */
export function shadeTold(l: Pick<Look, 'shadowed' | 'fill'>, { light: d, lying: y, state }: Now, floor: number): [tinted: number, fill: number] {
  // (a painter's shade is blue beside the light of a sun; under a shut sky all is shade, and snow would be blue under grey)
  const sunny = lumen(d.sun) / (lumen(d.sun) + lumen(d.above) + 1e-6);
  // (a look that keeps its shade light keeps all light under a shut sky, for all is shade there: and where the land is white too, nothing would be left to tell a tree from it)
  const white = smooth(0, 0.1, y.snow) * (1 - smooth(0, 300, y.line - floor));
  return [l.shadowed * (0.3 + 0.7 * smooth(0.03, 0.4, sunny)), l.fill * (1 - 0.65 * smooth(0.42, 1, state.weather.cloud) * white)];
}
/** How much frost there is, and how strongly the sun of a moment takes it from what it shines on squarely: not at night, and little under a shut sky. */
export const frostTold = ({ light: l, state: s }: Now): V2 => [clamp(s.frost ?? 0), smooth(0.02, 0.12, l.to[1]) * smooth(0.05, 0.4, lumen(l.sun)) * (1 - 0.85 * smooth(0.3, 0.9, s.weather.cloud))];
