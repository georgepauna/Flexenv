// The skin of a field as triangles. A lattice of samples; a corner to each cell the skin goes through, put where the planes
// that cross the cell's edges meet, so that a broken edge stays an edge; a square to each edge of the lattice it crosses. Such a
// skin is that of the samples taken as cubes, and it is shut and simple wherever no two cubes touch by an edge or a
// corner alone: where they would, one more is filled in.
import type { P3 } from '../geom';
import type { Field } from './field';

export interface Skin {
  /** Three numbers a corner. */
  at: Float64Array;
  /** Three corners a triangle, anticlockwise from outside. */
  tri: Uint32Array;
  /** The field between the samples, as near as they tell it: quick, and good enough to see how shut in a place is. */
  near?: Field;
}
// Which of the 256 ways eight samples can be in or out have two of them touch by an edge or a corner alone, and which to fill then.
const FILL = Int8Array.from({ length: 256 }, (_, m) => {
  for (const [a, b] of [[1, 2], [1, 4], [2, 4]]) for (let i = 0; i < 8; i++) if (!(i & a) && !(i & b)) {
    const on = (k: number): number => (m >> k) & 1, p = on(i), q = on(i | a), r = on(i | b), s = on(i | a | b);
    if (p && s && !q && !r) return i | a;
    if (q && r && !p && !s) return i;
  }
  for (let i = 0; i < 4; i++) {
    const o = 7 - i;
    if (m === ((1 << i) | (1 << o))) return i ^ 1;
    if ((m ^ 255) === ((1 << i) | (1 << o))) return i;
  }
  return -1;
});

/**
 * `low` and `high` are the corners of the box to look in, which must hold the whole of the shape; `cell` the size of a cell
 * each way. `slack` is how many metres the field may say too much by: what is farther than that from the skin is not looked at closely.
 */
export function skinOf(d: Field, low: P3, high: P3, cell: P3, slack: number): Skin {
  const n = [0, 1, 2].map((k) => Math.max(2, Math.ceil((high[k] - low[k]) / cell[k])) + 3), [nx, ny, nz] = n, c = [0, 1, 2].map((k) => (high[k] - low[k]) / (n[k] - 3)), [cx, cy, cz] = c, ox = low[0] - cx, oy = low[1] - cy, oz = low[2] - cz, sy = nx, sz = nx * ny, v = new Float32Array(nx * ny * nz).fill(1);
  // cubes of samples at a time, each asked for at its middle and parted in eight only if the skin may go through it
  const cube = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
  const fill = (i: number, j: number, k: number, w: number): void => {
    if (i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return;
    const m = (w - 1) / 2, mid = d(ox + (i + m) * cx, oy + (j + m) * cy, oz + (k + m) * cz), h = w >> 1;
    if (Math.abs(mid) <= cube * (w - 1) + slack && w > 2) {
      for (let q = 0; q < 8; q++) fill(i + (q & 1) * h, j + ((q >> 1) & 1) * h, k + (q >> 2) * h, h);
      return;
    }
    const near = Math.abs(mid) <= cube + slack && w === 2, i1 = Math.min(i + w, nx - 1), j1 = Math.min(j + w, ny - 1), k1 = Math.min(k + w, nz - 1);
    for (let r = k; r < k1; r++) for (let q = j; q < j1; q++) for (let p = i, o = i + q * sy + r * sz; p < i1; p++, o++) v[o] = near ? d(ox + p * cx, oy + q * cy, oz + r * cz) : mid;
  };
  for (let k = 1; k < nz - 1; k += 8) for (let j = 1; j < ny - 1; j += 8) for (let i = 1; i < nx - 1; i += 8) fill(i, j, k, 8);
  const maskAt = (o: number): number => (v[o] < 0 ? 1 : 0) | (v[o + 1] < 0 ? 2 : 0) | (v[o + sy] < 0 ? 4 : 0) | (v[o + sy + 1] < 0 ? 8 : 0) | (v[o + sz] < 0 ? 16 : 0) | (v[o + sz + 1] < 0 ? 32 : 0) | (v[o + sz + sy] < 0 ? 64 : 0) | (v[o + sz + sy + 1] < 0 ? 128 : 0);
  const id = new Int32Array(v.length).fill(-1), cells: number[] = [];
  for (let again = true; again; ) {
    (again = false), (cells.length = 0);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0, o = j * sy + k * sz, m = 0; i < nx - 1; i++, o++) {
      // (the four samples on one side of a cell are the next one's on the other)
      m = i ? ((m >> 1) & 85) | (v[o + 1] < 0 ? 2 : 0) | (v[o + sy + 1] < 0 ? 8 : 0) | (v[o + sz + 1] < 0 ? 32 : 0) | (v[o + sz + sy + 1] < 0 ? 128 : 0) : maskAt(o);
      if (m === 0 || m === 255) continue;
      const f = FILL[m];
      if (f < 0) cells.push(o);
      else (m |= 1 << f), (v[o + (f & 1) + (f & 2 ? sy : 0) + (f & 4 ? sz : 0)] = -1e-6), (again = true);
    }
  }
  cells.forEach((o, q) => (id[o] = q));
  // the planes that cross each cell's edges, summed: six numbers of the square part, three of the right side, the middle of where they cross and how many
  const N = cells.length, A = new Float64Array(N * 16), quads: number[] = [];
  const step = [1, sy, sz], eps = Math.min(cx, cy, cz) * 0.12, half = eps * 3;
  for (let q = 0; q < N; q++) {
    const o = cells[q], i = o % nx, j = ((o / nx) | 0) % ny, k = (o / sz) | 0;
    for (let a = 0; a < 3; a++) {
      const e = o + step[a], in0 = v[o] < 0;
      if (in0 === v[e] < 0) continue;
      const s1 = step[(a + 1) % 3], s2 = step[(a + 2) % 3];
      const t = v[o] / (v[o] - v[e]), x = ox + (i + (a === 0 ? t : 0)) * cx, y = oy + (j + (a === 1 ? t : 0)) * cy, z = oz + (k + (a === 2 ? t : 0)) * cz, g = d(x, y, z);
      let gx = d(x + eps, y, z) - g, gy = d(x, y + eps, z) - g, gz = d(x, y, z + eps) - g;
      const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      (gx /= l), (gy /= l), (gz /= l);
      // (the plane there, moved to where the field comes to nothing, if that is by the edge and not past a joint)
      const w = gx * x + gy * y + gz * z - Math.max(-half, Math.min(half, (g * eps) / l));
      const c0 = id[o], c1 = id[o - s1], c2 = id[o - s1 - s2], c3 = id[o - s2];
      for (let h = 0; h < 4; h++) {
        const b = (h === 0 ? c0 : h === 1 ? c1 : h === 2 ? c2 : c3) * 16;
        (A[b] += gx * gx), (A[b + 1] += gx * gy), (A[b + 2] += gx * gz), (A[b + 3] += gy * gy), (A[b + 4] += gy * gz), (A[b + 5] += gz * gz), (A[b + 6] += gx * w), (A[b + 7] += gy * w), (A[b + 8] += gz * w), (A[b + 9] += x), (A[b + 10] += y), (A[b + 11] += z), (A[b + 12] += 1), (A[b + 13] += gx), (A[b + 14] += gy), (A[b + 15] += gz);
      }
      in0 ? quads.push(c0, c1, c2, c3) : quads.push(c0, c3, c2, c1);
    }
  }
  const at = new Float64Array(N * 3), S = new Float64Array(3), sharp = new Float64Array(N);
  for (let q = 0; q < N; q++) {
    const b = q * 16, m = A[b + 12], mx = A[b + 9] / m, my = A[b + 10] / m, mz = A[b + 11] / m, soft = 0.04 * m;
    // (drawn a little to the middle of the crossings, or a flat place would leave the corner free to slide)
    solve(A[b] + soft, A[b + 1], A[b + 2], A[b + 3] + soft, A[b + 4], A[b + 5] + soft, A[b + 6] - A[b] * mx - A[b + 1] * my - A[b + 2] * mz, A[b + 7] - A[b + 1] * mx - A[b + 3] * my - A[b + 4] * mz, A[b + 8] - A[b + 2] * mx - A[b + 4] * my - A[b + 5] * mz, S);
    sharp[q] = 1 - Math.sqrt(A[b + 13] * A[b + 13] + A[b + 14] * A[b + 14] + A[b + 15] * A[b + 15]) / m;
    const o = cells[q], x0 = ox + (o % nx) * cx, y0 = oy + (((o / nx) | 0) % ny) * cy, z0 = oz + ((o / sz) | 0) * cz, in3 = (p: number, lo: number, w: number): number => Math.min(lo + w * 0.98, Math.max(lo + w * 0.02, p));
    (at[q * 3] = in3(mx + S[0], x0, cx)), (at[q * 3 + 1] = in3(my + S[1], y0, cy)), (at[q * 3 + 2] = in3(mz + S[2], z0, cz));
  }
  // each square is parted from edge to edge of the stone, where two of its corners lie on one, or else the short way
  const tri = new Uint32Array((quads.length / 4) * 6), far = (a: number, b: number): number => {
    const x = at[a * 3] - at[b * 3], y = at[a * 3 + 1] - at[b * 3 + 1], z = at[a * 3 + 2] - at[b * 3 + 2];
    return x * x + y * y + z * z;
  };
  for (let q = 0, t = 0; q < quads.length; q += 4, t += 6) {
    const a = quads[q], b = quads[q + 1], e = quads[q + 2], f = quads[q + 3], u = sharp[a] + sharp[e] - sharp[b] - sharp[f], first = Math.abs(u) > 0.06 ? u > 0 : far(a, e) <= far(b, f);
    (tri[t] = a), (tri[t + 1] = b), (tri[t + 2] = first ? e : f), (tri[t + 3] = first ? a : b), (tri[t + 4] = e), (tri[t + 5] = f);
  }
  const near: Field = (x, y, z) => {
    const a = Math.min(nx - 1.001, Math.max(0, (x - ox) / cx)), b = Math.min(ny - 1.001, Math.max(0, (y - oy) / cy)), e = Math.min(nz - 1.001, Math.max(0, (z - oz) / cz)), i = Math.floor(a), j = Math.floor(b), k = Math.floor(e), u = a - i, w = b - j, h = e - k, o = i + j * sy + k * sz;
    const row = (q: number): number => v[q] + (v[q + 1] - v[q]) * u, p = row(o) + (row(o + sy) - row(o)) * w, r = row(o + sz) + (row(o + sz + sy) - row(o + sz)) * w;
    return p + (r - p) * h;
  };
  return { at, tri, near };
}
/** The same skin without the crumbs: every shut piece of it but the greatest, unless it reaches down to `floor` and is no speck. */
export function whole(s: Skin, floor: number): Skin {
  const { at, tri } = s, up = Int32Array.from({ length: at.length / 3 }, (_, i) => i), top = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let t = 0; t < tri.length; t += 3) (up[top(tri[t])] = top(tri[t + 1])), (up[top(tri[t + 1])] = top(tri[t + 2]));
  const count = new Map<number, number>(), low = new Map<number, number>();
  for (let t = 0; t < tri.length; t += 3) {
    const r = top(tri[t]);
    count.set(r, (count.get(r) ?? 0) + 1), low.set(r, Math.min(low.get(r) ?? Infinity, at[tri[t] * 3 + 1]));
  }
  if (count.size === 1) return s;
  const most = Math.max(...count.values()), stays = new Set([...count].filter(([r, n]) => n === most || (low.get(r)! < floor && n > 40)).map(([r]) => r));
  return { ...s, tri: tri.filter((_, i) => stays.has(top(tri[i - (i % 3)]))) };
}
/** Three equations with the same numbers across as down. */
export function solve(a: number, b: number, c: number, e: number, f: number, i: number, x: number, y: number, z: number, out: Float64Array): boolean {
  const p = e * i - f * f, q = c * f - b * i, r = b * f - c * e, det = a * p + b * q + c * r;
  if (!(det > 1e-12)) return false;
  (out[0] = (p * x + q * y + r * z) / det), (out[1] = (q * x + (a * i - c * c) * y + (b * c - a * f) * z) / det), (out[2] = (r * x + (b * c - a * f) * y + (a * e - b * b) * z) / det);
  return true;
}
