// Ice: what the glaciers of an age that is gone did to the ground, and those that stand on it now. Both come of one reckoning:
// snow that outlives the summer above a line, runs down the valleys as ice and melts below it.
import type { V2 } from '../geom';
import { clamp, cos, len, lerp, pow, sin, smin, smooth, TAU } from '../maths';
import type { Climate, Model } from '../model';
import { fbm2, noise2 } from '../noise';
import { hash, rng } from '../rng';
import { DI, DJ, Flow, Heap, ROOT2 } from './flow';
import type { Frame } from './raise';
import { blur, cubic } from './raster';
import type { Ground } from './wear';

/** How high up snow outlives the summer, metres over the sea: glaciers are fed above it and melt below it. Much snow brings it down. */
export const firnLine = (c: Climate): number => (c.rain < 0.02 ? 1e6 : (c.warmth + c.swing - (1 + 5 * c.rain)) / 0.0065);

/** Half the width of a glacier that so many m² of snow feed. */
const halfOf = (fed: number): number => 165 * pow(fed / 1e6, 0.36);

interface Run {
  flow: Flow;
  /** m² of snowfield that feed the ice at each point. */
  fed: Float32Array;
}
/** Where ice runs, fed over a line and melting under it; `come` is what comes in over the edge. */
function run(top: Float32Array, { nx, nz, cell }: Frame, line: number, span: number, come: readonly [number, number][]): Run {
  const N = nx * nz, open = new Uint8Array(N), even = blur(top, nx, nz, 1, 2), fed = new Float32Array(N), a2 = cell * cell;
  for (let k = 0; k < N; k++) {
    const i = k % nx;
    if (i === 0 || i === nx - 1 || k < nx || k >= N - nx) open[k] = 1;
    fed[k] = a2 * clamp((top[k] - line) / span, -1.6, 1);
  }
  for (const [k, q] of come) (fed[k] += q), (open[k] = 0);
  const flow = new Flow(nx, nz).route(even, { open });
  for (let c = N - 1; c >= 0; c--) {
    const k = flow.order[c], t = flow.to[k];
    if (fed[k] < 0) fed[k] = 0;
    // (a tongue melts over all its width, and so comes to an end in its valley)
    const melt = clamp((line - top[k]) / span, 0, 1.6);
    if (melt > 0 && fed[k] > 0) fed[k] = Math.max(0, fed[k] - melt * cell * 1.6 * halfOf(fed[k]));
    if (t >= 0) fed[t] += fed[k];
  }
  return { flow, fed };
}
/** For each point the middle of the ice stream it belongs to, the nearest in widths, and how many half widths off it is. */
function streams(half: Float32Array, { nx, nz, cell }: Frame): { of: Int32Array; off: Float32Array } {
  const N = nx * nz, of = new Int32Array(N).fill(-1), off = new Float32Array(N).fill(1e9);
  for (let k = 0; k < N; k++) if (half[k] > 0) (of[k] = k), (off[k] = 0);
  const pull = (k: number, i: number, j: number, n: number): void => {
    const s = of[n];
    if (s < 0) return;
    const a = (s % nx) - i, b = ((s / nx) | 0) - j, d = (Math.sqrt(a * a + b * b) * cell) / half[s];
    if (d < off[k] && d < 2.2) (off[k] = d), (of[k] = s);
  };
  for (let t = 0; t < 2; t++) {
    for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) pull(k, i, j, k - 1), pull(k, i, j, k - nx - 1), pull(k, i, j, k - nx), pull(k, i, j, k - nx + 1);
    for (let j = nz - 2; j > 0; j--) for (let i = nx - 2, k = j * nx + i; i > 0; i--, k--) pull(k, i, j, k + 1), pull(k, i, j, k + nx + 1), pull(k, i, j, k + nx), pull(k, i, j, k + nx - 1);
  }
  return { of, off };
}

/**
 * What the ice of the past took: valleys scoured round, deeper where more ice came together and shallow again where it ended,
 * so that water stands in them; hollows under the tops; and low country gone over to knolls and basins. Gives what fed the
 * ice at each point.
 */
export function scour(model: Model, g: Ground, come: readonly [number, number][]): Run | null {
  const { ice } = model.age, { nx, nz, cell, h, keep, rock } = g, N = nx * nz, long = Math.max(...model.size);
  if (ice <= 0) return null;
  // the reach of the heights, without the few greatest and least
  const some: number[] = [];
  for (let k = 0; k < N; k += 7) if (h[k] > 0 || !model.waters.sea) some.push(h[k]);
  if (some.length < 20) return null;
  some.sort((a, b) => a - b);
  const lo = some[Math.floor(some.length * 0.03)], hi = some[Math.floor(some.length * 0.985)], span = Math.max(30, hi - lo), line = Math.min(lerp(hi + 0.1 * span, lo + 0.12 * span, ice), firnLine(model.climate)), seed = hash(model.seed, 'ice'), much = noise2(seed), stands = Math.min(1, span / 260);
  const r = run(h, g, line, span * 0.35, come), { flow, fed } = r, half = new Float32Array(N), bed = new Float32Array(N), least = Math.max(2.4 * cell, 45), big = 0.6 + 0.55 * ice;
  for (let k = 0; k < N; k++) {
    if (fed[k] <= 0) continue;
    const w = Math.min(long * 0.14, halfOf(fed[k]) * big);
    if (w < least) continue;
    const x = (k % nx) * cell, z = ((k / nx) | 0) * cell;
    (half[k] = w), (bed[k] = h[k] - 0.36 * w * ice * stands * (model.waters.sea ? smooth(-220, -20, h[k]) : 1) * clamp(0.75 + 0.9 * much(x / (w * 5), z / (w * 5)), 0.1, 1.5));
  }
  // the bed is evened along the way of the ice, as ice does
  const up = new Int32Array(N).fill(-1);
  for (let k = 0; k < N; k++) {
    const t = flow.to[k];
    if (half[k] > 0 && t >= 0 && (up[t] < 0 || fed[k] > fed[up[t]])) up[t] = k;
  }
  for (let t = 0; t < 8; t++) {
    const was = Float32Array.from(bed);
    for (let k = 0; k < N; k++) if (half[k] > 0) {
      const a = flow.to[k], b = up[k];
      if (a >= 0 && half[a] > 0 && b >= 0) bed[k] = (2 * was[k] + was[a] + was[b]) / 4;
    }
  }
  const { of, off } = streams(half, g);
  for (let k = 0; k < N; k++) if (of[k] >= 0) {
    const s = of[k], q = off[k], w = half[s], y = bed[s] + 0.92 * w * pow(q, 2.6);
    if (h[k] > y - 0.1 * w) h[k] = smin(h[k], y, 0.1 * w);
    (keep[k] = Math.max(keep[k], 0.92 * smooth(1.05, 0.5, q))), (rock[k] = Math.max(rock[k], 0.75 * smooth(0.55, 0.8, q) * smooth(1.35, 1.05, q)));
  }
  cirques(model, g, r, line, span, seed);
  // (country with no valleys to hold the ice was gone over by all of it)
  const deep = ice * clamp(span * 0.18, 3, 26), L = clamp(long * 0.1, 110, 420), a = rng(seed + 9)() * TAU, ca = cos(a), sa = sin(a), dent = fbm2(seed + 2, { octaves: 5, gain: 0.55 });
  if (deep > 0.5) {
    const even = blur(h, nx, nz, Math.max(1, Math.round(30 / cell)), 2);
    for (let j = 1, k = 0; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      k = j * nx + i;
      if (h[k] <= 0 && model.waters.sea) continue;
      const dx = (even[k + 1] - even[k - 1]) / (2 * cell), dz = (even[k + nx] - even[k - nx]) / (2 * cell), level = smooth(0.3, 0.1, Math.sqrt(dx * dx + dz * dz)) * smooth(line - 0.6 * span, line - 0.2 * span, h[k] + ice * 0.4 * span);
      if (level <= 0) continue;
      const x = i * cell, z = j * cell, n = dent((x * ca + z * sa) / (L * 1.7), (z * ca - x * sa) / (L * 0.8));
      (h[k] += level * deep * (n < 0 ? 2.2 * n : 0.9 * n)), (keep[k] = Math.max(keep[k], level * smooth(0.05, -0.1, n) * 0.95));
    }
  }
  return r;
}
/** Hollows under the tops, where ice began: a floor a little hollow and a wall behind it. */
function cirques(model: Model, g: Ground, { flow, fed }: Run, line: number, span: number, seed: number): void {
  const { nx, nz, cell, h, keep, rock } = g, N = nx * nz, first = 0.07e6, more = new Uint8Array(N), heads: number[] = [], r = rng(seed + 3), taken: { at: V2; R: number }[] = [], south = model.climate.latitude >= 0 ? 1 : -1;
  for (let k = 0; k < N; k++) if (fed[k] > first && flow.to[k] >= 0) more[flow.to[k]] = 1;
  for (let k = 0; k < N; k++) if (fed[k] > first && !more[k] && h[k] > line) heads.push(k);
  heads.sort((a, b) => h[b] - h[a] || a - b);
  for (const k of heads) {
    const i = k % nx, j = (k - i) / nx, x = i * cell, z = j * cell, t = flow.to[k];
    // (the shaded side of a mountain holds the most snow)
    const shade = t >= 0 ? (((k / nx) | 0) - ((t / nx) | 0)) * south : 0, R = clamp(span * 0.17, 60, 330) * r.range(0.7, 1.25) * (1 + 0.18 * shade);
    if (R < 3 * cell || taken.some((c) => len(c.at[0] - x, c.at[1] - z) < (c.R + R) * 0.72)) continue;
    taken.push({ at: [x, z], R });
    const floor = h[k] - 0.13 * R, n = Math.ceil((1.5 * R) / cell), edge = noise2(hash(seed, `cirque/${taken.length}`));
    for (let b = Math.max(1, j - n); b <= Math.min(nz - 2, j + n); b++) for (let a = Math.max(1, i - n); a <= Math.min(nx - 2, i + n); a++) {
      const dx = (a * cell - x) / R, dz = (b * cell - z) / R, q = len(dx, dz) * (1 + 0.3 * edge(dx * 1.6 + 5, dz * 1.6)), c = b * nx + a;
      if (q >= 1.5) continue;
      const y = floor + R * (0.05 * q + 1.05 * pow(Math.max(0, q - 0.4) / 0.6, 2.1));
      if (y < h[c]) rock[c] = Math.max(rock[c], 0.8 * smooth(0.5, 0.75, q));
      (h[c] = smin(h[c], y, 0.08 * R)), (keep[c] = Math.max(keep[c], 0.95 * smooth(0.7, 0.45, q)));
    }
  }
}

export interface Standing extends Frame {
  /** The top of the ice, or of the ground where there is none, metres over the sea. */
  top: Float32Array;
  on: Uint8Array;
  run: Run;
}
/**
 * The ice that stands on a land now, or null where the summers melt it all. Snow lies over the line wherever the ground can hold
 * it and runs down the valleys from there. How thick it is follows from how stiff ice is: it gives way where its slope times
 * its thickness is about eleven metres, so it stands steep at its edge and ever flatter behind it. `round` is the ice of the
 * wider raster, which this one meets at its edge.
 */
export function standing(model: Model, bed: Float32Array, frame: Frame, come: readonly [number, number][], round: Standing | null): Standing | null {
  const { nx, nz, cell } = frame, N = nx * nz, line = firnLine(model.climate), { sea } = model.waters;
  let hi = -Infinity;
  for (let k = 0; k < N; k++) hi = Math.max(hi, bed[k]);
  if (hi < line + 20 && !come.length) return null;
  const span = clamp((hi - line) * 0.5, 60, 450), r = run(Float32Array.from(bed, (y) => (sea ? Math.max(0, y) : y)), frame, line, span, come), half = new Float32Array(N), on = new Uint8Array(N), even = blur(bed, nx, nz, 1, 2), about = blur(bed, nx, nz, Math.max(1, Math.round(75 / cell)), 2), rough = fbm2(hash(model.seed, 'ice/edge'), { octaves: 4 });
  for (let k = 0; k < N; k++) if (r.fed[k] > 0) {
    const w = halfOf(r.fed[k]) * 0.8;
    if (w > cell * 1.3) half[k] = w;
  }
  const { off } = streams(half, frame);
  for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
    const dx = (even[k + 1] - even[k - 1]) / (2 * cell), dz = (even[k + nx] - even[k - nx]) / (2 * cell), slope = Math.sqrt(dx * dx + dz * dz), n = rough((i * cell) / 180, (j * cell) / 180);
    // (the wind takes the snow off a crest)
    if (off[k] < 1 + 0.35 * n || (bed[k] > line + 60 * n && slope < 0.8 + 0.4 * n && bed[k] - about[k] < 10)) on[k] = 1;
  }
  // (no holes a few points wide, and no crumbs)
  for (let t = 0; t < 3; t++) {
    const was = Uint8Array.from(on);
    for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
      const n = was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx] + was[k - nx - 1] + was[k - nx + 1] + was[k + nx - 1] + was[k + nx + 1];
      on[k] = n >= 5 ? 1 : n <= 3 ? 0 : was[k];
    }
  }
  const seen = new Uint8Array(N), least = 40000 / (cell * cell);
  for (let s = 0; s < N; s++) if (on[s] && !seen[s]) {
    const all = [s];
    seen[s] = 1;
    for (const k of all) for (let d = 0; d < 8; d++) {
      const i = (k % nx) + DI[d], j = ((k / nx) | 0) + DJ[d], q = j * nx + i;
      if (i >= 0 && j >= 0 && i < nx && j < nz && on[q] && !seen[q]) (seen[q] = 1), all.push(q);
    }
    if (all.length < least) for (const k of all) on[k] = 0;
  }
  // from its edge inwards, each point as high over the last as the ice can bear
  const top = Float32Array.from(bed), done = new Uint8Array(N), heap = new Heap(4096), GIVE = 11.3, at = (f: Float32Array, i: number, j: number): number => cubic(f, round!.nx, round!.nz, ((i - (nx - 1) / 2) * cell) / round!.cell + (round!.nx - 1) / 2, ((j - (nz - 1) / 2) * cell) / round!.cell + (round!.nz - 1) / 2);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    if (i > 0 && j > 0 && i < nx - 1 && j < nz - 1) {
      if (on[k]) continue;
    } else if (round) {
      const b = round.run.fed.length ? at(round.top, i, j) : bed[k];
      if (b > bed[k] + 3) (top[k] = b), (on[k] = 1);
    }
    done[k] = 1;
    let by = on[k] === 1;
    for (let d = 0; d < 8 && !by; d++) by = i + DI[d] >= 0 && j + DJ[d] >= 0 && i + DI[d] < nx && j + DJ[d] < nz && on[k + DI[d] + DJ[d] * nx] === 1;
    if (by) heap.push(top[k], k);
  }
  while (heap.size) {
    const k = heap.pop(), i = k % nx, j = (k - i) / nx;
    if (done[k] === 2) continue;
    done[k] = 2;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d], b = j + DJ[d], n = b * nx + a;
      if (a < 0 || b < 0 || a >= nx || b >= nz || done[n] || !on[n]) continue;
      // (its thickness between the two is that of the middle: a square to be solved)
      const l = d & 1 ? cell * ROOT2 : cell, thick = Math.max(0, top[k] - bed[k]), p = (thick + top[k] - bed[n]) / 2, y = top[k] + (Math.sqrt(p * p + 2 * GIVE * l) - p);
      (top[n] = Math.max(bed[n] + 1.5, y)), (done[n] = 1), heap.push(top[n], n);
    }
  }
  // (what ends in the sea breaks off where it would float)
  for (let k = 0; k < N; k++) if (on[k] && sea && bed[k] < 0 && top[k] < -bed[k] * 0.13) (on[k] = 0), (top[k] = bed[k]);
  // it was reckoned along eight ways, and ice knows none: evened till no crease of that is left
  for (let t = 0; t < 14; t++) {
    const was = Float32Array.from(top);
    for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) if (on[k]) {
      let s = 0, n = 0;
      for (let d = 0; d < 8; d++) {
        const q = k + DI[d] + DJ[d] * nx, w = d & 1 ? 1 : 2;
        if (on[q]) (s += w * was[q]), (n += w);
      }
      if (n) top[k] = Math.max(bed[k] + 0.5, lerp(was[k], s / n, 0.7));
    }
  }
  return { nx, nz, cell, top, on, run: r };
}
/** How thick the ice of a coarse raster lies on finer ground, metres. */
export function laidOn(ice: Standing, h: Float32Array, { nx, nz, cell }: Frame): Float32Array {
  const out = new Float32Array(nx * nz), { on, top } = ice, N = on.length, over = Float32Array.from(top);
  // past its edge the top goes on down into the ground, so that it ends between two points and not at one
  for (let k = 0; k < N; k++) if (!on[k]) {
    const i = k % ice.nx, j = (k - i) / ice.nx;
    let least = Infinity;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d], b = j + DJ[d];
      if (a >= 0 && b >= 0 && a < ice.nx && b < ice.nz && on[b * ice.nx + a]) least = Math.min(least, top[b * ice.nx + a]);
    }
    // (a valley's side stands over it there, and is where the ice ends)
    over[k] = least < Infinity ? least - 0.7 * ice.cell : top[k] - 25;
  }
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const u = ((i - (nx - 1) / 2) * cell) / ice.cell + (ice.nx - 1) / 2, v = ((j - (nz - 1) / 2) * cell) / ice.cell + (ice.nz - 1) / 2, a = clamp(Math.floor(u), 0, ice.nx - 2), b = clamp(Math.floor(v), 0, ice.nz - 2), q = b * ice.nx + a;
    if (!on[q] && !on[q + 1] && !on[q + ice.nx] && !on[q + ice.nx + 1]) continue;
    const t = cubic(over, ice.nx, ice.nz, u, v) - h[k];
    if (t > 0.4) out[k] = t;
  }
  return out;
}
