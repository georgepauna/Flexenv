// The water of a tile. Every body lies at its own level to the last digit and goes on under the ground, which cuts its
// shore; a river falls along its line and carries how it runs; between two waters of different level no triangle reaches
// across. Where a river is too narrow for the squares of a level it is a ribbon along its line, and where it falls, a sheet.
import type { V2 } from '../geom';
import { LATTICE, stepOf } from '../land';
import { bodyAt, buried, cutsIn, drowned, DUG, flooded, groundAt, levelBeside, RIMMED, rimmedOf, RIVER, slimTo, standsAt, streamsOf, wet, wetAt, type Stream } from '../land/sample';
import { DRY, LAKE, NONE, SEA, type Land, type River, type Tile } from '../land/types';
import { cutAt, type Done } from '../land/works';
import { clamp, len, lerp } from '../maths';
import type { Now } from '../sky/types';
import { clipped, splitBy, squaresOn } from './cut';
import type { Buffers, Mesh, Paint } from './types';

export interface WaterOptions {
  /** With the tide and the flood of a moment; left out, at its mean. */
  now?: Now;
  /** Draw the water that stands in pits too: what was built round one mostly draws its own. */
  pits?: boolean;
}
/** Numbers a vertex has here: place, level, depth, flow in x and z, whose. */
const W = 7;
/** How far over its level the ground may be and a square still have water under it, so that waves and tide find it there: by whose it is. */
const RISE = [1.2, 0.35, 0.15, 0.1];
const SAME = 0.02, TIED = 0.25;

export function waterMesh(land: Land, tile: Tile, o: WaterOptions = {}): Mesh | null {
  const m = LATTICE + 1, M = m * m, s = stepOf(land, tile), x0 = tile.i * LATTICE * s, z0 = tile.j * LATTICE * s, rim = rimmedOf(land, tile), rect = [x0, z0, x0 + LATTICE * s, z0 + LATTICE * s] as const, [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2];
  const sink = new Sink(), who = new Int32Array(M), level = new Float32Array(M), flow = new Float32Array(M * 2), cuts = cutsIn(land, [...rect]).filter((d) => !drowned(land, d) && !flooded(land, d, o.now)), slim = tile.level ? s : 0;
  let any = false;
  for (let k = 0; k < M; k++) {
    const x = x0 + (k % m) * s, z = z0 + ((k / m) | 0) * s, w = wetAt(land, x, z, o.now, slim);
    if (w === NONE || wet.dug?.cuts) continue;
    (any = true), (who[k] = w), (level[k] = wet.level);
    if (wet.hit) {
      const { s: r, i, t, far, half } = wet.hit, dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], l = len(dx, dz) || 1, v = lerp(r.river.speed[i], r.river.speed[i + 1], t) * clamp(1 - (far / half) * (far / half), 0.1, 1);
      (flow[k * 2] = (dx / l) * v), (flow[k * 2 + 1] = (dz / l) * v);
    } else if (wet.way) (flow[k * 2] = wet.way[0]), (flow[k * 2 + 1] = wet.way[1]);
  }
  const ground = (k: number): number => rim[(((k / m) | 0) + 1) * RIMMED + (k % m) + 1], mark = cuts.length ? new Uint8Array(LATTICE * LATTICE) : null, flat = (w: number): number => (w >= DUG ? 3 : w >= RIVER ? 2 : w === SEA ? 0 : 1);
  if (mark) for (const d of cuts) squaresOn(d.ring, x0, z0, s, mark);
  if (any) {
    const own = new Int32Array(M).fill(-1), beyond = new Map<number, number>(), at = [0, 0, 0, 0], corner = [0, 1, m, m + 1], done = [false, false, false, false], has = [false, false, false, false], hangs = [false, false, false, false];
    for (let j = 0; j < LATTICE; j++)
      for (let i = 0; i < LATTICE; i++) {
        const a = j * m + i;
        if (!(who[a] || who[a + 1] || who[a + m] || who[a + m + 1]) || Math.abs(x0 + (i + 0.5) * s) > hx || Math.abs(z0 + (j + 0.5) * s) > hz) continue;
        done.fill(false);
        const under = (q: number): boolean => who[q] !== 0 && ground(q) < level[q], some = under(a) || under(a + 1) || under(a + m) || under(a + m + 1);
        for (let c = 0; c < 4; c++) {
          const k = a + corner[c], w = who[k];
          if (!w || done[c]) continue;
          // the corners that are of one water with this one: a river and what it comes to, but never two sides of a fall
          let wetted = false, split = false;
          for (let e = 0; e < 4; e++) {
            const q = a + corner[e], v = who[q];
            has[e] = v !== 0 && (v === w || (!fallen(v, w) && Math.abs(level[q] - level[k]) <= (v >= RIVER || w >= RIVER ? TIED : SAME)));
            // (what is only there for waves to come up to gives way to water that is there)
            if (has[e]) (done[e] = true), (wetted ||= under(q) || (!some && ground(q) < level[q] + RISE[flat(v)]));
            else if (fallen(v, w)) split = true;
          }
          if (!wetted) continue;
          for (let e = 0; e < 4; e++) {
            // (a corner that is not this water's own has a point of its own there, as this one would go on under the bank)
            const q = a + corner[e], name = w * 8192 + q;
            // (in the wide squares of what is far off a lake by a drop would stand out over it)
            hangs[e] = slim > 0 && w < RIVER && w !== SEA && !has[e] && ground(q) < level[k] - 1;
            const was = has[e] ? own[q] : (beyond.get(name) ?? -1);
            if (was >= 0) {
              at[e] = was;
              continue;
            }
            const x = x0 + (q % m) * s, z = z0 + ((q / m) | 0) * s, beside = has[e] ? level[q] : w >= RIVER && w < DUG ? levelBeside(land, w, x, z) : level[k], y = beside === beside ? beside : level[k], f = has[e] ? q : k;
            at[e] = sink.vertex(x, z, y, y - ground(q), flow[f * 2], flow[f * 2 + 1], flat(has[e] ? who[q] : w));
            if (has[e]) own[q] = at[e];
            else beyond.set(name, at[e]);
          }
          const ends = slim && w >= RIVER && w < DUG ? startOf(land, w, s) : null, edge = split && w >= RIVER && w < DUG ? lipOf(land, w, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s) : null, cut = mark !== null && mark[j * LATTICE + i] === 1;
          if (!cut && mark && cutAt(cuts, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s)) continue;
          const one = !(hangs[0] || hangs[1] || hangs[2]), two = !(hangs[1] || hangs[2] || hangs[3]);
          if (!cut && !edge && !ends) {
            if (one) sink.index.push(at[0], at[2], at[1]);
            if (two) sink.index.push(at[1], at[2], at[3]);
            continue;
          }
          for (const t of [...(one ? [[at[0], at[2], at[1]]] : []), ...(two ? [[at[1], at[2], at[3]]] : [])]) {
            let p = t.flatMap((v) => sink.at.slice(v * W, v * W + W));
            if (edge) p = clipped(p, edge[0], edge[1], edge[2], W);
            if (ends) p = clipped(p, ends[0], ends[1], ends[2], W);
            if (cut) sink.cut(p, cuts, null);
            else sink.fan(p);
          }
        }
      }
  }
  // what stands in walls, or in a pit, ends at their outline
  if (mark) for (const d of cuts) {
    if (!d.wets || (d.laid.work.kind === 'pit' && !o.pits)) continue;
    const y = d.laid.work.kind === 'pit' ? d.y - d.laid.work.water! : standsAt(land, d, o.now), deep = y - d.y + (d.laid.work as { depth: number }).depth, own = new Uint8Array(LATTICE * LATTICE), b = d.laid.box;
    squaresOn(d.ring, x0, z0, s, own);
    for (let j = Math.max(0, Math.floor((b[1] - z0) / s)); j < Math.min(LATTICE, Math.ceil((b[3] - z0) / s)); j++)
      for (let i = Math.max(0, Math.floor((b[0] - x0) / s)); i < Math.min(LATTICE, Math.ceil((b[2] - x0) / s)); i++) {
        const x = x0 + i * s, z = z0 + j * s, v = (a: number, c: number): number[] => [x + a * s, z + c * s, y, deep, 0, 0, 3];
        if (own[j * LATTICE + i] === 0 && cutAt(cuts, x + s / 2, z + s / 2) !== d) continue;
        for (const p of [[...v(0, 0), ...v(0, 1), ...v(1, 0)], [...v(1, 0), ...v(0, 1), ...v(1, 1)]]) mark[j * LATTICE + i] ? sink.cut(p, cuts, d) : sink.fan(p);
      }
  }
  const falls = new Sink();
  for (const r of streamsOf(land)) {
    if (slim) ribbon(land, r, s, rect, o.now?.state.flood ?? 0, sink);
    for (const f of fallsOf(r.river)) {
      const x = r.x[f.at], z = r.z[f.at];
      if (x >= rect[0] && x < rect[2] && z >= rect[1] && z < rect[3]) fall(land, r, f, s, falls);
    }
  }
  if (!sink.index.length && !falls.index.length) return null;
  const parts: Record<string, Buffers> = { water: sink.buffers() }, paints: Record<string, Paint> = { water: { color: land.model.waters.tint, kind: 'water' } };
  if (falls.index.length) (parts.fall = falls.buffers()), (paints.fall = { color: '#dfe9ea', kind: 'water', both: true });
  return { groups: [{ name: `water/${tile.level}/${tile.i}/${tile.j}`, layer: 'water', parts }], paints, triangles: (sink.index.length + falls.index.length) / 3, lod: tile.level };
}
/** How far out from its lip a fall comes down at a level. */
export const reachOf = (r: River, { at, top }: River['falls'][number], y: number): number => Math.max(len(r.line[at + 1][0] - r.line[at][0], r.line[at + 1][1] - r.line[at][1]), Math.sqrt((top - y) / 4.905) * clamp(r.speed[at], 0.6, 6) * 0.8);
/** The last of the falls of a river that its `n`th goes down: a ledge that the water shoots out over does not hold it. */
export function lastOf(r: River, n: number): number {
  const f = r.falls[n], [x, z] = r.line[f.at];
  let last = n;
  for (let k = n + 1; k < r.falls.length && r.falls[k].at > f.at && len(r.line[r.falls[k].at][0] - x, r.line[r.falls[k].at][1] - z) < reachOf(r, f, r.falls[last].foot); k++) last = k;
  return last;
}
/** Whether two are the same river's, above and below a fall. */
const fallen = (a: number, b: number): boolean => a !== b && a >= RIVER && b >= RIVER && a < DUG && b < DUG && (a - RIVER) >> 5 === (b - RIVER) >> 5;
/** The line a leg of a river ends on, above a fall near a place or below one: what of a square is past it is the other leg's. */
function lipOf(land: Land, who: number, x: number, z: number): [number, number, number] | null {
  const r = streamsOf(land)[(who - RIVER) >> 5], leg = (who - RIVER) & 31;
  let best = Infinity, out: [number, number, number] | null = null;
  for (const { at } of r.river.falls) {
    const above = r.leg[at] === leg + 1;
    if (!above && r.leg[at] !== leg) continue;
    const ax = r.x[at], az = r.z[at], d = len(ax - x, az - z), i = Math.max(1, at), dx = r.x[i] - r.x[i - 1], dz = r.z[i] - r.z[i - 1], l = len(dx, dz) || 1, k = (above ? 1 : -1) / l;
    if (d < best) (best = d), (out = [dx * k, dz * k, (dx * ax + dz * az) * k]);
  }
  return out;
}
/** Where a river stops being a ribbon at a level, as the side of a line its squares lie on. */
function startOf(land: Land, who: number, step: number): [number, number, number] | null {
  const r = streamsOf(land)[(who - RIVER) >> 5], i = slimTo(r, step);
  if (i <= 0 || i + 1 >= r.x.length) return null;
  const dx = r.x[i + 1] - r.x[i - 1], dz = r.z[i + 1] - r.z[i - 1], l = len(dx, dz) || 1;
  return [-dx / l, -dz / l, -(dx * r.x[i] + dz * r.z[i]) / l];
}

class Sink {
  at: number[] = [];
  index: number[] = [];
  /** Falls only: their own way out and where on the sheet. */
  way: number[] = [];
  uv: number[] = [];
  vertex(x: number, z: number, y: number, depth: number, fx: number, fz: number, whose: number): number {
    return this.at.push(x, z, y, depth, fx, fz, whose) / W - 1;
  }
  fan(p: readonly number[]): void {
    const n = p.length / W, first = this.at.length / W;
    if (n < 3) return;
    for (const v of p) this.at.push(v);
    for (let e = 1; e + 1 < n; e++) this.index.push(first, first + e, first + e + 1);
  }
  /** Those pieces of a triangle that lie in one of the things that cut the ground, or in none of them. */
  cut(p: readonly number[], cuts: readonly Done[], into: Done | null): void {
    const n = p.length / W;
    // (a clipped triangle may have more than three corners)
    for (let c = 1; c + 1 < n; c++) {
      const v = [0, c, c + 1].map((k) => p.slice(k * W, k * W + W)), ux = v[1][0] - v[0][0], uz = v[1][1] - v[0][1], vx = v[2][0] - v[0][0], vz = v[2][1] - v[0][1], det = ux * vz - uz * vx;
      if (Math.abs(det) < 1e-9) continue;
      for (const q of splitBy(v.flatMap((k) => [k[0], k[1]]), cuts)) {
        let cx = 0, cz = 0;
        for (let e = 0; e < q.length; e += 2) (cx += (q[e] * 2) / q.length), (cz += (q[e + 1] * 2) / q.length);
        if (cutAt(cuts, cx, cz) !== into) continue;
        const out: number[] = [];
        for (let e = 0; e < q.length; e += 2) {
          const x = q[e] - v[0][0], z = q[e + 1] - v[0][1], a = (x * vz - z * vx) / det, b = (z * ux - x * uz) / det;
          out.push(q[e], q[e + 1]);
          for (let k = 2; k < W; k++) out.push(v[0][k] + (v[1][k] - v[0][k]) * a + (v[2][k] - v[0][k]) * b);
        }
        this.fan(out);
      }
    }
  }
  buffers(): Buffers {
    const n = this.at.length / W, b = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3).fill(1), uv: new Float32Array(n * 2), depth: new Float32Array(n), flow: new Float32Array(n * 2), whose: new Uint8Array(n), index: Uint32Array.from(this.index) };
    const { at, way, uv } = this, sheet = way.length > 0;
    for (let k = 0; k < n; k++) {
      const q = k * W, x = at[q], z = at[q + 1];
      (b.position[k * 3] = x), (b.position[k * 3 + 1] = at[q + 2]), (b.position[k * 3 + 2] = z);
      (b.normal[k * 3] = sheet ? way[k * 3] : 0), (b.normal[k * 3 + 1] = sheet ? way[k * 3 + 1] : 1), (b.normal[k * 3 + 2] = sheet ? way[k * 3 + 2] : 0);
      (b.uv[k * 2] = sheet ? uv[k * 2] : x), (b.uv[k * 2 + 1] = sheet ? uv[k * 2 + 1] : z);
      (b.depth[k] = at[q + 3]), (b.flow[k * 2] = at[q + 4]), (b.flow[k * 2 + 1] = at[q + 5]), (b.whose[k] = at[q + 6]);
    }
    return b;
  }
}

/** A river too narrow for the squares of a level, along its line: three points across, cut off at the sides of the tile. */
function ribbon(land: Land, r: Stream, s: number, rect: readonly [number, number, number, number], flood: number, sink: Sink): void {
  const n = r.x.length, end = Math.min(n - 1, slimTo(r, s)), into = r.into >= 0 ? streamsOf(land)[r.into] : null, last = r.at[n - 1];
  if (end < 1) return;
  const near = (i: number): boolean => r.x[i] > rect[0] - 4 * s && r.x[i] < rect[2] + 4 * s && r.z[i] > rect[1] - 4 * s && r.z[i] < rect[3] + 4 * s;
  // a point where nothing of it shows: under a lake or the sea, in the river it comes to, or under what was laid over it
  const hidden = (i: number): boolean => {
    if (into && last - r.at[i] < into.half[into.half.length - 1]) return true;
    const b = bodyAt(land, r.x[i], r.z[i]), still = b === NONE ? DRY : b === SEA ? 0 : land.lakes[b - LAKE].level;
    return (still > DRY / 2 && r.river.level[i] <= still + 0.02 && groundAt(land, r.x[i], r.z[i]) < still - r.depth[i] * 1.05) || buried(land, r, i);
  };
  let was: { p: number[][]; i: number } | null = null;
  for (let i = 0; i <= end; i++) {
    // (points closer together than the level can show are passed over, the same ones in every tile)
    const lip = r.leg[i] !== (i ? r.leg[i - 1] : 0), foot = i > 0 && r.leg[i - 1] !== (i > 1 ? r.leg[i - 2] : 0);
    if (i && i !== end && !lip && !foot && !(Math.floor(r.at[i] / s) > Math.floor(r.at[i - 1] / s))) continue;
    if (!near(i)) {
      was = null;
      continue;
    }
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = len(dx, dz) || 1, half = Math.max(r.river.width[i] / 2, s * 0.14), v = r.river.speed[i], y = r.river.level[i] + flood;
    const p = [-1, 0, 1].map((side) => [r.x[i] - (dz / l) * half * side, r.z[i] + (dx / l) * half * side, y, side ? 0 : r.depth[i], (dx / l) * v * (side ? 0.2 : 1), (dz / l) * v * (side ? 0.2 : 1), 2]);
    const from: { p: number[][]; i: number } | null = was;
    was = lip && i ? null : { p, i };
    if (from && !(hidden(from.i) && hidden(i))) for (let q = 0; q < 2; q++) {
      // (seen from above, left of the way is the lesser side)
      let piece = [from.p[q], from.p[q + 1], p[q + 1], p[q]].flat();
      piece = clipped(clipped(clipped(clipped(piece, 1, 0, rect[2], W), -1, 0, -rect[0], W), 0, 1, rect[3], W), 0, -1, -rect[1], W);
      sink.fan(piece);
    }
    // the lip ends one leg and the foot begins the next
    if (lip && i) was = null;
  }
}
/** What comes down a fall: the way it goes and how fast it leaves the lip, half how wide it is, and its strands from one side to the other: where each begins, how far from the middle (-1 to 1), and its path, metres out and height. */
export interface Strands { way: V2; v: number; half: number; strands: { x: number; z: number; u: number; path: V2[] }[] }
/**
 * A fall: water that leaves the lip as fast as the river runs and comes down clear of the rock, or over it where that slopes,
 * to the pool at its foot. It bows out in the middle, where the water is fastest.
 */
export function strandsOf(land: Land, r: Stream, f: River['falls'][number], cols: number): Strands {
  const i = f.at, x = r.x[i], z = r.z[i], dx = r.x[i + 1] - x, dz = r.z[i + 1] - z, run = len(dx, dz) || 1, way: V2 = [dx / run, dz / run], half = r.half[i], v = clamp(r.river.speed[i], 0.6, 6), STEP = 0.12;
  return { way, v, half, strands: Array.from({ length: cols + 1 }, (_, c) => {
    const u = (c / cols) * 2 - 1, ax = x - way[1] * half * u, az = z + way[0] * half * u, fast = v * (1 - 0.45 * u * u), path: V2[] = [[0, f.top]];
    // how far out it is at each height, taken as it goes: falling free, or lying on what it falls over
    for (let e = STEP, y = f.top; y > f.foot && e < run + 12; e += STEP) {
      const t = e / fast, free = f.top - 4.905 * t * t, rock = groundAt(land, ax + way[0] * e, az + way[1] * e) + 0.1;
      (y = Math.max(f.foot, Math.min(y, Math.max(free, rock)))), path.push([e, y]);
    }
    path.push([path[path.length - 1][0] + 0.02, f.foot - 0.05]);
    return { x: ax, z: az, u, path };
  }) };
}
/** Places evenly along a path, `rows` + 1 of them: metres out, height, the way it goes there, out and up, how long that is, and metres of path so far. */
export interface Step { e: number; y: number; out: number; up: number; long: number; at: number }
export function stepsOn(path: V2[], rows: number): Step[] {
  const l = new Float64Array(path.length), out: Step[] = [];
  for (let q = 1; q < path.length; q++) l[q] = l[q - 1] + len(path[q][0] - path[q - 1][0], path[q][1] - path[q - 1][1]);
  for (let q = 0, k = 0; q <= rows; q++) {
    const at = (l[path.length - 1] * q) / rows;
    while (k + 2 < path.length && l[k + 1] < at) k++;
    const t = clamp((at - l[k]) / (l[k + 1] - l[k] || 1)), e = lerp(path[k][0], path[k + 1][0], t), y = lerp(path[k][1], path[k + 1][1], t), de = path[k + 1][0] - path[k][0], dy = path[k + 1][1] - path[k][1];
    out.push({ e, y, out: de, up: dy, long: len(de, dy) || 1, at });
  }
  return out;
}
/** The falls of a river that are drawn: one that shoots out over the ledges under it is one from its lip to the last foot, and those are not drawn behind it. */
export function fallsOf(r: River): River['falls'] {
  const out: River['falls'] = [];
  for (let n = 0; n < r.falls.length; n = lastOf(r, n) + 1) out.push({ ...r.falls[n], foot: r.falls[lastOf(r, n)].foot });
  return out;
}
function fall(land: Land, r: Stream, f: River['falls'][number], s: number, sink: Sink): void {
  const cols = Math.min(24, Math.max(4, Math.ceil((r.half[f.at] * 2) / Math.max(0.8, s * 0.8)))), rows = Math.min(20, Math.max(4, Math.ceil((f.top - f.foot) / Math.max(0.8, s * 0.8)))), first = sink.at.length / W, { way, v, half, strands } = strandsOf(land, r, f, cols);
  strands.forEach(({ x, z, u, path }, c) => {
    for (const { e, y, out, up, long, at } of stepsOn(path, rows)) {
      sink.vertex(x + way[0] * e, z + way[1] * e, y, 0.35 * (1 - u * u) + 0.05, way[0] * v, way[1] * v, 2);
      sink.way.push((way[0] * -up) / long, out / long, (way[1] * -up) / long), sink.uv.push((c / cols) * half * 2, at);
    }
  });
  for (let c = 0; c < cols; c++) for (let q = 0; q < rows; q++) {
    const a = first + c * (rows + 1) + q, b = a + rows + 1;
    sink.index.push(a, b, a + 1, a + 1, b, b + 1);
  }
}
