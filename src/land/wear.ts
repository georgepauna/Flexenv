// What rain and frost do to the bones. Streams cut down in proportion to what runs in them (stream power, solved from the
// mouth up as Braun and Willett do, so that a step may be as long as one likes), what they cut is laid where the slope gives
// out, tops creep round, and ground steeper than it can stand slips.
import { clamp, lerp, smooth } from '../maths';
import type { Form, Model } from '../model';
import { noise2 } from '../noise';
import { hash, hash2, roll2 } from '../rng';
import { Flow, ROOT2 } from './flow';
import { steepness, type Frame } from './raise';
import { blur, grain, linear } from './raster';
import { runDown } from './rivers';

/** A land while it is made: its rasters, and how water comes to it and leaves it. */
export interface Ground extends Frame {
  h: Float32Array;
  keep: Float32Array;
  rock: Float32Array;
  /** Under the sea, 1. */
  sea: Uint8Array;
  /** Where water leaves: the sea and the edge, but not where water comes in over it. */
  open: Uint8Array;
  /** What falls on each point and what comes in over the edge there, m² of country. */
  own: Float32Array;
  /** The way of rivers that were said, and which must be kept free. */
  forced?: Int32Array;
  ways?: number[][];
  /** The level of a lake that is held over a point; -1e9 where none is. */
  still?: Float32Array;
}

/** What the sea covers: ground under 0 that hangs together with the edge, or with one of the points `from`. */
export function seaOf(h: Float32Array, { nx, nz }: Frame, has: boolean, from: readonly number[] = []): Uint8Array {
  const sea = new Uint8Array(nx * nz);
  if (!has) return sea;
  const stack: number[] = [], wet = (k: number): void => void (h[k] <= 0 && !sea[k] && ((sea[k] = 1), stack.push(k)));
  edgeOf(nx, nz, wet), from.forEach(wet);
  while (stack.length) {
    const k = stack.pop()!, i = k % nx;
    if (i > 0) wet(k - 1);
    if (i < nx - 1) wet(k + 1);
    if (k >= nx) wet(k - nx);
    if (k < (nz - 1) * nx) wet(k + nx);
  }
  return sea;
}
export function edgeOf(nx: number, nz: number, f: (k: number) => void): void {
  for (let i = 0; i < nx; i++) f(i), f((nz - 1) * nx + i);
  for (let j = 1; j < nz - 1; j++) f(j * nx), f(j * nx + nx - 1);
}

/** Rock in beds: how hard it is at a height, and the height that a slope worn even would have there, cut in steps. */
export interface Beds {
  hard(x: number, y: number, z: number): number;
  step(x: number, y: number, z: number): number;
}
export function bedsOf(model: Model): Beds | null {
  const f = [...model.forms].reverse().find((k): k is Extract<Form, { kind: 'beds' }> => k.kind === 'beds');
  if (!f) return null;
  const seed = hash(model.seed, 'beds'), lie = noise2(seed), long = Math.max(...model.size) * 0.9, lo = f.from ?? -1e9, hi = f.to ?? 1e9;
  // beds of no two thicknesses: a hard one and the soft one under it are one storey
  const floor = (n: number): number => (n + 0.55 * (roll2(seed + 1, n, 0) - 0.5)) * f.thick, part = (n: number): number => 0.3 + 0.35 * roll2(seed + 2, n, 0);
  const at = (x: number, y: number, z: number): [number, number, number] => {
    const v = y + lie(x / long + 0.37, z / long + 0.61) * f.thick * 1.2;
    let n = Math.floor(v / f.thick);
    if (v < floor(n)) n--;
    else if (v >= floor(n + 1)) n++;
    const a = floor(n);
    return [n, (v - a) / (floor(n + 1) - a), floor(n + 1) - a];
  };
  const within = (y: number): number => (y < lo || y > hi ? 0 : 1);
  return {
    hard(x, y, z) {
      const [n, t] = at(x, y, z), p = part(n);
      return within(y) * f.hard * smooth(1 - p - 0.06, 1 - p + 0.04, t) * (0.6 + 0.4 * roll2(seed + 3, n, 0));
    },
    step(x, y, z) {
      if (!within(y)) return y;
      // the soft foot of a storey lies flat, its hard head stands: the same storey, its height put where the hard rock is
      const [n, t, thick] = at(x, y, z), p = part(n), s = 1 - p, k = lerp(1, 0.1, f.hard), low = s * k, u = t < s ? t * k : low + ((t - s) / p) * (1 - low);
      return y + (u - t) * thick * Math.min(1, (y - lo) / f.thick, (hi - y) / f.thick);
    },
  };
}

export interface WearOptions {
  turns: number;
  /** How much rain in all: 1 cuts a valley back from its mouth about as far as is left of it. */
  much: number;
  /** m² that must drain through a point before a stream begins there. */
  spring: number;
  /** How much of a hollow is filled at each step; the rest is for the streams to cut open. */
  fill: number;
  /** How much of what is taken off comes back from below. */
  rise: number;
  /** The long side of the place. */
  long: number;
  seed: number;
  beds: Beds | null;
  /** How far its beds are clay, 0 to 1: its tops stay as sharp as the gullies between leave them. */
  clay: number;
  /** The bones before anything was at them. */
  raw: Float32Array;
}
export function wear(model: Model, g: Ground, o: WearOptions): void {
  const { nx, nz, cell, h, sea, open, own, forced } = g, N = nx * nz, { age } = model, flow = new Flow(nx, nz), area = new Float32Array(N), cut = new Float32Array(N), load = new Float32Array(N), laid = new Float32Array(N), slid = new Float32Array(N), a2 = cell * cell, spring = Math.sqrt(o.spring), each = o.much / Math.max(1, o.turns);
  // how far tops have crept round, as steps of mixing with what is next to them
  const reach = ((4 + o.long / 260) * lerp(0.25, 0.95, age.loose) * (1 - 0.7 * o.clay)) / cell, round = (reach * reach * 2.5) / o.turns;
  const hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2, soft = new Float32Array(N), tall = new Float32Array(N);
  const { long } = o;
  const kind = grain(hash(model.seed, 'rock/soft'), g, long * 0.16, 0.6), firm = grain(hash(model.seed, 'rock/firm'), g, long * 0.1, 0.65), repose = steepness(age.repose), wall = steepness(64);
  for (let k = 0; k < N; k++) {
    // (no stream digs a river's bed that was said deeper than its valley)
    const n = kind[k], r = Math.max(g.rock[k], 0.75 * smooth(0, 0.42, firm[k] * 0.9 + 0.5 - age.loose));
    soft[k] = clamp(1 + 1.3 * n, 0.35, 1.8) * lerp(1, 0.45, g.rock[k]) * (1 - 0.94 * g.keep[k]) * (forced && forced[k] >= 0 ? 0.04 : 1);
    tall[k] = lerp(repose * (1 + 0.3 * n), wall, r) * cell;
  }
  for (let t = 0; t < o.turns; t++) {
    // (water slips each point only towards the next on its way, slowly; now and then all that stands too steep comes down, and the last turns cut their gullies in what is left)
    const slips = t === o.turns - 3 && !o.beds;
    if (slips) {
      slid.set(h), lean(h, g, (k) => tall[k] * 1.12);
      for (let k = 0; k < N; k++) slid[k] -= h[k];
    }
    runDown(g);
    flow.route(h, { open, forced, jitter: 1, seed: hash2(o.seed, t, 1) });
    flow.gather(own, area);
    const { to, order, spill } = flow, slack = 0.25 + 0.5 * (t / o.turns);
    cut.fill(0);
    for (let c = 0; c < N; c++) {
      const k = order[c], q = to[k];
      if (q < 0 || sea[k]) continue;
      const was = h[k], base = sea[q] && h[q] < 0 ? 0 : h[q];
      if (was <= base) continue;
      const far = Math.abs(q - k) === 1 || Math.abs(q - k) === nx ? 1 : ROOT2, i = k % nx, hard = o.beds ? o.beds.hard(i * cell - hx, was, ((k - i) / nx) * cell - hz) : 0;
      // (a stream begins the sooner the steeper it is there)
      const fall = (was - base) / (cell * far), run = Math.sqrt(area[k]) - Math.max(1.6 * cell, spring * clamp(0.3 / (fall + 0.03), 0.6, 1.25)), f = run > 0 ? (each * run * soft[k] * (1 - 0.85 * hard)) / (cell * far) : 0;
      let y = (was + f * base) / (1 + f);
      const most = base + lerp(tall[k], wall * cell, hard) * far;
      if (y > most) y += (most - y) * slack;
      (h[k] = y), (cut[k] = was - y);
    }
    // what was cut goes down with the water, and stays where the slope gives out
    load.fill(0), laid.fill(0);
    for (let c = N - 1; c >= 0; c--) {
      const k = order[c], q = to[k];
      if (q < 0) continue;
      const all = load[k] + cut[k];
      if (all <= 0 && spill[k] <= h[k]) continue;
      const slope = Math.max(0, h[k] - h[q]) / cell, deep = spill[k] - h[k];
      let lie = (0.55 * all * a2) / area[k] / (1 + (slope / 0.06) * (slope / 0.06));
      // a hollow is filled by what comes into it, unless it is one that was asked for
      if (deep > 0 && g.keep[k] < 1) lie = Math.max(Math.min(lie, deep), deep * o.fill * (1 - g.keep[k]));
      (laid[k] = lie), (load[q] += Math.max(0, all - lie));
    }
    spread(laid, nx, nz, load);
    for (let k = 0; k < N; k++) if (!sea[k] && !open[k]) h[k] += load[k];
    // country that has been lightened rises again, evenly over a wide way: so its tops stand about where the bones put them
    if (o.rise > 0) {
      if (slips) for (let k = 0; k < N; k++) cut[k] += slid[k];
      const wide = blur(cut, nx, nz, Math.max(1, Math.round(long / 9 / cell)), 2);
      for (let k = 0; k < N; k++) if (h[k] > 0 || !model.waters.sea) h[k] += o.rise * wide[k] * (model.waters.sea ? clamp(h[k] / 60) : 1);
    }
    if (t < o.turns - 1) lift(g, o.raw, long, 0.6);
    for (let s = round; s > 0; s -= 0.8) creep(g, Math.min(0.8, s), cut);
  }
}
/**
 * Mountains stand as high as their bones were raised, whatever the wear took off their tops: where the highest ground about has come
 * down, it is drawn up from the valleys' floors, by `share` of what is missing: the more the higher it stands, so that a side
 * goes up gently from its foot and ends in faces. Told by squares a twentieth of the place wide.
 */
export function lift(g: Ground, raw: Float32Array, long: number, share: number): void {
  const { h, nx, nz, cell } = g, B = Math.max(2, Math.round(long / 22 / cell)), mx = Math.ceil(nx / B) + 1, mz = Math.ceil(nz / B) + 1, was = new Float32Array(mx * mz).fill(-1e9), is = new Float32Array(mx * mz).fill(-1e9), low = new Float32Array(mx * mz).fill(1e9);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0, r = Math.floor(j / B) * mx; i < nx; i++, k++) {
    const q = r + Math.floor(i / B);
    if (raw[k] > was[q]) was[q] = raw[k];
    if (h[k] > is[q]) is[q] = h[k];
    if (h[k] < low[q]) low[q] = h[k];
  }
  const round = (f: Float32Array, r: number, most: boolean): Float32Array => {
    const out = new Float32Array(f.length);
    for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++) {
      let v = most ? -1e9 : 1e9;
      for (let b = Math.max(0, j - r); b <= Math.min(mz - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(mx - 1, i + r); a++) if (Math.abs(f[b * mx + a]) < 1e8) v = most ? Math.max(v, f[b * mx + a]) : Math.min(v, f[b * mx + a]);
      out[j * mx + i] = v;
    }
    return out;
  };
  const top = round(was, 1, true), now = round(is, 1, true), floor = blur(round(low, 2, false), mx, mz, 1), by = new Float32Array(mx * mz);
  let some = false;
  for (let q = 0; q < by.length; q++) {
    const high = top[q] - floor[q], stands = now[q] - floor[q];
    by[q] = high > 30 && stands > 5 ? clamp(high / stands - 1, 0, 0.7) * smooth(30, 110, high) * share : 0;
    if (by[q] > 0.01) some = true;
  }
  if (!some) return;
  const even = blur(by, mx, mz, 1, 1), tall = now.map((v, q) => Math.max(5, v - floor[q]));
  for (let q = 0; q < by.length; q++) by[q] = Math.max(even[q], by[q] * 0.85);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const u = (i + 0.5) / B - 0.5, v = (j + 0.5) / B - 0.5, f = linear(by, mx, mz, u, v);
    if (f <= 0) continue;
    const up = Math.max(0, h[k] - linear(floor, mx, mz, u, v));
    h[k] += up * f * Math.min(1, up / linear(tall, mx, mz, u, v));
  }
}
/** What falls from faces lies at their feet and fills the bottoms of narrow valleys: fans and aprons, gentle below and steeper up to the rock. Nothing is taken from what stands over them, and gentle country is left as it is. */
export function apron(g: Ground, long: number, share: number): void {
  const { h, nx, nz, cell, keep, sea } = g;
  for (const wide of [long / 48, long / 110, long / 250]) {
    const r = Math.round(wide / cell);
    if (r < 1 || share <= 0) continue;
    const even = blur(h, nx, nz, r, 2);
    for (let k = 0; k < h.length; k++) {
      const up = even[k] - h[k] - 0.05 * wide;
      if (up > 0 && !sea[k]) h[k] += up * share * (1 - keep[k]);
    }
  }
}
/** Ground worn even in rock that lies in beds, cut into the steps such ground has: not in the ways of streams, and not where it hardly slopes. */
export function cutBeds(g: Ground, beds: Beds, area: Float32Array, spring: number): void {
  const { h, nx, nz, cell } = g, was = Float32Array.from(h), hx = (nx - 1) / 2, hz = (nz - 1) / 2, r = 2;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    if (h[k] <= 0 && g.sea[k]) continue;
    const dx = was[j * nx + Math.min(nx - 1, i + r)] - was[j * nx + Math.max(0, i - r)], dz = was[Math.min(nz - 1, j + r) * nx + i] - was[Math.max(0, j - r) * nx + i], slope = Math.sqrt(dx * dx + dz * dz) / (2 * r * cell), share = smooth(0.05, 0.22, slope) * smooth(30, 8, area[k] / spring);
    if (share > 0) h[k] = lerp(was[k], beds.step((i - hx) * cell, was[k], (j - hz) * cell), share);
  }
}
/** Takes off whatever stands steeper than it can, whichever way it faces: `most` says how much each point may rise over a step of the raster. Swept over from the four corners, so that no way along the raster counts for more than another. */
export function lean(h: Float32Array, { nx, nz }: Frame, most: (k: number) => number): void {
  for (let turn = 0; turn < 4; turn++) {
    const di = turn === 0 || turn === 3 ? 1 : -1, dj = turn < 2 ? 1 : -1;
    for (let j = dj > 0 ? 0 : nz - 1; j >= 0 && j < nz; j += dj) for (let i = di > 0 ? 0 : nx - 1, k = j * nx + i; i >= 0 && i < nx; i += di, k += di) {
      const a = Math.min(i > 0 ? h[k - 1] : Infinity, i < nx - 1 ? h[k + 1] : Infinity), b = Math.min(j > 0 ? h[k - nx] : Infinity, j < nz - 1 ? h[k + nx] : Infinity), y = h[k];
      if (y <= a && y <= b) continue;
      const f = most(k), d = a - b, top = d >= f ? b + f : d <= -f ? a + f : (a + b + Math.sqrt(2 * f * f - d * d)) / 2;
      if (y > top) h[k] = top;
    }
  }
}
/** Each point's share laid over the nine round it. */
function spread(f: Float32Array, nx: number, nz: number, out: Float32Array): void {
  out.set(f);
  for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++)
    out[k] = f[k] * 0.25 + (f[k - 1] + f[k + 1] + f[k - nx] + f[k + nx]) * 0.125 + (f[k - nx - 1] + f[k - nx + 1] + f[k + nx - 1] + f[k + nx + 1]) * 0.0625;
}
/** Gentle tops and edges go round; between two steep sides a crest stays sharp. `share` 1 makes a point nearly the mean of those round it; `was` is room to work in. */
function creep(g: Ground, share: number, was: Float32Array): void {
  const { h, nx, nz, cell, sea, rock } = g, least = 0.3 * 4 * cell, most = 0.62 * 4 * cell;
  was.set(h);
  for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
    if (sea[k]) continue;
    const mean = ((was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx]) * 4 + was[k - nx - 1] + was[k - nx + 1] + was[k + nx - 1] + was[k + nx + 1]) / 20;
    const y = was[k], steep = Math.abs(was[k - 1] - y) + Math.abs(was[k + 1] - y) + Math.abs(was[k - nx] - y) + Math.abs(was[k + nx] - y), t = steep <= least ? 1 : steep >= most ? 0.3 : 1 - (0.7 * (steep - least)) / (most - least);
    h[k] += (mean - y) * share * t * (1 - 0.85 * rock[k]);
  }
}
