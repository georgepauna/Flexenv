// The finish of a picture: exposure, how it is laid out on a screen, colour, light that spills, shade in corners, and the
// lines and strokes of a drawn look. A game with a pipeline of its own leaves it out: the light, the pigments and the
// hatching of a look are in the materials (`air.ts`). A phone, asked for a look without lines, draws straight to the screen.
import * as THREE from 'three';
import type { Now } from '../sky';
import { tellsLines } from './air';
import { AIR_GLSL, FACING_GLSL, NOISE_GLSL } from './shaders';
import type { Stage } from './types';

export interface Finish {
  /** Draws the scene, finished, to wherever the renderer is set to draw. Through glasses it is drawn straight there: exposed, and no more. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, now: Now): void;
  restyle(): void;
  dispose(): void;
}
const VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * What the depth of the picture says, as a number that goes evenly over the screen on anything flat, more for what is nearer and 0 where there is nothing: one over how far off a place is. By a camera without perspective (`uFlat`: from how far off
 * one with a common lens would see as much) it is that distance itself, turned round and measured by `uFlat`; `partOf` is what a difference of two is to be divided by, to say the same of both.
 */
const DEEP_GLSL = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec4 uLens; uniform mat4 uTurn; uniform vec3 uEye; uniform float uFlat;
float nearAt(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).r;
#if DEEP == 2
  if (uFlat > 0.0) return d <= 0.0 ? 0.0 : 1.0 + d * (uLens.y - uLens.x) / uFlat;
  return d <= 0.0 ? 0.0 : d * (uLens.y - uLens.x) / (uLens.x * uLens.y) + 1.0 / uLens.y;
#else
  if (uFlat > 0.0) return d >= 1.0 ? 0.0 : 1.0 + (1.0 - d) * (uLens.y - uLens.x) / uFlat;
#if DEEP == 1
  return d >= 1.0 ? 0.0 : 1.0 / max(exp2(d * log2(uLens.y + 1.0)) - 1.0, 1e-4);
#else
  return d >= 1.0 ? 0.0 : (uLens.y - d * (uLens.y - uLens.x)) / (uLens.x * uLens.y);
#endif
#endif
}
float partOf(float n) { return uFlat > 0.0 ? 1.0 : n; }
/* metres to it, as large as it is seen */
float farOf(float n) { return uFlat > 0.0 ? uFlat : 1.0 / max(n, 1e-7); }
/* in the eye's own frame */
vec3 seenAt(vec2 uv, float n) { vec2 p = (uv * 2.0 - 1.0) * uLens.zw; return uFlat > 0.0 ? vec3(p, (n - 1.0) * uFlat - uLens.y) : vec3(p, -1.0) / max(n, 1e-7); }`;

const LINES_GLSL = /* glsl */ `
uniform sampler2D tFacing; uniform vec4 uPen; uniform vec3 uInk;
/* what lines a point has and whose it is; under 0 where it is mixed of two, of which neither is right: then the two numbers do not go together (what is see-through says 1 with any, for it is laid over what is behind; grass 0) */
vec2 kindOf(vec2 b) { float v = floor(b.x * 255.0 + 0.5), k = floor(v / 64.0); return abs(b.y - toldTwice(v)) > 0.003 && b.y < 0.997 && (k > 0.0 || b.y > 0.003) ? vec2(-1.0) : vec2(k, v - k * 64.0); }
/* what would be seen at q if the flat thing at uv went on so far */
float onward(vec2 uv, vec2 q, float c, vec3 n, float lie) {
  return uFlat > 0.0 ? c - clamp(dot(n.xy, (q - uv) * 2.0 * uLens.zw) / max(n.z, 0.05), -2.0, 2.0) / uFlat : c * clamp(dot(n, vec3((q * 2.0 - 1.0) * uLens.zw, -1.0)) / lie, 0.5, 3.0);
}
/* how much of a line lies on a point: rgb the colour it has of its own, a how thick; and where what it goes round is */
vec4 lineAt(vec2 uv, vec2 px, out vec3 place) {
  float c = nearAt(uv); vec4 f0 = textureLod(tFacing, uv, 0.0); vec2 k0 = kindOf(f0.ba);
  // (a point at the rim, half of the one thing and half of the other, is told as far off as whichever a chance has it, and a slanted line would be a row of dots: it goes by the point beside it that is behind; beside grass with as much let pass as for grass)
  vec2 at = uv; if (c > 0.0 && k0.x < 0.0) { float grass = 3.0; for (int k = 0; k < 4; k++) { vec2 q = uv + (k < 2 ? vec2(float(k) * 2.0 - 1.0, 0.0) : vec2(0.0, float(k) * 2.0 - 5.0)) * px; float n = nearAt(q), kind = kindOf(textureLod(tFacing, q, 0.0).ba).x; if (n < c) (c = n), (at = q); if (kind > -0.5) grass = min(grass, kind); } f0 = textureLod(tFacing, at, 0.0); k0 = kindOf(f0.ba); if (grass < 0.5) k0.x = min(k0.x, 0.0); }
  if (c <= 0.0 || k0.x < 0.0) k0 = vec2(3.0, 99.0); vec3 n0 = facingOf(f0.rg);
  float fold = 0.0, quiet = 3.0, front = c, all = 0.0, leafy = 0.0, lie = min(dot(n0, vec3((at * 2.0 - 1.0) * uLens.zw, -1.0)), -0.01); vec2 frontAt = uv, sums = vec2(0.0), to_ = vec2(0.0);
  // (it lies on what is behind, as far out as the pen is wide; a pen presses harder on what is near)
  for (int j = 0; j < RINGS; j++) {
    float r = max(1.0, j == 0 ? uPen.x * PRESSED : uPen.x), sum = 0.0, was = 0.0, first = 0.0, runs = 0.0;
    for (int k = 0; k < 8; k++) {
      float hit = was, a = (float(k) + 0.25) * 0.785398163; was = 0.0; vec2 way = vec2(cos(a), sin(a)), to = way * r * px, q = uv + to, in_ = q + way * px; float w = min(nearAt(q), nearAt(in_));
      if (w <= 0.0) continue;
      // (what it is, is asked a point further in: at its rim it is mixed with what is behind; and what is but one point wide has no line)
      vec4 f = textureLod(tFacing, in_, 0.0); vec2 kq = kindOf(f.ba);
      if (kq.x < 0.0) continue;
      // (nor has a leaf that is no wider than the pen)
      if (kq.x < 1.5 && nearAt(q + way * (1.0 + 1.5 * r) * px) < 0.5 * (w + c)) continue;
      if (w > c && kq.x > 0.5) {
        // (leaves of one crown have no lines between them; two crowns have, if one stands well before the other. What goes on as it lies is no edge, however steep: by the way it faces, and by what is on the other side)
        float whose = kindOf(textureLod(tFacing, uv - to - way * px, 0.0).ba).y, same = kq.x > 2.5 ? 0.0 : max(step(abs(kq.y - k0.y), 0.5), step(abs(kq.y - whose), 0.5)), least = kq.x < 1.5 ? mix(0.05, 9.0, same) : kq.x < 2.5 ? mix(0.025, 0.045, same) : k0.x < 0.5 ? 0.1 : 0.02;
        float close = 1.0 / farOf(w), bend = min(w + min(nearAt(2.0 * at - q), c) - 2.0 * c, w - onward(at, q, c, n0, lie)) / partOf(w);
        float s = smoothstep(least, least * 2.4, bend) * (j == 0 ? 0.4 + 0.6 * smoothstep(1.0 / 260.0, 1.0 / 40.0, close) : smoothstep(1.0 / 120.0, 1.0 / 16.0, close)); sum += s; to_ += way * s; all += s; leafy += s * step(kq.x, 1.5); was = step(0.3, s); runs += was * (1.0 - hit); if (k == 0) first = was; if (s > 0.0 && w > front) (front = w), (frontAt = in_);
      }
      if (j == 0 && c > 0.0) quiet = min(quiet, kq.x), fold += step(1.5, kq.x) * smoothstep(0.22, 0.62, 1.0 - dot(n0, facingOf(f.rg))) * step(abs(w - c) / partOf(c), 0.06) * (kq.x < 2.5 ? 0.6 : 1.0);
    }
    // (a line goes by a leaf on one side of a point; where there are leaves on two of them it is a chink)
    if (leafy > 0.4 * all && runs - first * was > 1.5) sum = 0.0;
    sums = j == 0 ? vec2(sum) : vec2(sums.x, sum);
  }
  // a hand is never the same twice, and lifts from what is far off: by a place on the thing, so that it stays where it is
  place = uEye + mat3(uTurn) * seenAt(uv, max(front, 1e-5)); float off = farOf(max(front, 1e-5)), hand = patch3(place * exp2(-floor(log2(off))) * 14.0), thin = uPen.w * (smoothstep(0.62, 0.3, hand) * (1.2 + 2.4 * smoothstep(15.0, 150.0, off)));
  // (a chink between leaves has them all round it, and is not gone round. Whether it is leaves is told by most of what stands there and not by the nearest: of points that are mixed of two things one in a hundred is taken for a third)
  bool leaf = leafy > 0.4 * all; thin += leaf ? 0.9 : 0.0; vec2 e = smoothstep(vec2(0.8 + thin), vec2(2.6 + thin), sums); if (leaf) e *= 1.0 - smoothstep(vec2(4.6), vec2(6.0), sums); float edge = max(e.x, e.y);
  // (and a leaf has one where it is whole, some points in and to both sides: along what is finer than that it would be a row of dots)
  if (leaf && edge > 0.0) { vec2 n = to_ / max(length(to_), 1e-3); for (int k = 0; k < 6; k++) if (nearAt(uv + (n * (max(1.0, uPen.x) + (k < 3 ? 1.0 : 2.5)) + vec2(-n.y, n.x) * 2.0 * float(k % 3 - 1)) * px) < 0.5 * (front + c)) edge = 0.0; }
  // (no folds are drawn among grass: every blade would be a stroke)
  float inner = smoothstep(1.2, 3.4, fold) * step(1.5, k0.x) * step(k0.y, 98.0) * uPen.w * smoothstep(1.0 / 90.0, 1.0 / 25.0, 1.0 / farOf(c)) * step(0.5, quiet);
  return vec4(textureLod(tColor, frontAt, 0.0).rgb, max(edge, inner));
}`;

/** The brush: of four corners round a point the one with the least going on in it gives the colour, so edges stay and what is between them runs together. A corner is four by four points, read two by two. */
const SMEAR_GLSL = /* glsl */ `
vec3 smeared(vec2 uv, vec2 px) {
  float least = 1e9; vec3 best = vec3(0.0);
  for (int q = 0; q < 4; q++) {
    vec2 s = vec2(q == 1 || q == 2 ? -1.0 : 1.0, q > 1 ? -1.0 : 1.0); vec3 m = vec3(0.0); float a = 0.0, b = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec3 c = min(textureLod(tColor, uv + s * (vec2(i, j) * 2.0 + 0.5) * px, 0.0).rgb, vec3(16.0)); float l = dot(c, vec3(0.3, 0.59, 0.11)); l = l / (1.0 + l); m += c; a += l; b += l * l; }
    float v = b * 0.25 - a * a * 0.0625; if (v < least) (least = v), (best = m * 0.25);
  }
  return best;
}`;

/**
 * How a film and its print lay light out: what is as light as a grey card stays so, shade is let go deep, and white paper in the sun comes near white with something left over it. Each of the three colours by itself runs to white as film does and
 * turns blue to violet on the way; by the strongest of them alone it keeps its colour and never pales: half of each.
 */
const FILM_GLSL = /* glsl */ `
vec3 laidOut(vec3 x) {
  vec3 t = clamp(x / 0.2, 0.0, 1.0), low = 0.2 * pow(x / 0.2, vec3(1.45)), mid = 0.2 + 1.15 * (x - 0.2), high = 1.0 - 0.52 * exp(-2.2115 * (x - 0.4435)); t = t * t * (3.0 - 2.0 * t);
  return mix(low, mix(mid, high, step(0.4435, x)), t);
}
vec3 filmed(vec3 c) {
  float most = max(max(c.r, c.g), max(c.b, 1e-6)), top = laidOut(vec3(most)).x; return clamp(mix(laidOut(c), mix(c / most * top, vec3(top), 0.6 * clamp((most - 1.0) * 0.25, 0.0, 1.0)), 0.5), 0.0, 1.0);
}`;
const LAST_FRAGMENT = /* glsl */ `
#include <common>
#include <tonemapping_pars_fragment>
#define cameraPosition uEye
#define STANDS (uFlat > 0.0 ? uStands : uEye)
uniform sampler2D tColor, tBloom, tShut, tEye; uniform vec2 uTexel; uniform vec4 uLast; uniform vec3 uClean; uniform vec3 uDim; varying vec2 vUv;
${NOISE_GLSL}${DEEP_GLSL}${AIR_GLSL}${FACING_GLSL}
#ifdef LINES
${LINES_GLSL}
#endif
#ifdef SMEAR
${SMEAR_GLSL}
#endif
#ifdef FILM
${FILM_GLSL}
#endif
void main() {
  vec4 drawnAt = textureLod(tColor, vUv, 0.0); vec3 c = drawnAt.rgb; float n = nearAt(vUv); vec3 place = uEye + mat3(uTurn) * seenAt(vUv, max(n, 1e-4));
#ifdef SMEAR
  c = smeared(vUv, uTexel * uLast.w);
#endif
  // (under water there is no sky to the sides and below, only more water)
  if (n <= 0.0 && uUnder.z > 0.5) c = throughAir(c, place);
#ifdef SHUT
  float bare = clamp(drawnAt.a, 0.0, 1.0);
  if (n > 0.0 && bare > 0.0) {
    // (from the four nearest points of the smaller picture those that are as far off as this one)
    vec2 half2 = uTexel * 2.0, base = (floor(vUv / half2 - 0.5) + 0.5) * half2; float a = 0.0, all = 1e-4;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 q = base + vec2(i, j) * half2; float w = 1.0 / (0.05 + abs(nearAt(q + uTexel * 0.5) - n) / partOf(n) * 12.0); a += textureLod(tShut, q, 0.0).r * w; all += w; }
    c *= mix(1.0, a / all, uLast.y * bare * (1.0 - airGone(place)));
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
  c += textureLod(tBloom, vUv, 0.0).rgb * 0.16 * uLast.x;
#endif
  vec2 off = vUv - 0.5; c *= 1.0 - uLast.z * smoothstep(0.12, 0.62, dot(off, off) * 1.35);
  c = min(max(c, vec3(0.0)), vec3(64.0));
  if (uClean.y > 0.0) {
    // (by night an eye sees little colour, and what it sees is blue, as this look has its shade, but for what a lamp shines on: that is what is lighter than white is by the light of this night)
    float l = dot(c, vec3(0.16, 0.66, 0.18)), dim = uClean.y * (1.0 - smoothstep(2.5, 10.0, l * uClean.z)); c = mix(c, l * uDim, dim * 0.72) * (1.0 + 0.6 * dim);
  }
#ifdef BLOOM
  c *= exp2(textureLod(tEye, vec2(0.5), 0.0).r);
#endif
#ifdef FILM
  c = filmed(c * toneMappingExposure);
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
uniform sampler2D tColor; uniform vec2 uTexel; varying vec2 vUv;
${DEEP_GLSL}
void main() {
  // (from the middle of a point of the large picture: between two of them which is read is a matter of chance)
  vec2 uv = (floor(vUv / uTexel + 0.25) + 0.5) * uTexel; float n = nearAt(uv); gl_FragColor = vec4(1.0);
  vec3 p = seenAt(uv, n); vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y); float reach = 1.4, wide = min(reach / uLens.w * 0.5 * (uFlat > 0.0 ? 1.0 : n), 0.11);
  if (n <= 0.0 || wide < uTexel.y * 2.0) return;
  // (the way it faces, from whichever neighbour lies on the same thing)
  float l = nearAt(uv - dx), r = nearAt(uv + dx), d = nearAt(uv - dy), u = nearAt(uv + dy);
  vec3 a = abs(l - n) < abs(r - n) ? p - seenAt(uv - dx, l) : seenAt(uv + dx, r) - p, b = abs(d - n) < abs(u - n) ? p - seenAt(uv - dy, d) : seenAt(uv + dy, u) - p, f = normalize(cross(a, b));
  // four neighbours look four ways, and the finish takes the four together
  vec2 g = floor(mod(gl_FragCoord.xy, 2.0)); float turn = (g.x + g.y * 2.0) * 1.5707963 + 0.4, sum = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + 0.5) / 9.0, t = turn + float(i) * 2.39996; vec2 q = uv + vec2(cos(t) * uLens.w / uLens.z, sin(t)) * wide * k; if (q != clamp(q, 0.0, 1.0)) continue;
    // (how much what stands there counts is how opaque it has left the picture: grass is no wall)
    vec3 v = seenAt(q, nearAt(q)) - p; float s = dot(v, v), rises = dot(v, f) - 0.004 * farOf(n); if (rises > 0.0) sum += min(textureLod(tColor, q, 0.0).a, 1.0) * rises / (s + 0.03) * smoothstep(reach * reach, 0.0, s);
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
/** How far an eye opens in a wood, and shuts (hardly) on snow: by how much darker or lighter what it sees is than open country at that hour, half of what is past the ordinary (a drawn wood is no place to be in the dark: there, sooner), and in its own time. A meadow with trees round it is ordinary: were it not, its grass would be as light as straw. */
const EYE_FRAGMENT = /* glsl */ `
uniform sampler2D tFrom, tWas; uniform vec3 uEyes;
void main() {
  float l = 0.0; for (int j = 0; j < 6; j++) for (int i = 0; i < 8; i++) l += textureLod(tFrom, (vec2(i, j) + 0.5) / vec2(8.0, 6.0), 0.0).a / 48.0;
  gl_FragColor = vec4(mix(textureLod(tWas, vec2(0.5), 0.0).r, clamp((uEyes.x - l + 0.3) * 0.5, -0.15, 0.0) + clamp((uEyes.x - l - uEyes.z) * 0.5, 0.0, 1.0), uEyes.y), 0.0, 0.0, 1.0);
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

/** Whether a look is drawn straight to the screen at a quality, without a picture between that a finish or the water could look into. */
export const straight = ({ look, quality }: Pick<Stage, 'look' | 'quality'>): boolean => quality.calls <= 250 && look.line <= 0;

/**
 * The finish of a stage's look. What it reads of its pictures for each point of the screen, so that one can choose: 2 for exposure and colour alone; shade in corners 12 to 14 more; light that spills and the eye 7; a brush (`smear`) 16; lines
 * 26 to 42, and from `medium` up where they are 1.8 wide or more, twice that. So `lowpoly` has 9, `real` and `natural` 22, `painted` 38, `toon` up to 51 and `ink` up to 104, and at the rims of things 10 more. `low` has none but the first and the lines, a phone none at all but the lines.
 */
export function makeFinish(stage: Pick<Stage, 'look' | 'quality' | 'air'>): Finish {
  const card = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), quad = new THREE.Mesh(card), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new THREE.Vector2();
  quad.frustumCulled = false;
  const lens = { tDepth: { value: null as THREE.Texture | null }, uLens: { value: new THREE.Vector4() }, uTurn: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uFlat: { value: 0 }, uTexel: { value: new THREE.Vector2() }, tColor: { value: null as THREE.Texture | null } };
  const u = { ...stage.air.uniforms, ...lens, tFacing: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, tShut: { value: null as THREE.Texture | null }, tEye: { value: null as THREE.Texture | null }, toneMappingExposure: { value: 1 },
    uPen: { value: new THREE.Vector4() }, uInk: { value: new THREE.Vector3() }, uLast: { value: new THREE.Vector4() }, uClean: { value: new THREE.Vector3() }, uDim: { value: new THREE.Vector3() } }, over = { value: new THREE.Vector2() }, eyes = { tFrom: { value: null as THREE.Texture | null }, tWas: { value: null as THREE.Texture | null }, uEyes: { value: new THREE.Vector3() } };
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
    last = pass(LAST_FRAGMENT, u, { ...deep, ...(lines ? { LINES: 1, RINGS: l.line >= 1.8 && q.finish ? 2 : 1, PRESSED: l.line >= 1.8 && q.finish ? '0.5' : '1.0' } : {}), ...(corners ? { SHUT: 1 } : {}), ...(l.saturation > 1.1 ? { CLEAN: 1 } : {}), ...(bloom ? { BLOOM: 1 } : {}), ...(l.tone === 'film' ? { FILM: 1 } : {}), ...(l.smear > 0 && q.finish ? { SMEAR: 1 } : {}) });
  };
  return {
    render(r, scene, camera, now) {
      const { look: l } = stage, to = r.getRenderTarget(), film = l.tone === 'film', plain = r.xr.isPresenting || straight(stage), tone = r.toneMapping, exposure = r.toneMappingExposure, expose = now.light.expose * l.bright;
      if (plain) {
        // (of what three.js has of its own this is nearest to the film below: on a sunny meadow they are 5 of 255 apart)
        (r.toneMapping = film ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping), (r.toneMappingExposure = film ? expose * 0.9 : expose);
        return r.render(scene, camera), void ((r.toneMapping = tone), (r.toneMappingExposure = exposure));
      }
      to ? size.set(to.width, to.height) : r.getDrawingBufferSize(size);
      if (!picture || !last) build(r, size.x, size.y);
      else if (picture.width !== size.x || picture.height !== size.y) picture.setSize(size.x, size.y), shut?.setSize(size.x >> 1, size.y >> 1), spills.forEach((s, i) => s.setSize(Math.max(1, size.x >> (i + 1)), Math.max(1, size.y >> (i + 1)))), u.uTexel.value.set(1 / size.x, 1 / size.y);
      const draw = (m: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null): void => ((quad.material = m), r.setRenderTarget(into), r.render(quad, flat));
      const auto = r.autoClear, updates = r.shadowMap.autoUpdate;
      (r.toneMapping = THREE.NoToneMapping), (r.autoClear = true), r.setRenderTarget(picture!);
      // (what is blended in a way of its own says by how opaque it is what the finish asks; on a canvas the page would show through it)
      const tells = [...stage.air.tells].map(([m, low]) => { const { blendSrcAlpha: from, blendDstAlpha: onto } = m; (m.blendSrcAlpha = low ? THREE.ZeroFactor : THREE.OneFactor), (m.blendDstAlpha = THREE.ZeroFactor); return () => ((m.blendSrcAlpha = from), (m.blendDstAlpha = onto)); });
      try {
        l.line > 0 ? facing(r, picture!, () => r.render(scene, camera)) : r.render(scene, camera);
      } finally {
        tells.forEach((back) => back());
      }

      // what comes after knows the picture only by its depth, and where the eye was
      const e = camera.projectionMatrix.elements, c = camera as THREE.PerspectiveCamera, high = (size.y / 1080) ** 0.6;
      u.uLens.value.set(c.near, c.far, 1 / e[0], 1 / e[5]), u.uTurn.value.copy(camera.matrixWorld), u.uEye.value.setFromMatrixPosition(camera.matrixWorld), (u.uFlat.value = (camera as THREE.OrthographicCamera).isOrthographicCamera ? 1.92 / e[5] : 0), (u.toneMappingExposure.value = expose);
      const { above: a, sun: b, to: way } = now.light, sky = (v: readonly number[]): number => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], open = Math.max(1e-5, (sky(a) + sky(b) * Math.max(way[1], 0.12)) * 0.2), { time } = now.state;
      // (on a small screen a line is thinner, but by less than the picture is; and it is never thinner than a point can show: it is paler instead)
      const line = l.line * high, line1 = Math.max(line, 1), ink = new THREE.Color(l.lineColor), { r: sr, g: sg, b: sb } = new THREE.Color(l.shadow), deep = Math.max(1e-3, sky([sr, sg, sb]));
      u.uPen.value.set(line1, Math.min(1, Math.sqrt(line / line1)), l.lineOwn, l.surface === 'ink' ? 0.9 : 0.5), u.uInk.value.set(ink.r, ink.g, ink.b).divideScalar(expose), u.uLast.value.set(l.bloom, l.surface === 'real' ? 0.85 : 0.6, film ? 0.16 : 0.05, l.smear * 1.6 * high), u.uDim.value.set(Math.sqrt(sr / deep), Math.sqrt(sg / deep), Math.sqrt(sb / deep)), u.uClean.value.set(l.saturation - 1, Math.min(1, Math.max(0, (Math.log2(0.022) - Math.log2(open)) / 2.4)), 1 / open);
      (r.autoClear = false), (r.shadowMap.autoUpdate = false);
      if (shut && shutting) draw(shutting, shut);
      if (down && up && opening) {
        for (let i = 0; i < SPILLS; i++) (down.uniforms.tFrom.value = i ? spills[i - 1].texture : picture!.textures[0]), down.uniforms.uFrom.value.set(1 / (size.x >> i || 1), 1 / (size.y >> i || 1)), i ? over.value.set(0, 0) : over.value.set(0.85 / expose, 0.12 * expose), draw(down, spills[i]);
        // (at once when it first looks; and somewhat even while the game's clock stands)
        eyes.uEyes.value.set(Math.log2(open), looked < 0 ? 1 : 1 - Math.exp(-1.4 * Math.min(0.5, Math.max(0.01, time - looked))), film ? 0.9 : 0.35), (looked = Math.max(0, time)), (eyes.tFrom.value = spills[SPILLS - 1].texture), (eyes.tWas.value = eye[1].texture), draw(opening, eye[0]), (u.tEye.value = eye[0].texture), eye.reverse();
        for (let i = SPILLS - 1; i > 0; i--) (up.uniforms.tFrom.value = spills[i].texture), up.uniforms.uFrom.value.set(1 / spills[i].width, 1 / spills[i].height), draw(up, spills[i - 1]);
      }
      draw(last!, to);
      (r.autoClear = auto), (r.shadowMap.autoUpdate = updates), (r.toneMapping = tone);
    },
    restyle: drop,
    dispose: () => (drop(), card.dispose()),
  };
}
