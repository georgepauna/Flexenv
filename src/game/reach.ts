// Which ground a body on foot can come to: a flood over the land's raster, by slope and by water. A cliff, deep water and a
// fast river stop it, and what is built or planted in a line: a wall, the edge of a pit, a hedge but for its gates and where it was taken away. A ford
// and a bridge let it through. Rocks and trunks are gone round, and looked at only if that is asked for.
import { alongLine, type V2 } from '../geom';
import { boundsNear, gatesNear, shutBy, type Bound } from '../fields';
import { groundAt, wallsOf } from '../land';
import type { Land } from '../land/types';
import { clamp, len, lerp, PI, tan } from '../maths';
import { PLOT } from '../scatter';
import { barred as isBarred } from '../scatter/works';
import { bodiesOf, brims, over, STEP, topOf } from './bodies';
import { goingOf } from './going';
import { along, BRIDGE, crossed, flood, pointAt, stands, WADE, WAY, type Going, type Legs } from './wild';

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
export const legsOf = (o: ReachOptions): Legs => ({ rise: tan((clamp(o.climb ?? 40, 1, 85) * PI) / 180), wade: o.wade ?? WADE });
/** Between which points of the raster a wall, a pit's edge or a hedge stands: of each point, a bit for the way east, south, south-east, and from the one east of it to the one south of it. */
export function barsOf(land: Land, g: Going): Uint8Array {
  let bars = barred.get(land);
  if (bars) return bars;
  const { nx, nz, cell, x0, z0, built } = g, b = (bars = new Uint8Array(nx * nz)), line = (a: V2, c: V2): void => crossed(g, a, c, (k, way) => void (b[k] |= 1 << way));
  barred.set(land, b);
  for (const w of wallsOf(land)) for (let i = 0; i + 1 < w.line.length; i++) if (Math.min(w.top[i] - w.foot[i], w.top[i + 1] - w.foot[i + 1]) > STEP) line(w.line[i], w.line[i + 1]);
  for (const e of brims(land)) if (e.top - e.floor > STEP) line(e.a, e.b);
  if (!land.model.use) return b;
  const all = new Set<Bound>(), lane = new Uint8Array(cell > LANE ? nx * nz : 0), open = (k: number): boolean => built[k] === WAY || built[k] === BRIDGE || lane[k] === 1;
  for (let z = z0; z <= -z0; z += 16) for (let x = x0; x <= -x0; x += 16) for (const h of boundsNear(land, x, z)) all.add(h);
  // (a lane between two hedges slips through between points far apart, and with it every field that opens on it: there the points it goes by are the lane)
  if (cell > LANE) for (const h of all) if (h.kind === 'track') for (let i = 0; i + 1 < h.line.length; i++) along(g, h.line[i], h.line[i + 1], (k) => void (lane[k] = 1));
  const felled = new Map<Bound, V2[]>();
  for (const { layer, at } of land.model.gone) if (layer === 'under' || layer === 'stones') for (const h of boundsNear(land, ...at)) if (h.kind === (layer === 'under' ? 'hedge' : 'wall') && alongLine(h.line, ...at).far < 0.3) felled.set(h, [...(felled.get(h) ?? []), at]);
  for (const h of all) {
    const gaps = [...(felled.get(h) ?? []), ...clearedIn(land, h)];
    shutBy(g, [h], (x, z) => (gaps.length ? [...gatesNear(land, x, z), ...gaps] : gatesNear(land, x, z)), ({ k, way, from, to }) => void (open(from) || open(to) || (b[k] |= 1 << way)));
  }
  return b;
}
/** Where works leave nothing standing of a hedge or a wall over more than one bush of it takes: places that a gate as wide as any could be at, or the middle of what is narrower. */
function clearedIn(land: Land, { kind, line }: Bound): V2[] {
  const out: V2[] = [], run: V2[] = [], end = (): void => {
    const edge = Math.min(5, run.length >> 1);
    if (run.length > 4) out.push(...run.slice(edge, Math.max(edge + 1, run.length - edge)));
    run.length = 0;
  };
  if (land.laid.length && (kind === 'hedge' || kind === 'wall')) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.ceil(len(bx - ax, bz - az) * 2);
    for (let q = 0; q < n; q++) {
      const x = lerp(ax, bx, q / n), z = lerp(az, bz, q / n);
      if (kind === 'hedge' ? isBarred(land, 'under', x, z, 0.03, 0.75) : isBarred(land, 'stones', x, z, 0.4, 0.4)) run.push([x, z]);
      else end();
    }
  }
  end();
  return out;
}
/** Points no farther apart than this follow a lane between two hedges, metres. */
const LANE = 4;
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
