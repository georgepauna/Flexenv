// The sea's moving face for a shader: the core's trains of waves as they are, the ripples too short for them as a picture that
// is painted anew each frame, and how rough water is by what a point of the screen is too large to show.
import * as THREE from 'three';
import type { Model } from '../model';
import { CHOP, LONG, MANY, RIPPLE, SHORT, swellTold, trainsOf } from '../paint/water';
import { TRAINS, waveTime, type Now } from '../sky';

export { CHOP, RIPPLE } from '../paint/water';

/** What of the uniforms below any shader may take for the light that waves gather on the bed. */
export interface RippleUniforms {
  [name: string]: THREE.IUniform;
  uRipple: THREE.IUniform<THREE.Texture>;
}
const nothing = new THREE.DataTexture(new Uint8Array([128, 128, 0, 0]), 1, 1);
nothing.needsUpdate = true;

export const RIPPLES_PAINT = /* glsl */ `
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
 * `rippleAt(place, px, pz)`: slope along x and z of ripples whose whole slope is 1 (root of the mean square), and in z how sharp a crest is there; `px` and `pz` are how the place goes on to the next points of the screen (dFdx, dFdy), and may be left out where nothing branches.
 * `caustics(place, deep)`: how much light the waves throw together on a bed so deep under them, about 1 on the whole: for whoever paints one. The uniform is among `Air.uniforms`.
 */
export const RIPPLE_GLSL = /* glsl */ `
uniform sampler2D uRipple;
vec3 rippleAt(vec2 p, vec2 px, vec2 pz) {
  mat2 turn = mat2(0.798, 0.602, -0.602, 0.798) / ${(RIPPLE * 2.37).toFixed(2)}; vec3 a = textureGrad(uRipple, p / ${RIPPLE}.0, px / ${RIPPLE}.0, pz / ${RIPPLE}.0).xyz, b = textureGrad(uRipple, turn * p + 0.37, turn * px, turn * pz).xyz;
  return vec3(a.xy * 0.72 + mat2(0.798, -0.602, 0.602, 0.798) * b.xy * 0.69, a.z * 0.72 + b.z * 0.69);
}
vec3 rippleAt(vec2 p) { return rippleAt(p, dFdx(p), dFdy(p)); }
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
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), card = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uTrains: { value: shots[0].trains }, uWaveTime: clock }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: RIPPLES_PAINT, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  let painted = NaN, on: object | undefined;
  return {
    uniforms: u, ripple,
    update(n) {
      const { foam, surf, steep } = swellTold(n, few, table, ago);
      (clock.value = waveTime(n)), u.uSteep.value.set(...steep), u.uFoam.value.set(...foam), (u.uSurf.value = surf);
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
