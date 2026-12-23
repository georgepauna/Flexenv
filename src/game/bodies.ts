// What stands on the land as a body meets it: trunks, rocks, hedges and the faces of works, each an upright solid in the
// shapes Flexitect tells its colliders in. They are worked out plot by plot from what is strewn there, and kept, with the
// squares they are found by: what stops a body, what it stands on and what a ray meets are all asked of one list.
import pc from 'polygon-clipping';
import { boxOf, grown, meets, type MPoly, type P3, type Rect, type Ring, type Solid, type V2 } from '../geom';
import { floorOf } from '../land/works';
import { evenly, groundAt, openAt, wallsOf, type Wall } from '../land';
import { cutsIn } from '../land/sample';
import type { Laid, Land } from '../land/types';
import { atan2, clamp, cos, len, sin } from '../maths';
import { plantOf, VARIANTS } from '../flora';
import { ROCK_VARIANTS, ROCKS, rockOf } from '../rocks';
import { clipped } from '../rocks/cut';
import { EDGES, idOf, PLOT, PUT, strew, type Strewn } from '../scatter';
import { strewnIn } from '../scatter/held';
import { lieOf } from '../scatter/lie';
import { otherThan } from '../scatter/works';
import type { Collider, Role } from './types';

/** A step: what stands no higher is walked over. As the metrics Flexitect builds to unless it is told others. */
export const STEP = 0.35;
/** How far under its edge the face of a pit ends: whoever comes up a stair out of it has the edge within reach two treads before the top, a little more than a step over them. */
const LIP = 0.1;
/** A collider with what is asked of it a thousand times a frame worked out. */
export interface Body {
  solid: Collider;
  /** The kind of thing it is of: a species, a form of rock; none for a work. And what stone a rock is. */
  kind: string;
  stone?: string;
  box: Rect;
  foot: number;
  /** The height of its top at (x, z), and how much that rises in a metre along x and along z: a rock that lies on a slope is told as steps, and stood on as the slope it is. */
  top: number;
  x: number;
  z: number;
  gx: number;
  gz: number;
  /** One can stand on it. */
  bears: boolean;
  /** A prism's outline as plain numbers; the sine and cosine of a box's turn. */
  ring: Float64Array | null;
  s: number;
  c: number;
}

// ---- things ----
/** Rise over a leaned solid that is still told as one step. */
const TREAD = 0.3;
const FORMS = new Map<string, boolean>();
const isRock = (kind: string): boolean => {
  let r = FORMS.get(kind);
  if (r === undefined) FORMS.set(kind, (r = ROCKS.some((f) => f.id === kind)));
  return r;
};
const solidsOf = (kind: string, variant: number): readonly Solid[] => (isRock(kind) ? rockOf(kind, variant) : plantOf(kind, variant)).solids;
/** Takes points of a thing's own frame to where they stand: made as large as it is, turned about its upright, then leaned. */
export function poseOf(s: Strewn, i: number): (x: number, y: number, z: number) => P3 {
  const k = s.scale[i], c = cos(s.turn[i]) * k, n = sin(s.turn[i]) * k, X = s.at[i * 3], Y = s.at[i * 3 + 1], Z = s.at[i * 3 + 2], lx = s.lean[i * 2], lz = s.lean[i * 2 + 1];
  if (lx === 0 && lz === 0) return (x, y, z) => [X + x * c + z * n, Y + y * k, Z - x * n + z * c];
  // (the least turn that takes the upright to the way it leans)
  const l = len(lx, 1, lz), a = lx / l, b = 1 / l, d = lz / l, q = 1 / (1 + b);
  return (x, y, z) => {
    const u = x * c + z * n, v = y * k, w = z * c - x * n;
    return [X + (1 - a * a * q) * u + a * v - a * d * q * w, Y - a * u + b * v - d * w, Z - a * d * q * u + d * v + (1 - d * d * q) * w];
  };
}
const flat = (r: Ring): Float64Array => Float64Array.from(r.flat());
const bodyOf = (solid: Collider, kind: string, bears: boolean, foot: number, top: number, at: V2, slope: V2, box: Rect): Body => ({
  solid, kind, box, foot, top, x: at[0], z: at[1], gx: slope[0], gz: slope[1], bears, ring: solid.shape === 'prism' ? flat(solid.outline[0][0]) : null, s: solid.shape === 'box' ? sin(solid.yaw) : 0, c: solid.shape === 'box' ? cos(solid.yaw) : 1,
});
/** What a game hands over of its own, a body to each piece of it. */
export function bodiesFrom(solid: Solid): Body[] {
  const c = { ...solid, role: 'prop', of: '', storey: 0 } as Collider;
  if (c.shape === 'prism') return c.outline.map(([ring]) => ({ ...bodyOf(c, '', false, c.y - c.thick, c.y, ring[0], [0, 0], boxOf(ring)), ring: flat(ring) }));
  const [x, y, z] = c.at, r = c.shape === 'cylinder' ? c.radius : len(c.size[0], c.size[2]) / 2;
  return [bodyOf(c, '', false, y, y + (c.shape === 'cylinder' ? c.height : c.size[1]), [x, z], [0, 0], [x - r, z - r, x + r, z + r])];
}
/** The solids of one thing where it stands. Each is told upright: a trunk where it is at the height of a chest, a broad thing on a slope in strips across it, each at the height it has in its middle. */
function standing(s: Strewn, i: number, out: Body[]): void {
  const kind = s.kinds[s.kind[i]], solids = solidsOf(kind, s.variant[i]);
  if (!solids.length) return;
  const rock = isRock(kind), n = s.number[i], edge = kind === 'hedgebush' || (s.layer === 'stones' && n >= EDGES && n < PUT), k = s.scale[i], of = idOf(s, i), pose = poseOf(s, i), lx = s.lean[i * 2], lz = s.lean[i * 2 + 1], lean = len(lx, lz), floats = rock && ROCKS.some((f) => f.id === kind && f.floats);
  // (what lies about and is no higher than a step is stepped over, but a wall of such stones is a wall)
  if (s.layer === 'stones' && !edge && solids.every((q) => (q.shape === 'prism' ? q.y : q.at[1] + (q.shape === 'box' ? q.size[1] : q.height)) * k < STEP)) return;
  const had = out.length;
  for (const q of solids) {
    const y1 = q.shape === 'prism' ? q.y : q.at[1] + (q.shape === 'box' ? q.size[1] : q.height), y0 = q.shape === 'prism' ? q.y - q.thick : q.at[1], over = y0 * k > 1.6;
    const role: Role = edge ? 'rail' : s.layer === 'trees' ? 'post' : over ? 'floor' : 'prop', bears = rock || (s.layer === 'under' && kind !== 'hedgebush');
    // (on a slope the ground falls away under the lower side of it)
    const sunk = floats || y0 > 0.02 ? 0 : 0.2 + (q.shape === 'cylinder' ? q.radius : q.shape === 'box' ? Math.min(q.size[0], q.size[2]) : 0.6) * k * 0.4, tag = { role, of, storey: 0 as const };
    if (q.shape === 'cylinder') {
      const [x, , z] = pose(q.at[0], Math.min(y0 + q.height / 2, y0 + 1.2 / k), q.at[2]), foot = pose(q.at[0], y0, q.at[2])[1] - sunk, top = pose(q.at[0], y1, q.at[2])[1], r = q.radius * k;
      out.push(bodyOf({ shape: 'cylinder', at: [x, foot, z], radius: r, height: top - foot, ...tag }, kind, bears, foot, top, [x, z], [0, 0], [x - r, z - r, x + r, z + r]));
      continue;
    }
    const hx = q.shape === 'box' ? q.size[0] / 2 : 0, hz = q.shape === 'box' ? q.size[2] / 2 : 0, c = q.shape === 'box' ? cos(q.yaw) : 1, n2 = q.shape === 'box' ? sin(q.yaw) : 0;
    const own: Ring = q.shape === 'prism' ? q.outline[0][0] : ([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]] as Ring).map(([x, z]) => [q.at[0] + x * c + z * n2, q.at[2] - x * n2 + z * c]), mid = (y0 + y1) / 2, ring = own.map(([x, z]): V2 => {
      const p = pose(x, mid, z);
      return [p[0], p[2]];
    });
    let mx = 0, mz = 0;
    for (const [x, z] of own) (mx += x / own.length), (mz += z / own.length);
    const [tx, ty, tz] = pose(mx, y1, mz), [bx, by, bz] = pose(mx, y0, mz), topAt = (x: number, z: number): number => ty - lx * (x - tx) - lz * (z - tz), footAt = (x: number, z: number): number => by - lx * (x - bx) - lz * (z - bz);
    let lo = 0, hi = 0;
    if (lean > 1e-3) (lo = Infinity), (hi = -Infinity), ring.forEach(([x, z]) => ((lo = Math.min(lo, x * lx + z * lz)), (hi = Math.max(hi, x * lx + z * lz))));
    const strips = clamp(Math.ceil((hi - lo) / TREAD), 1, 8);
    if (strips === 1) {
      const p: V2 = [ring.reduce((a, v) => a + v[0], 0) / ring.length, ring.reduce((a, v) => a + v[1], 0) / ring.length], top = topAt(...p), foot = footAt(...p) - sunk - (hi - lo) / 2;
      const solid: Collider = q.shape === 'box' && lean < 0.01 ? { shape: 'box', at: [p[0], foot, p[1]], size: [q.size[0] * k, top - foot, q.size[2] * k], yaw: q.yaw + s.turn[i], ...tag } : { shape: 'prism', outline: [[ring]], y: top, thick: top - foot, ...tag, ...(lean > 1e-3 && { tops: ring.map(([x, z]) => topAt(x, z)) }) };
      out.push(bodyOf(solid, kind, bears, foot, top, p, [-lx, -lz], boxOf(ring)));
      continue;
    }
    for (let e = 0; e < strips; e++) {
      const from = lo + ((hi - lo) * e) / strips, to = lo + ((hi - lo) * (e + 1)) / strips, part = clipped(clipped(ring, lx, lz, to), -lx, -lz, -from);
      if (part.length < 3) continue;
      const m = (from + to) / 2 / (lean * lean), p: V2 = [lx * m, lz * m], top = topAt(...p), foot = footAt(...p) - sunk - (to - from) / 2;
      out.push(bodyOf({ shape: 'prism', outline: [[part]], y: top, thick: top - foot, ...tag, tops: part.map(([x, z]) => topAt(x, z)) }, kind, bears, foot, top, p, [-lx, -lz], boxOf(part)));
    }
  }
  if (s.stones) for (let j = had; j < out.length; j++) out[j].stone = s.stones[s.stone![i]];
}

// ---- works ----
const EVERYWHERE: Rect = [-Infinity, -Infinity, Infinity, Infinity];
/** How thick a face of a work is told, metres: into what it holds. */
const FACE = 0.3;
/** Boxes along a wall, longer than its points are apart wherever it runs straight and level. */
function faces(w: Wall, out: Body[]): void {
  const last = w.line.length - 1, side = w.holds === 'work' ? 1 : -1;
  for (let i = 0; i < last; ) {
    const [ax, az] = w.line[i], dx = w.line[i + 1][0] - ax, dz = w.line[i + 1][1] - az, l = len(dx, dz) || 1, ux = dx / l, uz = dz / l;
    let j = i + 1, top = Math.min(w.top[i], w.top[j]), foot = Math.min(w.foot[i], w.foot[j]);
    while (j < last) {
      const ex = w.line[j + 1][0] - w.line[j][0], ez = w.line[j + 1][1] - w.line[j][1];
      if (Math.abs(ux * ez - uz * ex) > 1e-3 * len(ex, ez) || ux * ex + uz * ez < 0 || Math.abs(w.top[j + 1] - top) > 0.12) break;
      j++, (top = Math.min(top, w.top[j])), (foot = Math.min(foot, w.foot[j]));
    }
    const [bx, bz] = w.line[j], long = len(bx - ax, bz - az);
    // (the work lies to the left of the line; the box stands in whatever is higher, its face on the line)
    const x = (ax + bx) / 2 + uz * side * (FACE / 2), z = (az + bz) / 2 - ux * side * (FACE / 2);
    if (top - foot > 0.05) face(w.of, x, z, long, foot - 0.3, top, atan2(-uz, ux), out);
    i = j;
  }
}
function face(of: string, x: number, z: number, long: number, foot: number, top: number, yaw: number, out: Body[]): void {
  const r = len(long, FACE) / 2;
  out.push(bodyOf({ shape: 'box', at: [x, foot, z], size: [long, top - foot, FACE], yaw, role: 'wall', of, storey: 0 }, '', false, foot, top, [x, z], [0, 0], [x - r, z - r, x + r, z + r]));
}
/** A length of the edge of a pit: the level way out of it, how high the ground at it is, and its floor. */
export interface Brim {
  of: string;
  a: V2;
  b: V2;
  out: V2;
  top: number;
  floor: number;
}
/** The edges of every pit, or of those that are wanted, but where another opens into it. */
export function brims(land: Land, wanted?: (l: Laid) => boolean): Brim[] {
  const all: Brim[] = [];
  for (const d of land.laid.some((l) => l.work.kind === 'pit') ? cutsIn(land, EVERYWHERE) : []) {
    const w = d.laid.work;
    if (w.kind !== 'pit' || (wanted && !wanted(d.laid))) continue;
    const floor = floorOf(d);
    let area = 0;
    w.outline.forEach(([ax, az], i) => ((area += ax * w.outline[(i + 1) % w.outline.length][1] - w.outline[(i + 1) % w.outline.length][0] * az)));
    const ring = area > 0 ? [...w.outline].reverse() : w.outline, line = evenly([...ring, ring[0]], 2);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], l = len(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, ox = -(bz - az) / (l || 1), oz = (bx - ax) / (l || 1);
      if (l < 1e-6 || openAt(land, mx + ox * 0.2, mz + oz * 0.2)) continue;
      // (at a corner that goes into it the ground beside the end of a length is open itself)
      const top = [[ax, az], [mx, mz], [bx, bz]].reduce((m, [x, z]) => (openAt(land, x + ox * 0.05, z + oz * 0.05) ? m : Math.min(m, groundAt(land, x + ox * 0.05, z + oz * 0.05))), Infinity);
      if (top < Infinity && top - floor > 0.05) all.push({ of: w.id, a: line[i], b: line[i + 1], out: [ox, oz], top, floor });
    }
  }
  return all;
}
/** An outline without its holes, in pieces that go in nowhere, since few engines take any other: cut across at every corner, along its longest side. */
function pieces(m: MPoly): Ring[] {
  const rings = m.flat(), out: Ring[] = [];
  let most = 0, c = 1, n = 0;
  for (const r of rings) r.forEach(([ax, az], i) => {
    const [bx, bz] = r[(i + 1) % r.length], l = len(bx - ax, bz - az);
    if (l > most) (most = l), (c = (bx - ax) / l), (n = (bz - az) / l);
  });
  const own = rings.map((r) => r.map(([x, z]): V2 => [x * c + z * n, z * c - x * n])), cuts = [...new Set(own.flat().map((p) => Math.round(p[1] * 1e4) / 1e4))].sort((a, b) => a - b);
  for (let q = 0; q + 1 < cuts.length; q++) {
    const v0 = cuts[q], v1 = cuts[q + 1], mid = (v0 + v1) / 2, over: [number, number, number][] = [];
    if (v1 - v0 < 1e-3) continue;
    for (const r of own) r.forEach(([au, av], i) => {
      const [bu, bv] = r[(i + 1) % r.length];
      if (av > mid === bv > mid) return;
      const at = (v: number): number => au + ((bu - au) * clamp((v - av) / (bv - av)));
      over.push([at(mid), at(v0), at(v1)]);
    });
    over.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i + 1 < over.length; i += 2) {
      const [, a, d] = over[i], [, b, e] = over[i + 1];
      if (b - a + e - d > 2e-3) out.push(([[a, v0], [b, v0], [e, v1], [d, v1]] as Ring).filter(([u], k, l) => Math.abs(u - l[(k + 1) % 4][0]) > 1e-4 || k % 2 === 1).map(([u, v]): V2 => [u * c - v * n, u * n + v * c]));
    }
  }
  return out;
}
/** The solids of each work of the land asked about last, of those that differ in works alone. */
const lasts = new WeakMap<Float32Array, { laid: readonly Laid[]; by: Map<string, Body[]> }>();
/** Everything that stops a body or bears one of what was built: faces, and a floor for each place a heightfield has an upright step or a hole. */
function built(land: Land): Body[] {
  const last = lasts.get(land.height), other = last ? otherThan(last.laid, land.laid) : null, by = new Map<string, Body[]>(), pits = land.laid.flatMap(({ work: w }) => (w.kind === 'pit' ? [w.outline] : []));
  // (one more house in a town changes the walls and floors of those it comes near, and to work out all of them would be seen)
  const near = other?.map((l) => grown(l.box, 1)) ?? [], named = new Set(other?.map((l) => l.work.id)), stays = new Set(other ? land.laid.filter((l) => last!.by.has(l.work.id) && !named.has(l.work.id) && !near.some((b) => meets(b, l.box))).map((l) => l.work.id) : []), lowest = new Map<string, number>();
  for (const { work: { id } } of land.laid) by.set(id, stays.has(id) ? last!.by.get(id)! : []);
  for (const w of wallsOf(land, (l) => !stays.has(l.work.id))) faces(w, by.get(w.of)!), lowest.set(w.of, Math.min(lowest.get(w.of) ?? Infinity, ...w.foot));
  for (const { of, a, b, out: [ox, oz], top, floor } of brims(land, (l) => !stays.has(l.work.id))) face(of, (a[0] + b[0]) / 2 + ox * (FACE / 2), (a[1] + b[1]) / 2 + oz * (FACE / 2), len(b[0] - a[0], b[1] - a[1]), floor - 0.3, Math.max(top - LIP, Math.min(top, floor + STEP + 0.01)), atan2(ox, oz), by.get(of)!);
  for (const d of cutsIn(land, EVERYWHERE)) {
    const w = d.laid.work;
    if ((w.kind !== 'level' && w.kind !== 'pool' && w.kind !== 'pit') || stays.has(w.id)) continue;
    const y = floorOf(d), thick = Math.max(0.3, y - (lowest.get(w.id) ?? y) + 0.3), holes = w.kind === 'pit' ? [] : pits.filter((p) => meets(boxOf(p), boxOf(w.outline)));
    for (const ring of pieces(holes.length ? pc.difference([w.outline], ...holes.map((p) => [p])) : [[w.outline]])) {
      const box = boxOf(ring);
      by.get(w.id)!.push(bodyOf({ shape: 'prism', outline: [[ring]], y, thick, role: 'floor', of: w.id, storey: 0 }, '', false, y - thick, y, [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], [0, 0], box));
    }
  }
  lasts.set(land.height, { laid: land.laid, by });
  return [...by.values()].flat();
}

// ---- kept, and found ----
/** Of so many plots the solids are kept: all of a land of 1.6 km, or what lies within some 850 m of a place. A wooded one takes a third of a megabyte. */
export const PLOTS = 700;
const CELLS = 16000;
/** Solids are found by squares of so many metres. */
export const CELL = 8;
/** Farther from a square than this nothing is told of it: who asks about a wider body asks more than one. */
export const CLOSE = 1;
interface Index {
  plots: Map<number, Body[]>;
  cells: Map<number, readonly Body[]>;
  works: Body[] | null;
  /** How far from its foot any solid of this land goes. */
  reach: number;
}
const kept = new WeakMap<Land, Index>(), NOTHING: readonly Body[] = [];
const reaches = new Map<string, number>();
/** Whether every variant of a kind has been grown or shaped, and measured. */
export const isMeasured = (kind: string): boolean => reaches.has(kind);
/** How far from its foot the solids of a kind go at scale 1. */
function reachOf(kind: string): number {
  let r = reaches.get(kind);
  if (r === undefined) {
    r = 0;
    for (let v = isRock(kind) ? ROCK_VARIANTS : VARIANTS; v--; ) for (const q of solidsOf(kind, v)) r = Math.max(r, q.shape === 'box' ? len(q.at[0], q.at[2]) + len(q.size[0], q.size[2]) / 2 : q.shape === 'cylinder' ? len(q.at[0], q.at[2]) + q.radius : q.outline[0][0].reduce((m, p) => Math.max(m, len(p[0], p[1])), 0));
    reaches.set(kind, r);
  }
  return r;
}
function indexOf(land: Land): Index {
  let x = kept.get(land);
  if (x) return x;
  const l = lieOf(land);
  let reach = 2;
  // (nothing the rules strew is made more than half as large again)
  for (const c of [...l.countries, l.sea]) for (const list of [c.kind.stand.trees, c.kind.stand.under, c.kind.stand.rocks.of, c.kind.stand.stones.of]) for (const [id] of list) reach = Math.max(reach, reachOf(id) * 1.5);
  for (const { work: w } of land.laid) if (w.kind === 'put') for (const t of w.things) reach = Math.max(reach, reachOf(t.kind) * (t.scale ?? 1) * 1.05);
  kept.set(land, (x = { plots: new Map(), cells: new Map(), works: null, reach }));
  return x;
}
export const reachIn = (land: Land): number => indexOf(land).reach;
export function worksIn(land: Land): readonly Body[] {
  if (!land.laid.length) return NOTHING;
  const x = indexOf(land);
  return (x.works ??= built(land));
}
/** The layers of what is strewn that have solids. */
export const SOLID = ['trees', 'rocks', 'under', 'stones'] as const;
/** The solids of what was strewn in a plot, by layer: what is strewn is the same list on every land that has the same there. */
const solid = new WeakMap<Strewn, Body[]>();
/** Whether the solids of a plot have been worked out. Of those that are kept, the one asked about longest ago is the first to go. */
export function isTold(land: Land, px: number, pz: number): boolean {
  const { plots } = indexOf(land), k = (px + 32768) * 65536 + pz + 32768, list = plots.get(k);
  return list !== undefined && (plots.delete(k), plots.set(k, list), true);
}
/** Whether the solids of all that was built are known, or all but those of a work or two: a house more makes nobody wait. */
export const worksTold = (land: Land): boolean => !land.laid.length || indexOf(land).works !== null || (otherThan(lasts.get(land.height)?.laid ?? [], land.laid)?.length ?? Infinity) < 4;
/** Whether the solids of all that stands in a plot are known, if not yet of this very land. */
export const isKnown = (land: Land, px: number, pz: number): boolean => SOLID.every((layer) => ((s) => s !== null && solid.has(s))(strewnIn(land, layer, px, pz)));
/** The solids of what has its foot in a plot: the same objects each time. */
export function bodiesOf(land: Land, px: number, pz: number): readonly Body[] {
  const x = indexOf(land), k = (px + 32768) * 65536 + pz + 32768;
  let list = x.plots.get(k);
  if (list) return list;
  // (a house laid or a tree felled while a game runs makes a new land, and nobody is to wait until all that stands about him has been worked out again)
  list = SOLID.flatMap((layer) => {
    const s = strew(land, layer, px, pz);
    let of = solid.get(s);
    if (!of) {
      solid.set(s, (of = []));
      for (let i = 0; i < s.count; i++) standing(s, i, of);
    }
    return of;
  });
  if (x.plots.size >= PLOTS) x.plots.delete(x.plots.keys().next().value!);
  x.plots.set(k, list);
  return list;
}
/** Every solid that comes within `CLOSE` metres of the square of ground a place is in. */
export function bodiesAt(land: Land, px: number, pz: number): readonly Body[] {
  const x = indexOf(land), i = Math.floor(px / CELL), j = Math.floor(pz / CELL), k = (i + 32768) * 65536 + j + 32768;
  let list = x.cells.get(k);
  if (list) return list;
  const box = grown([i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL], CLOSE), r = x.reach, out: Body[] = [];
  for (let b = Math.floor((box[1] - r) / PLOT); b <= Math.floor((box[3] + r) / PLOT); b++) for (let a = Math.floor((box[0] - r) / PLOT); a <= Math.floor((box[2] + r) / PLOT); a++) for (const q of bodiesOf(land, a, b)) if (meets(q.box, box)) out.push(q);
  for (const q of worksIn(land)) if (meets(q.box, box)) out.push(q);
  list = out.length ? out : NOTHING;
  if (x.cells.size >= CELLS) x.cells.delete(x.cells.keys().next().value!);
  x.cells.set(k, list);
  return list;
}
/** Every solid that comes into a box, each once. */
export function bodiesIn(land: Land, r: Rect): Body[] {
  const by = reachIn(land), out: Body[] = [];
  for (let pz = Math.floor((r[1] - by) / PLOT); pz <= Math.floor((r[3] + by) / PLOT); pz++) for (let px = Math.floor((r[0] - by) / PLOT); px <= Math.floor((r[2] + by) / PLOT); px++) for (const b of bodiesOf(land, px, pz)) if (meets(b.box, r)) out.push(b);
  for (const b of worksIn(land)) if (meets(b.box, r)) out.push(b);
  return out;
}

// ---- one of them ----
function insideFlat(r: Float64Array, x: number, z: number): boolean {
  let c = false;
  for (let n = r.length, i = 0, j = n - 2; i < n; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  return c;
}
/** Whether a place in plan is over a solid. */
export function over(b: Body, x: number, z: number): boolean {
  if (x < b.box[0] || x > b.box[2] || z < b.box[1] || z > b.box[3]) return false;
  if (b.ring) return insideFlat(b.ring, x, z);
  const q = b.solid, dx = x - b.x, dz = z - b.z;
  if (q.shape === 'cylinder') return dx * dx + dz * dz <= q.radius * q.radius;
  return q.shape === 'box' && Math.abs(dx * b.c - dz * b.s) <= q.size[0] / 2 && Math.abs(dx * b.s + dz * b.c) <= q.size[2] / 2;
}
export const topOf = (b: Body, x: number, z: number): number => b.top + (x - b.x) * b.gx + (z - b.z) * b.gz;
/** What `offBody` says: how far outside the solid a place is in plan (below 0 inside it), and the level way out of it. */
export const off = { far: 0, x: 0, z: 0 };
export function offBody(b: Body, x: number, z: number): number {
  const q = b.solid, dx = x - b.x, dz = z - b.z;
  if (q.shape === 'cylinder') {
    const d = Math.sqrt(dx * dx + dz * dz);
    (off.x = d > 1e-9 ? dx / d : 1), (off.z = d > 1e-9 ? dz / d : 0);
    return (off.far = d - q.radius);
  }
  if (q.shape === 'box') {
    const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, eu = Math.abs(u) - q.size[0] / 2, ev = Math.abs(v) - q.size[2] / 2;
    let nu = 0, nv = 0;
    if (eu > 0 || ev > 0) {
      const a = Math.max(eu, 0), c = Math.max(ev, 0), l = Math.sqrt(a * a + c * c);
      (nu = (u < 0 ? -a : a) / l), (nv = (v < 0 ? -c : c) / l), (off.far = l);
    } else if (eu > ev) (nu = u < 0 ? -1 : 1), (off.far = eu);
    else (nv = v < 0 ? -1 : 1), (off.far = ev);
    (off.x = nu * b.c + nv * b.s), (off.z = nv * b.c - nu * b.s);
    return off.far;
  }
  const r = b.ring!;
  let best = Infinity, nx = 1, nz = 0, ex = 1, ez = 0;
  for (let n = r.length, i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = r[j], az = r[j + 1], wx = r[i] - ax, wz = r[i + 1] - az, l2 = wx * wx + wz * wz || 1e-12, t = clamp(((x - ax) * wx + (z - az) * wz) / l2), px = x - ax - wx * t, pz = z - az - wz * t, d = px * px + pz * pz;
    if (d < best) (best = d), (nx = px), (nz = pz), (ex = wz), (ez = -wx);
  }
  const d = Math.sqrt(best), within = insideFlat(r, x, z);
  // (on the edge itself the way out is square to it)
  if (d < 1e-9) (nx = ex), (nz = ez);
  const l = Math.sqrt(nx * nx + nz * nz) || 1, k = d < 1e-9 ? (insideFlat(r, x + (ex / l) * 1e-4, z + (ez / l) * 1e-4) ? -1 : 1) : within ? -1 : 1;
  (off.x = (nx / l) * k), (off.z = (nz / l) * k);
  return (off.far = within ? -d : d);
}
