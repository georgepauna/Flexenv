// Where clouds are, as one picture that every renderer reads: what is drawn in the sky and the shade it throws on the land come out of the same map, so they stand together.
import type { P3, V2 } from '../geom';
import { cos, sin, smooth, TAU } from '../maths';
import type { Model } from '../model';
import { hash2 } from '../rng';
import type { Now } from '../sky';

/** Points a side of the map, and metres it covers before it comes again. */
export const CLOUDS = 256, CLOUD_TILE = 9000;
type Plan = (x: number, y: number) => number;
const N = CLOUDS, fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** Sixteen ways round, for the noise: a cosine and a sine each. */
const WAYS = Float64Array.from({ length: 32 }, (_, i) => (i & 1 ? sin : cos)(((i >> 1) / 16) * TAU + 0.13));
/** Gradient noise over the unit square, `p` cells across and `r` down, that comes round at its edges. */
export function swell(seed: number, p: number, r = p): Plan {
  const g = Uint8Array.from({ length: p * r }, (_, i) => (hash2(seed, i % p, Math.floor(i / p)) >>> 28) * 2);
  return (x, y) => {
    (x = (x - Math.floor(x)) * p), (y = (y - Math.floor(y)) * r);
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = fade(u), t = fade(v), i1 = i + 1 === p ? 0 : i + 1, j0 = j * p, j1 = j + 1 === r ? 0 : j0 + p, a = g[j0 + i], b = g[j0 + i1], c = g[j1 + i], d = g[j1 + i1];
    const q = WAYS[a] * u + WAYS[a + 1] * v, w = WAYS[c] * u + WAYS[c + 1] * (v - 1);
    return (q + (WAYS[b] * (u - 1) + WAYS[b + 1] * v - q) * s) * (1 - t) + (w + (WAYS[d] * (u - 1) + WAYS[d + 1] * (v - 1) - w) * s) * t;
  };
}
/** Round heads side by side in a square that comes round, `p` to a side: 1 in the middle of each, 0 between them. */
export function heads(seed: number, p: number): Plan {
  const g = Float32Array.from({ length: p * p * 2 }, (_, i) => hash2(seed, i, p) / 4294967296), turn = (i: number): number => (i < 0 ? i + p : i >= p ? i - p : i);
  return (x, y) => {
    (x *= p), (y *= p);
    const i = Math.floor(x), j = Math.floor(y);
    let near = 1;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = (turn(j + b) * p + turn(i + a)) * 2, dx = i + a + g[q] - x, dy = j + b + g[q + 1] - y, d = dx * dx + dy * dy;
      if (d < near) near = d;
    }
    return 1 - Math.sqrt(near);
  };
}
/** Evened out, so that as much of the map is over a number as the number says. */
function even(f: Float32Array): Float32Array {
  const order = Uint32Array.from({ length: f.length }, (_, i) => i).sort((a, b) => f[a] - f[b]), out = new Float32Array(f.length);
  for (let i = 0; i < order.length; i++) out[order[i]] = i / (f.length - 1);
  return out;
}
const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
/** The map, four numbers a point, and its first as numbers from 0 to 1. Red: where clouds are. Green: small heads. Blue: high fibres. Alpha: broad ripples. */
export function cloudPicture(): { data: Uint8Array; mass: Float32Array } {
  const mass = new Float32Array(N * N), small = new Float32Array(N * N), data = new Uint8Array(N * N * 4), f = [4, 9, 19].map((p, i) => swell(i + 1, p)), h = [11, 27, 17, 41].map((p, i) => heads(i + 4, p)), grain = swell(8, 60), bend = [swell(9, 3), swell(10, 4)], fibre = [swell(11, 4, 27), swell(12, 9, 53)], tufts = [swell(13, 4), swell(14, 9)], broad = [swell(15, 7), swell(16, 17), swell(17, 37)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, k = j * N + i, bx = x + 0.06 * bend[0](x, y), by = y + 0.07 * bend[1](x, y);
    mass[k] = f[0](x, y) * 0.75 + f[1](x, y) * 0.7 + f[2](x, y) * 0.35 + h[0](x, y) * 0.42 + h[1](x, y) * 0.2;
    small[k] = h[2](x, y) * 0.6 + h[3](x, y) * 0.3 + grain(x, y) * 0.25;
    data[k * 4 + 2] = byte(Math.max(0, (1 - Math.abs(fibre[0](bx, by) * 1.9)) * 0.6 + (1 - Math.abs(fibre[1](bx, by) * 1.9)) * 0.3 + tufts[0](x, y) * 1.5 + tufts[1](x, y) * 0.6 - 0.42));
    data[k * 4 + 3] = byte(0.5 + broad[0](x, y) * 0.55 + broad[1](x, y) * 0.4 + broad[2](x, y) * 0.25);
  }
  const m = even(mass), s = even(small);
  for (let k = 0; k < N * N; k++) (data[k * 4] = byte(m[k])), (data[k * 4 + 1] = byte(s[k]));
  return { data, mass: m };
}
/** How far clouds have gone, metres along x and z, and how much air had gone by then. They go with the air, and as the wind turns they turn from where they are. */
export interface Drift {
  at: V2;
  gone: number;
}
export function drifted({ at, gone }: Drift, { wind }: Pick<Now, 'wind'>): Drift {
  const [x, z] = wind.to, step = wind.run - gone;
  return { at: Math.abs(step) < 2000 ? [at[0] + x * step, at[1] + z * step] : [x * wind.run, z * wind.run], gone: wind.run };
}
/** The clouds of a moment for a shader: how far they have gone, in maps (a hundred of them on, at all the scales the map is looked at, things are where they were); the number on the map over which there is cloud, how far the sky is shut, how thick and dark it is, and how much of the sun's light the shade of one takes. */
export function cloudsTold(model: Model, { state, light }: Now, { at }: Drift): { drift: V2; cloud: [number, number, number, number] } {
  const bare = model.heavens?.air === 0, c = bare ? 0 : state.weather.cloud, shut = smooth(0.42, 1, c);
  return { drift: [(at[0] / CLOUD_TILE) % 100, (at[1] / CLOUD_TILE) % 100], cloud: [bare ? 2 : 1.03 - 0.82 * c - 0.62 * c * c * c * c + 0.22 * (1 - smooth(0, 0.28, c)), shut, state.weather.dark, light.night ? 0 : 0.8 * (1 - shut) * Math.min(1, c * 5)] };
}
/** What of a moment makes a painted sky another, and whether it has changed by enough to be seen. */
export const skyMood = ({ light: l, state: { weather: w } }: Now): number[] => [...l.to.map((v) => v * 4), ...l.zenith, ...l.horizon, ...l.glow, ...l.cloud.lit, w.cloud * 2, l.fog.dense * 2000];
export const sameMood = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.02 + 0.02 * Math.abs(v));
/** The one or two lights that shine through the air, as the shader of the sky takes them: always two, the second dark where there is one. */
export function skyLights({ light: l }: Now): { to: P3[]; light: P3[] } {
  const all = l.sky.lights, at = (i: number): P3 => all[i]?.to ?? all[0]?.to ?? l.to, of = (i: number): P3 => all[i]?.light ?? [0, 0, 0];
  return { to: [at(0), at(1)], light: [of(0), of(1)] };
}
