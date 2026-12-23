// What water shows besides itself: the sky as a small picture that is painted when it changes, and the scene that is drawn
// already, colour and depth, taken from under the pen just before the water is drawn over it.
import * as THREE from 'three';
import { SKY_GLSL, type Now } from '../sky';
import { AIR_GLSL } from './air';
import { CLOUDS_SEEN_GLSL } from './clouds';
import { eyeOf, type Frame, type Stage } from './types';

const WIDE = 512, HIGH = 128;
/** `skySeen(way, blur)`: the sky with its clouds towards a way, `blur` 0 sharp to 1 as wide as a hand held out. `skyOver(way, dev)` wants `SKIES`, how many places of it are looked at. */
export const SKY_SEEN_GLSL = /* glsl */ `
uniform sampler2D uSkySeen;
vec3 skySeen(vec3 way, float blur) {
  vec3 w = normalize(vec3(way.x, max(way.y, 0.002), way.z)); vec2 at = vec2(atan(w.x, w.z) / 6.283185307, sqrt(w.y));
  return textureLod(uSkySeen, vec2(at.x, clamp(at.y, 0.5 / ${HIGH}.0, 1.0 - 0.5 / ${HIGH}.0)), blur * 6.0).rgb;
}
/* the sky as water shows it whose little faces lean by dev this way and that: drawn out up and down, as they throw it, and less to the sides */
vec3 skyOver(vec3 way, float dev) {
  if (dev < 0.015) return skySeen(way, 0.0);
  vec3 sum = vec3(0.0); float all = 0.0, blur = clamp(log2(dev * 34.0), 0.0, 4.0) / 6.0; vec2 to = normalize(way.xz + vec2(1e-5, 0.0)), side = vec2(-to.y, to.x);
  for (int i = 0; i < SKIES; i++) { float k = (float(i) + 0.5) / float(SKIES) * 2.0 - 1.0, w = exp(-1.6 * k * k); sum += w * skySeen(vec3(way.x, abs(way.y + 2.2 * dev * k), way.z) + vec3(side.x, 0.0, side.y) * dev * 0.55 * sin(float(i) * 2.4 + 0.6), blur); all += w; }
  return sum / all;
}`;
/**
 * `seenFar(uv)`: how far off, along the way the eye looks, the scene is that was drawn already, at a place of the picture; a million metres where nothing is. `seenHue(uv)`: its light there. `uSeen` is one over the picture's size, and in z whether there is one.
 * Where there never is (`straight`), `BLIND` says so, and the two pictures leave their places to a game's own.
 */
export const SEEN_FAR_GLSL = /* glsl */ `
uniform vec4 uSeen; uniform vec3 uSight;
#ifdef BLIND
float seenFar(vec2 uv) { return 1e6; }
vec3 seenHue(vec2 uv) { return vec3(0.0); }
#else
uniform sampler2D uSeenDepth, uSeenColor;
vec3 seenHue(vec2 uv) { return textureLod(uSeenColor, uv, 0.0).rgb; }
float seenFar(vec2 uv) {
  float d = textureLod(uSeenDepth, uv, 0.0).r;
  if (uSight.z > 1.5) return d <= 0.0 ? 1e6 : 1.0 / (d * (uSight.y - uSight.x) / (uSight.x * uSight.y) + 1.0 / uSight.y);
  if (d >= 1.0) return 1e6; return uSight.z > 0.5 ? exp2(d * log2(uSight.y + 1.0)) - 1.0 : uSight.x * uSight.y / (uSight.y - d * (uSight.y - uSight.x));
}
#endif
`;
/** Keeps what is past a camera's sight at the end of it, in place of nothing. For the end of a vertex shader. */
export const AT_LAST_GLSL = /* glsl */ `
#ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z = max(gl_Position.z, gl_Position.w * 1e-6);
#else
  gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);
#endif`;
const PAINT = /* glsl */ `
#define STANDS cameraPosition
${AIR_GLSL}${SKY_GLSL}${CLOUDS_SEEN_GLSL}
varying vec2 vUv; uniform vec3 uTo[2], uLight[2]; uniform vec3 uZenith, uHorizon, uGlow; uniform float uClear;
void main() {
  float a = vUv.x * 6.283185307, y = vUv.y * vUv.y, r = sqrt(max(1.0 - y * y, 0.0)); vec3 w = vec3(sin(a) * r, y, cos(a) * r), c;
#if MANNER == 0
  vec3 ray, mist, even, sum; airAlong(w, uTo[0], uLight[0], ray, mist, even); sum = airPhase(ray, mist, even, dot(w, uTo[0])); airAlong(w, uTo[1], uLight[1], ray, mist, even); sum += airPhase(ray, mist, even, dot(w, uTo[1])); c = skyTold(sum, w, uTo[0]);
#else
  float near = clamp(dot(w, uSunTo) * 0.5 + 0.5, 0.0, 1.0); c = mix(mix(uHorizon, uGlow, pow(near, 5.0) * (1.0 - smoothstep(0.0, 0.65, y))), uZenith, pow(y, 0.55));
#endif
  vec4 k = uClear > 0.5 ? vec4(0.0) : cloudsSeen(w); c = c * (1.0 - k.a) + k.rgb;
  gl_FragColor = vec4(throughAir(c, cameraPosition + w * 1e6), 1.0);
}`;

export interface Mirror {
  uniforms: Record<string, THREE.IUniform>;
  /** Paints the sky anew if it is another. */
  sky(f: Frame): void;
  /** Takes what is drawn so far of the picture that is being made. To be called while three.js draws, before the first of the water. */
  take(r: THREE.WebGLRenderer, camera: THREE.Camera): void;
  dispose(): void;
}
export function mirrorOf(stage: Stage): Mirror {
  const V = (): { value: THREE.Vector3 } => ({ value: new THREE.Vector3() }), painted = new THREE.WebGLRenderTarget(WIDE, HIGH, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  painted.texture.wrapS = THREE.RepeatWrapping;
  const own = {
    uTo: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] }, uLight: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uZenith: V(), uHorizon: V(), uGlow: V(), uClear: { value: 0 },
    uSkyRay: V(), uSkyMie: V(), uSkyLost: V(), uSkyNight: V(), uSkyEdge: V(), uOwnDay: V(), uOwnEdge: V(), uOwnDusk: V(), uSkyMore: { value: new THREE.Vector4() }, uSkyMost: { value: 1 },
  };
  // (the clouds' own uniforms are put among the air's by the sky, whose pieces are made first)
  const card = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: Object.assign(own, stage.air.uniforms), vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PAINT, defines: { MANNER: stage.look.sky === 'real' ? 0 : 1 }, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  card.frustumCulled = false;
  const seen = { uSkySeen: { value: painted.texture as THREE.Texture }, uSeenColor: { value: null as THREE.Texture | null }, uSeenDepth: { value: null as THREE.Texture | null }, uSeen: { value: new THREE.Vector4() }, uClip: { value: new THREE.Matrix4() }, uSight: { value: new THREE.Vector3(0.1, 1000, 0) } };
  let last: number[] | undefined, clock = NaN, shot: THREE.WebGLRenderTarget | undefined, frame = -1, deep = true, kept: object | undefined;
  // (what was drawn is gone with the card it was drawn on: after a lost context, or for another renderer)
  const on = (r: THREE.WebGLRenderer): void => {
    if (kept === r.properties) return;
    (kept = r.properties), (last = undefined), (frame = -1), shot?.depthTexture?.dispose(), shot?.dispose(), (shot = undefined);
  };
  const moodOf = ({ light: l, state: { weather: w } }: Now): number[] => [...l.to.map((v) => v * 4), ...l.zenith, ...l.horizon, ...l.glow, ...l.cloud.lit, w.cloud * 2, l.fog.dense * 2000];
  return {
    uniforms: seen,
    sky(f) {
      on(f.renderer);
      const mood = moodOf(f.now), manner = stage.look.sky === 'real' ? 0 : 1, m = card.material, still = last && mood.every((v, i) => Math.abs(v - last![i]) < 0.02 + 0.02 * Math.abs(v)) && m.defines.MANNER === manner;
      if (still && Math.abs(f.time - clock) < 1.5) return;
      const { light: l } = f.now, s = l.sky, set = (x: { value: THREE.Vector3 }, v: readonly number[]): THREE.Vector3 => x.value.set(v[0], v[1], v[2]);
      for (let i = 0; i < 2; i++) own.uTo.value[i].set(...(s.lights[i]?.to ?? s.lights[0]?.to ?? l.to)), own.uLight.value[i].set(...(s.lights[i]?.light ?? [0, 0, 0]));
      set(own.uSkyRay, s.ray), set(own.uSkyMie, s.mie), set(own.uSkyLost, s.lost), set(own.uSkyNight, s.night), set(own.uSkyEdge, s.edge), own.uSkyMore.value.set(s.ozone, s.gain, s.own?.low ?? 0, s.own ? 1 : 0), (own.uSkyMost.value = s.most);
      if (s.own) set(own.uOwnDay, s.own.day), set(own.uOwnEdge, s.own.edge), set(own.uOwnDusk, s.own.dusk);
      set(own.uZenith, l.zenith), set(own.uHorizon, l.horizon), set(own.uGlow, l.glow), (own.uClear.value = stage.look.clouds === 'puffs' || f.now.state.weather.cloud <= 0 ? 1 : 0);
      if (m.defines.MANNER !== manner) (m.defines.MANNER = manner), (m.needsUpdate = true);
      // (the air it is seen through is the air's over the water, wherever the eye is)
      const r = f.renderer, was = r.getRenderTarget(), clear = r.autoClear, xr = r.xr.enabled, under = stage.air.uniforms.uUnder.value as THREE.Vector3, z = under.z;
      eyeOf(f, eye.position), (eye.position.y = Math.max(eye.position.y, 1)), eye.updateMatrixWorld(), (under.z = 0);
      (r.autoClear = false), (r.xr.enabled = false), r.setRenderTarget(painted), r.render(card, eye), r.setRenderTarget(was), (r.autoClear = clear), (r.xr.enabled = xr), (under.z = z);
      (last = mood), (clock = f.time);
    },
    take(r, camera) {
      on(r);
      const from = r.getRenderTarget();
      const { near, far } = camera as THREE.PerspectiveCamera, { logarithmicDepthBuffer: log, reversedDepthBuffer: turned } = r.capabilities;
      seen.uClip.value.copy(camera.projectionMatrix), seen.uSight.value.set(near, far, turned ? 2 : log ? 1 : 0);
      // (what goes straight to the screen has its light laid out for it already, and no more is to be had of it; and an eye that sees all from one side tells how far off things are by another rule)
      if (!from || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera || from.texture.type !== THREE.HalfFloatType || (from as unknown as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget) return void seen.uSeen.value.set(1, 1, 0, 0);
      const n = r.info.render.frame;
      if (n === frame) return;
      frame = n;
      // (told before anything new is made, which leaves another bound)
      const gl = r.getContext() as WebGL2RenderingContext, at = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer, { width: w, height: h } = from, kind = from.depthTexture?.type ?? (from.stencilBuffer ? THREE.UnsignedInt248Type : THREE.UnsignedIntType);
      if (shot && (shot.width !== w || shot.height !== h || shot.texture.format !== from.texture.format || shot.depthTexture?.type !== kind)) shot.dispose(), (shot = undefined);
      const fresh = !shot;
      if (!shot) {
        shot = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: from.texture.format as THREE.PixelFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: from.stencilBuffer, depthTexture: new THREE.DepthTexture(w, h, kind) });
        (shot.depthTexture!.format = from.depthTexture?.format ?? (from.stencilBuffer ? THREE.DepthStencilFormat : THREE.DepthFormat)), r.initRenderTarget(shot), (deep = true);
      }
      const to = (r.properties.get(shot) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
      if (fresh) while (gl.getError() !== gl.NO_ERROR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, at), gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      const colored = !fresh || gl.getError() === gl.NO_ERROR;
      if (deep) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      if (fresh && gl.getError() !== gl.NO_ERROR) deep = false;
      r.state.bindFramebuffer(gl.FRAMEBUFFER, at), gl.bindFramebuffer(gl.FRAMEBUFFER, at);
      (seen.uSeenColor.value = shot.texture), (seen.uSeenDepth.value = shot.depthTexture), seen.uSeen.value.set(1 / w, 1 / h, colored && deep ? 1 : 0, 0);
    },
    dispose: () => (painted.dispose(), shot?.depthTexture?.dispose(), shot?.dispose(), card.geometry.dispose(), card.material.dispose()),
  };
}
