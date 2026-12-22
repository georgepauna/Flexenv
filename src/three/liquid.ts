// The shaders of water and of what lies in its place: one for every still and running surface, seen from above and from
// below, and one for what falls. Where the scene that is drawn already can be had (`Mirror.take`), the bed is seen bent through
// the water and what stands by it is mirrored; else the water is laid over the scene, the thicker the deeper it is.
import * as THREE from 'three';
import type { Look } from '../look';
import type { Liquid, Model } from '../model';
import { GUST_GLSL, TRAINS, WAVE_GLSL, type Now } from '../sky';
import { iceOn } from '../sky/year';
import { AIR_GLSL } from './air';
import { HILLS_GLSL } from './light';
import { PAINTED, REAL, THICK, TOON } from './manners';
import { AT_LAST_GLSL, SEEN_FAR_GLSL, SKY_SEEN_GLSL } from './mirror';
import { CLOUDY_GLSL, NOISE_GLSL, SNOW_GLSL } from './shaders';
import { SHORE_GLSL } from './shore';
import { RIPPLE, RIPPLE_GLSL } from './swell';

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
  float sum = 0.0, coarse = 2.0 * uLie.w * max(0.0, distance(p, cameraPosition.xz) / uLie.z - 0.5);
  for (int i = 0; i < ${TRAINS}; i++) { vec4 w = uWaves[i]; float bears = 1.0 - smoothstep(1.25, 2.5, length(w.xy) * coarse); if (bears > 0.0) sum += bears * w.w * sin(w.x * p.x + w.y * p.y - w.z * uWaveTime); }
  return sum * (1.0 - calm);
}`;
/** Ice on still water by its height over the sea, a number to each 300 m of it. */
export function icesOf(model: Model, { state, lying }: Now, out: Float32Array): void {
  const day = state.day + state.hour / 24, first = state.ice === undefined ? lying.frozen : iceOn(model, day, 0);
  for (let i = 0; i < out.length; i++) out[i] = model.waters.of !== 'water' ? 0 : i ? lying.frozen + iceOn(model, day, i * 300) - first : lying.frozen;
}

const VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute float depth; attribute vec2 flow; attribute vec3 of;
uniform vec4 uLie;
varying vec3 vPlace, vViewPosition, vFlow; varying vec4 vOf; varying float vHigh;
${WAVE_GLSL}${SHORE_GLSL}${SURF_GLSL}
${FROZEN_GLSL}${RAISED_GLSL}
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);
  float lift = of.x < 0.5 ? uLie.x : of.x < 2.5 ? uLie.y : 0.0, deep = depth + lift, ice = frozenOf(worldPosition.y + lift, deep, flow, of.x), calm = ice > 0.02 ? 1.0 : calmAt(depth, of.y);
  vHigh = calm < 0.9999 ? raised(worldPosition.xz, calm) : 0.0;
#if LIQUID == 0
  // (where it is too shallow for anything to float, a hand's breadth of water runs up the beach and back)
  if (ice <= 0.02 && of.x < 1.5 && deep < 1.0) { float high = uSurf * of.y; vHigh += (0.03 + 0.1 * high) * step(0.012, high) * (runUp(surfOf(worldPosition.xz, 0.0, high)) - 0.4) * (deep > 0.0 ? exp(-deep * deep * 9.0) : 1.0); }
#endif
  worldPosition.y += lift + vHigh; vPlace = worldPosition.xyz; vFlow = vec3(flow, of.x); vOf = vec4(deep + vHigh, of.y, of.z, ice);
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
${HILLS_GLSL}${CLOUDY_GLSL}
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
varying vec3 vPlace, vViewPosition, vFlow; varying vec4 vOf; varying float vHigh;
uniform vec4 uWaves[${TRAINS}], uWaveAgo[${TRAINS}], uFoam, uShadeOf; uniform float uWaveTime; uniform sampler2D uSeenColor; uniform mat4 uClip; uniform vec3 uTint; uniform float uDrops;
${asked(AIR_GLSL, 'vec4 uWind, float uTime, float uRun, vec3 uAbove, vec3 uBelow, vec3 uLine, float uExpose, vec2 uWet')}
${GUST_GLSL}${RIPPLE_GLSL}${SKY_SEEN_GLSL}${SEEN_FAR_GLSL}${SHORE_GLSL}${SURF_GLSL}${SNOW_GLSL}
/* white where a picture evened out says it is, crisp near by and thin all over far off, where its pattern is finer than a point of the screen */
float laid(float pattern, float much, float wide, float soft) { float e = soft + fwidth(pattern); return mix(smoothstep(1.0 - much - e, 1.0 - much + e, pattern) * smoothstep(0.0, 0.03, much), much, smoothstep(0.02, 0.4, wide)); }
/* a picture that goes with the stream: two of it, each let go after so many seconds (a whole part of 600, where the waves' clock begins again), one coming up as the other fades */
vec4 carried(vec2 p, vec2 run, float tile, float every) { float t = uWaveTime / every, a = fract(t), b = fract(t + 0.5); return mix(texture2D(uFoamMap, (p - run * every * (a - 0.5)) / tile), texture2D(uFoamMap, (p - run * every * (b - 0.5)) / tile + 0.41), abs(a - 0.5) * 2.0); }
vec3 rippledBy(vec2 p, vec2 run, float speed) {
  if (speed < 0.03) {
    // (seen from above a picture that comes again shows as a lattice: so each place has a piece of it of its own, and one goes over into the next)
    float k = texture2D(uFoamMap, p / 131.0).b * 9.0, i = floor(k); vec2 q = p / ${RIPPLE}.0, x = dFdx(q), z = dFdy(q); if (dot(x, x) + dot(z, z) < 1e-5) return rippleAt(p);
    mat2 turn = mat2(0.798, 0.602, -0.602, 0.798) * 0.42; vec3 a = textureGrad(uRipple, q + sin(vec2(3.0, 7.0) * i), x, z).xyz, b = textureGrad(uRipple, q + sin(vec2(3.0, 7.0) * (i + 1.0)), x, z).xyz, c = textureGrad(uRipple, turn * q + 0.37, turn * x, turn * z).xyz;
    a = mix(a, b, smoothstep(0.25, 0.75, k - i)); return vec3(a.xy * 0.72 + mat2(0.798, -0.602, 0.602, 0.798) * c.xy * 0.69, a.z * 0.72 + c.z * 0.69);
  }
  float t = uWaveTime * 0.5, a = fract(t), b = fract(t + 0.5); return mix(rippleAt(p - run * 2.0 * (a - 0.5)), rippleAt(p - run * 2.0 * (b - 0.5) + 3.7), abs(a - 0.5) * 2.0);
}
/* the core's waves at a point: slope, how much of it is too fine to be seen here, how high it stands, and how hard the crest is pinched now and was a while ago */
void waved(vec2 p, vec2 px, vec2 pz, out vec2 slope, out float lost, out float all, out vec3 pinch) {
  slope = vec2(0.0); pinch = vec3(0.0); lost = all = 0.0;
  for (int i = 0; i < ${TRAINS}; i++) {
    vec4 w = uWaves[i], g = uWaveAgo[i]; float a = dot(w.xy, p) - w.z * uWaveTime, s = sin(a), c = cos(a), steep = w.w * length(w.xy), seen = 1.0 - smoothstep(0.5, 1.7, abs(dot(w.xy, px)) + abs(dot(w.xy, pz)));
    slope += w.xy * w.w * c * seen; pinch += steep * seen * vec3(s, s * g.x + c * g.y, s * g.z + c * g.w); all += 0.5 * steep * steep; lost += 0.5 * steep * steep * (1.0 - seen * seen);
  }
  slope /= max(1.0 - 0.8 * pinch.x, 0.4);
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

export interface LiquidOptions {
  look: Look;
  of: Liquid;
  /** Past the place's edge, out to the horizon. */
  open?: boolean;
  /** Steps in which a ray looks for land that it would show. 0: only the sky is mirrored. */
  reaches: number;
}
const MANNERS = { real: 0, painted: 1, toon: 2 };
export function liquidMaterial(uniforms: Record<string, THREE.IUniform>, o: LiquidOptions): THREE.ShaderMaterial {
  const { look } = o, thick = o.of === 'lava' || o.of === 'tar', m = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights) }, lights: true, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: true,
    defines: {
      LIQUID: o.of === 'lava' ? 1 : o.of === 'tar' ? 2 : 0, MANNER: MANNERS[look.water], ...(o.open ? { OPEN: 1 } : {}), ...(o.reaches ? { REACHES: o.reaches, REACH: Math.pow(1400, 1 / o.reaches).toFixed(3) } : {}),
      ...(look.facet ? { FACET: 1 } : {}), ...(look.surface === 'ink' && look.line > 0 ? { PEN: look.line.toFixed(2) } : {}),
    },
    vertexShader: VERTEX, fragmentShader: HEAD + SHARED + LAMPS + TAIL + (thick ? THICK : { real: REAL, painted: PAINTED, toon: TOON }[look.water]),
  });
  Object.assign(m.uniforms, uniforms);
  // (far off a camera's numbers for depth are metres apart, and the bed would come through)
  if (o.open) (m.polygonOffset = true), (m.polygonOffsetFactor = 0), (m.polygonOffsetUnits = -2);
  return m;
}
