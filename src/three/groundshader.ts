// How ground is painted: what lies there mixed by which stands highest, so that stones stick out of sand and not through a
// haze; pictures shifted about so that none is seen to repeat; cliffs drawn from the side; then snow, wet and puddles as the
// moment has them, and far off the woods that nobody plants there. What a tile carries at its vertices is told in `src/mesh/tile.ts`.
import * as THREE from 'three';
import { FOLD, RAGGED } from '../mesh/tile';
import { LEVEL } from '../sky/lying';
import { Sheet } from '../surface/sheet';
import type { Dress } from './air';
import { SURFACES_GLSL } from './surfaces';

/** Four soft noises that repeat, side by side in one picture: three of many sizes and one of a single one. And a wood from above: how its crowns face, how high each point of them stands, and what tells one from the next. */
let made: { blots: THREE.DataTexture; crowns: THREE.DataTexture } | null = null;
export function noises(): { blots: THREE.DataTexture; crowns: THREE.DataTexture } {
  if (made) return made;
  const n = 256, s = new Sheet(n, 1, 7, 1), a = new Uint8Array(n * n * 4), picture = (d: Uint8Array): THREE.DataTexture => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n);
    (t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.generateMipmaps = true), (t.minFilter = THREE.LinearMipmapLinearFilter), (t.magFilter = THREE.LinearFilter), (t.anisotropy = 4), (t.needsUpdate = true);
    return t;
  };
  [['a', 5], ['b', 5], ['c', 5], ['d', 1]].forEach(([name, octaves], c) => {
    const f = s.noise(name as string, 0.25, octaves as number, 0.62);
    // (spread to fill what there is: noise keeps to its middle)
    let sum = 0;
    for (const v of f) sum += v * v;
    const k = 0.2 / Math.sqrt(sum / f.length);
    for (let i = 0; i < f.length; i++) a[i * 4 + c] = Math.max(0, Math.min(255, Math.round((0.5 + f[i] * k) * 255)));
  });
  // crowns: round heads of many sizes and heights, one over the rim of another, each with boughs that stand out of it and leaves on those
  const cells = s.cells('crowns', 1 / 12, { loose: 1, even: 1 }), boughs = s.noise('boughs', 1 / 26, 2, 0.7), leaves = s.noise('leaves', 1 / 64, 3, 0.8), h = new Float32Array(n * n), b = new Uint8Array(n * n * 4), whole = 1 / 17;
  for (let i = 0; i < h.length; i++) {
    const t = Math.min(1, Math.max(0, cells.edge[i] / whole + boughs[i] * 0.6)), own = 0.62 + 0.38 * (((cells.id[i] * 53) % 101) / 100);
    h[i] = Math.max(0, Math.min(1, Math.sqrt(1 - (1 - t) * (1 - t)) * own * 0.78 + 0.24 * boughs[i] + 0.3 * leaves[i]));
  }
  for (let j = 0, i = 0; j < n; j++) for (let q = 0; q < n; q++, i++) {
    const dx = h[j * n + ((q + 1) & 255)] - h[j * n + ((q + 255) & 255)], dy = h[((j + 1) & 255) * n + q] - h[((j + 255) & 255) * n + q], g = 2.2, l = Math.sqrt(1 + g * g * (dx * dx + dy * dy));
    b.set([128 - (dx * g * 127) / l, 128 - (dy * g * 127) / l, h[i] * 255, (cells.id[i] * 97) % 256], i * 4);
  }
  return (made = { blots: picture(a), crowns: picture(b) });
}
/** How much of the ground a wood without leaves hides, seen from above. */
export const BARE = 0.72;
/** Metres the picture of crowns covers. */
const WOOD = 88;

export interface GroundLook {
  /** Told apart by facets, each of one colour. */
  facet: boolean;
  /** How many surfaces are mixed at a place, of how many a tile has; whether steep rock is drawn from its sides; whether what is close is drawn finer than its picture. */
  mixes: number;
  sides: boolean;
  close: boolean;
  /** How many times longer than wide what a point of the screen covers may be before its picture blurs: what the pictures' `anisotropy` is. */
  stretch: number;
}
export type GroundUniforms = Record<'uEye' | 'uFrom' | 'uFarWood' | 'uPlace' | 'uWoods' | 'uGround' | 'uShore' | 'uSnowLayer' | 'uBlots' | 'uCrowns' | 'uFacets', THREE.IUniform>;

const PUT = /* glsl */ `
varying vec4 vShareA, vShareB, vLies, vLands; flat varying uvec4 vLayers;
#ifdef WOODED
varying vec4 vWood; varying float vHides;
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
/* what is found out about a place before light falls on it */
struct Found { vec3 color; float high; float rough; float shut; vec3 way; };
vec3 groundWay; float groundShut = 1.0, groundRough = 0.9, groundGlint = 0.0, groundWood = 0.0; vec3 stepX, stepY; float foot;
void sheetAt(float layer, vec2 p, vec2 px, vec2 py, float metres, float loose, out vec4 c, out vec4 d) {
  vec2 uv = p / metres; px /= metres; py /= metres;
  float n = loose > 0.5 ? textureLod(uBlots, uv * 0.13, 0.0).a * 7.0 : 0.0, i = floor(n), t = smoothstep(0.36, 0.64, n - i);
  vec2 a = uv + i * vec2(0.7548777, 0.5698403), b = a + vec2(0.7548777, 0.5698403); if (loose < 0.5) t = 0.0;
  if (t < 0.005) { c = textureGrad(uColors, vec3(a, layer), px, py); d = textureGrad(uDetails, vec3(a, layer), px, py); }
  else if (t > 0.995) { c = textureGrad(uColors, vec3(b, layer), px, py); d = textureGrad(uDetails, vec3(b, layer), px, py); }
  else {
    // (where it goes over from one shift to the next, what stands higher of the two is seen, as if they lay among one another)
    vec4 c2 = textureGrad(uColors, vec3(b, layer), px, py), d2 = textureGrad(uDetails, vec3(b, layer), px, py); c = textureGrad(uColors, vec3(a, layer), px, py); d = textureGrad(uDetails, vec3(a, layer), px, py);
    t = smoothstep(0.25, 0.75, t + (c2.a - c.a) * 1.6 * (1.0 - abs(t * 2.0 - 1.0))); c = mix(c, c2, t); d = mix(d, d2, t);
  }
}
/* A surface's picture from above and, where it lies on what is steep, from the sides; of two sides that meet what stands higher is seen, for beds drawn through one another are no rock. */
void pictured(vec4 k, vec4 q, vec3 at, vec3 w, float layer, float many, out vec4 c, out vec4 d, out vec3 way) {
  float metres = k.x * many;
#ifdef SIDES
  if (q.x > 0.5) {
    vec4 cx = vec4(0.0), cy = cx, cz = cx, dx = cx, dy = cx, dz = cx; vec3 h = vec3(-1.0);
    if (w.y > 0.08) { sheetAt(layer, at.xz, stepX.xz, stepY.xz, metres, q.y, cy, dy); h.y = w.y + cy.a * 0.35; }
    if (w.x > 0.08) { sheetAt(layer, at.zy, stepX.zy, stepY.zy, metres, q.y, cx, dx); h.x = w.x + cx.a * 0.35; }
    if (w.z > 0.08) { sheetAt(layer, at.xy, stepX.xy, stepY.xy, metres, q.y, cz, dz); h.z = w.z + cz.a * 0.35; }
    h = max(h - max(h.x, max(h.y, h.z)) + 0.12, 0.0); h /= h.x + h.y + h.z; c = cx * h.x + cy * h.y + cz * h.z; d = dx * h.x + dy * h.y + dz * h.z;
    vec2 a = (dx.xy * 2.0 - 1.004) * h.x, b = (dy.xy * 2.0 - 1.004) * h.y, e = (dz.xy * 2.0 - 1.004) * h.z; way = vec3(b.x + e.x, a.y + e.y, a.x + b.y); return;
  }
#endif
  sheetAt(layer, at.xz, stepX.xz, stepY.xz, metres, q.y, c, d); vec2 n = d.xy * 2.0 - 1.004; way = vec3(n.x, 0.0, n.y);
}
/* how much of a picture is still seen: none of it once a point of the screen covers a third of it */
float seenOf(float metres) { return 1.0 - smoothstep(0.14, 0.36, foot / metres); }
Found lying(float layer, vec3 at, vec3 face, vec4 blot, float broad) {
  vec4 k = kindOf(layer, 0), q = kindOf(layer, 1), m = kindOf(layer, 2), v = kindOf(layer, 3); vec3 turned = kindOf(layer, 4).rgb; Found f;
  f.color = m.rgb; f.high = 0.5 * k.y; f.rough = k.z; f.shut = 1.0; f.way = vec3(0.0);
  float near = seenOf(k.x), show = k.w * uGround.x * near; int own = int(q.z); vec3 w = abs(face), mean = m.rgb;
  // (from above only what is hardly steep: a rock's beds lie level, and from above they would run down its slopes)
  w *= w; float up = w.y * w.y * w.y * 0.12, side = w.x + w.z; side *= side * side; w.xz *= w.xz; w.xz *= w.xz; w.xz *= side / ((side + up) * max(w.x + w.z, 1e-9)); w.y = up / (side + up);
  if (k.w > 0.0 && max(m.a, q.x) > 0.5) mean = max(textureLod(uColors, vec3(0.5, 0.5, layer), 16.0).rgb, 0.003);
  if (show > 0.0) {
    vec4 c, d; vec3 way; pictured(k, q, at, w, layer, 1.0, c, d, way); if (m.a > 0.5) c.rgb *= m.rgb / mean;
    f.color = mix(m.rgb, c.rgb, show); f.high = mix(f.high, c.a * k.y, k.w); f.rough = mix(k.z, d.z, show); f.shut = mix(1.0, d.w, show); f.way = way * show;
  }
#ifdef SIDES
  // rock has its cracks and beds at every size: from farther off the same is seen again, larger, and from the far side of a valley once more, as walls and buttresses
  for (float many = 6.7; many < 50.0; many *= 6.7) {
    float size = k.x * many, again = q.x * k.w * mix(uGround.x, 1.0, 0.5) * uGround.z * smoothstep(0.012, 0.06, foot * 6.7 / size) * seenOf(size);
    if (again <= 0.0) continue;
    vec4 c, d; vec3 way; pictured(k, q, at + many * 2.5, w, layer, many, c, d, way);
    f.color *= mix(vec3(1.0), c.rgb / mean, again * 0.8); f.shut *= mix(1.0, d.w, again); f.way += way * again * 1.1; f.high = mix(f.high, c.a * k.y, again * 0.6);
  }
#endif
  // from place to place it goes over towards its other colour, and is lighter and darker
  float n = blot[own & 1] * 0.45 + broad * 0.55; f.color *= mix(vec3(1.0), v.rgb / max(m.rgb, vec3(0.01)), smoothstep(mix(0.53, 0.36, uGround.z), mix(0.58, 0.74, uGround.z), n) * 0.85) * (1.0 + (0.24 * blot[(own & 1) + 1] - 0.12) * uGround.z) * turned;
  return f;
}
void most(inout vec4 W, inout vec4 L, float w, float l) {
  if (w > W.x) { W = vec4(w, W.xyz); L = vec4(l, L.xyz); } else if (w > W.y) { W.yzw = vec3(w, W.yz); L.yzw = vec3(l, L.yz); } else if (w > W.z) { W.zw = vec2(w, W.z); L.zw = vec2(l, L.z); } else W.w = max(W.w, w);
}
/* stars in fresh snow: grains as large as a point of the screen, one in many of which stands just so */
float glints(vec3 at, vec3 half_) {
  float size = exp2(ceil(log2(max(foot, 0.0012) * 1.2))); ivec2 c = ivec2(floor(at.xz / size)); uint h = placeHash(77u, c);
  vec3 n = normalize(vec3(float(h & 1023u) / 511.5 - 1.0, 1.1, float((h >> 10) & 1023u) / 511.5 - 1.0)); return smoothstep(0.9965, 0.9995, dot(n, half_)) * step(0.75, float(h >> 24) / 255.0);
}
vec4 four(uint v) { return vec4(float(v & 255u), float((v >> 8) & 255u), float((v >> 16) & 255u), float(v >> 24)); }
/* how far the border of each surface is pushed about here: by its own number, so that two tiles agree */
vec4 wander(vec4 n, vec3 b) { b -= 0.5; return max(1.0 + 1.5 * (cos(n * 2.399) * b.x + sin(n * 2.399) * b.y + cos(n * 1.71 + 1.0) * b.z) * uGround.z, 0.1); }
`;

/** Snow, wet and puddles of the moment over what was found, and the woods past where trees are drawn. Wants `at`, `face` and `found`. */
const MOMENT = /* glsl */ `
// (at the rim of a triangle seen from its edge a point of the screen may lie outside it, and what goes across it runs away there)
vec4 lands = clamp(vLands, 0.0, 1.0), lies = clamp(vLies, 0.0, 1.0);
float up = face.y, roof = step(0.001, lies.y), clear = 1.0 - uGround.w;
{ // the light that the country round lets come there
  float o = mix(0.42, 1.0, lands.x); found.shut *= o; found.color *= mix(0.86, 1.0, lands.x); }
// wet: by rain, by damp ground, and where water washes it
float washed = lands.y * smoothstep(uShore.x, uShore.x - uShore.y * 0.7, at.y + (blot.r - 0.5) * 0.25 * uShore.y) * step(at.y, 6.0);
float green = kindOf(L.x, 1).w, wet = clamp(max(max(uWet.x * roof, lies.w), max(washed, smoothstep(0.35, 0.95, lands.z + (blot.g - 0.5) * 0.3))), 0.0, 1.0), dull = smoothstep(0.25, 0.9, found.rough);
found.color *= mix(vec3(1.0), mix(vec3(0.52, 0.53, 0.56), vec3(0.8, 0.83, 0.8), green), wet * dull * 0.92); found.rough = mix(found.rough, min(found.rough, 0.34), wet * 0.8 * dull);
if (uWet.y > 0.0) {
  float pool = smoothstep(${LEVEL[0]}, ${LEVEL[1]}, up) * smoothstep(0.0, 0.14, lies.z - 0.82 + 0.55 * uWet.y) * roof, hold = found.high / max(deepest, 0.02), over = smoothstep(0.0, 0.16, pool * 1.25 - hold * 0.8 - 0.12 - 0.5 * green);
  // (water stands level whatever is under it, and shows the sky)
  found.color = mix(found.color, found.color * vec3(0.42, 0.44, 0.47), over); found.rough = mix(found.rough, 0.07, over); found.way *= 1.0 - over; face = normalize(mix(face, vec3(0.0, 1.0, 0.0), over)); found.shut = mix(found.shut, 1.0, over * 0.6);
}
if (uSnow.x > 0.0 && up > 0.55) {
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
vec4 blot = mix(texture2D(uBlots, at.xz / 41.0 + vec2(0.13, 0.41)), texture2D(uBlots, mat2(0.8, 0.6, -0.6, 0.8) * at.xz / 233.0), 0.45 + 0.4 * smoothstep(0.03, 0.4, foot)); blot = clamp((blot - 0.5) * 1.25 + 0.5, 0.0, 1.0); float broad = texture2D(uBlots, at.zx / 610.0).r, dapple = texture2D(uBlots, at.zx / 11.3).g - 0.5, deepest = 0.0; Found found;
vec4 sA = clamp(vShareA, 0.0, 1.0), W = vec4(0.0), L = vec4(0.0), A = four(vLayers.x);
// (borders wander by more than the lattice they are told on)
sA *= wander(four(vLayers.z), blot.rgb); most(W, L, sA.x, A.x); most(W, L, sA.y, A.y); most(W, L, sA.z, A.z); most(W, L, sA.w, A.w);
{ vec4 sB = clamp(vShareB, 0.0, 1.0) * wander(four(vLayers.w), blot.rgb), B = four(vLayers.y); most(W, L, sB.x, B.x); most(W, L, sB.y, B.y); most(W, L, sB.z, B.z); most(W, L, sB.w, B.w); }
// (what is left out is taken from the rest, so that nothing jumps where it changes places with one of them; not all of it, or where all are alike nothing would be left)
#if MIXES > 2
W.xyz -= W.w * 0.98; vec3 w = W.xyz / max(W.x + W.y + W.z, 1e-4);
#else
W.xy -= W.z * 0.98; vec3 w = vec3(W.xy, 0.0) / max(W.x + W.y, 1e-4);
#endif
float edge = 1.5 * fwidth(w.x); Found one = lying(L.x, at, face, blot, broad); deepest = kindOf(L.x, 0).y;
if (w.x > 0.985) found = one;
else {
  Found two = lying(L.y, at, face, blot, broad), three = one; if (w.z > 0.015) three = lying(L.z, at, face, blot, broad);
  float d2 = kindOf(L.y, 0).y, d3 = w.z > 0.015 ? kindOf(L.z, 0).y : 0.0; deepest = max(max(deepest, max(d2, d3)), 0.012);
  // what stands higher shows, so far as there is enough of it; from afar, where neither can be told, simply so much of each
  float far = smoothstep(0.015, 0.22, foot), soft = max(mix(0.04, 0.12, uGround.z), edge); vec3 s = w * (0.3 + vec3(one.high, two.high, three.high) / deepest); float m = max(s.x, max(s.y, s.z));
  s = max(s - m + soft, 0.0); s /= s.x + s.y + s.z; s = mix(s, w, far * min(1.0, uGround.z * 1.5));
  found.color = one.color * s.x + two.color * s.y + three.color * s.z; found.high = one.high * s.x + two.high * s.y + three.high * s.z; found.rough = one.rough * s.x + two.rough * s.y + three.rough * s.z;
  found.shut = one.shut * s.x + two.shut * s.y + three.shut * s.z; found.way = one.way * s.x + two.way * s.y + three.way * s.z;
}
found.color *= 1.0 + dapple * 0.34 * uGround.x * uGround.z;
#ifdef CLOSE
if (foot < 0.012 && uGround.x > 0.0) {
  // closer than the picture has anything to show: grain of its own
  vec3 a = abs(face); vec2 p = a.y > 0.6 ? at.xz : a.x > a.z ? at.zy : at.xy; float k = (1.0 - smoothstep(0.004, 0.012, foot)) * uGround.x; vec4 g = textureGrad(uBlots, p * 1.9, stepX.xz * 1.9 + stepX.yy, stepY.xz * 1.9 + stepY.yy);
  found.color *= 1.0 + (g.r - 0.5) * 0.55 * k; found.way += vec3(g.g - 0.5, 0.0, g.b - 0.5) * 0.35 * k * uGround.y;
}
#endif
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

/** Makes the shader of a standard material the ground's: for `dress`, as its `more`. */
export function groundMore(look: GroundLook, uniforms: Record<string, THREE.IUniform>, wooded: boolean): Pick<Dress, 'more' | 'key' | 'wet' | 'snow'> {
  const defines = `#define MIXES ${look.mixes}\n#define STRETCH ${look.stretch.toFixed(1)}\n${look.sides ? '#define SIDES\n' : ''}${look.close ? '#define CLOSE\n' : ''}${look.facet ? '#define FACET\n' : ''}${wooded ? '#define WOODED\n' : ''}`;
  return {
    wet: false, snow: 0, key: `ground/${look.mixes}${look.sides ? 's' : ''}${look.close ? 'c' : ''}${look.facet ? 'f' : ''}${wooded ? 'w' : ''}`,
    more(s) {
      Object.assign(s.uniforms, uniforms);
      // (after all that `dress` has declared)
      s.vertexShader = s.vertexShader.replace('#include <clipping_planes_pars_vertex>', () => `#include <clipping_planes_pars_vertex>\n${defines}${PUT}${VERTEX_HEAD}${look.facet ? 'varying vec2 vGrid; flat varying vec4 vTile;' : ''}`)
        .replace('#include <beginnormal_vertex>', 'float slid = slidBy(); vec3 objectNormal = normalize(mix(vec3(normal), vec3(above.x, sqrt(max(0.0, 1.0 - dot(above, above))), above.y), slid));')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.y = mix(position.y, morph, slid);
vShareA = mix(shareA, overA, slid); vShareB = mix(shareB, overB, slid); vLies = lies; vLands = lands; vLayers = layers;
#ifdef WOODED
{ vec4 w = texelFetch(uWoods, ivec2(int(wood.x * 255.0 + 0.5), 0), 0); float much = woodAt(); vWood = vec4(w.rgb, much); vHides = w.a; transformed.y += wood.y * 40.0 * much * (2.0 - much) * woodRises() * massed() * mix(0.5, 1.0, w.a) * (0.5 + 0.25 * textureLod(uBlots, position.xz / 1370.0, 1.0).a + 0.4 * topsAt()); }
#endif
${look.facet ? 'vGrid = (position.xz - facet.xy) / facet.z; vTile = vec4(facet.w, facet.z, tile.z, tile.w);' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', () => `#include <clipping_planes_pars_fragment>\n${defines}${PUT}${FRAGMENT_HEAD}`)
        .replace('#include <map_fragment>', () => (look.facet ? FACETS : FIND))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
        .replace('#include <normal_fragment_maps>', () => `normal = normalize((viewMatrix * vec4(groundWay, 0.0)).xyz); ${look.facet ? '// (a facet is one flat face: no brush is seen on it)\nnonPerturbedNormal = normal; ownBrush = 1e-4;' : ''} ownSnow = 0.0;`)
        .replace('#include <aomap_fragment>', () => `reflectedLight.indirectDiffuse *= groundShut; reflectedLight.indirectSpecular *= groundShut; reflectedLight.directDiffuse *= mix(1.0, groundShut, 0.35 * uGround.z);
// (leaves that face every way have no shine together, and seen along its tops a wood would else be grey with sky)
reflectedLight.directSpecular *= 1.0 - groundWood; reflectedLight.indirectSpecular *= 1.0 - groundWood;
if (groundGlint > 0.0 && uShade.x < 0.5) reflectedLight.directSpecular += uSun * glints(vPlace, normalize(toEye(vPlace) + uSunTo)) * groundGlint * litAll * 6.0 * (1.0 - smoothstep(12.0, 60.0, distance(STANDS, vPlace)));
#include <aomap_fragment>`);
    },
  };
}
