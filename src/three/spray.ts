// Water that falls: the sheet between a lip and its pool, which goes down as anything does that is let go, faster and thinner
// and whiter; and at its foot what it throws up, drops and mist. Both go by the waves' clock, so two machines see the same.
import * as THREE from 'three';
import type { Land } from '../land';
import type { Look } from '../look';
import type { Buffers } from '../mesh/types';
import type { Liquid } from '../model';
import { stream } from '../rng';
import { AIR_GLSL } from './air';
import { asked, HEAD, LAMPS, TAIL } from './liquid';
import { GLOWING_GLSL } from './manners';
import { SEEN_FAR_GLSL } from './mirror';
import { NOISE_GLSL } from './shaders';
import { footsOf } from './sheets';

const MANNERS = { real: 0, painted: 1, toon: 2 };
const VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec4 fell; uniform vec4 uLie; varying vec3 vPlace, vViewPosition, vOut; varying vec2 vOn; varying vec4 vFell;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); worldPosition.y += uLie.y; vec3 transformedNormal = normalMatrix * normal; vPlace = worldPosition.xyz; vOut = normal; vOn = uv; vFell = fell;
  vec4 mvPosition = viewMatrix * worldPosition; vViewPosition = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
#include <shadowmap_vertex>
}`;
/** `fell`: metres under the lip and over the foot, how fast it left the lip, and how far across it is, -1 to 1. */
const SHEET = /* glsl */ `
varying vec3 vPlace, vViewPosition, vOut; varying vec2 vOn; varying vec4 vFell;
uniform float uWaveTime; uniform sampler2D uFoamMap; uniform vec3 uTint; ${asked(AIR_GLSL, 'vec3 uAbove, vec3 uBelow, vec3 uLine, float uExpose')}
${GLOWING_GLSL}
void main() {
#include <logdepthbuf_fragment>
  // what left the lip at one moment stays one row all the way down, so the picture is drawn out as the water is
  float under = max(vFell.x, 0.0), quick = sqrt(vFell.z * vFell.z + 19.62 * under), t = (quick - vFell.z) / 9.81, born = uWaveTime - t, side = abs(vFell.w), far = length(vViewPosition), wide = 0.6 * length(vec2(dFdx(vOn.x), dFdy(vOn.x)));
#if LIQUID > 0
  born = uWaveTime / 15.0 - vOn.y * 0.12; t = vOn.y * 0.25;
#endif
  float sway = (texture2D(uFoamMap, vec2(vOn.x / 23.0, born * 0.05)).b - 0.5) * 1.2 * min(t, 1.0); vec2 x = vec2(vOn.x + sway, born);
  #if MANNER == 2
  x.y *= 0.4;
#endif
  vec4 broad = texture2D(uFoamMap, x * vec2(1.0 / 5.3, 1.8)), thin = texture2D(uFoamMap, x * vec2(1.0 / 2.1, 3.0) + 0.37), clump = texture2D(uFoamMap, x * vec2(1.0 / 8.0, 1.2) + 0.11);
  float thread = broad.a * 0.55 + thin.a * 0.45, blot = clump.b * 0.6 + broad.b * 0.4, body = 0.58 * thread + 0.42 * blot;
  // it holds together at the lip and comes apart as it falls, first along its sides
  float gone = 0.47 * smoothstep(0.2, 1.6, t) + 0.5 * smoothstep(0.6, 1.02, side) * smoothstep(0.0, 0.5, t) + 0.25 * smoothstep(0.93, 1.0, side) - 0.22 * smoothstep(1.4, 0.0, vFell.y), white = smoothstep(0.02, 0.42, t + 0.25 * (thread - 0.5));
#if MANNER == 2
  gone *= 0.72; float e = 0.015 + fwidth(body); float hides = smoothstep(gone - e, gone + e, body); if (hides < 0.02) discard;
#else
  float e = 0.13 + 0.10 * t + fwidth(body); float hides = smoothstep(gone - e, gone + e, body); if (hides < 0.004) discard;
#endif
  vec3 eye = normalize(cameraPosition - vPlace), n = normalize(vOut); if (dot(n, eye) < 0.0) n = -n; vec3 across = normalize(cross(vOut, vec3(0.0, 1.0, 0.001)));
  n = normalize(n + across * (dFdx(thread) * dFdx(vOn.x) + dFdy(thread) * dFdy(vOn.x)) / max(dFdx(vOn.x) * dFdx(vOn.x) + dFdy(vOn.x) * dFdy(vOn.x), 1e-7) * -0.12);
  vec3 geometryUp = normalize(viewMatrix[1].xyz), normal = normalize(mat3(viewMatrix) * n); Face material = Face(geometryUp, 0.05); ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  sunHere = hillsLit(vPlace) * cloudy(vPlace, uSunTo);
#include <lights_fragment_begin>
  // (it is white as snow is: light gets through it, and much of it to the side that is turned away)
  vec3 light = reflectedLight.directDiffuse * 0.55 + reflectedLight.indirectDiffuse * 0.45 + 0.62 * uAbove + 0.3 * uBelow, hue = uTint / max(max(uTint.r, uTint.g), max(uTint.b, 1e-3)), color;
#if LIQUID == 1
  color = glowing(0.35 + 0.6 * body) * 1.4 / uExpose + vec3(0.02) * light; hides = 1.0;
#elif LIQUID == 2
  color = uTint * 0.3 * light + reflectedLight.directSpecular; hides = 1.0;
#elif MANNER == 2
  float te = 0.01 + fwidth(thread); vec3 deep = mix(hue, vec3(0.45, 0.85, 1.0), 0.45) * 0.82; color = mix(deep, vec3(1.0), 0.5 * smoothstep(0.40 - te, 0.40 + te, thread) * smoothstep(0.0, 0.1, white) + 0.5 * smoothstep(0.62 - te, 0.62 + te, thread + 0.25 * white - 0.1)) * light; hides *= 0.97;
#ifdef PEN
  float ink = smoothstep(0.03, 0.0, abs(thread - 0.3) - fwidth(thread) * 0.6) * step(0.05, t) * smoothstep(0.35, 0.1, wide); color = mix(color, uLine, ink * 0.7);
#endif
#else
  vec3 froth = light * vec3(0.86, 0.91, 0.94) * (0.72 + 0.42 * smoothstep(0.25, 0.8, thread)), glass = mix(uTint, hue * 0.35, 0.35) * light + (uAbove * 0.25 + reflectedLight.directSpecular) * (0.3 + 0.7 * pow(1.0 - saturate(dot(n, eye)), 3.0));
#if MANNER == 1
  froth = light * mix(mix(hue, vec3(0.6, 0.86, 1.0), 0.6) * 0.8, vec3(0.98), smoothstep(0.3, 0.55, thread + 0.2 * broad.g));
#endif
  color = mix(glass, froth, white); hides *= mix(0.55, 0.94, white);
#endif
  lay(throughAir(color, vPlace), hides);
}`;
/** Puffs of mist and flung drops, all of one mesh: each has its own time round, and is always the same one again. `foot`: where it is, and how wide the fall; `throws`: how high, the way it runs, and a number of its own. */
const MIST_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 foot, throws; attribute vec2 kind; uniform vec4 uLie, uWind; uniform float uWaveTime; varying vec3 vPlace; varying vec2 vUv; varying vec4 vPuff;
${NOISE_GLSL}
void main() {
  float s = throws.w, drops = kind.y, every = floor(600.0 / mix(3.2 + 2.4 * sqrt(throws.x) * 0.5, 0.75 + 0.1 * sqrt(throws.x), drops) + 0.5) / 600.0, turn = uWaveTime * every + s, n = floor(turn), f = turn - n; vec3 h = vec3(dice3(vec3(s * 97.0, mod(n, 512.0), 1.0)), dice3(vec3(s * 97.0, mod(n, 512.0), 2.0)), dice3(vec3(s * 97.0, mod(n, 512.0), 3.0)));
  vec2 way = throws.yz, side = vec2(-way.y, way.x); float strong = min(sqrt(throws.x), 6.0), age = f / every; vec3 at = vec3(foot.x, foot.y + uLie.y, foot.z); at.xz += side * (h.x * 2.0 - 1.0) * foot.w * 0.55 + way * (h.y - 0.35) * (0.6 + 0.25 * strong);
  float size, there; vec2 q = position.xy;
  if (drops < 0.5) {
    size = (0.35 + 0.32 * strong) * (0.45 + 1.15 * sqrt(f)) * (0.7 + 0.6 * h.z); at += vec3(way.x, 0.0, way.y) * age * (0.25 + 0.16 * strong) + vec3(uWind.x, 0.0, uWind.y) * uWind.z * 0.16 * age * f; at.y += (0.22 + 0.42 * strong) * sqrt(f) * (0.6 + 0.8 * h.z) + size * 0.25; there = smoothstep(0.0, 0.12, f) * (1.0 - f) * (1.0 - f) * min(1.0, 0.18 + 0.11 * strong);
    float a = h.y * 6.28 + (h.x - 0.5) * f * 1.5; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  } else {
    vec3 v = vec3(way.x, 0.0, way.y) * (0.3 + 0.5 * h.y) * strong + vec3(side.x, 0.0, side.y) * (h.x - 0.5) * 1.1 * strong; v.y = (0.9 + 1.1 * h.z) * strong * 0.62; at += v * age; at.y += 0.05 - 4.905 * age * age; size = 0.018 + 0.014 * h.y; there = step(foot.y + uLie.y - 0.05, at.y) * 0.75;
    // (never less than a point can show; it is fainter instead)
    float least = distance(at, cameraPosition) * 0.0011, fat = max(size, least); there *= size * size / (fat * fat); size = fat; vec3 now = mat3(viewMatrix) * (v - vec3(0.0, 9.81 * age, 0.0)); float drawn = 1.0 + min(length(now.xy) * 0.35, 3.0); vec2 d = normalize(now.xy + 1e-4); q = d * q.y * drawn + vec2(-d.y, d.x) * q.x;
  }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); mvPosition.xy += q * size * (there > 0.002 ? 1.0 : 0.0); vPlace = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz; vUv = position.xy; vPuff = vec4(there, size, foot.y + uLie.y, drops + h.z * 0.9);
  gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`;
const MIST = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vPlace; varying vec2 vUv; varying vec4 vPuff; uniform sampler2D uFoamMap;
${AIR_GLSL}${SEEN_FAR_GLSL}${asked(AIR_GLSL, 'vec3 uAbove, vec3 uBelow')}
void main() {
#include <logdepthbuf_fragment>
  float r = length(vUv), kind = fract(vPuff.w) / 0.9, hides = vPuff.x; bool drop = vPuff.w >= 1.0; vec3 light = uSun * 0.42 + uAbove * 0.95 + uBelow * 0.2;
  if (drop) hides *= smoothstep(1.0, 0.5, r);
  else {
    vec4 puff = texture2D(uFoamMap, vUv * 0.21 + kind * 7.0); float whole = smoothstep(1.0, 0.15, r + (puff.b - 0.5) * 0.7);
#if MANNER == 2
    float e = fwidth(whole) + 0.01; hides = smoothstep(0.35 - e, 0.35 + e, whole) * smoothstep(0.02, 0.2, vPuff.x) * 0.8;
#else
    hides *= whole * (0.55 + 0.6 * puff.b);
#endif
    // it comes out of the water and goes in behind things without an edge
    hides *= smoothstep(0.0, 0.45, (vPlace.y - vPuff.z) / vPuff.y);
    if (uSeen.z > 0.5) hides *= smoothstep(0.0, 0.7, (seenFar(gl_FragCoord.xy * uSeen.xy) - 1.0 / gl_FragCoord.w) / vPuff.y);
    hides *= smoothstep(0.4, 1.6, distance(vPlace, cameraPosition) / vPuff.y);
  }
  if (hides < 0.003) discard;
  vec3 color = throughAir(light * vec3(0.90, 0.94, 0.97), vPlace); gl_FragColor = vec4(color, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * hides, hides);
}`;

/** The two materials a fall wants: its sheet's, and that of the mist and the drops at its foot. */
export function fallMaterials(uniforms: Record<string, THREE.IUniform>, look: Look, of: Liquid): { sheet: THREE.ShaderMaterial; mist: THREE.ShaderMaterial } {
  const defines = { LIQUID: of === 'lava' ? 1 : of === 'tar' ? 2 : 0, MANNER: MANNERS[look.water], ...(look.surface === 'ink' && look.line > 0 ? { PEN: 1 } : {}) }, both = { side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: false, defines };
  const sheet = new THREE.ShaderMaterial({ ...both, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights) }, lights: true, vertexShader: VERTEX, fragmentShader: HEAD + LAMPS + TAIL + SHEET }), mist = new THREE.ShaderMaterial({ ...both, uniforms: { ...uniforms }, vertexShader: MIST_VERTEX, fragmentShader: MIST });
  Object.assign(sheet.uniforms, uniforms);
  return { sheet, mist };
}
/** The sheets of a tile, as the core makes them, with how far each point has fallen. */
export function sheetOfFall(land: Land, b: Buffers): THREE.BufferGeometry {
  const n = b.position.length / 3, fell = new Float32Array(n * 4), feet = footsOf(land), { uv, position: p } = b;
  // (its points come fall by fall, and in each a line at a time from the lip down, from one side to the other)
  for (let from = 0; from < n; ) {
    let to = from + 1;
    while (to < n && (uv[to * 2] || uv[to * 2 + 1])) to++;
    const half = uv[to * 2 - 2] / 2 || 1, top = p[from * 3 + 1], quick = Math.hypot(b.flow![from * 2], b.flow![from * 2 + 1]), off = (f: (typeof feet)[number]): number => Math.abs(f.top - top) + Math.hypot(f.lip[0] - p[from * 3], f.lip[1] - p[from * 3 + 2]), foot = feet.reduce((a, c) => (off(c) < off(a) ? c : a)).y;
    for (let k = from; k < to; k++) fell.set([top - p[k * 3 + 1], p[k * 3 + 1] - foot, quick, uv[k * 2] / half - 1], k * 4);
    from = to;
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(b.position, 3)).setAttribute('normal', new THREE.BufferAttribute(b.normal, 3)).setAttribute('uv', new THREE.BufferAttribute(b.uv, 2)).setAttribute('fell', new THREE.BufferAttribute(fell, 4)).setIndex(new THREE.BufferAttribute(b.index!, 1));
  g.computeBoundingSphere();
  return g;
}
/** What all the falls of a place throw up: so many puffs and drops for one of ordinary size, more for a great one. Null where nothing falls. */
export function mistOf(land: Land, many: number): THREE.InstancedBufferGeometry | null {
  const feet = footsOf(land);
  if (!feet.length || many <= 0) return null;
  const r = stream(land.model.seed, 'mist'), foot: number[] = [], throws: number[] = [], kind: number[] = [];
  for (const f of feet) {
    const n = Math.min(many * 3, Math.ceil((many * Math.sqrt(f.half * (f.top - f.y))) / 3));
    for (let i = 0; i < n * 4; i++) foot.push(f.x, f.y, f.z, f.half), throws.push(f.top - f.y, f.way[0], f.way[1], r()), kind.push(i, i < n ? 0 : 1);
  }
  const g = new THREE.InstancedBufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)).setIndex([0, 1, 2, 0, 2, 3]) as THREE.InstancedBufferGeometry;
  g.setAttribute('foot', new THREE.InstancedBufferAttribute(Float32Array.from(foot), 4)).setAttribute('throws', new THREE.InstancedBufferAttribute(Float32Array.from(throws), 4)).setAttribute('kind', new THREE.InstancedBufferAttribute(Float32Array.from(kind), 2));
  (g.instanceCount = kind.length / 2), (g.boundingSphere = new THREE.Box3().setFromPoints(feet.map((f) => new THREE.Vector3(f.x, f.y, f.z))).getBoundingSphere(new THREE.Sphere())), (g.boundingSphere.radius += 40);
  return g;
}
