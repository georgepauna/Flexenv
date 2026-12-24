// The waves: twenty trains, each a plain sine that runs at the speed deep water gives its length. Which trains there are is the
// model's; how high each stands follows the wind, as a sea does that has had some ninety kilometres to grow in, so its long
// waves only rise when it blows hard. Boats, swimmers and shaders all add up the same sum.
import type { P3 } from '../geom';
import { clamp, cos, exp, len, pow, sin, TAU } from '../maths';
import type { Model } from '../model';
import { waterAt } from '../land/sample';
import type { Land } from '../land/types';
import { stream } from '../rng';
import { frozenAt } from './lying';
import type { Now, Swell, Wind } from './types';

/** How many trains, and after how many seconds they all stand as they began. */
export const TRAINS = 20;
export const WAVE_LOOP = 600;
/** The slowest and the fastest train, radians a second: waves of 240 m to 3 m. */
const SLOW = 0.506, FAST = 4.5;
interface Sea {
  way: Float32Array;
  k: Float32Array;
  w: Float32Array;
  /** What each train has of the sea's force whatever the wind; and of swell from far away, which is there in a calm too. */
  force: Float64Array;
  far: Float64Array;
  last?: { speed: number; swell: Swell };
}
const kept = new WeakMap<Model, Sea>();
function seaOf(model: Model): Sea {
  let s = kept.get(model);
  if (s) return s;
  const n = TRAINS, r = stream(model.seed, 'swell'), [wx, wz] = model.climate.wind.to, g = model.heavens?.gravity ?? 9.81, slow = Math.sqrt(g / 9.81), side = r.chance(0.5) ? 1 : -1;
  s = { way: new Float32Array(n * 2), k: new Float32Array(n), w: new Float32Array(n), force: new Float64Array(n), far: new Float64Array(n) };
  const step = pow(FAST / SLOW, 1 / (n - 1));
  for (let i = 0; i < n; i++) {
    // (long waves keep nearer to the wind than short ones, and two neighbours go to either side of it)
    const w = SLOW * slow * pow(step, i + (i ? r.range(-0.3, 0.3) : 0)), wide = 0.3 + (0.85 * i) / n, a = (i & 1 ? 1 : -1) * r.range(0.1, 1) * wide + (i === 3 || i === 5 ? side * 0.5 : 0), c = cos(a), q = sin(a);
    s.way.set([wx * c - wz * q, wx * q + wz * c], i * 2);
    s.w[i] = (Math.round((w * WAVE_LOOP) / TAU) * TAU) / WAVE_LOOP;
    s.k[i] = (s.w[i] * s.w[i]) / g;
    s.force[i] = (w * (Math.sqrt(step) - 1 / Math.sqrt(step))) / (w * w * w * w * w);
  }
  (s.far[3] = 0.055 * 0.055), (s.far[5] = 0.04 * 0.04);
  kept.set(model, s);
  return s;
}
/** From crest to trough of the greatest third of the waves on open sea, metres, in a wind of so many m/s: 1.5 at 10, 5 at 20. */
export const waveHeight = (speed: number): number => (speed <= 0 ? 0 : 1.5 * pow(speed / 10, 1.74));
/** The sea in a wind: which trains there are comes from the model, how high they are from the wind. */
export function swellOf(model: Model, wind: Pick<Wind, 'speed'>): Swell {
  const s = seaOf(model);
  if (s.last?.speed === wind.speed) return s.last.swell;
  const high = new Float32Array(TRAINS), speed = Math.max(wind.speed, 0), peak = (TAU / (6.4 * pow(Math.max(speed, 0.5) / 10, 0.7))) * Math.sqrt((model.heavens?.gravity ?? 9.81) / 9.81);
  let all = 0;
  for (let i = 0; i < TRAINS; i++) {
    // (Pierson and Moskowitz' sea, its peak drawn up as Hasselmann's young seas have it)
    const q = peak / s.w[i], d = (1 / q - 1) / (q > 1 ? 0.07 : 0.09) / 1.4;
    high[i] = s.force[i] * exp(-1.25 * q * q * q * q + 1.19 * exp(-0.5 * d * d));
    all += high[i];
  }
  const want = waveHeight(speed) / 4, scale = all > 0 ? (2 * want * want) / all : 0;
  for (let i = 0; i < TRAINS; i++) high[i] = Math.sqrt(high[i] * scale + s.far[i]);
  const swell = { way: s.way, k: s.k, w: s.w, high, loop: WAVE_LOOP };
  s.last = { speed: wind.speed, swell };
  return swell;
}
/** Seconds into the loop the waves are: what a shader is given for a clock. */
export const waveTime = (n: Pick<Now, 'state' | 'swell'>): number => n.state.time - Math.floor(n.state.time / n.swell.loop) * n.swell.loop;
/** How far open water stands over its level at a place and a time. `calm` 0 to 1 takes from it (a small lake, the shallows). */
export function waveAt(n: Pick<Now, 'state' | 'swell'>, x: number, z: number, calm = 0): number {
  if (calm >= 1) return 0;
  const { way, k, w, high } = n.swell, t = waveTime(n);
  let y = 0;
  for (let i = 0; i < k.length; i++) y += high[i] * sin(k[i] * (way[i * 2] * x + way[i * 2 + 1] * z) - w[i] * t);
  return y * (1 - calm);
}
/** The way the water's face looks there, a unit vector. */
export function waveNormal(n: Pick<Now, 'state' | 'swell'>, x: number, z: number, calm = 0): P3 {
  const { way, k, w, high } = n.swell, t = waveTime(n);
  let dx = 0, dz = 0;
  for (let i = 0; i < k.length; i++) {
    const s = high[i] * k[i] * cos(k[i] * (way[i * 2] * x + way[i * 2 + 1] * z) - w[i] * t) * (1 - calm);
    (dx += s * way[i * 2]), (dz += s * way[i * 2 + 1]);
  }
  const l = len(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}
/** How far waves are damped where water is so deep and so wide open. */
export const calmAt = (depth: number, open = 1): number => 1 - (1 - exp(-Math.max(0, depth) * 0.6)) * open;
const wide = new WeakMap<Land, Map<string, number>>();
/** How open a lake is beside the sea: waves grow with the root of the way they have come, so one of a kilometre has a tenth of the sea's. */
function openOf(land: Land, id: string): number {
  let m = wide.get(land);
  if (!m) wide.set(land, (m = new Map(land.lakes.map((l) => [l.id, clamp(Math.sqrt(Math.sqrt(l.area) / 90000), 0.02, 1)]))));
  return m.get(id) ?? 0.02;
}
/** How much of a wave a thick liquid lets rise: it heaves, and that is all. */
const THICK: Record<string, number> = { lava: 0.06, tar: 0.06 };
/** The same at a place of the land: the sea is open, a lake as wide as it is, rivers and pools only ripple, lava and tar hardly heave; 1 where there is none of it. */
export function calmOver(land: Land, x: number, z: number): number {
  const w = waterAt(land, x, z);
  if (!w) return 1;
  return calmAt(w.depth, (w.kind === 'sea' ? 1 : w.kind === 'lake' ? openOf(land, w.of) : w.kind === 'river' ? 0.03 : 0.015) * (THICK[w.liquid] ?? 1));
}
const stillAt = (land: Land, x: number, z: number, n: Now): number => (n.lying.frozen > 0 && frozenAt(land, x, z, n) > 0.02 ? 1 : calmOver(land, x, z));
/** How far the water at a place stands over its level just now: 0 where there is none, or ice on it. */
export const waveOver = (land: Land, x: number, z: number, n: Now): number => waveAt(n, x, z, stillAt(land, x, z, n));
export const waveNormalOver = (land: Land, x: number, z: number, n: Now): P3 => waveNormal(n, x, z, stillAt(land, x, z, n));
/** The trains as a shader takes them, four numbers each: radians a metre along x and along z, radians a second, and height. */
export function waveTable(s: Swell, out: Float32Array = new Float32Array(TRAINS * 4)): Float32Array {
  for (let i = 0; i < TRAINS; i++) (out[i * 4] = s.k[i] * s.way[i * 2]), (out[i * 4 + 1] = s.k[i] * s.way[i * 2 + 1]), (out[i * 4 + 2] = s.w[i]), (out[i * 4 + 3] = s.high[i]);
  return out;
}
/**
 * The same sum for a shader: `waveAt(x, z, calm)` gives the height and its slope along x and z. `uWaves` is `waveTable`, `uWaveTime`
 * is `waveTime`. The trains stand longest first: far off, where the water's mesh is too coarse to bear them, a shader may stop at `uWaveCount`.
 */
export const WAVE_GLSL = /* glsl */ `
uniform vec4 uWaves[${TRAINS}]; uniform float uWaveTime; uniform int uWaveCount;
float calmAt(float depth, float open) { return 1.0 - (1.0 - exp(-max(0.0, depth) * 0.6)) * open; }
vec3 waveAt(float x, float z, float calm) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${TRAINS}; i++) {
    if (i >= uWaveCount) break;
    vec4 w = uWaves[i]; float a = w.x * x + w.y * z - w.z * uWaveTime, c = w.w * cos(a);
    sum += vec3(w.w * sin(a), c * w.x, c * w.y);
  }
  return sum * (1.0 - calm);
}`;
