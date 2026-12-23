// The colour of clear air in any direction: sunlight scattered once on its way to the eye, added up along the ray, and what
// is scattered again and again as an even glow by the height of the sun. The core asks it for the few colours an engine's
// lamps want, a shader for every part of the sky; both are made from the numbers below, so land fades into the sky it meets.
// Kilometres in here. Within a few hundredths of a full reckoning (Hillaire's) by day, and near it down to the end of dusk.
import type { P3 } from '../geom';
import { exp, pow } from '../maths';
import { lumen } from './tint';
import type { Sky } from './types';

/** The planet's radius, how fast air and haze thin with height, how high air is counted, how high ozone lies, how much haze throws light forward, steps of a ray. */
const ROUND = 6360, AIR = 8, HAZE = 1.2, TOP = 60, VEIL = 25, LEAN = 0.76, STEPS = 10;
/** What a kilometre of air at the sea scatters of red, green and blue; what ozone overhead swallows; how bright light scattered many times is under a sun overhead. */
export const RAY: P3 = [0.005802, 0.013558, 0.0331];
const OZONE: P3 = [0.018, 0.027, 0.0018], MANY: P3 = [0.122, 0.138, 0.185];
/** An eye, and a camera's film, lift what is dim beside what is bright: at noon a sky as a meter finds it would look like dusk beside a sheet of paper, and paler than anybody remembers it. */
const LIFT = 1.45, BEND = -0.25, DEEPER = 1.3, PALER = 0.6;

/** `exp` by squaring eight times: good to a few ten thousandths, and four times as fast. A frame asks for hundreds. */
const quick = (x: number): number => {
  if (x < -40) return 0;
  const y = x / 256;
  let v = 1 + y * (1 + y * (0.5 + y / 6));
  (v *= v), (v *= v), (v *= v), (v *= v), (v *= v), (v *= v), (v *= v), (v *= v);
  return v;
};
/** How much air (thinning with `scale` km) lies between a place `h` km up and a light whose height over the horizon there is `c` (a sine), as kilometres of air at the sea. After Schüler. `thin` is exp(-h / scale). */
function slant(scale: number, h: number, c: number, thin: number): number {
  const x = (ROUND + h) / scale, s = Math.sqrt(x);
  if (c >= 0) return ((scale * s) / (s * c + 1)) * thin;
  const low = Math.sqrt(Math.max(1 - c * c, 0)) * x, under = ROUND / scale - low;
  return under > 12 ? 1e9 : scale * (2 * Math.sqrt(low) * quick(under) - (s / (1 - s * c)) * thin);
}
/** How many times the ozone overhead a light passes on its way to a place. */
function veil(h: number, c: number): number {
  const b = ((ROUND + h) * Math.sqrt(Math.max(1 - c * c, 0))) / (ROUND + VEIL), w = Math.min(Math.max((VEIL - h) / 15 + 0.5, 0), 1);
  // (from above it one that comes from under the horizon has been down through it and up again, but for one that never came so low)
  return (2 * (1 - w) * Math.min(Math.max(-30 * c, 0), 1) * Math.min(Math.max(500 * (1 - b), 0), 1) + w) / Math.sqrt(Math.max(1 - b * b, 0.004));
}
/** What comes through to a place `h` km up of a light that stands `c` (a sine) over the horizon there. */
export function through(sky: Pick<Sky, 'ray' | 'lost' | 'ozone'>, c: number, h = 0): P3 {
  const a = slant(AIR, h, c, exp(-h / AIR)), m = slant(HAZE, h, c, exp(-h / HAZE)), o = veil(h, c) * sky.ozone;
  return a > 1e8 ? [0, 0, 0] : [0, 1, 2].map((q) => exp(-(sky.ray[q] * a + sky.lost[q] * m + OZONE[q] * o))) as P3;
}
/** How bright light scattered many times is where a light stands `c` over the horizon; and how much bluer it is while that is low, for then most of it comes from high up. */
const many = (c: number): number => (c > -0.14 ? ((c + 0.14) * (c + 0.14)) / (c + 0.23) : 0), bluer = (c: number): number => Math.max(0, 1 - 25 * (c - 0.07) * (c - 0.07));

/** What the air sends from `way` as a meter would find it. */
export function scattered(sky: Sky, way: P3): P3 {
  const up = Math.max(way[1], 0), { ray, mie, lost, ozone, lights } = sky, far = Math.sqrt(ROUND * ROUND * up * up + 2 * ROUND * TOP + TOP * TOP) - ROUND * up, out: P3 = [0, 0, 0];
  let t0 = 1, t1 = 1, t2 = 1;
  const phases = lights.map(({ to }) => {
    const c = to[0] * way[0] + to[1] * way[1] + to[2] * way[2], q = 1 + LEAN * LEAN - 2 * LEAN * c;
    return [c, 0.1875 * (1 + c * c), (0.25 * (1 - LEAN * LEAN)) / (q * Math.sqrt(q))];
  });
  for (let i = 0; i < STEPS; i++) {
    const a = (far * i * i) / (STEPS * STEPS), dt = (far * (2 * i + 1)) / (STEPS * STEPS), t = a + dt / 2, r = Math.sqrt(ROUND * ROUND + t * t + 2 * ROUND * t * up), h = r - ROUND, da = quick(-h / AIR), dh = quick(-h / HAZE);
    const r0 = ray[0] * da, r1 = ray[1] * da, r2 = ray[2] * da, m0 = mie[0] * dh, m1 = mie[1] * dh, m2 = mie[2] * dh, e0 = r0 + lost[0] * dh + 1e-12, e1 = r1 + lost[1] * dh + 1e-12, e2 = r2 + lost[2] * dh + 1e-12;
    let s0 = 0, s1 = 0, s2 = 0;
    for (let k = 0; k < lights.length; k++) {
      const { to, light } = lights[k], [cos, pr, pm] = phases[k], c = (to[1] * ROUND + t * cos) / r, x = slant(AIR, h, c, da), e = many(c), low = bluer(c);
      if (x < 1e8) {
        const y = slant(HAZE, h, c, dh), o = veil(h, c) * ozone;
        s0 += light[0] * quick(-(ray[0] * x + lost[0] * y + OZONE[0] * o)) * (r0 * pr + m0 * pm);
        s1 += light[1] * quick(-(ray[1] * x + lost[1] * y + OZONE[1] * o)) * (r1 * pr + m1 * pm);
        s2 += light[2] * quick(-(ray[2] * x + lost[2] * y + OZONE[2] * o)) * (r2 * pr + m2 * pm);
      }
      (s0 += light[0] * MANY[0] * (1 - 0.5 * low) * e * (r0 + m0)), (s1 += light[1] * MANY[1] * e * (r1 + m1)), (s2 += light[2] * MANY[2] * (1 + 0.8 * low) * e * (r2 + m2));
    }
    const x0 = quick(-e0 * dt), x1 = quick(-e1 * dt), x2 = quick(-e2 * dt);
    (out[0] += (t0 * s0 * (1 - x0)) / e0), (out[1] += (t1 * s1 * (1 - x1)) / e1), (out[2] += (t2 * s2 * (1 - x2)) / e2);
    (t0 *= x0), (t1 *= x1), (t2 *= x2);
  }
  return out;
}
/** The clear sky towards `way`, a unit vector at the horizon or over it, told as light is in `Daylight`. */
export function skyAt(sky: Sky, way: P3): P3 {
  const c = scattered(sky, way), up = Math.max(way[1], 0), bright = lumen(c) + 1e-7, k = LIFT * pow(bright, BEND) * sky.gain, e = quick(-5 * up), dark = (q: number): number => sky.night[q] + (sky.edge[q] - sky.night[q]) * e, o = sky.own;
  if (!o) {
    // (counted in three colours only, yellow and blue light together come out green, which they are not to an eye)
    const m = Math.max(c[0], c[2]);
    c[1] = Math.min(c[1], m + 0.3 * (c[1] - m));
    // (and where it is blue it is white towards the edge, by light that has been thrown about between land and haze)
    const deep = DEEPER - PALER * e * Math.min(Math.max((3 * (c[2] - c[0])) / bright, 0), 1);
    return capped([0, 1, 2].map((i) => Math.max(0, bright + (c[i] - bright) * deep) * k + dark(i)) as P3, sky.most);
  }
  const to = sky.lights[0]?.to ?? way, near = (1 + to[0] * way[0] + to[1] * way[1] + to[2] * way[2]) / 2, q = o.low * near * near * (0.3 + 0.7 * e);
  return capped([0, 1, 2].map((i) => {
    const plain = o.day[i] + (o.edge[i] - o.day[i]) * e;
    return bright * k * (plain + (o.dusk[i] - plain) * q) + dark(i);
  }) as P3, sky.most);
}
/** A light with its colour kept and its brightest part drawn under `most`, gently from six tenths of it. */
export function capped(c: P3, most: number): P3 {
  const m = Math.max(c[0], c[1], c[2]), a = 0.6 * most;
  if (m <= a) return c;
  const k = (a + (most - a) * (1 - exp((a - m) / (most - a)))) / m;
  return [c[0] * k, c[1] * k, c[2] * k];
}
/** How bright a sky as a meter finds it is told to be, before the eye opens: what another world's colours are measured by. */
export const lifted = (bright: number): number => LIFT * pow(bright, 1 + BEND);

const n = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v)), v3 = (v: P3): string => `vec3(${v.map(n).join(', ')})`;
/**
 * The same for a shader. `airAlong` goes along a ray for one light (a vertex of a dome is often enough: what it gives is smooth),
 * `airPhase` makes of its parts what is seen towards `way`, and `skyTold` what `skyAt` tells of the sum. The uniforms are the fields of `Sky`:
 * `uSkyRay uSkyMie uSkyLost`, `uSkyMore` (ozone, gain, how low the sun is, 1 for another world's own colours), `uSkyMost uSkyNight uSkyEdge`, `uOwnDay uOwnEdge uOwnDusk`.
 */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyRay, uSkyMie, uSkyLost, uSkyNight, uSkyEdge, uOwnDay, uOwnEdge, uOwnDusk; uniform vec4 uSkyMore; uniform float uSkyMost;
float airSlant(float scale, float h, float c, float thin) {
  float x = (${n(ROUND)} + h) / scale, s = sqrt(x);
  if (c >= 0.0) return scale * s / (s * c + 1.0) * thin;
  float low = sqrt(max(1.0 - c * c, 0.0)) * x, under = ${n(ROUND)} / scale - low;
  return under > 12.0 ? 1e9 : scale * (2.0 * sqrt(low) * exp(under) - s / (1.0 - s * c) * thin);
}
float airVeil(float h, float c) {
  float b = (${n(ROUND)} + h) * sqrt(max(1.0 - c * c, 0.0)) / ${n(ROUND + VEIL)}, w = clamp((${n(VEIL)} - h) / 15.0 + 0.5, 0.0, 1.0);
  return (2.0 * (1.0 - w) * clamp(-30.0 * c, 0.0, 1.0) * clamp(500.0 * (1.0 - b), 0.0, 1.0) + w) / sqrt(max(1.0 - b * b, 0.004));
}
void airAlong(vec3 way, vec3 to, vec3 light, out vec3 rayed, out vec3 misted, out vec3 even) {
  rayed = misted = even = vec3(0.0);
  if (dot(light, vec3(1.0)) <= 0.0) return;
  float up = max(way.y, 0.0), far = sqrt(${n(ROUND * ROUND)} * up * up + ${n(2 * ROUND * TOP + TOP * TOP)}) - ${n(ROUND)} * up, cosine = dot(way, to); vec3 left = vec3(1.0);
  for (int i = 0; i < ${STEPS}; i++) {
    float k = float(i), a = far * k * k / ${n(STEPS * STEPS)}, dt = far * (2.0 * k + 1.0) / ${n(STEPS * STEPS)}, t = a + dt * 0.5;
    // (the height is found from the difference: a planet's radius leaves a phone's numbers no room for metres)
    float more = t * t + 2.0 * ${n(ROUND)} * t * up, r = sqrt(${n(ROUND * ROUND)} + more), h = more / (r + ${n(ROUND)}), da = exp(-h / ${n(AIR)}), dh = exp(-h / ${n(HAZE)}), c = (to.y * ${n(ROUND)} + t * cosine) / r, x = airSlant(${n(AIR)}, h, c, da);
    vec3 r0 = uSkyRay * da, m0 = uSkyMie * dh, lost = r0 + uSkyLost * dh + 1e-9, gone = exp(-lost * dt), here = left * (1.0 - gone) / lost;
    if (x < 1e8) { vec3 lit = here * exp(-(uSkyRay * x + uSkyLost * airSlant(${n(HAZE)}, h, c, dh) + ${v3(OZONE)} * airVeil(h, c) * uSkyMore.x)); rayed += lit * r0; misted += lit * m0; }
    if (c > -0.14) { float low = max(0.0, 1.0 - 25.0 * (c - 0.07) * (c - 0.07)); even += here * (r0 + m0) * ${v3(MANY)} * vec3(1.0 - 0.5 * low, 1.0, 1.0 + 0.8 * low) * (c + 0.14) * (c + 0.14) / (c + 0.23); }
    left *= gone;
  }
  rayed *= light; misted *= light; even *= light;
}
vec3 airPhase(vec3 rayed, vec3 misted, vec3 even, float c) { float q = ${n(1 + LEAN * LEAN)} - ${n(2 * LEAN)} * c; return rayed * 0.1875 * (1.0 + c * c) + misted * ${n(0.25 * (1 - LEAN * LEAN))} / (q * sqrt(q)) + even; }
vec3 skyTold(vec3 c, vec3 way, vec3 to) {
  float up = max(way.y, 0.0), bright = dot(c, vec3(0.2126, 0.7152, 0.0722)) + 1e-7, k = ${n(LIFT)} * pow(bright, ${n(BEND)}) * uSkyMore.y, e = exp(-5.0 * up), near = (1.0 + dot(to, way)) * 0.5;
  if (uSkyMore.w > 0.5) c = bright * mix(mix(uOwnDay, uOwnEdge, e), uOwnDusk, uSkyMore.z * near * near * (0.3 + 0.7 * e));
  else { float m = max(c.r, c.b); c = vec3(c.r, min(c.g, m + 0.3 * (c.g - m)), c.b); c = max(vec3(0.0), bright + (c - bright) * (${n(DEEPER)} - ${n(PALER)} * e * clamp(3.0 * (c.b - c.r) / bright, 0.0, 1.0))); }
  c = c * k + mix(uSkyNight, uSkyEdge, e);
  float m = max(max(c.r, c.g), c.b), a = 0.6 * uSkyMost;
  return m <= a ? c : c * (a + (uSkyMost - a) * (1.0 - exp((a - m) / (uSkyMost - a)))) / m;
}`;
