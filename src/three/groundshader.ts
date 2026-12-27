// How ground is painted: what lies there mixed by which stands highest, so that stones stick out of sand and not through a
// haze; pictures shifted about so that none is seen to repeat; cliffs drawn from the side; then snow, wet and puddles as the
// moment has them, and far off the woods that nobody plants there. What a tile carries at its vertices is told in `src/mesh/tile.ts`.
import * as THREE from 'three';
import { FOLD, RAGGED } from '../mesh/tile';
import { LEVEL } from '../sky/lying';
import { BARE, NOISES, noises as pictures } from '../paint/ground';
import type { Dress } from './air';
import { SURFACES_GLSL } from './surfaces';

/** The core's pictures of noise and of a wood's crowns, made once for the page. */
let made: { blots: THREE.DataTexture; crowns: THREE.DataTexture } | null = null;
export function noises(): { blots: THREE.DataTexture; crowns: THREE.DataTexture } {
  if (made) return made;
  const { blots, crowns } = pictures(), picture = (d: Uint8Array): THREE.DataTexture => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, NOISES, NOISES);
    (t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.generateMipmaps = true), (t.minFilter = THREE.LinearMipmapLinearFilter), (t.magFilter = THREE.LinearFilter), (t.anisotropy = 4), (t.needsUpdate = true);
    return t;
  };
  return (made = { blots: picture(blots), crowns: picture(crowns) });
}
/** Metres the picture of crowns covers. */
const WOOD = 88;

export interface GroundLook {
  /** Told apart by facets, each of one colour. */
  facet: boolean;
  /** Whether nothing stands out of it, a stone or a tuft: ground that is drawn and not made. */
  plain: boolean;
  /** How many surfaces are mixed at a place, of how many a tile has; whether steep rock is drawn from its sides; whether what is close is drawn finer than its picture. */
  mixes: number;
  sides: boolean;
  close: boolean;
  /** How many times longer than wide what a point of the screen covers may be before its picture blurs: what the pictures' `anisotropy` is. */
  stretch: number;
}
export type GroundUniforms = Record<'uEye' | 'uFrom' | 'uFarWood' | 'uPlace' | 'uWoods' | 'uGround' | 'uShore' | 'uSnowLayer' | 'uBlots' | 'uCrowns' | 'uFacets', THREE.IUniform>;

const PUT = /* glsl */ `
varying mediump vec4 vShareA, vShareB, vLies, vLands; flat varying uvec4 vLayers;
#ifdef WOODED
varying mediump vec4 vWood; varying mediump float vHides;
#endif`;
const VERTEX_HEAD = /* glsl */ `
attribute vec2 above; attribute float morph; attribute vec4 shareA, shareB, overA, overB, lies, lands, wood; attribute uvec4 layers; attribute vec4 tile, facet;
uniform vec4 uEye; uniform vec3 uFrom; uniform vec2 uFarWood, uPlace; uniform highp sampler2D uWoods; uniform sampler2D uBlots;
float eyeFar() { return length(vec3(position.x - uEye.x, uEye.y, position.z - uEye.z)); }
/* 0 as this level has it, 1 as the next one up, which it is by the time that takes its place */
float slidBy() { return clamp((eyeFar() / (uEye.w * tile.x) - 0.7) / 0.28, 0.0, 1.0); }
/* (past the place's edge nobody plants a tree at all, so there the woods begin much nearer) */
float topAt(vec2 p) { return textureLod(uBlots, p / 47.0, 0.0).r; }
/* tops of many heights, which slide with the level as the ground does: a point that the next one up lacks goes to the middle of the two it lies between there */
float topsAt() {
  int m = int(tile.w) + 1, id = gl_VertexID; float own = topAt(position.xz); if (id >= m * m) return own;
  ivec2 odd = ivec2(id % m, id / m) & 1; if (odd == ivec2(0)) return own;
  vec2 d = vec2(odd) * facet.z; if (odd == ivec2(1)) d.y = -d.y; return mix(own, 0.5 * (topAt(position.xz + d) + topAt(position.xz - d)), slidBy());
}
float woodAt() { vec2 from = tile.y > 1.5 ? vec2(0.1, 0.24) * uFarWood.y : uFarWood; return min(tile.y, 1.0) * lands.w * smoothstep(from.x, from.y, distance(position, uFrom)); }
/* (a grove that one point of a fine lattice stands for would be a pointed tent: it lies low, unless there is more of the wood about) */
float massed() { return mix(clamp(facet.z * (1.0 + slidBy()) / 32.0, 0.3, 1.0), 1.0, smoothstep(0.2, 0.5, wood.z)); }
/* how much of its height it has: past the place's edge none where that begins, unless the wood within stands as high there, or one would look in under it */
float woodRises() { vec2 past = abs(position.xz) - uPlace; return tile.y > 1.5 ? max(smoothstep(0.0, 30.0, max(past.x, past.y)), smoothstep(uFarWood.x, uFarWood.y, distance(position, uFrom))) : 1.0; }
`;
const SLIDE = /* glsl */ `transformed.y = mix(position.y, morph, slidBy());`;
/** What moves the ground's shape, for its shadow as for itself. */
export const groundShape = (s: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, own: GroundUniforms): void => {
  Object.assign(s.uniforms, own);
  s.vertexShader = s.vertexShader.replace('#include <common>', () => `#include <common>\nattribute float morph; attribute vec4 tile; uniform vec4 uEye;
float slidBy() { return clamp((length(vec3(position.x - uEye.x, uEye.y, position.z - uEye.z)) / (uEye.w * tile.x) - 0.7) / 0.28, 0.0, 1.0); }`).replace('#include <begin_vertex>', () => `#include <begin_vertex>\n${SLIDE}`);
};

const FRAGMENT_HEAD = /* glsl */ `${SURFACES_GLSL}
uniform sampler2D uBlots, uCrowns; uniform vec4 uGround; uniform vec3 uShore; uniform vec2 uFarWood; uniform float uSnowLayer;
#ifdef FACET
uniform highp sampler2DArray uFacets; varying vec2 vGrid; flat varying vec4 vTile;
#endif
/* What is found out about a place before light falls on it.
   (Colours and the like are short numbers, what is found is laid together with the next at once, and nothing is asked before it is wanted: the less each point of the screen has to keep in hand, the more of them a small card does at a time, and with all three surfaces and all three sides kept to the end it did an eighth of what it can) */
struct Found { mediump vec3 color; mediump float high; mediump float rough; mediump float shut; mediump vec3 way; };
vec3 groundWay; mediump float groundShut = 1.0, groundRough = 0.9, groundGlint = 0.0, groundWood = 0.0; mediump vec3 stepX, stepY; float foot;
void sheetAt(float layer, vec2 p, vec2 px, vec2 py, float metres, float loose, out mediump vec4 c, out mediump vec4 d) {
  const vec2 SHIFT = vec2(0.7548777, 0.5698403); vec2 uv = p / metres; px /= metres; py /= metres;
  float n = loose > 0.5 ? textureLod(uBlots, uv * 0.13, 0.0).a * 7.0 : 0.0, i = floor(n), t = loose > 0.5 ? smoothstep(0.36, 0.64, n - i) : 0.0;
  // (nearer than this to one of the two nothing of the other is seen, however high it stands)
  uv += i * SHIFT; if (t > 0.9405) { uv += SHIFT; t = 0.0; }
  c = textureGrad(uColors, vec3(uv, layer), px, py); d = textureGrad(uDetails, vec3(uv, layer), px, py);
  if (t > 0.0595) {
    // (where it goes over from one shift to the next, what stands higher of the two is seen, as if they lay among one another)
    uv += SHIFT; mediump vec4 c2 = textureGrad(uColors, vec3(uv, layer), px, py), d2 = textureGrad(uDetails, vec3(uv, layer), px, py);
    t = smoothstep(0.25, 0.75, t + (c2.a - c.a) * 1.6 * (1.0 - abs(t * 2.0 - 1.0))); c = mix(c, c2, t); d = mix(d, d2, t);
  }
}
/* A surface's picture from above and, where it lies on what is steep, from the sides; of two sides that meet what stands higher is seen, for beds drawn through one another are no rock. */
void pictured(float metres, mediump vec2 q, vec3 at, mediump vec3 w, float layer, out mediump vec4 c, out mediump vec4 d, out mediump vec3 way) {
  if (SIDES && q.x > 0.5) {
    mediump float top = -9.0, sum = 0.0; c = d = vec4(0.0); way = vec3(0.0);
    for (int side = 0; side < 3; side++) {
      mediump float much = side == 0 ? w.y : side == 1 ? w.x : w.z; if (much <= 0.08) continue;
      mediump vec4 c1, d1; sheetAt(layer, side == 0 ? at.xz : side == 1 ? at.zy : at.xy, side == 0 ? stepX.xz : side == 1 ? stepX.zy : stepX.xy, side == 0 ? stepY.xz : side == 1 ? stepY.zy : stepY.xy, metres, q.y, c1, d1);
      much += c1.a * 0.35; mediump float keeps = clamp(1.0 + (top - much) / 0.12, 0.0, 1.0), comes = clamp(1.0 + (much - top) / 0.12, 0.0, 1.0); mediump vec2 n = (d1.xy * 2.0 - 1.004) * comes;
      c = c * keeps + c1 * comes; d = d * keeps + d1 * comes; way = way * keeps + (side == 0 ? vec3(n.x, 0.0, n.y) : side == 1 ? vec3(0.0, n.y, n.x) : vec3(n, 0.0)); sum = sum * keeps + comes; top = max(top, much);
    }
    c /= sum; d /= sum; way /= sum; return;
  }
  sheetAt(layer, at.xz, stepX.xz, stepY.xz, metres, q.y, c, d); mediump vec2 n = d.xy * 2.0 - 1.004; way = vec3(n.x, 0.0, n.y);
}
/* how much of a picture is still seen: none of it once a point of the screen covers a third of it */
mediump float seenOf(float metres) { return 1.0 - smoothstep(0.14, 0.36, foot / metres); }
Found lying(float layer, vec3 at, mediump vec3 face, mediump vec4 blot, mediump float broad) {
  vec4 k_ = kindOf(layer, 0); float metres = k_.x; mediump vec3 k = k_.yzw, q = kindOf(layer, 1).xyz; mediump vec4 m = kindOf(layer, 2); Found f;
  f.color = m.rgb; f.high = 0.5 * k.x; f.rough = k.y; f.shut = 1.0; f.way = vec3(0.0);
  vec3 w = abs(face); mediump vec3 over = vec3(1.0);
  // (from above only what is hardly steep: a rock's beds lie level, and from above they would run down its slopes)
  w *= w; float up = w.y * w.y * w.y * 0.12, side = w.x + w.z; side *= side * side; w.xz *= w.xz; w.xz *= w.xz; w.xz *= side / ((side + up) * max(w.x + w.z, 1e-9)); w.y = up / (side + up);
  if (m.a > 0.5 || SIDES && q.x > 0.5) over = overOf(layer);
  // rock has its cracks and beds at every size: from farther off the same is seen again, larger, and from the far side of a valley once more, as walls and buttresses
  for (int n = 0; n < (SIDES && q.x > 0.0 ? 3 : 1); n++) {
    float many = n == 0 ? 1.0 : n == 1 ? 6.7 : 44.89, size = metres * many; mediump float much = k.z * seenOf(size) * (n == 0 ? uGround.x : q.x * mix(uGround.x, 1.0, 0.5) * uGround.z * smoothstep(0.012, 0.06, foot * 6.7 / size));
    if (much <= 0.0) continue;
    mediump vec4 c, d; mediump vec3 way; pictured(size, q.xy, n == 0 ? at : at + many * 2.5, w, layer, c, d, way);
    if (n == 0) { if (m.a > 0.5) c.rgb *= m.rgb * over; f.color = mix(m.rgb, c.rgb, much); f.high = mix(f.high, c.a * k.x, k.z); f.rough = mix(f.rough, d.z, much); f.shut = mix(1.0, d.w, much); f.way = way * much; }
    else { f.color *= mix(vec3(1.0), c.rgb * over, much * 0.8); f.shut *= mix(1.0, d.w, much); f.way += way * much * 1.1; f.high = mix(f.high, c.a * k.x, much * 0.6); }
  }
  // from place to place it goes over towards its other colour, and is lighter and darker
  int own = int(q.z) & 1; mediump float n = blot[own] * 0.45 + broad * 0.55; f.color *= mix(turnedOf(layer), otherOf(layer), smoothstep(mix(0.53, 0.36, uGround.z), mix(0.58, 0.74, uGround.z), n) * 0.85) * (1.0 + (0.24 * blot[own + 1] - 0.12) * uGround.z);
  return f;
}
/* the three largest, each with whose it is, and how much the largest of the rest has. (Chosen and never jumped over: jumps are what a small card is slowest at) */
void most(inout mediump vec4 W, inout mediump vec4 L, mediump float w, mediump float l) {
  bvec3 over = greaterThan(vec3(w), W.xyz); mediump vec3 was = W.xyz, whose = L.xyz; W.w = max(W.w, over.z ? was.z : w);
  W.xyz = vec3(over.x ? w : was.x, over.x ? was.x : over.y ? w : was.y, over.y ? was.y : over.z ? w : was.z); L.xyz = vec3(over.x ? l : whose.x, over.x ? whose.x : over.y ? l : whose.y, over.y ? whose.y : over.z ? l : whose.z);
}
/* stars in fresh snow: grains as large as a point of the screen, one in many of which stands just so */
float glints(vec3 at, vec3 half_) {
  float size = exp2(ceil(log2(max(foot, 0.0012) * 1.2))); ivec2 c = ivec2(floor(at.xz / size)); uint h = placeHash(77u, c);
  vec3 n = normalize(vec3(float(h & 1023u) / 511.5 - 1.0, 1.1, float((h >> 10) & 1023u) / 511.5 - 1.0)); return smoothstep(0.9965, 0.9995, dot(n, half_)) * step(0.75, float(h >> 24) / 255.0);
}
mediump vec4 four(uint v) { return vec4(uvec4(v, v >> 8, v >> 16, v >> 24) & 255u); }
/* how far the border of each surface is pushed about here: by its own number, so that two tiles agree */
mediump vec4 wander(vec4 n, vec3 b) { b -= 0.5; return max(1.0 + 1.5 * (cos(n * 2.399) * b.x + sin(n * 2.399) * b.y + cos(n * 1.71 + 1.0) * b.z) * uGround.z, 0.1); }
`;

/** Snow, wet and puddles of the moment over what was found, and the woods past where trees are drawn. Wants `at`, `face` and `found`. */
const MOMENT = /* glsl */ `
// (at the rim of a triangle seen from its edge a point of the screen may lie outside it, and what goes across it runs away there)
mediump vec4 lands = clamp(vLands, 0.0, 1.0), lies = clamp(vLies, 0.0, 1.0);
mediump float up = face.y, roof = step(0.001, lies.y), clear = 1.0 - uGround.w;
{ // the light that the country round lets come there
  mediump float o = mix(0.42, 1.0, lands.x); found.shut *= o; found.color *= mix(0.86, 1.0, lands.x); }
// wet: by rain, by damp ground, and where water washes it
mediump float washed = lands.y * smoothstep(uShore.x, uShore.x - uShore.y * 0.7, at.y + (blot.r - 0.5) * 0.25 * uShore.y) * step(at.y, 6.0);
mediump float green = kindOf(L.x, 1).w, wet = clamp(max(max(uWet.x * roof, lies.w), max(washed, smoothstep(0.35, 0.95, lands.z + (blot.g - 0.5) * 0.3))), 0.0, 1.0), dull = smoothstep(0.25, 0.9, found.rough);
found.color *= mix(vec3(1.0), mix(vec3(0.52, 0.53, 0.56), vec3(0.8, 0.83, 0.8), green), wet * dull * 0.92); found.rough = mix(found.rough, min(found.rough, 0.34), wet * 0.8 * dull);
if (FALLEN && uWet.y > 0.0) {
  float pool = smoothstep(${LEVEL[0]}, ${LEVEL[1]}, up) * smoothstep(0.0, 0.14, lies.z - 0.82 + 0.55 * uWet.y) * roof, hold = found.high / max(deepest, 0.02), over = smoothstep(0.0, 0.16, pool * 1.25 - hold * 0.8 - 0.12 - 0.5 * green);
  // (water stands level whatever is under it, and shows the sky)
  found.color = mix(found.color, found.color * vec3(0.42, 0.44, 0.47), over); found.rough = mix(found.rough, 0.07, over); found.way *= 1.0 - over; face = normalize(mix(face, vec3(0.0, 1.0, 0.0), over)); found.shut = mix(found.shut, 1.0, over * 0.6);
}
if (FALLEN && uFrost.x > 0.0) {
  // hard frost: on what stands out of the ground first, more of it on what grows than on earth, and less where trees or a roof keep the sky off. From afar it is so much of all of it
  float much = frostLeft(face, hillsLit(at)) * smoothstep(0.2, 0.6, up) * min(1.0, lies.y * ${(FOLD * 1.2).toFixed(2)}), out_ = smoothstep(0.3, 0.85, found.high / max(deepest, 0.02));
#ifdef PLAIN
  // (nothing stands out of drawn ground)
  out_ = 0.28;
#endif
  if (much > 0.0) {
    float s = mix(0.12 + 0.88 * out_, 0.5, smoothstep(0.006, 0.06, foot)) * mix(0.8, 1.1, green) * (0.7 + 0.6 * blot.b); s = min(s, 0.88) * much;
#ifndef FACET
    // (needles of ice, as large as grains of sand)
    if (foot < 0.006) s *= mix(1.0, 0.55 + 0.9 * texture2D(uBlots, at.xz * 2.7).b, 1.0 - smoothstep(0.002, 0.006, foot));
#endif
    found.color = mix(found.color, RIMED, s); found.rough = mix(found.rough, 0.82, s); found.shut = mix(found.shut, 1.0, s * 0.3); groundGlint = s * 0.5 * clear;
  }
}
if (FALLEN && uSnow.x > 0.0 && up > 0.55) {
  // (on a rock it lies along the ledges and not in its walls, whatever the whole face does)
  float on = uSnow.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, at.y - uSnow.y + (lies.x - 0.5) * ${(2 * RAGGED).toFixed(1)}), lie = smoothstep(0.6, 0.8, mix(up, normalize(face + found.way * uGround.y).y, 0.7));
  // so deep, and what stands higher than that looks out of it; thin snow lies in patches; from afar what counts is how much of the ground it hides
  float deep = uSnow.x * on * lie * lies.y * ${FOLD.toFixed(2)}, thin = deep + (blot.b - 0.5) * min(deep, 0.08) * 1.7 * uGround.z, away = smoothstep(0.01, 0.12, foot), s = mix(smoothstep(0.0, 0.3, (thin - found.high * 0.55) / (thin + 0.006)), smoothstep(0.0, 1.0, thin / (0.55 * deepest + 0.02)), away) * step(0.001, deep);
#ifdef FACET
  s = step(0.45, s);
#else
  if (uShade.x > 1.5) s = smoothstep(0.46, 0.54, s);
#endif
  if (s > 0.0) {
    Found snow = lying(uSnowLayer, at, vec3(0.0, 1.0, 0.0), blot, broad); snow.color = mix(snow.color, vec3(0.86, 0.90, 0.95), 0.35);
    found.color = mix(found.color, snow.color * mix(vec3(0.9), vec3(1.0), lands.x), s); found.rough = mix(found.rough, snow.rough, s); found.shut = mix(found.shut, mix(0.75, 1.0, lands.x), s); found.way = mix(found.way * (1.0 - s * 0.6), snow.way, s * smoothstep(0.02, 0.15, deep)); groundGlint = s * clear;
  }
}
#ifdef WOODED
vec4 wood = clamp(vWood, 0.0, 1.0);
if (wood.a > 0.003) {
  // (woods are told at points some thirty metres apart, and their edge would run straight from one to the next. Through bare crowns one sees the ground from above, and from the side the next crowns)
  float open = clamp(1.0 - vHides, 0.0, 1.0), bare = smoothstep(0.0, ${(1 - BARE).toFixed(2)}, open); vec4 c = texture2D(uCrowns, at.xz / ${WOOD.toFixed(1)}); float edge = wood.a + (texture2D(uBlots, at.xz / 210.0).g + 0.6 * texture2D(uBlots, at.zx / 77.0).b - 0.8) * 1.1 * smoothstep(0.0, 0.2, wood.a) * (1.0 - smoothstep(0.45, 0.85, wood.a)), s = smoothstep(0.0, 0.3, edge * 1.25 - (1.0 - c.b) * 0.42) * (1.0 - pow(open, 1.0 / max(toEye(at).y, 0.15)));
  // (light goes down among crowns and little of it comes back: a wood is darker than its leaves, most between its trees, but where a look keeps shade light. No two of those are of one green. Snow lies on all of the drawn twigs, and on the tops of crowns that are one lump)
  vec3 leaf = wood.rgb * mix(vec3(0.86, 0.98, 1.0), vec3(1.16, 1.04, 0.74), c.a) * (mix(0.42, 0.25, clear) + bare * mix(0.12, 0.2, clear) + 0.54 * c.b * sqrt(c.b)) * (0.8 + 0.4 * fract(c.a * 7.0)) * (0.84 + 0.32 * blot.g); float white = uSnow.x > 0.0 ? smoothstep(0.004, 0.05, uSnow.x * smoothstep(-45.0, 110.0, at.y - uSnow.y + (lies.x - 0.5) * ${(2 * RAGGED).toFixed(1)})) * mix(mix(0.62, 0.92, clear) * mix(c.b, 1.0, 0.5), mix(0.42, 0.95, clear) * mix(c.b, 1.0, 0.15), bare) : 0.0;
  found.color = mix(found.color, mix(leaf, vec3(0.80, 0.86, 0.94), white), s); found.rough = mix(found.rough, 0.95, s); found.shut = mix(found.shut, mix(0.7 + 0.3 * c.b, 1.0, white * 0.8) * mix(0.6, 1.0, lands.x), s);
  // (round crowns have sides that a low sun shines on, and leaves let it through to whoever stands on the other side: a wood is as bright from there)
  vec2 n = c.xy * 2.0 - 1.004; face = normalize(mix(face, normalize(face * 0.55 + vec3(uSunTo.x * 0.36, 0.45, uSunTo.z * 0.36)), s)); found.way = mix(found.way, vec3(n.x, 0.0, n.y) * 0.8 * uGround.z, s); groundGlint *= 1.0 - s; groundWood = s;
}
#endif
`;
const FIND = /* glsl */ `
{
vec3 at = vPlace; vec3 face = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz); stepX = clamp(dFdx(at), -99.0, 99.0); stepY = clamp(dFdy(at), -99.0, 99.0); { float a = length(stepX), b = length(stepY); foot = max(min(a, b), max(a, b) / STRETCH); }
// (three sizes of spots, askew to one another so that none is seen to come again; from afar the finest goes)
mediump vec4 blot = mix(texture2D(uBlots, at.xz / 41.0 + vec2(0.13, 0.41)), texture2D(uBlots, mat2(0.8, 0.6, -0.6, 0.8) * at.xz / 233.0), 0.45 + 0.4 * smoothstep(0.03, 0.4, foot)); blot = clamp((blot - 0.5) * 1.25 + 0.5, 0.0, 1.0); mediump float broad = texture2D(uBlots, at.zx / 610.0).r, deepest = 0.0; Found found = Found(vec3(0.0), 0.0, 0.0, 0.0, vec3(0.0));
// (borders wander by more than the lattice they are told on)
mediump vec4 W = vec4(0.0), L = vec4(0.0), sA = clamp(vShareA, 0.0, 1.0) * wander(four(vLayers.z), blot.rgb), A = four(vLayers.x);
most(W, L, sA.x, A.x); most(W, L, sA.y, A.y); most(W, L, sA.z, A.z); most(W, L, sA.w, A.w);
if (vLayers.y != 0xffffffffu) { mediump vec4 sB = clamp(vShareB, 0.0, 1.0) * wander(four(vLayers.w), blot.rgb), B = four(vLayers.y); most(W, L, sB.x, B.x); most(W, L, sB.y, B.y); most(W, L, sB.z, B.z); most(W, L, sB.w, B.w); }
// (what is left out is taken from the rest, so that nothing jumps where it changes places with one of them; not all of it, or where all are alike nothing would be left)
mediump vec3 w; if (MIXES > 2) { W.xyz -= W.w * 0.98; w = W.xyz / max(W.x + W.y + W.z, 1e-4); } else { W.xy -= W.z * 0.98; w = vec3(W.xy, 0.0) / max(W.x + W.y, 1e-4); }
{
  mediump float soft = max(mix(0.04, 0.12, uGround.z), 1.5 * fwidth(w.x)), far = smoothstep(0.015, 0.22, foot) * min(1.0, uGround.z * 1.5), top = -9.0, stood = 0.0, lain = 0.0, dapple = texture2D(uBlots, at.zx / 11.3).g - 0.5;
  int many = w.x > 0.985 ? 1 : MIXES > 2 && w.z > 0.015 ? 3 : 2; deepest = kindOf(L.x, 0).y; if (many > 1) deepest = max(max(deepest, kindOf(L.y, 0).y), max(many > 2 ? kindOf(L.z, 0).y : 0.0, 0.012));
  for (int n = 0; n < many; n++) {
    // what stands higher shows, so far as there is enough of it; from afar, where neither can be told, simply so much of each
    // (nor is one asked for that the largest hides wherever it lies)
    mediump float much = n == 0 ? w.x : n == 1 ? w.y : w.z; if (n > 0 && much * 1.3 + soft < w.x * 0.3 && far * much < 0.004) continue;
    Found next = lying(n == 0 ? L.x : n == 1 ? L.y : L.z, at, face, blot, broad); mediump float s = much * (0.3 + next.high / max(deepest, 1e-3));
    stood *= clamp(1.0 + (top - s) / soft, 0.0, 1.0); mediump float comes = clamp(1.0 + (s - top) / soft, 0.0, 1.0); stood += comes; lain += much; top = max(top, s); comes = mix(comes / stood, much / lain, far);
    found.color = mix(found.color, next.color, comes); found.high = mix(found.high, next.high, comes); found.rough = mix(found.rough, next.rough, comes); found.shut = mix(found.shut, next.shut, comes); found.way = mix(found.way, next.way, comes);
  }
  found.color *= 1.0 + dapple * 0.34 * uGround.x * uGround.z;
}
if (CLOSE && foot < 0.012 && uGround.x > 0.0) {
  // closer than the picture has anything to show: grain of its own
  vec3 a = abs(face); vec2 p = a.y > 0.6 ? at.xz : a.x > a.z ? at.zy : at.xy; float k = (1.0 - smoothstep(0.004, 0.012, foot)) * uGround.x; vec4 g = textureGrad(uBlots, p * 1.9, stepX.xz * 1.9 + stepX.yy, stepY.xz * 1.9 + stepY.yy);
  found.color *= 1.0 + (g.r - 0.5) * 0.55 * k; found.way += vec3(g.g - 0.5, 0.0, g.b - 0.5) * 0.35 * k * uGround.y;
}
${MOMENT}
diffuseColor.rgb = found.color; groundRough = found.rough; groundShut = found.shut; groundWay = normalize(face + found.way * uGround.y);
}`;
const FACETS = /* glsl */ `
{
vec3 at = vPlace; stepX = clamp(dFdx(at), -99.0, 99.0); stepY = clamp(dFdy(at), -99.0, 99.0); foot = max(length(stepX), length(stepY));
// the triangle of a coarser lattice that this place lies in: its three corners give it one way to face and one colour. Which way a square is cut goes by chance, or all of them would run in rows
float F = vTile.z, wide = F * vTile.y; vec2 g = clamp(vGrid, vec2(0.0), vec2(vTile.w - 0.001)), c = floor(g / F) * F, u = (g - c) / F; uint h = placeHash(3u, ivec2(floor((at.xz - u * wide) / wide + 0.5)));
bool cut = (h & 256u) > 0u, far = cut ? u.x > u.y : u.x + u.y > 1.0; ivec2 C = ivec2(c); int f = int(F), slot = int(vTile.x);
if (slot < 0) slot = 0;
// (its corner at the right angle, the one beside that along x and the one along z)
ivec2 o = cut ? ivec2(far ? f : 0, far ? 0 : f) : ivec2(far ? f : 0); vec2 side = vec2(o.x > 0 ? -1.0 : 1.0, o.y > 0 ? -1.0 : 1.0);
vec4 p = texelFetch(uFacets, ivec3(C + o, slot), 0), q = texelFetch(uFacets, ivec3(C + ivec2(f - o.x, o.y), slot), 0), r = texelFetch(uFacets, ivec3(C + ivec2(o.x, f - o.y), slot), 0);
vec3 face = normalize(vec3(-(q.a - p.a) * side.x, wide, -(r.a - p.a) * side.y)); if (far) h >>= 9;
Found found; found.color = (p.rgb + q.rgb + r.rgb) / 3.0 * (0.93 + 0.14 * float(h & 255u) / 255.0); found.high = 0.0; found.rough = 0.95; found.shut = 1.0; found.way = vec3(0.0); vec4 blot = vec4(0.5), L = four(vLayers.x); float broad = 0.5, deepest = 0.0;
if (vTile.x < -0.5) {
  // (a tile that was made for another look and has no corners laid by yet: as it is, till it is made again)
  vec4 s = clamp(vShareA, 0.0, 1.0) + 1e-4; s /= dot(s, vec4(1.0)); found.color = kindOf(L.x, 2).rgb * s.x + kindOf(L.y, 2).rgb * s.y + kindOf(L.z, 2).rgb * s.z + kindOf(L.w, 2).rgb * s.w;
  face = normalize(cross(stepX, stepY)); face *= sign(face.y + 1e-4);
} else at.y = (p.a + q.a + r.a) / 3.0;
{ vec4 s = clamp(vShareA, 0.0, 1.0) + 1e-4; s /= dot(s, vec4(1.0)); found.color *= kindOf(L.x, 4).rgb * s.x + kindOf(L.y, 4).rgb * s.y + kindOf(L.z, 4).rgb * s.z + kindOf(L.w, 4).rgb * s.w; }
${MOMENT}
diffuseColor.rgb = found.color; groundRough = found.rough; groundShut = found.shut; groundWay = face;
}`;

/** How a corner faces, and where it stands with what grows there; and what of the light comes to a place. */
const FACING = 'float slid = slidBy(); vec3 objectNormal = normalize(mix(vec3(normal), vec3(above.x, sqrt(max(0.0, 1.0 - dot(above, above))), above.y), slid));';
const RAISED = /* glsl */ `transformed.y = mix(position.y, morph, slid);
vShareA = mix(shareA, overA, slid); vShareB = mix(shareB, overB, slid); vLies = lies; vLands = lands; vLayers = layers;
#ifdef WOODED
{ vec4 w = texelFetch(uWoods, ivec2(int(wood.x * 255.0 + 0.5), 0), 0); float much = woodAt(); vWood = vec4(w.rgb, much); vHides = w.a; transformed.y += wood.y * 40.0 * much * (2.0 - much) * woodRises() * massed() * mix(0.5, 1.0, w.a) * (0.5 + 0.25 * textureLod(uBlots, position.xz / 1370.0, 1.0).a + 0.4 * topsAt()); }
#endif`;
const SHUT = /* glsl */ `reflectedLight.indirectDiffuse *= groundShut; reflectedLight.indirectSpecular *= groundShut; reflectedLight.directDiffuse *= mix(1.0, groundShut, 0.35 * uGround.z);
// (leaves that face every way have no shine together, and seen along its tops a wood would else be grey with sky)
reflectedLight.directSpecular *= 1.0 - groundWood; reflectedLight.indirectSpecular *= 1.0 - groundWood;
if (FALLEN && groundGlint > 0.0 && uShade.x < 0.5) reflectedLight.directSpecular += uSun * glints(vPlace, normalize(toEye(vPlace) + uSunTo)) * groundGlint * litAll * 6.0 * (1.0 - smoothstep(12.0, 60.0, distance(STANDS, vPlace)));`;
/** The same for another renderer, which has its own way with light: what its two shaders share, what each says at its head, and the steps of their `main`. */
export const GROUND_GLSL = { passed: PUT, vertex: VERTEX_HEAD, facing: FACING, raised: RAISED, fragment: FRAGMENT_HEAD, found: FIND, shut: SHUT };

/** Makes the shader of a standard material the ground's: for `dress`, as its `more`. */
export function groundMore(look: GroundLook, uniforms: Record<string, THREE.IUniform>, wooded: boolean): Pick<Dress, 'more' | 'key' | 'wet' | 'snow'> {
  const defines = `${look.plain ? '#define PLAIN\n' : ''}#define MIXES ${look.mixes}\n#define STRETCH ${look.stretch.toFixed(1)}\n#define SIDES ${look.sides}\n#define CLOSE ${look.close}\n#define FALLEN true\n${look.facet ? '#define FACET\n' : ''}${wooded ? '#define WOODED\n' : ''}`;
  return {
    wet: false, snow: 0, key: `ground/${look.mixes}${look.sides ? 's' : ''}${look.close ? 'c' : ''}${look.facet ? 'f' : ''}${look.plain ? 'p' : ''}${wooded ? 'w' : ''}`,
    more(s) {
      Object.assign(s.uniforms, uniforms);
      // (after all that `dress` has declared)
      s.vertexShader = s.vertexShader.replace('#include <clipping_planes_pars_vertex>', () => `#include <clipping_planes_pars_vertex>\n${defines}${PUT}${VERTEX_HEAD}${look.facet ? 'varying vec2 vGrid; flat varying vec4 vTile;' : ''}`)
        .replace('#include <beginnormal_vertex>', FACING)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${RAISED}
${look.facet ? 'vGrid = (position.xz - facet.xy) / facet.z; vTile = vec4(facet.w, facet.z, tile.z, tile.w);' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', () => `#include <clipping_planes_pars_fragment>\n${defines}${PUT}${FRAGMENT_HEAD}`)
        .replace('#include <map_fragment>', () => (look.facet ? FACETS : FIND))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
        .replace('#include <normal_fragment_maps>', () => `normal = normalize((viewMatrix * vec4(groundWay, 0.0)).xyz); ${look.facet ? '// (a facet is one flat face: no brush is seen on it)\nnonPerturbedNormal = normal; ownBrush = 1e-4;' : ''} ownSnow = 0.0;`)
        .replace('#include <aomap_fragment>', () => `${SHUT}\n#include <aomap_fragment>`);
    },
  };
}
