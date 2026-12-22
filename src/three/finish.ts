// The finish of a picture: exposure, how it is laid out on a screen, colour, light that spills, shade in corners, and the
// lines and strokes of a drawn look. A game with a pipeline of its own leaves it out: the light, the pigments and the
// hatching of a look are in the materials (`air.ts`). A phone, asked for a look without lines, draws straight to the screen.
import * as THREE from 'three';
import type { Now } from '../sky';
import { tellsLines } from './air';
import { AIR_GLSL, FACING_GLSL, NOISE_GLSL } from './shaders';
import type { Stage } from './types';

export interface Finish {
  /** Draws the scene, finished, to wherever the renderer is set to draw. Through glasses, or by a camera without perspective, it is drawn straight there: exposed, and no more. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, now: Now): void;
  restyle(): void;
  dispose(): void;
}
const VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** What the depth of the picture says: one over how far off a place is, which goes evenly over the screen on anything flat; and where the place is. */
const DEEP_GLSL = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec4 uLens; uniform mat4 uTurn; uniform vec3 uEye;
float nearAt(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).r;
#if DEEP == 1
  return d >= 1.0 ? 0.0 : 1.0 / max(exp2(d * log2(uLens.y + 1.0)) - 1.0, 1e-4);
#elif DEEP == 2
  return d <= 0.0 ? 0.0 : d * (uLens.y - uLens.x) / (uLens.x * uLens.y) + 1.0 / uLens.y;
#else
  return d >= 1.0 ? 0.0 : (uLens.y - d * (uLens.y - uLens.x)) / (uLens.x * uLens.y);
#endif
}
/* in the eye's own frame */
vec3 seenAt(vec2 uv, float n) { return vec3((uv * 2.0 - 1.0) * uLens.zw, -1.0) / max(n, 1e-7); }`;

const LINES_GLSL = /* glsl */ `
uniform sampler2D tFacing; uniform vec4 uPen; uniform vec3 uInk;
vec2 kindOf(float b) { float v = floor(b * 255.0 + 0.5), k = floor(v / 64.0); return vec2(k, v - k * 64.0); }
/* how much of a line lies on a point: rgb the colour it has of its own, a how thick; and where what it goes round is */
vec4 lineAt(vec2 uv, vec2 px, out vec3 place) {
  float c = nearAt(uv); vec4 f0 = textureLod(tFacing, uv, 0.0); vec2 k0 = kindOf(f0.b); if (c <= 0.0) k0 = vec2(3.0, 99.0); vec3 n0 = facingOf(f0.rg);
  float fold = 0.0, quiet = 3.0, front = c, fronts = 3.0, lie = dot(n0, vec3((uv * 2.0 - 1.0) * uLens.zw, -1.0)); vec2 frontAt = uv, sums = vec2(0.0); lie = min(lie, -0.01);
  // (it lies on what is behind, as far out as the pen is wide; a pen presses harder on what is near)
  for (int j = 0; j < RINGS; j++) {
    float r = max(1.0, j == 0 ? uPen.x * PRESSED : uPen.x), sum = 0.0;
    for (int k = 0; k < 8; k++) {
      float a = (float(k) + 0.25) * 0.785398163; vec2 way = vec2(cos(a), sin(a)), to = way * r * px, q = uv + to, in_ = q + way * px; float w = min(nearAt(q), nearAt(in_));
      if (w <= 0.0) continue;
      // (what it is, is asked a point further in: at its rim it is mixed with what is behind; and what is but one point wide has no line)
      vec4 f = textureLod(tFacing, in_, 0.0); vec2 kq = kindOf(f.b);
      if (w > c && kq.x > 0.5) {
        // (leaves of one crown have no lines between them; two crowns have, if one stands well before the other. What goes on as it lies is no edge, however steep: by the way it faces, and by what is on the other side)
        float whose = kindOf(textureLod(tFacing, uv - to - way * px, 0.0).b).y, same = kq.x > 2.5 ? 0.0 : max(step(abs(kq.y - k0.y), 0.5), step(abs(kq.y - whose), 0.5)), least = kq.x < 1.5 ? mix(0.05, 9.0, same) : kq.x < 2.5 ? mix(0.025, 0.045, same) : k0.x < 0.5 ? 0.1 : 0.02;
        float goes = c * clamp(dot(n0, vec3((q * 2.0 - 1.0) * uLens.zw, -1.0)) / lie, 0.5, 3.0), bend = min(w + min(nearAt(uv - to), c) - 2.0 * c, w - goes) / w;
        float s = smoothstep(least, least * 2.4, bend) * (j == 0 ? 0.4 + 0.6 * smoothstep(1.0 / 260.0, 1.0 / 40.0, w) : smoothstep(1.0 / 120.0, 1.0 / 16.0, w)); sum += s; if (s > 0.0 && w > front) (front = w), (frontAt = in_), (fronts = kq.x);
      }
      if (j == 0 && c > 0.0) quiet = min(quiet, kq.x), fold += step(1.5, kq.x) * smoothstep(0.22, 0.62, 1.0 - dot(n0, facingOf(f.rg))) * step(abs(w - c) / c, 0.06) * (kq.x < 2.5 ? 0.6 : 1.0);
    }
    sums = j == 0 ? vec2(sum) : vec2(sums.x, sum);
  }
  // a hand is never the same twice, and lifts from what is far off: by a place on the thing, so that it stays where it is
  place = uEye + mat3(uTurn) * seenAt(uv, max(front, 1e-5)); float off = 1.0 / max(front, 1e-5), hand = patch3(place * exp2(-floor(log2(off))) * 14.0), thin = uPen.w * (smoothstep(0.62, 0.3, hand) * (1.2 + 2.4 * smoothstep(15.0, 150.0, off)));
  // (a chink between leaves has them all round it, and is not gone round)
  vec2 e = smoothstep(vec2(0.8 + thin), vec2(2.6 + thin), sums); if (fronts < 1.5) e *= 1.0 - smoothstep(vec2(4.6), vec2(6.0), sums); float edge = max(e.x, e.y);
  // (no folds are drawn among grass: every blade would be a stroke)
  float inner = smoothstep(1.2, 3.4, fold) * step(1.5, k0.x) * uPen.w * smoothstep(1.0 / 90.0, 1.0 / 25.0, c) * step(0.5, quiet);
  return vec4(textureLod(tColor, frontAt, 0.0).rgb, max(edge, inner));
}`;

/** The brush: of four corners round a point the one with the least going on in it gives the colour, so edges stay and what is between them runs together. */
const SMEAR_GLSL = /* glsl */ `
vec3 smeared(vec2 uv, vec2 px) {
  float least = 1e9; vec3 best = vec3(0.0);
  for (int q = 0; q < 4; q++) {
    vec2 s = vec2(q == 1 || q == 2 ? -1.0 : 1.0, q > 1 ? -1.0 : 1.0); vec3 m = vec3(0.0); float a = 0.0, b = 0.0;
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) { vec3 c = textureLod(tColor, uv + s * vec2(i, j) * px, 0.0).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); l = l / (1.0 + l); m += c; a += l; b += l * l; }
    float v = b / 9.0 - a * a / 81.0; if (v < least) (least = v), (best = m / 9.0);
  }
  return best;
}`;

const LAST_FRAGMENT = /* glsl */ `
#include <common>
#include <tonemapping_pars_fragment>
#define cameraPosition uEye
uniform sampler2D tColor, tBloom, tShut, tEye; uniform vec2 uTexel; uniform vec4 uLast; uniform vec2 uClean; varying vec2 vUv;
${NOISE_GLSL}${DEEP_GLSL}${AIR_GLSL}${FACING_GLSL}
#ifdef LINES
${LINES_GLSL}
#endif
#ifdef SMEAR
${SMEAR_GLSL}
#endif
void main() {
  vec3 c = textureLod(tColor, vUv, 0.0).rgb; float n = nearAt(vUv); vec3 place = uEye + mat3(uTurn) * seenAt(vUv, max(n, 1e-4));
#ifdef SMEAR
  c = smeared(vUv, uTexel * uLast.w);
#endif
  // (under water there is no sky to the sides and below, only more water)
  if (n <= 0.0 && uUnder.z > 0.5) c = throughAir(c, place);
#ifdef SHUT
  if (n > 0.0) {
    // (from the four nearest points of the smaller picture those that are as far off as this one)
    vec2 half2 = uTexel * 2.0, base = (floor(vUv / half2 - 0.5) + 0.5) * half2; float a = 0.0, all = 1e-4;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 q = base + vec2(i, j) * half2; float w = 1.0 / (0.05 + abs(nearAt(q + uTexel * 0.5) - n) / n * 12.0); a += textureLod(tShut, q, 0.0).r * w; all += w; }
    c *= mix(1.0, a / all, uLast.y * (1.0 - airGone(place)));
  }
#endif
#ifdef LINES
  vec3 at; vec4 line = lineAt(vUv, uTexel, at); float drawn = line.a * uPen.y;
  if (drawn > 0.0) c = mix(c, mix(uInk, line.rgb * 0.24, uPen.z), min(drawn, 1.0) * (1.0 - smoothstep(0.3, 0.85, airGone(at))));
#endif
#ifdef CLEAN
  { // (what is mixed on a palette the materials have mixed so; the sky and its haze are as strong as that)
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), l + (c - l) * (1.0 + uClean.x * (n > 0.0 ? airGone(place) : 1.0))); }
#endif
#ifdef BLOOM
  c = mix(c, textureLod(tBloom, vUv, 0.0).rgb, 0.11 * uLast.x) + textureLod(tBloom, vUv, 0.0).rgb * 0.05 * uLast.x;
#endif
  vec2 off = vUv - 0.5; c *= 1.0 - uLast.z * smoothstep(0.12, 0.62, dot(off, off) * 1.35);
  c = min(max(c, vec3(0.0)), vec3(64.0));
  if (uClean.y > 0.0) {
    // (by night an eye sees little colour, and what it sees is blue, but for what a lamp shines on)
    float l = dot(c, vec3(0.16, 0.66, 0.18)), dim = uClean.y * (1.0 - smoothstep(0.03, 0.4, l * toneMappingExposure)); c = mix(c, l * vec3(0.72, 0.98, 1.42), dim * 0.72) * (1.0 + 0.6 * dim);
  }
#ifdef BLOOM
  c *= exp2(textureLod(tEye, vec2(0.5), 0.0).r);
#endif
#ifdef FILM
  c = AgXToneMapping(c);
  // (the film gives everything; a print of it has some black in it again, and some colour)
  c = pow(c, vec3(1.3)) * 1.1; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = clamp(l + (c - l) * 1.2, 0.0, 1.0);
#else
  c = NeutralToneMapping(c);
#endif
  gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
  gl_FragColor.rgb += (speck(gl_FragCoord.xy) - 0.5) / 255.0;
}`;

/** How much of the light from all round is shut out by what stands near, at half the size. */
const SHUT_FRAGMENT = /* glsl */ `
#include <common>
uniform vec2 uTexel; varying vec2 vUv;
${DEEP_GLSL}
void main() {
  // (from the middle of a point of the large picture: between two of them which is read is a matter of chance)
  vec2 uv = (floor(vUv / uTexel + 0.25) + 0.5) * uTexel; float n = nearAt(uv); gl_FragColor = vec4(1.0);
  vec3 p = seenAt(uv, n); vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y); float reach = 1.4, wide = min(reach * n / uLens.w * 0.5, 0.11);
  if (n <= 0.0 || wide < uTexel.y * 2.0) return;
  // (the way it faces, from whichever neighbour lies on the same thing)
  float l = nearAt(uv - dx), r = nearAt(uv + dx), d = nearAt(uv - dy), u = nearAt(uv + dy);
  vec3 a = abs(l - n) < abs(r - n) ? p - seenAt(uv - dx, l) : seenAt(uv + dx, r) - p, b = abs(d - n) < abs(u - n) ? p - seenAt(uv - dy, d) : seenAt(uv + dy, u) - p, f = normalize(cross(a, b));
  // four neighbours look four ways, and the finish takes the four together
  vec2 g = floor(mod(gl_FragCoord.xy, 2.0)); float turn = (g.x + g.y * 2.0) * 1.5707963 + 0.4, sum = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + 0.5) / 9.0, t = turn + float(i) * 2.39996; vec2 q = uv + vec2(cos(t) * uLens.w / uLens.z, sin(t)) * wide * k; if (q != clamp(q, 0.0, 1.0)) continue;
    vec3 v = seenAt(q, nearAt(q)) - p; float s = dot(v, v); sum += max(dot(v, f) + 0.004 * p.z, 0.0) / (s + 0.03) * smoothstep(reach * reach, 0.0, s);
  }
  gl_FragColor.rgb = vec3(max(1.0 - sum * 0.15, 0.25));
}`;
/** Light that is more than the picture can show, and its spilling: halved again and again, and laid together on the way back. Beside it goes how light the picture is on the whole, for the eye. */
const DOWN_FRAGMENT = /* glsl */ `
uniform sampler2D tFrom; uniform vec2 uFrom; uniform vec2 uOver; varying vec2 vUv;
vec4 at(vec2 o) {
  vec4 c = min(textureLod(tFrom, vUv + o * uFrom, 0.0), vec4(40.0)); if (uOver.x <= 0.0) return c;
  float l = max(max(c.r, c.g), c.b); return vec4(c.rgb * smoothstep(uOver.x, uOver.x * 2.2, l) / (1.0 + l * uOver.y), log2(max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-6)));
}
void main() { gl_FragColor = 0.25 * at(vec2(0.0)) + 0.1875 * (at(vec2(1.0)) + at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0))); }`;
/** How far an eye opens in a wood, and shuts (hardly) on snow: by how much darker or lighter what it sees is than open country at that hour, half of it, and in its own time. */
const EYE_FRAGMENT = /* glsl */ `
uniform sampler2D tFrom, tWas; uniform vec2 uEyes;
void main() {
  float l = 0.0; for (int j = 0; j < 6; j++) for (int i = 0; i < 8; i++) l += textureLod(tFrom, (vec2(i, j) + 0.5) / vec2(8.0, 6.0), 0.0).a / 48.0;
  gl_FragColor = vec4(mix(textureLod(tWas, vec2(0.5), 0.0).r, clamp((uEyes.x - l) * 0.5, -0.15, 1.0), uEyes.y), 0.0, 0.0, 1.0);
}`;
const UP_FRAGMENT = /* glsl */ `
uniform sampler2D tFrom; uniform vec2 uFrom; varying vec2 vUv;
vec3 at(vec2 o) { return textureLod(tFrom, vUv + o * uFrom, 0.0).rgb; }
void main() { gl_FragColor = vec4(0.25 * at(vec2(0.0)) + 0.125 * (at(vec2(1.0, 0.0)) + at(vec2(-1.0, 0.0)) + at(vec2(0.0, 1.0)) + at(vec2(0.0, -1.0))) + 0.0625 * (at(vec2(1.0)) + at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0))), 1.0); }`;
const SPILLS = 5;

/**
 * Draws with a second picture beside the first, of which way things face and whose they are. Only what is dressed writes into it, and water; and a draw that does not may not have it open (WebGL refuses it): a game's own sprites and sparks,
 * the sky. So it is opened and shut between draws as they come.
 */
function facing(r: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget, draw: () => void): void {
  const gl = r.getContext() as WebGL2RenderingContext, own = r.renderBufferDirect, open = (two: boolean): void => (gl.drawBuffers([gl.COLOR_ATTACHMENT0, two ? gl.COLOR_ATTACHMENT1 : gl.NONE]), void (both = two));
  let both = true;
  r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (r.getRenderTarget() === into && both !== tellsLines(material)) open(!both);
    own.call(r, camera, scene, geometry, material, object, group);
  };
  try {
    draw();
  } finally {
    r.renderBufferDirect = own;
    if (!both) r.setRenderTarget(into), open(true);
  }
}

export function makeFinish(stage: Pick<Stage, 'look' | 'quality' | 'air'>): Finish {
  const card = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), quad = new THREE.Mesh(card), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new THREE.Vector2();
  quad.frustumCulled = false;
  const lens = { tDepth: { value: null as THREE.Texture | null }, uLens: { value: new THREE.Vector4() }, uTurn: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uTexel: { value: new THREE.Vector2() } };
  const u = { ...stage.air.uniforms, ...lens, tColor: { value: null as THREE.Texture | null }, tFacing: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, tShut: { value: null as THREE.Texture | null }, tEye: { value: null as THREE.Texture | null }, toneMappingExposure: { value: 1 },
    uPen: { value: new THREE.Vector4() }, uInk: { value: new THREE.Vector3() }, uLast: { value: new THREE.Vector4() }, uClean: { value: new THREE.Vector2() } }, over = { value: new THREE.Vector2() }, eyes = { tFrom: { value: null as THREE.Texture | null }, tWas: { value: null as THREE.Texture | null }, uEyes: { value: new THREE.Vector2() } };
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, unknown> = {}, more: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...more });
  let picture: THREE.WebGLRenderTarget | undefined, shut: THREE.WebGLRenderTarget | undefined, spills: THREE.WebGLRenderTarget[] = [], eye: THREE.WebGLRenderTarget[] = [], looked = -1, opening: THREE.ShaderMaterial | undefined, last: THREE.ShaderMaterial | undefined, shutting: THREE.ShaderMaterial | undefined, down: THREE.ShaderMaterial | undefined, up: THREE.ShaderMaterial | undefined;
  const small = (w: number, h: number, type: THREE.TextureDataType): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false });
  const drop = (): void => {
    [picture, shut, ...spills, ...eye].forEach((t) => t?.dispose()), [last, shutting, down, up, opening].forEach((m) => m?.dispose()), picture?.depthTexture?.dispose();
    (picture = shut = last = shutting = down = up = opening = undefined), (spills = []), (eye = []);
  };
  const build = (r: THREE.WebGLRenderer, w: number, h: number): void => {
    drop();
    const { look: l, quality: q } = stage, lines = l.line > 0, bloom = q.finish, corners = q.finish && l.surface !== 'flat', deep = { DEEP: r.capabilities.logarithmicDepthBuffer ? 1 : r.capabilities.reversedDepthBuffer ? 2 : 0 };
    picture = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.calls <= 250 ? 2 : 4, count: lines ? 2 : 1, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    if (lines) (picture.textures[1].type = THREE.UnsignedByteType), (picture.textures[1].minFilter = picture.textures[1].magFilter = THREE.NearestFilter);
    (u.tColor.value = picture.textures[0]), (u.tFacing.value = lines ? picture.textures[1] : null), (u.tDepth.value = picture.depthTexture), u.uTexel.value.set(1 / w, 1 / h);
    if (corners) (shut = small(w >> 1, h >> 1, THREE.UnsignedByteType)), (shutting = pass(SHUT_FRAGMENT, lens, deep)), (u.tShut.value = shut.texture);
    if (bloom) {
      spills = Array.from({ length: SPILLS }, (_, i) => small(w >> (i + 1), h >> (i + 1), THREE.HalfFloatType));
      const from = { tFrom: { value: null }, uFrom: { value: new THREE.Vector2() }, uOver: over };
      (down = pass(DOWN_FRAGMENT, from)), (up = pass(UP_FRAGMENT, from, {}, { blending: THREE.AdditiveBlending, transparent: true })), (u.tBloom.value = spills[0].texture), (eye = [small(1, 1, THREE.HalfFloatType), small(1, 1, THREE.HalfFloatType)]), (opening = pass(EYE_FRAGMENT, eyes)), (looked = -1);
    }
    last = pass(LAST_FRAGMENT, u, { ...deep, ...(lines ? { LINES: 1, RINGS: l.line >= 1.8 && q.finish ? 2 : 1, PRESSED: l.line >= 1.8 && q.finish ? '0.5' : '1.0' } : {}), ...(corners ? { SHUT: 1 } : {}), ...(l.saturation > 1.1 ? { CLEAN: 1 } : {}), ...(bloom ? { BLOOM: 1 } : {}), ...(l.tone === 'film' ? { FILM: 1 } : {}), ...(l.smear > 0 && q.calls >= 2000 ? { SMEAR: 1 } : {}) });
  };
  return {
    render(r, scene, camera, now) {
      const { look: l, quality: q } = stage, to = r.getRenderTarget(), film = l.tone === 'film', plain = r.xr.isPresenting || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera || (q.calls <= 250 && l.line <= 0), tone = r.toneMapping, exposure = r.toneMappingExposure, expose = now.light.expose * l.bright;
      if (plain) {
        // (of what three.js has of its own this is nearest to the film and the print of it below, which are no single step)
        (r.toneMapping = film ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping), (r.toneMappingExposure = film ? expose * 0.7 : expose);
        return r.render(scene, camera), void ((r.toneMapping = tone), (r.toneMappingExposure = exposure));
      }
      to ? size.set(to.width, to.height) : r.getDrawingBufferSize(size);
      if (!picture || !last) build(r, size.x, size.y);
      else if (picture.width !== size.x || picture.height !== size.y) picture.setSize(size.x, size.y), shut?.setSize(size.x >> 1, size.y >> 1), spills.forEach((s, i) => s.setSize(Math.max(1, size.x >> (i + 1)), Math.max(1, size.y >> (i + 1)))), u.uTexel.value.set(1 / size.x, 1 / size.y);
      const draw = (m: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null): void => ((quad.material = m), r.setRenderTarget(into), r.render(quad, flat));
      const auto = r.autoClear, updates = r.shadowMap.autoUpdate;
      (r.toneMapping = THREE.NoToneMapping), (r.autoClear = true), r.setRenderTarget(picture!);
      l.line > 0 ? facing(r, picture!, () => r.render(scene, camera)) : r.render(scene, camera);

      // what comes after knows the picture only by its depth, and where the eye was
      const e = camera.projectionMatrix.elements, c = camera as THREE.PerspectiveCamera, high = (size.y / 1080) ** 0.6;
      u.uLens.value.set(c.near, c.far, 1 / e[0], 1 / e[5]), u.uTurn.value.copy(camera.matrixWorld), u.uEye.value.setFromMatrixPosition(camera.matrixWorld), (u.toneMappingExposure.value = expose);
      const { above: a, sun: b, to: way } = now.light, sky = (v: readonly number[]): number => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], open = Math.max(1e-5, (sky(a) + sky(b) * Math.max(way[1], 0.12)) * 0.2), { time } = now.state;
      // (on a small screen a line is thinner, but by less than the picture is; and it is never thinner than a point can show: it is paler instead)
      const line = l.line * high, line1 = Math.max(line, 1), ink = new THREE.Color(l.lineColor);
      u.uPen.value.set(line1, Math.min(1, Math.sqrt(line / line1)), l.lineOwn, l.surface === 'ink' ? 0.9 : 0.5), u.uInk.value.set(ink.r, ink.g, ink.b).divideScalar(expose), u.uLast.value.set(l.bloom, l.surface === 'real' ? 0.85 : 0.6, film ? 0.16 : 0.05, l.smear * 1.5 * high), u.uClean.value.set(l.saturation - 1, Math.min(1, Math.max(0, (Math.log2(0.022) - Math.log2(open)) / 2.4)));
      (r.autoClear = false), (r.shadowMap.autoUpdate = false);
      if (shut && shutting) draw(shutting, shut);
      if (down && up && opening) {
        for (let i = 0; i < SPILLS; i++) (down.uniforms.tFrom.value = i ? spills[i - 1].texture : picture!.textures[0]), down.uniforms.uFrom.value.set(1 / (size.x >> i || 1), 1 / (size.y >> i || 1)), i ? over.value.set(0, 0) : over.value.set(0.85 / expose, 0.12 * expose), draw(down, spills[i]);
        // (at once when it first looks; and somewhat even while the game's clock stands)
        eyes.uEyes.value.set(Math.log2(open), looked < 0 ? 1 : 1 - Math.exp(-1.4 * Math.min(0.5, Math.max(0.01, time - looked)))), (looked = Math.max(0, time)), (eyes.tFrom.value = spills[SPILLS - 1].texture), (eyes.tWas.value = eye[1].texture), draw(opening, eye[0]), (u.tEye.value = eye[0].texture), eye.reverse();
        for (let i = SPILLS - 1; i > 0; i--) (up.uniforms.tFrom.value = spills[i].texture), up.uniforms.uFrom.value.set(1 / spills[i].width, 1 / spills[i].height), draw(up, spills[i - 1]);
      }
      draw(last!, to);
      (r.autoClear = auto), (r.shadowMap.autoUpdate = updates), (r.toneMapping = tone);
    },
    restyle: drop,
    dispose: () => (drop(), card.dispose()),
  };
}
