// What falls from the sky or drifts through the air: rain, snow, hail, dust, ash, spores and embers, what floats in water, and
// lightning. It is a box of quads that goes with the eye and wraps round it, so there is as much of it wherever one goes. A small
// map of the ground near by tells each where it lands and what roof keeps it off.
import * as THREE from 'three';
import { inside } from '../geom';
import { groundAt, heightAt, waterAt, type Land } from '../land';
import { hash, hash2, roll2, stream } from '../rng';
import { treesOver } from '../scatter';
import { gustAt, type Weather } from '../sky';
import { AIR_GLSL } from './air';
import { NOISE_GLSL } from './shaders';
import { asked } from './liquid';
import { GLOWING_GLSL } from './manners';
import { AT_LAST_GLSL } from './mirror';
import { midOf, tallOf, type Frame, type Piece, type Stage } from './types';

type What = Exclude<Weather['falls'], 'none'> | 'motes';
/** `down` m/s; `size` metres across; `long` seconds of its way that are seen as one streak; `sway` metres to and fro; `blown` how much of the wind takes it; `box` metres a side that it fills near by; `much` of all quads there are; `form` 0 a streak, 1 a flake, 2 a soft mote, 3 a spark. */
interface Way { down: number; size: number; long: number; sway: number; blown: number; box: number; much: number; form: number; hides: number }
const WAYS: Record<What, Way> = {
  rain: { down: 8.2, size: 0.0042, long: 0.05, sway: 0, blown: 0.85, box: 12, much: 0.5, form: 0, hides: 0.62 },
  hail: { down: 13, size: 0.011, long: 0.006, sway: 0, blown: 0.5, box: 12, much: 0.16, form: 1, hides: 0.95 },
  snow: { down: 1.15, size: 0.027, long: 0.013, sway: 0.22, blown: 0.9, box: 9, much: 1, form: 1, hides: 0.95 },
  dust: { down: 0.12, size: 0.006, long: 0.035, sway: 0.1, blown: 1, box: 9, much: 0.4, form: 0, hides: 0.4 },
  ash: { down: 0.5, size: 0.03, long: 0, sway: 0.35, blown: 0.8, box: 10, much: 0.45, form: 1, hides: 0.95 },
  spores: { down: 0.03, size: 0.045, long: 0, sway: 0.7, blown: 0.35, box: 11, much: 0.26, form: 2, hides: 0.8 },
  embers: { down: -0.8, size: 0.026, long: 0.012, sway: 0.5, blown: 0.8, box: 12, much: 0.33, form: 3, hides: 1 },
  motes: { down: 0.02, size: 0.006, long: 0, sway: 0.12, blown: 0, box: 6, much: 0.16, form: 2, hides: 0.5 },
};
/** Every second one fills a box so many times as wide, for what falls farther off. */
const WIDER = 3.1;
const MOST = 40000, SPLASHES = 1100, SHEETS = 48, SPLASH_BOX = 22, SHEET_BOX = 70;
/** The map of the ground near by: points a side, metres between two (more where a picture without perspective is larger), and how many points the eye may go from its middle before the next is made. */
const PATCH = 64, CELL = 0.8, SLIP = 11.25;

/** What falls is round the eye; or for a camera without perspective all over its picture, round `uMid`, and there all is as far off (`afar`: as far as the picture is high) and looked at one way (`eyed`, of a place before the camera). */
const MID_GLSL = /* glsl */ `
uniform vec3 uMid;
#define MIDDLE (isOrthographic ? uMid : cameraPosition)
float afar(vec3 place) { return isOrthographic ? 2.0 / projectionMatrix[1][1] : distance(place, cameraPosition); }
vec3 eyed(vec3 seen) { return isOrthographic ? vec3(0.0, 0.0, -1.0) : seen; }
`;
const PATCH_GLSL = /* glsl */ `
uniform sampler2D uPatch; uniform vec4 uPatchAt;
/* the ground or the water that is highest there, how high a roof over it is, whether it is water, and how high the trees over it are with how shut they stand as what is over a whole number; nothing is known past its edge */
vec4 landsAt(vec2 p) { vec2 uv = (p - uPatchAt.xy) * uPatchAt.z; return uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ? vec4(-1e4, -1e4, 0.0, 0.0) : textureLod(uPatch, uv, 0.0); }
/* how much of what falls comes to a place, of which landsAt has told: none where it has come through a roof on its way, though it is blown in under the edge of one; and less under trees */
float comesTo(vec3 at, vec4 g, vec3 goes) {
  vec2 back = -goes.xz / max(-goes.y, 0.2); float high = g.y;
  if (high < at.y) high = landsAt(at.xz + back * 2.5).y; if (high < at.y) high = landsAt(at.xz + back * 6.0).y;
  if (high > at.y && landsAt(at.xz + back * min(high - at.y, 9.0)).y > at.y) return 0.0;
  return 1.0 - 0.7 * fract(g.w) * smoothstep(0.75, 0.4, (at.y - g.x) / max(floor(g.w), 1.0));
}`;
const VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 seed; uniform vec3 uNear, uFar, uGoes, uEyeGoes, uUnder; uniform vec4 uWay, uSay; uniform float uBox, uWider, uPoint, uTurns; varying vec3 vPlace; varying vec2 vOn; varying vec4 vSay;
${MID_GLSL}${PATCH_GLSL}
void main() {
  bool wide = seed.w > 0.5; float own = fract(seed.w * 17.0), box = wide ? uBox * uWider : uBox; vec3 p = (fract(seed.xyz + (wide ? uFar : uNear)) - 0.5) * box, turn = 6.2831853 * vec3(own, fract(own * 7.0), fract(own * 13.0));
  p += uWay.z * vec3(sin(uTurns * (0.9 + own) + turn.x), 0.35 * sin(uTurns * 1.7 + turn.y), cos(uTurns * (1.3 - 0.5 * own) + turn.z)); vec3 at = MIDDLE + p; float far = afar(at), there = smoothstep(0.5, 0.4, max(abs(p.x), max(abs(p.y), abs(p.z))) / box), close = smoothstep(0.5, 1.6, far); if (uSay.y < 0.5) there *= close;
  vec4 g = landsAt(at.xz); if (uSay.w > 0.5) there *= at.y < g.x ? 0.0 : comesTo(at, g, uGoes); else if (at.y > uUnder.y - 0.1) there = 0.0;
  float size = uWay.x * (0.6 + 0.8 * fract(own * 29.0)), least = far * uPoint * (uSay.x > 0.5 ? 0.8 : 0.55), fat = max(size, least);
  // (what comes close to the eye pales; but a drawn thing has no half, and grows smaller)
  if (uSay.y > 0.5) { fat = max(fat * close, 1e-5); if (close < 0.1) there = 0.0; size = min(size, fat); } there *= mix(size / fat, 1.0, 0.4) * uSay.z;
  vec3 a = (viewMatrix * vec4(at, 1.0)).xyz, go = mat3(viewMatrix) * (uGoes - uEyeGoes * 0.8) * uWay.y; float slim = 1.0, spin = 0.0;
  vec4 mvPosition; vec2 q = position.xy;
  // (a flake that is drawn out is as much thinner, and has no more form than a stroke)
  bool drawn = length(go) > size * 1.2;
  if (drawn) { if (uSay.x > 0.5 && uSay.x < 1.5) there *= mix(1.0, size * 1.2 / length(go), 0.7); vec3 side = normalize(cross(go, eyed(a)) + vec3(1e-6, 0.0, 0.0)); mvPosition = vec4(a + go * q.y * 0.5 + side * q.x * fat * 0.5, 1.0); }
  else { slim = uSay.x > 0.5 && uSay.x < 1.5 ? 0.35 + 0.65 * abs(cos(uTurns * (1.1 + 2.0 * own) + turn.y)) : 1.0; spin = turn.x + uTurns * (own - 0.5) * 2.4; q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * vec2(q.x, q.y * slim); mvPosition = vec4(a + vec3(q * fat * 0.5, 0.0), 1.0); }
  if (there < 0.004) mvPosition.xyz = vec3(0.0, 0.0, 1.0);
  vPlace = at; vOn = position.xy; vSay = vec4(there, own, drawn ? 0.0 : fat / max(far * uPoint, 1e-6), slim); gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`;
const HEAD = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}${asked(AIR_GLSL, 'vec3 uAbove, vec3 uBelow, vec3 uLine, float uExpose, vec4 uMore')}
varying vec3 vPlace; varying vec2 vOn; varying vec4 vSay; uniform vec3 uHue;
void put(vec3 color, float hides, float adds) {
  gl_FragColor = vec4(min(color, vec3(60.0)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * hides, hides * (1.0 - adds));
}`;
/** `uSay`: its form, how a look draws it (0 soft, 1 crisp, 2 with a pen), how much of it, and whether a roof keeps it off. */
const FRAGMENT = /* glsl */ `${HEAD}${GLOWING_GLSL}
uniform vec4 uSay;
void main() {
#include <logdepthbuf_fragment>
  float r = length(vOn), hides = vSay.x, adds = 0.0; vec3 light = uAbove + 0.45 * uSun, color;
  if (uSay.x < 0.5) {
    // rain is a lens each drop: it shows the sky, whatever is behind it
    float e = 1.0 - abs(vOn.x), ends = 1.0 - vOn.y * vOn.y; hides *= uSay.y > 0.5 ? step(0.02, e) * step(0.05, ends) : e * ends; color = uHue * mix(uAbove * 0.75 + uFogColor * 0.45, light, 0.2); if (uSay.y > 1.5) color = uLine;
  } else if (uSay.x < 1.5) {
    float e = max(fwidth(r), 0.02), lumpy = vSay.z > 5.0 ? 0.16 * sin(atan(vOn.y, vOn.x) * 5.0 + vSay.y * 30.0) + 0.08 * sin(atan(vOn.y, vOn.x) * 11.0 + vSay.y * 50.0) : 0.0;
#ifdef FACET
    r = abs(vOn.x) + abs(vOn.y); lumpy = 0.0;
#endif
    color = uHue * light * (0.8 + 0.4 * vSay.w) * (1.0 + 0.6 * uMore.x);
    if (uSay.y > 0.5) { if (uSay.y > 1.5) color = mix(color, uLine, smoothstep(-e, e, r - 0.92 + 3.4 / max(vSay.z, 1.0)) * smoothstep(6.0, 12.0, vSay.z)); hides *= 1.0 - smoothstep(0.96 - 2.0 * e, 0.96, r); } else hides *= 1.0 - smoothstep(0.35 + lumpy, 0.95 + lumpy * 0.5, r);
  } else if (uSay.x < 2.5) {
    float core = exp(-r * r * 9.0), halo = max(0.0, 1.0 - r) * 0.35; hides *= uSay.y > 0.5 ? step(r, 0.55) * 0.9 + step(r, 0.95) * 0.1 : core + halo * halo; color = uHue * (light * 0.7 + 0.35 / uExpose); adds = 0.5;
  } else {
    float beat = 0.6 + 0.4 * sin(vSay.y * 40.0 + vPlace.y * 5.0), core = exp(-r * r * 7.0); hides *= uSay.y > 0.5 ? step(r, 0.6) : core; color = glowing(0.45 + 0.5 * beat * core) * 2.2 / uExpose; adds = 0.85;
  }
  if (hides < 0.004) discard;
  put(throughAir(color, vPlace), min(hides, 1.0), adds);
}`;
const SPLASH_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 seed; uniform vec2 uAt; uniform vec3 uGoes; uniform float uClock, uSize, uPoint, uHail, uWide; varying vec3 vPlace; varying vec2 vOn; varying vec4 vSay;
${NOISE_GLSL}${MID_GLSL}${PATCH_GLSL}
void main() {
  // each is somewhere else every time it falls
  float turn = uClock * (2.1 + 1.3 * seed.z) + seed.w * 31.0, n = floor(turn), f = turn - n; vec2 p = (fract(seed.xy + vec2(dice3(vec3(n, seed.w * 91.0, 1.0)), dice3(vec3(n, seed.w * 91.0, 2.0))) - uAt) - 0.5) * uWide; vec3 at = vec3(MIDDLE.x + p.x, 0.0, MIDDLE.z + p.y);
  vec4 g = landsAt(at.xz); float far = length(p), there = smoothstep(0.5, 0.3, far / uWide) * step(-9e3, g.x) * comesTo(vec3(at.x, g.x + 0.05, at.z), g, uGoes);
  float size = uSize * (0.7 + 0.6 * seed.z); at.y = g.x + size * (uHail > 0.5 ? 0.12 + 4.0 * f * (1.0 - f) * 0.9 : 0.42); if (far < 1.0 && !isOrthographic) there *= 0.5;
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); vec3 up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); float s = uHail > 0.5 ? size * 0.16 : size * 0.5; s = max(s, afar(at) * uPoint * 0.7); mvPosition.xyz += (vec3(position.x, 0.0, 0.0) + up * position.y) * s * step(0.01, there);
  vPlace = at; vOn = position.xy; vSay = vec4(there, seed.w, f, g.z); gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`;
const SPLASH = /* glsl */ `${HEAD}
uniform vec4 uSay; uniform float uHail;
void main() {
#include <logdepthbuf_fragment>
  float hides = 0.0, f = vSay.z, e = max(fwidth(vOn.x), 0.02); vec3 color = uHue * (uAbove * 0.95 + uSun * 0.3 + uFogColor * 0.15);
  if (uHail > 0.5) hides = 1.0 - smoothstep(0.7, 0.98, length(vOn));
  else {
    // a drop throws up a crown of five smaller ones, and they fall
    for (int i = 0; i < 5; i++) { float a = float(i) - 2.0 + 0.6 * (fract(vSay.y * 57.0 * float(i + 1)) - 0.5), up = 3.1 - abs(a) * 0.35 + fract(vSay.y * 23.0 * float(i + 2)); vec2 d = vOn - vec2(a * 0.52 * f, -0.84 + up * f - 3.3 * f * f); float w = 0.16 * (1.0 - 0.5 * f); hides = max(hides, uSay.y > 0.5 ? 1.0 - smoothstep(w - e, w + e, length(d * vec2(1.0, 0.6))) : exp(-dot(d, d) / (w * w * 0.5)) * 0.8); }
    float ring = abs(length((vOn - vec2(0.0, -0.86)) * vec2(1.0, 3.4)) - 0.2 - 0.7 * f); hides = max(hides, (1.0 - smoothstep(0.03, 0.05 + e * 2.0, ring)) * (1.0 - f) * 0.6); hides *= smoothstep(1.0, 0.7, f); if (uSay.y > 1.5) color = uLine;
  }
  hides *= vSay.x * uSay.z; if (hides < 0.01) discard;
  put(throughAir(color, vPlace), min(hides, 1.0), 0.0);
}`;
/** Whole sheets of dust or of driven snow, that go by on the wind: a little darker or lighter than the air they are thick in. */
const SHEET_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 seed; uniform vec3 uFar, uGoes; uniform float uClock, uWide; varying vec3 vPlace; varying vec2 vOn; varying vec4 vSay;
${MID_GLSL}${PATCH_GLSL}
void main() {
  vec2 p = (fract(seed.xz + uFar.xz) - 0.5) * uWide; float far = length(p), size = 2.5 + 5.5 * seed.y; vec4 g = landsAt(MIDDLE.xz + p); float foot = g.x > -9e3 ? g.x : isOrthographic ? uMid.y : cameraPosition.y - 1.7; vec3 at = vec3(MIDDLE.x + p.x, foot + size * (0.25 + 0.55 * fract(seed.w * 7.0)), MIDDLE.z + p.y);
  float there = smoothstep(0.5, 0.3, far / uWide) * (isOrthographic ? 1.0 : smoothstep(1.5, 9.0, far)); vec4 mvPosition = viewMatrix * vec4(at, 1.0); vec2 way = (mat3(viewMatrix) * vec3(uGoes.x, 0.0, uGoes.z)).xy; float drawn = 1.0 + min(length(way) * 0.09, 1.4);
  mvPosition.xy += position.xy * size * vec2(drawn, 0.62) * step(0.01, there); vPlace = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz; vOn = position.xy; vSay = vec4(there, seed.w, foot, size); gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`;
const SHEET = /* glsl */ `${HEAD}
uniform vec4 uSay; uniform float uClock; uniform sampler2D uFoamMap;
void main() {
#include <logdepthbuf_fragment>
  vec2 q = vOn * vec2(0.23, 0.12) + vSay.y * 9.0 + vec2(uClock * 0.02, 0.0); float cloud = texture2D(uFoamMap, q).b * 0.6 + texture2D(uFoamMap, q * 2.3).b * 0.4, r = length(vOn), hides = smoothstep(1.0, 0.2, r + 0.5 * (cloud - 0.5));
  if (uSay.y > 0.5) { float e = fwidth(hides * cloud) + 0.01; hides = smoothstep(0.32 - e, 0.32 + e, hides * cloud) * 0.8; } else hides *= smoothstep(0.25, 0.85, cloud);
  hides *= vSay.x * uSay.z * smoothstep(0.0, 0.3, (vPlace.y - vSay.z) / vSay.w); if (hides < 0.004) discard;
  put(throughAir(uHue * mix(uFogColor, uFogGlow, 0.25), vPlace), hides, 0.0);
}`;
const BOLT_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 next; attribute vec3 way; uniform float uPoint; varying vec2 vOn; varying vec3 vPlace; varying float vThick;
${MID_GLSL}
void main() {
  vec4 mvPosition = viewMatrix * vec4(position, 1.0); vec3 b = (viewMatrix * vec4(next, 1.0)).xyz, along = b - mvPosition.xyz; vec3 side = normalize(cross(along, eyed(mvPosition.xyz)) + vec3(1e-5)); float wide = max(way.z * 2.4, afar(position) * uPoint * 2.5) * 5.0;
  mvPosition.xyz += side * way.x * wide; vOn = vec2(way.x, way.y); vThick = way.z; vPlace = position; gl_Position = projectionMatrix * mvPosition;
${AT_LAST_GLSL}
#include <logdepthbuf_vertex>
}`;
const BOLT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}${asked(AIR_GLSL, 'float uExpose')}
uniform float uStruck, uCrisp; varying vec2 vOn; varying vec3 vPlace; varying float vThick;
void main() {
#include <logdepthbuf_fragment>
  float d = abs(vOn.x), core = uCrisp > 0.5 ? step(d, 0.32) : exp(-d * d * 90.0), halo = uCrisp > 0.5 ? step(d, 0.55) * 0.12 : exp(-d * 5.0) * (1.0 - d) * 0.10; vec3 c = (vec3(1.0, 0.97, 1.0) * core * 5.0 + vec3(0.55, 0.5, 1.0) * halo * 2.4) * uStruck * min(vThick, 1.0) / uExpose * (1.0 - 0.75 * airGone(vPlace));
  gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`;
/** The light in the cloud round it. */
const GLOW_VERTEX = /* glsl */ `
uniform vec3 uMiddle; varying vec2 vOn;
${MID_GLSL}
void main() { vOn = position.xy; vec4 v = viewMatrix * vec4(uMiddle, 1.0); v.xy += position.xy * vec2(1.5, 0.85) * afar(uMiddle) * 0.75; gl_Position = projectionMatrix * v;
${AT_LAST_GLSL}
}`;
const GLOW = /* glsl */ `
uniform float uStruck, uExpose; uniform sampler2D uFoamMap; varying vec2 vOn;
void main() { float r = length(vOn), cloud = 0.45 + 1.1 * texture2D(uFoamMap, vOn * 0.21 + 0.3).b * texture2D(uFoamMap, vOn * 0.53).b * 1.8; gl_FragColor = vec4(vec3(0.62, 0.66, 1.0) * uStruck * pow(max(0.0, 1.0 - r), 1.8) * cloud * 0.8 / uExpose, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor.a = 0.0; }`;

/** Seconds that at most one stroke falls in, and how long one is seen. */
const SLOT = 3, LASTS = 0.75;
export interface Stroke {
  /** Which it is: the same number is the same stroke. */
  id: number;
  /** Where it comes down, and how far on it is, 0 to 1 of its time. */
  at: [x: number, z: number];
  age: number;
  /** How bright it flares just now, 0 to 1: it strikes two or three times down one path. */
  flash: number;
}
/** The stroke that is in the air at a time, if there is one. It follows from the model's seed and the game's clock alone, so all who play in a place see the same. */
export function strokeAt(seed: number, thunder: number, time: number): Stroke | null {
  if (thunder <= 0) return null;
  const s = hash(seed, 'lightning'), id = Math.floor(time / SLOT);
  if (roll2(s, id, 0) >= Math.min(1, thunder * 0.7)) return null;
  const t = time - id * SLOT - roll2(s, id, 1) * (SLOT - LASTS);
  if (t < 0 || t >= LASTS) return null;
  const a = roll2(s, id, 2) * Math.PI * 2, far = 300 + 3800 * roll2(s, id, 3) ** 1.5, second = 0.09 + 0.1 * roll2(s, id, 4), third = second + 0.1 + 0.12 * roll2(s, id, 5), pulse = (from: number, much: number): number => (t < from ? 0 : much * Math.exp((from - t) * 13));
  return { id, at: [Math.cos(a) * far, Math.sin(a) * far], age: t / LASTS, flash: Math.min(1, pulse(0, 1) + pulse(second, 0.45 + 0.4 * roll2(s, id, 6)) + pulse(third, 0.6 * roll2(s, id, 7))) };
}
/** The path of a stroke as pieces, each from one place to the next with how thick it is: broken in the middle again and again, with boughs that hang off it. */
export function boltOf(seed: number, foot: readonly [number, number, number], top: number, rough: number): number[] {
  const r = stream(seed, 'bolt'), out: number[] = [];
  const run = (a: number[], b: number[], fine: number, thick: number, boughs: number): void => {
    let p = [a, b];
    for (let n = 0, by = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * rough; n < fine; n++, by *= 0.54) p = p.flatMap((q, i) => (i + 1 < p.length ? [q, [0, 1, 2].map((k) => (q[k] + p[i + 1][k]) / 2 + r.range(-by, by) * (k === 1 ? 0.35 : 1))] : [q]));
    p.forEach((q, i) => i + 1 < p.length && out.push(...q, ...p[i + 1], thick * (1 - (boughs ? 0.3 : 0.75) * (i / p.length))));
    for (let n = 0; n < boughs; n++) {
      const i = Math.floor(r.range(0.15, 0.75) * (p.length - 1)), l = (p[i][1] - foot[1]) * r.range(0.25, 0.6), way = r.range(0, Math.PI * 2);
      run(p[i], [p[i][0] + Math.cos(way) * l * 0.7, p[i][1] - l, p[i][2] + Math.sin(way) * l * 0.7], fine - 2, thick * 0.35, 0);
    }
  };
  run([foot[0] + r.range(-0.3, 0.3) * (top - foot[1]), top, foot[2] + r.range(-0.3, 0.3) * (top - foot[1])], [...foot], rough > 0.16 ? 4 : 6, 1, 4);
  return out;
}
const quads = (many: number, seed: number): THREE.InstancedBufferGeometry => {
  const r = stream(seed, 'fall'), g = new THREE.InstancedBufferGeometry(), s = new Float32Array(many * 4).map(() => r());
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)).setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)).setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const frac = (v: number): number => v - Math.floor(v);
/** Metres a side of a box that all of a picture without perspective is well within, whichever way it is seen. (In steps, or every turn of a wheel would throw all that falls about.) */
const pictured = (c: THREE.Camera): number => 2 ** (Math.ceil(2 * Math.log2(1.25 * Math.hypot(2 / c.projectionMatrix.elements[0], 2 / c.projectionMatrix.elements[5]))) / 2);
/** The middle of that box: what lies at the foot of a picture that is seen aslant is nearer than its middle, and what falls is to be before that too. */
const before = ({ camera: { matrixWorld: { elements: e }, projectionMatrix: p }, mid }: Frame, at: THREE.Vector3, box: number, to: THREE.Vector3): THREE.Vector3 => {
  if (!mid) return to.copy(at);
  const way = new THREE.Vector3(e[8], e[9], e[10]).normalize(), up = Math.abs(way.y), far = (e[12] - at.x) * way.x + (e[13] - at.y) * way.y + (e[14] - at.z) * way.z;
  return to.copy(at).addScaledVector(way, Math.max(0, Math.min(Math.sqrt(1 - Math.min(up * up, 1)) / (Math.max(up, 0.1) * p.elements[5]), far - box / 2)));
};

/** The weather as a piece of its own. `foam` is the picture of `foamMap`; `told` is told of each stroke of lightning when it is seen: how far off it was, and after how many seconds its thunder comes. */
export function fallView(stage: Stage, foam: THREE.Texture, told?: (far: number, seconds: number) => void): Piece {
  const object = new THREE.Group(), V3 = () => ({ value: new THREE.Vector3() }), V4 = () => ({ value: new THREE.Vector4() }), seed = hash(stage.land.model.seed, 'weather');
  const map = new THREE.DataTexture(new Float32Array(PATCH * PATCH * 4).fill(-1e4), PATCH, PATCH, THREE.RGBAFormat, THREE.FloatType), next = new Float32Array(PATCH * PATCH * 4), woods = new Float32Array(PATCH);
  const u: Record<string, THREE.IUniform> = {
    ...stage.air.uniforms, uNear: V3(), uFar: V3(), uGoes: V3(), uEyeGoes: V3(), uWay: V4(), uSay: V4(), uBox: { value: 10 }, uWider: { value: WIDER }, uWide: { value: SPLASH_BOX }, uMid: V3(), uPoint: { value: 0.001 }, uTurns: { value: 0 }, uHue: V3(), uPatch: { value: map }, uPatchAt: { value: new THREE.Vector4(0, 0, 0, 0) },
    uAt: { value: new THREE.Vector2() }, uClock: { value: 0 }, uSize: { value: 0.07 }, uHail: { value: 0 }, uFoamMap: { value: foam }, uStruck: { value: 0 }, uCrisp: { value: 0 }, uMiddle: V3(),
  };
  // (for the sky and its clouds: where a stroke comes down in x and z, and how bright it is just now, 0 to 1)
  const flash = (stage.air.uniforms.uFlash ??= { value: new THREE.Vector4() }).value as THREE.Vector4;
  const own = (x: Record<string, THREE.IUniform>): Record<string, THREE.IUniform> => ({ ...u, ...x }), sheetSays = V4(), sheetHue = V3(), sheetGoes = V3(), sheetWide = { value: SHEET_BOX }, splashSays = V4(), lies = V3();
  const made = (many: number, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, order: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> => {
    const mesh = new THREE.Mesh(quads(many, seed + order), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }));
    (mesh.frustumCulled = false), (mesh.renderOrder = order), (mesh.visible = false), (mesh.matrixAutoUpdate = false), object.add(mesh);
    return mesh;
  };
  const falling = made(MOST, VERTEX, FRAGMENT, u, 6), splash = made(SPLASHES, SPLASH_VERTEX, SPLASH, own({ uSay: splashSays, uMid: lies }), 4), sheet = made(SHEETS, SHEET_VERTEX, SHEET, own({ uSay: sheetSays, uHue: sheetHue, uFar: sheetGoes, uWide: sheetWide, uMid: lies }), 5);
  const light: THREE.ShaderMaterialParameters = { uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }, bolt = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)), new THREE.ShaderMaterial({ ...light, vertexShader: BOLT_VERTEX, fragmentShader: BOLT })), glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...light, vertexShader: GLOW_VERTEX, fragmentShader: GLOW }));
  [glow, bolt].forEach((m, i) => ((m.frustumCulled = false), (m.renderOrder = 7 + i), (m.visible = false), object.add(m)));
  map.magFilter = map.minFilter = THREE.NearestFilter;

  let was: What | undefined, last = NaN, drift: [number, number, number] = [0, 0, 0], wafts: [number, number] = [0, 0], struck = -1, sky: THREE.HemisphereLight | null = null, row = -1, from: [number, number] = [0, 0], known = false, fresh = true, cell = CELL;
  const eye = new THREE.Vector3(NaN), goes = new THREE.Vector3();
  /** Goes on with the map of what lies under the sky near the eye: a few rows a frame, and the old one is seen until the new is whole. */
  const chart = (land: Land, x: number, z: number, until: number, wide: number): void => {
    if (row < 0) {
      if (known && !fresh && wide === cell && Math.abs(x - from[0]) < SLIP * cell && Math.abs(z - from[1]) < SLIP * cell) return;
      (cell = wide), (from = [Math.round(x / cell) * cell, Math.round(z / cell) * cell]), (row = 0), (fresh = false);
    }
    const half = (PATCH * cell) / 2, x0 = from[0] - half, z0 = from[1] - half, roofs = land.laid.flatMap(({ work: w, box }) => (w.kind === 'cover' && box[0] < x0 + 2 * half && box[2] > x0 && box[1] < z0 + 2 * half && box[3] > z0 ? [w] : []));
    do {
      // (how the trees stand is asked for at every fourth point each way: it is dear, and a wood goes on)
      if (!(row & 3)) for (let i = 0; i < PATCH; i += 4) woods.fill(((q) => (q[0] > 0.05 ? Math.floor(q[1]) + Math.min(q[0], 0.99) : 0))(treesOver(land, x0 + (i + 2) * cell, z0 + (row + 2) * cell)), i, i + 4);
      for (let i = 0; i < PATCH; i++) {
        const px = x0 + (i + 0.5) * cell, pz = z0 + (row + 0.5) * cell, w = waterAt(land, px, pz), y = Math.max(groundAt(land, px, pz), w?.level ?? -1e4), k = (row * PATCH + i) * 4;
        next.set([y, roofs.reduce((top, r) => (inside(r.outline, px, pz) && r.y + r.height > y ? Math.max(top, r.y + r.height) : top), -1e4), +!!w, woods[i]], k);
      }
    } while (++row < PATCH && (performance.now() < until || !known));
    if (row < PATCH) return;
    (map.image.data as Float32Array).set(next), (map.needsUpdate = true), u.uPatchAt.value.set(x0, z0, 1 / (2 * half), 0), (row = -1), (known = true);
  };
  const strike = (f: Frame): void => {
    const { land } = stage, { thunder } = f.now.state.weather, s = strokeAt(land.model.seed, thunder, f.time), p = midOf(f, new THREE.Vector3());
    bolt.visible = glow.visible = !!s;
    flash.set(s?.at[0] ?? 0, s?.at[1] ?? 0, s?.flash ?? 0, 0);
    if (!s) return;
    const far = Math.hypot(s.at[0] - p.x, s.at[1] - p.z), crisp = stage.look.water === 'toon';
    if (s.id !== struck) {
      const y = heightAt(land, ...s.at), top = Math.max(y, 0) + 1150, path = boltOf(hash2(seed, s.id, 1), [s.at[0], Math.max(y, land.model.waters.sea ? 0 : -1e4), s.at[1]], top, crisp ? 0.2 : 0.13), n = path.length / 7, position = new Float32Array(n * 12), next = new Float32Array(n * 12), way = new Float32Array(n * 12), index: number[] = [];
      for (let i = 0; i < n; i++) {
        const q = path.slice(i * 7, i * 7 + 7), a = q.slice(0, 3), b = q.slice(3, 6), on = b.map((v, k) => 2 * v - a[k]);
        [[a, b, -1], [a, b, 1], [b, on, 1], [b, on, -1]].forEach(([at, to, side], c) => (position.set(at as number[], (i * 4 + c) * 3), next.set(to as number[], (i * 4 + c) * 3), way.set([side as number, c > 1 ? 1 : 0, q[6]], (i * 4 + c) * 3)));
        index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      }
      bolt.geometry.dispose(), (bolt.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position, 3)).setAttribute('next', new THREE.BufferAttribute(next, 3)).setAttribute('way', new THREE.BufferAttribute(way, 3)).setIndex(index));
      u.uMiddle.value.set(s.at[0], top * 0.8, s.at[1]), (struck = s.id), told?.(far, far / 343);
    }
    (u.uStruck.value = s.flash), (u.uCrisp.value = +crisp);
    // (the lamps and the air are told anew each frame before this, so what is added to them lasts for one)
    const much = ((s.flash * 0.55) / f.now.light.expose) * Math.min(1, 900 / Math.max(far, 300)), add = (v: THREE.Vector3): THREE.Vector3 => v.set(v.x + much * 0.75, v.y + much * 0.82, v.z + much);
    add(u.uAbove.value), add(u.uFogColor.value), add(u.uFogGlow.value);
    if (!sky?.parent) f.scene.traverse((x) => (x as THREE.HemisphereLight).isHemisphereLight && (sky = x as THREE.HemisphereLight));
    sky?.color.setRGB(sky.color.r + much * 0.75, sky.color.g + much * 0.82, sky.color.b + much);
  };
  return {
    object, busy: () => false,
    update(f) {
      const { land, look, quality: q } = stage, { now: n } = f, w = n.state.weather, under = u.uUnder.value.z > 0.5, what: What | null = under ? 'motes' : w.falls !== 'none' && w.hard > 0.01 ? w.falls : null, crisp = look.water === 'toon', pen = look.surface === 'ink' && look.line > 0;
      // (snow that is driven is seen as streaks, and goes by in sheets)
      const driven = THREE.MathUtils.smoothstep(n.wind.speed, 7, 16), p = midOf(f, lies.value), dt = f.time - last;
      goes.copy(p).sub(eye).divideScalar(Math.max(dt, 1e-3)), (last = f.time), eye.copy(p);
      if (f.mid || !(dt > 0 && dt < 0.25) || !(goes.length() < 60)) goes.set(0, 0, 0);
      strike(f), (falling.visible = !!what), (splash.visible = sheet.visible = false);
      if (!what) return void (was = undefined);
      const g = WAYS[what], gust = n.wind.speed * gustAt(n, p.x, p.z), v: [number, number, number] = [n.wind.to[0] * gust * g.blown, -g.down, n.wind.to[1] * gust * g.blown], hard = under ? 0.7 : w.hard, steady = what !== was || !(dt >= 0 && dt < 1);
      // (how far it has all come: by the clock when it begins, and from then on a step at a time, so that a gust throws nothing about)
      drift = drift.map((d, k) => (steady ? (v[k] * f.time) % 1e4 : d + v[k] * dt)) as typeof drift, (was = what);
      const strong = Math.min(1, q.calls / 2600 + 0.06), size = crisp ? (what === 'dust' ? 1.6 : 2.6) : look.water === 'painted' ? 1.9 : 1, few = crisp ? 0.34 : look.water === 'painted' ? 0.6 : 1, all = f.mid ? pictured(f.camera) : 0, box = all || g.box * (0.75 + 0.25 * strong), wider = all ? 1 : WIDER, at = before(f, p, all, u.uMid.value).toArray();
      if (!under) chart(land, p.x, p.z, f.until, Math.max(CELL, all / (PATCH - 2 * SLIP)));
      // (an eye sees most of what falls close by, and large: a picture without perspective has nothing close by, and shows it as much larger than it is as the picture is higher than what one sees of near drops)
      const large = f.mid ? Math.max(1, 2 / f.camera.projectionMatrix.elements[5] / 14) : 1;
      for (const [x, b] of [[u.uNear.value, box], [u.uFar.value, box * wider]] as const) x.set(...(drift.map((d, k) => frac((d - at[k]) / b)) as [number, number, number]));
      (u.uBox.value = box), (u.uWider.value = wider), u.uGoes.value.set(...v), u.uEyeGoes.value.copy(goes), (u.uTurns.value = f.time % 4096), (u.uClock.value = f.time % 1024), (u.uPoint.value = tallOf(f.camera) / f.size[1]);
      u.uWay.value.set(g.size * size * large * (what === 'snow' ? 0.75 + 0.5 * hard : 1), g.long * large * (what === 'snow' ? driven : 1) * (crisp ? 1.7 : 1), g.sway, 0), u.uSay.value.set(g.form, pen && what !== 'dust' ? 2 : crisp ? 1 : 0, crisp && what !== 'dust' ? 0.9 : g.hides, +(what !== 'motes'));
      falling.geometry.instanceCount = Math.max(1, Math.round(MOST * strong * g.much * few * (0.12 + 0.88 * hard)));
      const haze = new THREE.Color(w.haze ?? '#ffffff'), hue = u.uHue.value as THREE.Vector3;
      what === 'dust' ? hue.set(haze.r, haze.g, haze.b) : what === 'ash' ? hue.set(0.5, 0.48, 0.46) : what === 'spores' ? hue.set(0.55 + haze.r, 0.85 + haze.g, 0.4 + haze.b) : what === 'motes' ? hue.copy(u.uUnderColor.value).multiplyScalar(2.2).addScalar(0.05) : what === 'snow' ? hue.set(1.5, 1.54, 1.6) : hue.set(0.95, 0.98, 1);

      if (what === 'rain' || what === 'hail') {
        (splash.visible = known), (u.uWide.value = all || SPLASH_BOX), (u.uHail.value = +(what === 'hail')), (u.uSize.value = (what === 'hail' ? 0.26 : crisp ? 0.16 : 0.075) * large), u.uAt.value.set(frac(p.x / u.uWide.value), frac(p.z / u.uWide.value)), splashSays.value.copy(u.uSay.value), (splashSays.value.z = crisp ? 0.9 : 0.6);
        splash.geometry.instanceCount = Math.max(1, Math.round(SPLASHES * strong * few * hard));
      }
      const blown = what === 'dust' ? hard : what === 'snow' ? hard * driven * 1.4 : 0;
      if (blown > 0.02) {
        // (they go by more slowly than the wind, as what rolls does)
        wafts = [0, 1].map((k) => (steady ? (v[k * 2] * 0.55 * f.time) % 1e4 : wafts[k] + v[k * 2] * 0.55 * dt)) as [number, number];
        (sheet.visible = true), (sheetWide.value = Math.max(all, SHEET_BOX)), sheetGoes.value.set(frac((wafts[0] - p.x) / sheetWide.value), 0, frac((wafts[1] - p.z) / sheetWide.value)), sheetSays.value.set(0, crisp ? 1 : 0, (crisp ? 0.5 : 0.42) * blown, 0), what === 'dust' ? sheetHue.value.set(0.84, 0.78, 0.7) : sheetHue.value.set(1.12, 1.13, 1.15);
        sheet.geometry.instanceCount = Math.max(1, Math.round(SHEETS * (0.25 + 0.75 * strong) * (crisp ? 0.4 : 1)));
      }
    },
    restyle() {
      const facet = stage.look.facet, m = falling.material;
      if (!!m.defines.FACET !== facet) (m.defines = facet ? { FACET: 1 } : {}), (m.needsUpdate = true);
    },
    changed: () => void (fresh = true),
    dispose: () => (map.dispose(), [falling, splash, sheet, bolt, glow].forEach((m) => (m.geometry.dispose(), (m.material as THREE.Material).dispose()))),
  };
}
