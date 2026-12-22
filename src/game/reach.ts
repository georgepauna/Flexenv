// Which ground a body on foot can come to: a flood over the land's raster, by slope and by water. Rocks and trunks are gone
// round and not looked at; a cliff, deep water and a fast river stop it, a ford and a bridge let it through.
import type { V2 } from '../geom';
import type { Land } from '../land/types';
import { clamp, PI, tan } from '../maths';
import { goingOf, pointAt, WADE, type Going } from './going';

export interface ReachOptions {
  /** The steepest it goes up or down, degrees. */
  climb?: number;
  /** The deepest it wades, metres; a boat's or a swimmer's is Infinity. Water that runs fast counts for deeper than it is. */
  wade?: number;
}
export interface Reached {
  /** How much of all the ground one could stand on it comes to, 0 to 1, and how much that is, m². */
  share: number;
  area: number;
  /** 1 for each point of the land's raster it comes to: point (i, j) at `j * nx + i`, as every raster of a land. */
  mask: Uint8Array;
  nx: number;
  nz: number;
  has(x: number, z: number): boolean;
}
/** A pass from one point to the next: how much it may rise in a metre, and how deep it may be there. */
interface Legs {
  rise: number;
  wade: number;
}
export const legsOf = (o: ReachOptions): Legs => ({ rise: tan((clamp(o.climb ?? 40, 1, 85) * PI) / 180), wade: o.wade ?? WADE });
/** How steep it is where one would stand at a point, metres a metre: along x and along z by the gentler of the two sides, so that the foot and the brow of a cliff are the level ground they are. */
function stands(g: Going, k: number): number {
  const { nx, nz, cell, high: h, built } = g, i = k % nx, j = (k - i) / nx, y = h[k];
  // (a way is level across, whatever it lies on, and so is a bridge)
  if (built[k]) return 0;
  const dx = Math.min(i > 0 ? Math.abs(h[k - 1] - y) : Infinity, i < nx - 1 ? Math.abs(h[k + 1] - y) : Infinity), dz = Math.min(j > 0 ? Math.abs(h[k - nx] - y) : Infinity, j < nz - 1 ? Math.abs(h[k + nx] - y) : Infinity);
  return Math.sqrt(dx * dx + dz * dz) / cell;
}
/** Fills `mark` with `as` from a point on, and gives how many points it came to. */
export function flood(g: Going, from: number, l: Legs, mark: Uint8Array | Int32Array, as: number, list: Int32Array): number {
  const { nx, nz, high, deep, cell } = g, side = l.rise * cell, slant = side * 1.4142;
  let n = 1;
  (list[0] = from), (mark[from] = as);
  for (let c = 0; c < n; c++) {
    const k = list[c], i = k % nx, j = (k - i) / nx, h = high[k];
    for (let b = j > 0 ? -1 : 0; b <= (j < nz - 1 ? 1 : 0); b++) for (let a = i > 0 ? -1 : 0; a <= (i < nx - 1 ? 1 : 0); a++) {
      const q = k + b * nx + a;
      if (mark[q] || deep[q] > l.wade) continue;
      const d = high[q] - h, most = a && b ? slant : side;
      if (d > most || d < -most || stands(g, q) > l.rise) continue;
      (mark[q] = as), (list[n++] = q);
    }
  }
  return n;
}
/** The nearest point to a place that can be stood on, within a few points of it; the point itself if there is none. */
export function footOn(g: Going, x: number, z: number, wade: number): number {
  const k = pointAt(g, x, z), i = k % g.nx, j = (k - i) / g.nx;
  let best = k, far = g.deep[k] <= wade ? 0 : Infinity;
  if (far) for (let b = Math.max(0, j - 4); b <= Math.min(g.nz - 1, j + 4); b++) for (let a = Math.max(0, i - 4); a <= Math.min(g.nx - 1, i + 4); a++) {
    const q = b * g.nx + a, d = (a - i) * (a - i) + (b - j) * (b - j);
    if (g.deep[q] <= wade && d < far) (far = d), (best = q);
  }
  return best;
}
/** What of the land one can walk to from a place. Where ways leave gaps over water, bridges are taken to stand. */
export function reach(land: Land, from: V2, o: ReachOptions = {}): Reached {
  const g = goingOf(land), l = legsOf(o), { nx, nz, cell } = g, mask = new Uint8Array(nx * nz), start = footOn(g, from[0], from[1], l.wade), n = g.deep[start] <= l.wade ? flood(g, start, l, mask, 1, new Int32Array(nx * nz)) : 0;
  // (what is too steep to stand on is no ground anybody misses)
  let all = 0;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    if (mask[k]) all++;
    else if (g.deep[k] <= l.wade && stands(g, k) <= l.rise) all++;
  }
  return { share: all ? n / all : 0, area: n * cell * cell, mask, nx, nz, has: (x, z) => mask[pointAt(g, x, z)] === 1 };
}
/** How steep the raster is at a point, metres a metre. */
export function slopeAt(g: Going, k: number): number {
  const { nx, nz, cell, high: h } = g, i = k % nx, j = (k - i) / nx, w = i > 0 ? k - 1 : k, e = i < nx - 1 ? k + 1 : k, n = j > 0 ? k - nx : k, s = j < nz - 1 ? k + nx : k, dx = (h[e] - h[w]) / ((e - w) * cell), dz = (h[s] - h[n]) / (((s - n) / nx) * cell);
  return Math.sqrt(dx * dx + dz * dz);
}
/** Every stretch of ground that hangs together, numbered from 1, the largest first in `sizes`. */
export function parts(g: Going, l: Legs): { of: Int32Array; sizes: [part: number, points: number][] } {
  const of = new Int32Array(g.nx * g.nz), list = new Int32Array(g.nx * g.nz), sizes: [number, number][] = [];
  for (let k = 0, n = 0; k < of.length; k++) if (!of[k] && g.deep[k] <= l.wade) sizes.push([++n, flood(g, k, l, of, n, list)]);
  return { of, sizes: sizes.sort((a, b) => b[1] - a[1] || a[0] - b[0]) };
}
