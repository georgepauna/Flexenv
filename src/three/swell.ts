// The sea's moving face for a shader: the core's trains of waves as they are, the ripples too short for them as a picture that
// is painted anew each frame, and how rough water is by what a point of the screen is too large to show.
import * as THREE from 'three';
import { stream } from '../rng';
import { TRAINS, waveHeight, waveTable, waveTime, WAVE_LOOP, type Now } from '../sky';
import type { Model } from '../model';

/** Metres the picture of ripples covers before it comes again, and how many trains it is made of: from a fifth of that down to a ninetieth. */
export const RIPPLE = 12;
/** And the picture of what the sea's trains are seen as from so far off that so few of them would cross as a weave. */
export const CHOP = 108;
const MANY = 44, LONG = 5, SHORT = 92;
/** Seconds back at which it is asked whether a crest broke where foam lies now. */
const AGO = [0.7, 1.9];

/** What of the uniforms below any shader may take for the light that waves gather on the bed. */
export interface RippleUniforms {
  [name: string]: THREE.IUniform;
  uRipple: THREE.IUniform<THREE.Texture>;
}
const nothing = new THREE.DataTexture(new Uint8Array([128, 128, 0, 0]), 1, 1);
nothing.needsUpdate = true;

/** Trains whose lengths go a whole number of times into the picture, most along the wind and some against it, each as steep as the next: ripples have as much slope in one octave as in another. */
function trainsOf(model: Model, wide: number, name: string): Float32Array {
  const r = stream(model.seed, name), out = new Float32Array(MANY * 4), [wx, wz] = model.climate.wind.to, along = Math.atan2(wz, wx), g = model.heavens?.gravity ?? 9.81;
  let all = 0;
  for (let i = 0; i < MANY; i++) {
    const n = LONG * Math.pow(SHORT / LONG, (i + r.range(0, 1)) / MANY), a = along + (r() + r() + r() - 1.5) * 1.5 + (i % 7 === 6 ? Math.PI : 0), m = Math.round(Math.cos(a) * n), q = Math.round(Math.sin(a) * n) || (m ? 0 : 1);
    const k = (Math.hypot(m, q) * Math.PI * 2) / wide, w = Math.sqrt(g * k + 7.4e-5 * k * k * k), steep = r.range(0.7, 1.3) * (i % 7 === 6 ? 0.5 : 1);
    out.set([m * Math.PI * 2, q * Math.PI * 2, (Math.round((w * WAVE_LOOP) / (Math.PI * 2)) * Math.PI * 2) / WAVE_LOOP, steep], i * 4), (all += steep * steep * 0.5);
  }
  for (let i = 0; i < MANY; i++) out[i * 4 + 3] /= Math.sqrt(all);
  return out;
}
const PAINT = /* glsl */ `
varying vec2 vUv; uniform vec4 uTrains[${MANY}]; uniform float uWaveTime;
void main() {
  // (points crowd to the crests, as they do in water, so that a crest is narrow and a trough wide)
  vec2 off = vec2(0.0); vec4 sum = vec4(0.0);
  for (int i = 0; i < ${MANY >> 1}; i++) { vec4 t = uTrains[i]; float k2 = dot(t.xy, t.xy); off += t.xy * t.w / k2 * cos(dot(t.xy, vUv) - t.z * uWaveTime); }
  vec2 p = vUv - off * 0.2;
  for (int i = 0; i < ${MANY}; i++) { vec4 t = uTrains[i]; float k = length(t.xy), a = dot(t.xy, p) - t.z * uWaveTime; vec2 way = t.xy / k; float c = cos(a), s = sin(a); sum.xy += way * t.w * c; sum.z += t.w * s; sum.w += t.w * s / k; }
  gl_FragColor = sum;
}`;
/**
 * `rippleAt(place, wide)`: slope along x and z of ripples whose whole slope is 1 (root of the mean square), and in z how sharp a crest is there; `wide` is how many metres a point of the screen covers.
 * `caustics(place, deep)`: how much light the waves throw together on a bed so deep under them, about 1 on the whole: for whoever paints one. The uniform is among `Air.uniforms`.
 */
export const RIPPLE_GLSL = /* glsl */ `
uniform sampler2D uRipple;
vec3 rippleAt(vec2 p) {
  vec3 a = texture2D(uRipple, p / ${RIPPLE}.0).xyz, b = texture2D(uRipple, mat2(0.798, 0.602, -0.602, 0.798) * p / ${(RIPPLE * 2.37).toFixed(2)} + 0.37).xyz;
  return vec3(a.xy * 0.72 + mat2(0.798, -0.602, 0.602, 0.798) * b.xy * 0.69, a.z * 0.72 + b.z * 0.69);
}
/* how much of the slope of such ripples is lost where a point of the screen is so many metres wide */
float rippleLost(float wide) { return clamp(log(max(wide, 1e-4) * ${((2.2 * SHORT) / RIPPLE).toFixed(3)}) / ${Math.log((SHORT / LONG) * 2.37).toFixed(4)}, 0.0, 1.0); }
float caustics(vec2 p, float deep) {
  // (rays bent by the slopes over a place run together where the slopes turn against one another: the less room is left between them, the brighter)
  float lod = clamp(log2(deep * 1.6 + 0.6), 0.0, 4.0), e = exp2(lod) / 256.0, by = 0.055 * min(deep, 5.0); vec2 q = p / ${(RIPPLE * 0.62).toFixed(2)};
  vec2 a = textureLod(uRipple, q, lod).xy, x = textureLod(uRipple, q + vec2(e, 0.0), lod).xy - a, z = textureLod(uRipple, q + vec2(0.0, e), lod).xy - a, k = vec2(by / (e * ${(RIPPLE * 0.62).toFixed(2)}));
  float room = abs((1.0 + x.x * k.x) * (1.0 + z.y * k.y) - x.y * z.x * k.x * k.y);
  return mix(1.0, min(1.0 / (room + 0.22), 4.2) * 0.86, smoothstep(0.0, 0.5, deep));
}`;

export interface Swells {
  /** What the water's own shaders take: the core's trains, when each stood where some seconds ago, and what the wind makes of it all. */
  uniforms: Record<string, THREE.IUniform>;
  ripple: RippleUniforms;
  /** Tells the uniforms of a moment. */
  update(now: Now): void;
  /** Paints the ripples of it. */
  paint(r: THREE.WebGLRenderer): void;
  dispose(): void;
}
/** `size`: points a side of the pictures; `few`: how many of the core's trains a point of the screen reckons with, the longest first (the corners of the mesh take them all); `sharp`: how many times longer than wide what a point of the screen covers may be before a picture blurs. */
export function swells(model: Model, size: number, few = TRAINS, sharp = 8): Swells {
  const target = (size: number): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: sharp });
  // the ripples under the eye, and the sea as it is seen from far off: pictures of one kind, of other lengths
  const shots = ([[RIPPLE, 'ripples', size], [CHOP, 'chop', size >> 1]] as const).map(([wide, name, n]) => ({ to: target(n), trains: trainsOf(model, wide, name) }));
  for (const { to } of shots) to.texture.wrapS = to.texture.wrapT = THREE.RepeatWrapping;
  const table = new Float32Array(TRAINS * 4), ago = new Float32Array(TRAINS * 4), ripple: RippleUniforms = { uRipple: { value: nothing } }, chop = { value: nothing as THREE.Texture }, clock = { value: 0 };
  // the moment's force: over which pinch of a crest it breaks, and how sharply; how much of the sea is white; whether it is drawn out by a gale. How high its waves are; and how steep, all of them and those a shader that asks for `few` leaves out
  const u: Record<string, THREE.IUniform> = { ...ripple, uWaves: { value: table }, uWaveAgo: { value: ago }, uWaveTime: clock, uWaveCount: { value: TRAINS }, uChop: chop, uFoam: { value: new THREE.Vector4() }, uSurf: { value: 0 }, uSteep: { value: new THREE.Vector2() } };
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), card = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uTrains: { value: shots[0].trains }, uWaveTime: clock }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PAINT, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  let painted = NaN, on: object | undefined;
  return {
    uniforms: u, ripple,
    update(n) {
      waveTable(n.swell, table), (clock.value = waveTime(n));
      let steep = 0, left = 0;
      for (let i = 0; i < TRAINS; i++) {
        const w = table[i * 4 + 2], k = Math.hypot(table[i * 4], table[i * 4 + 1]), s = table[i * 4 + 3] * k;
        (steep += 0.5 * s * s), i >= few && (left += 0.5 * s * s), AGO.forEach((t, q) => ago.set([Math.cos(w * t), Math.sin(w * t)], i * 4 + q * 2));
      }
      // (as much of the sea is white as Monahan found, and twice that, since foam that is thin is seen at sea and not on a screen)
      const white = Math.min(0.55, 6.5e-6 * Math.pow(Math.max(n.wind.speed, 0), 3.41)), over = white < 1e-4 ? 9 : over1(white), dev = Math.sqrt(steep - left);
      u.uSteep.value.set(steep, left), u.uFoam.value.set(over * dev, 1 / Math.max(dev * 0.75, 1e-4), white, THREE.MathUtils.smoothstep(n.wind.speed, 12, 24)), (u.uSurf.value = Math.max(0.16, Math.min(2.6, waveHeight(n.wind.speed) * 0.7 + 0.12)));
    },
    paint(r) {
      if (painted === clock.value && on === r.properties) return;
      const was = r.getRenderTarget(), clear = r.autoClear, xr = r.xr.enabled;
      (r.autoClear = false), (r.xr.enabled = false), shots.forEach(({ to, trains }) => ((card.material.uniforms.uTrains.value = trains), r.setRenderTarget(to), r.render(card, eye))), r.setRenderTarget(was), (r.autoClear = clear), (r.xr.enabled = xr);
      (on = r.properties), (painted = clock.value), (ripple.uRipple.value = shots[0].to.texture), (chop.value = shots[1].to.texture);
    },
    dispose: () => (shots.forEach((x) => x.to.dispose()), card.geometry.dispose(), card.material.dispose(), (ripple.uRipple.value = chop.value = nothing)),
  };
}
/** How many deviations over its mean a bell curve has only so much of itself left (after Hastings). */
function over1(share: number): number {
  const t = Math.sqrt(-2 * Math.log(Math.min(share, 0.499)));
  return t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
}
