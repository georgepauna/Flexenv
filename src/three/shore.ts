// How far it is to the shore, and how high the land stands: the land's rasters as pictures that the water's shaders look
// into, for waves that run in on a beach and for hills that are seen in a lake.
import * as THREE from 'three';
import type { Land } from '../land';
import { DRY, LAKE, NONE, SEA } from '../land/types';

/** Metres past which no water knows how far the shore is, and how high trees are told to stand where a wood is shut. */
export const OFFING = 96;
const TREES = 11;
export interface Shore {
  uniforms: Record<string, THREE.IUniform>;
  /** The numbers of the picture: metres to the nearest shore of still water at each point of the raster, below 0 on the land. */
  far: Float32Array;
  dispose(): void;
}

/** Metres from each point of the land's raster to the nearest shore of the sea or a lake, more than 0 in the water and less on the land. */
export function shoreFar(land: Land): Float32Array {
  const { nx, nz, cell, height, ice, body } = land, N = nx * nz, sx = new Float32Array(N).fill(1e6), sz = new Float32Array(N).fill(1e6), out = new Float32Array(N), levelOf = (b: number): number => (b === NONE ? DRY : b === SEA ? 0 : (land.lakes[b - LAKE]?.level ?? DRY));
  const wet = new Float32Array(N);
  for (let k = 0; k < N; k++) wet[k] = levelOf(body[k]) - height[k] - ice[k];
  // the shore goes through between a wet point and a dry one, as far along as the ground's fall has it
  const meet = (a: number, b: number, ax: number, az: number, bx: number, bz: number): void => {
    if (wet[a] > 0 === wet[b] > 0) return;
    const [w, d] = wet[a] > 0 ? [a, b] : [b, a], up = Math.max(1e-3, height[d] + ice[d] - (height[w] + ice[w]) - wet[w]), t = wet[w] / (wet[w] + up), s = wet[a] > 0 ? t : 1 - t, x = ax + (bx - ax) * s, z = az + (bz - az) * s;
    for (const [k, i, j] of [[a, ax, az], [b, bx, bz]]) if ((sx[k] - i) ** 2 + (sz[k] - j) ** 2 > (x - i) ** 2 + (z - j) ** 2) (sx[k] = x), (sz[k] = z);
  };
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    if (i + 1 < nx) meet(k, k + 1, i, j, i + 1, j);
    if (j + 1 < nz) meet(k, k + nx, i, j, i, j + 1);
  }
  // each point asks those before it which shore they know (Danielsson), once from each corner
  const ask = (k: number, q: number, i: number, j: number): void => {
    const x = sx[q], z = sz[q], ax = sx[k] - i, az = sz[k] - j, bx = x - i, bz = z - j;
    if (bx * bx + bz * bz < ax * ax + az * az) (sx[k] = x), (sz[k] = z);
  };
  for (const down of [true, false]) for (let r = 0; r < nz; r++) {
    const j = down ? r : nz - 1 - r, up = down ? -nx : nx, first = r === 0;
    for (let i = 0, k = j * nx; i < nx; i++, k++) {
      if (!first) ask(k, k + up, i, j), i && ask(k, k + up - 1, i, j), i + 1 < nx && ask(k, k + up + 1, i, j);
      if (i) ask(k, k - 1, i, j);
    }
    for (let i = nx - 2, k = j * nx + nx - 2; i >= 0; i--, k--) ask(k, k + 1, i, j);
  }
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) out[k] = Math.min(OFFING, Math.hypot(sx[k] - i, sz[k] - j) * cell) * (wet[k] > 0 ? 1 : -1);
  return out;
}
const picture = (nx: number, nz: number, a: (k: number) => number, b: (k: number) => number): THREE.DataTexture => {
  const data = new Uint16Array(nx * nz * 2);
  for (let k = 0; k < nx * nz; k++) (data[k * 2] = THREE.DataUtils.toHalfFloat(a(k))), (data[k * 2 + 1] = THREE.DataUtils.toHalfFloat(b(k)));
  const t = new THREE.DataTexture(data, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  (t.minFilter = t.magFilter = THREE.LinearFilter), (t.needsUpdate = true);
  return t;
};
export function shoreOf(land: Land): Shore {
  const { nx, nz, cell, beyond: b, model, height, ice, kind } = land, far = shoreFar(land), stand = model.kinds.map((k) => k.stand.close * TREES), near = picture(nx, nz, (k) => far[k], (k) => height[k] + ice[k] + (far[k] < 0 ? stand[kind[k]] ?? 0 : 0));
  // (a point's middle is where its number holds)
  const wide = b ? picture(b.nx, b.nz, () => 0, (k) => b.height[k] + (b.height[k] > 0.5 || !model.waters.sea ? stand[b.kind[k]] ?? 0 : 0)) : near, by = (n: number, m: number, c: number): THREE.Vector4 => new THREE.Vector4(1 / (n * c), 1 / (m * c), 0.5, 0.5);
  let high = land.high;
  if (b) for (const h of b.height) high = Math.max(high, h);
  return {
    far, uniforms: { uShore: { value: near }, uShoreBy: { value: by(nx, nz, cell) }, uCountry: { value: wide }, uCountryBy: { value: b ? by(b.nx, b.nz, b.cell) : by(nx, nz, cell) }, uHalf: { value: new THREE.Vector3(model.size[0] / 2, model.size[1] / 2, high + TREES) } },
    dispose: () => (near.dispose(), wide.dispose()),
  };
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
