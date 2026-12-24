// Where water lies: the sea come in from the edge, and hollows filled to their lowest lip, or as far as the rain of a dry
// country keeps them filled. A hollow too small to keep, in country where rain falls, is half filled and half cut open.
import type { V2 } from '../geom';
import { clamp, cos, len, lerp, sin, smooth, TAU } from '../maths';
import type { Model } from '../model';
import { fbm2 } from '../noise';
import { hash, roll2 } from '../rng';
import { DI, DJ, Flow } from './flow';
import { cubic } from './raster';
import { runDown } from './rivers';
import { LAKE, NONE, SEA, type Lake, type River } from './types';
import { edgeOf, type Ground } from './wear';

export interface Lying {
  flow: Flow;
  /** m² that drain through each point. */
  area: Float32Array;
  lakes: Lake[];
  /** Which lake covers a point, or -1. */
  lakeOf: Int16Array;
  /** The point outside each lake that its water runs over, or -1. */
  outlets: number[];
}
/** How much of a year's rain runs off, and how much a lake loses to the air: metres. */
export const runoff = (rain: number): number => Math.max(rain * 0.03, (rain - 0.1) * 0.9);
const thirst = (rain: number, warmth: number): number => Math.max(0.05, 0.35 + warmth * 0.045 - rain * 0.8);

/** Finds them. `ice` is what of the ground is ice: no lake stands on it. */
export function pools(model: Model, g: Ground, ice: Float32Array): Lying {
  const { h, nx, nz, cell, sea, own, open, forced } = g, N = nx * nz, { climate, age, waters } = model, flow = new Flow(nx, nz), area = new Float32Array(N), lakes: Lake[] = [], feet: number[] = [], lakeOf = new Int16Array(N).fill(-1), seen = new Uint8Array(N), a2 = cell * cell;
  const at = (k: number): V2 => [((k % nx) - (nx - 1) / 2) * cell, (((k / nx) | 0) - (nz - 1) / 2) * cell], least = lerp(7, 0.7, waters.lakes), wide = lerp(9000, 700, waters.lakes), worn = age.water > 0.04 && climate.rain > 0.06;
  runDown(g), flow.route(h, { open, forced }), flow.gather(own, area);
  const heldAt = waters.held.map((l) => clamp(Math.round(l.at[0] / cell + (nx - 1) / 2), 0, nx - 1) + nx * clamp(Math.round(l.at[1] / cell + (nz - 1) / 2), 0, nz - 1));
  const { spill, to } = flow;
  for (let s = 0; s < N; s++) {
    if (seen[s] || sea[s] || spill[s] - h[s] < 0.02) continue;
    const pool = [s], top = spill[s];
    seen[s] = 1;
    let foot = s, kept = 0, frozen = Infinity;
    for (let c = 0; c < pool.length; c++) {
      const k = pool[c], i = k % nx, j = (k - i) / nx;
      if (h[k] < h[foot]) foot = k;
      if (ice[k] > 0) frozen = Math.min(frozen, h[k]);
      kept = Math.max(kept, g.keep[k]);
      for (let e = 0; e < 8; e++) {
        const a = i + DI[e], b = j + DJ[e], p = b * nx + a;
        if (a >= 0 && b >= 0 && a < nx && b < nz && !seen[p] && !sea[p] && spill[p] === top && h[p] < top) (seen[p] = 1), pool.push(p);
      }
    }
    const had = lakes.length, held = waters.held.findIndex((_, n) => lakeOf[heldAt[n]] < 0 && pool.includes(heldAt[n])), deep = top - h[foot];
    // what runs in against what the air takes: a lake of a dry country stands lower than its lip, and is salt
    let level = held >= 0 ? Math.min(top, waters.held[held].level ?? g.still![heldAt[held]]) : top, salt = false;
    // (one that ice shuts in drains away under it, and stands no higher than its foot)
    level = Math.min(level, frozen);
    let come = 0;
    for (const k of pool) if (to[k] < 0 || spill[to[k]] !== top || h[to[k]] >= top) come = Math.max(come, area[k]);
    const bears = (come * runoff(climate.rain)) / thirst(climate.rain, climate.warmth);
    if (held < 0 && bears < pool.length * a2) {
      const by = Float32Array.from(pool, (k) => h[k]).sort(), many = Math.floor(bears / a2);
      (level = Math.min(level, by[Math.min(by.length - 1, many)])), (salt = climate.rain < 0.35);
    }
    // (against ice only a great one is worth the name)
    const under = level < top ? pool.filter((k) => h[k] < level) : pool;
    if (held >= 0 || (waters.lakes > 0 && level - h[foot] > (kept > 0.5 ? 0.5 : least) && under.length * a2 > (kept > 0.5 ? 200 : frozen < Infinity ? wide * 5 : wide) && lakes.length < 400)) {
      const n = lakes.length;
      // (the deepest of a lake that was said is in its own bed, whatever hollow that lies in)
      if (held >= 0) foot = pool.filter((k) => g.still![k] > -1e8).reduce((a, k) => (h[k] < h[a] ? k : a), heldAt[held]);
      feet.push(foot);
      for (const k of under) if (h[k] < level) lakeOf[k] = n;
      lakes.push({ id: held >= 0 ? waters.held[held].id : `lake${n + 1}`, level, middle: at(foot), deep: level - h[foot], area: under.length * a2, ...(salt ? { salt } : {}) });
    }
    // what no lake keeps is half filled and half cut open; and so is the hollow a lake that was said lies in, down to the level its own shore holds it at
    const own = held >= 0 && waters.held[held].level === undefined && g.still![heldAt[held]] < top - 0.3 && frozen === Infinity ? g.still![heldAt[held]] : NaN;
    if (own === own || (lakes.length === had && worn && kept < 0.5 && frozen === Infinity)) {
      const l = own === own ? own : lerp(h[foot], top, 0.65);
      for (const k of pool) if (own !== own || g.still![k] < -1e8) h[k] = Math.max(h[k], l + (h[k] - h[foot]) * 0.02);
      for (let k = foot, y = l; k >= 0; k = to[k]) {
        if (h[k] < y && k !== foot && spill[k] !== top) break;
        (y -= 2e-3), (h[k] = Math.min(h[k], y));
        // (no slot in the ground: its sides lie back)
        const i = k % nx, j = (k - i) / nx, r = Math.min(4, Math.ceil(deep / cell) + 1);
        for (let b = Math.max(0, j - r); b <= Math.min(nz - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(nx - 1, i + r); a++) {
          const q = b * nx + a, d = Math.sqrt((a - i) * (a - i) + (b - j) * (b - j)) * cell;
          if (d > 0 && !sea[q]) h[q] = Math.min(h[q], Math.max(h[k] + 0.01 * d, y + 0.4 * d));
        }
        if (open[k]) break;
      }
    }
  }
  // (what was cut open and filled goes its new way)
  runDown(g), flow.route(h, { open, forced }), flow.gather(own, area);
  // each lake once more on the ground as it is now: a cut beside it may have brought its lip down
  lakeOf.fill(-1);
  const kept: number[] = [];
  lakes.splice(0).forEach((l, at) => {
    const foot = feet[at], n = lakes.length, held = waters.held.some((q) => q.id === l.id), level = spill[foot] > -1e8 ? Math.min(l.level, spill[foot]) : l.level, all = [foot];
    // (one whose lip a cut beside it took away has run out; one that somebody holds keeps to its bed)
    if (level - h[foot] < 0.2 || lakeOf[foot] >= 0 || (spill[foot] <= -1e8 && !held)) return;
    const bound = held && spill[foot] < level - 0.01 ? g.still : undefined;
    lakeOf[foot] = n;
    for (const k of all) {
      const i = k % nx, j = (k - i) / nx;
      for (let e = 0; e < 8; e++) {
        const a = i + DI[e], b = j + DJ[e], p = b * nx + a;
        if (a >= 0 && b >= 0 && a < nx && b < nz && lakeOf[p] < 0 && !sea[p] && h[p] < level && (!bound || bound[p] > -1e8)) (lakeOf[p] = n), all.push(p);
      }
    }
    kept.push(foot), lakes.push({ ...l, level, deep: level - h[foot], area: all.length * a2 });
  });
  const outlets = lakes.map((l, n) => {
    // (none runs out of one that does not stand full, but where somebody holds it)
    if (l.salt || (l.level < spill[kept[n]] - 0.05 && !waters.held.some((q) => q.id === l.id))) return -1;
    let k = kept[n];
    for (let i = 0; i < N && k >= 0 && lakeOf[k] === n; i++) k = flow.to[k];
    return k;
  });
  return { flow, area, lakes, lakeOf, outlets };
}

/** Makes ground that holds the lakes that were said: a bed under each, and round it a rim no lower than its water. */
export function hold(model: Model, g: Ground): void {
  const { h, nx, nz, cell, keep } = g, hx = (nx - 1) / 2, hz = (nz - 1) / 2;
  if (model.waters.held.length) g.still = new Float32Array(nx * nz).fill(-1e9);
  for (const l of model.waters.held) {
    const [cx, cz] = l.at, R = l.radius, own = hash(model.seed, `held/${l.id}`), edge = fbm2(own, { octaves: 4, gain: 0.45 }), a = roll2(own, 1, 2) * TAU, ca = cos(a), sa = sin(a), fx = roll2(own, 3, 4) * 9, off = (x: number, z: number): number => len(x, z) * (1 + 0.55 * edge(((x * ca + z * sa) / R) * 1.25 + fx, ((z * ca - x * sa) / R) * 1.25 + 0.5)) - R;
    let level = l.level ?? Infinity;
    const at = (x: number, z: number): number => cubic(h, nx, nz, x / cell + hx, z / cell + hz);
    // (no level said: that of the lowest ground round it, which it would run over)
    if (l.level === undefined) for (let i = 0; i < 48; i++) for (const r of [1.05, 1.2]) level = Math.min(level, at(cx + R * r * cos((i / 48) * TAU), cz + R * r * sin((i / 48) * TAU)) - 0.3);
    const deep = clamp(R * 0.11, 1.6, 45), far = R * 2.2 + 40;
    for (let j = Math.max(0, Math.ceil((cz - far) / cell + hz)); j <= Math.min(nz - 1, (cz + far) / cell + hz); j++) for (let i = Math.max(0, Math.ceil((cx - far) / cell + hx)); i <= Math.min(nx - 1, (cx + far) / cell + hx); i++) {
      const k = j * nx + i, d = off((i - hx) * cell - cx, (j - hz) * cell - cz);
      if (d < 0) (h[k] = Math.min(h[k], level - deep * smooth(0, -0.6 * R, d) - Math.min(1.2, -d * 0.09))), (keep[k] = 1), (g.still![k] = level);
      // the shore goes up from the water, and a dam goes down again behind where the country is lower
      else h[k] = Math.max(Math.min(h[k], level + 0.7 + d * 0.3 + (d * d) / R), level + Math.min(0.7, d * 0.12) - Math.max(0, d - R * 0.22 - 8) * 0.25);
    }
  }
}

/**
 * Shuts what the cuts of rivers opened: every point beside a lake is of that lake or stands no lower than its water, but where a river
 * runs in or out; and ground under the sea's level beside the sea is under the sea.
 */
export function shut(g: Ground, w: Lying, found: readonly River[]): void {
  const { h, nx, nz, cell, sea } = g, { lakes, lakeOf } = w, N = nx * nz, free = new Uint8Array(N), hx = (nx - 1) / 2, hz = (nz - 1) / 2, list: number[] = [];
  const round = (k: number, f: (p: number) => void): void => {
    const i = k % nx, j = (k - i) / nx;
    for (let e = 0; e < 8; e++) if (i + DI[e] >= 0 && j + DJ[e] >= 0 && i + DI[e] < nx && j + DJ[e] < nz) f(k + DI[e] + DJ[e] * nx);
  };
  for (let k = 0; k < N; k++) if (sea[k] && h[k] < 0) list.push(k);
  for (const k of list) round(k, (p) => !sea[p] && lakeOf[p] < 0 && h[p] < 0 && ((sea[p] = 1), list.push(p)));
  // (one that leaves a lake or comes to it keeps the lake's level up to its rim, which stays whole; one that was said goes as it was said)
  for (const r of found) if (lakes.every((l) => l.id !== r.from)) r.line.forEach(([x, z], i) => {
    const u = x / cell + hx, v = z / cell + hz, q = (r.width[i] / 2 + r.bank[i]) / cell + 1;
    for (let b = Math.max(0, Math.ceil(v - q)); b <= Math.min(nz - 1, v + q); b++) for (let a = Math.max(0, Math.ceil(u - q)); a <= Math.min(nx - 1, u + q); a++) free[b * nx + a] = 1;
  });
  // (what is raised beside one may still be under another)
  let again = true;
  while (again) {
    again = false;
    for (let k = 0; k < N; k++) if (lakeOf[k] >= 0) {
      const n = lakeOf[k], { level } = lakes[n];
      round(k, (p) => {
        if (lakeOf[p] !== n && h[p] < level && !free[p] && !sea[p]) (h[p] = level + 0.02), (lakeOf[p] = -1), (again = true);
      });
    }
  }
}
/**
 * Whose water is over each point, spread some way under the banks: only over ground that stands above the water, so that no
 * low place behind a bank is taken for wet, and where two would meet the lower has it.
 */
export function bodies(g: Ground, lakes: readonly Lake[], lakeOf: Int16Array): Uint16Array {
  const { h, nx, nz, cell, sea } = g, N = nx * nz, body = new Uint16Array(N), level = (b: number): number => (b === SEA ? 0 : lakes[b - LAKE].level);
  let front: number[] = [];
  for (let k = 0; k < N; k++) {
    body[k] = sea[k] ? SEA : lakeOf[k] >= 0 ? LAKE + lakeOf[k] : NONE;
    if (body[k]) front.push(k);
  }
  for (let pass = Math.max(2, Math.ceil(24 / cell)); pass > 0; pass--) {
    const next: number[] = [], want = new Map<number, number>();
    for (const k of front) {
      const i = k % nx, j = (k - i) / nx, b = body[k], y = level(b);
      for (let e = 0; e < 8; e++) {
        const p = i + DI[e], q = j + DJ[e], n = q * nx + p;
        if (p < 0 || q < 0 || p >= nx || q >= nz || body[n] || h[n] < y) continue;
        const other = want.get(n);
        if (other === undefined || y < level(other)) want.set(n, b);
      }
    }
    for (const [k, b] of want) (body[k] = b), next.push(k);
    front = next;
  }
  return body;
}
/** The points of a raster where water leaves: the sea, and the edge but near where a river comes in. */
export function openOf(g: Pick<Ground, 'nx' | 'nz' | 'cell' | 'sea'>, shut: readonly number[], near: number): Uint8Array {
  const { nx, nz, cell, sea } = g, open = new Uint8Array(nx * nz);
  edgeOf(nx, nz, (k) => void (open[k] = 1));
  for (const s of shut) {
    const i = s % nx, j = (s - i) / nx, r = Math.ceil(near / cell);
    for (let b = Math.max(0, j - r); b <= Math.min(nz - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(nx - 1, i + r); a++) open[b * nx + a] = 0;
  }
  for (let k = 0; k < open.length; k++) if (sea[k]) open[k] = 1;
  return open;
}
