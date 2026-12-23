// What a plant covers of a picture of itself, seen from the side: to hold two levels of it to one outline, and to one colour.
import { linearOf } from '../../src/flora/trees/wood';
import type { Plant } from '../../src/flora/types';
import type { Ring, Solid } from '../../src/geom';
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
const WAYS = 48, turnOf = (q: number): [number, number] => { const a = ((q + 0.37) / WAYS) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; };
/** How far out from a place what is drawn there goes on, so many ways round and at a height: from its middle to the first air a hand wide. Of the parts named alone. */
function girthAt(m: Mesh, parts: readonly string[], y: number, [cx, cz]: readonly [number, number]): number[] {
  const met: [far: number, step: number][][] = Array.from({ length: WAYS }, () => []);
  for (const [name, b] of m.groups.flatMap((g) => Object.entries(g.parts))) {
    if (!parts.includes(name)) continue;
    const P = b.position, idx = b.index ?? Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
    for (let t = 0; t < idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => { const i = idx[t + k] * 3; return [P[i] - cx, P[i + 1] - y, P[i + 2] - cz]; }), cut = v.flatMap((a, k) => { const d = v[(k + 1) % 3], s = a[1] / (a[1] - d[1]); return a[1] > 0 !== d[1] > 0 ? [[a[0] + (d[0] - a[0]) * s, a[2] + (d[2] - a[2]) * s]] : []; });
      if (cut.length < 2) continue;
      const [[ax, az], [bx, bz]] = cut, [o, p, q] = v, nx = (p[1] - o[1]) * (q[2] - o[2]) - (p[2] - o[2]) * (q[1] - o[1]), nz = (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
      for (let w = 0; w < WAYS; w++) {
        const [x, z] = turnOf(w), sa = ax * z - az * x, sb = bx * z - bz * x, u = sa / (sa - sb), far = (ax + (bx - ax) * u) * x + (az + (bz - az) * u) * z;
        if (sa > 0 !== sb > 0 && far > 0) met[w].push([far, nx * x + nz * z > 0 ? -1 : 1]);
      }
    }
  }
  return met.map((h) => {
    h.sort((a, b) => a[0] - b[0]);
    let within = -h.reduce((s, x) => s + x[1], 0), far = 0;
    for (const [d, step] of h) { if (within <= 0 && d > far + 0.12) break; (within += step), (far = d); }
    return far;
  });
}
/** The same of what stops a body there. */
function stopsAt(solids: readonly Solid[], y: number, [cx, cz]: readonly [number, number]): number[] {
  const within = (s: Solid, x: number, z: number): boolean => {
    if (s.shape === 'prism') return y <= s.y && y >= s.y - s.thick && inRing(s.outline[0][0], x, z);
    const X = x - s.at[0], Z = z - s.at[2];
    if (s.shape === 'cylinder') return y >= s.at[1] && y <= s.at[1] + s.height && X * X + Z * Z <= s.radius * s.radius;
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    return y >= s.at[1] && y <= s.at[1] + s.size[1] && Math.abs(X * c - Z * n) <= s.size[0] / 2 && Math.abs(X * n + Z * c) <= s.size[2] / 2;
  };
  return Array.from({ length: WAYS }, (_, w) => { const [x, z] = turnOf(w); let far = 0; while (solids.some((s) => within(s, cx + x * (far + 0.01), cz + z * (far + 0.01)))) far += 0.01; return far; });
}
const inRing = (r: Ring, x: number, z: number): boolean => r.reduce((on, a, i) => { const b = r[(i + r.length - 1) % r.length]; return a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !on : on; }, false);
/** How far from there a body so wide comes to stand on each of the ways, when it walks in on what goes out so far. */
const comesTo = (far: readonly number[], body = 0.3): number[] => far.map((_, i) => far.reduce((most, l, k) => { const a = ((k - i) / far.length) * Math.PI * 2, aside = l * Math.sin(a), on = l * Math.cos(a); return l && Math.abs(aside) < body ? Math.max(most, on + Math.sqrt(body * body - aside * aside)) : most; }, 0));
/** Where a body is stopped by a trunk, mean of all ways, and how much farther out (or in, below 0) it stands of what is drawn there, between its ankles and its head. */
export function heldOff(p: Plant, m: Mesh, parts: readonly string[] = ['bark', 'stalk', 'coat', 'wood', 'flesh', 'earth']): { stop: number; off: number } {
  const post = p.solids.find((s) => s.shape !== 'box')!, at = post.shape === 'cylinder' ? ([post.at[0], post.at[2]] as const) : ([0, 0] as const), high = [0.5, 1, 1.5].filter((y) => y < p.height * 0.6), ys = high.length ? high : [p.height / 2];
  const all = (of: (y: number) => number[]): number => ((a) => comesTo(a[0].map((_, i) => Math.max(...a.map((r) => r[i])))).reduce((s, x) => s + x, 0) / a[0].length - 0.3)(ys.map(of));
  const stop = all((y) => stopsAt(p.solids, y, at));
  return { stop, off: all((y) => girthAt(m, parts, y, at)) - stop };
}
