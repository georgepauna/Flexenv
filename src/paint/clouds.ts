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
/** Points along each side of the block of heads, and of the picture of high clouds. */
export const CLOUD_BLOCK = 64, HIGH_CLOUDS = 384;
/** Round heads (`heads`) in a block, `p` to a side, laid on ball by ball: past a head's own reach there is nothing of it. */
function headsIn(seed: number, p: number): Float32Array {
  const M = CLOUD_BLOCK, out = new Float32Array(M * M * M).fill(1), wide = M / p, r2 = wide * wide, turn = M - 1;
  for (let q = 0; q < p * p * p; q++) {
    const x = ((q % p) + hash2(seed, q, 0) / 4294967296) * wide, y = ((Math.floor(q / p) % p) + hash2(seed, q, 1) / 4294967296) * wide, z = (Math.floor(q / p / p) + hash2(seed, q, 2) / 4294967296) * wide;
    for (let k = Math.ceil(z - wide); k <= z + wide; k++) for (let j = Math.ceil(y - wide); j <= y + wide; j++) {
      const d0 = (k - z) * (k - z) + (j - y) * (j - y);
      if (d0 >= r2) continue;
      const row = ((k & turn) * M + (j & turn)) * M, half = Math.sqrt(r2 - d0);
      for (let i = Math.ceil(x - half); i <= x + half; i++) {
        const at = row + (i & turn), d = (d0 + (i - x) * (i - x)) / r2;
        if (d < out[at]) out[at] = d;
      }
    }
  }
  for (let k = 0; k < out.length; k++) out[k] = 1 - Math.sqrt(out[k]);
  return out;
}
/** Heads in space, two numbers a point: large ones with small ones on them, and finer ones to wear edges with. */
export function cloudBlock(): Uint8Array {
  const a = headsIn(21, 4), b = headsIn(22, 8), c = headsIn(23, 15), data = new Uint8Array(a.length * 2);
  for (let k = 0; k < a.length; k++) (data[k * 2] = byte((a[k] * 0.64 + b[k] * 0.36) * 1.3)), (data[k * 2 + 1] = byte((b[k] * 0.55 + c[k] * 0.45) * 1.25));
  return data;
}
/**
 * The high clouds, as thin as pictures, two numbers a point. The first: ice that falls out of small heads and is drawn out by winds that turn, so that no two of its fibres
 * run the same way for long. The second: fleece, small round clouds side by side in rows that bend.
 */
export function highPicture(): Uint8Array {
  const H = HIGH_CLOUDS, L = H / 3, way = new Float32Array(L * L * 3), from = new Float32Array(H * H), sum = new Float32Array(H * H), data = new Uint8Array(H * H * 2), a = swell(31, 2), b = swell(32, 5), c = swell(33, 11), thick = swell(34, 7), one = heads(35, 30), two = heads(36, 47);
  // (what changes slowly is reckoned at every third point: which way it is drawn, and how much falls there)
  for (let j = 0, k = 0; j < L; j++) for (let i = 0; i < L; i++, k += 3) {
    const x = i / L, y = j / L, turn = 6.5 * a(x, y) + 2.8 * b(x, y) + 0.8 * c(x, y);
    (way[k] = cos(turn) * 1.6), (way[k + 1] = sin(turn) * 1.6), (way[k + 2] = Math.max(0, 0.45 + 1.5 * thick(x, y)));
  }
  const slow = (x: number, y: number): number => (Math.floor(y / 3) * L + Math.floor(x / 3)) * 3;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < H; i++, k++) {
    const r = hash2(39, i, j) / 4294967296;
    from[k] = r * r * r * r * r * way[slow(i, j) + 2];
  }
  // (each point has what fell upwind of it, less and less of it the farther off)
  let most = 0;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < H; i++, k++) {
    let x = i + 0.5, y = j + 0.5, left = 1, v = 0;
    for (let n = 0; n < 20; n++) {
      const w = slow(x, y);
      (v += from[Math.floor(y) * H + Math.floor(x)] * left), (left *= 0.9), (x -= way[w]), (y -= way[w + 1]);
      if (x < 0) x += H;
      else if (x >= H) x -= H;
      if (y < 0) y += H;
      else if (y >= H) y -= H;
    }
    (sum[k] = v), (most += v / (H * H));
  }
  const inside = (v: number): number => v - Math.floor(v), wave = (v: number): number => sin(v * TAU);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < H; i++, k++) {
    const x = i / H, y = j / H, bent = wave(3 * x + 0.3 * wave(2 * y)), u = inside(x + 0.025 * wave(2 * y + 0.35 * wave(x + 0.2))), v = inside(y + 0.022 * bent), rows = 0.5 + 0.5 * wave(y * 22 + 1.1 * bent + x * 4);
    (data[k * 2] = byte((sum[k] / most) * 0.34)), (data[k * 2 + 1] = byte((one(u, v) * 0.7 + two(u, v) * 0.3) * (0.78 + 0.36 * rows)));
  }
  return data;
}
/** The clouds of a moment for a shader: how far they have gone, in maps (a hundred of them on, at all the scales the map is looked at, things are where they were); the number on the map over which there is cloud, how far the sky is shut, how thick and dark it is, and how much of the sun's light the shade of one takes. */
export function cloudsTold(model: Model, { state, light, wind: { drift: at } }: Now): { drift: V2; cloud: [number, number, number, number] } {
  const bare = model.heavens?.air === 0, c = bare ? 0 : state.weather.cloud, shut = smooth(0.42, 1, c);
  return { drift: [(at[0] / CLOUD_TILE) % 100, (at[1] / CLOUD_TILE) % 100], cloud: [bare ? 2 : 1.03 - 0.82 * c - 0.62 * c * c * c * c + 0.22 * (1 - smooth(0, 0.28, c)), shut, state.weather.dark, light.night ? 0 : 0.8 * (1 - shut) * Math.min(1, c * 5)] };
}
/** What of a moment makes a painted sky another, and whether it has changed by enough to be seen. */
export const skyMood = ({ light: l, state: { weather: w } }: Now): number[] => [...l.to.map((v) => v * 4), ...l.zenith, ...l.horizon, ...l.glow, ...l.cloud.lit, w.cloud * 2, l.fog.dense * 2000];
/** What makes the picture of clouds another: the way to the light (where there is any: from the sun it goes over to the moon while neither gives light), and how much cloud there is and of what light, as bright as it is shown; and whether any of it is other by more than a share. */
export const cloudMood = ({ light: l, state: { weather: w } }: Now): number[] => [...l.to.map((v) => v * Math.min(1, Math.max(...l.sun) * l.expose)), ...[...l.cloud.lit, ...l.cloud.shade, ...l.cloud.high].map((v) => v * l.expose), w.cloud * 2, w.dark];
export const moodsApart = (a: readonly number[], b: readonly number[], by: number): boolean => a.some((v, i) => Math.abs(v - b[i]) > by * (1 + Math.abs(v)));
export const sameMood = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.02 + 0.02 * Math.abs(v));
/** The one or two lights that shine through the air, as the shader of the sky takes them: always two, the second dark where there is one. */
export function skyLights({ light: l }: Now): { to: P3[]; light: P3[] } {
  const all = l.sky.lights, at = (i: number): P3 => all[i]?.to ?? all[0]?.to ?? l.to, of = (i: number): P3 => all[i]?.light ?? [0, 0, 0];
  return { to: [at(0), at(1)], light: [of(0), of(1)] };
}
