// A way somebody could make from one place to another. The least dear line over a coarse lattice, where steep ground, ground
// that falls away to one side, soft ground, water and sharp turns all cost metres and a way that is there already saves
// them; then drawn round, square to the rivers it goes over, and given as works to lay.
import { alongLine, boxOf, grown, inside, offRing, type Rect, type Ring, type V2 } from '../geom';
import { isKept } from '../fields';
import { openAt, riverAt, waterAt } from '../land';
import { linear } from '../land/raster';
import type { Land } from '../land/types';
import { clamp, len, lerp } from '../maths';
import type { Work } from '../model';
import { fbm2 } from '../noise';
import { hash } from '../rng';
import { goingOf } from './going';
import { Heap } from './heap';
import { shutBy, woodsOf } from './marks';
import { footOn } from './reach';
import { BRIDGE, DAMP, pointAt, WAY, wildGoing, type Going } from './wild';

export type Way = Extract<Work, { kind: 'way' }>;
export interface RouteOptions {
  /** Metres across (3), the steepest it may go, metres a metre (0.12; a footpath 0.35), and what it is laid with (`track`). */
  width?: number;
  grade?: number;
  /** The steepest ground it takes where there is no gentler (1, 45 degrees, over any 16 m): up what is steeper than that there is no way. */
  steepest?: number;
  surface?: string;
  /** What the works are called: `id`, then `id/2` and on, where it uses ways that are there and is laid in several pieces. */
  id?: string;
  /** The widest water it goes over, metres (40); 0 to go round it all. */
  span?: number;
  /** What is done at water: left open for a bridge (`gap`), gone through (`ford`), or dammed. */
  over?: Way['over'];
}
export interface Route {
  /** The whole of it, along what is there as well, and how long that is. */
  line: V2[];
  long: number;
  /** The steepest the ground is under it over any 16 m, before it is evened: where that is half as much again as `grade` or more there was no gentler way, and the works are let be steeper too. */
  steepest: number;
  /** What there is to lay, in order: hand it to `withWorks`, which says where it wants bridges (`Laid.crossings`). None, if a way goes there already. */
  works: Way[];
}
/** How steep a way is, is reckoned over so many metres and a few more. */
const REACH = 12;
/** Dry ground between two bridges, metres: with less than that they are one, and as long as both. */
const BANK = 30;
/** The ways on a lattice: to the eight points round one, and the eight a knight goes to. */
const MOVES: V2[] = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]];
interface Move {
  way: V2;
  /** The raster points it goes over, as steps from where it starts, and how many metres each stands for. */
  over: V2[];
  each: number;
}

/** What somebody built and a way keeps off, by where it is: `raster` is 1 for each point in it or a little farther than `clear` from it. */
interface Yards {
  raster: Uint8Array;
  /** How far its middle keeps from an outline, or its bank digs into what lies there. */
  clear: number;
  /** Those that a place nearest to a point may have to do with. */
  near: Map<number, Yard[]>;
}
interface Yard {
  kind: Work['kind'];
  ring: Ring;
  box: Rect;
  mine: boolean;
}
function yardsOf(land: Land, g: Going, width: number, ends: readonly V2[]): Yards {
  const raster = new Uint8Array(g.nx * g.nz), clear = width / 2 + 1, room = Math.max(clear + 1, g.cell * 0.75), far = Math.max(room, clear + g.cell * 0.75), near: Yards['near'] = new Map();
  for (const { work: w } of land.laid) {
    if (w.kind !== 'level' && w.kind !== 'pool' && w.kind !== 'pit' && w.kind !== 'cover') continue;
    const ring = w.outline, box = boxOf(ring), yard: Yard = { kind: w.kind, ring, box, mine: ends.some((p) => inside(ring, ...p)) }, [x0, z0, x1, z1] = grown(box, far);
    for (let j = Math.max(0, Math.ceil((z0 - g.z0) / g.cell)); j <= Math.min(g.nz - 1, Math.floor((z1 - g.z0) / g.cell)); j++) for (let i = Math.max(0, Math.ceil((x0 - g.x0) / g.cell)); i <= Math.min(g.nx - 1, Math.floor((x1 - g.x0) / g.cell)); i++) {
      const k = j * g.nx + i, d = offRing(ring, g.x0 + i * g.cell, g.z0 + j * g.cell), list = near.get(k);
      if (d <= far) list ? list.push(yard) : near.set(k, [yard]);
      if (d <= room && w.kind !== 'cover') raster[k] = 1;
    }
  }
  return { raster, clear, near };
}
/** How many metres more than it is long a straight piece of way counts for the yard an end lies in, for what has a roof there, and for going with its edge over the edge of anything built. Over an open pit, through anybody else's yard or nearer than `least` to one there is none. */
function trespass(land: Land, g: Going, { raster, clear, near }: Yards, [ax, az]: V2, [bx, bz]: V2, least = 0): number {
  const l = len(bx - ax, bz - az), n = Math.max(1, Math.ceil(l * 2));
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), k = pointAt(g, x, z);
    // (where a way goes through already, there is one)
    if (!raster[k] || g.built[k] === WAY) continue;
    for (const { kind, ring, box, mine } of near.get(k) ?? []) {
      if (x < box[0] - clear || x > box[2] + clear || z < box[1] - clear || z > box[3] + clear) continue;
      const d = offRing(ring, x, z);
      if (d <= 0) {
        if (!mine && (kind === 'pit' ? openAt(land, x, z) : kind !== 'cover')) return Infinity;
        sum += (l / (n + 1)) * (kind === 'cover' && !mine ? 20 : 5);
      } else if (d < clear && !mine && kind !== 'cover') {
        if (d < least) return Infinity;
        sum += (l / (n + 1)) * 8 * (1 - d / clear);
      }
    }
  }
  return sum;
}

/** The way from one place to another, or null where there is none: over water wider than `span`, up a cliff, or off the land. */
export function routeFor(land: Land, from: V2, to: V2, o: RouteOptions = {}): Route | null {
  if ([from, to].some((p) => Math.abs(p[0]) > land.model.size[0] / 2 || Math.abs(p[1]) > land.model.size[1] / 2)) return null;
  const width = o.width ?? 3, grade = Math.max(o.grade ?? 0.12, 0.01), span = o.span ?? 40, ford = o.over === 'ford', most = o.steepest ?? 1, g = goingOf(land), { nx, nz, cell, high, deep, shore, built } = g, long = Math.max(nx, nz) * cell, by = Math.max(1, Math.round(long / 256 / cell)), mx = Math.floor((nx - 1) / by) + 1, mz = Math.floor((nz - 1) / by) + 1, side = by * cell;
  const moves: Move[] = MOVES.map(([a, b]) => {
    const l = len(a, b), n = Math.max(1, Math.ceil(l * by - 1e-9)), over: V2[] = [];
    for (let i = 1; i <= n; i++) over.push([Math.round((a * by * i) / n), Math.round((b * by * i) / n)]);
    return { way: [a / l, b / l], over, each: (l * side) / n };
  });
  const node = (p: V2): number => {
    const k = footOn(g, p[0], p[1], DAMP);
    return clamp(Math.round((k % nx) / by), 0, mx - 1) + clamp(Math.round(((k / nx) | 0) / by), 0, mz - 1) * mx;
  }, ways = land.laid.filter((l) => l.work.kind === 'way' && l.line && l.line.length > 1), here = (n: number): V2 => [g.x0 + (n % mx) * side, g.z0 + ((n / mx) | 0) * side];
  // (over open ground every way costs much the same and the shortest is ruled with a ruler: ground is a little better and a little worse from place to place, as whoever trod it out first found it)
  const uneven = fbm2(hash(land.model.seed, 'route'), { octaves: 2 }), woods = woodsOf(land, wildGoing(land)), dearer = new Float32Array(mx * mz), dear = (n: number): number => {
    if (dearer[n]) return dearer[n];
    const [x, z] = here(n);
    return (dearer[n] = 1 + 1.1 * clamp(0.45 + uneven(x / 150, z / 150)) + 0.5 * shutBy(woods, g, x, z) + (land.model.use && isKept(land, x, z, 0) ? 0.5 : 0));
  };
  // (and no bridge is put where two rivers meet or one falls, if there is somewhere better)
  const snags = land.rivers.flatMap((r) => [...(land.rivers.some((q) => q.id === r.into) ? [r.line[r.line.length - 1]] : []), ...r.falls.map((f) => r.line[f.at])]), snag = (n: number): number => {
    const [x, z] = here(n);
    return snags.reduce((m, p) => Math.max(m, 1 - len(p[0] - x, p[1] - z) / 45), 0);
  };
  // (a yard is gone round with room to spare, for a way that only grazes its corner cuts into its bank; between two rows of houses there may be no more than its own width, and near an end that lies at one, or in it, a door in the midst of it, not even that)
  const yards = yardsOf(land, g, width, [from, to]), yard = yards.raster, at = (n: number): number => ((n / mx) | 0) * by * nx + (n % mx) * by, ends = [from, to].map((p) => {
    const n = node(p), leads = new Map<number, number>();
    if (!yard[pointAt(g, ...p)] && !yard[at(n)]) return { p, home: side * 2.5, leads: leads.set(n, 0), bare: true };
    let open = Infinity;
    for (let q = 0; q < mx * mz; q++) if (!yard[at(q)] && deep[at(q)] <= DAMP) open = Math.min(open, len(here(q)[0] - p[0], here(q)[1] - p[1]));
    const home = Math.max(side * 2.5, (open < Infinity ? open : 0) + side * 1.5);
    // (straight out to where it can go on, by the points of the lattice that are nearest)
    for (let r = side * 1.5; !leads.size && r < home * 2; r *= 2) for (let q = 0; q < mx * mz; q++) {
      const h = here(q), l = len(h[0] - p[0], h[1] - p[1]), more = l > r || deep[at(q)] > DAMP ? Infinity : trespass(land, g, yards, p, h);
      if (more < Infinity) leads.set(q, l * 3 + more);
    }
    return { p, home, leads: leads.size ? leads : leads.set(n, 0), bare: false };
  }), [start, goal] = ends, own = (n: number): boolean => ends.some(({ p, home }) => len(here(n)[0] - p[0], here(n)[1] - p[1]) < home);
  const cost = new Float32Array(mx * mz).fill(Infinity), came = new Int32Array(mx * mz).fill(-1), last = new Int8Array(mx * mz).fill(-1), shut = new Uint8Array(mx * mz), heap = new Heap(), since = new Float32Array(mx * mz).fill(BANK), crossed = new Float32Array(mx * mz), [gx, gz] = goal.bare ? here([...goal.leads.keys()][0]) : to, least = ways.length ? 0.35 : 1, left = (n: number): number => {
    const [x, z] = here(n);
    return len(x - gx, z - gz) * least;
  };
  /** Whether it is steeper than it may be over the last `REACH` metres and more of the way to a point `s` metres past `n`: over less, what is uneven is dug away. */
  const cliff = (n: number, k: number, s: number): boolean => {
    while (s < REACH && last[n] >= 0) (s += len(MOVES[last[n]][0], MOVES[last[n]][1]) * side), (n = came[n]);
    return s >= REACH && Math.abs(high[k] - high[((n / mx) | 0) * by * nx + (n % mx) * by]) > most * s;
  };
  for (const [n, c] of start.leads) (cost[n] = c), heap.push(c + left(n), n);
  let best = Infinity, end = -1;
  while (heap.size) {
    const n = heap.pop();
    if (shut[n]) continue;
    shut[n] = 1;
    if (cost[n] + (goal.leads.get(n) ?? Infinity) < best) (best = cost[n] + goal.leads.get(n)!), (end = n);
    if (cost[n] + left(n) >= best) break;
    const a = n % mx, b = (n - a) / mx, i0 = a * by, j0 = b * by, k0 = j0 * nx + i0, was = last[n];
    for (let m = 0; m < 16; m++) {
      const { way, over, each } = moves[m], turn = was < 0 ? 0 : 1 - (way[0] * moves[was].way[0] + way[1] * moves[was].way[1]);
      // (up a slope that is too steep a way goes in long legs with a bend between, and not to and fro: a bend is dear, half of one is not)
      let c = a, d = b, q = n, h = high[k0], sum = side * turn * (0.6 + 3 * turn), paid = 0, wet = 0, gap = 0, gone = 0, stop = false, met = false;
      // a step on dry ground, or one from bank to bank: no step ends in water, so nothing goes along a river to be out of the way of a cliff
      do {
        const i1 = c * by, j1 = d * by;
        (c += MOVES[m][0]), (d += MOVES[m][1]), (q = d * mx + c), (stop = c < 0 || d < 0 || c >= mx || d >= mz);
        if (stop) break;
        const rough = dear(q);
        for (const [ei, ej] of over) {
          const i = i1 + ei, j = j1 + ej, k = j * nx + i, u = high[k], on = built[k];
          if (deep[k] > DAMP && on !== WAY) {
            (wet += each), (gap += each), (gone += each), (stop = wet + (since[n] < BANK ? crossed[n] : 0) > span || (ford && deep[k] > 0.7));
            if (stop) break;
            continue;
          }
          if ((stop = (gone += each) >= REACH && Math.abs(u - high[k0]) > most * gone)) break;
          const rise = Math.abs(u - h) / (gap + each);
          (h = u), (gap = 0);
          if (on === WAY || on === BRIDGE) {
            paid += each * 0.35;
            continue;
          }
          if (yard[k]) (met = true), (paid += own(q) ? 0 : each * 12);
          // (what is steeper than it may go has to be cut or filled, and so has the uphill side of a way along a slope)
          const sx = i > 0 && i < nx - 1 ? (high[k + 1] - high[k - 1]) / (2 * cell) : 0, sz = j > 0 && j < nz - 1 ? (high[k + nx] - high[k - nx]) / (2 * cell) : 0, across = Math.abs(sx * way[1] - sz * way[0]), steep = rise / grade;
          paid += each * (rough + 0.45 * Math.min(1, steep) + (steep > 1 ? 7 * (steep - 1) + 3 * Math.min(4, (steep - 1) * (steep - 1)) : 0) + across * (0.5 + 0.12 * width) + (across > 0.7 ? 6 * (across - 0.7) : 0) + (land.damp[k] > 215 ? 0.5 : 0) + (shore[k] < 14 ? 0.8 * (1 - shore[k] / 14) : 0) + (i < 3 || j < 3 || i > nx - 4 || j > nz - 4 ? 1.5 : 0));
        }
      } while (!stop && !goal.leads.has(q) && deep[d * by * nx + c * by] > DAMP);
      if (stop || shut[q] || cliff(n, d * by * nx + c * by, len(c - a, d - b) * side)) continue;
      if (met) paid += trespass(land, g, yards, here(n), here(q), own(n) || own(q) ? 0 : width / 2);
      sum += paid + (wet ? (ford ? 10 + wet * 4 : 30 + wet * 10) * (1 + 4 * snag(q)) : 0);
      const all = cost[n] + sum;
      if (all < cost[q] - 1e-3) {
        // (else it would hop along a shore from spit to spit)
        (cost[q] = all), (came[q] = n), (last[q] = m), (since[q] = wet ? 0 : since[n] + len(c - a, d - b) * side), (crossed[q] = wet + (since[n] < BANK ? crossed[n] : 0)), heap.push(all + left(q), q);
      }
    }
  }
  if (end < 0) return null;
  const raw: V2[] = [];
  for (let n = end; n >= 0; n = came[n]) raw.push(here(n));
  raw.reverse();
  start.bare ? (raw[0] = [...from]) : raw.unshift([...from]);
  goal.bare && raw.length > (start.bare ? 1 : 2) ? (raw[raw.length - 1] = [...to]) : raw.push([...to]);
  // (drawn round it may come over ground that the search went by, or over a yard: then it keeps closer to what was found)
  const how = { ...o, width, ways: ways.map((l) => l.line!) }, over = (line: readonly V2[]): number => line.reduce((s, p, i) => (i ? s + trespass(land, g, yards, line[i - 1], p) : 0), 0), bad = (r: Route): number => over(r.line) + 1e3 * Math.max(0, r.steepest - most), found = over(raw);
  let route = drawn(land, raw, side, how, Math.max(side * 2.5, width * 4)), worst = bad(route);
  for (const r of [side, side * 0.4, side * 0.1]) {
    if (worst <= found * 1.2 + 1) break;
    const next = drawn(land, raw, side, how, r), w = bad(next);
    if (w < worst) (route = next), (worst = w);
  }
  return route;
}

/** A line without the small to and fro that the ways of a lattice give it: what bends in less than some four steps is drawn straight. Its ends stay. */
function eased(line: readonly V2[], step: number): V2[] {
  let p = evenlyAt(line, step).map((q) => q.at);
  for (let pass = 0; pass < 3; pass++) p = p.map((q, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q));
  return p;
}
/** The points of a line that matter: none of the rest is farther than `by` from the line through these. */
function plain(line: readonly V2[], by: number): V2[] {
  if (line.length < 3) return line.map((p) => [...p]);
  const [ax, az] = line[0], [bx, bz] = line[line.length - 1], l = len(bx - ax, bz - az);
  let far = by, at = -1;
  for (let i = 1; i < line.length - 1; i++) {
    const d = l > 1e-6 ? alongLine([line[0], line[line.length - 1]], line[i][0], line[i][1]).far : len(line[i][0] - ax, line[i][1] - az);
    if (d > far) (far = d), (at = i);
  }
  return at < 0 ? [[ax, az], [bx, bz]] : [...plain(line.slice(0, at + 1), by).slice(0, -1), ...plain(line.slice(at), by)];
}
/** A line with its corners drawn round, each over no more than `r` metres of the legs beside it. */
function rounded(line: readonly V2[], r: number): V2[] {
  const out: V2[] = [[...line[0]]];
  for (let i = 1; i + 1 < line.length; i++) {
    const [ax, az] = line[i - 1], [x, z] = line[i], [bx, bz] = line[i + 1], la = len(ax - x, az - z), lb = len(bx - x, bz - z), da = Math.min(r, la * 0.48) / (la || 1), db = Math.min(r, lb * 0.48) / (lb || 1), p: V2 = [lerp(x, ax, da), lerp(z, az, da)], q: V2 = [lerp(x, bx, db), lerp(z, bz, db)], n = 6;
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      out.push([p[0] * u * u + 2 * x * u * t + q[0] * t * t, p[1] * u * u + 2 * z * u * t + q[1] * t * t]);
    }
  }
  out.push([...line[line.length - 1]]);
  return out;
}
/** Where a line goes over a river it is made to go square over it, from the top of one bank to the top of the other: so a bridge is short and stands straight. */
function squared(land: Land, line: V2[], width: number): V2[] {
  const even = evenlyAt(line, 1.5), out: V2[] = [], within = ([x, z]: V2): boolean => {
    const r = riverAt(land, x, z);
    return r !== null && r.far <= r.width / 2 + 0.25;
  }, cuts: { from: number; to: number; a: V2; b: V2 }[] = [];
  for (let i = 0; i < even.length; i++) {
    if (!within(even[i].at)) continue;
    let j = i;
    while (j + 1 < even.length && within(even[j + 1].at)) j++;
    const m = even[(i + j) >> 1], q = riverAt(land, m.at[0], m.at[1])!, before = even[Math.max(0, i - 6)].at, after = even[Math.min(even.length - 1, j + 6)].at, n: V2 = [-q.way[1], q.way[0]], k = n[0] * (after[0] - before[0]) + n[1] * (after[1] - before[1]) >= 0 ? 1 : -1, half = q.width / 2 + Math.min(q.bank, 6) + width * 0.5 + 4;
    const a: V2 = [m.at[0] - n[0] * k * half, m.at[1] - n[1] * k * half], b: V2 = [m.at[0] + n[0] * k * half, m.at[1] + n[1] * k * half];
    // (it is run along rather than over, or there is no room: left as it is)
    if (m.s - half > cuts.reduce((s, c) => Math.max(s, c.to), 2) && m.s + half < even[even.length - 1].s - 2 && !waterAt(land, a[0], a[1]) && !waterAt(land, b[0], b[1])) cuts.push({ from: Math.min(even[i].s, m.s - half * 1.25), to: Math.max(even[j].s, m.s + half * 1.25), a, b });
    i = j;
  }
  if (!cuts.length) return line;
  let s = 0, c = 0;
  line.forEach((p, i) => {
    if (i) s += len(p[0] - line[i - 1][0], p[1] - line[i - 1][1]);
    while (c < cuts.length && s >= cuts[c].from) out.push(cuts[c].a, cuts[c].b), c++;
    if (!cuts.some((q) => s >= q.from && s <= q.to)) out.push(p);
  });
  return out;
}
/** Places along a line `step` metres apart or less, each with how far along it is. */
function evenlyAt(line: readonly V2[], step: number): { at: V2; s: number }[] {
  const out: { at: V2; s: number }[] = [];
  let s = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], l = len(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / step));
    for (let k = 0; k < n; k++) out.push({ at: [lerp(ax, bx, k / n), lerp(az, bz, k / n)], s: s + (l * k) / n });
    s += l;
  }
  out.push({ at: [...line[line.length - 1]], s });
  return out;
}

function drawn(land: Land, raw: V2[], side: number, o: RouteOptions & { width: number; ways: V2[][] }, round: number): Route {
  // where it keeps to a way that is there it goes along that, and only what lies between is laid
  const near = (p: V2): V2 | null => {
    let best = side * 0.9, at: V2 | null = null;
    for (const w of o.ways) {
      const a = alongLine(w, p[0], p[1]);
      if (a.far < best) (best = a.far), (at = [lerp(w[a.at][0], w[a.at + 1][0], a.t), lerp(w[a.at][1], w[a.at + 1][1], a.t)]);
    }
    return at;
  };
  const on = raw.map((p) => (o.ways.length ? near(p) : null)), works: Way[] = [], line: V2[] = [], id = o.id ?? 'route', lay = (piece: V2[]): void => {
    const p = rounded(squared(land, round < side ? piece : plain(eased(piece, side), side * 0.2), o.width), round), total = evenlyAt(p, 1e9).pop()!.s;
    if (total > 1.5) works.push({ id: works.length ? `${id}/${works.length + 1}` : id, kind: 'way', line: p, width: o.width, skirt: { slope: 32 }, surface: o.surface ?? 'track', even: 0.6, grade: Math.max(o.grade ?? 0.12, 0.01), over: o.over ?? 'gap' });
    line.push(...p);
  };
  for (let i = 0; i < raw.length; ) {
    // (one that only crosses a way joins it for a point or two and goes on)
    let j = i;
    while (j < raw.length && on[j]) j++;
    if (j - i > 1) {
      line.push(...plain(on.slice(i, j) as V2[], 0.5));
      if (j === raw.length) break;
      i = j - 1;
    }
    j = i + 1;
    while (j < raw.length && !(on[j] && (j + 1 >= raw.length || on[j + 1]))) j++;
    const end = Math.min(j, raw.length - 1);
    lay([on[i] ?? raw[i], ...raw.slice(i + 1, end), on[end] ?? raw[end]]);
    if (end === raw.length - 1) break;
    i = end;
  }
  const g = goingOf(land), even = evenlyAt(line, 4), dry = even.filter((p) => g.deep[pointAt(g, ...p.at)] <= DAMP), high = (p: V2): number => linear(g.high, g.nx, g.nz, (p[0] - g.x0) / g.cell, (p[1] - g.z0) / g.cell);
  // (over water it is as steep as from bank to bank)
  let steepest = 0;
  for (let i = 0; i + 1 < dry.length; i++) {
    let j = i;
    while (j + 1 < dry.length && dry[j].s - dry[i].s < REACH + 4) j++;
    if (dry[j].s - dry[i].s >= REACH) steepest = Math.max(steepest, Math.abs(high(dry[j].at) - high(dry[i].at)) / (dry[j].s - dry[i].s));
  }
  // (held to a grade the land does not allow, it would be laid in cuttings as deep as houses: there it is as steep as it must be)
  for (const w of works) w.grade = Math.max(w.grade!, steepest / 1.5);
  return { line, long: even[even.length - 1].s, steepest, works };
}
