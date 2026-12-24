// What the shader of water takes besides its meshes, as plain numbers, so that every renderer draws the same water: the picture its foam is
// cut from, how far the shore is, the trains of ripples, and what the moment and the liquid make of it all.
import type { Rect } from '../geom';
import type { P3 } from '../geom';
import { coverAt, groundAt, type Land } from '../land';
import { DRY, LAKE, NONE, SEA } from '../land/types';
import { atan2, clamp, cos, len, log, PI, pow, sin, smooth, TAU } from '../maths';
import type { Model } from '../model';
import { hash, hash2, roll2, stream } from '../rng';
import { TRAINS, WAVE_LOOP, waveHeight, waveTable, type Now } from '../sky';
import { lightOf, lumen } from '../sky/tint';
import { iceOn, warmthOn } from '../sky/year';
import { SURFACE_INFO } from '../surface/ids';

// ---- foam ----------------------------------------------------------------------------------------------
/** Points a side of the picture of foam. */
export const FOAM = 256;
type Plan = (x: number, y: number) => number;
const fade = (t: number): number => t * t * (3 - 2 * t), cube = (v: number): number => v * v * v;
/** Soft blots over the unit square, `p` across and `r` down, that come round at its edges. */
function blots(seed: number, p: number, r = p): Plan {
  const v = Float32Array.from({ length: p * r }, (_, i) => hash2(seed, i % p, (i / p) | 0) / 4294967296);
  return (x, y) => {
    const u = (x - Math.floor(x)) * p, w = (y - Math.floor(y)) * r, i = u | 0, j = w | 0, s = fade(u - i), t = fade(w - j), a = i % p, b = (i + 1) % p, c = (j % r) * p, d = ((j + 1) % r) * p;
    return (v[c + a] * (1 - s) + v[c + b] * s) * (1 - t) + (v[d + a] * (1 - s) + v[d + b] * s) * t;
  };
}
/** Bubbles side by side, `p` across: 1 on the wall between two of them, falling to 0 in their middles. */
function walls(seed: number, p: number): Plan {
  const g = Float32Array.from({ length: p * p * 2 }, (_, i) => hash2(seed, i, p) / 4294967296);
  return (x, y) => {
    const u = (x - Math.floor(x)) * p, w = (y - Math.floor(y)) * p, i = u | 0, j = w | 0;
    let one = 9, two = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = (((j + b + p) % p) * p + ((i + a + p) % p)) * 2, d = len(i + a + g[q] - u, j + b + g[q + 1] - w);
      if (d < one) (two = one), (one = d);
      else if (d < two) two = d;
    }
    return 1 - Math.min(1, (two - one) * 1.6);
  };
}
/** The same picture spread evenly: over a number lies as much of it as that number says. */
function evened(f: Float32Array): Float32Array {
  const order = Uint32Array.from({ length: f.length }, (_, i) => i).sort((a, b) => f[a] - f[b]), out = new Float32Array(f.length);
  for (let i = 0; i < order.length; i++) out[order[i]] = i / (f.length - 1);
  return out;
}
/** What foam, spray and the crusts of thicker liquids are cut from, four numbers a point, each evened out. Red: lace, the walls between bubbles last to go. Green: small bubbles. Blue: soft blots. Alpha: threads that hang down it. */
export function foamPicture(): Uint8Array {
  const N = FOAM, big = walls(1, 6), mid = walls(2, 13), small = walls(3, 31), tiny = walls(4, 53), soft = [4, 9, 19].map((p, i) => blots(5 + i, p)), bend = [blots(9, 5), blots(10, 5), blots(15, 14), blots(16, 14)], thread = [blots(11, 23, 2), blots(12, 61, 3), blots(13, 9, 3), blots(14, 97, 9)], f = [0, 1, 2, 3].map(() => new Float32Array(N * N));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, k = j * N + i, u = x + 0.09 * bend[0](x, y) + 0.03 * bend[2](x, y), w = y + 0.09 * bend[1](x, y) + 0.03 * bend[3](x, y), blot = soft[0](x, y) * 0.5 + soft[1](x, y) * 0.32 + soft[2](x, y) * 0.18, s = small(u, w);
    f[0][k] = cube(big(u, w)) * 0.5 + cube(mid(u, w)) * 0.42 + s * s * 0.2 + blot * 0.85;
    f[1][k] = s * s * 0.5 + tiny(x, y) * 0.5 + soft[2](x, y) * 0.2;
    f[2][k] = blot;
    f[3][k] = thread[0](x, y) * 0.5 + thread[1](x, y) * 0.4 + thread[2](x, y) * 0.35 + thread[3](x, y) * 0.22;
  }
  const data = new Uint8Array(N * N * 4), all = f.map(evened);
  for (let k = 0; k < N * N; k++) for (let q = 0; q < 4; q++) data[k * 4 + q] = Math.round(all[q][k] * 255);
  return data;
}

// ---- the shore -----------------------------------------------------------------------------------------
/** Metres past which no water knows how far the shore is, and how high trees are told to stand where a wood is shut. */
export const OFFING = 96, TREES = 11;
/** A window of the land's raster: columns and rows, the last not in it. */
export type Window = readonly [i0: number, j0: number, i1: number, j1: number];
/** The points of the raster that boxes touch, and so many metres round them. */
export const windowOf = ({ nx, nz, cell, model: { size } }: Land, box: Rect, round: number): Window => [
  Math.max(0, Math.floor((box[0] - round + size[0] / 2) / cell)), Math.max(0, Math.floor((box[1] - round + size[1] / 2) / cell)), Math.min(nx, Math.ceil((box[2] + round + size[0] / 2) / cell) + 1), Math.min(nz, Math.ceil((box[3] + round + size[1] / 2) / cell) + 1),
];
/** How high whatever stands in the water is at each point of a window: the bed, the ice on it, and what was built there, which the raster does not know. */
export function standing(land: Land, w: Window, out: Float32Array): void {
  const { nx, cell, height, ice, laid, model: { size } } = land;
  for (let j = w[1]; j < w[3]; j++) for (let i = w[0]; i < w[2]; i++) out[j * nx + i] = height[j * nx + i] + ice[j * nx + i];
  for (const { box } of laid) {
    const [a, b, c, d] = windowOf(land, box, 0);
    for (let j = Math.max(b, w[1]); j < Math.min(d, w[3]); j++) for (let i = Math.max(a, w[0]); i < Math.min(c, w[2]); i++) out[j * nx + i] = groundAt(land, i * cell - size[0] / 2, j * cell - size[1] / 2);
  }
}
/** Metres from each point of the land's raster to the nearest shore of the sea or a lake, more than 0 in the water and less on the land. `into` is what was told of it before, of which only the window is told anew. */
export function shoreFar(land: Land, high?: Float32Array, into?: Float32Array, box?: Rect): Float32Array {
  const { nx, nz, cell, body } = land, N = nx * nz, out = into ?? new Float32Array(N), levelOf = (b: number): number => (b === NONE ? DRY : b === SEA ? 0 : (land.lakes[b - LAKE]?.level ?? DRY));
  // (what is asked again reaches so far that every shore that counts for it is in it)
  const [i0, j0, i1, j1] = box ? windowOf(land, box, OFFING * 2) : [0, 0, nx, nz], [a0, b0, a1, b1] = box ? windowOf(land, box, OFFING) : [0, 0, nx, nz], w = i1 - i0, h = j1 - j0, sx = new Float32Array(w * h).fill(1e6), sz = new Float32Array(w * h).fill(1e6), wet = new Float32Array(w * h), up = high ?? new Float32Array(N);
  if (!high) standing(land, [i0, j0, i1, j1], up);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) wet[k] = levelOf(body[(j + j0) * nx + i + i0]) - up[(j + j0) * nx + i + i0];
  // the shore goes through between a wet point and a dry one, as far along as the ground's fall has it
  const upAt = (k: number): number => up[(((k / w) | 0) + j0) * nx + (k % w) + i0], gap = (k: number, x: number, z: number): number => (sx[k] - x) * (sx[k] - x) + (sz[k] - z) * (sz[k] - z);
  const nearer = (k: number, i: number, j: number, x: number, z: number): void => {
    if (gap(k, i, j) > (x - i) * (x - i) + (z - j) * (z - j)) (sx[k] = x), (sz[k] = z);
  };
  const meet = (a: number, b: number, ax: number, az: number, bx: number, bz: number): void => {
    if (wet[a] > 0 === wet[b] > 0) return;
    const q = wet[a] > 0 ? a : b, d = wet[a] > 0 ? b : a, over = Math.max(1e-3, upAt(d) - upAt(q) - wet[q]), t = wet[q] / (wet[q] + over), s = wet[a] > 0 ? t : 1 - t, x = ax + (bx - ax) * s, z = az + (bz - az) * s;
    nearer(a, ax, az, x, z), nearer(b, bx, bz, x, z);
  };
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    if (i + 1 < w) meet(k, k + 1, i, j, i + 1, j);
    if (j + 1 < h) meet(k, k + w, i, j, i, j + 1);
  }
  // each point asks those before it which shore they know (Danielsson), once from each corner
  const ask = (k: number, q: number, i: number, j: number): void => {
    const x = sx[q], z = sz[q], ax = sx[k] - i, az = sz[k] - j, bx = x - i, bz = z - j;
    if (bx * bx + bz * bz < ax * ax + az * az) (sx[k] = x), (sz[k] = z);
  };
  for (const down of [true, false]) for (let r = 0; r < h; r++) {
    const j = down ? r : h - 1 - r, prior = down ? -w : w, first = r === 0;
    for (let i = 0, k = j * w; i < w; i++, k++) {
      if (!first) {
        ask(k, k + prior, i, j);
        if (i) ask(k, k + prior - 1, i, j);
        if (i + 1 < w) ask(k, k + prior + 1, i, j);
      }
      if (i) ask(k, k - 1, i, j);
    }
    for (let i = w - 2, k = j * w + w - 2; i >= 0; i--, k--) ask(k, k + 1, i, j);
  }
  for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) {
    const k = (j - j0) * w + i - i0;
    out[j * nx + i] = Math.min(OFFING, len(sx[k] - i + i0, sz[k] - j + j0) * cell) * (wet[k] > 0 ? 1 : -1);
  }
  return out;
}
/** How high the trees of each country stand where the shader asks what a lake would show of them. */
export const treesOf = (model: Model): number[] => model.kinds.map((k) => k.stand.close * TREES);
/** How high the country past the edge stands with its trees at a point of its raster. */
export const countryHigh = (land: Land, trees: number[], k: number): number => (({ height, kind }) => height[k] + (height[k] > 0.5 || !land.model.waters.sea ? (trees[kind[k]] ?? 0) : 0))(land.beyond!);
/** The highest that anything stands in the place and round it. */
export function highest(land: Land): number {
  let high = land.high;
  const b = land.beyond?.height;
  if (b) for (let k = 0; k < b.length; k++) high = Math.max(high, b[k]);
  return high + TREES;
}
/** What colour the bed is near the shore and farther down, as light: the middle of some places asked. */
export function bedsOf(land: Land): [near: P3, deep: P3] {
  const { nx, nz, cell, height, body, lakes, model: { seed, size } } = land, pick = hash(seed, 'beds'), sums = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let i = 0, found = 0; i < 600 && found < 60; i++) {
    const k = Math.floor(roll2(pick, i, 0) * nx * nz), b = body[k], deep = b === NONE ? 0 : (b === SEA ? 0 : (lakes[b - LAKE]?.level ?? DRY)) - height[k];
    if (deep < 0.3 || deep > 24) continue;
    found++;
    const at = coverAt(land, (k % nx) * cell - size[0] / 2, ((k / nx) | 0) * cell - size[1] / 2, { wide: 8 }), sum = sums[deep > 4 ? 1 : 0];
    at.ids.forEach((id, q) => {
      const c = lightOf(SURFACE_INFO[id].color), much = at.shares[q];
      (sum[0] += c[0] * much), (sum[1] += c[1] * much), (sum[2] += c[2] * much), (sum[3] += much);
    });
  }
  const mean = (s: number[]): P3 | null => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : null), a = mean(sums[0]), b = mean(sums[1]), plain: P3 = [0.3, 0.27, 0.19];
  return [a ?? b ?? plain, b ?? a ?? plain];
}

// ---- waves ---------------------------------------------------------------------------------------------
/** Metres the picture of ripples covers before it comes again, and how many trains it is made of: from a fifth of that down to a ninetieth. */
export const RIPPLE = 12;
/** And the picture of what the sea's trains are seen as from so far off that so few of them would cross as a weave. */
export const CHOP = 108;
export const MANY = 44, LONG = 5, SHORT = 92;
/** Seconds back at which it is asked whether a crest broke where foam lies now. */
const AGO = [0.7, 1.9];
/** Trains whose lengths go a whole number of times into a picture `wide` metres wide, most along the wind and some against it, each as steep as the next: ripples have as much slope in one octave as in another. Four numbers each. */
export function trainsOf(model: Model, wide: number, name: string): Float32Array {
  const r = stream(model.seed, name), out = new Float32Array(MANY * 4), [wx, wz] = model.climate.wind.to, along = atan2(wz, wx), g = model.heavens?.gravity ?? 9.81;
  let all = 0;
  for (let i = 0; i < MANY; i++) {
    const n = LONG * pow(SHORT / LONG, (i + r.range(0, 1)) / MANY), a = along + (r() + r() + r() - 1.5) * 1.5 + (i % 7 === 6 ? PI : 0), m = Math.round(cos(a) * n), q = Math.round(sin(a) * n) || (m ? 0 : 1);
    const k = (len(m, q) * TAU) / wide, w = Math.sqrt(g * k + 7.4e-5 * k * k * k), steep = r.range(0.7, 1.3) * (i % 7 === 6 ? 0.5 : 1);
    (out[i * 4] = m * TAU), (out[i * 4 + 1] = q * TAU), (out[i * 4 + 2] = (Math.round((w * WAVE_LOOP) / TAU) * TAU) / WAVE_LOOP), (out[i * 4 + 3] = steep), (all += steep * steep * 0.5);
  }
  for (let i = 0; i < MANY; i++) out[i * 4 + 3] /= Math.sqrt(all);
  return out;
}
/** How many deviations over its mean a bell curve has only so much of itself left (after Hastings). */
function over(share: number): number {
  const t = Math.sqrt(-2 * log(Math.min(share, 0.499)));
  return t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
}
/** The sea of a moment as its shader takes it: over which pinch of a crest it breaks and how sharply, how much of it is white, whether it is drawn out by a gale; how high its waves are; and how steep, all of them and those a shader that asks for the first `few` leaves out. */
export interface SwellTold {
  foam: [number, number, number, number];
  surf: number;
  steep: [number, number];
}
/** Fills `table` with the core's trains and `ago` with where each stood some seconds ago, four numbers a train. */
export function swellTold(n: Now, few: number, table: Float32Array, ago: Float32Array): SwellTold {
  waveTable(n.swell, table);
  let steep = 0, left = 0;
  for (let i = 0; i < TRAINS; i++) {
    const w = table[i * 4 + 2], s = table[i * 4 + 3] * len(table[i * 4], table[i * 4 + 1]);
    steep += 0.5 * s * s;
    if (i >= few) left += 0.5 * s * s;
    for (let q = 0; q < 2; q++) (ago[i * 4 + q * 2] = cos(w * AGO[q])), (ago[i * 4 + q * 2 + 1] = sin(w * AGO[q]));
  }
  // (as much of the sea is white as Monahan found, and twice that, since foam that is thin is seen at sea and not on a screen)
  const speed = n.wind.speed, white = Math.min(0.55, 6.5e-6 * pow(Math.max(speed, 0), 3.41)), dev = Math.sqrt(steep - left);
  return { foam: [(white < 1e-4 ? 9 : over(white)) * dev, 1 / Math.max(dev * 0.75, 1e-4), white, smooth(12, 24, speed)], surf: clamp(waveHeight(speed) * 0.7 + 0.12, 0.16, 2.6), steep: [steep, left] };
}
/** How high waves wash up a shore, and to what height over the sea it is wet by them. */
export function reachOf(n: Now): [level: number, reach: number] {
  let swell = 0;
  const { high } = n.swell;
  for (let i = 0; i < high.length; i++) swell += high[i] * high[i];
  const reach = 0.2 + 1.4 * Math.sqrt(swell);
  return [(n.state.tide ?? 0) + reach, reach];
}

// ---- what it is ----------------------------------------------------------------------------------------
/** What each liquid throws back of what falls straight on it, how bright its foam is and how much of its own colour that has, and what light it has of itself. */
const SHADES: Record<string, [number, number, number, number]> = { water: [0.02, 1, 0, 0], acid: [0.03, 0.9, 0.35, 0.14], methane: [0.012, 0.7, 0.1, 0] };
/** A liquid as its shader takes it: `SHADES`; its own colour as light; and what a metre of it takes of the red, the green and the blue whatever is in it (so pale sand under it is turquoise), and by what it carries. */
export function liquidTold(model: Model): { shade: number[]; tint: P3; takes: number[] } {
  const { of, clear, tint } = model.waters, dense = 3 / Math.max(1, clear), water = of === 'water';
  // (what is clear hides little by itself; what is thick with mud hides all)
  return { shade: SHADES[of] ?? SHADES.water, tint: lightOf(tint), takes: [water ? 0.3 : 0, water ? 0.048 : 0, water ? 0.016 : 0, dense * (0.3 + 0.5 * smooth(0.25, 1.5, dense))] };
}
/** How much duckweed there is: in summer, on what is still and brown. */
export function weedOf(model: Model, n: Now): number {
  const { of, clear, tint } = model.waters;
  return of !== 'water' || n.lying.frozen > 0 ? 0 : smooth(8, 17, warmthOn(model, n.state.day)) * (1 - smooth(0.8, 1.7, clear)) * (1 - smooth(0.06, 0.12, lumen(lightOf(tint))));
}
/** Ice on still water by its height over the sea, a number to each 300 m of it. */
export function icesOf(model: Model, { state, lying }: Now, out: Float32Array): void {
  const day = state.day + state.hour / 24, first = state.ice === undefined ? lying.frozen : iceOn(model, day, 0);
  for (let i = 0; i < out.length; i++) out[i] = model.waters.of !== 'water' ? 0 : i ? lying.frozen + iceOn(model, day, i * 300) - first : lying.frozen;
}
/** Whether drops fall into it that make rings, and how hard. */
export const dropsOf = ({ state: { weather: w } }: Now): number => (w.falls === 'rain' || w.falls === 'hail' ? w.hard : 0);
