// Where something could be built. The whole land is gone over on its raster for ground that is level, dry and open; the best
// of it is then tried on the ground itself, turned eight ways, for how much earth would have to be moved.
import { boxOf, meets, rectangle, turned, type Rect, type V2 } from '../geom';
import { heightAt, riverAt, turnTo, waterAt } from '../land';
import type { Land } from '../land/types';
import { atan2, clamp, len, PI, smooth, tan, TAU } from '../maths';
import type { Work } from '../model';
import { hash, roll2 } from '../rng';
import { treesOver } from '../scatter';
import { goingOf } from './going';
import { reach } from './reach';
import type { Site } from './types';
import { DAMP, pointAt, type Going } from './wild';

export interface SiteOptions {
  /** The ground it needs, metres along its front and from front to back. */
  width: number;
  depth: number;
  /** How many (1): fewer are given where there is no room for more. */
  count?: number;
  /** Near a place, and no farther from it than so many metres; away from others, each by as much as it says. */
  near?: { at: V2; within: number };
  away?: { at: V2; by: number }[];
  /** Only where a body can walk to from here (`reach`): not over a wide river or on another island. */
  from?: V2;
  /** The steepest ground it may be put on, degrees (12). */
  slope?: number;
  /** With its front to the water, close over it: a harbour, a mill. Of any water, or of one kind. */
  byWater?: boolean | 'sea' | 'lake' | 'river';
  /** Only where no trees stand now; left out, they would be cleared, and count a little against a place. */
  clearOfTrees?: boolean;
  /** The way it must be turned. Left out, its front faces down the slope, or the sun where the ground is level. */
  turn?: number;
  /** Metres between any two of them, edge to edge; left out, as many as the longer side. */
  apart?: number;
  /** Other places of much the same worth. */
  seed?: number;
}
interface Try {
  x: number;
  z: number;
  worth: number;
  turn?: number;
  /** The level of the water before it. */
  over?: number;
}
/** How high over the water beside it a floor lies at the least, metres. */
const FREE = 1;

export function sitesFor(land: Land, o: SiteOptions): Site[] {
  const g = goingOf(land), { width, depth } = o, count = o.count ?? 1, half = len(width, depth) / 2, apart = (o.apart ?? Math.max(width, depth)) + half * 2, come = o.from && reach(land, o.from), tries = (o.byWater ? shoreTries(land, g, o) : openTries(land, g, o)).filter((t) => !come || come.has(t.x, t.z));
  // the best that lie well apart, more of them than were asked for, since some will not do on a closer look
  const crowd = Math.max(apart * 2, o.near ? 0 : Math.min(...land.model.size) * 0.3), first = spread(tries, apart * 0.6, Math.max(14, count * 4), crowd), sites: Site[] = [];
  for (const t of first) {
    const s = settled(land, g, t, o);
    if (s) sites.push(s);
  }
  return spread(sites.map((s) => ({ s, x: s.at[0], z: s.at[2], worth: s.worth })), apart, count, crowd).map((q) => q.s).sort((a, b) => b.worth - a.worth);
}
/** The best of a list, none within `apart` of another, and each the less liked the nearer it is to one that is taken already, out to `crowd` metres: so they are found all over a land and not all in its best valley. */
function spread<T extends { x: number; z: number; worth: number }>(list: readonly T[], apart: number, count: number, crowd: number): T[] {
  const out: T[] = [], near = list.map(() => Infinity);
  while (out.length < count) {
    let best = -1, most = -Infinity;
    list.forEach((t, i) => {
      if (near[i] < apart) return;
      const w = t.worth - 0.3 * smooth(crowd, apart, near[i]);
      if (w > most) (most = w), (best = i);
    });
    if (best < 0) break;
    const t = list[best];
    out.push(t), list.forEach((q, i) => (near[i] = Math.min(near[i], len(q.x - t.x, q.z - t.z))));
  }
  return out;
}
/** Whether a place may be thought of at all, and how it stands to what it is to be near to or away from, 0 to 1. */
function placed(o: SiteOptions, x: number, z: number): number {
  if (o.away?.some((a) => len(x - a.at[0], z - a.at[1]) < a.by)) return -1;
  if (!o.near) return 1;
  const d = len(x - o.near.at[0], z - o.near.at[1]) / Math.max(1, o.near.within);
  return d > 1 ? -1 : 1 - d;
}
/** Ground of the raster under a rectangle, as a plane through it: its height, how it falls, and how far the worst of it is off the plane. */
function planeOf(g: Going, x: number, z: number, r: number): { fall: V2; off: number; free: boolean } {
  const at = [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const, h: number[] = [];
  let free = true, mean = 0, a = 0, b = 0;
  for (const [i, j] of at) {
    const k = pointAt(g, x + i * r, z + j * r), y = g.high[k];
    if (g.deep[k] > DAMP || g.built[k]) free = false;
    h.push(y), (mean += y / 9), (a += (i * y) / 6), (b += (j * y) / 6);
  }
  return { fall: [a / r, b / r], off: at.reduce((m, [i, j], q) => Math.max(m, Math.abs(h[q] - mean - a * i - b * j)), 0), free };
}
function openTries(land: Land, g: Going, o: SiteOptions): Try[] {
  const { width, depth } = o, half = len(width, depth) / 2, [hx, hz] = [land.model.size[0] / 2 - half - 4, land.model.size[1] / 2 - half - 4], steep = tan((clamp(o.slope ?? 12, 0.5, 60) * PI) / 180), out: Try[] = [], seed = hash(o.seed ?? 0, 'sites'), r = Math.max(g.cell, half * 0.72);
  const step = Math.max(g.cell, Math.ceil((Math.min(width, depth) * 0.5) / g.cell) * g.cell, Math.ceil(Math.sqrt((hx * hz * 4) / 14000) / g.cell) * g.cell), sun = land.model.climate.latitude < 0 ? -1 : 1, floor = land.model.waters.sea ? Math.max(0, land.low) : land.low, relief = Math.max(1, land.high - floor), alp = 0.22 * smooth(40, 260, relief);
  for (let j = Math.ceil(-hz / step); j * step <= hz; j++) for (let i = Math.ceil(-hx / step); i * step <= hx; i++) {
    const x = i * step, z = j * step, near = placed(o, x, z);
    if (near < 0) continue;
    const k = pointAt(g, x, z);
    if (g.built[k] || g.shore[k] < half + 3) continue;
    const p = planeOf(g, x, z, r), s = len(p.fall[0], p.fall[1]);
    if (!p.free || s > steep) continue;
    const wet = g.shore[k] - half, trees = o.clearOfTrees || o.seed !== undefined || s < steep * 0.6 ? treesOver(land, x, z)[0] : 0.5;
    if (o.clearOfTrees && trees > 0.12) continue;
    // level and even first; then water not far, open sky, dry earth, a slope to the sun, no wood to clear, and among mountains the low ground
    const worth = 0.42 * (1 - s / steep) + 0.16 * (1 - clamp(p.off / (0.6 + half * 0.08))) + 0.12 * smooth(900, 120, wet) * smooth(4, 18, wet) + 0.08 * (land.open[k] / 255) - 0.25 * smooth(195, 240, land.damp[k]) + 0.04 * clamp((-p.fall[1] * sun) / 0.1, -1, 1) - 0.07 * trees - alp * smooth(0.1, 0.6, (g.high[k] - floor) / relief) + (o.near ? 0.3 * near : 0) + 0.1 * roll2(seed, i, j) * (o.seed === undefined ? 0.2 : 1);
    out.push({ x, z, worth });
  }
  return out;
}
function shoreTries(land: Land, g: Going, o: SiteOptions): Try[] {
  const { width, depth, byWater: of } = o, half = len(width, depth) / 2, [hx, hz] = [land.model.size[0] / 2 - half - 4, land.model.size[1] / 2 - half - 4], out: Try[] = [], seed = hash(o.seed ?? 0, 'sites'), skip = Math.max(1, Math.floor((width * 0.35) / g.cell)), steep = tan((clamp(o.slope ?? 20, 0.5, 60) * PI) / 180);
  for (let j = 2; j < g.nz - 2; j++) for (let i = 2; i < g.nx - 2; i++) {
    const k = j * g.nx + i;
    if ((i + j * 3) % skip || g.deep[k] > DAMP || !(g.deep[k - 1] > DAMP || g.deep[k + 1] > DAMP || g.deep[k - g.nx] > DAMP || g.deep[k + g.nx] > DAMP)) continue;
    // the way out over the water, as the shore runs over some length of it
    let nx = 0, nz = 0;
    const w = clamp(Math.round(width / 2 / g.cell), 1, 8);
    for (let b = -w; b <= w; b++) for (let a = -w; a <= w; a++) if (i + a >= 0 && j + b >= 0 && i + a < g.nx && j + b < g.nz && g.deep[k + b * g.nx + a] > DAMP) (nx += a), (nz += b);
    const l = len(nx, nz);
    if (l < 1) continue;
    (nx /= l), (nz /= l);
    let x = g.x0 + i * g.cell, z = g.z0 + j * g.cell, water = waterAt(land, x + nx * g.cell, z + nz * g.cell);
    const kind = water?.kind;
    if (!water || kind === 'pool' || (typeof of === 'string' && kind !== of) || (kind === 'river' && (riverAt(land, x + nx * g.cell, z + nz * g.cell)?.width ?? 0) < 3)) continue;
    const back = depth / 2 + 1.5;
    (x -= nx * back), (z -= nz * back);
    if (Math.abs(x) > hx || Math.abs(z) > hz) continue;
    const near = placed(o, x, z);
    if (near < 0) continue;
    const p = planeOf(g, x, z, Math.max(g.cell, Math.min(width, depth) * 0.42)), m = pointAt(g, x, z), up = g.high[m] - water.level, s = len(p.fall[0], p.fall[1]);
    if (!p.free || s > steep || up > 6 + depth * 0.1 || up < 0.1) continue;
    const off = pointAt(g, x + nx * (back + 14), z + nz * (back + 14)), deep = g.deep[off];
    out.push({ x, z, turn: atan2(nx, nz), over: water.level, worth: 0.4 * (1 - s / steep) + 0.2 * smooth(5, 1.2, up) + 0.14 * smooth(0.3, 2.2, deep) + 0.1 * smooth(0, 3, g.shore[m] < 0 ? 0 : 3) - 0.1 * clamp(p.off / 2) + (o.near ? 0.3 * near : 0) + 0.1 * roll2(seed, i, j) * (o.seed === undefined ? 0.2 : 1) });
  }
  return out;
}

/** A place tried on the ground itself: turned to where the least earth is moved, nudged about, and reckoned up; null if it will not do. */
function settled(land: Land, g: Going, t: Try, o: SiteOptions): Site | null {
  const { width, depth } = o, steep = o.slope ?? (o.byWater ? 20 : 12), sun = land.model.climate.latitude < 0 ? PI : 0, high = (x: number, z: number): number => heightAt(land, x, z), N = 5;
  const under = (x: number, z: number, turn: number): { y: number; cut: number; fill: number; slope: number } => {
    const h: number[] = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [a, b] = turned([(i / (N - 1) - 0.5) * width, (j / (N - 1) - 0.5) * depth], turn);
      h.push(high(x + a, z + b));
    }
    const mean = h.reduce((s, v) => s + v, 0) / h.length, y = t.over === undefined ? mean : Math.max(mean, t.over + FREE), each = (width * depth) / h.length;
    let cut = 0, fill = 0, most = 0;
    h.forEach((v, q) => {
      v > y ? (cut += (v - y) * each) : (fill += (y - v) * each);
      if (q % N) most = Math.max(most, Math.abs(v - h[q - 1]) / (width / (N - 1)));
      if (q >= N) most = Math.max(most, Math.abs(v - h[q - N]) / (depth / (N - 1)));
    });
    return { y, cut, fill, slope: (atan2(most, 1) * 180) / PI };
  };
  let { x, z } = t;
  const p = planeOf(g, x, z, Math.max(g.cell, Math.min(width, depth) * 0.42)), s = len(p.fall[0], p.fall[1]), down = s > 0.03 ? turnTo([-p.fall[0], -p.fall[1]]) : sun, fixed = o.turn ?? t.turn, turns = fixed !== undefined ? [fixed] : [down, ...[1, 2, 3, 4, 5, 6, 7].map((q) => down + (q * TAU) / 8)];
  let best = Infinity, turn = turns[0], is = under(x, z, turn);
  for (const [q, a] of turns.entries()) {
    const u = q ? under(x, z, a) : is, away = Math.min(q, 8 - q), cost = (u.cut + u.fill) / (width * depth) + 0.1 * away;
    if (cost < best) (best = cost), (turn = a), (is = u);
  }
  if (!o.byWater) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const u = under(x + a * width * 0.25, z + b * width * 0.25, turn);
    if ((u.cut + u.fill) * 1.1 < is.cut + is.fill && placed(o, x + a * width * 0.25, z + b * width * 0.25) >= 0) {
      (x += a * width * 0.25), (z += b * width * 0.25), (is = u);
      break;
    }
  }
  if (is.slope > steep * 1.6) return null;
  // nothing of it stands in water, nor so low by a river that a flood would come in, nor on what was built
  const ring = rectangle([x, z], width + 1, depth + 1, turn), box = boxOf(ring);
  for (let i = 0; i < 4; i++) for (let q = 0; q < 4; q++) {
    const a = ring[i], b = ring[(i + 1) % 4], ex = a[0] + ((b[0] - a[0]) * q) / 4, ez = a[1] + ((b[1] - a[1]) * q) / 4, r = riverAt(land, ex, ez), w = waterAt(land, ex, ez);
    if ((w && !(o.byWater && w.depth < 0.8)) || (r && !o.byWater && is.y < r.level + 0.6)) return null;
  }
  if (land.laid.some((l) => l.work.kind !== 'clear' && l.work.kind !== 'lay' && l.work.kind !== 'put' && l.work.kind !== 'cover' && touches(l.work, l.box, box, ring, x, z, len(width, depth) / 2))) return null;
  const k = pointAt(g, x, z), y = is.y, access = accessOf(g, [x, z], y, turn, width, depth);
  return { at: [x, y, z], turn: turn > PI ? turn - TAU : turn, width, depth, cut: is.cut, fill: is.fill, slope: is.slope, toWater: Math.max(0, g.shore[k] - (o.byWater ? depth / 2 : 0)), access, worth: clamp(t.worth - 0.12 * best + 0.1) };
}
function touches(w: Work, box: Rect, mine: Rect, ring: V2[], x: number, z: number, half: number): boolean {
  if (!meets(box, mine)) return false;
  if (w.kind !== 'way' && w.kind !== 'channel') return true;
  const line = w.line;
  for (let i = 0; i + 1 < line.length; i++) {
    const dx = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1], u = clamp(((x - line[i][0]) * dx + (z - line[i][1]) * dz) / (dx * dx + dz * dz || 1));
    if (len(line[i][0] + dx * u - x, line[i][1] + dz * u - z) < half + w.width / 2 + 1) return true;
  }
  return ring.some(([a, b]) => line.some(([c, d]) => len(a - c, b - d) < w.width));
}
/** The way it is easiest come to by: the gentlest and driest of sixteen, its front before any other as good. */
function accessOf(g: Going, at: V2, y: number, turn: number, width: number, depth: number): V2 {
  let best = Infinity, way: V2 = turned([0, 1], turn);
  for (let q = 0; q < 16; q++) {
    const a = (q * TAU) / 16, own = turned([0, 1], a), v = turned([0, 1], turn + a), edge = Math.min(Math.abs(own[0]) > 1e-6 ? width / 2 / Math.abs(own[0]) : Infinity, Math.abs(own[1]) > 1e-6 ? depth / 2 / Math.abs(own[1]) : Infinity);
    let most = 0, wet = 0, last = y;
    for (let d = 6; d <= 48; d += 6) {
      const k = pointAt(g, at[0] + v[0] * (edge + d), at[1] + v[1] * (edge + d));
      (most = Math.max(most, Math.abs(g.high[k] - last) / 6)), (last = g.high[k]);
      if (g.deep[k] > DAMP) wet = Math.max(wet, 1 - d / 60);
    }
    const cost = most + wet * 2 + 0.12 * (1 - own[1]);
    if (cost < best - 1e-9) (best = cost), (way = v);
  }
  return way;
}
/** What has to be done to the ground for something to stand on a site: made level with a bank down to the land round it, and cleared of what grows and lies there. For a structure of Flexitect's use `worksFor`, which knows its cellars and its yard. */
export function workFor(s: Site, id = 'site'): Work[] {
  const outline = rectangle([s.at[0], s.at[2]], s.width, s.depth, s.turn);
  return [{ id: `${id}/level`, of: id, kind: 'level', outline, y: s.at[1], skirt: { slope: 28 } }, { id: `${id}/clear`, of: id, kind: 'clear', outline: [[outline]], margin: 2 }];
}
