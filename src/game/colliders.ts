// What a physics world takes of a land, and what a climber gets up onto.
import { inside, type BoxSolid, type CylinderSolid, type Rect, type Ring, type V2 } from '../geom';
import { openAt, wallsOf } from '../land';
import type { Land } from '../land/types';
import { atan2, len } from '../maths';
import { rockOf } from '../rocks';
import { idOf, PLOT, strew } from '../scatter';
import { bodiesIn, bodiesOf, brims, poseOf, reachIn, worksIn } from './bodies';
import { floorAt } from './footing';
import type { Collider, Ledge } from './types';

/** A plot of what is strewn (`PLOT` metres a side), by its number along x and along z. */
export interface Plot {
  px: number;
  pz: number;
}
/**
 * What stops a body: trunks, rocks and the taller stones, hedges and field walls, the faces of works, and a floor for each place of
 * a work that a heightfield cannot hold (behind a wall, in a pit). In a box, all that comes into it, each once; of a plot, what has its foot or its
 * middle there, so that plots taken one by one give everything once. All are upright: what leans on a slope is told at the
 * height of a chest, or in strips across the slope no more than 0.3 m one over the next, and with the slope itself in `tops`. The same objects each time: not to be written in.
 */
export function collidersIn(land: Land, where: Rect | Plot): Collider[] {
  if (Array.isArray(where)) return bodiesIn(land, where).map((b) => b.solid);
  const { px, pz } = where, here = (x: number, z: number): boolean => Math.floor(x / PLOT) === px && Math.floor(z / PLOT) === pz;
  return [...bodiesOf(land, px, pz), ...worksIn(land).filter((b) => here((b.box[0] + b.box[2]) / 2, (b.box[1] + b.box[3]) / 2))].map((b) => b.solid);
}
/** A collider for an engine that knows boxes and cylinders alone, as Flexoid's solids are: a prism as the least box that holds it. */
export function boxed(c: Collider): BoxSolid | CylinderSolid {
  if (c.shape !== 'prism') return c;
  const ring = c.outline[0][0];
  let best = Infinity, out: BoxSolid | null = null;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], l = len(bx - ax, bz - az);
    if (l < 1e-6) continue;
    const ux = (bx - ax) / l, uz = (bz - az) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of ring) (a0 = Math.min(a0, x * ux + z * uz)), (a1 = Math.max(a1, x * ux + z * uz)), (b0 = Math.min(b0, z * ux - x * uz)), (b1 = Math.max(b1, z * ux - x * uz));
    if ((a1 - a0) * (b1 - b0) >= best) continue;
    const a = (a0 + a1) / 2, b = (b0 + b1) / 2;
    (best = (a1 - a0) * (b1 - b0)), (out = { shape: 'box', at: [a * ux - b * uz, c.y - c.thick, a * uz + b * ux], size: [a1 - a0, c.thick, b1 - b0], yaw: atan2(-uz, ux) });
  }
  return out ?? { shape: 'box', at: [ring[0][0], c.y - c.thick, ring[0][1]], size: [0, c.thick, 0], yaw: 0 };
}

/** Heights over the ground before it, metres, at which an edge is something to get up onto and not a step or a cliff; and the shortest worth a hand. */
const LOW = 0.4, HIGH = 3.4, SHORT = 0.45;
/** How far in from an edge there is floor, by the way in from its middle: to the end of a ring, or of the `free` of it. */
function deepIn(ring: Ring, x: number, z: number, way: V2, most: number, free: (x: number, z: number) => boolean = () => true): number {
  let d = 0;
  while (d < most && inside(ring, x + way[0] * (d + 0.1), z + way[1] * (d + 0.1)) && free(x + way[0] * (d + 0.1), z + way[1] * (d + 0.1))) d += 0.1;
  return d;
}
/** The edges somebody can get up onto in a box: of the level tops of rocks and of field walls, of what was built with walls, and out of pits. Heights are of the ground outside them as it is, without snow. */
export function ledgesIn(land: Land, r: Rect): Ledge[] {
  const out: Ledge[] = [], by = reachIn(land), add = (ax: number, ay: number, az: number, bx: number, by2: number, bz: number, inward: V2, depth: number, of: string, before: number): void => {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, y = (ay + by2) / 2;
    if (mx < r[0] || mx > r[2] || mz < r[1] || mz > r[3] || depth < 0.25) return;
    const over = y - floorAt(land, mx - inward[0] * before, mz - inward[1] * before, y - LOW - 0.35);
    if (over >= LOW && over <= HIGH) out.push({ a: [ax, ay, az], b: [bx, by2, bz], inward, depth, of });
  };
  for (let pz = Math.floor((r[1] - by) / PLOT); pz <= Math.floor((r[3] + by) / PLOT); pz++) for (let px = Math.floor((r[0] - by) / PLOT); px <= Math.floor((r[2] + by) / PLOT); px++) {
    for (const s of [strew(land, 'rocks', px, pz), strew(land, 'stones', px, pz)]) for (let i = 0; i < s.count; i++) {
      // (a top that leans more than a hand's breadth in a metre is a slope to scramble up and no ledge)
      if (len(s.lean[i * 2], s.lean[i * 2 + 1]) > 0.27) continue;
      const { tops } = rockOf(s.kinds[s.kind[i]], s.variant[i]), pose = poseOf(s, i);
      for (const { outline, y } of tops) {
        const ring = outline.map(([x, z]) => pose(x, y, z)), plan = ring.map((p): V2 => [p[0], p[2]]);
        ring.forEach((a, k) => {
          const b = ring[(k + 1) % ring.length], l = len(b[0] - a[0], b[2] - a[2]);
          if (l < SHORT) return;
          const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, side: V2 = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l], way: V2 = inside(plan, mx + side[0] * 0.02, mz + side[1] * 0.02) ? side : [-side[0], -side[1]];
          add(a[0], a[1], a[2], b[0], b[1], b[2], way, deepIn(plan, mx, mz, way, 6), idOf(s, i), 0.7);
        });
      }
    }
  }
  for (const w of wallsOf(land)) {
    const work = land.laid.find((l) => l.work.id === w.of)!.work, ring = 'outline' in work ? (work.outline as Ring) : [];
    for (let i = 0; i + 1 < w.line.length; ) {
      // (as far as it goes on straight and level, and no farther than two people stand side by side on)
      const [ax, az] = w.line[i], ux = w.line[i + 1][0] - ax, uz = w.line[i + 1][1] - az, l = len(ux, uz) || 1;
      let j = i + 1;
      while (j + 1 < w.line.length && len(w.line[j + 1][0] - ax, w.line[j + 1][1] - az) < 4.1 && Math.abs(ux * (w.line[j + 1][1] - w.line[j][1]) - uz * (w.line[j + 1][0] - w.line[j][0])) < 1e-3 * l && Math.abs(w.top[j + 1] - w.top[i]) < 0.3) j++;
      // (the work is to the left: one gets up into it where it is the higher, and out of it where the land is)
      const k = w.holds === 'work' ? 1 : -1, way: V2 = [(uz / l) * k, (-ux / l) * k], [bx, bz] = w.line[j];
      add(ax, w.top[i], az, bx, w.top[j], bz, way, k > 0 ? deepIn(ring, (ax + bx) / 2, (az + bz) / 2, way, 6, (x, z) => !openAt(land, x, z)) : 2, w.of, 0.5);
      i = j;
    }
  }
  for (const { of, a, b, out: way, top } of brims(land)) add(a[0], top, a[1], b[0], top, b[1], way, 2, of, 0.5);
  return out;
}
