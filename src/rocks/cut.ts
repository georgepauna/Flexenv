// A solid cut out of space by planes, as faces with their corners in common: what a few cuts leave of a block, exactly.
import type { P3, Ring } from '../geom';
import type { Planes } from './field';

export interface Cut {
  at: P3[];
  /** Corners of each face, anticlockwise from outside, and the plane each lies in (its place in the list; below 0 the box it was cut from). */
  faces: { ring: number[]; of: number }[];
}
/** What is left of a box of half-size `big` about the origin after every cut; no faces if nothing is. */
export function cutBy(planes: Planes, big = 1000): Cut {
  const at: P3[] = [];
  for (let i = 0; i < 8; i++) at.push([i & 1 ? big : -big, i & 2 ? big : -big, i & 4 ? big : -big]);
  let faces: Cut['faces'] = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]].map((ring) => ({ ring, of: -1 }));
  for (let c = 0; c < planes.length; c += 4) {
    const off = at.map((p) => planes[c] * p[0] + planes[c + 1] * p[1] + planes[c + 2] * p[2] - planes[c + 3]), made = new Map<number, number>(), next = new Map<number, number>(), kept: Cut['faces'] = [];
    // (a corner that all but lies in the plane is taken as within it, so no face is a hair wide)
    const out = (i: number): boolean => off[i] > 1e-7, meet = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      if (!made.has(key)) {
        const p = at[Math.min(a, b)], q = at[Math.max(a, b)], u = off[Math.min(a, b)], v = off[Math.max(a, b)], t = u / (u - v);
        made.set(key, at.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]) - 1);
      }
      return made.get(key)!;
    };
    for (const f of faces) {
      const ring: number[] = [];
      let from = -1, to = -1;
      f.ring.forEach((a, i) => {
        const b = f.ring[(i + 1) % f.ring.length];
        if (!out(a)) ring.push(a);
        if (!out(a) && out(b)) ring.push((from = meet(a, b)));
        if (out(a) && !out(b)) ring.push((to = meet(a, b)));
      });
      if (from >= 0) next.set(to, from);
      if (ring.length > 2) kept.push({ ring, of: f.of });
    }
    if (next.size > 2) {
      // (the new face goes round against the way its neighbours leave it)
      const start = next.keys().next().value!, ring = [start];
      for (let i = next.get(start)!; i !== start && i !== undefined && ring.length <= next.size; i = next.get(i)!) ring.push(i);
      kept.push({ ring, of: c / 4 });
    }
    faces = kept;
  }
  return { at, faces };
}
/** The outline in plan of what the planes leave at a height; empty if that is nothing. */
export function sectionAt(planes: Planes, y: number, big = 1000): Ring {
  let ring: Ring = [[-big, -big], [big, -big], [big, big], [-big, big]];
  for (let c = 0; c < planes.length && ring.length; c += 4) ring = clipped(ring, planes[c], planes[c + 2], planes[c + 3] - planes[c + 1] * y);
  return ring;
}
/** What of a ring lies where `a x + b z` is no more than `w`. */
export function clipped(ring: Ring, a: number, b: number, w: number): Ring {
  const out: Ring = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], u = a * p[0] + b * p[1] - w, v = a * q[0] + b * q[1] - w;
    if (u <= 0) out.push(p);
    if (u <= 0 !== v <= 0) out.push([p[0] + ((q[0] - p[0]) * u) / (u - v), p[1] + ((q[1] - p[1]) * u) / (u - v)]);
  });
  return out.length > 2 ? out : [];
}
export const areaOf = (ring: Ring): number => {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(s) / 2;
};
