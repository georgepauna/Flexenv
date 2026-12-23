// How far it is to the shore, and how high the land stands: the land's rasters as pictures that the water's shaders look
// into, for waves that run in on a beach or against a pier, and for hills that are seen in a lake.
import * as THREE from 'three';
import type { Rect } from '../geom';
import { coverAt, groundAt, type Land } from '../land';
import { DRY, LAKE, NONE, SEA } from '../land/types';
import { hash, roll2 } from '../rng';
import { SURFACE_INFO } from '../surface/ids';

/** Metres past which no water knows how far the shore is, and how high trees are told to stand where a wood is shut. */
export const OFFING = 96;
const TREES = 11;
export interface Shore {
  uniforms: Record<string, THREE.IUniform>;
  /** The numbers of the picture: metres to the nearest shore of still water at each point of the raster, below 0 on the land. */
  far: Float32Array;
  /** The land is another inside these boxes: what stands in the water there keeps the waves off. */
  changed(land: Land, dirty: Rect[]): void;
  dispose(): void;
}

/** A window of the land's raster: columns and rows, the last not in it. */
type Window = readonly [i0: number, j0: number, i1: number, j1: number];
/** The points of the raster that boxes touch, and so many metres round them. */
const windowOf = ({ nx, nz, cell, model: { size } }: Land, box: Rect, round: number): Window => [
  Math.max(0, Math.floor((box[0] - round + size[0] / 2) / cell)), Math.max(0, Math.floor((box[1] - round + size[1] / 2) / cell)), Math.min(nx, Math.ceil((box[2] + round + size[0] / 2) / cell) + 1), Math.min(nz, Math.ceil((box[3] + round + size[1] / 2) / cell) + 1),
];
/** How high whatever stands in the water is at each point of a window: the bed, the ice on it, and what was built there, which the raster does not know. */
function standing(land: Land, w: Window, out: Float32Array): void {
  const { nx, cell, height, ice, laid, model: { size } } = land;
  for (let j = w[1]; j < w[3]; j++) for (let i = w[0]; i < w[2]; i++) out[j * nx + i] = height[j * nx + i] + ice[j * nx + i];
  for (const { box } of laid) {
    const [a, b, c, d] = windowOf(land, box, 0);
    for (let j = Math.max(b, w[1]); j < Math.min(d, w[3]); j++) for (let i = Math.max(a, w[0]); i < Math.min(c, w[2]); i++) out[j * nx + i] = groundAt(land, i * cell - size[0] / 2, j * cell - size[1] / 2);
  }
}
/** Metres from each point of the land's raster to the nearest shore of the sea or a lake, more than 0 in the water and less on the land. `into` is what was told of it before, of which only the window is told anew. */
export function shoreFar(land: Land, high?: Float32Array, into?: Float32Array, box?: Rect): Float32Array {
  const { nx, nz, cell, body } = land, N = nx * nz, out = into ?? new Float32Array(N), levelOf = (b: number): number => (b === NONE ? DRY : b === SEA ? 0 : (land.lakes[b - LAKE]?.level ?? DRY));
  // (what is asked again reaches so far that every shore that counts for it is in it)
  const [i0, j0, i1, j1] = box ? windowOf(land, box, OFFING * 2) : [0, 0, nx, nz], [a0, b0, a1, b1] = box ? windowOf(land, box, OFFING) : [0, 0, nx, nz], w = i1 - i0, h = j1 - j0, sx = new Float32Array(w * h).fill(1e6), sz = new Float32Array(w * h).fill(1e6), wet = new Float32Array(w * h), up = high ?? new Float32Array(N);
  if (!high) standing(land, [i0, j0, i1, j1], up);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) wet[k] = levelOf(body[(j + j0) * nx + i + i0]) - up[(j + j0) * nx + i + i0];
  // the shore goes through between a wet point and a dry one, as far along as the ground's fall has it
  const upAt = (k: number): number => up[(((k / w) | 0) + j0) * nx + (k % w) + i0];
  const meet = (a: number, b: number, ax: number, az: number, bx: number, bz: number): void => {
    if (wet[a] > 0 === wet[b] > 0) return;
    const [q, d] = wet[a] > 0 ? [a, b] : [b, a], over = Math.max(1e-3, upAt(d) - upAt(q) - wet[q]), t = wet[q] / (wet[q] + over), s = wet[a] > 0 ? t : 1 - t, x = ax + (bx - ax) * s, z = az + (bz - az) * s;
    for (const [k, i, j] of [[a, ax, az], [b, bx, bz]]) if ((sx[k] - i) ** 2 + (sz[k] - j) ** 2 > (x - i) ** 2 + (z - j) ** 2) (sx[k] = x), (sz[k] = z);
  };
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    if (i + 1 < w) meet(k, k + 1, i, j, i + 1, j);
    if (j + 1 < h) meet(k, k + w, i, j, i, j + 1);
  }
  // each point asks those before it which shore they know (Danielsson), once from each corner
  const ask = (k: number, q: number, i: number, j: number): void => {
    const x = sx[q], z = sz[q], ax = sx[k] - i, az = sz[k] - j, bx = x - i, bz = z - j;
    if (bx * bx + bz * bz < ax * ax + az * az) (sx[k] = x), (sz[k] = z);
  };
  for (const down of [true, false]) for (let r = 0; r < h; r++) {
    const j = down ? r : h - 1 - r, prior = down ? -w : w, first = r === 0;
    for (let i = 0, k = j * w; i < w; i++, k++) {
      if (!first) ask(k, k + prior, i, j), i && ask(k, k + prior - 1, i, j), i + 1 < w && ask(k, k + prior + 1, i, j);
      if (i) ask(k, k - 1, i, j);
    }
    for (let i = w - 2, k = j * w + w - 2; i >= 0; i--, k--) ask(k, k + 1, i, j);
  }
  for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) {
    const k = (j - j0) * w + i - i0;
    out[j * nx + i] = Math.min(OFFING, Math.hypot(sx[k] - i + i0, sz[k] - j + j0) * cell) * (wet[k] > 0 ? 1 : -1);
  }
  return out;
}
const picture = (nx: number, nz: number): THREE.DataTexture => {
  const t = new THREE.DataTexture(new Uint16Array(nx * nz * 2), nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  (t.minFilter = t.magFilter = THREE.LinearFilter), (t.needsUpdate = true);
  return t;
};
const paint = (t: THREE.DataTexture, nx: number, [i0, j0, i1, j1]: Window, a: (k: number) => number, b: (k: number) => number): void => {
  const data = t.image.data as Uint16Array;
  for (let j = j0; j < j1; j++) for (let k = j * nx + i0; k < j * nx + i1; k++) (data[k * 2] = THREE.DataUtils.toHalfFloat(a(k))), (data[k * 2 + 1] = THREE.DataUtils.toHalfFloat(b(k)));
  t.needsUpdate = true;
};
export function shoreOf(from: Land): Shore {
  const { nx, nz, cell, beyond: b, model } = from, stand = model.kinds.map((k) => k.stand.close * TREES), up = new Float32Array(nx * nz), near = picture(nx, nz), far = new Float32Array(nx * nz);
  const tell = (land: Land, box?: Rect): void => {
    const { kind } = land;
    standing(land, box ? windowOf(land, box, 0) : [0, 0, nx, nz], up), shoreFar(land, up, far, box);
    paint(near, nx, box ? windowOf(land, box, OFFING) : [0, 0, nx, nz], (k) => far[k], (k) => up[k] + (far[k] < 0 ? stand[kind[k]] ?? 0 : 0));
  };
  tell(from);
  const wide = b ? picture(b.nx, b.nz) : near, by = (n: number, m: number, c: number): THREE.Vector4 => new THREE.Vector4(1 / (n * c), 1 / (m * c), 0.5, 0.5);
  if (b) paint(wide, b.nx, [0, 0, b.nx, b.nz], () => 0, (k) => b.height[k] + (b.height[k] > 0.5 || !model.waters.sea ? stand[b.kind[k]] ?? 0 : 0));
  let high = from.high;
  if (b) for (const h of b.height) high = Math.max(high, h);
  return {
    // (a point's middle is where its number holds)
    far, uniforms: { uShore: { value: near }, uShoreBy: { value: by(nx, nz, cell) }, uCountry: { value: wide }, uCountryBy: { value: b ? by(b.nx, b.nz, b.cell) : by(nx, nz, cell) }, uHalf: { value: new THREE.Vector3(model.size[0] / 2, model.size[1] / 2, high + TREES) } },
    changed: (land, dirty) => dirty.forEach((box) => tell(land, box)),
    dispose: () => (near.dispose(), wide.dispose()),
  };
}
/** What colour the bed is near the shore and farther down, as light: the middle of some places asked. */
export function bedsOf(land: Land): [THREE.Vector3, THREE.Vector3] {
  const { nx, nz, cell, height, body, lakes, model: { seed, size } } = land, pick = hash(seed, 'beds'), sums = [new THREE.Vector4(), new THREE.Vector4()], c = new THREE.Color();
  for (let i = 0, found = 0; i < 600 && found < 60; i++) {
    const k = Math.floor(roll2(pick, i, 0) * nx * nz), b = body[k], deep = b === NONE ? 0 : (b === SEA ? 0 : (lakes[b - LAKE]?.level ?? DRY)) - height[k];
    if (deep < 0.3 || deep > 24) continue;
    found++;
    const at = coverAt(land, (k % nx) * cell - size[0] / 2, ((k / nx) | 0) * cell - size[1] / 2, { wide: 8 }), sum = sums[+(deep > 4)];
    at.ids.forEach((id, q) => (c.set(SURFACE_INFO[id].color), (sum.x += c.r * at.shares[q]), (sum.y += c.g * at.shares[q]), (sum.z += c.b * at.shares[q]), (sum.w += at.shares[q])));
  }
  const [a, b] = sums.map((s) => (s.w ? new THREE.Vector3(s.x, s.y, s.z).divideScalar(s.w) : null)), plain = new THREE.Vector3(0.3, 0.27, 0.19);
  return [a ?? b ?? plain, b ?? a ?? plain];
}
/** `shoreAt(p)`: metres to the shore of still water, 96 where none is near or none is known. `landAlong(from, way, loose)`: whether land stands in the way of a ray that opens so much for each metre it goes (0 to 1), and how far off. */
export const SHORE_GLSL = /* glsl */ `
uniform sampler2D uShore, uCountry; uniform vec4 uShoreBy, uCountryBy; uniform vec3 uHalf;
bool inPlace(vec2 p) { return all(lessThan(abs(p), uHalf.xy)); }
float shoreAt(vec2 p) { return inPlace(p) ? textureLod(uShore, p * uShoreBy.xy + uShoreBy.zw, 0.0).r : ${OFFING}.0; }
float landHigh(vec2 p) { return inPlace(p) ? textureLod(uShore, p * uShoreBy.xy + uShoreBy.zw, 0.0).g : textureLod(uCountry, p * uCountryBy.xy + uCountryBy.zw, 0.0).g; }
#ifdef REACHES
vec2 landAlong(vec3 from, vec3 way, float loose) {
  float t = 4.0, over = -1.0, far = 0.0;
  for (int i = 0; i < REACHES; i++) {
    vec3 q = from + way * t; if (q.y > uHalf.z || t > 9000.0) break;
    float h = landHigh(q.xz), k = h < from.y + 0.2 ? -1.0 : (h - q.y) / ((0.012 + loose) * t + 0.6); if (k > over) { over = k; far = t; }
    if (over > 1.0) break;
    t *= REACH;
  }
  return vec2(clamp(over + 0.35, 0.0, 1.0), far);
}
#endif`;
