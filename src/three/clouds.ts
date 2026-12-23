// Clouds in three manners, all from one map of where the air is thick, so that they stand where their shade falls: `real`,
// a slab of the air marched through with light falling into it; `strokes`, the same seen by a painter, dab by dab; and
// `puffs`, a cartoon's, which are round bodies in the sky.
//
// Marching is dear, so it is done beforehand. Everywhere the whole sky is painted into a picture of its own, strip by strip,
// and moved with the wind between two paintings, so it costs a frame next to nothing and serves any camera, a mirror's
// too; where the quality has steps to spend, the picture's own view is marched anew each frame at half its size.
import * as THREE from 'three';
import { hash2, rng } from '../rng';
import type { Now } from '../sky';
import { AIR_GLSL } from './air';
import { eyeOf, tallOf, type Frame, type Stage } from './types';

const N = 256, M = 64, H = 384;
/** Metres the map covers before it comes again, how high the feet of clouds are, and how deep a fair day's are. */
const TILE = 9000, BASE = 1250, DEEP = 950;
interface CloudMap {
  texture: THREE.DataTexture;
  /** Its red as numbers from 0 to 1, for what is placed by it. */
  mass: Float32Array;
}
let made: CloudMap | undefined, solid: THREE.Data3DTexture | undefined, veils: THREE.DataTexture | undefined;
/** Sixteen ways round, for the noise: a cosine and a sine each. */
const WAYS = Float64Array.from({ length: 32 }, (_, i) => (i & 1 ? Math.sin : Math.cos)(((i >> 1) / 16) * Math.PI * 2 + 0.13));
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
type Plan = (x: number, y: number) => number;
/** Gradient noise over the unit square, `p` cells across and `r` down, that comes round at its edges. */
function swell(seed: number, p: number, r = p): Plan {
  const g = Uint8Array.from({ length: p * r }, (_, i) => (hash2(seed, i % p, Math.floor(i / p)) >>> 28) * 2);
  return (x, y) => {
    (x = (x - Math.floor(x)) * p), (y = (y - Math.floor(y)) * r);
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = fade(u), t = fade(v), i1 = i + 1 === p ? 0 : i + 1, j0 = j * p, j1 = j + 1 === r ? 0 : j0 + p, a = g[j0 + i], b = g[j0 + i1], c = g[j1 + i], d = g[j1 + i1];
    const q = WAYS[a] * u + WAYS[a + 1] * v, w = WAYS[c] * u + WAYS[c + 1] * (v - 1);
    return (q + (WAYS[b] * (u - 1) + WAYS[b + 1] * v - q) * s) * (1 - t) + (w + (WAYS[d] * (u - 1) + WAYS[d + 1] * (v - 1) - w) * s) * t;
  };
}
/** Round heads side by side in a square that comes round, `p` to a side: 1 in the middle of each, 0 between them. */
function heads(seed: number, p: number): Plan {
  const g = Float32Array.from({ length: p * p * 2 }, (_, i) => hash2(seed, i, p) / 4294967296), turn = (i: number): number => (i < 0 ? i + p : i >= p ? i - p : i);
  return (x, y) => {
    (x *= p), (y *= p);
    const i = Math.floor(x), j = Math.floor(y);
    let near = 1;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = (turn(j + b) * p + turn(i + a)) * 2, dx = i + a + g[q] - x, dy = j + b + g[q + 1] - y, d = dx * dx + dy * dy;
      if (d < near) near = d;
    }
    return 1 - Math.sqrt(near);
  };
}
/** The same in a block of `M` points a side, laid on ball by ball: past a head's own reach there is nothing of it. */
function headsIn(seed: number, p: number): Float32Array {
  const out = new Float32Array(M * M * M).fill(1), wide = M / p, r2 = wide * wide, turn = M - 1;
  for (let q = 0; q < p * p * p; q++) {
    const x = ((q % p) + hash2(seed, q, 0) / 4294967296) * wide, y = ((Math.floor(q / p) % p) + hash2(seed, q, 1) / 4294967296) * wide, z = (Math.floor(q / p / p) + hash2(seed, q, 2) / 4294967296) * wide;
    for (let k = Math.ceil(z - wide); k <= z + wide; k++) for (let j = Math.ceil(y - wide); j <= y + wide; j++) {
      const d0 = (k - z) * (k - z) + (j - y) * (j - y);
      if (d0 >= r2) continue;
      const row = ((k & turn) * M + (j & turn)) * M, half = Math.sqrt(r2 - d0);
      for (let i = Math.ceil(x - half); i <= x + half; i++) {
        const at = row + (i & turn), d = (d0 + (i - x) * (i - x)) / r2;
        if (d < out[at]) out[at] = d;
      }
    }
  }
  for (let k = 0; k < out.length; k++) out[k] = 1 - Math.sqrt(out[k]);
  return out;
}
/** Evened out, so that as much of the map is over a number as the number says. */
const even = (f: Float32Array): Float32Array => {
  const order = Uint32Array.from(f.keys()).sort((a, b) => f[a] - f[b]), out = new Float32Array(f.length);
  order.forEach((k, i) => (out[k] = i / (f.length - 1)));
  return out;
};
const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
/** The map, made once for the page. Red: where clouds are. Green: small heads. Blue: high fibres. Alpha: broad ripples. */
export function cloudMap(): CloudMap {
  if (made) return made;
  const mass = new Float32Array(N * N), small = new Float32Array(N * N), data = new Uint8Array(N * N * 4), f = [4, 9, 19].map((p, i) => swell(i + 1, p)), h = [11, 27, 17, 41].map((p, i) => heads(i + 4, p)), grain = swell(8, 60), bend = [swell(9, 3), swell(10, 4)], fibre = [swell(11, 4, 27), swell(12, 9, 53)], tufts = [swell(13, 4), swell(14, 9)], broad = [swell(15, 7), swell(16, 17), swell(17, 37)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, k = j * N + i, bx = x + 0.06 * bend[0](x, y), by = y + 0.07 * bend[1](x, y);
    mass[k] = f[0](x, y) * 0.75 + f[1](x, y) * 0.7 + f[2](x, y) * 0.35 + h[0](x, y) * 0.42 + h[1](x, y) * 0.2;
    small[k] = h[2](x, y) * 0.6 + h[3](x, y) * 0.3 + grain(x, y) * 0.25;
    data[k * 4 + 2] = byte(Math.max(0, (1 - Math.abs(fibre[0](bx, by) * 1.9)) * 0.6 + (1 - Math.abs(fibre[1](bx, by) * 1.9)) * 0.3 + tufts[0](x, y) * 1.5 + tufts[1](x, y) * 0.6 - 0.42));
    data[k * 4 + 3] = byte(0.5 + broad[0](x, y) * 0.55 + broad[1](x, y) * 0.4 + broad[2](x, y) * 0.25);
  }
  const m = even(mass), s = even(small);
  for (let k = 0; k < N * N; k++) (data[k * 4] = byte(m[k])), (data[k * 4 + 1] = byte(s[k]));
  const texture = new THREE.DataTexture(data, N, N);
  (texture.wrapS = texture.wrapT = THREE.RepeatWrapping), (texture.generateMipmaps = true), (texture.minFilter = THREE.LinearMipmapLinearFilter), (texture.magFilter = THREE.LinearFilter), (texture.anisotropy = 8), (texture.needsUpdate = true);
  return (made = { texture, mass: m });
}
/** Heads in space: large ones with small ones on them (red), and finer ones to wear edges with (green). */
function cloudBlock(): THREE.Data3DTexture {
  if (solid) return solid;
  const data = new Uint8Array(M * M * M * 2), a = headsIn(21, 4), b = headsIn(22, 8), c = headsIn(23, 15);
  for (let k = 0; k < a.length; k++) (data[k * 2] = byte((a[k] * 0.64 + b[k] * 0.36) * 1.3)), (data[k * 2 + 1] = byte((b[k] * 0.55 + c[k] * 0.45) * 1.25));
  solid = new THREE.Data3DTexture(data, M, M, M);
  (solid.format = THREE.RGFormat), (solid.wrapS = solid.wrapT = solid.wrapR = THREE.RepeatWrapping), (solid.minFilter = solid.magFilter = THREE.LinearFilter), (solid.unpackAlignment = 1), (solid.needsUpdate = true);
  return solid;
}
/**
 * The high clouds, as thin as pictures. Red: ice that falls out of small heads and is drawn out by winds that turn, so that no two of its fibres
 * run the same way for long. Green: fleece, small round clouds side by side in rows that bend.
 */
function highMap(): THREE.DataTexture {
  if (veils) return veils;
  const L = H / 3, way = new Float32Array(L * L * 3), from = new Float32Array(H * H), sum = new Float32Array(H * H), data = new Uint8Array(H * H * 2), a = swell(31, 2), b = swell(32, 5), c = swell(33, 11), thick = swell(34, 7), one = heads(35, 30), two = heads(36, 47);
  // (what changes slowly is reckoned at every third point: which way it is drawn, and how much falls there)
  for (let j = 0, k = 0; j < L; j++) for (let i = 0; i < L; i++, k += 3) {
    const x = i / L, y = j / L, turn = 6.5 * a(x, y) + 2.8 * b(x, y) + 0.8 * c(x, y);
    (way[k] = Math.cos(turn) * 1.6), (way[k + 1] = Math.sin(turn) * 1.6), (way[k + 2] = Math.max(0, 0.45 + 1.5 * thick(x, y)));
  }
  const slow = (x: number, y: number): number => (((y / 3) | 0) * L + ((x / 3) | 0)) * 3;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < H; i++, k++) {
    const r = hash2(39, i, j) / 4294967296;
    from[k] = r * r * r * r * r * way[slow(i, j) + 2];
  }
  // (each point has what fell upwind of it, less and less of it the farther off)
  let most = 0;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < H; i++, k++) {
    let x = i + 0.5, y = j + 0.5, left = 1, v = 0;
    for (let n = 0; n < 20; n++) {
      const w = slow(x, y);
      (v += from[(y | 0) * H + (x | 0)] * left), (left *= 0.9), (x -= way[w]), (y -= way[w + 1]);
      if (x < 0) x += H;
      else if (x >= H) x -= H;
      if (y < 0) y += H;
      else if (y >= H) y -= H;
    }
    (sum[k] = v), (most += v / (H * H));
  }
  const inside = (v: number): number => v - Math.floor(v), wave = (v: number): number => Math.sin(v * Math.PI * 2);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < H; i++, k++) {
    const x = i / H, y = j / H, bent = wave(3 * x + 0.3 * wave(2 * y)), u = inside(x + 0.025 * wave(2 * y + 0.35 * wave(x + 0.2))), v = inside(y + 0.022 * bent), rows = 0.5 + 0.5 * wave(y * 22 + 1.1 * bent + x * 4);
    (data[k * 2] = byte((sum[k] / most) * 0.34)), (data[k * 2 + 1] = byte((one(u, v) * 0.7 + two(u, v) * 0.3) * (0.78 + 0.36 * rows)));
  }
  veils = new THREE.DataTexture(data, H, H, THREE.RGFormat);
  (veils.wrapS = veils.wrapT = THREE.RepeatWrapping), (veils.generateMipmaps = true), (veils.minFilter = THREE.LinearMipmapLinearFilter), (veils.magFilter = THREE.LinearFilter), (veils.unpackAlignment = 1), (veils.needsUpdate = true);
  return veils;
}

/** What the shaders of a place may ask about its clouds. */
export interface CloudUniforms {
  [name: string]: THREE.IUniform;
  uCloudMap: THREE.IUniform<THREE.Texture>;
  /** How far the clouds have gone, in maps. */
  uCloudDrift: THREE.IUniform<THREE.Vector2>;
  /** The number on the map over which there is cloud, how far the sky is shut, how thick and dark it is, and how much of the sun's light the shade of one takes. */
  uCloud: THREE.IUniform<THREE.Vector4>;
  /** The painted sky, the last and the one before it, how far each has gone since, and how much of the last is seen: see `CLOUDS_SEEN_GLSL`. A look with round clouds has none. */
  uPainted: THREE.IUniform<THREE.Texture[]>;
  uPaintedAt: THREE.IUniform<THREE.Vector3[]>;
  uPaintedMix: THREE.IUniform<number>;
}
/** A picture of nothing, where there is none: a shader that is given no texture reads black, and black is a cloud. */
const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);
nothing.needsUpdate = true;
export const cloudUniforms = (): CloudUniforms => ({
  uCloudMap: { value: cloudMap().texture }, uCloudDrift: { value: new THREE.Vector2() }, uCloud: { value: new THREE.Vector4(1, 0, 0, 0) },
  uPainted: { value: [nothing, nothing] }, uPaintedAt: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uPaintedMix: { value: 1 },
});
/** The shade of clouds on the land: `cloudShade(place, way to the sun)` is how much of the sun's light is left there, 0 to 1. For whoever lights ground; the uniforms are among `Air.uniforms`. */
export const CLOUD_SHADE_GLSL = /* glsl */ `
uniform sampler2D uCloudMap; uniform vec2 uCloudDrift; uniform vec4 uCloud;
float cloudShade(vec3 place, vec3 to) {
  if (uCloud.w <= 0.0) return 1.0;
  vec2 q = (place.xz + to.xz / max(to.y, 0.12) * (${BASE + 200}.0 - place.y)) / ${TILE}.0 - uCloudDrift;
  float m = textureLod(uCloudMap, q, 1.0).r + (textureLod(uCloudMap, q * 0.37 + 0.5, 0.0).a - 0.5) * 0.5 + (textureLod(uCloudMap, q * 4.0, 2.0).g - 0.5) * 0.16;
  return 1.0 - uCloud.w * smoothstep(uCloud.x, uCloud.x + 0.2, m);
}`;

const km = (v: number): string => (v / 1000).toFixed(3);
/** The march: `cloudsAlong` gives what is seen of the clouds towards a way, and how much of the sky behind them is hidden. */
const SLAB_GLSL = /* glsl */ `
uniform vec3 uCloudLit, uCloudShade, uCloudHigh, uFrom; uniform vec4 uHigh; uniform float uPixel; uniform highp sampler3D uCloudBlock; uniform sampler2D uCloudVeil;
float shell(float up, float high) { float r = 6360.0 * up; return sqrt(r * r + 12720.0 * high + high * high) - r; }
vec4 mapped(vec2 q, float lod) { return textureLod(uCloudMap, q, lod); }
/* how far inside a cloud a place is, under 0 outside: where the map has it, a head as high as it is wide, and heads upon heads all over it; how deep between two heads it lies comes along */
float insideAt(vec3 at, float f, float lod, bool fine, out float fold) {
  vec2 q = at.xz / ${km(TILE)} - uCloudDrift; float over = mapped(q, lod).r + (mapped(q * 0.37 + 0.5, max(lod - 1.4, 0.0)).a - 0.5) * 0.5 - uCloud.x; fold = 0.5;
  if (over < -0.25) return -1.0;
  // (far off the heads are smaller than a point of the picture, and only their mean is left)
  vec3 p = vec3(at.x, at.y * 1.3, at.z) - vec3(uCloudDrift.x, 0.0, uCloudDrift.y) * ${km(TILE)};
  float h = mix(textureLod(uCloudBlock, p / 2.0, 0.0).r, 0.55, smoothstep(2.5, 5.0, lod));
  // (a small one stays low and lies flat, a great one towers, and none reaches the top of the slab, where it would be cut off)
  float great = smoothstep(-0.05, 0.42, over); over += (h - 0.52) * mix(0.34, 0.7, great) - f * sqrt(f) * mix(1.5, 0.42, great) - 0.9 * smoothstep(0.6, 1.0, f); fold = h;
  if (fine && over > -0.05 && lod < 4.0) { float g = textureLod(uCloudBlock, p / 0.72, 0.0).g; over -= (0.62 - g) * 0.4 * (0.45 + 0.7 * f) * smoothstep(0.45, 0.05, over) * smoothstep(4.0, 2.0, lod); fold = mix(h, g, 0.5); }
#ifdef FINE
  if (fine && over > -0.03 && lod < 1.5) over -= (0.6 - textureLod(uCloudBlock, p / 0.3 + 0.4, 0.0).g) * 0.12 * smoothstep(0.25, 0.0, over) * smoothstep(1.5, 0.5, lod);
#endif
  return over;
}
float thickOf(float over, float f, float lod) { return clamp(over * mix(13.0, 3.0, clamp(lod * 0.3, 0.0, 1.0)), 0.0, 1.0) * smoothstep(0.0, 0.05, f); }
/* the high ones: their light, not yet multiplied, and how much they hide */
vec4 highAlong(vec3 way, vec3 to, vec2 eye, float lod) {
  float up = way.y, cosine = dot(way, to), rise = smoothstep(0.015, 0.14, up); if (rise * (uHigh.x + uHigh.y) <= 0.0) return vec4(0.0);
  // ice, in patches: long fibres, with finer ones of another way in them
  vec2 p = eye + way.xz * shell(up, 8.5), q = p / 41.0 - uCloudDrift * 0.16; float n = max(lod + 0.6, 0.0), patches = mapped(p / 170.0 - uCloudDrift * 0.04, 0.0).a * 0.62 + mapped(p / 61.0 - uCloudDrift * 0.11 + 0.3, 0.0).a * 0.38;
  float ice = textureLod(uCloudVeil, q, n).r, thin = textureLod(uCloudVeil, mat2(0.8, 0.6, -0.6, 0.8) * q * 2.5 + 0.37, n + 1.0).r; ice = ice * (0.45 + 1.3 * thin) * smoothstep(0.62 - 0.36 * uHigh.x, 0.86 - 0.3 * uHigh.x, patches);
  // fleece, in other patches, with the light on one side of each tuft
  vec2 r = eye + way.xz * shell(up, 5.2); q = r / 17.0 - uCloudDrift * 0.45; float field = mapped(r / 74.0 - uCloudDrift * 0.1 + 0.6, 0.0).a * 0.7 + mapped(r / 23.0 - uCloudDrift * 0.33, 0.0).a * 0.3, edge = smoothstep(0.7 - 0.42 * uHigh.y, 0.95 - 0.36 * uHigh.y, field) * step(0.001, uHigh.y);
  float tuft = 0.0, side = 0.0;
  if (edge > 0.0) { vec2 toward = to.xz / max(length(to.xz), 0.05) * 0.011; float t = textureLod(uCloudVeil, q, n).g; tuft = smoothstep(0.62 - 0.4 * edge, 0.95 - 0.3 * edge, t + 0.1) * edge; side = clamp(0.5 + (t - textureLod(uCloudVeil, q + toward, n).g) * 2.6, 0.0, 1.0); }
  float shine = 0.85 + 0.35 * pow(max(cosine, 0.0), 4.0) + 1.1 * pow(max(cosine, 0.0), 40.0);
  vec3 lit = mix(uCloudHigh, uCloudLit, 0.35), one = uCloudHigh * shine + uCloudShade * 0.12, two = lit * mix(0.42, 1.05, side) * mix(1.0, shine, 0.6) + uCloudShade * 0.3; float a = clamp(ice * 0.8, 0.0, 0.8) * rise, b = tuft * 0.86 * rise;
  return vec4((one * a * (1.0 - b) + two * b) / max(a * (1.0 - b) + b, 1e-4), a * (1.0 - b) + b);
}
vec4 cloudsAlong(vec3 way, float start) {
  // (a shut sky goes down to the very edge, or a mirror would show a gap there)
  float up = max(way.y, 0.004);
  // (seen from up there the sun stands lower than from down here, and goes down after it: that is when clouds are lit from below)
  vec3 to = normalize(uFrom - vec3(0.0, 0.045 * smoothstep(0.35, 0.0, uFrom.y), 0.0));
  float under = max(${km(BASE)} - cameraPosition.y * 0.001, 0.5), deep = ${km(DEEP)} * (0.8 + 0.8 * uCloud.z), t0 = shell(up, under), t1 = min(shell(up, under + deep), t0 + 9.0), ds = (t1 - t0) / float(SLICES), cosine = dot(way, to);
  vec3 eye = vec3(cameraPosition.x, 0.0, cameraPosition.z) * 0.001, sum = vec3(0.0); float lod = clamp(log2(t0 * uPixel * ${((N * 1000) / TILE).toFixed(3)} / sqrt(max(up, 0.03))), 0.0, 5.0), left = 1.0, far = 1.0 - exp(-t0 * uHigh.z);
  // what goes straight through is thrown forwards, most of all by a rim: that is a silver lining. What is seen from the side the light comes from has none, but dark folds
  float ahead = max(cosine, 0.0), forth = 0.62 + 0.5 * ahead * ahead + 2.4 * pow(ahead, 14.0), folds = 0.55 - 0.3 * cosine;
  // long steps through clear air, and where one of them comes into a cloud, back out of it and on in short ones
  float t = t0 + ds * start, s = ds, fold, none;
  for (int i = 0; i < SLICES * 5 / 2; i++) {
    if (t > t1) break;
    float more = t * t + 12720.0 * t * up, f = clamp((more / (sqrt(40449600.0 + more) + 6360.0) - under) / deep, 0.0, 1.0); vec3 at = eye + way * t; float over = insideAt(at, f, lod, s < ds, fold), thick = thickOf(over, f, lod);
    if (thick <= 0.0) { s = min(s * 2.0, ds); t += s; continue; }
    if (s >= ds) { t = max(t - ds * 0.75, t0); s = ds * 0.25; continue; }
    float gone = 1.0 - exp(-thick * s * 34.0), veil = 0.0, last = 0.0; s = max(s * 0.5, ds * 0.25); t += s;
    // how much cloud lies towards the light, in ever longer steps
    for (int k = 1; k <= 5; k++) { float d = 0.022 * float(k * k), g = clamp(f + to.y * d / deep, 0.0, 1.3), o = g >= 1.2 ? -1.0 : insideAt(at + to * d, g, lod + 0.4 * float(k - 1), k < 3, none); veil += thickOf(o, max(g, 0.05), lod) * (d - last); last = d; }
    // straight light dies within some tens of metres; what is thrown about goes on and on, and so a cloud is white almost through and through
    float straight = exp(-veil * 26.0), about = 1.0 / (1.0 + 7.0 * veil), crease = mix(1.0, smoothstep(0.12, 0.72, fold), folds);
    vec3 here = uCloudLit * (straight * forth * (0.35 + 0.65 * crease) + 0.44 * about * (0.6 + 0.4 * crease)) + uCloudShade * (0.42 + 0.5 * f) * (0.7 + 0.4 * crease);
    sum += left * gone * here; left *= 1.0 - gone;
    if (left < 0.02) break;
  }
  float alpha = 1.0 - left;
  if (alpha > 0.002) sum /= alpha;
  // a shut sky is one ceiling: lighter where it is thin, and hung with dark lumps before a storm
  vec2 q = (eye.xz + way.xz * t0) / ${km(TILE)} - uCloudDrift; float tone = mapped(q * 0.62, lod).a * 0.5 + mapped(q * 0.31 + 0.2, lod).r * 0.3 + mapped(q * 2.0, lod + 1.0).r * 0.2, lump = mapped(q * 0.55 + 0.7, lod).r * 0.45 + mapped(q * 1.9 + 0.2, lod + 0.5).r * 0.4 + mapped(q * 3.1, lod + 2.0).g * 0.15;
  sum *= max(0.12, 1.0 - uCloud.y * ((tone - 0.5) * (0.5 + 0.7 * uCloud.z) + (smoothstep(0.22, 0.78, lump) - 0.5) * 1.3 * uCloud.z * uCloud.z));
  // far off it goes into the colour of the horizon, and between far clouds there is only that
  sum = mix(sum, throughAir(vec3(0.0), cameraPosition + vec3(way.x, 0.0, way.z) * 1e7), far * 0.8); alpha *= mix(smoothstep(0.8, 0.35, far) * smoothstep(0.0, 0.035, way.y), 1.0, uCloud.y);
  vec4 high = alpha < 0.99 ? highAlong(way, uFrom, eye.xz, lod) : vec4(0.0); float a = high.a * (1.0 - alpha);
  return vec4((sum * alpha + high.rgb * a) / max(alpha + a, 1e-4), clamp(alpha + a, 0.0, 1.0));
}`;
/** The whole sky as one picture: round it across, and up it by the root of the height, so that most of its rows are near the horizon. */
const PAINT_FRAGMENT = /* glsl */ `
#define STANDS cameraPosition
${AIR_GLSL}${CLOUD_SHADE_GLSL}${SLAB_GLSL}
varying vec2 vUv; uniform vec3 uAcross, uUpward, uAhead;
void main() {
#ifdef ROUND
  float a = vUv.x * 6.283185307, y = vUv.y * vUv.y, r = sqrt(max(1.0 - y * y, 0.0)); vec3 w = vec3(sin(a) * r, y, cos(a) * r);
#else
  vec3 w = normalize(uAhead + uAcross * (vUv.x * 2.0 - 1.0) + uUpward * (vUv.y * 2.0 - 1.0));
#endif
  vec4 c = cloudsAlong(w, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
  gl_FragColor = vec4(c.rgb * c.a, c.a);
}`;
/** `cloudsSeen(way)`: the clouds of the painted sky towards any way, their light already multiplied by how much they hide. What a mirror of water may ask. */
export const CLOUDS_SEEN_GLSL = /* glsl */ `
uniform sampler2D uPainted[2]; uniform vec3 uPaintedAt[2]; uniform float uPaintedMix;
vec2 paintedWhere(vec3 way, vec2 gone) {
  // (moved by as far as clouds and eye have gone since it was painted)
  float r = 6360.0 * way.y, far = sqrt(r * r + 12720.0 * ${km(BASE + 250)} + 2.25) - r; vec3 w = normalize(vec3(way.x * far + gone.x, way.y * far, way.z * far + gone.y));
  return vec2(atan(w.x, w.z) / 6.283185307, sqrt(max(w.y, 0.0)));
}
vec4 paintedAt(sampler2D t, vec3 way, vec2 gone) { return textureLod(t, paintedWhere(way, gone), 0.0); }
vec4 cloudsSeen(vec3 way) { return way.y <= 0.0 ? vec4(0.0) : mix(paintedAt(uPainted[0], way, uPaintedAt[0].xy), paintedAt(uPainted[1], way, uPaintedAt[1].xy), uPaintedMix); }`;

/** Lightning in the sky (`uFlash`: where it strikes, x and z, and how bright it flares, 0 to 1): `flashed(way)` is the light it throws on the air towards a way, `flashOn(way)` the same on a cloud that hangs there. */
export const FLASH_GLSL = /* glsl */ `
uniform vec4 uFlash; uniform float uExpose; uniform sampler2D uCloudMap;
vec3 flashed(vec3 w) {
  if (uFlash.z <= 0.0) return vec3(0.0);
  vec2 to = uFlash.xy - cameraPosition.xz; float near = max(dot(w.xz, to / max(length(to), 1.0)), 0.0); return uFlash.z / uExpose * vec3(0.40, 0.44, 0.55) * (0.12 + 0.5 * near * near * near) * exp(-1.6 * max(w.y, 0.0));
}
vec3 flashOn(vec3 w) {
  if (uFlash.z <= 0.0) return vec3(0.0);
  // (it lights them from within, and so shows how thick they are)
  vec2 at = cameraPosition.xz + w.xz / max(w.y, 0.02) * max(${BASE}.0 - cameraPosition.y, 500.0), off = (at - uFlash.xy) / 2300.0; float thin = 1.0 - smoothstep(0.15, 0.85, textureLod(uCloudMap, at / 5200.0, 1.0).r * 0.6 + textureLod(uCloudMap, at / 2100.0, 2.0).g * 0.4);
  return uFlash.z / uExpose * vec3(0.43, 0.46, 0.55) * (0.1 + 0.95 * exp(-dot(off, off))) * (0.25 + 1.1 * thin);
}`;
/** A painter's clouds: masses of warm light and violet shade, laid on wet, and then strokes that follow them. */
const STROKES_GLSL = /* glsl */ `
uniform vec3 uCloudLit, uCloudShade;
/* few tones, the light ones warm and the dark ones violet */
vec3 mixedTo(vec4 p, float off) {
  vec3 c = p.rgb / max(p.a, 1e-3); vec3 k = vec3(0.2126, 0.7152, 0.0722); float dark = dot(uCloudShade, k) * 0.72, light = dot(uCloudLit, k) * 1.25, t = clamp((dot(c, k) - dark) / max(light - dark, 1e-4), 0.0, 1.0) + off * 0.12, b = t * 3.4, f = floor(b);
  t = clamp((f + smoothstep(0.22, 0.78, b - f)) / 3.4, 0.0, 1.0); vec3 hue = c / max(dot(c, k), 1e-5), want = mix(vec3(0.93, 0.93, 1.34), vec3(1.07, 1.0, 0.86), smoothstep(0.1, 0.75, t));
  return mix(hue, want * mix(vec3(1.0), hue, 0.6), 0.6) * mix(dark, light, t) * mix(1.0, 0.92, uCloud.y);
}
vec4 stroked(vec3 w) {
  float a = atan(w.x, w.z) / 6.283185307, el = asin(clamp(w.y, 0.0, 1.0)) / 1.570796327;
  // the wet ground of it: the clouds, their edges dragged about by a broad brush
  vec2 drag = vec2(textureLod(uCloudMap, vec2(a * 9.0, el * 5.0), 0.0).b, textureLod(uCloudMap, vec2(a * 7.0 + 0.4, el * 6.0), 0.0).b) - 0.35; vec3 v = normalize(w + vec3(drag.x, drag.y * 0.6, -drag.x) * 0.02);
  vec4 p = cloudsSeen(v); float lies = smoothstep(0.12, 0.62, p.a + (drag.x + drag.y) * 0.2); vec4 c = vec4(mixedTo(p, drag.x), lies * 0.94);
  for (int coat = 0; coat < 2; coat++) {
    float k = float(coat), rows = 22.0 + 17.0 * k, row = floor(el * rows);
    for (float j = -1.0; j <= 1.0; j++) {
      float r = row + j; if (r < 0.0) continue;
      float cols = max(6.0, floor(cos(min((r + 0.5) / rows, 0.97) * 1.570796327) * (52.0 + 40.0 * k))), col = floor(a * cols);
      for (float i = -1.0; i <= 1.0; i++) {
        vec3 h = hashed(vec3(mod(col + i, cols), r, k + 3.0)); vec2 m = vec2((col + i + 0.5 + (h.x - 0.5) * 0.9) / cols, (r + 0.5 + (h.y - 0.5) * 0.9) / rows), d = vec2((a - m.x) * cols, (el - m.y) * rows);
        float turn = (h.z - 0.5) * 1.7 + 0.6 * sin(m.x * 31.0 + m.y * 9.0), s = sin(turn), o = cos(turn); d = vec2(d.x * o + d.y * s, d.y * o - d.x * s) / vec2(1.0, 0.52); d.y += 0.35 * d.x * d.x * (h.x - 0.5);
        if (max(abs(d.x), abs(d.y)) >= 1.0) continue;
        // (hairs of the brush run along it, and it runs dry towards its end)
        float hairs = textureLod(uCloudMap, vec2(d.x * 0.03 + h.x, d.y * 0.16 + h.y), 0.0).b, wet = smoothstep(1.0, 0.72, abs(d.y)) * smoothstep(1.0, 0.35, abs(d.x) + (0.45 - hairs) * 0.9);
        if (wet <= 0.02) continue;
        float y = sin(m.y * 1.570796327), q = sqrt(1.0 - y * y), b = m.x * 6.283185307; vec4 at = cloudsSeen(vec3(sin(b) * q, y, cos(b) * q)); float laid = wet * smoothstep(0.45, 0.7, at.a + (h.x - 0.5) * 0.2) * (0.45 + 0.35 * h.y);
        vec3 tone = mixedTo(at, (h.y - 0.5) * 1.4 + (hairs - 0.35) * 0.5); c = vec4(mix(c.rgb * c.a, tone, laid) / max(mix(c.a, 1.0, laid), 1e-3), mix(c.a, 1.0, laid));
      }
    }
  }
  return c;
}`;
const LAYER_FRAGMENT = /* glsl */ `${AIR_GLSL}${CLOUDS_SEEN_GLSL}${FLASH_GLSL}
/* the painted sky with four looks between its points, which take the grain of the march out of it: one look shows it as a comb along the edges of clouds */
vec4 evenAt(sampler2D t, vec3 way, vec2 gone) {
  vec2 q = paintedWhere(way, gone), e = 0.55 / vec2(textureSize(t, 0));
  return 0.25 * (textureLod(t, q + e, 0.0) + textureLod(t, q - e, 0.0) + textureLod(t, q + vec2(e.x, -e.y), 0.0) + textureLod(t, q + vec2(-e.x, e.y), 0.0));
}
varying vec3 vWay; uniform sampler2D uView; uniform vec3 uViewSize; uniform vec4 uCloud;
vec3 hashed(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
#ifdef STROKES
${STROKES_GLSL}
#endif
#ifdef BEAMS
uniform vec3 uFrom, uGlow;
/* the sun between clouds: what of the way across the sky to it is open lets a beam through into the haze on this side of them, and the beams stand like the sticks of a fan (from the last painting alone: how two are mixed shows in a cloud, but not in what it lets by) */
vec3 beams(vec3 w, float start) {
  float near = dot(w, uFrom), much = smoothstep(0.55, 0.96, near) * smoothstep(-0.01, 0.05, uFrom.y) * smoothstep(0.62, 0.3, uFrom.y) * smoothstep(1.1, 0.85, uCloud.x) * (1.0 - uCloud.y); if (much <= 0.0) return vec3(0.0);
  float open = 0.0, all = 0.0; for (int i = 0; i < 8; i++) { float k = (float(i) + start) / 8.0; vec3 at = normalize(mix(w, uFrom, k * 0.94)); float part = 1.0 - 0.6 * k; open += part * (1.0 - (at.y > 0.0 ? paintedAt(uPainted[1], at, uPaintedAt[1].xy).a : 0.0)); all += part; }
  open /= all; return uGlow * much * open * open * 0.42;
}
#endif
void main() {
  vec3 w = normalize(vWay); vec4 c = vec4(0.0);
#ifdef STROKES
  if (w.y > 0.0) c = stroked(w);
#else
  if (uViewSize.z > 0.5) {
    // (four looks between the points of the smaller picture, which take the grain of the march out of it)
    vec2 q = gl_FragCoord.xy / uViewSize.xy, e = 0.75 / uViewSize.xy; c = 0.25 * (textureLod(uView, q + e, 0.0) + textureLod(uView, q - e, 0.0) + textureLod(uView, q + vec2(e.x, -e.y), 0.0) + textureLod(uView, q + vec2(-e.x, e.y), 0.0));
  } else if (w.y > 0.0) c = mix(evenAt(uPainted[0], w, uPaintedAt[0].xy), evenAt(uPainted[1], w, uPaintedAt[1].xy), uPaintedMix);
  c.rgb /= max(c.a, 1e-3);
#endif
  c.rgb += flashOn(w);
#ifdef BEAMS
  if (w.y > 0.0) { vec3 b = beams(w, hashed(vec3(gl_FragCoord.xy, 1.0)).x); float a = max(c.a, min(dot(b, vec3(1.0)) * 4.0, 0.02)); c = vec4((c.rgb * c.a + b) / max(a, 1e-4), a); }
#endif
  if (c.a < 0.004) discard;
  gl_FragColor = vec4(throughAir(c.rgb, cameraPosition + vec3(w.x, max(w.y, 0.0), w.z) * 1e6), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor.a = c.a;
}`;

/** The size of the painted sky and the steps through it, by how much is asked of the machine. */
const pictureOf = (texture: number): { wide: number; high: number; steps: number } => (texture <= 128 ? { wide: 1024, high: 192, steps: 22 } : texture <= 256 ? { wide: 2048, high: 320, steps: 32 } : { wide: 1536, high: 256, steps: 28 });
const STRIPS = 32;
export interface Clouds {
  /** Lets the clouds go with the air, and says to the shaders how many there are. */
  update(f: Frame): void;
  before(f: Frame): void;
  dispose(): void;
}
/** The clouds of a look: `uniforms` are the sky's own, `shape` its dome. What is drawn is put into `object`, at `order` and just after. */
export function cloudsView(stage: Stage, object: THREE.Group, uniforms: Record<string, THREE.IUniform>, clouds: CloudUniforms, shape: THREE.BufferGeometry, far: string, order: number): Clouds {
  const drift = new THREE.Vector2(), flow = driftOf(drift, clouds, stage);
  if (stage.look.clouds === 'puffs') {
    const p = puffs(stage, object, uniforms, drift, far, order);
    return { update: (f) => (flow(f), p.update(f)), before: () => {}, dispose: p.dispose };
  }
  const q = stage.quality, { wide, high, steps } = pictureOf(q.texture), own = q.clouds > 0 && stage.look.clouds === 'real', target = (w: number, h: number): THREE.WebGLRenderTarget => {
    const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    t.texture.wrapS = THREE.RepeatWrapping;
    return t;
  };
  // the sky as it was painted last, the time before, and the one that is being painted
  let sheets = [0, 1, 2].map(() => ({ at: target(wide, high), drift: new THREE.Vector2(), eye: new THREE.Vector3() })), shown = sheets.slice(0, 2), strip = STRIPS, last: Mood | undefined, before: Mood | undefined, view: THREE.WebGLRenderTarget | undefined, seen = '', clock = -1;
  const across = new THREE.Vector3(), upward = new THREE.Vector3(), ahead = new THREE.Vector3(), stood = new THREE.Vector3(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), card = new THREE.PlaneGeometry(2, 2);
  const u = { ...uniforms, uCloudBlock: { value: cloudBlock() }, uCloudVeil: { value: highMap() }, uPixel: { value: (Math.PI * 2) / wide }, uAcross: { value: across }, uUpward: { value: upward }, uAhead: { value: ahead } };
  const vertex = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', painter = (more: Record<string, unknown>, set = {}): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => {
    const m = new THREE.Mesh(card, new THREE.ShaderMaterial({ uniforms: { ...u, ...set }, vertexShader: vertex, fragmentShader: PAINT_FRAGMENT, defines: more, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    m.frustumCulled = false;
    return m;
  }, round = painter({ ROUND: 1, SLICES: steps }), pixel = { value: 0.002 }, through = own ? painter({ SLICES: q.clouds, FINE: 1 }, { uPixel: pixel }) : undefined;
  const seenBy = { uView: { value: null as THREE.Texture | null }, uViewSize: { value: new THREE.Vector3() } };
  const layer = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...seenBy }, side: THREE.DoubleSide, depthWrite: false, defines: { ...(stage.look.clouds === 'strokes' ? { STROKES: 1 } : {}), ...(q.finish ? { BEAMS: 1 } : {}) }, vertexShader: `${far} varying vec3 vWay; void main() { vWay = position; gl_Position = farAway(position); }`, fragmentShader: LAYER_FRAGMENT,
    // (over the sky by how much they hide; what the picture itself hides of a page behind it stays as it is)
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }));
  (layer.frustumCulled = false), (layer.renderOrder = order), object.add(layer);
  let camera: THREE.Camera | undefined;
  // (another camera than the frame's, a mirror's, has no view of its own marched for it)
  layer.onBeforeRender = (_r, _s, c) => (seenBy.uViewSize.value.z = view && c === camera ? 1 : 0);
  const pass = (r: THREE.WebGLRenderer, mesh: THREE.Mesh, to: THREE.WebGLRenderTarget): void => {
    const was = r.getRenderTarget(), clear = r.autoClear, xr = r.xr.enabled;
    (r.autoClear = false), (r.xr.enabled = false), r.setRenderTarget(to), r.render(mesh, eye), r.setRenderTarget(was), (r.autoClear = clear), (r.xr.enabled = xr);
  };
  const place = (): void => shown.forEach((s, i) => {
    // (whole hundreds of maps are nothing: see `driftOf`)
    const d = clouds.uCloudDrift.value, turn = (v: number): number => v - Math.round(v / 100) * 100;
    clouds.uPaintedAt.value[i].set((stood.x - s.eye.x) / 1000 - (turn(d.x - s.drift.x) * TILE) / 1000, (stood.z - s.eye.z) / 1000 - (turn(d.y - s.drift.y) * TILE) / 1000, 0);
  });
  return {
    update(f) {
      flow(f), eyeOf(f, stood), (layer.visible = clouds.uCloud.value.x < 1.5), place();
    },
    before(f) {
      if (!layer.visible) return;
      // (another sky: at once after a jump of the hour or the weather, and where the clock stands; while a day goes by in a minute, the strips do it, some of them to a frame)
      const mood = moodOf(f.now), goes = f.time - clock > 0.004 || f.time < clock, all = !last || !before || apart(before, mood, 0.05) || (!goes && apart(last, mood, 0.03)), many = all ? STRIPS : apart(last!, mood, 0.05) ? 6 : 1;
      before = mood;
      eye.position.copy(stood), eye.updateMatrixWorld();
      // a strip a frame, as long as the game's clock goes
      if (all || goes) {
        if (all || strip === STRIPS) (strip = 0), sheets[2].drift.copy(clouds.uCloudDrift.value), sheets[2].eye.copy(stood);
        const to = sheets[2], w = wide / STRIPS, from = all ? 0 : strip, end = Math.min(STRIPS, from + many);
        to.at.scissorTest = true, to.at.scissor.set(from * w, 0, (end - from) * w, high), pass(f.renderer, round, to.at);
        (strip = end), (clock = f.time);
        if (strip === STRIPS) {
          (sheets = [sheets[1], sheets[2], sheets[0]]), (shown = [sheets[all ? 1 : 0], sheets[1]]), (last = mood), (clouds.uPainted.value = shown.map((s) => s.at.texture)), place();
        }
        // (while a new one is painted, the last comes up out of the one before it)
        clouds.uPaintedMix.value = all ? 1 : (strip % STRIPS) / STRIPS;
      }
      if (!through) return;
      const w = Math.max(1, Math.ceil(f.size[0] / 2)), h = Math.max(1, Math.ceil(f.size[1] / 2)), c = f.camera, lens = c.projectionMatrix.elements, key = `${w}/${h}/${lens[0]}/${lens[5]}/${f.time.toFixed(3)}/${c.matrixWorld.elements.map((x) => x.toFixed(4)).join()}/${JSON.stringify(mood)}`;
      if (key === seen) return;
      if (!view) view = target(w, h);
      else if (view.width !== w || view.height !== h) view.setSize(w, h);
      const tall = tallOf(c) / 2, e = c.matrixWorld.elements;
      across.set(e[0], e[1], e[2]).multiplyScalar((tall * lens[5]) / lens[0]), upward.set(e[4], e[5], e[6]).multiplyScalar(tall), ahead.set(-e[8], -e[9], -e[10]), (pixel.value = (2 * tall) / h);
      pass(f.renderer, through, view), (seen = key), (camera = c), (seenBy.uView.value = view.texture), seenBy.uViewSize.value.set(f.size[0], f.size[1], 1);
    },
    dispose: () => ((clouds.uPainted.value = [nothing, nothing]), sheets.forEach((s) => s.at.dispose()), view?.dispose(), card.dispose(), round.material.dispose(), through?.material.dispose(), layer.material.dispose(), object.remove(layer)),
  };
}
/** What makes one painted sky another: the way to the light, (where there is any: from the sun it goes over to the moon while neither gives light) and how much cloud there is and of what light, as bright as it is shown. */
type Mood = number[];
const moodOf = ({ light: l, state: { weather: w } }: Now): Mood => [...l.to.map((v) => v * Math.min(1, Math.max(...l.sun) * l.expose)), ...[...l.cloud.lit, ...l.cloud.shade, ...l.cloud.high].map((v) => v * l.expose), w.cloud * 2, w.dark];
const apart = (a: Mood, b: Mood, by: number): boolean => a.some((v, i) => Math.abs(v - b[i]) > by * (1 + Math.abs(v)));

/** Clouds go with the air; as the wind turns, they turn from where they are. */
function driftOf(drift: THREE.Vector2, u: CloudUniforms, stage: Stage): (f: Frame) => void {
  let gone = NaN;
  return ({ now: { wind, state, light } }) => {
    const [x, z] = wind.to, step = wind.run - gone;
    Math.abs(step) < 2000 ? drift.set(drift.x + x * step, drift.y + z * step) : drift.set(x * wind.run, z * wind.run), (gone = wind.run);
    // (a hundred maps on, at all the scales the map and the heads are looked at, things are where they were)
    u.uCloudDrift.value.set((drift.x / TILE) % 100, (drift.y / TILE) % 100);
    const bare = stage.land.model.heavens?.air === 0, c = bare ? 0 : state.weather.cloud, shut = THREE.MathUtils.smoothstep(c, 0.42, 1);
    u.uCloud.value.set(bare ? 2 : 1.03 - 0.82 * c - 0.62 * c ** 4 + 0.22 * (1 - THREE.MathUtils.smoothstep(c, 0, 0.28)), shut, state.weather.dark, light.night ? 0 : 0.8 * (1 - shut) * Math.min(1, c * 5));
  };
}

/** Which row or column of the map a metre is in. */
const spot = (v: number): number => Math.floor((v / TILE - Math.floor(v / TILE)) * N) % N;
/** Metres between a cartoon's clouds at the closest, how many of them to each side, and how many shapes there are. */
const APART = 1900, AROUND = 6, SHAPES = 6;
/** A cartoon's cloud, two units wide on a flat foot: balls heaped up to the middle, without what is inside another. */
function heap(seed: number, fine: number): THREE.BufferGeometry {
  const r = rng(seed), n = r.int(5, 8), balls: [x: number, y: number, z: number, r: number][] = [], ball = new THREE.IcosahedronGeometry(1, fine).getAttribute('position'), at: number[] = [], facing: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * 1.5 - 0.75 + r.range(-0.08, 0.08), big = (0.2 + 0.24 * (1 - x * x)) * r.range(0.8, 1.2);
    balls.push([x, big * 0.42, r.range(-0.2, 0.2), big]);
    if (Math.abs(x) < 0.5) balls.push([x + r.range(-0.15, 0.15), big * r.range(0.95, 1.3), r.range(-0.12, 0.12), big * r.range(0.6, 0.85)]);
  }
  balls.forEach(([bx, by, bz, br], b) => {
    for (let t = 0; t < ball.count; t += 3) {
      const tri = [0, 1, 2].map((k) => { const v = [ball.getX(t + k), ball.getY(t + k), ball.getZ(t + k)], y = by + v[1] * br; return { p: [bx + v[0] * br, Math.max(y, y * 0.12), bz + v[2] * br], n: y < 0 ? [v[0] * 0.4, -1, v[2] * 0.4] : v }; });
      if (balls.some(([x, y, z, q], k) => k !== b && tri.every(({ p }) => (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 < (q * 0.97) ** 2 && p[1] > 0))) continue;
      for (const v of tri) at.push(...v.p), facing.push(...v.n);
    }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3));
}
/** A cartoon's clouds: heaps that stand where the map has cloud, drawn with a depth of their own that is forgotten before anything else is drawn. */
function puffs(stage: Stage, object: THREE.Group, uniforms: Record<string, THREE.IUniform>, drift: THREE.Vector2, far: string, order: number): { update(f: Frame): void; dispose(): void } {
  const { look, quality } = stage, { mass } = cloudMap(), shapes = Array.from({ length: SHAPES }, (_, i) => heap(4100 + i, look.facet ? 1 : quality.texture <= 128 ? 2 : 4)), most = (AROUND * 2 + 1) ** 2, own = { uLine: { value: new THREE.Vector3() }, uWide: { value: 0 }, uNear: { value: 1 } }, line = new THREE.Color(look.lineColor);
  const vertex = (out: boolean): string => `${far} uniform float uNear, uWide; varying vec3 vPlace, vFace; varying float vHigh;
void main() {
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(instanceMatrix) * normal), way = p.xyz - cameraPosition; vPlace = p.xyz; vFace = n; vHigh = position.y;
  ${out ? 'way += n * length(way) * uWide;' : ''}
  // (brought near along the same rays, which the eye cannot tell, so that no camera is too short of sight for it)
  gl_Position = lensed(mat3(viewMatrix) * way * uNear);
}`;
  const body = new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, side: THREE.DoubleSide, defines: { ...(look.facet ? { FACET: 1 } : {}), BANDS: look.shade === 'cel' ? look.bands.toFixed(1) : '0.0', EDGE: Math.max(look.edge, 0.02).toFixed(3) }, vertexShader: vertex(false), fragmentShader: /* glsl */ `${AIR_GLSL}${FLASH_GLSL}
uniform vec3 uCloudLit, uCloudShade, uFrom, uZenith, uGlow; uniform vec4 uCloud; varying vec3 vPlace, vFace; varying float vHigh;
void main() {
  vec3 n = normalize(vFace);
#ifdef FACET
  n = normalize(cross(dFdx(vPlace), dFdy(vPlace))); if (dot(n, vFace) < 0.0) n = -n;
#endif
  // round light: from the sun, and more of it the higher on the heap
  float k = clamp((dot(n, uFrom) * 0.5 + 0.5) * 0.66 + clamp(vHigh * 1.2, 0.0, 1.0) * 0.3 + n.y * 0.16, 0.0, 1.0);
  if (BANDS > 0.5) { float b = k * (BANDS + 0.6) - 0.3, f = floor(b); k = clamp((f + smoothstep(0.5 - EDGE, 0.5 + EDGE, b - f)) / BANDS, 0.0, 1.0); } else k = smoothstep(0.12, 0.85, k);
  vec3 dark = mix(uCloudShade, uZenith * 1.6 * dot(uCloudShade, vec3(0.3333)) / max(dot(uZenith, vec3(0.3333)), 1e-3), 0.35 * (1.0 - uCloud.y)), c = mix(dark, uCloudLit, k); c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.3));
  // (one that stands before the sun has a bright hem)
  vec3 way = normalize(vPlace - cameraPosition); c = mix(c, uGlow * 1.25, smoothstep(0.6, 0.6 + EDGE * 2.0, 1.0 - abs(dot(n, way))) * smoothstep(0.55, 0.95, dot(way, uFrom)) * (1.0 - uCloud.y));
  gl_FragColor = vec4(throughAir(c + flashOn(way), vPlace), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const inked = look.line > 0 ? new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, side: THREE.BackSide, vertexShader: vertex(true), fragmentShader: `${AIR_GLSL} uniform vec3 uLine; varying vec3 vPlace; void main() { gl_FragColor = vec4(throughAir(uLine, vPlace), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }) : undefined;
  const put = (m: THREE.Mesh, at: number): THREE.Mesh => ((m.frustumCulled = false), (m.renderOrder = at), object.add(m), m), sets = shapes.map((g) => new THREE.InstancedMesh(g, body, most)), lines = inked ? shapes.map((g) => new THREE.InstancedMesh(g, inked, most)) : [];
  sets.forEach((m) => put(m, order)), lines.forEach((m) => put(m, order));
  const last = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, colorWrite: false }));
  last.onAfterRender = (r) => r.clearDepth();
  put(last, order + 1);
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  return {
    update(f) {
      const eye = f.camera.position, { x: edge, y: shut } = uniforms.uCloud.value as THREE.Vector4, ci = Math.floor((eye.x - drift.x) / APART), cj = Math.floor((eye.z - drift.y) / APART), counts = new Int32Array(SHAPES);
      for (let j = -AROUND; j <= AROUND; j++) for (let i = -AROUND; i <= AROUND; i++) {
        const h = hash2(977, ci + i, cj + j), a = (h & 1023) / 1023, b = ((h >>> 10) & 1023) / 1023, c = ((h >>> 20) & 1023) / 1023, x = (ci + i + 0.5 + (a - 0.5) * 0.6) * APART, z = (cj + j + 0.5 + (b - 0.5) * 0.6) * APART;
        const m = mass[spot(z) * N + spot(x)], away = Math.hypot(x + drift.x - eye.x, z + drift.y - eye.z), grown = THREE.MathUtils.smoothstep(m, edge - 0.42, edge - 0.02) * (1 - THREE.MathUtils.smoothstep(away, APART * (AROUND - 0.8), APART * (AROUND + 0.4)));
        if (grown < 0.12) continue;
        // (one overhead would fill the sky, and one far off be a crumb; under a shut sky they are a ceiling, each into the next)
        const v = h % SHAPES, wide = APART * (0.3 + 0.45 * c) * (0.4 + 0.6 * grown) * (0.5 + (0.65 * away) / (APART * AROUND)) * (1 + 0.8 * shut);
        sets[v].setMatrixAt(counts[v]++, m4.compose(p.set(x + drift.x, BASE * (0.6 + 0.7 * a), z + drift.y), turn.setFromAxisAngle(Y, b * 6.283), size.set(wide, wide * (0.75 + 0.25 * b), wide)));
      }
      sets.forEach((m, v) => ((m.count = counts[v]), (m.visible = counts[v] > 0), (m.instanceMatrix.needsUpdate = true), lines[v] && ((lines[v].instanceMatrix = m.instanceMatrix), (lines[v].count = m.count), (lines[v].visible = m.visible))));
      (own.uNear.value = Math.min(1, (f.camera.far * 0.8) / (APART * AROUND * 1.6))), (own.uWide.value = (look.line * 0.9 * tallOf(f.camera)) / 1080), own.uLine.value.set(line.r, line.g, line.b).divideScalar(f.now.light.expose);
    },
    dispose: () => (shapes.forEach((g) => g.dispose()), [...sets, ...lines].forEach((m) => (object.remove(m), m.dispose())), body.dispose(), inked?.dispose(), object.remove(last), last.geometry.dispose(), (last.material as THREE.Material).dispose()),
  };
}
