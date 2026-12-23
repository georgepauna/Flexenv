// What a plant covers of a picture of itself, seen from the side: to hold two levels of it to one outline, and to one colour.
import { linearOf } from '../../src/flora/trees/wood';
import type { Mesh } from '../../src/mesh/types';
import { leafPicture } from '../../src/surface';

const FINE = 4, SHOWN = 0.4 * 255, pictures = new Map<string, Uint8Array>();
const pictureOf = (shape: string, size: number): Uint8Array => {
  let p = pictures.get(`${shape}/${size}`);
  if (!p) pictures.set(`${shape}/${size}`, (p = leafPicture(shape, { size, style: 'real' }).color));
  return p;
};
export interface Outline {
  /** So many cells a side, from the lower left on: how much of each is covered, 0 to 1. */
  n: number;
  cover: Float32Array;
  /** The mean colour of what is seen, as light, with no light falling on it. */
  color: [number, number, number];
}
/** A square `side` metres wide over the foot, in `n` by `n` cells, seen from as far off as one likes, turned by `turn`; in one season (0 spring). */
export function outlineOf(m: Mesh, side: number, turn: number, o: { n?: number; season?: number } = {}): Outline {
  const { n = 28, season = 1 } = o, w = n * FINE, near = new Float32Array(w * w).fill(-Infinity), seen = new Float32Array(w * w * 3), c = Math.cos(turn), s = Math.sin(turn), cover = new Float32Array(n * n), color: Outline['color'] = [0, 0, 0];
  for (const g of m.groups) for (const [name, b] of Object.entries(g.parts)) {
    const paint = m.paints[name], hue = paint.turns ? paint.turns[season] : paint.color, size = 128, p = paint.picture ? pictureOf(paint.picture, size) : null;
    if (!hue) continue;
    const own = linearOf(hue), idx = b.index ?? Uint32Array.from({ length: b.position.length / 3 }, (_, i) => i), P = b.position, C = b.color, U = b.uv;
    for (let t = 0; t < idx.length; t += 3) {
      const at = [0, 1, 2].map((k) => { const i = idx[t + k]; return { x: ((P[i * 3] * c + P[i * 3 + 2] * s) / side + 0.5) * w, y: (P[i * 3 + 1] / side) * w, z: -P[i * 3] * s + P[i * 3 + 2] * c, i }; }), [a, d, e] = at, area = (d.x - a.x) * (e.y - a.y) - (e.x - a.x) * (d.y - a.y);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.max(0, Math.floor(Math.min(a.y, d.y, e.y))); y < Math.min(w, Math.max(a.y, d.y, e.y) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(a.x, d.x, e.x))); x < Math.min(w, Math.max(a.x, d.x, e.x) + 1); x++) {
        const k1 = ((x + 0.5 - a.x) * (e.y - a.y) - (e.x - a.x) * (y + 0.5 - a.y)) / area, k2 = ((d.x - a.x) * (y + 0.5 - a.y) - (x + 0.5 - a.x) * (d.y - a.y)) / area, k0 = 1 - k1 - k2;
        if (k0 < 0 || k1 < 0 || k2 < 0) continue;
        const z = k0 * a.z + k1 * d.z + k2 * e.z, to = y * w + x, mix = (f: Float32Array, per: number, q: number): number => k0 * f[a.i * per + q] + k1 * f[d.i * per + q] + k2 * f[e.i * per + q];
        if (z <= near[to]) continue;
        let q = -1;
        if (p) {
          q = (Math.min(size - 1, Math.floor(mix(U, 2, 1) * size)) * size + Math.min(size - 1, Math.floor(mix(U, 2, 0) * size))) * 4;
          if (p[q + 3] < SHOWN) continue;
        }
        near[to] = z;
        for (let i = 0; i < 3; i++) seen[to * 3 + i] = own[i] * mix(C, 3, i) * (p ? ((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))(p[q + i] / 255) : 1);
      }
    }
  }
  let all = 0;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (near[y * w + x] > -Infinity) {
    (cover[Math.floor(y / FINE) * n + Math.floor(x / FINE)] += 1 / (FINE * FINE)), all++;
    for (let i = 0; i < 3; i++) color[i] += seen[(y * w + x) * 3 + i];
  }
  return { n, cover, color: color.map((v) => v / Math.max(all, 1)) as Outline['color'] };
}
/** How far two outlines are one, 0 to 1: what both cover beside what either does. */
export function alike(a: Outline, b: Outline): number {
  let both = 0, either = 0;
  for (let i = 0; i < a.cover.length; i++) (both += Math.min(a.cover[i], b.cover[i])), (either += Math.max(a.cover[i], b.cover[i]));
  return both / Math.max(either, 1e-9);
}
/** How high and how far out a level seen from afar is to the eye: its cards are as large as boughs there, and their pictures leave the corners empty. */
export function spans(m: Mesh): { high: number; wide: number } {
  let high = 0, wide = 0;
  for (const [name, b] of m.groups.flatMap((g) => Object.entries(g.parts))) {
    const { picture } = m.paints[name], n = 64, seen = picture ? pictureOf(picture, n) : null, idx = b.index ?? Uint32Array.from({ length: b.position.length / 3 }, (_, i) => i), P = b.position, U = b.uv, on = (v: number): number => Math.min(n - 1, Math.floor(v * n));
    for (let t = 0; t < idx.length; t += 3) for (let i = 0; i <= 12; i++) for (let j = 0; i + j <= 12; j++) {
      const k = [1 - (i + j) / 12, i / 12, j / 12], of = (a: Float32Array, per: number, c: number): number => k.reduce((s, w, q) => s + w * a[idx[t + q] * per + c], 0);
      if (seen && seen[(on(of(U, 2, 1)) * n + on(of(U, 2, 0))) * 4 + 3] < 100) continue;
      (high = Math.max(high, of(P, 3, 1))), (wide = Math.max(wide, Math.hypot(of(P, 3, 0), of(P, 3, 2))));
    }
  }
  return { high, wide };
}
