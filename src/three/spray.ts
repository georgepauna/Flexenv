// Water that falls: from a lip that parts it to its pool it goes down as anything does that is let go, faster and thinner and
// whiter, in sheets one before the other, each in strands of its own; it wets the rock beside it; and at its foot is what it throws
// up, drops and a plume of mist. All of it goes by the waves' clock, so two machines see the same.
import * as THREE from 'three';
import type { Land } from '../land';
import type { Look } from '../look';
import type { Buffers } from '../mesh/types';
import type { Liquid } from '../model';
import { noise2 } from '../noise';
import { hash, hash2, roll2, stream } from '../rng';
import { AIR_GLSL } from './air';
import { asked, HEAD, LAMPS, TAIL } from './liquid';
import { GLOWING_GLSL } from './manners';
import { SEEN_FAR_GLSL } from './mirror';
import { NOISE_GLSL } from './shaders';
import { footsOf } from '../mesh/sheets';

const MANNERS = { real: 0, painted: 1, toon: 2 };
const VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec4 fell; attribute vec3 ply; uniform vec4 uLie; varying vec3 vPlace, vViewPosition, vOut, vPly; varying vec2 vOn; varying vec4 vFell;
void main() {
  // (its last row goes on under the pool, which falls away from it)
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); worldPosition.y += uLie.y - 0.9 * smoothstep(0.1, 0.0, fell.y); vec3 transformedNormal = normalMatrix * normal; vPlace = worldPosition.xyz; vOut = normal; vOn = uv; vFell = fell; vPly = ply;
  vec4 mvPosition = viewMatrix * worldPosition; vViewPosition = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
#include <shadowmap_vertex>
}`;
/** `fell`: metres under the lip and over the foot, how fast it left the lip, and how far across it is, -1 to 1. `ply`: which sheet it is, 0 at the rock to 2 before the rest, a number of the fall's own, and how high the whole fall is. */
const SHEET = /* glsl */ `
varying vec3 vPlace, vViewPosition, vOut, vPly; varying vec2 vOn; varying vec4 vFell;
uniform float uWaveTime; uniform sampler2D uFoamMap; uniform vec3 uTint; ${asked(AIR_GLSL, 'vec3 uAbove, vec3 uBelow, vec3 uLine, float uExpose')}
${GLOWING_GLSL}
void main() {
#include <logdepthbuf_fragment>
  // what left the lip at one moment stays one row all the way down, so the picture is drawn out as the water is
  float under = max(vFell.x, 0.0), quick = sqrt(vFell.z * vFell.z + 19.62 * under), t = (quick - vFell.z) / 9.81, born = uWaveTime - t, side = abs(vFell.w), wide = 0.6 * length(vec2(dFdx(vOn.x), dFdy(vOn.x))), ply = vPly.x, own = vPly.y + ply * 0.37, great = smoothstep(1.5, 6.0, vPly.z);
#if LIQUID > 0
  born = uWaveTime / 15.0 - vOn.y * 0.12; t = vOn.y * 0.25;
#endif
  float sway = (texture2D(uFoamMap, vec2(vOn.x / 23.0 + own, born * 0.05)).b - 0.5) * 1.6 * min(t, 1.2); vec2 x = vec2(vOn.x + sway + own * 29.0, born + own * 7.0);
#if MANNER == 2
  x.y *= 0.4;
#endif
  vec4 broad = texture2D(uFoamMap, x * vec2(1.0 / 5.3, 1.3)), thin = texture2D(uFoamMap, x * vec2(1.0 / 2.1, 2.2) + 0.37), clump = texture2D(uFoamMap, x * vec2(1.0 / 9.0, 0.85) + 0.11);
  float thread = broad.a * 0.55 + thin.a * 0.45, blot = clump.b * 0.65 + broad.b * 0.35, body = mix(0.62 * thread + 0.38 * blot, 0.40 * thread + 0.60 * blot, ply * 0.5);
  // the brow is broken: stones part the water at the lip, and where they do it hangs in strands from there on
  float brow = texture2D(uFoamMap, vec2(vOn.x / 21.0 + vPly.y, 0.13)).b * 0.62 + texture2D(uFoamMap, vec2(vOn.x / 6.1 + vPly.y, 0.57)).b * 0.38, parts = smoothstep(0.52, 0.70, brow + 0.10 * (thread - 0.5)) * great * smoothstep(0.02, 0.22, t) * (1.0 - 0.45 * smoothstep(0.8, 2.4, t));
  // it holds together at the lip and comes apart as it falls, first along its sides
  float worn = 0.5 * smoothstep(0.6, 1.02, side) * smoothstep(0.0, 0.5, t) + 0.25 * smoothstep(0.93, 1.0, side) - 0.22 * smoothstep(1.4, 0.0, vFell.y);
  float gone = worn + (ply < 0.5 ? 0.10 + 0.16 * smoothstep(0.3, 1.8, t) + 0.55 * parts : ply < 1.5 ? 0.42 * smoothstep(0.15, 1.3, t) + 0.8 * parts : mix(0.86, 0.52, smoothstep(0.2, 1.5, t)) + 0.3 * parts), white = smoothstep(0.06, 0.62, t + 0.4 * (thread - 0.5) + 0.12 * ply);
#if MANNER == 2
  gone *= 0.86; float e = 0.015 + fwidth(body); float hides = smoothstep(gone - e, gone + e, body); if (hides < 0.02) discard;
#else
  float e = 0.09 + 0.10 * t + fwidth(body); float hides = smoothstep(gone - e, gone + e, body); if (hides < 0.004) discard;
#endif
  vec3 eye = normalize(cameraPosition - vPlace), n = normalize(vOut); if (dot(n, eye) < 0.0) n = -n; vec3 across = normalize(cross(vOut, vec3(0.0, 1.0, 0.001)));
  n = normalize(n + across * (dFdx(body) * dFdx(vOn.x) + dFdy(body) * dFdy(vOn.x)) / max(dFdx(vOn.x) * dFdx(vOn.x) + dFdy(vOn.x) * dFdy(vOn.x), 1e-7) * -0.3);
  vec3 geometryUp = normalize(viewMatrix[1].xyz), normal = normalize(mat3(viewMatrix) * n); Face material = Face(geometryUp, 0.05); ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  sunHere = hillsLit(vPlace) * cloudy(vPlace, uSunTo);
#include <lights_fragment_begin>
  // (it is white as snow is: light gets through it, and much of it to the side that is turned away)
  vec3 light = reflectedLight.directDiffuse * 0.4 + reflectedLight.indirectDiffuse * 0.6 + 0.62 * uAbove + 0.3 * uBelow, hue = uTint / max(max(uTint.r, uTint.g), max(uTint.b, 1e-3)), color;
#if LIQUID == 1
  color = glowing(0.35 + 0.6 * body) * 1.4 / uExpose + vec3(0.02) * light; hides = 1.0;
#elif LIQUID == 2
  color = uTint * 0.3 * light + reflectedLight.directSpecular; hides = 1.0;
#elif MANNER == 2
  // (a tone to each sheet: the water behind blue, strands of a paler one before it, and white where it is thrown about)
  float te = 0.01 + fwidth(thread); vec3 deep = mix(hue, vec3(0.30, 0.74, 1.0), 0.55) * 0.74, pale = mix(hue, vec3(0.62, 0.92, 1.0), 0.75) * 0.95; float bright = smoothstep(0.60 - te, 0.60 + te, thread + 0.22 * white - 0.05);
  color = (ply < 0.5 ? mix(deep, pale, bright * 0.6) : ply < 1.5 ? mix(pale, vec3(1.0), bright) : vec3(1.0)) * light; hides *= 0.98;
#ifdef PEN
  float ink = smoothstep(0.03, 0.0, abs(thread - 0.3) - fwidth(thread) * 0.6) * step(0.05, t) * smoothstep(0.35, 0.1, wide) * step(0.5, ply); color = mix(color, uLine, ink * 0.7);
#endif
#else
  // (thin water is grey with what is behind it and thick is white: that is what shows it to be in strands)
  float dense = smoothstep(gone - 0.05, gone + 0.5, body); vec3 froth = light * mix(vec3(0.52, 0.61, 0.66), vec3(0.96, 0.98, 0.98), dense) * (ply < 0.5 ? 0.72 : 1.0), glass = mix(uTint, hue * 0.35, 0.35) * light + (uAbove * 0.25 + reflectedLight.directSpecular) * (0.3 + 0.7 * pow(1.0 - saturate(dot(n, eye)), 3.0));
#if MANNER == 1
  froth = light * mix(mix(hue, vec3(0.55, 0.82, 1.0), 0.6) * 0.7, vec3(0.98), smoothstep(0.25, 0.5, dense + 0.2 * (broad.g - 0.5) + 0.12 * ply));
#endif
  color = mix(glass, froth, white); hides *= mix(0.55, ply < 0.5 ? 0.78 : 0.94, white);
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
    // (a third of them are the plume: large, thin and slow, as high as a third of a great fall)
    float plume = step(0.66, fract(s * 7.0)), big = 1.0 + plume * (0.5 + 0.25 * strong); size = (0.35 + 0.34 * strong) * (0.45 + 1.15 * sqrt(f)) * (0.7 + 0.6 * h.z) * big; at += vec3(way.x, 0.0, way.y) * age * (0.25 + 0.16 * strong) + vec3(uWind.x, 0.0, uWind.y) * uWind.z * 0.16 * age * f; at.y += (0.22 + 0.42 * strong) * sqrt(f) * (0.6 + 0.8 * h.z) * (1.0 + 0.9 * plume) + size * 0.25;
    there = smoothstep(0.0, 0.12, f) * (1.0 - f) * (1.0 - f) * min(0.9, 0.22 + 0.12 * strong) * mix(1.0, 0.42, plume);
#if MANNER == 2
    size *= 0.62; there *= 1.0 - plume;
#endif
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
    vec4 puff = texture2D(uFoamMap, vUv * 0.21 + kind * 7.0); float torn = puff.b * 0.6 + texture2D(uFoamMap, vUv * 0.5 + kind * 3.0).b * 0.4, whole = smoothstep(1.0, 0.05, r + (torn - 0.5) * 0.9);
#if MANNER == 2
    float e = fwidth(whole) + 0.01; hides = smoothstep(0.35 - e, 0.35 + e, whole) * smoothstep(0.02, 0.2, vPuff.x) * 0.42;
#else
    hides *= whole * whole * (0.3 + 1.1 * torn);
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

/** Rock is dark and shines where a fall wets it. A box round each fall, that finds what stands in it by the picture that is drawn already. */
const WET_VERTEX = /* glsl */ `
attribute vec4 foot, throws; varying vec4 vFoot, vThrows;
void main() { float high = throws.x, reach = 5.0 + high * 0.35; vec2 way = throws.yz, side = vec2(-way.y, way.x), at = foot.xz + way * (position.z * reach - 0.3 * reach) + side * position.x * (foot.w * 1.5 + 4.0); vFoot = foot; vThrows = throws; gl_Position = projectionMatrix * viewMatrix * vec4(at.x, foot.y + high * 0.5 + position.y * (high * 0.5 + 2.5), at.y, 1.0); }`;
const WET = /* glsl */ `
varying vec4 vFoot, vThrows; uniform mat4 uClip; uniform sampler2D uFoamMap; ${asked(AIR_GLSL, 'vec3 uAbove')}
${AIR_GLSL}${SEEN_FAR_GLSL}
void main() {
  if (uSeen.z < 0.5) discard; vec2 uv = gl_FragCoord.xy * uSeen.xy; float z = seenFar(uv); if (z > 5e4) discard;
  vec3 at = cameraPosition + (vec4((uv * 2.0 - 1.0 + vec2(uClip[2][0], uClip[2][1])) / vec2(uClip[0][0], uClip[1][1]) * z, -z, 0.0) * viewMatrix).xyz, n = normalize(cross(dFdx(at), dFdy(at))); vec2 d = at.xz - vFoot.xz, way = vThrows.yz; float high = vThrows.x, reach = 5.0 + high * 0.35, on = dot(d, way) + 0.3 * reach, off = abs(dot(d, vec2(-way.y, way.x))) - vFoot.w * 0.9, up = (at.y - vFoot.y) / max(high, 0.5);
  float rag = texture2D(uFoamMap, vec2(dot(d, vec2(-way.y, way.x)) / 13.0, at.y / 47.0)).b * 0.6 + texture2D(uFoamMap, at.xz / 7.0 + at.y / 9.0).b * 0.4, far = max(off, 0.0) / (1.2 + 0.07 * high + 2.0 * (1.0 - clamp(up, 0.0, 1.0)));
  float wet = smoothstep(1.0, 0.25, far + (rag - 0.5) * 1.1) * smoothstep(1.0, 0.7, abs(on) / reach) * smoothstep(1.06, 0.98, up) * smoothstep(-2.5 / max(high, 0.5), 0.0, up); if (wet < 0.01) discard;
  vec3 eye = normalize(cameraPosition - at); if (dot(n, eye) < 0.0) n = -n; float shine = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 4.0) * 0.22 + 0.015;
#if MANNER == 2
  wet = smoothstep(0.45, 0.5, wet) * 0.7; shine = 0.0;
#endif
  gl_FragColor = vec4(throughAir(uAbove * shine * wet, at) * (1.0 - airGone(at)), 1.0 - 0.58 * wet * (1.0 - airGone(at)));
}`;

/** The materials a fall wants: its sheets', that of the mist and the drops at its foot, and that of the rock it wets. */
export function fallMaterials(uniforms: Record<string, THREE.IUniform>, look: Look, of: Liquid): { sheet: THREE.ShaderMaterial; mist: THREE.ShaderMaterial; wet: THREE.ShaderMaterial } {
  const defines = { LIQUID: of === 'lava' ? 1 : of === 'tar' ? 2 : 0, MANNER: MANNERS[look.water], ...(look.surface === 'ink' && look.line > 0 ? { PEN: 1 } : {}) }, both = { side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: false, defines };
  const sheet = new THREE.ShaderMaterial({ ...both, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights) }, lights: true, vertexShader: VERTEX, fragmentShader: HEAD + LAMPS + TAIL + SHEET }), mist = new THREE.ShaderMaterial({ ...both, uniforms: { ...uniforms }, vertexShader: MIST_VERTEX, fragmentShader: MIST });
  Object.assign(sheet.uniforms, uniforms);
  // (its colour is added, and by its fourth number what is there is made darker)
  const wet = new THREE.ShaderMaterial({ uniforms: { ...uniforms }, defines, vertexShader: WET_VERTEX, fragmentShader: WET, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor });
  return { sheet, mist, wet };
}
/** The falls of a tile, as the core makes them, each as three sheets one before the other, in folds that open as it comes down, with how far each point has fallen. */
export function sheetOfFall(land: Land, b: Buffers): THREE.BufferGeometry {
  const n = b.position.length / 3, feet = footsOf(land), { uv, position: p, normal } = b, seed = hash(land.model.seed, 'falls'), sheets: { position: Float32Array; normal: Float32Array; uv: Float32Array; fell: Float32Array; ply: Float32Array }[] = [], index: number[] = [];
  let made = 0;
  // (its points come fall by fall, and in each a line at a time from the lip down, from one side to the other)
  for (let from = 0; from < n; ) {
    let to = from + 1, rows = 1;
    while (to < n && (uv[to * 2] || uv[to * 2 + 1])) to++;
    while (from + rows < to && uv[(from + rows) * 2] === uv[from * 2]) rows++;
    const lines = (to - from) / rows, half = uv[to * 2 - 2] / 2 || 1, top = p[from * 3 + 1], quick = Math.hypot(b.flow![from * 2], b.flow![from * 2 + 1]), off = (f: (typeof feet)[number]): number => Math.abs(f.top - top) + Math.hypot(f.lip[0] - p[from * 3], f.lip[1] - p[from * 3 + 2]), foot = feet.reduce((a, c) => (off(c) < off(a) ? c : a));
    const at = [Math.round(foot.x), Math.round(foot.z)] as const, own = roll2(seed, ...at), fold = noise2(hash2(seed, at[1], at[0])), low = p[(from + rows - 1) * 3 + 1], more = low - foot.y > 1 ? Math.ceil((low - foot.y) / 1.8) : 0, deep = rows + more, fine = Math.max(1, Math.min(4, Math.ceil(half / lines / 0.35))), cols = (lines - 1) * fine, many = (cols + 1) * deep * 3, s = { position: new Float32Array(many * 3), normal: new Float32Array(many * 3), uv: new Float32Array(many * 2), fell: new Float32Array(many * 4), ply: new Float32Array(many * 3) };
    for (let layer = 0, k = 0; layer < 3; layer++) for (let c = 0; c <= cols; c++) {
      const i = Math.min(lines - 2, Math.floor(c / fine)), t = c / fine - i;
      for (let q = 0; q < deep; q++, k++) {
        // (where the core has it end on a ledge that it shoots out over, it goes on as it was going)
        const row = Math.min(q, rows - 1), past = q - row, a = from + i * rows + row, z = a + rows, mix = (f: Float32Array, wide: number, e: number): number => f[a * wide + e] + (f[z * wide + e] - f[a * wide + e]) * t, lip = (e: number): number => p[(a - row) * 3 + e] + (p[(z - row) * 3 + e] - p[(a - row) * 3 + e]) * t, along = mix(uv, 2, 0), y = mix(p, 3, 1) - (past && ((low - foot.y) * past) / more), on = past && Math.sqrt((top - y) / (top - low)) - 1, late = (Math.sqrt(quick * quick + 19.62 * Math.max(0, top - y)) - quick) / 9.81, nx = mix(normal, 3, 0), nz = mix(normal, 3, 2);
        const by = Math.min(0.05 + 0.3 * late, 0.9) * (1 + 0.6 * layer) * (0.5 + 0.5 * fold(along / 1.9 + layer * 9.7, late * 0.4)) + layer * Math.min(0.04 + 0.16 * late, 0.5);
        (s.position[k * 3] = mix(p, 3, 0) + on * (mix(p, 3, 0) - lip(0)) + nx * by), (s.position[k * 3 + 1] = y), (s.position[k * 3 + 2] = mix(p, 3, 2) + on * (mix(p, 3, 2) - lip(2)) + nz * by), (s.normal[k * 3] = nx), (s.normal[k * 3 + 1] = mix(normal, 3, 1)), (s.normal[k * 3 + 2] = nz), (s.uv[k * 2] = along), (s.uv[k * 2 + 1] = mix(uv, 2, 1) + mix(p, 3, 1) - y);
        (s.fell[k * 4] = top - y), (s.fell[k * 4 + 1] = y - foot.y), (s.fell[k * 4 + 2] = quick), (s.fell[k * 4 + 3] = along / half - 1), (s.ply[k * 3] = layer), (s.ply[k * 3 + 1] = own), (s.ply[k * 3 + 2] = top - foot.y);
        if (c < cols && q + 1 < deep) index.push(made + k, made + k + deep, made + k + 1, made + k + 1, made + k + deep, made + k + deep + 1);
      }
    }
    sheets.push(s), (made += many), (from = to);
  }
  const g = new THREE.BufferGeometry().setIndex(index), put = (name: keyof (typeof sheets)[number], wide: number): void => {
    const all = sheets.length === 1 ? sheets[0][name] : new Float32Array(made * wide);
    if (sheets.length > 1) sheets.reduce((o, s) => (all.set(s[name], o), o + s[name].length), 0);
    g.setAttribute(name, new THREE.BufferAttribute(all, wide));
  };
  put('position', 3), put('normal', 3), put('uv', 2), put('fell', 4), put('ply', 3);
  g.computeBoundingSphere();
  return g;
}
/** A box for each fall of a place, for the rock it wets. Null where nothing falls. */
export function wetOf(land: Land): THREE.InstancedBufferGeometry | null {
  const feet = footsOf(land).filter((f) => f.top - f.y > 1.5);
  if (!feet.length) return null;
  const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(2, 2, 2), reach = Math.max(...feet.map((f) => (f.top - f.y) * 1.5 + f.half * 2 + 12));
  g.setAttribute('position', box.getAttribute('position')).setIndex(box.getIndex());
  g.setAttribute('foot', new THREE.InstancedBufferAttribute(Float32Array.from(feet.flatMap((f) => [f.x, f.y, f.z, f.half])), 4)).setAttribute('throws', new THREE.InstancedBufferAttribute(Float32Array.from(feet.flatMap((f) => [f.top - f.y, f.way[0], f.way[1], 0])), 4));
  (g.instanceCount = feet.length), (g.boundingSphere = new THREE.Box3().setFromPoints(feet.map((f) => new THREE.Vector3(f.x, f.y, f.z))).getBoundingSphere(new THREE.Sphere())), (g.boundingSphere.radius += reach);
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
