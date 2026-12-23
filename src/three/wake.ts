// What moves in water leaves its mark: rings round one who wades, a bow wave and a white wake behind a boat. It is a small sheet of
// water that goes with the eye and is reckoned on by the clock, so that marks run out, meet and pass through one another by themselves.
// Who moves is what a game tells the grass of too (`View.tread`).
import * as THREE from 'three';
import { TREADS } from './shaders';
import type { Frame } from './types';

/** Metres a side of that sheet; steps a second, and the most that one frame may take; and seconds after which nothing is left of a mark. */
const SPAN = 64, BEAT = 60, MOST = 40, LASTS = 16;
/** How fast rings run, m/s: a boat that goes three times as fast draws the wedge behind it that boats do. */
const RUNS = 2.6;

const STEP = /* glsl */ `
varying vec2 vUv; uniform sampler2D uWas; uniform vec2 uSlip; uniform vec4 uAt; uniform vec4 uNow[${TREADS}], uThen[${TREADS}]; uniform float uBob;
void main() {
  vec2 uv = vUv + uSlip, e = 1.0 / vec2(textureSize(uWas, 0)); if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec4 s = textureLod(uWas, uv, 0.0), a = textureLod(uWas, uv + vec2(e.x, 0.0), 0.0), b = textureLod(uWas, uv - vec2(e.x, 0.0), 0.0), c = textureLod(uWas, uv + vec2(0.0, e.y), 0.0), d = textureLod(uWas, uv - vec2(0.0, e.y), 0.0), mean = (a + b + c + d) * 0.25;
  float speed = (s.g + (mean.r - s.r) * uAt.w) * 0.997, high = mix(s.r, mean.r, 0.012) * 0.998 + speed, foam = mix(s.b, mean.b, 0.03) * ${Math.exp(-1 / (BEAT * 4.5)).toFixed(5)}; vec2 p = uAt.xy + vUv * uAt.z;
  // (whoever moves pushes the water out from where he is now and leaves a hollow where he was)
  for (int i = 0; i < ${TREADS}; i++) {
    vec4 n = uNow[i], t = uThen[i]; if (n.z <= 0.0) continue;
    vec2 x = p - n.xy, y = p - t.xy; float w = 1.0 / max(n.z * n.z * 0.4, e.x * e.x * uAt.z * uAt.z), is = exp(-dot(x, x) * w), was = t.w > 0.0 ? exp(-dot(y, y) * w) : 0.0, deep = min(n.z * 0.9, 0.45) * abs(n.w), go = length(n.xy - t.xy) * ${BEAT}.0 * step(0.0, t.w);
    high += (was - is) * deep + is * deep * 0.15 * sin(uBob * 7.3 + float(i) * 2.0); foam += is * (smoothstep(0.1, 2.5, go) * 0.16 + (t.w > 0.0 ? 0.0 : 0.5)) * min(abs(n.w), 1.0);
  }
  vec2 rim = min(vUv, 1.0 - vUv); float in_ = smoothstep(0.0, 0.06, min(rim.x, rim.y)); gl_FragColor = vec4(clamp(high, -0.6, 0.6) * in_, clamp(speed, -0.3, 0.3) * in_, min(foam, 1.0) * in_, 0.0);
}`;

export interface Wakes {
  /** For the water's shaders: the sheet (how high it stands, how fast it rises, foam), and where it lies: its least corner, one over its side, and whether there is anything on it. */
  uniforms: { uWake: THREE.IUniform<THREE.Texture>; uWakeAt: THREE.IUniform<THREE.Vector4> };
  /** Goes on with it to the frame's time. To be called before the scene is drawn. */
  paint(f: Frame, treads: readonly THREE.Vector4[]): void;
  dispose(): void;
}
const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);
nothing.needsUpdate = true;

/** `size`: points a side. */
export function wakesOf(size: number): Wakes {
  const V = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4()), cell = SPAN / size, uniforms: Wakes['uniforms'] = { uWake: { value: nothing }, uWakeAt: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const own = { uWas: { value: nothing as THREE.Texture }, uSlip: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector4() }, uNow: { value: V(TREADS) }, uThen: { value: V(TREADS) }, uBob: { value: 0 } };
  const card = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: own, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: STEP, depthTest: false, depthWrite: false, blending: THREE.NoBlending })), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), eye = new THREE.Vector3();
  card.frustumCulled = false;
  let to: THREE.WebGLRenderTarget[] = [], last: THREE.Vector4[] = [], left = 0, quiet = LASTS;
  const clear = (r: THREE.WebGLRenderer): void => to.forEach((t) => (r.setRenderTarget(t), r.clear(true, false, false)));
  return {
    uniforms,
    paint({ renderer: r, camera, dt }, treads) {
      const here = treads.filter((t) => t.z > 0), at = uniforms.uWakeAt.value;
      quiet = here.length ? 0 : quiet + dt;
      if (quiet >= LASTS) return void ((at.w = 0), (last = []), (left = 0));
      left = Math.min(left + dt * BEAT, MOST);
      const steps = Math.floor(left);
      if (!steps) return;
      left -= steps;
      const was = r.getRenderTarget(), auto = r.autoClear, xr = r.xr.enabled, color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), fresh = at.w === 0;
      (r.xr.enabled = false), (r.autoClear = false);
      if (!to.length) to = [0, 1].map(() => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
      if (fresh) r.setClearColor(0, 0), clear(r), r.setClearColor(color, alpha);
      // (it goes by whole points, or it would be smeared by every step of the eye)
      eye.setFromMatrixPosition(camera.matrixWorld);
      const x = Math.round((eye.x - SPAN / 2) / cell) * cell, z = Math.round((eye.z - SPAN / 2) / cell) * cell;
      fresh ? own.uSlip.value.set(0, 0) : own.uSlip.value.set((x - at.x) / SPAN, (z - at.y) / SPAN);
      own.uAt.value.set(x, z, SPAN, 4 * ((RUNS / BEAT / cell) ** 2)), at.set(x, z, 1 / SPAN, 1);
      // whoever was near by a moment ago is the same one; who was not has just come in
      const far = (a: THREE.Vector4, b: THREE.Vector4): number => Math.hypot(a.x - b.x, a.y - b.y), from = here.map((t) => last.reduce<THREE.Vector4 | undefined>((b, q) => (far(q, t) < Math.min(b ? far(b, t) : Infinity, t.z + 40 * Math.max(dt, 1 / BEAT)) ? q : b), undefined));
      for (let s = 0; s < steps; s++) {
        for (let i = 0; i < TREADS; i++) {
          const t = here[i], f = from[i], a = own.uThen.value[i], b = own.uNow.value[i];
          if (!t) b.set(0, 0, 0, 0);
          else if (!f) a.set(t.x, t.y, t.z, s ? 1 : -1), b.copy(t);
          else a.lerpVectors(f, t, s / steps), (a.w = 1), b.lerpVectors(f, t, (s + 1) / steps), (b.z = t.z), (b.w = t.w);
        }
        (own.uBob.value += 1 / BEAT), (own.uWas.value = to[0].texture), r.setRenderTarget(to[1]), r.render(card, flat), to.reverse(), own.uSlip.value.set(0, 0);
      }
      last = here.map((t) => t.clone()), (uniforms.uWake.value = to[0].texture);
      r.setRenderTarget(was), (r.autoClear = auto), (r.xr.enabled = xr);
    },
    dispose: () => (to.forEach((t) => t.dispose()), card.geometry.dispose(), card.material.dispose(), (uniforms.uWake.value = nothing)),
  };
}
