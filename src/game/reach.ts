// Which ground a body on foot can come to: a flood over the land's raster, by slope and by water. A cliff, deep water and a
// fast river stop it, and what is built or planted in a line: a wall, the edge of a pit, a hedge but for its gates. A ford
// and a bridge let it through. Rocks and trunks are gone round, and looked at only if that is asked for.
import type { V2 } from '../geom';
import { boundsNear, isGate, type Bound } from '../fields';
import { groundAt, wallsOf } from '../land';
import type { Land } from '../land/types';
import { clamp, len, PI, tan } from '../maths';
import { PLOT } from '../scatter';
import { bodiesOf, brims, over, STEP, topOf } from './bodies';
import { along, BRIDGE, goingOf, pointAt, WADE, WAY, type Going } from './going';

export interface ReachOptions {
  /** The steepest it goes up or down, degrees. */
  climb?: number;
  /** The deepest it wades, metres; a boat's or a swimmer's is Infinity. Water that runs fast counts for deeper than it is. */
  wade?: number;
  /** Looks at every rock, trunk and stump too: no point is come to that one of them stands on. It strews the whole of the land, some milliseconds for each 64 m, so it is for small ones and for a loading screen. */
  things?: boolean;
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
/** Between which points of the raster a wall, a pit's edge or a hedge stands: of each point, a bit for the way east, south, south-east, and from the one east of it to the one south of it. */
function barsOf(land: Land, g: Going): Uint8Array {
  let bars = barred.get(land);
  if (bars) return bars;
  const { nx, nz, cell, x0, z0, built } = g, b = (bars = new Uint8Array(nx * nz));
  barred.set(land, b);
  // `open`: whether it is so at a place of the line that one gets through; `by`: points from which one does wherever it is
  const line = ([ax, az]: V2, [bx, bz]: V2, open?: (x: number, z: number) => boolean, by?: Uint8Array): void => {
    const paved = (k: number): boolean => built[k] === WAY || built[k] === BRIDGE || by![k] === 1;
    const u0 = (ax - x0) / cell, v0 = (az - z0) / cell, du = (bx - ax) / cell, dv = (bz - az) / cell;
    for (let j = Math.max(0, Math.floor(Math.min(v0, v0 + dv))); j <= Math.min(nz - 1, Math.floor(Math.max(v0, v0 + dv))); j++) for (let i = Math.max(0, Math.floor(Math.min(u0, u0 + du))); i <= Math.min(nx - 1, Math.floor(Math.max(u0, u0 + du))); i++) {
      const k = j * nx + i;
      for (let q = 0; q < 4; q++) {
        // from (p, r) by (e, f)
        const p = i + (q === 3 ? 1 : 0), r = j, e = q === 0 || q === 2 ? 1 : q === 3 ? -1 : 0, f = q ? 1 : 0, d = du * f - dv * e;
        if (Math.abs(d) < 1e-12 || p + e >= nx || p >= nx || r + f >= nz) continue;
        const t = ((p - u0) * f - (r - v0) * e) / d, s = ((p - u0) * dv - (r - v0) * du) / d;
        if (t < -1e-9 || t > 1 + 1e-9 || s < -1e-9 || s > 1 + 1e-9) continue;
        if (open && (paved(r * nx + p) || paved((r + f) * nx + p + e) || open(ax + (bx - ax) * t, az + (bz - az) * t))) continue;
        b[k] |= 1 << q;
      }
    }
  };
  for (const w of wallsOf(land)) for (let i = 0; i + 1 < w.line.length; i++) if (Math.min(w.top[i] - w.foot[i], w.top[i + 1] - w.foot[i + 1]) > STEP) line(w.line[i], w.line[i + 1]);
  for (const e of brims(land)) if (e.top - e.floor > STEP) line(e.a, e.b);
  if (!land.model.use) return b;
  const all = new Set<Bound>(), coarse = cell > 2, lane = new Uint8Array(coarse ? nx * nz : 0);
  for (let z = z0; z <= -z0; z += 16) for (let x = x0; x <= -x0; x += 16) for (const h of boundsNear(land, x, z)) all.add(h);
  // (a lane between two hedges slips through between points far apart, and with it every field that opens on it: there the points it goes by are the lane)
  if (coarse) for (const h of all) if (h.kind === 'track') for (let i = 0; i + 1 < h.line.length; i++) along(g, h.line[i], h.line[i + 1], (k) => void (lane[k] = 1));
  for (const h of all) if (h.kind === 'hedge' || h.kind === 'wall') for (let i = 0; i + 1 < h.line.length; i++) {
    // (points far apart may all miss a gate: then the ones nearest it are let through)
    const [a, c] = [h.line[i], h.line[i + 1]], l = Math.max(1e-9, len(c[0] - a[0], c[1] - a[1])), ex = (((c[0] - a[0]) / l) * cell) / 2, ez = (((c[1] - a[1]) / l) * cell) / 2;
    line(a, c, (x, z) => isGate(land, x, z) || (coarse && (isGate(land, x + ex, z + ez) || isGate(land, x - ex, z - ez))), lane);
  }
  return b;
}
const barred = new WeakMap<Land, Uint8Array>();
/** Marks, with 2, every point that a rock, a trunk or a stump stands on. */
function stoodOn(land: Land, g: Going, mark: Uint8Array): void {
  const { nx, nz, cell, x0, z0 } = g;
  for (let pz = Math.floor(z0 / PLOT); pz * PLOT < -z0; pz++) for (let px = Math.floor(x0 / PLOT); px * PLOT < -x0; px++) for (const b of bodiesOf(land, px, pz)) {
    for (let j = Math.max(0, Math.ceil((b.box[1] - z0) / cell)); j <= Math.min(nz - 1, Math.floor((b.box[3] - z0) / cell)); j++) for (let i = Math.max(0, Math.ceil((b.box[0] - x0) / cell)); i <= Math.min(nx - 1, Math.floor((b.box[2] - x0) / cell)); i++) {
      const x = x0 + i * cell, z = z0 + j * cell, y = groundAt(land, x, z);
      if (over(b, x, z) && topOf(b, x, z) > y + STEP && b.foot < y + 1.8) mark[j * nx + i] = 2;
    }
  }
}
/** Fills `mark` with `as` from a point on, where it is 0, and gives how many points it came to. */
export function flood(g: Going, from: number, l: Legs, mark: Uint8Array | Int32Array, as: number, list: Int32Array, bars?: Uint8Array): number {
  const { nx, nz, high, deep, cell } = g, side = l.rise * cell, slant = side * 1.4142;
  let n = 1;
  (list[0] = from), (mark[from] = as);
  for (let c = 0; c < n; c++) {
    const k = list[c], i = k % nx, j = (k - i) / nx, h = high[k];
    for (let b = j > 0 ? -1 : 0; b <= (j < nz - 1 ? 1 : 0); b++) for (let a = i > 0 ? -1 : 0; a <= (i < nx - 1 ? 1 : 0); a++) {
      const q = k + b * nx + a;
      if (mark[q] || deep[q] > l.wade) continue;
      const d = high[q] - h, most = a && b ? slant : side;
      if (d > most || d < -most || (bars && (b === 0 ? bars[a > 0 ? k : q] & 1 : a === 0 ? bars[b > 0 ? k : q] & 2 : a === b ? bars[a > 0 ? k : q] & 4 : bars[b > 0 ? k - 1 : k - nx] & 8)) || stands(g, q) > l.rise) continue;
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
  const g = goingOf(land), l = legsOf(o), { nx, nz, cell } = g, mask = new Uint8Array(nx * nz), start = footOn(g, from[0], from[1], l.wade);
  if (o.things) stoodOn(land, g, mask);
  const n = g.deep[start] <= l.wade ? flood(g, start, l, mask, 1, new Int32Array(nx * nz), barsOf(land, g)) : 0;
  // (what is too steep to stand on is no ground anybody misses)
  let all = 0;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    if (mask[k] === 2) mask[k] = 0;
    else if (mask[k]) all++;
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
