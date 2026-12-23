// What was done to the ground. A work is settled once, against the land that has those before it (`settle`): how high a level
// lies, how a road runs over its hills, where it comes to a river. After that it is a function of a place: what it makes
// of the height it finds there (`heighten`). Nothing here knows rasters or rivers: they come in as `Before`.
import { boxOf, grown, meets, turned, type MPoly, type P3, type Rect, type Ring, type V2 } from '../geom';
import { atan2, clamp, len, lerp, smax, smin, smooth, tan, PI } from '../maths';
import type { Work } from '../model';
import type { Laid } from './types';

/** The land as the works before one leave it. */
export interface Before {
  step: number;
  height(x: number, z: number): number;
  water(x: number, z: number): { of: string; level: number; bed: number } | null;
}
type Skirt = number | { slope: number };

/** A line with a point every `step` metres or less, its own points among them. */
export function evenly(line: readonly V2[], step: number): V2[] {
  const out: V2[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.max(1, Math.ceil(len(bx - ax, bz - az) / step - 1e-9));
    for (let k = 0; k < n; k++) out.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]);
  }
  if (line.length) out.push([line[line.length - 1][0], line[line.length - 1][1]]);
  return out;
}
/** The turn about +Y that faces a way in plan: +Z turned by it goes that way. */
export const turnTo = (way: V2): number => atan2(way[0], way[1]);
/** How far along a line each of its points is. */
const lengths = (line: readonly V2[]): Float64Array => {
  const s = new Float64Array(line.length);
  for (let i = 1; i < line.length; i++) s[i] = s[i - 1] + len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return s;
};
const flatRing = (r: readonly V2[]): Float64Array => {
  const f = new Float64Array(r.length * 2);
  r.forEach(([x, z], i) => ((f[i * 2] = x), (f[i * 2 + 1] = z)));
  return f;
};
/** How far outside a ring a place is, below 0 inside it: `offRing` in one pass over plain numbers. */
export function offFlat(r: Float64Array, x: number, z: number): number {
  let far = Infinity, within = false;
  const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, px = x - ax, pz = z - az;
    let t = l2 > 0 ? (px * dx + pz * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez;
    if (d < far) far = d;
    if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) within = !within;
  }
  return within ? -Math.sqrt(far) : Math.sqrt(far);
}
function insideFlat(r: Float64Array, x: number, z: number): boolean {
  let within = false;
  for (let n = r.length, i = 0, j = n - 2; i < n; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) within = !within;
  return within;
}

// ---- settling ---------------------------------------------------------------------------------------------
/** No skirt goes farther, metres. */
const FARTHEST = 60;
/** Coarse levels of the ground are held to a level as far past it as this, so its box is no less. */
const HOLD = 6;
const slopeOf = (s: Skirt): number => (typeof s === 'number' ? 0 : tan((clamp(s.slope, 1, 80) * PI) / 180));
/** How far to either side of its line a way goes, or a trench with its slopes. */
const wideOf = (k: Work, step: number): number => (k.kind === 'way' ? k.width / 2 : k.kind === 'channel' ? k.width / 2 + Math.max(k.sides, step) : 0);
/** Level so far past an outline or a way's edge that no square of the lattice its edge goes through has a corner in the skirt. */
const padOf = (k: Work, step: number): number => (k.kind === 'way' ? step : k.kind === 'level' ? (k.margin ?? 0) + step * 1.5 : step * 1.5);

const mean = (ring: Ring, f: (x: number, z: number) => number): number => {
  const [x0, z0, x1, z1] = boxOf(ring), r = flatRing(ring);
  let s = 0, n = 0, lo = Infinity, hi = -Infinity;
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 9; i++) {
      const x = lerp(x0, x1, (i + 0.5) / 9), z = lerp(z0, z1, (j + 0.5) / 9);
      if (!insideFlat(r, x, z)) continue;
      const y = f(x, z);
      (s += y), n++, (lo = Math.min(lo, y)), (hi = Math.max(hi, y));
    }
  // (what is level already stays at its own height to the last digit)
  return n ? (hi - lo < 1e-9 ? lo : s / n) : f(ring[0][0], ring[0][1]);
};
/** Places along the edge of a ring no more than `every` metres apart, each with the way out of the ring there. */
export function edgeOf(ring: Ring, every: number): { at: V2; out: V2 }[] {
  const list: { at: V2; out: V2 }[] = [], r = flatRing(ring), closed = [...ring, ring[0]];
  for (let i = 0; i < ring.length; i++) {
    const a = closed[i], b = closed[i + 1], l = len(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-9) continue;
    const n = Math.max(1, Math.ceil(l / every)), out: V2 = [(b[1] - a[1]) / l, (a[0] - b[0]) / l], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, e = Math.min(0.01, l * 0.01), side = insideFlat(r, mx + out[0] * e, mz + out[1] * e) ? -1 : 1;
    for (let k = 0; k <= n; k++) list.push({ at: [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], out: [out[0] * side, out[1] * side] });
  }
  return list;
}
/** How far a slope of `rise` metres a metre runs out from `y` before it meets the ground. */
function daylight(at: V2, out: V2, start: number, y: number, rise: number, height: Before['height']): number {
  for (let d = 1; ; d = d * 1.4 + 0.6) {
    if (d >= FARTHEST) return FARTHEST;
    if (Math.abs(height(at[0] + out[0] * (start + d), at[1] + out[1] * (start + d)) - y) <= rise * d) return d;
  }
}

/** Settles what a work leaves open. */
export function settle(work: Work, b: Before): Laid {
  const { step, height } = b;
  switch (work.kind) {
    case 'put':
      return { work, box: grown(boxOf(work.things.map((t) => t.at)), 1) };
    case 'way':
      return settleWay(work, b);
    case 'channel':
      return settleChannel(work, b);
    case 'lay':
      return { work, box: boxOf(work.outline.flatMap((p) => p[0])) };
    case 'clear':
      return { work, box: grown(boxOf(work.outline.flatMap((p) => p[0])), work.margin ?? 0) };
    case 'raise':
    case 'cover':
      return { work, box: boxOf(work.outline) };
    case 'pit': {
      const rim = edgeOf(work.outline, 2).map(({ at }) => height(at[0], at[1])), lo = Math.min(...rim), hi = Math.max(...rim);
      return { work, y: work.y ?? (hi - lo < 1e-9 ? lo : rim.reduce((s, v) => s + v, 0) / rim.length), box: boxOf(work.outline) };
    }
    case 'level': {
      const y = work.y ?? mean(work.outline, height), pad = padOf(work, step), rise = slopeOf(work.skirt);
      if (work.wall) return { work, y, reach: 0, box: grown(boxOf(work.outline), step) };
      const reach = rise ? Math.min(FARTHEST, edgeOf(work.outline, 4).reduce((m, e) => Math.max(m, daylight(e.at, e.out, pad, y, rise, height)), 0) * 1.15 + 1) : Math.max(0.01, work.skirt as number);
      return { work, y, reach, box: grown(boxOf(work.outline), pad + Math.max(reach, HOLD)) };
    }
    case 'pool': {
      const edge = edgeOf(work.outline, 2), tally = new Map<string, { n: number; level: number }>();
      let low = Infinity;
      const wet = edge.map(({ at: [x, z] }) => {
        const w = b.water(x, z);
        if (w) tally.set(w.of, { n: (tally.get(w.of)?.n ?? 0) + 1, level: w.level });
        else low = Math.min(low, height(x, z));
        return w?.of;
      });
      const most = [...tally].sort((p, q) => q[1].n - p[1].n)[0], tied = most && (work.level === undefined || Math.abs(work.level - most[1].level) < 0.05) ? most[0] : undefined;
      const y = tied ? most[1].level : (work.level ?? low - 0.3), pad = padOf(work, step);
      // (where the ground round it is lower than its water a bank is raised to hold it, but not where it is open to what it is joined to; where it is higher it is dug back)
      const mouth = tied ? edge.filter((_, i) => wet[i] === tied).map((e) => e.at) : undefined, reach = Math.min(BANK, edge.reduce((m, { at, out }, i) => {
        for (let d = 0; d < BANK; d++) {
          const h = height(at[0] + out[0] * (pad + d), at[1] + out[1] * (pad + d)) - y - RIM;
          if ((work.wall || h <= d * BACK) && ((tied && wet[i] === tied) || h >= -d / 2)) return Math.max(m, d);
        }
        return BANK;
      }, 0) * 1.15 + 1);
      return { work, y, reach, ...(tied ? { tied, mouth } : {}), box: grown(boxOf(work.outline), pad + reach) };
    }
  }
}
/** How high the edge of dug water stands over it where the ground would not hold it. */
const RIM = 0.2;
/** How steeply ground higher than dug water is dug back from it, metres a metre. */
const BACK = 0.7;

/** Heights along a line evened out: each the mean of those within `r` metres either way, or less towards an open end, so that ends stay where they are. */
function evened(at: Float64Array, y: Float64Array, r: number, loop: boolean): Float64Array {
  const n = y.length, total = at[n - 1], sum = new Float64Array(n);
  for (let i = 1; i < n; i++) sum[i] = sum[i - 1] + ((y[i] + y[i - 1]) / 2) * (at[i] - at[i - 1]);
  const upTo = (s: number): number => {
    if (loop && s < 0) return upTo(s + total) - sum[n - 1];
    if (loop && s > total) return upTo(s - total) + sum[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      at[m] <= s ? (lo = m) : (hi = m);
    }
    const d = s - at[lo], t = d / (at[hi] - at[lo] || 1);
    return sum[lo] + (y[lo] + (lerp(y[lo], y[hi], t) - y[lo]) / 2) * d;
  };
  return y.map((v, i) => {
    const w = loop ? Math.min(r, total * 0.45) : Math.min(r, at[i], total - at[i]);
    return w < 1e-6 ? v : (upTo(at[i] + w) - upTo(at[i] - w)) / (2 * w);
  });
}
/** The greatest line of heights that is nowhere over `y` and falls no more than `g` a metre; with `up`, the least that is nowhere under it. */
function held(at: Float64Array, y: Float64Array, g: number, loop: boolean, up: boolean): Float64Array {
  const a = Float64Array.from(y), n = a.length, k = up ? -1 : 1, pass = (i: number, j: number, d: number): void => {
    if ((a[i] - a[j]) * k > g * d) a[i] = a[j] + k * g * d;
  };
  for (let t = loop ? 2 : 1; t > 0; t--) {
    for (let i = 1; i < n; i++) pass(i, i - 1, at[i] - at[i - 1]);
    if (loop) pass(0, n - 1, 0);
    for (let i = n - 2; i >= 0; i--) pass(i, i + 1, at[i + 1] - at[i]);
    if (loop) pass(n - 1, 0, 0);
  }
  return a;
}

function settleWay(work: Extract<Work, { kind: 'way' }>, b: Before): Laid {
  const { step, height } = b, loop = !!work.loop && work.line.length > 2, given = loop ? [...work.line, work.line[0]] : work.line, over = work.over ?? 'gap', half = work.width / 2, pad = padOf(work, step);
  if (given.length < 2) return { work, line: [...given], ys: Float32Array.from(given, ([x, z]) => height(x, z)), box: grown(boxOf(given), 0) };
  // where it is wet, looked for every half metre so that no brook is stepped over; one bridge goes over what is wet twice close by
  const back = pad + FACE, close = over === 'gap' ? 2 * back + 4 : 3;
  interface Run { from: number; to: number; of: string; level: number; deep: number }
  const first = evenly(given, 2), fs = lengths(first), total = fs[fs.length - 1], runs: Run[] = [], join = (to: Run[], r: Run, within: number): void => {
    const last = to[to.length - 1];
    if (last && r.from - last.to < within) (last.to = Math.max(last.to, r.to)), (last.level = Math.max(last.level, r.level)), (last.deep = Math.max(last.deep, r.deep));
    else to.push(r);
  }, found: Run[] = [];
  let e = 0;
  /** The water so far along the way and so far to its right. */
  const wetAt = (s: number, side: number): ReturnType<Before['water']> => {
    while (e > 0 && fs[e] > s) e--;
    while (e + 2 < fs.length && fs[e + 1] < s) e++;
    const [ax, az] = first[e], [bx, bz] = first[e + 1], l = fs[e + 1] - fs[e] || 1, t = (s - fs[e]) / l;
    return b.water(lerp(ax, bx, t) - ((bz - az) / l) * side, lerp(az, bz, t) + ((bx - ax) / l) * side);
  };
  for (let k = 0, m = Math.ceil(total * 2); k <= m; k++) {
    const s = (total * k) / m, w = wetAt(s, 0);
    if (w) join(found, { from: s, to: s, of: w.of, level: w.level, deep: w.level - w.bed }, 1.1);
  }
  // (what it crosses at a slant is wet under one side of it before the middle and under the other after)
  const broad = Math.ceil(half + pad), across = Array.from({ length: 2 * broad + 1 }, (_, k) => ((k - broad) * (half + pad)) / broad);
  for (const r of found) {
    const slant = (s: number): boolean => s > 0 && s < total && across.some((v) => wetAt(s, v)?.of === r.of);
    for (let d = 0; d < 1.5 * work.width && slant(r.from - 0.5); d += 0.5) r.from -= 0.5;
    for (let d = 0; d < 1.5 * work.width && slant(r.to + 0.5); d += 0.5) r.to += 0.5;
    join(runs, r, close);
  }
  // a gap begins and ends as far back on the bank as the way needs to come down from its height
  const gaps = runs.map((r) => (over === 'gap' ? { from: r.from <= 0.6 && !loop ? 0 : Math.max(0, r.from - 0.5 - back), to: r.to >= total - 0.6 && !loop ? total : Math.min(total, r.to + 0.5 + back) } : { from: Math.max(0, r.from - 0.5), to: Math.min(total, r.to + 0.5) }));
  const cuts = over === 'gap' ? gaps.flatMap((g) => [g.from, g.to]).sort((p, q) => p - q) : [], line: V2[] = [];
  let c = 0;
  for (let i = 0; i < first.length; i++) {
    for (; c < cuts.length && cuts[c] < fs[i] - 1e-3; c++) if (i && cuts[c] > fs[i - 1] + 1e-3) line.push([lerp(first[i - 1][0], first[i][0], (cuts[c] - fs[i - 1]) / (fs[i] - fs[i - 1])), lerp(first[i - 1][1], first[i][1], (cuts[c] - fs[i - 1]) / (fs[i] - fs[i - 1]))]);
    line.push(first[i]);
  }
  const at = lengths(line), n = line.length, y0 = Float64Array.from(line, ([x, z]) => height(x, z)), low = new Float64Array(n).fill(-Infinity), high = new Float64Array(n).fill(Infinity);
  runs.forEach((r, q) => {
    const ends = !loop && (r.from <= 0.6 || r.to >= total - 0.6), clear = over === 'fill' ? 0.5 : 0.8 + Math.min(1.6, (r.to - r.from) * 0.04);
    let i0 = 0, i1 = n - 1;
    while (i0 + 1 < n && at[i0 + 1] <= gaps[q].from + 1e-3) i0++;
    while (i1 > 0 && at[i1 - 1] >= gaps[q].to - 1e-3) i1--;
    const ya = r.from <= 0.6 && !loop ? y0[i1] : y0[i0], yb = r.to >= total - 0.6 && !loop ? y0[i0] : y0[i1];
    for (let i = i0; i <= i1; i++) {
      if (over === 'ford') {
        if (at[i] >= r.from - 0.1 && at[i] <= r.to + 0.1) (y0[i] = Math.max(y0[i], r.level - 0.3)), (high[i] = Math.max(y0[i], r.level - 0.25));
        continue;
      }
      y0[i] = lerp(ya, yb, clamp((at[i] - at[i0]) / (at[i1] - at[i0] || 1)));
      // (one that ends in water ends at its bank: it is a quay's to go on)
      if (!ends) (low[i] = r.level + clear), (y0[i] = Math.max(y0[i], low[i]));
    }
  });
  const even = clamp(work.even ?? 0.5), r = 3 + even * 27;
  let y = even > 0 ? evened(at, evened(at, y0, r, loop), r * 0.6, loop) : y0;
  if (work.grade) {
    const a = held(at, y, work.grade, loop, false), z = held(at, y, work.grade, loop, true);
    y = a.map((v, i) => (v + z[i]) / 2);
  }
  // up to a bridge or a causeway, and down to a ford, it goes by ramps
  const ramp = work.grade ?? 0.08, up = held(at, low, ramp, loop, true), down = held(at, high, ramp, loop, false);
  y = y.map((v, i) => Math.min(Math.max(v, up[i]), down[i]));
  // what is said of its height is kept, and between two such places it goes over the ground as it would have
  const gs = lengths(given), pins = (work.ys ?? []).flatMap((v, i) => (v === null || v === undefined || i >= given.length ? [] : [[gs[i], v] as V2]));
  if (loop && pins.length && pins[0][0] === 0) pins.push([total, pins[0][1]]);
  if (pins.length) {
    const find = (s: number): number => {
      let k = 0;
      while (k + 1 < n && at[k + 1] <= s + 1e-6) k++;
      return k + 1 < n && at[k + 1] - s < s - at[k] ? k + 1 : k;
    }, off = pins.map(([s, v]) => [s, v - y[find(s)]] as V2), g = work.grade ?? Infinity;
    y = y.map((v, i) => {
      const s = at[i], q = off.findIndex((p) => p[0] >= s - 1e-6), next = q < 0 ? null : off[q], last = q < 0 ? off[off.length - 1] : q > 0 ? off[q - 1] : null;
      let w = v + (next && last ? lerp(last[1], next[1], clamp((s - last[0]) / (next[0] - last[0] || 1))) : (next ?? last)![1] * (loop ? 1 : 1 - smooth(0, 60, Math.abs(s - (next ?? last)![0]))));
      if (g < Infinity) {
        let lo = -Infinity, hi = Infinity;
        for (const [ps, pv] of pins) (lo = Math.max(lo, pv - g * Math.abs(ps - s))), (hi = Math.min(hi, pv + g * Math.abs(ps - s)));
        w = lo <= hi ? clamp(w, lo, hi) : lerp(pins[Math.max(0, q - 1)][1], pins[Math.max(0, q)][1], clamp((s - pins[Math.max(0, q - 1)][0]) / (pins[Math.max(0, q)][0] - pins[Math.max(0, q - 1)][0] || 1)));
      }
      return w;
    });
  }
  const ys = Float32Array.from(y), rise = slopeOf(work.skirt), reaches = new Float32Array(n).fill(rise ? 0 : Math.max(0.01, work.skirt as number));
  if (rise) {
    const raw = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)], l = len(q[0] - a[0], q[1] - a[1]) || 1, right: V2 = [-(q[1] - a[1]) / l, (q[0] - a[0]) / l];
      return Math.max(daylight(p, right, half + pad, ys[i], rise, height), daylight(p, [-right[0], -right[1]], half + pad, ys[i], rise, height)) * 1.15 + 1;
    });
    for (let i = 0; i < n; i++) for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k++) reaches[i] = Math.max(reaches[i], Math.min(FARTHEST, raw[k]));
  }
  const crossings = runs.map((r, q) => {
    const s = (Math.max(0, r.from) + Math.min(total, r.to)) / 2;
    let i = 0;
    while (i + 2 < n && at[i + 1] < s) i++;
    const t = clamp((s - at[i]) / (at[i + 1] - at[i] || 1)), dx = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1];
    return { of: r.of, from: gaps[q].from, to: gaps[q].to, at: [lerp(line[i][0], line[i + 1][0], t), lerp(line[i][1], line[i + 1][1], t)] as V2, turn: turnTo([dx, dz]), level: r.level, deep: r.deep, over: lerp(ys[i], ys[i + 1], t) - r.level };
  });
  const open = over !== 'gap' ? [] : gaps.map((g): [number, number] => {
    let i = 0;
    while (i + 1 < n && at[i] < g.from - 1e-2) i++;
    let j = i;
    while (j + 1 < n && at[j] < g.to - 1e-2) j++;
    return [i, j];
  });
  let most = 0;
  for (const v of reaches) most = Math.max(most, v);
  return { work, line, ys, reaches, box: grown(boxOf(line), half + pad + most), ...(crossings.length ? { crossings } : {}), ...(open.length ? { gaps: open } : {}) };
}
/** Metres in which the end of a way comes down to the bank before a gap. */
const FACE = 1.2;

function settleChannel(work: Extract<Work, { kind: 'channel' }>, b: Before): Laid {
  const line = evenly(work.line, 2), at = lengths(line), n = line.length, y = n > 1 ? evened(at, Float64Array.from(line, ([x, z]) => b.height(x, z)), 8, false) : Float64Array.from(line, ([x, z]) => b.height(x, z)), ys = Float32Array.from(y);
  const half = wideOf(work, b.step) + padOf(work, b.step);
  if (work.water === undefined || n < 2) return { work, line, ys, box: grown(boxOf(line), half) };
  let wet: Float32Array | undefined, tied: string | undefined, joins: Laid['joins'], mouths: Laid['mouths'];
  const drop = typeof work.water === 'number' ? work.water : 0.3;
  if (work.water === 'joins') {
    // (the water it comes to may begin a little past its end)
    const end = (i: number, from: number) => {
      const l = len(line[i][0] - line[from][0], line[i][1] - line[from][1]) || 1, dx = (line[i][0] - line[from][0]) / l, dz = (line[i][1] - line[from][1]) / l;
      for (let d = 0; d <= work.width / 2 + 8; d += 0.5) {
        const w = b.water(line[i][0] + dx * d, line[i][1] + dz * d);
        if (w) return { ...w };
      }
      return null;
    }, p = end(0, 1), q = end(n - 1, n - 2), within = (e: ReturnType<typeof end>, i: number): number => {
      let k = i;
      for (let w = e; e && k >= 0 && k < n && (w = b.water(...line[k])) && w.of === e.of && Math.abs(w.level - e.level) < 0.1; ) k += i ? -1 : 1;
      return Math.abs(at[clamp(k, 0, n - 1)] - at[i]);
    };
    // (it is level with each as far as it lies in that)
    if (p || q) (mouths = [within(p, 0), within(q, n - 1)]), (wet = Float32Array.from(at, (s) => lerp((p ?? q)!.level, (q ?? p)!.level, clamp((s - mouths![0]) / Math.max(1e-6, at[n - 1] - mouths![0] - mouths![1]))))), (tied = (p && q ? (p.level <= q.level ? p : q) : (p ?? q)!).of), (joins = [p?.of ?? null, q?.of ?? null]);
  }
  if (!wet) {
    // it stands as far below its banks as was said and runs down the way they do, never up
    wet = Float32Array.from(y, (v) => v - drop);
    const down = y[0] >= y[n - 1];
    for (let k = 1; k < n; k++) {
      const i = down ? k : n - 1 - k;
      wet[i] = Math.min(wet[i], wet[down ? i - 1 : i + 1]);
    }
  }
  // how far down the bank that holds it runs, to either side and round its ends, before it is in the ground
  const level = wet, ways: V2[] = [[0, 1], [0, -1], [1, 0], [0.7, 0.7], [0.7, -0.7]], runs = line.map(([x, z], i) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)], l = (len(q[0] - p[0], q[1] - p[1]) || 1) * (i ? 1 : -1), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l;
    let most = 0;
    for (const [on, side] of i && i < n - 1 ? ways.slice(0, 2) : ways) for (let d = 0; most < BANK; d = d * 1.3 + 0.5) {
      if (d < BANK && b.height(x + (dx * on - dz * side) * (half + d), z + (dz * on + dx * side) * (half + d)) < level[i] + RIM - d / 2) continue;
      most = Math.max(most, Math.min(BANK, d));
      break;
    }
    return most * 1.15 + 1;
  }), reaches = Float32Array.from(line, (_, i) => Math.min(BANK, Math.max(...runs.slice(Math.max(0, i - 4), i + 5))));
  return { work, line, ys, wet, reaches, ...(tied ? { tied, joins, mouths } : {}), box: grown(boxOf(line), half + reaches.reduce((m, v) => Math.max(m, v), 0)) };
}
/** No bank round dug water runs down farther than this, metres. */
const BANK = 30;

// ---- what a settled work makes of a height -----------------------------------------------------------------
/** A settled work made ready to be asked of many places. */
export interface Done {
  laid: Laid;
  /** It changes heights; it cuts the ground along its outline; it holds water. */
  shapes: boolean;
  cuts: boolean;
  wets: boolean;
  ring: Float64Array;
  y: number;
  wide: number;
  pad: number;
  reach: number;
  rise: number;
  x: Float64Array;
  z: Float64Array;
  at: Float64Array;
  /** Of a way, how much it falls to its right, metres a metre; and which stretches are open. */
  lean: Float64Array | null;
  open: Uint8Array | null;
}
/** What of a work reaches a bucket of ground: of a line, which stretches of it (pairs of points, from and to). */
export interface Piece {
  done: Done;
  runs: number[];
}
const made = new WeakMap<Laid, Done>();
const NOTHING = new Float64Array(0);
export function ready(laid: Laid, step: number): Done {
  let d = made.get(laid);
  if (d) return d;
  const k = laid.work, line = laid.line ?? [], n = line.length, outline = k.kind === 'level' || k.kind === 'pit' || k.kind === 'pool' || k.kind === 'raise' ? k.outline : [], walled = (k.kind === 'level' || k.kind === 'pool') && !!k.wall;
  d = {
    laid, shapes: k.kind === 'level' ? !walled : k.kind === 'raise' || k.kind === 'way' || k.kind === 'channel' || k.kind === 'pool', cuts: k.kind === 'pit' || walled, wets: k.kind === 'pool' || (k.kind === 'pit' && k.water !== undefined) || (k.kind === 'channel' && !!laid.wet),
    ring: outline.length ? flatRing(outline) : NOTHING, y: laid.y ?? 0, wide: wideOf(k, step), pad: padOf(k, step), reach: laid.reach ?? 0, rise: k.kind === 'level' || k.kind === 'way' ? slopeOf(k.skirt) : 0, x: Float64Array.from(line, (p) => p[0]), z: Float64Array.from(line, (p) => p[1]), at: lengths(line), lean: null, open: null,
  };
  if (k.kind === 'way') {
    if (k.bank?.some((v) => v)) {
      const gs = lengths(k.loop ? [...k.line, k.line[0]] : k.line), bank = k.bank, last = k.line.length;
      let q = 0;
      d.lean = d.at.map((s) => {
        while (q + 2 < gs.length && gs[q + 1] < s) q++;
        return tan(clamp(lerp(bank[q % last] ?? 0, bank[(q + 1) % last] ?? 0, clamp((s - gs[q]) / (gs[q + 1] - gs[q] || 1))), -1, 1));
      });
    }
    d.open = new Uint8Array(n);
    for (const [a, z] of laid.gaps ?? []) for (let i = a; i < z; i++) d.open[i] = 1;
  }
  made.set(laid, d);
  return d;
}
/** The boxes it reaches: one, or of a line one to each `stretch` of its points. */
export function boxesOf(d: Done, stretch: number): { box: Rect; from: number; to: number }[] {
  const { laid, x, z } = d, k = laid.work;
  if ((k.kind !== 'way' && k.kind !== 'channel') || x.length < 2) return [{ box: laid.box, from: 0, to: 0 }];
  const out: { box: Rect; from: number; to: number }[] = [];
  for (let i = 0; i + 1 < x.length; i += stretch) {
    const to = Math.min(x.length - 1, i + stretch), r: Rect = [Infinity, Infinity, -Infinity, -Infinity];
    let reach = 0;
    for (let q = i; q <= to; q++) (r[0] = Math.min(r[0], x[q])), (r[1] = Math.min(r[1], z[q])), (r[2] = Math.max(r[2], x[q])), (r[3] = Math.max(r[3], z[q])), (reach = Math.max(reach, laid.reaches?.[q] ?? 0));
    out.push({ box: grown(r, d.wide + d.pad + reach), from: i, to });
  }
  return out;
}

/** A height brought between slopes that rise and fall from `y`, rounded where it meets them. */
const sloped = (h: number, y: number, bound: number): number => (h >= y ? smin(h, y + bound, Math.min(0.8, bound)) : smax(h, y - bound, Math.min(0.8, bound)));
/** What a level part at `y` makes of a height `off` metres past it. Beside a river a bank changes the ground by no more than `room`, or stands steep, so that it neither fills the river nor lets it out. */
function skirted(h: number, y: number, off: number, d: Done, reach: number, room: number): number {
  if (off <= 0) return y;
  if (off >= reach) return h;
  const to = d.rise ? lerp(sloped(h, y, off * d.rise), h, smooth(reach * 0.75, reach, off)) : lerp(y, h, smooth(0, reach, off));
  return to > h + room ? Math.max(h + room, Math.min(to, y - off * 2.5)) : to < h - room ? Math.min(h - room, Math.max(to, y + off * 2.5)) : to;
}

// where a line is nearest: on which stretch, how far along it, how far to its right, how far past its edge, and how much of it is left there
const near = { i: 0, t: 0, side: 0, far: 0, left: 1, at: 0 };
function nearest(d: Done, runs: readonly number[], px: number, pz: number, skip: number, not: number): boolean {
  const { x, z, open, at } = d;
  let best = Infinity;
  for (let r = 0; r < runs.length; r += 2)
    for (let i = runs[r]; i < runs[r + 1]; i++) {
      if (open !== null && open[i] === 1) continue;
      if (skip > 0 && Math.abs(at[i] - not) < skip) continue;
      const ax = x[i], az = z[i], dx = x[i + 1] - ax, dz = z[i + 1] - az, l2 = dx * dx + dz * dz || 1e-12, qx = px - ax, qz = pz - az, u = (qx * dx + qz * dz) / l2;
      const t = u < 0 ? 0 : u > 1 ? 1 : u, ex = qx - dx * t, ez = qz - dz * t, f = ex * ex + ez * ez;
      if (f >= best) continue;
      let far = Math.sqrt(f), left = 1;
      const l = Math.sqrt(l2), side = (qz * dx - qx * dz) / l;
      if (open !== null && ((u > 1 && open[i + 1] === 1) || (u < 0 && i > 0 && open[i - 1] === 1))) {
        // (it ends square before a gap, not round, and comes down in a face)
        left = 1 - smooth(d.pad, d.pad + FACE, (u > 1 ? u - 1 : -u) * l);
        far = Math.abs(side);
      }
      best = f;
      (near.i = i), (near.t = t), (near.side = side), (near.far = far), (near.left = left), (near.at = at[i] + l * t);
    }
  return best < Infinity;
}
function wayOver(d: Done, runs: readonly number[], h: number, x: number, z: number, room: number): number {
  const k = d.laid.work as Extract<Work, { kind: 'way' }>, ys = d.laid.ys!, half = k.width / 2, reaches = d.laid.reaches!;
  if (!nearest(d, runs, x, z, 0, 0)) return h;
  const height = (): number => lerp(ys[near.i], ys[near.i + 1], near.t) - (d.lean ? lerp(d.lean[near.i], d.lean[near.i + 1], near.t) * clamp(near.side, -half, half) : 0);
  const a = near.at, off = near.far - half - d.pad, reach = lerp(reaches[near.i], reaches[near.i + 1], near.t), left = near.left, one = lerp(h, skirted(h, height(), off, d, reach, room), left);
  if (off <= 0 || off >= reach) return one;
  // two legs of a hairpin: between them each has its say by how near it is, so that no step runs down the middle
  const apart = 2 * (half + d.pad + reach);
  if (d.at[runs[runs.length - 1]] - d.at[runs[0]] <= apart || !nearest(d, runs, x, z, apart, a)) return one;
  const off2 = near.far - half - d.pad, reach2 = lerp(reaches[near.i], reaches[near.i + 1], near.t);
  if (off2 >= reach2) return one;
  const two = lerp(h, skirted(h, height(), off2, d, reach2, room), near.left), w = (left * (1 - smooth(0, reach, off))) / (off * off), v = off2 <= 0 ? 1e9 : (near.left * (1 - smooth(0, reach2, off2))) / (off2 * off2);
  return w + v > 0 ? (one * w + two * v) / (w + v) : one;
}
function channelIn(d: Done, runs: readonly number[], h: number, x: number, z: number): number {
  const k = d.laid.work as Extract<Work, { kind: 'channel' }>;
  if (!nearest(d, runs, x, z, 0, 0)) return h;
  const { i, t, far, at } = near, { wet, joins, mouths, reaches } = d.laid, sides = d.wide - k.width / 2, off = far - k.width / 2, level = wet ? lerp(wet[i], wet[i + 1], t) : 0, bottom = (wet ? level : lerp(d.laid.ys![i], d.laid.ys![i + 1], t)) - k.depth;
  if (off <= 0 && (!wet || h >= bottom)) return Math.min(h, bottom);
  let bank = h;
  if (wet) {
    // where the ground is lower than its water a bank holds it, and its bed is filled, but not at the mouth of what it joins; the bank goes over into the ground before its reach is out
    const past = Math.max(0, far - d.wide - d.pad), reach = lerp(reaches![i], reaches![i + 1], t), crest = level + RIM - past / 2, total = d.at[d.at.length - 1], held = joins ? smooth(1, 6, Math.min(joins[0] ? at - mouths![0] : Infinity, joins[1] ? total - at - mouths![1] : Infinity)) : 1;
    if (off <= 0) return lerp(h, bottom, held);
    if (h < crest && past < reach) bank = lerp(h, crest, held * (1 - smooth(reach * 0.75, reach, past)));
  }
  return off < sides ? Math.min(bank, lerp(bottom, bank, off / sides)) : bank;
}
function poolIn(d: Done, h: number, x: number, z: number, step: number): number {
  const k = d.laid.work as Extract<Work, { kind: 'pool' }>, off = offFlat(d.ring, x, z), rim = d.y + RIM, past = Math.max(0, off - d.pad);
  if (off >= d.pad + d.reach) return h;
  let low = Math.max(h, rim - past / 2);
  if (low > h && d.laid.mouth) {
    // (the edge nearest to it is open)
    let m = Infinity;
    for (const [a, b] of d.laid.mouth) m = Math.min(m, (a - x) * (a - x) + (b - z) * (b - z));
    low = lerp(h, low, smooth(1, 6, Math.sqrt(m) - Math.abs(off)));
  }
  const bank = k.wall ? low : smin(low, rim + past * BACK, Math.min(0.8, past) + 1e-9);
  // (where the ground falls away faster than the bank does it goes over into it before its reach is out, and not by a step)
  if (off >= 0 || k.wall) return lerp(bank, h, smooth(d.reach * 0.75, d.reach, past));
  const edge = Math.max(k.edge, step), bed = Math.min(bank, d.y - k.depth);
  return off <= -edge ? bed : lerp(bank, bed, smooth(0, edge, -off));
}
/** What a list of works makes of a height at a place, in the order they stand; `room` is how much a bank may change it. What cuts the ground is not in it (`cutAt`). */
export function heighten(list: readonly Piece[], h: number, x: number, z: number, step: number, room: number): number {
  for (let q = 0; q < list.length; q++) {
    const { done: d, runs } = list[q], b = d.laid.box, k = d.laid.work;
    if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    if (k.kind === 'level') h = skirted(h, d.y, offFlat(d.ring, x, z) - d.pad, d, d.reach, room);
    else if (k.kind === 'way') h = wayOver(d, runs, h, x, z, room);
    else if (k.kind === 'pool') h = poolIn(d, h, x, z, step);
    else if (k.kind === 'channel') h = channelIn(d, runs, h, x, z);
    else if (k.kind === 'raise') {
      const off = offFlat(d.ring, x, z);
      if (off < 0) h += k.by * smooth(0, k.skirt, -off);
    }
  }
  return h;
}
/** What of a work shuts the pits it is laid over, those in some boxes: a level, a way, a pool or a channel with its slopes where it lies, and of a line one piece to each stretch. What only changes the ground there is (`raise`, `lay`) leaves a hole a hole. */
export function lidsOf(d: Done, pits: readonly Rect[]): Done[] {
  const { laid, x, z, open } = d, k = laid.work;
  if ((k.kind === 'level' || k.kind === 'pool') && !k.wall) return pits.some((p) => meets(p, laid.box)) ? [d] : [];
  if ((k.kind !== 'way' && k.kind !== 'channel') || x.length < 2) return [];
  const half = d.wide, n = x.length, out: Done[] = [], loop = k.kind === 'way' && k.loop && x[0] === x[n - 1] && z[0] === z[n - 1], shut = (i: number): boolean => i >= 0 && i + 1 < n && open?.[i] !== 1, along = (i: number): V2 => ((l) => [(x[i + 1] - x[i]) / l, (z[i + 1] - z[i]) / l])(len(x[i + 1] - x[i], z[i + 1] - z[i]) || 1);
  /** How far to the right its edge is at a point: at a bend on the line that halves it, so that one piece goes on from another, and where a loop closes too. */
  const side = (i: number): V2 => {
    const p = loop && !i ? n - 2 : i - 1, q = loop && i === n - 1 ? 0 : i, a = shut(p) ? along(p) : along(q), b = shut(q) ? along(q) : a, ux = a[0] + b[0], uz = a[1] + b[1], l2 = Math.max(1, ux * ux + uz * uz);
    return [(-uz * 2 * half) / l2, (ux * 2 * half) / l2];
  };
  for (let i = 0; i + 1 < n; i++) {
    if (!shut(i) || !pits.some((p) => meets(p, grown([Math.min(x[i], x[i + 1]), Math.min(z[i], z[i + 1]), Math.max(x[i], x[i + 1]), Math.max(z[i], z[i + 1])], 2 * half)))) continue;
    const a = side(i), b = side(i + 1), ring: Ring = [[x[i] - a[0], z[i] - a[1]], [x[i + 1] - b[0], z[i + 1] - b[1]], [x[i + 1] + b[0], z[i + 1] + b[1]], [x[i] + a[0], z[i] + a[1]]];
    out.push({ ...d, laid: { ...laid, box: boxOf(ring) }, ring: flatRing(ring) });
  }
  return out;
}
/** What has cut the ground at a place, by what was laid there last: a pit that nothing shuts, or a level or a pool with walls. In the list are those and, over a pit, what shuts it (`lidsOf`). */
export function cutAt(cuts: readonly Done[], x: number, z: number): Done | null {
  let shut = false;
  for (let q = cuts.length - 1; q >= 0; q--) {
    const d = cuts[q], b = d.laid.box;
    if ((shut && d.laid.work.kind === 'pit') || x < b[0] || x > b[2] || z < b[1] || z > b[3] || !insideFlat(d.ring, x, z)) continue;
    if (d.cuts) return d;
    shut = true;
  }
  return null;
}
/** The height of the floor in what cuts the ground. */
export const floorOf = (d: Done): number => (d.laid.work.kind === 'level' ? d.y : d.y - (d.laid.work as { depth: number }).depth);
/** Where the line of a channel is nearest to a place, or some stretches of it: how far off that is, with the stretch and how far along it in `on`. */
export function besideOf(d: Done, runs: readonly number[], x: number, z: number, on: { i: number; t: number }): number {
  if (!nearest(d, runs, x, z, 0, 0)) return Infinity;
  (on.i = near.i), (on.t = near.t);
  return near.far;
}
/** Dug water that was found at a place: whose, its level as it was laid, how it runs, and of a channel on which stretch and how far along it. */
export interface Dug {
  done: Done | null;
  level: number;
  way: V2 | null;
  i: number;
  t: number;
}
/** The dug water at a place, or `but` for one the others: the last work that has any there, going on under its banks. In an open pit there is none but its own. */
export function wetIn(list: readonly Piece[], cuts: readonly Done[], x: number, z: number, out: Dug, but: Done | null = null): boolean {
  const cut = cuts.length ? cutAt(cuts, x, z) : null, pit = cut !== null && cut.laid.work.kind === 'pit';
  // (under its banks, not on past the wall of what was cut beside it)
  const past = (d: Done): number => (d.cuts || (cut && cut !== d) ? 0 : d.pad);
  for (let q = list.length - 1; q >= 0; q--) {
    const { done: d, runs } = list[q], b = d.laid.box, k = d.laid.work;
    if (!d.wets || d === but || (pit && d !== cut) || x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    if (k.kind === 'channel') {
      // (in the pool it joins the water is that one's: it may have run dry itself)
      if (d.laid.joins && list.some(({ done: p }) => p !== but && p.laid.work.kind === 'pool' && d.laid.joins!.includes(p.laid.work.id) && offFlat(p.ring, x, z) <= past(p))) continue;
      if (!nearest(d, runs, x, z, 0, 0) || near.far > d.wide) continue;
      const wet = d.laid.wet!, i = near.i, dx = d.x[i + 1] - d.x[i], dz = d.z[i + 1] - d.z[i], l = len(dx, dz) || 1, fall = (wet[i] - wet[i + 1]) / l, v = clamp(Math.sqrt(Math.abs(fall)) * 6, 0, 2.5) * (fall < 0 ? -1 : 1);
      (out.done = d), (out.level = lerp(wet[i], wet[i + 1], near.t)), (out.i = i), (out.t = near.t), (out.way = v ? [(dx / l) * v, (dz / l) * v] : null);
      return true;
    }
    if (k.kind === 'pit' ? d !== cut : offFlat(d.ring, x, z) > past(d)) continue;
    (out.done = d), (out.level = k.kind === 'pit' ? d.y - k.water! : d.y), (out.way = null), (out.i = 0), (out.t = 0);
    return true;
  }
  return false;
}

// ---- what a structure asks of the ground ---------------------------------------------------------------------
/**
 * The parts of a structure's game data that speak of the ground, as Flexitect gives them (`derive(model)`: hand it over as it
 * is): in the structure's own frame, its front to +Z, its ground at y = 0.
 */
export interface Footprint {
  bounds?: { min: P3; max: P3 };
  ground?: { kind: 'earth' | 'paving' | 'water'; of: string; shape: MPoly }[];
  /** `water` is how far below the ground water stands in one. */
  pits?: { of: string; outline: V2[]; depth: number; water?: number }[];
  /** Its rooms: over those of the ground floor there is a roof. */
  spaces?: { id: string; storey: number; y: number; height: number; outline: V2[] }[];
}
export interface Placed {
  /** A name for the whole of it: every work carries it as `of`. */
  id: string;
  at: V2;
  /** About +Y, as the structure itself is turned. */
  turn?: number;
  /** The height of its ground; left out, the mean of what is there. */
  y?: number;
  /** How the ground falls back to the land round it (left out, a bank of 26 degrees), or the surface of a wall that holds it. */
  skirt?: Skirt;
  wall?: string;
  /** Metres of level ground past its bounds; false for what stands on legs over the land or the water as it is. */
  apron?: number | false;
  /** What its trodden and its paved ground is, and how deep its water is; a depth of 0 leaves the water to whoever draws the structure. */
  earth?: string;
  paving?: string;
  deep?: number;
}
/** What has to be done to the ground for a structure to stand on it: level ground, its cellars open, its yard laid, nothing growing in it. */
export function worksFor(from: Footprint, o: Placed): Work[] {
  const { id } = o, turn = o.turn ?? 0, apron = o.apron === false ? 0 : (o.apron ?? 0.5), move = (p: V2): V2 => {
    const q = turned(p, turn);
    return [q[0] + o.at[0], q[1] + o.at[1]];
  }, all = (m: MPoly): MPoly => m.map((p) => p.map((r) => r.map(move))), y = o.y === undefined ? {} : { y: o.y };
  const box: Rect = from.bounds ? [from.bounds.min[0], from.bounds.min[2], from.bounds.max[0], from.bounds.max[2]] : [Infinity, Infinity, -Infinity, -Infinity], take = ([x, z]: V2): void => void ((box[0] = Math.min(box[0], x)), (box[1] = Math.min(box[1], z)), (box[2] = Math.max(box[2], x)), (box[3] = Math.max(box[3], z)));
  if (!from.bounds) from.ground?.forEach((g) => g.shape.forEach((p) => p[0].forEach(take))), from.pits?.forEach((p) => p.outline.forEach(take));
  if (!(box[2] > box[0] && box[3] > box[1])) return [];
  const ringOf = ([x0, z0, x1, z1]: Rect): Ring => ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as Ring).map(move), plot = ringOf(grown(box, apron));
  const out: Work[] = [...(o.apron === false ? [] : [{ id: `${id}/level`, of: id, kind: 'level' as const, ...(o.wall ? { outline: plot, wall: o.wall } : { outline: ringOf(box), margin: apron }), ...y, skirt: o.skirt ?? { slope: 26 } }]), { id: `${id}/clear`, of: id, kind: 'clear', outline: [[plot]], margin: 0.5 }];
  const name = (g: { of: string; kind: string }, i: number): string => `${id}/${g.of || g.kind}${i + 1}`;
  // (water before pits: laid over one it would shut it)
  if (o.deep !== 0) from.ground?.forEach((g, i) => g.kind === 'water' && g.shape.forEach((p, k) => out.push({ id: k ? `${name(g, i)}.${k + 1}` : name(g, i), of: id, kind: 'pool', outline: p[0].map(move), depth: o.deep ?? 1.4, edge: 1 })));
  from.pits?.forEach((p, i) => out.push({ id: `${id}/${p.of || `pit${i + 1}`}`, of: id, kind: 'pit', outline: p.outline.map(move), ...y, depth: p.depth, ...(p.water === undefined ? {} : { water: p.water }) }));
  from.ground?.forEach((g, i) => g.kind !== 'water' && out.push({ id: name(g, i), of: id, kind: 'lay', outline: all(g.shape), surface: g.kind === 'earth' ? (o.earth ?? 'dirt') : (o.paving ?? 'paving') }));
  // (at whatever height its ground turns out to be, if that was not said)
  from.spaces?.forEach((s) => s.storey === 0 && out.push({ id: `${id}/roof/${s.id}`, of: id, kind: 'cover', outline: s.outline.map(move), ...(o.y === undefined ? { y: -1e4, height: 2e4 } : { y: o.y + s.y, height: s.height }) }));
  return out;
}
