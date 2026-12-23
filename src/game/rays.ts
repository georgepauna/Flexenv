// What a line through the air meets: the ground, and what stands on it. For a shot, a pointer, an eye.
import type { P3 } from '../geom';
import { groundAt, heightAt } from '../land';
import type { Land } from '../land/types';
import { len } from '../maths';
import { bodiesAt, topOf, type Body } from './bodies';
import type { Collider } from './types';

export interface Met {
  at: P3;
  /** Metres along the ray. */
  far: number;
  /** The way the surface faces there. */
  normal: P3;
}
export interface MetThing extends Met {
  /** The thing's id, or the work's. */
  of: string;
  solid: Collider;
}
const unit = (v: P3): P3 => {
  const l = len(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** The steepest ground that is reckoned with, metres a metre: a ray goes no farther at a time than it could come down on that. */
const STEEP = 2;
/** How far along a ray it goes under the ground, or -1. `s` metres are already gone. */
function under(land: Land, [x, y, z]: P3, [dx, dy, dz]: P3, far: number): number {
  const fine = land.step * 0.35, close = 1 / (Math.sqrt(dx * dx + dz * dz) * STEEP + Math.abs(dy) + 1e-6), top = land.high + 40;
  let s = 0, last = 0;
  // (from over the highest ground, straight down to it)
  if (y > top && dy < 0) s = last = Math.min(far, (y - top) / -dy);
  while (s <= far) {
    const h = y + dy * s - groundAt(land, x + dx * s, z + dz * s);
    if (h < 0) {
      if (s === 0) return 0;
      let a = last, b = s;
      for (let i = 0; i < 24 && b - a > 1e-4; i++) {
        const m = (a + b) / 2;
        y + dy * m < groundAt(land, x + dx * m, z + dz * m) ? (b = m) : (a = m);
      }
      return b;
    }
    if (dy >= 0 && y + dy * s > top) return -1;
    last = s;
    s = s < far ? Math.min(far, s + Math.max(fine, h * close)) : Infinity;
  }
  return -1;
}
/** Where a ray first comes to the ground, as it is walked and drawn near by; null if it does not within `far` metres. One that begins under it is there at once. */
export function rayGround(land: Land, from: P3, way: P3, far: number): Met | null {
  const d = unit(way), s = under(land, from, d, far);
  if (s < 0) return null;
  const x = from[0] + d[0] * s, z = from[2] + d[2] * s, e = land.step * 0.5, gx = (groundAt(land, x + e, z) - groundAt(land, x - e, z)) / (2 * e), gz = (groundAt(land, x, z + e) - groundAt(land, x, z - e)) / (2 * e);
  return { at: [x, groundAt(land, x, z), z], far: s, normal: unit([-gx, 1, -gz]) };
}

const hit = { s: 0, x: 0, y: 0, z: 0 };
/** Where a ray comes into a solid, before `most`: into `hit`. */
function meetsBody(b: Body, [px, py, pz]: P3, [dx, dy, dz]: P3, most: number): boolean {
  const q = b.solid, over = py - topOf(b, px, pz), up = dy - b.gx * dx - b.gz * dz, under = b.foot - py;
  // over its foot and under its top, which goes with the slope it lies on; then between its sides
  let a = 0, c = most, nx = 0, ny = 0, nz = 0;
  if (dy > 1e-12) under / dy > a && ((a = under / dy), (ny = -1));
  else if (dy < -1e-12) c = Math.min(c, under / dy);
  else if (under > 0) return false;
  if (up < -1e-12) -over / up > a && ((a = -over / up), (nx = -b.gx), (ny = 1), (nz = -b.gz));
  else if (up > 1e-12) c = Math.min(c, -over / up);
  else if (over > 0) return false;
  if (a > c) return false;
  if (q.shape === 'cylinder') {
    const x = px - q.at[0], z = pz - q.at[2], A = dx * dx + dz * dz, B = x * dx + z * dz, C = x * x + z * z - q.radius * q.radius;
    if (A < 1e-12) {
      if (C > 0) return false;
    } else {
      const D = B * B - A * C;
      if (D < 0) return false;
      const r = Math.sqrt(D), t0 = (-B - r) / A, t1 = (-B + r) / A;
      if (t0 > a) (a = t0), (nx = (x + dx * a) / q.radius), (ny = 0), (nz = (z + dz * a) / q.radius);
      if (t1 < c) c = t1;
    }
  } else {
    // (no outline of a thing goes in anywhere; one of a work's floor may, and there the ground is met first)
    const ring = b.ring ?? cornersOf(b), n = ring.length;
    let area = 0;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    const k = area > 0 ? 1 : -1;
    for (let i = 0, j = n - 2; i < n && a <= c; j = i, i += 2) {
      const ex = ring[i] - ring[j], ez = ring[i + 1] - ring[j + 1], l = Math.sqrt(ex * ex + ez * ez) || 1, ox = (ez / l) * k, oz = (-ex / l) * k, out = (px - ring[j]) * ox + (pz - ring[j + 1]) * oz, by = dx * ox + dz * oz;
      if (Math.abs(by) < 1e-12) {
        if (out > 0) return false;
      } else if (by < 0) {
        if (-out / by > a) (a = -out / by), (nx = ox), (ny = 0), (nz = oz);
      } else if (-out / by < c) c = -out / by;
    }
  }
  if (a > c || a > most) return false;
  (hit.s = a), (hit.x = nx), (hit.y = ny), (hit.z = nz);
  return true;
}
const corners = new WeakMap<Body, Float64Array>();
function cornersOf(b: Body): Float64Array {
  let r = corners.get(b);
  if (r) return r;
  const q = b.solid;
  r = new Float64Array(8);
  if (q.shape === 'box') for (let i = 0; i < 4; i++) {
    const u = (i === 0 || i === 3 ? -0.5 : 0.5) * q.size[0], v = (i < 2 ? -0.5 : 0.5) * q.size[2];
    (r[i * 2] = b.x + u * b.c + v * b.s), (r[i * 2 + 1] = b.z - u * b.s + v * b.c);
  }
  corners.set(b, r);
  return r;
}
/** The first thing a ray meets: a trunk, a rock, a hedge, a wall. Crowns are leaves and stop nothing. What it asks about first has to be strewn, a few milliseconds to each 64 m of new country. */
export function rayThings(land: Land, from: P3, way: P3, far: number): MetThing | null {
  const d = unit(way), flat = Math.sqrt(d[0] * d[0] + d[2] * d[2]), asked = new Set<Body>();
  let best = far, body: Body | null = null, nx = 0, ny = 0, nz = 0, [i, j] = [Math.floor(from[0] / 8), Math.floor(from[2] / 8)];
  const si = d[0] < 0 ? -1 : 1, sj = d[2] < 0 ? -1 : 1, di = Math.abs(d[0]) < 1e-12 ? Infinity : 8 / Math.abs(d[0]), dj = Math.abs(d[2]) < 1e-12 ? Infinity : 8 / Math.abs(d[2]);
  let ti = di === Infinity ? Infinity : ((si > 0 ? i + 1 : i) * 8 - from[0]) / d[0], tj = dj === Infinity ? Infinity : ((sj > 0 ? j + 1 : j) * 8 - from[2]) / d[2];
  for (let s = 0; s <= best; ) {
    for (const b of bodiesAt(land, i * 8 + 4, j * 8 + 4)) if (!asked.has(b)) {
      asked.add(b);
      if (meetsBody(b, from, d, best) && (hit.s < best || !body)) (best = hit.s), (body = b), (nx = hit.x), (ny = hit.y), (nz = hit.z);
    }
    if (flat < 1e-9) break;
    if (ti < tj) (s = ti), (ti += di), (i += si);
    else (s = tj), (tj += dj), (j += sj);
  }
  return body && { at: [from[0] + d[0] * best, from[1] + d[1] * best, from[2] + d[2] * best], far: best, normal: nx || ny || nz ? unit([nx, ny, nz]) : [-d[0], -d[1], -d[2]], of: body.solid.of, solid: body.solid };
}
/** Whether one sees from one place to another past the ground and, unless `things` is false, past trunks, rocks, hedges and walls. Leaves are not reckoned with: how much a wood hides is `treesOver`'s to say. */
export function sees(land: Land, a: P3, b: P3, things = true): boolean {
  const way: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], far = len(way[0], way[1], way[2]) - 0.05;
  if (far <= 0) return true;
  // (a hill between is found soonest at its top, and costs nothing to ask about)
  for (let i = 1; i < 24; i++) if (a[1] + (way[1] * i) / 24 < heightAt(land, a[0] + (way[0] * i) / 24, a[2] + (way[2] * i) / 24) - 1) return false;
  return under(land, a, unit(way), far) < 0 && !(things && rayThings(land, a, way, far));
}
