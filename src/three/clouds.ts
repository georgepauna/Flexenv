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
import type { Frame, Stage } from './types';

const N = 256, M = 48;
/** Metres the map covers before it comes again, how high the feet of clouds are, and how deep a fair day's are. */
const TILE = 9000, BASE = 1250, DEEP = 950;
interface CloudMap {
  texture: THREE.DataTexture;
  /** Its red as numbers from 0 to 1, for what is placed by it. */
  mass: Float32Array;
}
let made: CloudMap | undefined, solid: THREE.Data3DTexture | undefined;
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
/** Round heads side by side in a square or a block that comes round, `p` to a side: 1 in the middle of each, 0 between them. */
function heads(seed: number, p: number, deep = false): (x: number, y: number, z?: number) => number {
  const n = deep ? p : 1, g = Float32Array.from({ length: p * p * n * 3 }, (_, i) => hash2(seed, i, p) / 4294967296), turn = (i: number): number => (i < 0 ? i + p : i >= p ? i - p : i);
  return (x, y, z = 0) => {
    (x *= p), (y *= p), (z *= n);
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    let near = 1;
    for (let c = deep ? -1 : 0; c <= (deep ? 1 : 0); c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = ((deep ? turn(k + c) * p : 0) + turn(j + b)) * p * 3 + turn(i + a) * 3, dx = i + a + g[q] - x, dy = j + b + g[q + 1] - y, dz = deep ? k + c + g[q + 2] - z : 0, d = dx * dx + dy * dy + dz * dz;
      if (d < near) near = d;
    }
    return 1 - Math.sqrt(near);
  };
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
  const data = new Uint8Array(M * M * M * 2), a = heads(21, 4, true), b = heads(22, 9, true), c = heads(23, 16, true);
  for (let k = 0; k < M; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = i / M, y = j / M, z = k / M, two = b(x, y, z), at = ((k * M + j) * M + i) * 2;
    (data[at] = byte((a(x, y, z) * 0.62 + two * 0.38) * 1.3)), (data[at + 1] = byte((two + c(x, y, z)) * 0.65));
  }
  solid = new THREE.Data3DTexture(data, M, M, M);
  (solid.format = THREE.RGFormat), (solid.wrapS = solid.wrapT = solid.wrapR = THREE.RepeatWrapping), (solid.minFilter = solid.magFilter = THREE.LinearFilter), (solid.unpackAlignment = 1), (solid.needsUpdate = true);
  return solid;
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
uniform vec3 uCloudLit, uCloudShade, uFrom; uniform float uPixel, uCirrus; uniform highp sampler3D uCloudBlock;
float shell(float up, float high) { float r = 6360.0 * up; return sqrt(r * r + 12720.0 * high + high * high) - r; }
vec4 mapped(vec2 q, float lod) { return textureLod(uCloudMap, q, lod); }
/* how thick cloud is at a place: where the map has it, a flat foot, a head as high as it is wide, and heads upon heads all over it */
float thickAt(vec3 at, float f, float lod, bool fine) {
  vec2 q = at.xz / ${km(TILE)} - uCloudDrift; float m = mapped(q, lod).r + (mapped(q * 0.37 + 0.5, max(lod - 1.4, 0.0)).a - 0.5) * 0.5, over = m - uCloud.x - 0.55 * f * sqrt(f);
  if (over < -0.3) return 0.0;
  // (far off the heads are smaller than a point of the picture, and only their mean is left)
  vec3 p = vec3(at.x, at.y * 1.15, at.z) - vec3(uCloudDrift.x, 0.0, uCloudDrift.y) * ${km(TILE)};
  over += (mix(textureLod(uCloudBlock, p / 2.1, 0.0).r, 0.55, smoothstep(2.0, 4.5, lod)) - 0.52) * 0.62;
  if (fine && over > 0.0 && lod < 4.0) over -= (1.0 - textureLod(uCloudBlock, p / 0.62, 0.0).g) * 0.22 * (0.35 + f) * smoothstep(0.35, 0.0, over);
#ifdef FINE
  if (fine && over > 0.0 && lod < 1.5) over -= (1.0 - textureLod(uCloudBlock, p / 0.33 + 0.4, 0.0).g) * 0.2 * smoothstep(0.3, 0.0, over) * smoothstep(1.5, 0.5, lod);
#endif
  return clamp(over * mix(8.0, 2.0, clamp(lod * 0.3, 0.0, 1.0)), 0.0, 1.0) * smoothstep(0.0, 0.07, f);
}
vec4 cloudsAlong(vec3 way, vec3 to, float start) {
  float up = way.y;
  if (up < 0.004) return vec4(0.0);
  float under = max(${km(BASE)} - cameraPosition.y * 0.001, 0.12), deep = ${km(DEEP)} * (0.8 + 0.8 * uCloud.z), t0 = shell(up, under), t1 = min(shell(up, under + deep), t0 + 14.0), ds = (t1 - t0) / float(SLICES), cosine = dot(way, to);
  vec3 eye = vec3(cameraPosition.x, 0.0, cameraPosition.z) * 0.001, sum = vec3(0.0); float lod = clamp(log2(t0 * uPixel * ${((N * 1000) / TILE).toFixed(3)} / sqrt(max(up, 0.03))), 0.0, 5.0), left = 1.0, far = 1.0 - exp(-t0 / 38.0);
  // what is thrown on forwards makes the rim of a cloud shine that stands before the sun
  float phase = 0.85 + 0.75 * pow(max(cosine, 0.0), 8.0);
  // long steps through clear air, and where one of them comes into a cloud, back out of it and on in short ones
  float t = t0 + ds * start, s = ds;
  for (int i = 0; i < SLICES * 5 / 2; i++) {
    if (t > t1) break;
    float more = t * t + 12720.0 * t * up, f = clamp((more / (sqrt(40449600.0 + more) + 6360.0) - under) / deep, 0.0, 1.0); vec3 at = eye + way * t; float thick = thickAt(at, f, lod, s < ds);
    if (thick <= 0.0) { s = min(s * 2.0, ds); t += s; continue; }
    if (s >= ds) { t = max(t - ds * 0.75, t0); s = ds * 0.25; continue; }
    float gone = 1.0 - exp(-thick * s * 16.0), veil = 0.0; s = max(s * 0.5, ds * 0.25); t += s;
    for (int k = 1; k <= 4; k++) { float far = 0.0245 * float(k * k); veil += max(thickAt(at + to * far, clamp(f + to.y * far / deep, 0.0, 1.2), lod + 0.5, false) - 0.15, 0.0) * (0.6 + 0.4 * float(k)); }
    // light goes straight in and dies soon, or is thrown about and goes far; the first of a rim one sees through has little of it
    float lit = (0.62 * exp(-veil * 1.1) + 0.38 * exp(-veil * 0.22)) * (0.5 + 0.5 * smoothstep(1.0, 0.4, left));
    sum += left * gone * (uCloudLit * lit * phase + uCloudShade * (0.5 + 0.55 * f) * (0.72 + 0.5 * textureLod(uCloudBlock, at / 0.9, 0.0).r)); left *= 1.0 - gone;
    if (left < 0.02) break;
  }
  float alpha = 1.0 - left;
  if (alpha > 0.002) sum /= alpha;
  // a shut sky is one ceiling: lighter where it is thin, and hung with dark lumps before a storm
  vec2 q = (eye.xz + way.xz * t0) / ${km(TILE)} - uCloudDrift; float tone = mapped(q * 0.62, lod).a * 0.5 + mapped(q * 0.31 + 0.2, lod).r * 0.3 + mapped(q * 2.0, lod + 1.0).r * 0.2, lump = mapped(q + 0.7, lod).r * 0.65 + mapped(q * 4.0, lod + 2.0).g * 0.35;
  sum *= 1.0 - uCloud.y * ((tone - 0.5) * (0.36 + 0.5 * uCloud.z) + (lump - 0.45) * 0.75 * uCloud.z * uCloud.z);
  // high fibres, behind everything
  float th = shell(up, 8.0), fibres = mapped((eye.xz + way.xz * th) / 34.0 - uCloudDrift * 0.2, max(lod - 0.5, 0.0)).b * smoothstep(0.02, 0.2, up) * uCirrus * (1.0 - alpha);
  sum = (sum * alpha + mix(uCloudLit, uCloudShade, 0.2) * fibres) / max(alpha + fibres, 1e-4); alpha += fibres;
  // far off it goes into the colour of the horizon, and between far clouds there is only that
  sum = mix(sum, throughAir(vec3(0.0), cameraPosition + vec3(way.x, 0.0, way.z) * 1e7), far); alpha *= mix(smoothstep(0.72, 0.25, far), 1.0, uCloud.y);
  return vec4(sum, clamp(alpha, 0.0, 1.0));
}`;
/** The whole sky as one picture: round it across, and up it by the root of the height, so that most of its rows are near the horizon. */
const PAINT_FRAGMENT = /* glsl */ `${AIR_GLSL}${CLOUD_SHADE_GLSL}${SLAB_GLSL}
varying vec2 vUv; uniform vec3 uAcross, uUpward, uAhead;
void main() {
#ifdef ROUND
  float a = vUv.x * 6.283185307, y = vUv.y * vUv.y, r = sqrt(max(1.0 - y * y, 0.0)); vec3 w = vec3(sin(a) * r, y, cos(a) * r);
#else
  vec3 w = normalize(uAhead + uAcross * (vUv.x * 2.0 - 1.0) + uUpward * (vUv.y * 2.0 - 1.0));
#endif
  vec4 c = cloudsAlong(w, uFrom, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
  gl_FragColor = vec4(c.rgb * c.a, c.a);
}`;
/** `cloudsSeen(way)`: the clouds of the painted sky towards any way, their light already multiplied by how much they hide. What a mirror of water may ask. */
export const CLOUDS_SEEN_GLSL = /* glsl */ `
uniform sampler2D uPainted[2]; uniform vec3 uPaintedAt[2]; uniform float uPaintedMix;
vec4 paintedAt(sampler2D t, vec3 way, vec2 gone) {
  // (moved by as far as clouds and eye have gone since it was painted)
  float r = 6360.0 * way.y, far = sqrt(r * r + 12720.0 * ${km(BASE + 250)} + 2.25) - r; vec3 w = normalize(vec3(way.x * far + gone.x, way.y * far, way.z * far + gone.y));
  return textureLod(t, vec2(atan(w.x, w.z) / 6.283185307, sqrt(max(w.y, 0.0))), 0.0);
}
vec4 cloudsSeen(vec3 way) { return way.y <= 0.0 ? vec4(0.0) : mix(paintedAt(uPainted[0], way, uPaintedAt[0].xy), paintedAt(uPainted[1], way, uPaintedAt[1].xy), uPaintedMix); }`;

const LAYER_FRAGMENT = /* glsl */ `${AIR_GLSL}${CLOUDS_SEEN_GLSL}
varying vec3 vWay; uniform sampler2D uView, uCloudMap; uniform vec3 uViewSize; uniform vec4 uCloud;
vec3 hashed(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
void main() {
  vec3 w = normalize(vWay); vec4 c = vec4(0.0);
#ifdef STROKES
  // three coats, broad to fine: each dab has the colour the clouds have at its middle, or is not laid at all
  float a = atan(w.x, w.z) / 6.283185307, el = asin(clamp(w.y, 0.0, 1.0)) / 1.570796327;
  for (int coat = 0; coat < 3; coat++) {
    float k = float(coat), rows = 15.0 + 11.0 * k, row = floor(el * rows);
    for (float j = -1.0; j <= 1.0; j++) {
      float r = row + j; if (r < 0.0) continue;
      float cols = max(6.0, floor(cos(min((r + 0.5) / rows, 0.97) * 1.570796327) * (34.0 + 26.0 * k))), col = floor(a * cols);
      for (float i = -1.0; i <= 1.0; i++) {
        vec3 h = hashed(vec3(mod(col + i, cols), r, k + 3.0)); vec2 m = vec2((col + i + 0.5 + (h.x - 0.5) * 0.7) / cols, (r + 0.5 + (h.y - 0.5) * 0.7) / rows), d = vec2((a - m.x) * cols, (el - m.y) * rows);
        float turn = (h.z - 0.5) * 0.9 + 0.35 * sin(m.x * 25.0), s = sin(turn), o = cos(turn); d = vec2(d.x * o + d.y * s, d.y * o - d.x * s) / vec2(1.05, 0.62);
        float bristle = textureLod(uCloudMap, vec2(d.x * 0.06 + h.x, d.y * 0.22 + h.y), 0.0).b - 0.35, edge = 1.0 - length(d) + bristle * 0.35;
        if (edge <= 0.0) continue;
        float y = sin(m.y * 1.570796327), q = sqrt(1.0 - y * y), b = m.x * 6.283185307; vec4 p = cloudsSeen(vec3(sin(b) * q, y, cos(b) * q));
        // (fewer tones than there are, each a little warmer or cooler than it should be)
        float laid = smoothstep(0.0, 0.14, edge) * smoothstep(0.4, 0.62, p.a + (h.x - 0.5) * 0.25); vec3 t = p.rgb / max(p.a, 1e-3) * (1.0 + 0.28 * h.y) * (1.0 + 0.16 * bristle) * mix(vec3(1.05, 1.0, 0.93), vec3(0.95, 0.99, 1.07), h.z);
        c = mix(c, vec4(t, 1.0), laid * mix(0.92, 1.0, uCloud.y));
      }
    }
  }
#else
  if (uViewSize.z > 0.5) {
    // (four looks between the points of the smaller picture, which take the grain of the march out of it)
    vec2 q = gl_FragCoord.xy / uViewSize.xy, e = 0.75 / uViewSize.xy; c = 0.25 * (textureLod(uView, q + e, 0.0) + textureLod(uView, q - e, 0.0) + textureLod(uView, q + vec2(e.x, -e.y), 0.0) + textureLod(uView, q + vec2(-e.x, e.y), 0.0));
  } else c = cloudsSeen(w);
  c.rgb /= max(c.a, 1e-3);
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
    const p = puffs(stage, object, uniforms, drift, order);
    return { update: (f) => (flow(f), p.update(f)), before: () => {}, dispose: p.dispose };
  }
  const q = stage.quality, { wide, high, steps } = pictureOf(q.texture), own = q.clouds > 0 && stage.look.clouds === 'real', target = (w: number, h: number): THREE.WebGLRenderTarget => {
    const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    t.texture.wrapS = THREE.RepeatWrapping;
    return t;
  };
  // the sky as it was painted last, the time before, and the one that is being painted
  let sheets = [0, 1, 2].map(() => ({ at: target(wide, high), drift: new THREE.Vector2(), eye: new THREE.Vector3() })), shown = sheets.slice(0, 2), strip = STRIPS, last: Mood | undefined, view: THREE.WebGLRenderTarget | undefined, seen = '', clock = -1;
  const across = new THREE.Vector3(), upward = new THREE.Vector3(), ahead = new THREE.Vector3(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), card = new THREE.PlaneGeometry(2, 2);
  const u = { ...uniforms, uCloudBlock: { value: cloudBlock() }, uPixel: { value: (Math.PI * 2) / wide }, uAcross: { value: across }, uUpward: { value: upward }, uAhead: { value: ahead } };
  const vertex = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', painter = (more: Record<string, unknown>, set = {}): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => {
    const m = new THREE.Mesh(card, new THREE.ShaderMaterial({ uniforms: { ...u, ...set }, vertexShader: vertex, fragmentShader: PAINT_FRAGMENT, defines: more, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    m.frustumCulled = false;
    return m;
  }, round = painter({ ROUND: 1, SLICES: steps }), pixel = { value: 0.002 }, through = own ? painter({ SLICES: q.clouds, FINE: 1 }, { uPixel: pixel }) : undefined;
  const seenBy = { uView: { value: null as THREE.Texture | null }, uViewSize: { value: new THREE.Vector3() } };
  const layer = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...seenBy }, side: THREE.DoubleSide, depthWrite: false, defines: stage.look.clouds === 'strokes' ? { STROKES: 1 } : {}, vertexShader: `${far} varying vec3 vWay; void main() { vWay = position; gl_Position = farAway(position); }`, fragmentShader: LAYER_FRAGMENT,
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
  const place = (f: Frame): void => shown.forEach((s, i) => {
    // (whole hundreds of maps are nothing: see `driftOf`)
    const d = clouds.uCloudDrift.value, turn = (v: number): number => v - Math.round(v / 100) * 100;
    clouds.uPaintedAt.value[i].set((f.camera.position.x - s.eye.x) / 1000 - (turn(d.x - s.drift.x) * TILE) / 1000, (f.camera.position.z - s.eye.z) / 1000 - (turn(d.y - s.drift.y) * TILE) / 1000, 0);
  });
  return {
    update(f) {
      flow(f), (layer.visible = clouds.uCloud.value.x < 1.5), place(f);
    },
    before(f) {
      if (!layer.visible) return;
      const mood = moodOf(f.now), all = !last || apart(last, mood);
      eye.position.copy(f.camera.position), eye.updateMatrixWorld();
      // a strip a frame, as long as the game's clock goes; the whole sky at once where it is another sky
      if (all || f.time - clock > 0.004 || f.time < clock) {
        if (all || strip === STRIPS) (strip = 0), sheets[2].drift.copy(clouds.uCloudDrift.value), sheets[2].eye.copy(f.camera.position);
        const to = sheets[2], w = wide / STRIPS;
        to.at.scissorTest = true, to.at.scissor.set(all ? 0 : strip * w, 0, all ? wide : w, high), pass(f.renderer, round, to.at);
        (strip = all ? STRIPS : strip + 1), (clock = f.time);
        if (strip === STRIPS) {
          (sheets = [sheets[1], sheets[2], sheets[0]]), (shown = [sheets[all ? 1 : 0], sheets[1]]), (last = mood), (clouds.uPainted.value = shown.map((s) => s.at.texture)), place(f);
        }
        // (while a new one is painted, the last comes up out of the one before it)
        clouds.uPaintedMix.value = all ? 1 : (strip % STRIPS) / STRIPS;
      }
      if (!through) return;
      const w = Math.max(1, Math.ceil(f.size[0] / 2)), h = Math.max(1, Math.ceil(f.size[1] / 2)), c = f.camera, key = `${w}/${h}/${c.fov}/${f.time.toFixed(3)}/${c.matrixWorld.elements.map((x) => x.toFixed(4)).join()}/${JSON.stringify(mood)}`;
      if (key === seen) return;
      if (!view) view = target(w, h);
      else if (view.width !== w || view.height !== h) view.setSize(w, h);
      const tall = Math.tan((c.fov * Math.PI) / 360) / c.zoom, e = c.matrixWorld.elements;
      across.set(e[0], e[1], e[2]).multiplyScalar(tall * c.aspect), upward.set(e[4], e[5], e[6]).multiplyScalar(tall), ahead.set(-e[8], -e[9], -e[10]), (pixel.value = (2 * tall) / h);
      pass(f.renderer, through, view), (seen = key), (camera = c), (seenBy.uView.value = view.texture), seenBy.uViewSize.value.set(f.size[0], f.size[1], 1);
    },
    dispose: () => ((clouds.uPainted.value = [nothing, nothing]), sheets.forEach((s) => s.at.dispose()), view?.dispose(), card.dispose(), round.material.dispose(), through?.material.dispose(), layer.material.dispose(), object.remove(layer)),
  };
}
/** What makes one painted sky another: the way to the light, and how much cloud there is and of what light. */
type Mood = number[];
const moodOf = ({ light: l, state: { weather: w } }: Now): Mood => [...l.to, ...l.cloud.lit, ...l.cloud.shade, w.cloud * 2, w.dark];
const apart = (a: Mood, b: Mood): boolean => a.some((v, i) => Math.abs(v - b[i]) > 0.1 + 0.1 * Math.abs(v));

/** Clouds go with the air; as the wind turns, they turn from where they are. */
function driftOf(drift: THREE.Vector2, u: CloudUniforms, stage: Stage): (f: Frame) => void {
  let gone = NaN;
  return ({ now: { wind, state, light } }) => {
    const [x, z] = wind.to, step = wind.run - gone;
    Math.abs(step) < 2000 ? drift.set(drift.x + x * step, drift.y + z * step) : drift.set(x * wind.run, z * wind.run), (gone = wind.run);
    // (a hundred maps on, at all the scales the map is looked at, things are where they were)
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
function puffs(stage: Stage, object: THREE.Group, uniforms: Record<string, THREE.IUniform>, drift: THREE.Vector2, order: number): { update(f: Frame): void; dispose(): void } {
  const { look, quality } = stage, { mass } = cloudMap(), shapes = Array.from({ length: SHAPES }, (_, i) => heap(4100 + i, look.facet ? 1 : quality.texture <= 128 ? 2 : 4)), most = (AROUND * 2 + 1) ** 2, own = { uLine: { value: new THREE.Vector3() }, uWide: { value: 0 }, uNear: { value: 1 } }, line = new THREE.Color(look.lineColor);
  const vertex = (out: boolean): string => `uniform float uNear, uWide; varying vec3 vPlace, vFace; varying float vHigh;
void main() {
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(instanceMatrix) * normal), way = p.xyz - cameraPosition; vPlace = p.xyz; vFace = n; vHigh = position.y;
  ${out ? 'way += n * length(way) * uWide;' : ''}
  // (brought near along the same rays, which the eye cannot tell, so that no camera is too short of sight for it)
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * way * uNear, 1.0);
}`;
  const body = new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, side: THREE.DoubleSide, defines: { ...(look.facet ? { FACET: 1 } : {}), BANDS: look.shade === 'cel' ? look.bands.toFixed(1) : '0.0', EDGE: Math.max(look.edge, 0.02).toFixed(3) }, vertexShader: vertex(false), fragmentShader: /* glsl */ `${AIR_GLSL}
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
  gl_FragColor = vec4(throughAir(c, vPlace), 1.0);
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
      const eye = f.camera.position, edge = (uniforms.uCloud.value as THREE.Vector4).x, ci = Math.floor((eye.x - drift.x) / APART), cj = Math.floor((eye.z - drift.y) / APART), counts = new Int32Array(SHAPES);
      for (let j = -AROUND; j <= AROUND; j++) for (let i = -AROUND; i <= AROUND; i++) {
        const h = hash2(977, ci + i, cj + j), a = (h & 1023) / 1023, b = ((h >>> 10) & 1023) / 1023, c = ((h >>> 20) & 1023) / 1023, x = (ci + i + 0.5 + (a - 0.5) * 0.6) * APART, z = (cj + j + 0.5 + (b - 0.5) * 0.6) * APART;
        const m = mass[spot(z) * N + spot(x)], away = Math.hypot(x + drift.x - eye.x, z + drift.y - eye.z), grown = THREE.MathUtils.smoothstep(m, edge - 0.42, edge - 0.02) * (1 - THREE.MathUtils.smoothstep(away, APART * (AROUND - 0.8), APART * (AROUND + 0.4)));
        if (grown < 0.12) continue;
        // (one overhead would fill the sky, and one far off be a crumb)
        const v = h % SHAPES, wide = APART * (0.3 + 0.45 * c) * (0.4 + 0.6 * grown) * (0.5 + (0.65 * away) / (APART * AROUND));
        sets[v].setMatrixAt(counts[v]++, m4.compose(p.set(x + drift.x, BASE * (0.6 + 0.7 * a), z + drift.y), turn.setFromAxisAngle(Y, b * 6.283), size.set(wide, wide * (0.75 + 0.25 * b), wide)));
      }
      sets.forEach((m, v) => ((m.count = counts[v]), (m.visible = counts[v] > 0), (m.instanceMatrix.needsUpdate = true), lines[v] && ((lines[v].instanceMatrix = m.instanceMatrix), (lines[v].count = m.count), (lines[v].visible = m.visible))));
      (own.uNear.value = Math.min(1, (f.camera.far * 0.8) / (APART * AROUND * 1.6))), (own.uWide.value = (look.line * 0.9 * 2 * Math.tan((f.camera.fov * Math.PI) / 360)) / 1080), own.uLine.value.set(line.r, line.g, line.b).divideScalar(f.now.light.expose);
    },
    dispose: () => (shapes.forEach((g) => g.dispose()), [...sets, ...lines].forEach((m) => (object.remove(m), m.dispose())), body.dispose(), inked?.dispose(), object.remove(last), last.geometry.dispose(), (last.material as THREE.Material).dispose()),
  };
}
