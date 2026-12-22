// Triangles cut along outlines. A piece is a list of plan coordinates, x and z by turns, always convex.
import type { Done } from '../land/works';

const EPS = 1e-6;
/** Marks every square of a tile that an outline goes through or touches. */
export function squaresOn(ring: Float64Array, x0: number, z0: number, s: number, mark: Uint8Array): void {
  const side = Math.sqrt(mark.length), n = ring.length, e = EPS / s, clampTo = (v: number): number => Math.min(side - 1, Math.max(0, v));
  for (let i = 0, k = n - 2; i < n; k = i, i += 2) {
    const ax = (ring[k] - x0) / s, az = (ring[k + 1] - z0) / s, bx = (ring[i] - x0) / s, bz = (ring[i + 1] - z0) / s, lo = Math.min(az, bz), hi = Math.max(az, bz);
    if (hi < -e || lo > side + e || Math.max(ax, bx) < -e || Math.min(ax, bx) > side + e) continue;
    for (let j = clampTo(Math.floor(lo - e)); j <= clampTo(Math.floor(hi + e)); j++) {
      // the part of the edge that lies in this row
      const t0 = hi - lo < 1e-12 ? 0 : Math.min(1, Math.max(0, (j - e - az) / (bz - az))), t1 = hi - lo < 1e-12 ? 1 : Math.min(1, Math.max(0, (j + 1 + e - az) / (bz - az))), p = ax + (bx - ax) * t0, q = ax + (bx - ax) * t1, a = Math.floor(Math.min(p, q) - e), b = Math.floor(Math.max(p, q) + e);
      if (b < 0 || a >= side) continue;
      for (let c = Math.max(0, a); c <= Math.min(side - 1, b); c++) mark[j * side + c] = 1;
    }
  }
}
/** The part of a convex piece on one side of a line: where `nx x + nz z <= c`. Each point has `w` numbers, the first two its place; the rest are mixed. */
export function clipped(p: readonly number[], nx: number, nz: number, c: number, w = 2): number[] {
  const out: number[] = [], n = p.length / w;
  for (let i = 0; i < n; i++) {
    const a = i * w, b = ((i + 1) % n) * w, da = nx * p[a] + nz * p[a + 1] - c, db = nx * p[b] + nz * p[b + 1] - c;
    if (da <= 0) for (let k = 0; k < w; k++) out.push(p[a + k]);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) for (let k = 0, t = da / (da - db); k < w; k++) out.push(p[a + k] + (p[b + k] - p[a + k]) * t);
  }
  return out;
}
/**
 * A triangle in pieces, none of which any of the outlines goes through: each lies wholly in or out of each. First the corners
 * of the outlines that fall inside it are made corners of pieces, so that what then crosses a piece crosses all of it, and no
 * cut runs on past an outline into the triangle beside this one.
 */
export function splitBy(triangle: number[], cuts: readonly Done[]): number[][] {
  let pieces = [triangle], x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < triangle.length; i += 2) (x0 = Math.min(x0, triangle[i])), (x1 = Math.max(x1, triangle[i])), (z0 = Math.min(z0, triangle[i + 1])), (z1 = Math.max(z1, triangle[i + 1]));
  const by = cuts.filter(({ laid: { box: b } }) => b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0);
  for (const { ring: r } of by)
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i], z = r[i + 1];
      if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
      const k = pieces.findIndex((p) => within(p, x, z));
      if (k < 0) continue;
      const p = pieces[k], fan: number[][] = [];
      for (let a = 0; a < p.length; a += 2) fan.push([x, z, p[a], p[a + 1], p[(a + 2) % p.length], p[(a + 3) % p.length]]);
      pieces.splice(k, 1, ...fan);
    }
  for (const { ring: r } of by)
    for (let n = r.length, i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1];
      if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) continue;
      const l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
      if (l < EPS) continue;
      const dx = (bx - ax) / l, dz = (bz - az) / l, nx = -dz, nz = dx, c = nx * ax + nz * az, next: number[][] = [];
      for (const p of pieces) crosses(p, ax, az, dx, dz, l) ? next.push(clipped(p, nx, nz, c), clipped(p, -nx, -nz, -c)) : next.push(p);
      pieces = next;
    }
  return pieces.filter((p) => area(p) > 1e-9);
}
/** Whether a place is inside a convex piece and not on its edge. */
function within(p: readonly number[], x: number, z: number): boolean {
  let side = 0;
  for (let n = p.length, i = 0, j = n - 2; i < n; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.sqrt(dx * dx + dz * dz), d = l < 1e-12 ? 0 : (dx * (z - p[j + 1]) - dz * (x - p[j])) / l;
    if (Math.abs(d) <= EPS || (side !== 0 && Math.sign(d) !== side)) return false;
    side = Math.sign(d);
  }
  return true;
}
/** Whether the stretch from a on, `l` long, goes through the inside of a convex piece. */
function crosses(p: readonly number[], ax: number, az: number, dx: number, dz: number, l: number): boolean {
  let left = false, right = false, from = Infinity, to = -Infinity;
  for (let n = p.length, i = 0, j = n - 2; i < n; j = i, i += 2) {
    const da = (p[j] - ax) * -dz + (p[j + 1] - az) * dx, db = (p[i] - ax) * -dz + (p[i + 1] - az) * dx;
    if (db > EPS) left = true;
    if (db < -EPS) right = true;
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS) || Math.abs(db) <= EPS) {
      // where the line goes through the piece's edge, as metres along the stretch
      const t = Math.abs(db) <= EPS ? 1 : da / (da - db), u = (p[j] + (p[i] - p[j]) * t - ax) * dx + (p[j + 1] + (p[i + 1] - p[j + 1]) * t - az) * dz;
      (from = Math.min(from, u)), (to = Math.max(to, u));
    }
  }
  return left && right && Math.min(to, l) - Math.max(from, 0) > EPS * 4;
}
const area = (p: readonly number[]): number => {
  let a = 0;
  for (let i = 2; i + 3 < p.length; i += 2) a += (p[i] - p[0]) * (p[i + 3] - p[1]) - (p[i + 2] - p[0]) * (p[i + 1] - p[1]);
  return Math.abs(a) / 2;
};
