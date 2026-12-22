// The picture that foam, spray and the crusts of thicker liquids are cut from. Each channel is evened out: over a number lies
// as much of the picture as that number says, so a shader that wants a third of the water white asks for what is over two thirds.
import * as THREE from 'three';
import { hash2 } from '../rng';

const N = 256;
type Plan = (x: number, y: number) => number;
const fade = (t: number): number => t * t * (3 - 2 * t);
/** Soft blots over the unit square, `p` across and `r` down, that come round at its edges. */
function blots(seed: number, p: number, r = p): Plan {
  const v = Float32Array.from({ length: p * r }, (_, i) => hash2(seed, i % p, (i / p) | 0) / 4294967296);
  return (x, y) => {
    const u = (x - Math.floor(x)) * p, w = (y - Math.floor(y)) * r, i = u | 0, j = w | 0, s = fade(u - i), t = fade(w - j), a = i % p, b = (i + 1) % p, c = (j % r) * p, d = ((j + 1) % r) * p;
    return (v[c + a] * (1 - s) + v[c + b] * s) * (1 - t) + (v[d + a] * (1 - s) + v[d + b] * s) * t;
  };
}
/** Bubbles side by side, `p` across: 1 on the wall between two of them, falling to 0 in their middles. */
function walls(seed: number, p: number): Plan {
  const g = Float32Array.from({ length: p * p * 2 }, (_, i) => hash2(seed, i, p) / 4294967296);
  return (x, y) => {
    const u = (x - Math.floor(x)) * p, w = (y - Math.floor(y)) * p, i = u | 0, j = w | 0;
    let one = 9, two = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = (((j + b + p) % p) * p + ((i + a + p) % p)) * 2, d = Math.hypot(i + a + g[q] - u, j + b + g[q + 1] - w);
      d < one ? ((two = one), (one = d)) : d < two && (two = d);
    }
    return 1 - Math.min(1, (two - one) * 1.6);
  };
}
const even = (f: Float32Array): Float32Array => {
  const order = Uint32Array.from(f.keys()).sort((a, b) => f[a] - f[b]), out = new Float32Array(f.length);
  order.forEach((k, i) => (out[k] = i / (f.length - 1)));
  return out;
};
let made: THREE.DataTexture | undefined;
/** Made once for the page. Red: lace, the walls between bubbles last to go. Green: small bubbles. Blue: soft blots. Alpha: threads that hang down it. */
export function foamMap(): THREE.DataTexture {
  if (made) return made;
  const big = walls(1, 6), mid = walls(2, 13), small = walls(3, 31), tiny = walls(4, 53), soft = [4, 9, 19].map((p, i) => blots(5 + i, p)), bend = [blots(9, 5), blots(10, 5), blots(15, 14), blots(16, 14)], thread = [blots(11, 23, 2), blots(12, 61, 3), blots(13, 9, 3), blots(14, 97, 9)], f = [0, 1, 2, 3].map(() => new Float32Array(N * N));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, k = j * N + i, u = x + 0.09 * bend[0](x, y) + 0.03 * bend[2](x, y), w = y + 0.09 * bend[1](x, y) + 0.03 * bend[3](x, y), blot = soft[0](x, y) * 0.5 + soft[1](x, y) * 0.32 + soft[2](x, y) * 0.18;
    f[0][k] = big(u, w) ** 3 * 0.5 + mid(u, w) ** 3 * 0.42 + small(u, w) ** 2 * 0.2 + blot * 0.85;
    f[1][k] = small(u, w) ** 2 * 0.5 + tiny(x, y) * 0.5 + soft[2](x, y) * 0.2;
    f[2][k] = blot;
    f[3][k] = thread[0](x, y) * 0.5 + thread[1](x, y) * 0.4 + thread[2](x, y) * 0.35 + thread[3](x, y) * 0.22;
  }
  const data = new Uint8Array(N * N * 4), all = f.map(even);
  for (let k = 0; k < N * N; k++) for (let q = 0; q < 4; q++) data[k * 4 + q] = Math.round(all[q][k] * 255);
  made = new THREE.DataTexture(data, N, N);
  (made.wrapS = made.wrapT = THREE.RepeatWrapping), (made.generateMipmaps = true), (made.minFilter = THREE.LinearMipmapLinearFilter), (made.magFilter = THREE.LinearFilter), (made.anisotropy = 4), (made.needsUpdate = true);
  return made;
}
