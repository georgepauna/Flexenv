// The paper a surface is drawn on: a square whose right edge is its left and whose top is its foot. All that is drawn is
// said in metres and wraps round, so a picture meets itself without a seam however many pixels it has. It keeps heights in
// metres as well as colours, and what light does to it (the way it faces, what lies in hollows) is worked out from those.
import { clamp, sin, TAU } from '../maths';
import { hash, hash2, roll2, stream, type Rng } from '../rng';
import { LIGHT, type Rgb } from './colour';

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const DIR = new Float32Array(32);
{
  const a = 0.9238795325112867, b = 0.3826834323650898, c = 0.7071067811865476;
  [1, 0, a, b, c, c, b, a, 0, 1, -b, a, -c, c, -a, b, -1, 0, -a, -b, -c, -c, -b, -a, 0, -1, b, -a, c, -c, a, -b].forEach((v, i) => (DIR[i] = v));
}
/** One octave of gradient noise added to `out`, `fx` by `fy` swells to the square, which meets itself at the edges. */
function swells(out: Float32Array, n: number, fx: number, fy: number, seed: number, amp: number): void {
  const gx = new Float32Array(fx * fy), gy = new Float32Array(fx * fy), at = new Int32Array(n), to = new Int32Array(n), u = new Float32Array(n), s = new Float32Array(n);
  for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) {
    const d = (hash2(seed, i, j) & 15) * 2;
    gx[j * fx + i] = DIR[d] * amp * 1.5, gy[j * fx + i] = DIR[d + 1] * amp * 1.5;
  }
  // (each octave starts somewhere else, or the lattices of all would fall on one another and show)
  const sx = roll2(seed, 71, 3), sy = roll2(seed, 5, 113);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) * fx) / n + sx, q = Math.floor(x);
    at[i] = q % fx, to[i] = (q + 1) % fx, u[i] = x - q, s[i] = fade(x - q);
  }
  for (let j = 0, k = 0; j < n; j++) {
    const y = ((j + 0.5) * fy) / n + sy, q = Math.floor(y), v = y - q, t = fade(v), a = (q % fy) * fx, b = ((q + 1) % fy) * fx;
    for (let i = 0; i < n; i++, k++) {
      const p = at[i], o = to[i], w = u[i], m = s[i];
      const c = gx[a + p] * w + gy[a + p] * v, d = gx[a + o] * (w - 1) + gy[a + o] * v, e = gx[b + p] * w + gy[b + p] * (v - 1), f = gx[b + o] * (w - 1) + gy[b + o] * (v - 1);
      const g = c + (d - c) * m;
      out[k] += g + (e + (f - e) * m - g) * t;
    }
  }
}

export interface Cells {
  /** Which cell each pixel lies in, and how far it is from that cell's border, metres. */
  id: Int32Array;
  edge: Float32Array;
  /** The middle of each cell, metres. */
  x: Float32Array;
  y: Float32Array;
  count: number;
}
interface Chip {
  x: number;
  y: number;
  /** Half its width, and its length beside that. */
  r: number;
  long?: number;
  turn: number;
  /** Corners, and whether it is worn round or broken into faces. */
  sides?: number;
  worn?: boolean;
  /** How high its foot lies, and how thick it is. */
  lift: number;
  high: number;
  color: Rgb;
  /** Speckle: how strongly the sheet's grain shows on it. */
  speck?: number;
  /** A vein of another colour across it. */
  vein?: Rgb;
}
const NX = new Float64Array(12), NY = new Float64Array(12), ND = new Float64Array(12), NS = new Float64Array(12);

export class Sheet {
  readonly m: number;
  readonly count: number;
  /** Metres to a pixel. */
  readonly px: number;
  h: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  /** How dull, 0 to 1. */
  k: Float32Array;
  /** How far off light is shut out by what stands beside, metres, and how much of that is painted into the colour. */
  hollow: number[];
  bake = 0.45;
  /** How far what is broad in its colour is evened out, so that a repeat does not show, 0 to 1. */
  even = 0.75;
  private grainy?: Float32Array;
  readonly n: number;
  readonly metres: number;
  readonly seed: number;
  constructor(n: number, metres: number, seed: number, rough: number) {
    (this.n = n), (this.metres = metres), (this.seed = seed);
    this.m = n - 1, this.count = n * n, this.px = metres / n;
    this.h = new Float32Array(this.count), this.r = new Float32Array(this.count), this.g = new Float32Array(this.count), this.b = new Float32Array(this.count);
    this.k = new Float32Array(this.count).fill(rough), this.hollow = [metres / 90, metres / 24];
  }
  rng(name: string): Rng {
    return stream(this.seed, name);
  }
  /** The pixel a place lies in. */
  pixel(x: number, y: number): number {
    return (Math.floor(y / this.px) & this.m) * this.n + (Math.floor(x / this.px) & this.m);
  }
  /** Swells about `every` metres wide and `tall` high, -1 to 1, each octave half the size of the last. */
  noise(name: string, every: number, octaves = 1, gain = 0.5, tall = every): Float32Array {
    const out = new Float32Array(this.count), seed = hash(this.seed, name);
    let fx = Math.max(1, Math.round(this.metres / every)), fy = Math.max(1, Math.round(this.metres / tall)), total = 0;
    for (let i = 0, a = 1; i < octaves; i++, a *= gain) total += a;
    for (let i = 0, a = 1 / total; i < octaves && (i === 0 || (fx <= this.n / 2 && fy <= this.n / 2)); i++, a *= gain, fx *= 2, fy *= 2) swells(out, this.n, Math.min(fx, this.n), Math.min(fy, this.n), seed + i * 7919, a);
    return out;
  }
  /** Grain: a number to a pixel, -1 to 1, with a little of it shared by neighbours so that it holds at a distance. */
  get grain(): Float32Array {
    if (this.grainy) return this.grainy;
    const { n, m, count } = this, raw = new Float32Array(count), out = new Float32Array(count);
    let a = hash(this.seed, 'grain') | 1;
    for (let i = 0; i < count; i++) {
      a ^= a << 13, a ^= a >>> 17, a ^= a << 5;
      raw[i] = a / 2147483648;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = raw[j * n + i] * 0.8 + (raw[j * n + ((i + 1) & m)] + raw[((j + 1) & m) * n + i]) * 0.35;
    return (this.grainy = out);
  }
  /** A field looked up between its pixels, at a place in pixels. */
  at(f: Float32Array, x: number, y: number): number {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, { n, m } = this, a = (j & m) * n, b = ((j + 1) & m) * n, p = i & m, q = (i + 1) & m;
    const c = f[a + p] + (f[a + q] - f[a + p]) * u, d = f[b + p] + (f[b + q] - f[b + p]) * u;
    return c + (d - c) * v;
  }
  /** A field spread over `reach` metres about each place. */
  blur(f: Float32Array, reach: number, times = 2): Float32Array {
    const { n, m } = this, w = Math.min((n >> 1) - 1, Math.max(1, Math.round(reach / this.px))), one = 1 / (2 * w + 1);
    let a: Float32Array = f, b = new Float32Array(this.count), c: Float32Array = new Float32Array(this.count);
    for (let t = 0; t < times; t++) {
      for (let j = 0; j < n; j++) {
        const o = j * n;
        let s = 0;
        for (let i = -w; i <= w; i++) s += a[o + (i & m)];
        for (let i = 0; i < n; i++) (b[o + i] = s * one), (s += a[o + ((i + w + 1) & m)] - a[o + ((i - w) & m)]);
      }
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = -w; j <= w; j++) s += b[(j & m) * n + i];
        for (let j = 0; j < n; j++) (c[j * n + i] = s * one), (s += b[((j + w + 1) & m) * n + i] - b[((j - w) & m) * n + i]);
      }
      if (t === 0) a = new Float32Array(this.count);
      const z = a;
      (a = c), (c = z);
    }
    return a;
  }
  /** Parcels about `every` metres across that fill the square: plates of mud, blocks of rock. `even` 0 wild to 4 like tiles; `bend` pushes their borders about. */
  cells(name: string, every: number, o: { tall?: number; loose?: number; even?: number; bend?: [Float32Array, Float32Array, number] } = {}): Cells {
    const { n, metres, px } = this, { tall = every, loose = 1, even = 1, bend } = o, gx = Math.max(3, Math.round(metres / every)), gy = Math.max(3, Math.round(metres / tall)), count = gx * gy, seed = hash(this.seed, name);
    const x = new Float32Array(count), y = new Float32Array(count), wrap = (v: number, by: number) => v - Math.round(v / by) * by;
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const h = hash2(seed, i, j);
      x[j * gx + i] = i + 0.5 + ((h & 0xffff) / 65536 - 0.5) * loose, y[j * gx + i] = j + 0.5 + ((h >>> 16) / 65536 - 0.5) * loose;
    }
    for (let t = 0; t < even; t++) {
      const px0 = x.slice(), py0 = y.slice();
      for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
        const c = j * gx + i;
        let sx = 0, sy = 0;
        for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
          const d = ((j + q + gy) % gy) * gx + ((i + p + gx) % gx);
          if (d === c) continue;
          const ux = wrap(px0[c] - px0[d], gx), uy = wrap(py0[c] - py0[d], gy), l = ux * ux + uy * uy + 0.05, f = 0.09 / l;
          (sx += ux * f), (sy += uy * f);
        }
        x[c] += clamp(sx, -0.25, 0.25), y[c] += clamp(sy, -0.25, 0.25);
      }
    }
    const id = new Int32Array(this.count), edge = new Float32Array(this.count), sx = gx / metres, sy = gy / metres, at = new Int32Array(25), ax = new Float64Array(25), ay = new Float64Array(25), one = new Float64Array(625).fill(-1);
    let li = NaN, lj = NaN;
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      let u = (i + 0.5) * px * sx, v = (j + 0.5) * px * sy;
      if (bend) (u += bend[0][k] * bend[2] * sx), (v += bend[1][k] * bend[2] * sy);
      const ci = Math.floor(u), cj = Math.floor(v);
      if (ci !== li || cj !== lj) {
        // the 25 that may be nearest are the same all over a square of the lattice
        (li = ci), (lj = cj), one.fill(-1);
        for (let q = -2, m = 0; q <= 2; q++) for (let p = -2; p <= 2; p++, m++) {
          const ii = ((ci + p) % gx + gx) % gx, jj = ((cj + q) % gy + gy) % gy, c = jj * gx + ii;
          at[m] = c, ax[m] = x[c] + ci + p - ii, ay[m] = y[c] + cj + q - jj;
        }
      }
      let best = 1e9, who = 0;
      for (let m = 0; m < 25; m++) {
        const dx = ax[m] - u, dy = ay[m] - v, d = dx * dx + dy * dy;
        if (d < best) (best = d), (who = m);
      }
      let e = 1e9;
      for (let q = 0, o = who * 25; q < 25; q++) {
        if (q === who) continue;
        const wx = ax[q] - ax[who], wy = ay[q] - ay[who];
        // one over how far apart the two are, in metres
        let f = one[o + q];
        if (f < 0) (f = Math.sqrt((wx * sx) * (wx * sx) + (wy * sy) * (wy * sy))), (f = one[o + q] = f < 1e-6 ? 0 : 1 / f);
        if (f === 0) continue;
        const d = ((ax[q] + ax[who] - u - u) * wx + (ay[q] + ay[who] - v - v) * wy) * 0.5 * f;
        if (d < e) e = d;
      }
      id[k] = at[who], edge[k] = Math.max(0, e);
    }
    for (let c = 0; c < count; c++) (x[c] /= sx), (y[c] /= sy);
    return { id, edge, x, y, count };
  }
  /** A face as stone breaks: hollow or flat flakes about `every` metres across that meet in sharp edges, with no step anywhere. In metres, about 0 in the mean.
   * `tip`: how far the flakes lean; `cup`: how hollow they are; above 0 the edges stand out, below 0 the flakes bulge and the edges lie deep. */
  flakes(name: string, every: number, o: { tall?: number; tip?: number; cup?: number; bend?: [Float32Array, Float32Array, number] } = {}): Float32Array {
    const { n, metres, px } = this, { tall = every, tip = 0.35, cup = 0.5, bend } = o, gx = Math.max(3, Math.round(metres / every)), gy = Math.max(3, Math.round(metres / tall)), count = gx * gy, seed = hash(this.seed, name), r = this.rng(name), out = new Float32Array(this.count);
    const x = new Float32Array(count), y = new Float32Array(count), a = new Float32Array(count), tx = new Float32Array(count), ty = new Float32Array(count), k = Math.abs(cup), sign = cup < 0 ? -1 : 1, sx = gx / metres, sy = gy / metres, at = new Int32Array(5), up = new Int32Array(5);
    for (let c = 0; c < count; c++) {
      const h = hash2(seed, c % gx, Math.floor(c / gx));
      x[c] = 0.5 + ((h & 0xffff) / 65536 - 0.5) * 0.9, y[c] = 0.5 + ((h >>> 16) / 65536 - 0.5) * 0.9, a[c] = r.range(-0.18, 0.18), tx[c] = r.range(-tip, tip), ty[c] = r.range(-tip, tip);
    }
    let sum = 0;
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      let u = (p + 0.5) * px * sx, v = (j + 0.5) * px * sy;
      if (bend) (u += bend[0][i] * bend[2] * sx), (v += bend[1][i] * bend[2] * sy);
      const ci = Math.floor(u), cj = Math.floor(v), fu = u - ci, fv = v - cj;
      for (let q = 0; q < 5; q++) (at[q] = (((ci + q - 2) % gx) + gx) % gx), (up[q] = ((((cj + q - 2) % gy) + gy) % gy) * gx);
      let best = 1e9;
      for (let m = 0; m < 5; m++) for (let q = 0; q < 5; q++) {
        const c = up[m] + at[q], dx = fu - (x[c] + q - 2), dy = fv - (y[c] + m - 2), h = a[c] + tx[c] * dx + ty[c] * dy + k * (dx * dx + dy * dy);
        if (h < best) best = h;
      }
      sum += out[i] = best * sign * every;
    }
    sum /= this.count;
    for (let i = 0; i < this.count; i++) out[i] -= sum;
    return out;
  }
  /** How far each place is from a line that runs across the square and meets itself: `a` times across while `b` times up, metres. */
  joint(a: number, b: number, off: number, wander: Float32Array, by: number): Float32Array {
    const { n, metres } = this, out = new Float32Array(this.count), k = metres / Math.sqrt(a * a + b * b);
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      const f = (a * p + b * j) / n + off + (wander[i] * by) / k;
      out[i] = Math.abs(f - Math.round(f)) * k;
    }
    return out;
  }
  /** Places about `every` metres apart, in no order, each with random numbers of its own. */
  scatter(name: string, every: number, put: (x: number, y: number, r: Rng) => void, loose = 1): void {
    const c = Math.max(1, Math.round(this.metres / every)), step = this.metres / c, r = this.rng(name), order = new Int32Array(c * c);
    for (let i = 0; i < order.length; i++) order[i] = i;
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1)), t = order[i];
      (order[i] = order[j]), (order[j] = t);
    }
    for (const q of order) put(((q % c) + 0.5 + (r() - 0.5) * loose) * step, (Math.floor(q / c) + 0.5 + (r() - 0.5) * loose) * step, r);
  }
  /** Round things packed as they lie in a stream: the great ones first, then ever smaller ones in what is left. Sizes are half widths. */
  pack(name: string, great: number, small: number, o: { grow?: number; close?: number; tries?: number } = {}): { x: number; y: number; r: number }[] {
    const { metres } = this, { grow = 0.8, close = 0.92, tries = 2.2 } = o, r = this.rng(name), out: { x: number; y: number; r: number }[] = [], g = Math.max(1, Math.floor(metres / (great * 2))), step = metres / g, bins: number[][] = Array.from({ length: g * g }, () => []);
    for (let s = great; s >= small; s *= grow) {
      for (let t = Math.round(((metres * metres) / (4 * s * s)) * tries); t > 0; t--) {
        const x = r() * metres, y = r() * metres, q = s * (0.92 + 0.16 * r()), ci = Math.floor(x / step), cj = Math.floor(y / step);
        let free = true;
        for (let dj = -1; dj <= 1 && free; dj++) for (let di = -1; di <= 1 && free; di++) for (const w of bins[((cj + dj + g) % g) * g + ((ci + di + g) % g)]) {
          const o = out[w];
          let dx = Math.abs(o.x - x), dy = Math.abs(o.y - y);
          if (dx > metres / 2) dx = metres - dx;
          if (dy > metres / 2) dy = metres - dy;
          const need = (o.r + q) * close;
          if (dx * dx + dy * dy < need * need) {
            free = false;
            break;
          }
        }
        if (free) bins[Math.min(g - 1, cj) * g + Math.min(g - 1, ci)].push(out.length), out.push({ x, y, r: q });
      }
    }
    return out;
  }

  // ---- what is drawn piece by piece
  /** Every pixel within `reach` metres of a place, with how far off it lies. */
  spot(x: number, y: number, reach: number, put: (i: number, dx: number, dy: number) => void): void {
    const { n, m, px } = this, cx = x / px - 0.5, cy = y / px - 0.5, q = reach / px, i0 = Math.ceil(cx - q), i1 = Math.floor(cx + q), j0 = Math.ceil(cy - q), j1 = Math.floor(cy + q);
    for (let j = j0; j <= j1; j++) for (let i = i0, o = (j & m) * n, dy = (j - cy) * px; i <= i1; i++) put(o + (i & m), (i - cx) * px, dy);
  }
  /** Paint over a pixel. */
  over(i: number, a: number, c: Rgb, light = 1): void {
    this.r[i] += (c[0] * light - this.r[i]) * a, this.g[i] += (c[1] * light - this.g[i]) * a, this.b[i] += (c[2] * light - this.b[i]) * a;
  }
  /** Along a line that bends to one side (`bend`, of its length): calls with the pixel, how much of it is covered, how far across (-1 to 1) and along (0 to 1). */
  trace(x: number, y: number, dx: number, dy: number, bend: number, w0: number, w1: number, put: (i: number, a: number, s: number, t: number) => void): void {
    const { n, m, px } = this, flat = Math.abs(dx) > Math.abs(dy), a0 = (flat ? x : y) / px - 0.5, b0 = (flat ? y : x) / px - 0.5, da = (flat ? dx : dy) / px, db = (flat ? dy : dx) / px, l = Math.sqrt(da * da + db * db);
    if (l < 1e-6) return;
    const slope = db / da, lean = Math.sqrt(1 + slope * slope), side = (bend * l * l) / Math.abs(da) * (flat ? 1 : -1), lo = Math.min(a0, a0 + da), hi = Math.max(a0, a0 + da);
    for (let q = Math.ceil(lo - 0.25); q <= hi + 0.25; q++) {
      const t = clamp((q - a0) / da), mid = b0 + db * t + side * 4 * t * (1 - t), w = ((w0 + (w1 - w0) * t) / px) * 0.5 * lean, hw = w < 0.5 ? 0.5 : w, a = w < 0.5 ? w * 2 : 1;
      for (let p = Math.ceil(mid - hw - 0.5); p < mid + hw + 0.5; p++) {
        const c = Math.min(p + 0.5, mid + hw) - Math.max(p - 0.5, mid - hw);
        if (c > 0) put(flat ? (p & m) * n + (q & m) : (q & m) * n + (p & m), c > 1 ? a : c * a, clamp((p - mid) / hw, -1, 1), t);
      }
    }
  }
  /** A blade, a stalk or a needle from its foot to its tip: `lift` from and to in metres, `fold` one half lighter than the other. */
  blade(x: number, y: number, dx: number, dy: number, bend: number, wide: number, tip: number, h0: number, h1: number, foot: Rgb, top: Rgb, fold = 0.12): void {
    const { h, r, g, b } = this, hump = wide * 0.35;
    this.trace(x, y, dx, dy, bend, wide, wide * tip, (i, a, s, t) => {
      const e = 1 + fold * s;
      r[i] += ((foot[0] + (top[0] - foot[0]) * t) * e - r[i]) * a, g[i] += ((foot[1] + (top[1] - foot[1]) * t) * e - g[i]) * a, b[i] += ((foot[2] + (top[2] - foot[2]) * t) * e - b[i]) * a;
      h[i] += (h0 + (h1 - h0) * (2 * t - t * t) + hump * (1 - s * s) - h[i]) * a;
    });
  }
  /** A stone, worn or broken. */
  chip(c: Chip, rnd: Rng): void {
    if (c.r < this.px * 0.9 && !c.vein) return this.crumb(c);
    const { h, r, g, b, px, m } = this, { long = 1, sides = 6, worn = true, speck = 0.1, vein } = c, ca = COS(c.turn), sa = SIN(c.turn), grain = this.grain, slide = rnd.int(0, this.count - 1), reach = c.r * Math.max(1, long) * 1.12 + px, veinAt = rnd.range(-0.4, 0.4), veinX = rnd.range(-1, 1), tx = rnd.range(-0.35, 0.35), ty = rnd.range(-0.35, 0.35);
    for (let s = 0; s < sides; s++) {
      const a = ((s + rnd.range(-0.3, 0.3)) / sides) * 6.2831853;
      NX[s] = COS(a), NY[s] = SIN(a), ND[s] = rnd.range(worn ? 0.84 : 0.66, 1.04), NS[s] = rnd.range(0.5, 2.2);
    }
    this.spot(c.x, c.y, reach, (i, dx, dy) => {
      const u = (dx * ca + dy * sa) / (c.r * long), v = (-dx * sa + dy * ca) / c.r;
      let f = 0, up = 1e9;
      if (worn) {
        for (let s = 0; s < sides; s++) {
          const q = (u * NX[s] + v * NY[s]) / ND[s];
          if (q > 0) f += q * q * q * q;
        }
        f = Math.sqrt(Math.sqrt(f)) * 0.93;
      } else for (let s = 0; s < sides; s++) {
        const q = u * NX[s] + v * NY[s], e = (ND[s] - q) * NS[s];
        if (q / ND[s] > f) f = q / ND[s];
        if (e < up) up = e;
      }
      const a = clamp(((1 - f) * c.r) / px + 0.5);
      if (a <= 0) return;
      const top = worn ? Math.sqrt(Math.max(0, 1 - f * f * f)) : Math.min(0.8 + tx * u + ty * v, Math.max(0, up)), z = c.lift + c.high * top, w = grain[(i + slide) & (m * this.n + m)], lightness = 1 + w * speck;
      let cr = c.color[0], cg = c.color[1], cb = c.color[2];
      if (vein) {
        const q = Math.abs(v + u * veinX - veinAt + w * 0.03) < 0.09 ? 0.75 : 0;
        cr += (vein[0] - cr) * q, cg += (vein[1] - cg) * q, cb += (vein[2] - cb) * q;
      }
      r[i] += (cr * lightness - r[i]) * a, g[i] += (cg * lightness - g[i]) * a, b[i] += (cb * lightness - b[i]) * a, h[i] += (z - h[i]) * a;
    });
  }
  /** A stone too small for its sides to be seen: thousands of them lie on some ground, and all that shows is where. */
  private crumb(c: Chip): void {
    const { h, r, g, b, px } = this, { long = 1 } = c, ca = COS(c.turn), sa = SIN(c.turn);
    this.spot(c.x, c.y, c.r * Math.max(1, long) + px, (i, dx, dy) => {
      const u = (dx * ca + dy * sa) / long, v = -dx * sa + dy * ca, f = Math.sqrt(u * u + v * v), a = clamp((c.r - f) / px + 0.5);
      if (a > 0) (r[i] += (c.color[0] - r[i]) * a), (g[i] += (c.color[1] - g[i]) * a), (b[i] += (c.color[2] - b[i]) * a), (h[i] += (c.lift + c.high * 0.8 - h[i]) * a);
    });
  }
  /** A cut stone or a plank: a rectangle, a little out of true, round at its corners and worn at its edges. */
  slab(x: number, y: number, wide: number, tall: number, o: { round: number; lift: number; high: number; dome?: number; color: Rgb; speck?: number; wear?: number; tilt?: number }, rnd: Rng): void {
    const { px, h, count } = this, { round, dome = 0, speck = 0.08, wear = round, tilt = 0.02 } = o, hw = wide / 2, hh = tall / 2, grain = this.grain, slide = rnd.int(0, count - 1), sx = rnd.range(-tilt, tilt), sy = rnd.range(-tilt, tilt), skew = rnd.range(-0.03, 0.03), lean = rnd.range(-0.03, 0.03);
    this.spot(x, y, Math.max(hw, hh) + px, (i, dx, dy) => {
      const u = Math.abs(dx + dy * skew) - hw + round, v = Math.abs(dy + dx * lean) - hh + round;
      if (u > round + px || v > round + px) return;
      const a = u > 0 ? u : 0, b = v > 0 ? v : 0, in_ = round - Math.sqrt(a * a + b * b) - Math.min(0, Math.max(u, v)) - grain[(i + slide * 3) % count] * wear * 0.12, c = clamp(in_ / px + 0.5);
      if (c <= 0) return;
      const e = clamp(in_ / Math.max(wear, 1e-6)), z = o.lift + o.high * Math.sqrt(1 - (1 - e) * (1 - e)) + dx * sx + dy * sy + dome * (1 - (dx * dx) / (hw * hw)) * (1 - (dy * dy) / (hh * hh));
      this.over(i, c, o.color, 1 + grain[(i + slide) % count] * speck), (h[i] += (z - h[i]) * c);
    });
  }

  // ---- the whole square at once
  /** Colour from a field, 0 to 1, over a row of colours. */
  wash(f: (i: number) => number, row: readonly Rgb[]): void {
    const last = row.length - 1;
    for (let i = 0; i < this.count; i++) {
      const v = clamp(f(i)) * last, a = Math.min(last - 1, Math.floor(v)), t = v - a, c = row[a], d = row[a + 1];
      this.r[i] = c[0] + (d[0] - c[0]) * t, this.g[i] = c[1] + (d[1] - c[1]) * t, this.b[i] = c[2] + (d[2] - c[2]) * t;
    }
  }
  /** Another colour mixed in, by a field 0 to 1. */
  tint(f: (i: number) => number, c: Rgb): void {
    for (let i = 0; i < this.count; i++) {
      const a = f(i);
      if (a > 0) this.over(i, a > 1 ? 1 : a, c);
    }
  }
  /** Lighter and darker, by a field about 1. */
  shade(f: (i: number) => number): void {
    for (let i = 0; i < this.count; i++) {
      const a = f(i);
      (this.r[i] *= a), (this.g[i] *= a), (this.b[i] *= a);
    }
  }
  /** Raised or dug, metres. */
  raise(f: (i: number) => number): void {
    for (let i = 0; i < this.count; i++) this.h[i] += f(i);
  }
  /** How much light reaches each place among what stands round it, 0 to 1. */
  open(strength = 1): Float32Array {
    const out = new Float32Array(this.count).fill(1), { h, count } = this;
    for (const reach of this.hollow) {
      const soft = this.blur(h, reach), k = (1.25 * strength) / Math.max(reach, this.px * 1.5);
      for (let i = 0; i < count; i++) {
        const d = (soft[i] - h[i]) * k;
        if (d > 0) out[i] *= 1 / (1 + d);
      }
    }
    return out;
  }
  /** What is broad in the lightness of the picture evened out. */
  level(by = this.even): void {
    if (by <= 0) return;
    const { count, r, g, b } = this, l = new Float32Array(count);
    let all = 0;
    for (let i = 0; i < count; i++) all += l[i] = r[i] * 0.3 + g[i] * 0.59 + b[i] * 0.11;
    const broad = this.blur(l, this.metres / 9);
    all /= count;
    for (let i = 0; i < count; i++) {
      const q = 1 + (all / Math.max(broad[i], 1e-3) - 1) * by;
      (r[i] *= q), (g[i] *= q), (b[i] *= q);
    }
  }
  /** The two pictures of it: its colours brought to `mean`, its heights to the 256 steps there are. */
  finish(mean: Rgb): { color: Uint8Array; detail: Uint8Array; deep: number } {
    const { n, m, count, h, r, g, b, k, px } = this, color = new Uint8Array(count * 4), detail = new Uint8Array(count * 4), light = this.open();
    if (this.bake > 0) for (let i = 0; i < count; i++) {
      // (what is shut in is lit by its neighbours: darker, and a little warmer)
      const q = 1 - (1 - light[i]) * this.bake;
      (r[i] *= q), (g[i] *= q * 0.995 + 0.005 * q * q), (b[i] *= q * (0.94 + 0.06 * q));
    }
    this.level();
    for (const [c, f] of [r, g, b].entries()) {
      const gain = gainTo(f, mean[c]);
      for (let i = 0; i < count; i++) color[i * 4 + c] = clamp(f[i] * gain + 0.5, 0, 255);
    }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < count; i++) (lo = Math.min(lo, h[i])), (hi = Math.max(hi, h[i]));
    const deep = hi - lo, up = deep > 1e-9 ? 255 / deep : 0, q = 0.5 / px;
    for (let j = 0, i = 0; j < n; j++) {
      const a = ((j + 1) & m) * n, d = ((j - 1) & m) * n, o = j * n;
      for (let p = 0; p < n; p++, i++) {
        const x = (h[o + ((p - 1) & m)] - h[o + ((p + 1) & m)]) * q, y = (h[d + p] - h[a + p]) * q, l = 127 / Math.sqrt(1 + x * x + y * y);
        color[i * 4 + 3] = (h[i] - lo) * up + 0.5;
        detail[i * 4] = 128.5 + x * l, detail[i * 4 + 1] = 128.5 + y * l, detail[i * 4 + 2] = clamp(k[i], 0.04, 1) * 255, detail[i * 4 + 3] = light[i] * 255;
      }
    }
    return { color, detail, deep };
  }
}
/** What to multiply a channel by so that its light comes to that of `mean`. */
function gainTo(f: Float32Array, mean: number): number {
  const many = new Float64Array(1024), want = LIGHT[Math.round(mean)];
  for (let i = 0; i < f.length; i++) many[Math.min(1023, Math.max(0, Math.floor(f[i] * 2)))]++;
  const lightAt = (gain: number): number => {
    let s = 0;
    for (let i = 0; i < 1024; i++) if (many[i]) {
      const v = Math.min(255, (i + 0.5) * 0.5 * gain), a = Math.floor(v), c = Math.min(255, a + 1);
      s += many[i] * (LIGHT[a] + (LIGHT[c] - LIGHT[a]) * (v - a));
    }
    return s / f.length;
  };
  let lo = 0.02, hi = 50;
  for (let i = 0; i < 26; i++) {
    const mid = Math.sqrt(lo * hi);
    lightAt(mid) < want ? (lo = mid) : (hi = mid);
  }
  return Math.sqrt(lo * hi);
}
/** Sine and cosine as pictures need them: from a table, to a thousandth. */
const TURN = new Float32Array(1025);
for (let i = 0; i <= 1024; i++) TURN[i] = sin((i / 1024) * TAU);
export const SIN = (a: number): number => {
  const t = (a / TAU - Math.floor(a / TAU)) * 1024, i = Math.floor(t);
  return TURN[i] + (TURN[Math.min(1024, i + 1)] - TURN[i]) * (t - i);
};
export const COS = (a: number): number => SIN(a + TAU / 4);
