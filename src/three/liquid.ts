// The shaders of water and of what lies in its place: one for every still and running surface, seen from above and from
// below, and one for what falls. Where the scene that is drawn already can be had (`Mirror.take`), the bed is seen bent through
// the water and what stands by it is mirrored; else the water is laid over the scene, the thicker the deeper it is.
import * as THREE from 'three';
import type { Look } from '../look';
import type { Liquid } from '../model';
import { GUST_GLSL, TRAINS, WAVE_GLSL } from '../sky';
import { AIR_GLSL } from './air';
import { HILLS_GLSL } from './light';
import { PAINTED, REAL, THICK, TOON } from './manners';
import { AT_LAST_GLSL, SEEN_FAR_GLSL, SKY_SEEN_GLSL } from './mirror';
import { CLOUDY_GLSL, NOISE_GLSL, SNOW_GLSL, STANDS_GLSL } from './shaders';
import { SHORE_GLSL } from './shore';
import { RIPPLE, RIPPLE_GLSL } from './swell';

export { icesOf } from '../paint/water';

/** Uniforms by name that a text does not declare yet: what is shared grows, and a name said twice is an error. */
export const asked = (inside: string, names: string): string => names.split(',').map((n) => n.trim()).filter((n) => !new RegExp(`\\b${n.split(/[\s[]+/)[1]}\\b`).test(inside)).map((n) => `uniform ${n};`).join(' ');

/** What the swash and the waves that break on a shore go by, in the vertices and in the points alike: `surfOf(p, far, high)` is how many breakers lie between a place and the first, whole at each one's front. */
const SURF_GLSL = /* glsl */ `
uniform sampler2D uFoamMap; uniform float uSurf;
float surfOf(vec2 p, float far, float high) { float beat = floor(600.0 / (3.2 + 2.6 * high) + 0.5) / 600.0; return far / (1.6 + 6.5 * high) + uWaveTime * beat + textureLod(uFoamMap, p / 113.0, 1.0).b * 2.2; }
/* how far a wave has run up the beach, 0 to 1: quickly up, and slowly back */
float runUp(float surf) { float f = fract(surf); return f < 0.28 ? smoothstep(0.0, 0.28, f) : 1.0 - smoothstep(0.28, 1.0, f); }`;
/** `frozenOf`: metres of ice on water just now, as the core's `frozenAt` has it. `uIceAt` is what `icesOf` gives. */
export const FROZEN_GLSL = /* glsl */ `
uniform float uIceAt[11];
float frozenOf(float level, float deep, vec2 flow, float whose) {
  float h = clamp(level / 300.0, 0.0, 9.999), still = level > 5.0 ? max(0.0, mix(uIceAt[int(h)], uIceAt[int(h) + 1], fract(h))) : uIceAt[0];
  if (still <= 0.0) return 0.0;
  if (whose > 0.2 && whose < 0.5) return still;
  if (whose > 1.5 && whose < 2.5) return max(0.0, still - 0.08 - 0.3 * (abs(flow.x) + abs(flow.y)));
  if (whose < 0.5) return max(0.0, still * 0.75 - 0.42 - 0.25 * smoothstep(0.0, 25.0, deep));
  return max(0.0, still - 0.13 * smoothstep(0.3, 14.0, deep));
}`;
/** `raised`: how high the waves are drawn. All of them near by, and farther off only those the lattice there can bear, by one rule for every tile, so that no two part at their edge. */
export const RAISED_GLSL = /* glsl */ `
float raised(vec2 p, float calm) {
  float sum = 0.0, coarse = 2.0 * uLie.w * max(0.0, distance(p, STANDS.xz) / uLie.z - 0.5);
  for (int i = 0; i < ${TRAINS}; i++) { vec4 w = uWaves[i]; float bears = 1.0 - smoothstep(1.25, 2.5, length(w.xy) * coarse); if (bears > 0.0) sum += bears * w.w * sin(w.x * p.x + w.y * p.y - w.z * uWaveTime); }
  return sum * (1.0 - calm);
}`;
const VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute float depth; attribute vec2 flow; attribute vec3 of;
uniform vec4 uLie; uniform vec3 uSunTo;
varying vec3 vPlace, vViewPosition, vFlow; varying vec4 vOf; varying float vHigh, vCloudy;
${CLOUDY_GLSL}${STANDS_GLSL}${WAVE_GLSL}${SHORE_GLSL}${SURF_GLSL}
${FROZEN_GLSL}${RAISED_GLSL}
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);
  float lift = of.x < 0.5 ? uLie.x : of.x < 2.5 ? uLie.y : 0.0, deep = depth + lift, ice = frozenOf(worldPosition.y + lift, deep, flow, of.x), calm = ice > 0.02 ? 1.0 : calmAt(depth, of.y);
  vHigh = calm < 0.9999 ? raised(worldPosition.xz, calm) : 0.0;
#if LIQUID == 0
  // (where it is too shallow for anything to float, a hand's breadth of water runs up the beach and back)
  if (ice <= 0.02 && of.x < 1.5 && deep < 1.0) { float high = uSurf * of.y; vHigh += (0.03 + 0.1 * high) * step(0.012, high) * (runUp(surfOf(worldPosition.xz, 0.0, high)) - 0.4) * (deep > 0.0 ? exp(-deep * deep * 9.0) : 1.0); }
#endif
  worldPosition.y += lift + vHigh; vPlace = worldPosition.xyz; vFlow = vec3(flow, of.x); vOf = vec4(deep + vHigh, of.y, of.z, ice); vCloudy = cloudy(vPlace, uSunTo);
  vec4 mvPosition = viewMatrix * worldPosition; vViewPosition = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
#include <shadowmap_vertex>
#ifdef OPEN
  // (the open sea ends at the horizon and not where a camera's sight does)
${AT_LAST_GLSL}
#endif
}`;

/** What light does on water, for three.js's own round of the lamps: a glint from every little face that is turned right, and what gets in. */
export const LAMPS = /* glsl */ `
struct Face { vec3 up; float rough; };
${HILLS_GLSL}
/* how much of the sun the hills and the clouds let through here */
float sunHere = 1.0;
void glinted(const in IncidentLight l0, const in vec3 at, const in vec3 face, const in vec3 eye, const in vec3 coat, const in Face m, inout ReflectedLight sum) {
  IncidentLight lamp = l0; if (dot(lamp.direction, mat3(viewMatrix) * uSunTo) > 0.9995) lamp.color *= sunHere;
  float d = dot(m.up, lamp.direction); sum.directDiffuse += lamp.color * RECIPROCAL_PI * saturate(d); sum.indirectDiffuse += lamp.color * RECIPROCAL_PI * saturate(dot(face, lamp.direction));
  vec3 h = normalize(lamp.direction + eye); float c = max(dot(face, h), 1e-3), c2 = c * c, t = (1.0 - c2) / c2, v = max(dot(face, eye), 0.35 * sqrt(m.rough) + 0.02), f = 0.02 + 0.98 * pow(1.0 - saturate(dot(eye, h)), 5.0);
  sum.directSpecular += lamp.color * f * exp(-t / m.rough) / (4.0 * PI * m.rough * c2 * c2 * v) * smoothstep(-0.02, 0.12, d);
}
#define RE_Direct glinted`;

/** What every one of them says at its head. */
export const HEAD = /* glsl */ `
layout(location = 1) out highp vec4 ownLines;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}${NOISE_GLSL}`;
export const TAIL = /* glsl */ `
/* puts a color on the picture that hides so much of what is behind it */
void lay(vec3 color, float hides) {
  color = min(max(color, vec3(0.0)), vec3(40.0)); gl_FragColor = vec4(color, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * hides, hides); ownLines = vec4(0.5, 0.5, 0.0, 1.0);
}`;

const SHARED = /* glsl */ `
varying vec3 vPlace, vViewPosition, vFlow; varying vec4 vOf; varying float vHigh, vCloudy;
uniform vec4 uWaves[${TRAINS}], uWaveAgo[${TRAINS}], uFoam, uShadeOf, uTakes, uWakeAt, uLie; uniform float uWaveTime, uDrops, uWeed; uniform sampler2D uChop, uWake; uniform mat4 uClip; uniform vec3 uTint, uBedOf[2]; uniform vec2 uSteep;
${asked(AIR_GLSL, 'vec4 uWind, float uTime, float uRun, vec3 uAbove, vec3 uBelow, vec3 uLine, float uExpose, vec2 uWet')}
${GUST_GLSL}${RIPPLE_GLSL}${SKY_SEEN_GLSL}${SEEN_FAR_GLSL}${SHORE_GLSL}${SURF_GLSL}${SNOW_GLSL}
/* white where a picture evened out says it is, crisp near by and thin all over far off, where its pattern is finer than a point of the screen */
float laid(float pattern, float much, float wide, float soft) { float e = soft + fwidth(pattern); return mix(smoothstep(1.0 - much - e, 1.0 - much + e, pattern) * smoothstep(0.0, 0.03, much), much, smoothstep(0.02, 0.4, wide)); }
/* a picture that goes with the stream: two of it, each let go after so many seconds (a whole part of 600, where the waves' clock begins again), one coming up as the other fades */
vec4 carried(vec2 p, vec2 run, float tile, float every) { float t = uWaveTime / every, a = fract(t), b = fract(t + 0.5); return mix(texture2D(uFoamMap, (p - run * every * (a - 0.5)) / tile), texture2D(uFoamMap, (p - run * every * (b - 0.5)) / tile + 0.41), abs(a - 0.5) * 2.0); }
/* how steeply the bed falls away under a triangle of the water: metres down for each along. (The picture of how far the shore is has a point each few metres: hard by the water's edge it is the depth that tells, by this) */
float shelving(float deep, vec2 p, vec2 px, vec2 pz) { float turned = px.x * pz.y - px.y * pz.x, x = dFdx(deep), z = dFdy(deep); return min(length(vec2(x * pz.y - z * px.y, z * px.x - x * pz.x)) / max(abs(turned), 1e-9), 9.0); }
/* how much of a thread of the stream goes through a place, 0 to 1: blots summed down the stream, for a picture laid its way would shear at every bend. What is summed so comes again across the stream as often as its picture does, and white
   on it lay in even rows from bank to bank: so it is two pictures, turned against each other, and each a little aside from place to place */
float threaded(vec2 p, vec2 run, float on, float tile, int many) {
  p += (texture2D(uFoamMap, p / 117.0).rb - 0.5) * tile * 0.75; vec2 way = normalize(run) * on; mat2 turn = mat2(0.798, 0.602, -0.602, 0.798); float sum = 0.0;
  for (int i = 0; i < many; i++) { vec2 q = p + way * (float(i) - 0.5 * float(many - 1)); sum += (i & 1) == 0 ? carried(q, run, tile, 2.5).b : carried(turn * q, turn * run, tile * 1.37, 2.5).b; } return sum / float(many);
}
/* how much a river breaks: by how quickly it runs for its depth, which is how steep its bed is; and a chance of its own, so that it breaks here and not there. Where it glides it has no white, whatever the chance */
float rapidOf(float froude, float chance) { return smoothstep(0.5, 1.05, froude + 0.45 * (chance - 0.5)); }
/* pictures of slopes are taken so much softer than a point of the screen would have them: a slope that is new at every point is grain, and what is lost of it goes into the roughness */
#define SOFT 1.7
/* a picture that comes again shows as a lattice to one who sees far over it: so each place has a piece of it of its own, and one goes over into the next */
vec3 pieced(sampler2D of, vec2 p, float size, float piece, vec2 px, vec2 pz) {
  float k = textureGrad(uFoamMap, p / piece, px / piece, pz / piece).b * 9.0, i = floor(k); vec2 q = p / size, x = px / size * SOFT, z = pz / size * SOFT; mat2 turn = mat2(0.798, 0.602, -0.602, 0.798) * 0.42;
  // (it is looked up twice only where one piece goes over into the next)
  float over = smoothstep(0.3, 0.7, k - i); vec3 a = over < 1.0 ? textureGrad(of, q + sin(vec2(3.0, 7.0) * i), x, z).xyz : vec3(0.0); if (over > 0.0) a = mix(a, textureGrad(of, q + sin(vec2(3.0, 7.0) * (i + 1.0)), x, z).xyz, over);
  vec3 c = textureGrad(of, turn * q + 0.37, turn * x, turn * z).xyz;
  return vec3(a.xy * 0.72 + mat2(0.798, -0.602, 0.602, 0.798) * c.xy * 0.69, a.z * 0.72 + c.z * 0.69);
}
/* (px, pz: how p goes on from a point of the screen to the next. Told, for past a branch that not all four of a square of points take a card has no word for it) */
vec3 rippledBy(vec2 p, vec2 run, float speed, float wide, vec2 px, vec2 pz) {
  // (where a point of the screen is wider than the longest of them they are roughness and no more)
  if (wide > 0.9) return vec3(0.0);
  if (speed < 0.03) return wide < 0.012 ? rippleAt(p, px, pz) : pieced(uRipple, p, ${RIPPLE}.0, 131.0, px, pz);
  float t = uWaveTime * 0.5, a = fract(t), b = fract(t + 0.5); return mix(rippleAt(p - run * 2.0 * (a - 0.5), px, pz), rippleAt(p - run * 2.0 * (b - 0.5) + 3.7, px, pz), abs(a - 0.5) * 2.0);
}
/* the core's waves at a point, those of them that are looked at: slope, how much of it is too fine to be seen here, and how hard the crest is pinched now and was a while ago */
void waved(vec2 p, vec2 px, vec2 pz, out vec2 slope, out float lost, out vec3 pinch) {
  slope = vec2(0.0); pinch = vec3(0.0); lost = 0.0;
  for (int i = 0; i < FEW; i++) {
    vec4 w = uWaves[i], g = uWaveAgo[i]; float a = dot(w.xy, p) - w.z * uWaveTime, s = sin(a), c = cos(a), steep = w.w * length(w.xy), seen = 1.0 - smoothstep(0.5, 1.7, abs(dot(w.xy, px)) + abs(dot(w.xy, pz)));
    slope += w.xy * w.w * c * seen; pinch += steep * seen * vec3(s, s * g.x + c * g.y, s * g.z + c * g.w); lost += 0.5 * steep * steep * (1.0 - seen * seen);
  }
  slope /= max(1.0 - 0.8 * pinch.x, 0.4);
}
/* what whoever moves in the water has made of it: slope along x and z, foam, and how high it stands */
vec4 stirred(vec2 p) {
  vec2 uv = (p - uWakeAt.xy) * uWakeAt.z; if (uWakeAt.w < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  vec2 e = 1.0 / vec2(textureSize(uWake, 0)); vec4 at = textureLod(uWake, uv, 0.0);
  return vec4(vec2(textureLod(uWake, uv + vec2(e.x, 0.0), 0.0).r - textureLod(uWake, uv - vec2(e.x, 0.0), 0.0).r, textureLod(uWake, uv + vec2(0.0, e.y), 0.0).r - textureLod(uWake, uv - vec2(0.0, e.y), 0.0).r) * uWakeAt.z / (2.0 * e.x), at.b, at.r);
}
/* what of the light comes through so many metres of it, so far down: water itself takes the red first, what it carries takes more, and what floats in it veils what is behind */
vec3 leftOf(float path, float below) { return exp(-uTakes.rgb * (path + below) - uTakes.w * path - uUnderFades * below); }
/* what land far off gives to a mirror: the ground's own light, greyer, for in it are rock and shade too */
vec3 landLook() { return mix(uBelow, vec3(dot(uBelow, vec3(0.3, 0.6, 0.1))), 0.5); }
/* a hue is as bright as it can be, and brown at its brightest is orange: how dark a painter mixes the water of a bog, by how dark it is; what is blue he leaves bright */
float dimOf(vec3 hue, float blue) { float bright = dot(uTint, vec3(0.21, 0.72, 0.07)) / max(dot(hue, vec3(0.21, 0.72, 0.07)), 0.1); return mix(clamp(0.16 + 1.7 * bright, 0.2, 1.0), 1.0, blue); }
/* the bed as one would guess it where the scene is not to be had: pale near the shore and darker below */
vec3 bedAt(float deep) { return mix(uBedOf[0], uBedOf[1], smoothstep(1.0, 9.0, deep)); }
/* duckweed: rafts of it on what stands still, thick by the banks; how much lies there, and how light it is */
vec2 weeded(vec2 p, float deep, float still, float wide) {
  if (uWeed * still < 0.01) return vec2(0.0);
  float raft = texture2D(uFoamMap, p / 71.0).b * 0.55 + texture2D(uFoamMap, p / 23.0 + 0.3).b * 0.3 + texture2D(uFoamMap, p / 5.1).b * 0.15 + 0.22 * smoothstep(0.9, 0.1, deep), over = 1.02 - 0.42 * uWeed * still, leaves = texture2D(uFoamMap, p / 0.62).g;
  return vec2(mix(smoothstep(over - 0.02, over + 0.10, raft) * smoothstep(0.12, 0.3, leaves + smoothstep(over, over + 0.2, raft)), smoothstep(over - 0.02, over + 0.06, raft) * 0.94, smoothstep(0.006, 0.03, wide)), 0.75 + 0.5 * mix(leaves, 0.5, smoothstep(0.004, 0.02, wide)) * (0.72 + 0.56 * texture2D(uFoamMap, p / 7.7).b));
}
/* rings where drops fall: a cell of them, each with its own beat */
vec2 ringed(vec2 p, float hard) {
  vec2 sum = vec2(0.0);
  for (int q = 0; q < 2; q++) {
    vec2 at = p * (q == 0 ? 2.7 : 3.9) + float(q) * 7.3, c = floor(at); vec3 h = vec3(dice3(vec3(c, 1.0)), dice3(vec3(c, 2.0)), dice3(vec3(c, 3.0))); float t = uWaveTime * (1.4 + float(q) * 0.3) + h.z, n = floor(t), f = t - n;
    if (dice3(vec3(c, n)) > hard) continue;
    vec2 d = at - c - 0.3 - 0.4 * vec2(h.x, h.y); float r = length(d), k = (r - f * 0.42) * 34.0; sum += d / max(r, 1e-3) * sin(k) * exp(-k * k * 0.06) * (1.0 - f) * smoothstep(0.5, 0.4, r);
  }
  return sum;
}`;

/** The same for another renderer: what stands at the corners, and what a point needs before its light and for it. */
export const LIQUID_GLSL = { vertex: VERTEX, shared: SHARED, lamps: LAMPS };

export interface LiquidOptions {
  look: Look;
  of: Liquid;
  /** Past the place's edge, out to the horizon. */
  open?: boolean;
  /** How many of the core's trains of waves a point of the screen reckons with, and from how far off it takes a picture of them. */
  few: number;
  nigh: number;
  /** How drawn out what a point of the screen covers may be before the pictures of ripples blur: their anisotropy. */
  sharp: number;
  /** Places of the sky that rough water is looked at for; steps in which a ray looks for land that it would show (0: only the sky is mirrored), and those in which it looks for what stands by in the picture (0: none of it is). */
  skies: number;
  reaches: number;
  steps: number;
  /** Whether what stands in the water is white round its foot, where the scene is to be had. */
  rounds: boolean;
  /** Whether the scene that is drawn already is ever to be had. */
  sees: boolean;
}
const MANNERS = { real: 0, painted: 1, toon: 2 };
export function liquidMaterial(uniforms: Record<string, THREE.IUniform>, o: LiquidOptions): THREE.ShaderMaterial {
  const { look } = o, thick = o.of === 'lava' || o.of === 'tar', m = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights) }, lights: true, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: true,
    defines: {
      LIQUID: o.of === 'lava' ? 1 : o.of === 'tar' ? 2 : 0, MANNER: MANNERS[look.water], ...(o.open ? { OPEN: 1 } : {}), FEW: o.few, NIGH: o.nigh.toFixed(1), SHARP: o.sharp.toFixed(1), SKIES: o.skies, ...(o.reaches ? { REACHES: o.reaches, REACH: Math.pow(1400, 1 / o.reaches).toFixed(3) } : {}), ...(o.rounds ? { ROUNDS: 1 } : {}), ...(o.sees ? {} : { BLIND: 1 }), ...(o.steps ? { STEPS: o.steps, STEP: Math.pow(2000, 1 / o.steps).toFixed(3) } : {}),
      ...(look.facet ? { FACET: 1 } : {}), ...(look.surface === 'ink' && look.line > 0 ? { PEN: look.line.toFixed(2) } : {}),
    },
    vertexShader: VERTEX, fragmentShader: HEAD + SHARED + LAMPS + TAIL + (thick ? THICK : { real: REAL, painted: PAINTED, toon: TOON }[look.water]),
  });
  Object.assign(m.uniforms, uniforms);
  // (far off a camera's numbers for depth are metres apart, and the bed would come through)
  if (o.open) (m.polygonOffset = true), (m.polygonOffsetFactor = 0), (m.polygonOffsetUnits = -2);
  return m;
}
