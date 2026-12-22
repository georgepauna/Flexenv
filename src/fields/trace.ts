// Outlines out of a function of a place: where it is above 0, walked round square by square.
import type { Rect, Ring, V2 } from '../geom';

/** Every ring round ground where `f` is above 0 inside a box, read at points about `step` apart and straight between them. What is cut out of a middle comes as a ring of its own, the other way round. */
export function rings(f: (x: number, z: number) => number, box: Rect, step: number): Ring[] {
  const nx = Math.max(2, Math.ceil((box[2] - box[0]) / step) + 3), nz = Math.max(2, Math.ceil((box[3] - box[1]) / step) + 3), v = new Float64Array(nx * nz), x0 = box[0] - step, z0 = box[1] - step;
  // (nothing is inside at the edge of the box, so every ring closes)
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) v[j * nx + i] = f(x0 + i * step, z0 + j * step);
  for (let k = 0; k < v.length; k++) if (k < nx || k >= v.length - nx || k % nx === 0 || k % nx === nx - 1) v[k] = Math.min(v[k], -0.5 * step);
  // an edge of the lattice is told by its lesser point: twice that, and one more if it runs down
  const next = new Map<number, number>(), at = (e: number): V2 => {
    const a = e >> 1, b = a + (e & 1 ? nx : 1), t = v[a] / (v[a] - v[b]), i = a % nx, j = (a - i) / nx;
    return e & 1 ? [x0 + i * step, z0 + (j + t) * step] : [x0 + (i + t) * step, z0 + j * step];
  };
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, c = (v[a] > 0 ? 1 : 0) | (v[a + 1] > 0 ? 2 : 0) | (v[a + nx + 1] > 0 ? 4 : 0) | (v[a + nx] > 0 ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const n = a * 2, e = (a + 1) * 2 + 1, s = (a + nx) * 2, w = a * 2 + 1, go = (p: number, q: number): void => void next.set(p, q);
      // the ground inside is kept on the right hand
      if (c === 1) go(w, n);
      else if (c === 2) go(n, e);
      else if (c === 3) go(w, e);
      else if (c === 4) go(e, s);
      else if (c === 5) go(w, n), go(e, s);
      else if (c === 6) go(n, s);
      else if (c === 7) go(w, s);
      else if (c === 8) go(s, w);
      else if (c === 9) go(s, n);
      else if (c === 10) go(n, e), go(s, w);
      else if (c === 11) go(s, e);
      else if (c === 12) go(e, w);
      else if (c === 13) go(e, n);
      else go(n, w);
    }
  const out: Ring[] = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const ring: Ring = [];
    for (let e: number | undefined = start; e !== undefined && next.has(e); ) {
      ring.push(at(e));
      const to: number = next.get(e)!;
      next.delete(e), (e = to);
    }
    if (ring.length > 2) out.push(ring);
  }
  return out;
}
/** Twice the ground a ring goes round, over 0 for one that `rings` gives round ground and under 0 for one round a hole. */
export const turnOf = (r: Ring): number => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    a += bx * az - ax * bz;
  }
  return a;
};
/** A ring with no more points than its shape needs: none that lies within `slack` metres of the line between its neighbours. */
export function thinned(ring: Ring, slack: number): Ring {
  const out: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const a = out[out.length - 1] ?? ring[ring.length - 1], b = ring[i], c = ring[(i + 1) % ring.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
    if (Math.abs((b[0] - a[0]) * dz - (b[1] - a[1]) * dx) / l > slack || l > 24) out.push(b);
  }
  return out.length > 2 ? out : ring;
}
