// Shader text that the materials of a place, its water, its sky and its finish share: noise and snow as the core has them,
// the wind, the air between, and how a look takes light. Only strings: what the uniforms hold is told in `air.ts`.
import { GUST_GLSL } from '../sky';

/** After this many seconds the clock of the shaders begins again. Whatever swings by `uTime` swings a whole number of times in it (`beat`), or it would jump. */
export const CLOCK = 16384;
/** Radians a second, near `w`, that go a whole number of times into `CLOCK`. */
const beat = (w: number): string => ((Math.round((w * CLOCK) / (Math.PI * 2)) * Math.PI * 2) / CLOCK).toFixed(9);
export const TREADS = 8;

/** `noise2(seed, p)` is the core's own to a hair (`src/noise.ts`); `speck` a grain a pixel; `patch3` cheap soft blots in space, 0 to 1. */
export const NOISE_GLSL = /* glsl */ `
uint placeHash(uint s, ivec2 p) { uint h = s ^ (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u); h = (h ^ (h >> 15)) * 0x85ebca6bu; h = (h ^ (h >> 13)) * 0xc2b2ae35u; return h ^ (h >> 16); }
float slope2(uint s, ivec2 p, vec2 d) { float a = float(placeHash(s, p) & 15u) * 0.392699082; return cos(a) * d.x + sin(a) * d.y; }
float noise2(uint s, vec2 p) {
  vec2 f = floor(p), u = p - f, t = u * u * u * (u * (u * 6.0 - 15.0) + 10.0); ivec2 i = ivec2(f);
  return mix(mix(slope2(s, i, u), slope2(s, i + ivec2(1, 0), u - vec2(1.0, 0.0)), t.x), mix(slope2(s, i + ivec2(0, 1), u - vec2(0.0, 1.0)), slope2(s, i + ivec2(1, 1), u - 1.0), t.x), t.y) * 1.5;
}
float speck(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float dice3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float patch3(vec3 p) {
  vec3 f = floor(p), u = p - f; u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(dice3(f), dice3(f + vec3(1.0, 0.0, 0.0)), u.x), mix(dice3(f + vec3(0.0, 1.0, 0.0)), dice3(f + vec3(1.0, 1.0, 0.0)), u.x), u.y), mix(mix(dice3(f + vec3(0.0, 0.0, 1.0)), dice3(f + vec3(1.0, 0.0, 1.0)), u.x), mix(dice3(f + vec3(0.0, 1.0, 1.0)), dice3(f + 1.0), u.x), u.y), u.z);
}`;

/** `snowLies(place, up)`: metres of snow on what faces up so much, by the core's rule (`src/sky/lying.ts`) but for hollows, lee and trees, which only the ground knows. Wants `NOISE_GLSL`. */
export const SNOW_GLSL = /* glsl */ `
uniform vec2 uSnow; uniform uint uSeed;
float snowLine(vec3 place) {
  return uSnow.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, place.y - uSnow.y + noise2(uSeed, place.xz / 61.0) * 55.0 + noise2(uSeed, place.xz / 17.0) * 16.0 + noise2(uSeed, place.xz / 4.3) * 5.0);
}
float snowLies(vec3 place, float up) {
  if (uSnow.x <= 0.0 || up < 0.6) return 0.0;
  float on = snowLine(place);
  return on <= 0.0 ? 0.0 : uSnow.x * on * smoothstep(0.6, 0.8, up) * (1.0 + 0.12 * noise2(uSeed, place.xz / 9.0 + vec2(71.0, 0.0)));
}`;

/** How much of the frost the sun has left on what faces so, `lit` being how much of it comes there past the hills; and the colour of it. (It goes by how the land lies and not by who stands in the light: the shade of one who walks by does not freeze the ground.) */
export const FROST_GLSL = /* glsl */ `
uniform vec2 uFrost;
#define RIMED vec3(0.74, 0.80, 0.88)
float frostLeft(vec3 way, float lit) { return uFrost.x * (1.0 - smoothstep(0.22, 0.55, uFrost.y * lit * max(dot(way, uSunTo), 0.0))); }`;

/** `blown(place, sway, size, high)`: how far the wind moves a point just now, by its `sway` attribute, the scale of its instance and its height over its foot; `trodden` the same for whoever walks through it. */
export const WIND_GLSL = /* glsl */ `${GUST_GLSL}
uniform float uTime, uRun; uniform vec4 uWind; uniform vec4 uTread[${TREADS}];
vec3 laidOver(vec2 by, float high) {
  // (what bends grows no longer: its tip comes down)
  float h = max(high, 0.05), d = length(by), k = min(1.0, h * 0.92 / max(d, 1e-4)); by *= k; d *= k; return vec3(by.x, sqrt(max(h * h - d * d, 0.0)) - h, by.y);
}
vec3 blown(vec3 place, vec3 sway, float size, float high) {
  float g = uWind.z / 17.0, gust = gustAt(place.x, place.z, uWind.x, uWind.y, uRun, uWind.w), q = sway.z * 6.2831853, force = g * gust;
  // the bough leans with the gust and swings about where it leans to; a leaf shivers in the least air
  float lean = sway.x * force * (0.86 + 0.2 * sin(uTime * ${beat(1.7)} + q) + 0.1 * sin(uTime * ${beat(3.1)} + q * 2.7)), side = sway.x * force * 0.16 * sin(uTime * ${beat(1.3)} + q * 1.9);
  vec3 a = laidOver((uWind.xy * lean + vec2(-uWind.y, uWind.x) * side) * size, high); float f = sway.y * size * min(0.1 + force, 1.3);
  return a + f * vec3(sin(uTime * ${beat(5.3)} + q * 5.0 + place.x * 1.7), 0.7 * sin(uTime * ${beat(4.1)} + q * 3.0 + place.z), cos(uTime * ${beat(4.7)} + q * 7.0 + place.z * 1.3));
}
vec3 trodden(vec3 foot, float high) {
  vec2 by = vec2(0.0);
  for (int i = 0; i < ${TREADS}; i++) { vec4 t = uTread[i]; if (t.z > 0.0) { vec2 d = foot.xz - t.xy; float r = length(d); by += d / max(r, 0.02) * t.w * (1.0 - smoothstep(t.z * 0.35, t.z, r)); } }
  return laidOver(by * high * 0.9, high);
}`;

/** Where the eye is, for any shader: `STANDS`, and `toEye(place)`, the way to it. A camera without perspective stands nowhere: it looks one way with every point of its picture, and is told how near it would be to see as large (`standsAt`). */
export const STANDS_GLSL = /* glsl */ `
uniform vec3 uStands;
#ifndef STANDS
#define STANDS (isOrthographic ? uStands : cameraPosition)
#endif
vec3 toEye(vec3 place) { return isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - place); }`;

/** The air between the eye and a place, for any shader: `vec3 throughAir(vec3 color, vec3 place)`; `airGone(place)` is how much of it the air has taken, 0 to 1. Under water it is the water. */
export const AIR_GLSL = /* glsl */ `${STANDS_GLSL}
uniform vec3 uFogColor; uniform vec3 uFogGlow, uFogHue; uniform vec2 uFog; uniform float uFogFloor; uniform vec3 uSunTo; uniform vec3 uSun; uniform vec4 uGrade; uniform vec3 uUnder, uUnderColor, uUnderFades;
float airGone(vec3 place) {
  vec3 eye = STANDS, way = place - eye; float far = length(way);
  if (uUnder.z > 0.5) return 1.0 - exp(-uUnder.x * far * (place.y > uUnder.y ? clamp((uUnder.y - eye.y) / max(way.y, 1e-3), 0.0, 1.0) : 1.0));
  // (how much lies along the way, where it thins with height: from what there is at both its ends)
  float a = exp(-uFog.y * max(eye.y - uFogFloor, -30.0)), t = uFog.y * way.y, b = exp(-uFog.y * max(place.y - uFogFloor, -30.0)), mean = abs(t) < 1e-3 ? 0.5 * (a + b) : (a - b) / t;
  return 1.0 - exp(-uFog.x * uGrade.w * far * max(mean, 0.0));
}
vec3 throughAir(vec3 color, vec3 place) {
  float gone = clamp(airGone(place), 0.0, 1.0);
  if (uUnder.z > 0.5) {
    // (light has come down through the water to the thing, and what is seen between is lit from above as well)
    float down = max(uUnder.y - place.y, 0.0), here = max(uUnder.y - STANDS.y, 0.0);
    return color * exp(-uUnderFades * down) * (1.0 - gone) + uUnderColor * exp(-uUnderFades * mix(here, 0.5 * (here + min(down, here + 12.0)), gone)) * gone;
  }
  vec3 air = mix(uFogColor, uFogGlow, pow(max(dot(normalize(place - STANDS), uSunTo), 0.0), 6.0) * 0.7);
  // (clean air takes the blue first: far hills are blue before they are pale)
  return mix(color, air, 1.0 - pow(vec3(1.0 - gone), uFogHue));
}`;

/** The shade that clouds throw, for a corner of a mesh: they are so large that nothing between two corners is lost. It is `CLOUD_SHADE_GLSL` of `clouds.ts` but for its finest part, and a test holds the two to the same sky. */
export const CLOUDY_GLSL = /* glsl */ `
uniform sampler2D uCloudMap; uniform vec2 uCloudDrift; uniform vec4 uCloud;
float cloudy(vec3 place, vec3 to) {
  if (uCloud.w <= 0.0) return 1.0;
  vec2 q = (place.xz + to.xz / max(to.y, 0.12) * (1450.0 - place.y)) / 9000.0 - uCloudDrift;
  return 1.0 - uCloud.w * smoothstep(uCloud.x, uCloud.x + 0.2, textureLod(uCloudMap, q, 1.0).r + (textureLod(uCloudMap, q * 0.37 + 0.5, 0.0).a - 0.5) * 0.5);
}`;

/** How a look takes light. Wants `NOISE_GLSL` and three.js's `common`; `lookDirect` (`air.ts`) and whatever ends a material's shader use it. */
export const LOOK_GLSL = /* glsl */ `
uniform vec4 uShade, uShadowTint, uMore; uniform float uPoster, uExpose; uniform vec3 uAbove, uBelow, uLine;
float lumaOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
/* a pigment as this look mixes it: plainer and brighter by uPoster, stronger, warmer */
vec3 pigmentOf(vec3 c) {
  float m = max(max(c.r, c.g), max(c.b, 1e-4)); c *= mix(1.0, pow(min(m, 1.0), -0.34), uPoster);
  // (in steps the eye takes for even ones: in light's own numbers a green made stronger has no blue left, and is lime)
  c = sqrt(max(c, vec3(0.0))); float l = lumaOf(c); c = max(vec3(0.0), l + (c - l) * uGrade.x); return c * c * vec3(1.0 + 0.10 * uGrade.z, 1.0, 1.0 - 0.13 * uGrade.z);
}
/* how much of a lamp's light a place takes (its first step comes before the grazing light where a thing's shadow on itself would show its triangles): d how far it faces it, shade how much of it is not shut out, uneven the brush's or the pen's own hand */
float litBy(float d, float shade, float uneven) {
  if (uShade.x < 1.5) return smoothstep(-0.22, 0.86, d + uneven * 0.5) * smoothstep(0.04, 0.96, shade + uneven * 0.6 * shade * (1.0 - shade) * 4.0);
  float n = uShade.y, e = max(uShade.z * 0.3, 0.75 * fwidth(d)), s = max(uShade.z * 0.6, fwidth(shade)), q = d + uneven * 0.12, k = 0.0, last = 0.0;
  for (float i = 0.0; i < 4.0; i += 1.0) { if (i >= n) break; float at = mix(0.16, 1.0, i / n), v = pow((i + 1.0) / n, 0.5); k += (v - last) * smoothstep(at - e, at + e, q); last = v; }
  // (at the rim of its light a round thing shades itself in steps as large as the points of a shadow map: there half a shadow is none)
  return k * smoothstep(0.5 - s, 0.5 + s, shade * (1.0 + 1.5 * (1.0 - smoothstep(0.16, 0.5, d))));
}
/* the light of a torch in rings, each half as bright as the one within it */
float ringed(float v) {
  if (uShade.x < 1.5) return v;
  float b = log2(max(v * uExpose, 1e-6)), e = clamp(max(0.75 * fwidth(b), uShade.z * 0.3), 0.01, 0.5), f = floor(b); return exp2(f + smoothstep(0.5 - e, 0.5 + e, b - f)) / uExpose * smoothstep(0.004, 0.02, v * uExpose);
}
/* strokes of a pen, so far apart on the screen whatever the distance, and where a face is seen from its edge no closer than can be drawn: they are fixed to the thing, and as it comes near every second one is drawn anew. Each is
   pressed where it begins and lifted where it ends, and the next in its row begins where it likes */
float stroke(float along, float row) { float s = fract(along + dice3(vec3(row, 7.0, 3.0))); return smoothstep(0.0, 0.1, s) * smoothstep(0.86, 0.3, s); }
float penLines(vec2 p, float wide, float thick) {
  float x = p.x + p.y, o = log2(max(wide, 5.0 * fwidth(x))), f = floor(o), t = o - f, a = exp2(f); float bend = 0.18 * a * sin(p.y / a * 0.9) + 0.1 * a * sin(p.x / a * 1.7);
  float u = (x + bend) / a, v = (p.x - p.y) / (a * 11.0), e = max(fwidth(u), 1e-4), near = abs(fract(u * 0.5) - 0.5) * 2.0, other = abs(fract(u * 0.5 + 0.5) - 0.5) * 2.0;
  float full = thick * exp2(t), one = full * stroke(v, floor(u * 0.5)), two = full * (1.0 - t) * stroke(v, floor(u * 0.5 + 0.5) + 0.5);
  return max((1.0 - smoothstep(one - e, one + e, near)) * step(0.02, one), (1.0 - smoothstep(two - e, two + e, other)) * step(0.02, two) * step(t, 0.97));
}
/* hatching in the dark: along one way, and where it is darkest across it too; laid on whichever side of the thing one sees most of */
float hatched(vec3 place, vec3 face, float dark, float wide) {
  if (dark <= 0.02) return 0.0;
  vec3 a = abs(face); vec2 p = a.y > max(a.x, a.z) ? place.xz : a.x > a.z ? place.zy : place.xy;
  // (its second lines lean over its first at no right angle, or they would be a net)
  float h = penLines(p, wide, 0.3 * smoothstep(0.02, 0.75, dark)), c = penLines(vec2(p.x * 1.25, p.y * -0.45), wide * 1.2, 0.22 * smoothstep(0.8, 1.0, dark));
  return max(h, c);
}`;

/** Which way something faces as two numbers, and back: what the finish reads its lines from. And of a number of 0 to 255 another that goes with it, so that a point which is mixed of two things is known for what it is: 1 goes with 0. */
export const FACING_GLSL = /* glsl */ `
float toldTwice(float v) { return (255.0 - mod(v * (74.0 * v + 157.0), 256.0)) / 255.0; }
vec2 facingPut(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 p = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }
vec3 facingOf(vec2 e) { e = e * 2.0 - 1.0; vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }`;

/** Puts code into a shader before a line of it, and says so if the line is not there: a silent miss would be a day's search. */
export function before(source: string, line: string, code: string): string {
  if (!source.includes(line)) throw new Error(`a shader has no line "${line}" to put anything before`);
  return source.replace(line, `${code}\n${line}`);
}
