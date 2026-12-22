// Points and outlines, in the shapes the sibling libraries use: a point in plan is `[x, z]`, one in space `[x, y, z]`,
// a ring is a list of plan points, a polygon an outer ring then its holes.
import { clamp, cos, sin } from './maths';

export type V2 = [number, number];
export type P3 = [number, number, number];
export type Ring = V2[];
export type Poly = Ring[];
export type MPoly = Poly[];
/** A box in plan: least x, least z, greatest x, greatest z. */
export type Rect = [number, number, number, number];
export interface Bounds {
  min: P3;
  max: P3;
}

/** A turn about +Y, as three.js's `rotation.y`: takes `(x, z)` to `(x cos a + z sin a, -x sin a + z cos a)`. */
export const turned = (p: V2, a: number): V2 => {
  const c = cos(a), s = sin(a);
  return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c];
};
/** The outline of a rectangle `width` along x and `depth` along z, turned and stood at a place. */
export const rectangle = (at: V2, width: number, depth: number, turn = 0): Ring =>
  ([[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]] as V2[]).map((p) => {
    const q = turned(p, turn);
    return [q[0] + at[0], q[1] + at[1]];
  });
export const boxOf = (ring: readonly V2[]): Rect => {
  const r: Rect = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of ring) (r[0] = Math.min(r[0], x)), (r[1] = Math.min(r[1], z)), (r[2] = Math.max(r[2], x)), (r[3] = Math.max(r[3], z));
  return r;
};
export const grown = (r: Rect, by: number): Rect => [r[0] - by, r[1] - by, r[2] + by, r[3] + by];
export const meets = (a: Rect, b: Rect): boolean => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

export function inside(ring: readonly V2[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
  }
  return c;
}
/** How far a place is from a line of points, how far along the line the nearest place of it is, and on which stretch. */
export function alongLine(line: readonly V2[], x: number, z: number, closed = false): { far: number; along: number; at: number; t: number } {
  let far = Infinity, along = 0, at = 0, tt = 0, gone = 0;
  const n = closed ? line.length : line.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = line[i], [bx, bz] = line[(i + 1) % line.length], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
    const t = l2 > 0 ? clamp(((x - ax) * dx + (z - az) * dz) / l2) : 0, px = ax + dx * t - x, pz = az + dz * t - z, d = px * px + pz * pz;
    if (d < far) (far = d), (along = gone + l * t), (at = i), (tt = t);
    gone += l;
  }
  return { far: Math.sqrt(far), along, at, t: tt };
}
/** How far outside a ring a place is; below 0 inside it. */
export const offRing = (ring: readonly V2[], x: number, z: number): number => {
  const d = alongLine(ring, x, z, true).far;
  return inside(ring, x, z) ? -d : d;
};

// ---- what stops a body -----------------------------------------------------------------------------------
// The shapes and the names Flexitect tells its colliders in, so that a game hands both to one physics world.
export interface BoxSolid {
  shape: 'box';
  /** The middle of its base. */
  at: P3;
  size: P3;
  yaw: number;
}
export interface CylinderSolid {
  shape: 'cylinder';
  at: P3;
  radius: number;
  height: number;
}
/** A level slab of any outline, its top at `y`. */
export interface PrismSolid {
  shape: 'prism';
  outline: MPoly;
  y: number;
  thick: number;
}
export type Solid = BoxSolid | CylinderSolid | PrismSolid;
