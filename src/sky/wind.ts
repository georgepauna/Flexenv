// The wind, and its gusts: long uneven fronts that travel over the land with the air. Grass, water, flags and a game's own
// sails lean by one rule, in the core and in every shader.
import { clamp, cos, sin, TAU } from '../maths';
import type { Model } from '../model';
import type { Now, State, Wind } from './types';

/** After this many metres of air the gusts are the same again: a shader is given `run` less whole times of it. */
export const GUST_LOOP = 4096;
/** Waves that make a front: how many to the loop along the wind, radians a metre across it, where each begins, how much of the whole it is. */
const FRONTS: [along: number, across: number, from: number, share: number][] = [[13, 0.004, 0.7, 0.3], [31, -0.017, 2.9, 0.28], [59, 0.031, 4.4, 0.22], [103, -0.052, 1.6, 0.2]];
const BENT = 17, BENDS = 0.023, SPAN = 1.3, SWAY = 1.1;

export function windOf(model: Model, s: State): Wind {
  // (a storm is a storm in a calm country too: what is over the usual counts partly by itself)
  const c = model.climate.wind, k = s.weather.wind, own = c.speed * k + Math.max(0, k - 1) * (4 - c.speed * 0.5), w = s.wind ?? { to: c.to, speed: model.heavens?.air === 0 ? 0 : Math.max(0, own) };
  const run = s.run ?? w.speed * s.time;
  return { to: w.to, speed: w.speed, gusts: s.weather.gusts, run, drift: s.drift ?? [w.to[0] * run, w.to[1] * run] };
}
/** How hard it blows at a place just now, beside the wind's own speed: about 1 on the whole, more in a gust, less behind it, never under 0. */
export function gustAt(n: Pick<Now, 'wind'>, x: number, z: number): number {
  const { to, run, gusts } = n.wind, across = z * to[0] - x * to[1], along = x * to[0] + z * to[1] - (run - Math.floor(run / GUST_LOOP) * GUST_LOOP) + BENT * sin(across * BENDS);
  let g = 0;
  for (const [a, c, f, s] of FRONTS) g += s * sin((along * a * TAU) / GUST_LOOP + across * c + f);
  g = clamp(0.5 + g * 0.8);
  return 1 + gusts * SPAN * (g * g * (3 - 2 * g) - 0.5);
}
/** What the gusts do to all that the air carries, wherever it is: metres it has come by them beside the steady wind, and how hard it blows on it just now, about 1 on the whole. (By the fronts as they pass one place, so that it follows from the state how far it is; an eye that walks does not drag it along.) */
export function sweptBy({ run, gusts }: Wind): [far: number, hard: number] {
  const gone = run - Math.floor(run / GUST_LOOP) * GUST_LOOP;
  let far = 0, hard = 0;
  for (const [a, , f, s] of FRONTS) {
    const k = (a * TAU) / GUST_LOOP;
    (far += (s * cos(f - k * gone)) / k), (hard += s * sin(f - k * gone));
  }
  return [gusts * SWAY * far, 1 + gusts * SWAY * hard];
}
const n = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));
/** The same for a shader: `gustAt(place.x, place.z, wind's way x, z, run less whole loops, gusts)`. */
export const GUST_GLSL = /* glsl */ `
float gustAt(float x, float z, float toX, float toZ, float run, float gusts) {
  float across = z * toX - x * toZ, along = x * toX + z * toZ - run + ${n(BENT)} * sin(across * ${n(BENDS)}), g = 0.0;
${FRONTS.map(([a, c, f, s]) => `  g += ${n(s)} * sin(along * ${n((a * TAU) / GUST_LOOP)} + across * ${n(c)} + ${n(f)});`).join('\n')}
  g = clamp(0.5 + g * 0.8, 0.0, 1.0);
  return 1.0 + gusts * ${n(SPAN)} * (g * g * (3.0 - 2.0 * g) - 0.5);
}`;
