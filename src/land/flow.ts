// Which way water goes over a raster, found in a time that goes up only with its points: the wear asks it at every step. Each
// point gives its water to one lower neighbour, and a hollow gives it over its lowest lip, up the way the water came.
//
// A point has eight ways and country has all of them, so water that always went the steepest of eight would cut valleys that
// lie along the grid. With `jitter` each step throws a die for ways that are nearly as steep: over the steps of the wear a
// slope that faces between two ways sends its water both ways, in the shares that make its true direction.
import { hash2 } from '../rng';

/** Numbers taken out lowest first, equal ones by what they stand for, so that the order never hangs on how they went in. */
export class Heap {
  private k: Float64Array;
  private v: Int32Array;
  size = 0;
  constructor(n: number) {
    (this.k = new Float64Array(n)), (this.v = new Int32Array(n));
  }
  push(key: number, value: number): void {
    if (this.size === this.k.length) {
      const k = new Float64Array(this.size * 2 + 16), v = new Int32Array(this.size * 2 + 16);
      k.set(this.k), v.set(this.v), (this.k = k), (this.v = v);
    }
    const { k, v } = this;
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] < key || (k[p] === key && v[p] <= value)) break;
      (k[i] = k[p]), (v[i] = v[p]), (i = p);
    }
    (k[i] = key), (v[i] = value);
  }
  pop(): number {
    const { k, v } = this, top = v[0], n = --this.size, key = k[n], value = v[n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && (k[c + 1] < k[c] || (k[c + 1] === k[c] && v[c + 1] < v[c]))) c++;
      if (key < k[c] || (key === k[c] && value <= v[c])) break;
      (k[i] = k[c]), (v[i] = v[c]), (i = c);
    }
    (k[i] = key), (v[i] = value);
    return top;
  }
}
/** The eight ways round a point, in turn: east, south-east, south and on. The odd ones are the long ones. */
export const DI = [1, 1, 0, -1, -1, -1, 0, 1], DJ = [0, 1, 1, 1, 0, -1, -1, -1];
export const ROOT2 = 1.4142135623730951;

interface FlowOptions {
  /** Where water leaves: the sea, and the edge but where water comes in over it. At least one point is. */
  open: Uint8Array;
  /** Where the water of a point must go, whatever the ground; -1 where the ground says. Each must be lower than the last. */
  forced?: Int32Array;
  /** 0: always the steepest way. */
  jitter?: number;
  seed?: number;
}

export class Flow {
  readonly N: number;
  /** The point each gives its water to, or -1 where it leaves. */
  readonly to: Int32Array;
  /** Every point, each after the one it gives its water to. */
  readonly order: Int32Array;
  /** The level a hollow would fill to, for each point in one's country; -1e9 for the rest. */
  readonly spill: Float32Array;
  /** How many hollows there were. */
  hollows = 0;
  private basin: Int32Array;
  private givers: Uint8Array;
  readonly nx: number;
  readonly nz: number;
  constructor(nx: number, nz: number) {
    (this.nx = nx), (this.nz = nz);
    const N = (this.N = nx * nz);
    (this.to = new Int32Array(N)), (this.order = new Int32Array(N)), (this.spill = new Float32Array(N)), (this.basin = new Int32Array(N)), (this.givers = new Uint8Array(N));
  }

  route(h: Float32Array, o: FlowOptions): this {
    const { nx, nz, N, to, order, basin, spill } = this, { open, forced } = o, J = (o.jitter ?? 0) / 15, seed = o.seed ?? 0, Q = 0.7071067811865476;
    // (written out way by way: this is the innermost loop of all)
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
        const y = h[k], r = J > 0 ? hash2(seed, i, j) : 0;
        let b = -1, m = 0, s = (y - h[k + 1]) * (1 + J * (r & 15));
        if (s > m) (m = s), (b = k + 1);
        s = (y - h[k + nx + 1]) * Q * (1 + J * ((r >>> 4) & 15));
        if (s > m) (m = s), (b = k + nx + 1);
        s = (y - h[k + nx]) * (1 + J * ((r >>> 8) & 15));
        if (s > m) (m = s), (b = k + nx);
        s = (y - h[k + nx - 1]) * Q * (1 + J * ((r >>> 12) & 15));
        if (s > m) (m = s), (b = k + nx - 1);
        s = (y - h[k - 1]) * (1 + J * ((r >>> 16) & 15));
        if (s > m) (m = s), (b = k - 1);
        s = (y - h[k - nx - 1]) * Q * (1 + J * ((r >>> 20) & 15));
        if (s > m) (m = s), (b = k - nx - 1);
        s = (y - h[k - nx]) * (1 + J * ((r >>> 24) & 15));
        if (s > m) (m = s), (b = k - nx);
        s = (y - h[k - nx + 1]) * Q * (1 + J * ((r >>> 28) & 15));
        if (s > m) (m = s), (b = k - nx + 1);
        to[k] = b;
      }
    const edge = (k: number): void => {
      const i = k % nx, j = (k - i) / nx;
      let on = -1, most = 0;
      for (let d = 0; d < 8; d++) {
        const p = i + DI[d], q = j + DJ[d];
        if (p < 0 || q < 0 || p >= nx || q >= nz) continue;
        const s = (h[k] - h[q * nx + p]) * (d & 1 ? Q : 1);
        if (s > most) (most = s), (on = q * nx + p);
      }
      to[k] = on;
    };
    for (let i = 0; i < nx; i++) edge(i), edge(N - 1 - i);
    for (let j = 1; j < nz - 1; j++) edge(j * nx), edge(j * nx + nx - 1);
    for (let k = 0; k < N; k++) if (open[k]) to[k] = -1;
    if (forced) for (let k = 0; k < N; k++) if (forced[k] >= 0 && !open[k]) to[k] = forced[k];
    this.sort();
    // what leaves is basin 0; every point that gives its water to none and does not leave is the foot of a hollow
    let P = 1;
    for (let c = 0; c < N; c++) {
      const k = order[c], t = to[k];
      basin[k] = t >= 0 ? basin[t] : open[k] ? 0 : P++;
    }
    this.hollows = P - 1;
    spill.fill(-1e9);
    if (P === 1) return this;
    // over the lowest lips from basin to basin, out from what leaves
    const first = new Int32Array(P).fill(-1), done = new Uint8Array(P), level = new Float64Array(P).fill(-1e9), best = new Int32Array(P).fill(-1), heap = new Heap(1024);
    let a = new Int32Array(4096), b = new Int32Array(4096), after = new Int32Array(4096), z = new Float32Array(4096), links = 0;
    for (let k = 0; k < N; k++) {
      const mine = basin[k];
      if (!mine) continue;
      const i = k % nx, j = (k - i) / nx, rim = i === 0 || j === 0 || i === nx - 1 || j === nz - 1;
      if (!rim && basin[k - 1] === mine && basin[k + 1] === mine && basin[k - nx] === mine && basin[k + nx] === mine && basin[k - nx - 1] === mine && basin[k - nx + 1] === mine && basin[k + nx - 1] === mine && basin[k + nx + 1] === mine) continue;
      for (let d = 0; d < 8; d++) {
        if (rim && (i + DI[d] < 0 || j + DJ[d] < 0 || i + DI[d] >= nx || j + DJ[d] >= nz)) continue;
        const n = k + DI[d] + DJ[d] * nx, other = basin[n];
        if (other === mine) continue;
        if (links === a.length) (a = wider(a, new Int32Array(links * 2))), (b = wider(b, new Int32Array(links * 2))), (after = wider(after, new Int32Array(links * 2))), (z = wider(z, new Float32Array(links * 2)));
        (a[links] = k), (b[links] = n), (z[links] = h[k] > h[n] ? h[k] : h[n]), (after[links] = first[other]), (first[other] = links++);
      }
    }
    const reach = (n: number): void => {
      done[n] = 1;
      for (let l = first[n]; l >= 0; l = after[l]) {
        const t = basin[a[l]], was = best[t];
        if (!done[t] && (was < 0 || z[l] < z[was] || (z[l] === z[was] && l < was))) (best[t] = l), heap.push(z[l], l);
      }
    };
    reach(0);
    while (heap.size) {
      const l = heap.pop(), n = basin[a[l]];
      if (done[n]) continue;
      level[n] = Math.max(z[l], level[basin[b[l]]]);
      // the way down to the foot is turned about, and leads from the foot to the lip
      for (let k = a[l], last = b[l]; ; ) {
        const on = to[k];
        to[k] = last;
        if (on < 0) break;
        (last = k), (k = on);
      }
      reach(n);
    }
    for (let k = 0; k < N; k++) if (basin[k]) spill[k] = level[basin[k]];
    this.sort();
    return this;
  }
  /** How much runs through each point: what falls on it, `own`, and what comes from above, into `out`. */
  gather(own: Float32Array | number, out: Float32Array): Float32Array {
    const { N, to, order } = this;
    typeof own === 'number' ? out.fill(own) : out.set(own);
    for (let c = N - 1; c >= 0; c--) {
      const k = order[c], t = to[k];
      if (t >= 0) out[t] += out[k];
    }
    return out;
  }
  /** Follows the water down from every point nothing comes to, as far as all that joins it has been counted. */
  private sort(): void {
    const { N, to, order, givers } = this;
    givers.fill(0);
    for (let k = 0; k < N; k++) if (to[k] >= 0) givers[to[k]]++;
    let c = N;
    for (let k = 0; k < N; k++) {
      let a = k;
      while (givers[a] === 0) {
        (order[--c] = a), (givers[a] = 255);
        const t = to[a];
        if (t < 0) break;
        givers[t]--, (a = t);
      }
    }
  }
}
const wider = <T extends Int32Array | Float32Array>(from: T, to: T): T => (to.set(from as never), to);
