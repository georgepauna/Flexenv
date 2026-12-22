// Buffers of the library's as three.js's.
import * as THREE from 'three';
import type { Buffers } from '../mesh/types';

export function toGeometry(b: Buffers): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), put = (name: string, a: ArrayLike<number> | undefined, w: number, norm = false): void => {
    if (a) g.setAttribute(name, new THREE.BufferAttribute(a as Float32Array, w, norm));
  };
  put('position', b.position, 3), put('normal', b.normal, 3), put('color', b.color, 3), put('uv', b.uv, 2), put('sway', b.sway, 3), put('depth', b.depth, 1), put('flow', b.flow, 2), put('whose', b.whose, 1), put('morph', b.morph, 1), put('crown', b.crown, 2, true);
  if (b.share) {
    const n = b.share.length / 8, a = new Uint8Array(n * 4), c = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) (a[i * 4 + k] = b.share[i * 8 + k]), (c[i * 4 + k] = b.share[i * 8 + k + 4]);
    put('shareA', a, 4, true), put('shareB', c, 4, true);
  }
  if (b.index) g.setIndex(new THREE.BufferAttribute(b.index, 1));
  return g;
}
