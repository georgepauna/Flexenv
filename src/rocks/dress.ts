// A skin made ready to draw: which way each corner faces (round over what is worn, parted at a broken edge), where it lies
// in metres along its greatest axis, and how light it is: dark in a crack, under a ledge and at the foot, light on an edge.
import type { P3 } from '../geom';
import type { Buffers } from '../mesh/types';
import type { Field } from './field';
import type { Skin } from './skin';

export interface Dressing {
  /** Two faces that turn from one another by more than this keep an edge between them: its cosine. */
  crease: number;
  facet: boolean;
  /** How much each corner faces as the shape does about it, over `by` metres, and not as its own few triangles do: what a drawn look needs, whose light falls in steps. */
  smooth?: { d: Field; by: number; share: number };
  /** The tint at a place on the skin, with the way it faces there. */
  tint: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => P3;
}
export function dressed(s: Skin, o: Dressing): Buffers {
  const { at, tri } = s, T = tri.length / 3, V = at.length / 3, face = new Float64Array(T * 3), area = new Float64Array(T), axis = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3, ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    (area[t] = l), l > 0 && ((face[t * 3] = x / l), (face[t * 3 + 1] = y / l), (face[t * 3 + 2] = z / l));
    axis[t] = Math.abs(y) >= Math.abs(x) && Math.abs(y) >= Math.abs(z) ? 1 : Math.abs(x) >= Math.abs(z) ? 0 : 2;
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx = new Uint32Array(T * 3);
  const put = (v: number, x: number, y: number, z: number, ax: number, tint: P3): number => {
    const p = at[v * 3], q = at[v * 3 + 1], r = at[v * 3 + 2];
    pos.push(p, q, r), nor.push(x, y, z), col.push(tint[0], tint[1], tint[2]);
    ax === 1 ? uv.push(p, r) : ax === 0 ? uv.push(r, q) : uv.push(p, q);
    return pos.length / 3 - 1;
  };
  if (o.facet) {
    // triangles that lie as good as level with one another are one facet: one way to face, one tint
    const beside = new Map<number, number>(), of = new Int32Array(T).fill(-1), order = Array.from(area.keys()).sort((a, b) => area[b] - area[a] || a - b);
    for (let c = 0; c < T * 3; c++) beside.set(tri[c] * V + tri[c % 3 === 2 ? c - 2 : c + 1], (c / 3) | 0);
    for (const first of order) if (of[first] < 0) {
      const list = [first], x = face[first * 3], y = face[first * 3 + 1], z = face[first * 3 + 2], sum = [0, 0, 0], c: P3 = [0, 0, 0];
      let all = 0;
      of[first] = first;
      for (let i = 0; i < list.length; i++) for (let k = 0; k < 3; k++) {
        const t = list[i], u = beside.get(tri[t * 3 + ((k + 1) % 3)] * V + tri[t * 3 + k]) ?? -1;
        if (u >= 0 && of[u] < 0 && face[u * 3] * x + face[u * 3 + 1] * y + face[u * 3 + 2] * z > 0.985) (of[u] = first), list.push(u);
      }
      for (const t of list) for (let k = 0; k < 3; k++) sum[k] += face[t * 3 + k] * area[t];
      const l = Math.sqrt(sum[0] * sum[0] + sum[1] * sum[1] + sum[2] * sum[2]) || 1, nx = sum[0] / l, ny = sum[1] / l, nz = sum[2] / l;
      for (const t of list) for (let k = 0; k < 3; k++) {
        const v = tri[t * 3 + k] * 3, q = o.tint(at[v], at[v + 1], at[v + 2], nx, ny, nz), w = area[t] + 1e-12;
        all += w;
        for (let j = 0; j < 3; j++) c[j] += q[j] * w;
      }
      for (const t of list) for (let k = 0; k < 3; k++) idx[t * 3 + k] = put(tri[t * 3 + k], nx, ny, nz, axis[first], [c[0] / all, c[1] / all, c[2] / all]);
    }
  } else {
    // the corners round each point, those whose faces agree drawn together
    const first = new Int32Array(V + 1), round = new Int32Array(T * 3), fill = new Int32Array(V);
    for (let c = 0; c < T * 3; c++) first[tri[c] + 1]++;
    for (let v = 0; v < V; v++) first[v + 1] += first[v];
    for (let c = 0; c < T * 3; c++) round[first[tri[c]] + fill[tri[c]]++] = c;
    const set = new Int32Array(64), made = new Int32Array(64 * 3);
    for (let v = 0; v < V; v++) {
      const from = first[v], n = Math.min(64, first[v + 1] - from);
      for (let i = 0; i < n; i++) set[i] = i;
      const find = (i: number): number => { while (set[i] !== i) i = set[i]; return i; };
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = (round[from + i] / 3) | 0, b = (round[from + j] / 3) | 0, side = tri[a * 3 + ((round[from + i] + 1) % 3)], other = tri[a * 3 + ((round[from + i] + 2) % 3)], c = b * 3, e = round[from + j] % 3, p = tri[c + ((e + 1) % 3)], q = tri[c + ((e + 2) % 3)];
        // (only faces that share an edge speak to one another; a bend goes round a corner by small steps)
        if ((side === q || other === p) && face[a * 3] * face[b * 3] + face[a * 3 + 1] * face[b * 3 + 1] + face[a * 3 + 2] * face[b * 3 + 2] > o.crease) set[find(j)] = find(i);
      }
      made.fill(-1, 0, n * 3);
      for (let i = 0; i < n; i++) {
        const g = find(i), t = (round[from + i] / 3) | 0, slot = g * 3 + axis[t];
        if (made[slot] < 0) {
          let x = 0, y = 0, z = 0;
          for (let j = 0; j < n; j++) if (find(j) === g) {
            const u = (round[from + j] / 3) | 0, w = area[u];
            (x += face[u * 3] * w), (y += face[u * 3 + 1] * w), (z += face[u * 3 + 2] * w);
          }
          const l = Math.sqrt(x * x + y * y + z * z);
          l > 1e-14 ? ((x /= l), (y /= l), (z /= l)) : ((x = face[t * 3]), (y = face[t * 3 + 1]), (z = face[t * 3 + 2]));
          if (o.smooth && o.smooth.share > 0) {
            const { d, by, share } = o.smooth, p = at[v * 3], q = at[v * 3 + 1], r = at[v * 3 + 2], a = d(p + by, q, r) - d(p - by, q, r), b = d(p, q + by, r) - d(p, q - by, r), c = d(p, q, r + by) - d(p, q, r - by), m = Math.sqrt(a * a + b * b + c * c) || 1;
            // (not at an edge, where the shape about a corner faces neither way)
            if ((a * x + b * y + c * z) / m > 0.85) {
              const X = x * (1 - share) + (a / m) * share, Y = y * (1 - share) + (b / m) * share, Z = z * (1 - share) + (c / m) * share, k = Math.sqrt(X * X + Y * Y + Z * Z);
              (x = X / k), (y = Y / k), (z = Z / k);
            }
          }
          made[slot] = put(v, x, y, z, axis[t], o.tint(at[v * 3], at[v * 3 + 1], at[v * 3 + 2], x, y, z));
        }
        idx[round[from + i]] = made[slot];
      }
    }
  }
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), color: Float32Array.from(col), uv: Float32Array.from(uv), index: idx };
}
