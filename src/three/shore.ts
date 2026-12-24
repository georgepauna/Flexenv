// How far it is to the shore, and how high the land stands: the land's rasters as pictures that the water's shaders look
// into, for waves that run in on a beach or against a pier, and for hills that are seen in a lake.
import * as THREE from 'three';
import type { Rect } from '../geom';
import type { Land } from '../land';
import { countryHigh, highest, OFFING, shoreFar, standing, treesOf, windowOf, type Window } from '../paint/water';

export { OFFING, shoreFar } from '../paint/water';
export interface Shore {
  uniforms: Record<string, THREE.IUniform>;
  /** The numbers of the picture: metres to the nearest shore of still water at each point of the raster, below 0 on the land. */
  far: Float32Array;
  /** The land is another inside these boxes: what stands in the water there keeps the waves off. */
  changed(land: Land, dirty: Rect[]): void;
  dispose(): void;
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
  const { nx, nz, cell, beyond: b, model } = from, stand = treesOf(model), up = new Float32Array(nx * nz), near = picture(nx, nz), far = new Float32Array(nx * nz);
  const tell = (land: Land, box?: Rect): void => {
    const { kind } = land;
    standing(land, box ? windowOf(land, box, 0) : [0, 0, nx, nz], up), shoreFar(land, up, far, box);
    paint(near, nx, box ? windowOf(land, box, OFFING) : [0, 0, nx, nz], (k) => far[k], (k) => up[k] + (far[k] < 0 ? stand[kind[k]] ?? 0 : 0));
  };
  tell(from);
  const wide = b ? picture(b.nx, b.nz) : near, by = (n: number, m: number, c: number): THREE.Vector4 => new THREE.Vector4(1 / (n * c), 1 / (m * c), 0.5, 0.5);
  if (b) paint(wide, b.nx, [0, 0, b.nx, b.nz], () => 0, (k) => countryHigh(from, stand, k));
  return {
    // (a point's middle is where its number holds)
    far, uniforms: { uShore: { value: near }, uShoreBy: { value: by(nx, nz, cell) }, uCountry: { value: wide }, uCountryBy: { value: b ? by(b.nx, b.nz, b.cell) : by(nx, nz, cell) }, uHalf: { value: new THREE.Vector3(model.size[0] / 2, model.size[1] / 2, highest(from)) } },
    changed: (land, dirty) => dirty.forEach((box) => tell(land, box)),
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
