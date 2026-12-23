// The paper a picture for a card is drawn on: leaves, stalks and petals laid one over another, each covering what is under it
// and throwing a little shade on it. What is not covered is cut away. Colours are told beside the paint that will be laid
// over them: 1 is the paint's own colour, less is darker. Places go from 0 to 1 across, and 0 to 1 up.
import { clamp, lerp, pow, smooth, TAU } from '../maths';
import { hash, roll2 } from '../rng';
import { LIGHT, shown } from './colour';
import { COS, SIN } from './sheet';

/** Light in each of three colours beside the paint's own. */
export type Tone = readonly [number, number, number];
export type Manner = 'real' | 'painted' | 'ink' | 'flat';
export const INK: Tone = [0.1, 0.095, 0.11];
export const times = (c: Tone, k: number): Tone => [c[0] * k, c[1] * k, c[2] * k];
export const between = (a: Tone, b: Tone, t: number): Tone => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Where every picture that has a stalk is white and whole: what is to be plain on the same paint (a trunk far off) is laid there. */
export const PLAIN: readonly [number, number] = [0.5, 0.035];
/** A place beside that on the same white spot, for the dark hearts of crowns: so what is of wood and what is of leaves can still be told apart where both are of one paint. */
export const HEART: readonly [number, number] = [PLAIN[0] + 0.006, PLAIN[1]];

/** How one leaf is cut. */
export interface Leaf {
  /** Its width beside its length, and where along it it is widest. */
  wide: number;
  belly: number;
  /** How its tip ends: 0.5 round, 1 a plain point, 1.6 drawn out. */
  tip: number;
  /** How its foot begins: 0.4 round, 1 a wedge. */
  foot?: number;
  /** Teeth to a side, and how deep, beside its half width. */
  teeth?: readonly [number, number];
  /** Lobes to a side, and how deep they are cut. */
  lobes?: readonly [number, number];
  /** Cut in at the foot like a heart, beside its length. */
  heart?: number;
  /** Pairs of side veins, and how far forward they run. */
  veins?: number;
  steep?: number;
  /** Veins that run along it, as in a blade. */
  along?: number;
  /** How far its halves are folded up. */
  fold?: number;
}
const cuts = new Map<Leaf, Float32Array>();
/** Half the width of a leaf along its length, 65 steps, 1 at the widest. */
const cutOf = (l: Leaf): Float32Array => {
  let t = cuts.get(l);
  if (!t) {
    const q = l.tip, p = l.foot ?? clamp((q * l.belly) / (1 - l.belly), 0.3, 2), top = pow(p / (p + q), p) * pow(q / (p + q), q);
    cuts.set(l, (t = Float32Array.from({ length: 66 }, (_, i) => (i >= 64 ? 0 : (pow(i / 64, p) * pow(1 - i / 64, q)) / top))));
  }
  return t;
};
export interface Drawn {
  x: number;
  y: number;
  turn: number;
  long: number;
  leaf: Leaf;
  tone: Tone;
  bow?: number;
  /** How narrow it looks because it is turned away, 0 to 1. */
  squash?: number;
  /** No shade on what is under it, and no line round it: a part of a greater leaf. */
  part?: boolean;
  /** Without a rib: a petal. */
  petal?: boolean;
  seed: number;
}

export class Card {
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
  readonly a: Float32Array;
  readonly nx: Float32Array;
  readonly ny: Float32Array;
  /** The thickness of a pen's line, in the square's side. */
  readonly line: number;
  readonly n: number;
  readonly manner: Manner;
  constructor(n: number, manner: Manner) {
    (this.n = n), (this.manner = manner);
    const c = n * n;
    (this.r = new Float32Array(c)), (this.g = new Float32Array(c)), (this.b = new Float32Array(c)), (this.a = new Float32Array(c)), (this.nx = new Float32Array(c)), (this.ny = new Float32Array(c)), (this.line = Math.max(0.0085, 1.3 / n));
  }
  /** Laid over what is there. */
  over(i: number, a: number, r: number, g: number, b: number, nx: number, ny: number): void {
    const k = 1 - a;
    (this.r[i] = this.r[i] * k + r * a), (this.g[i] = this.g[i] * k + g * a), (this.b[i] = this.b[i] * k + b * a), (this.nx[i] = this.nx[i] * k + nx * a), (this.ny[i] = this.ny[i] * k + ny * a), (this.a[i] = this.a[i] * k + a);
  }
  private shade(i: number, k: number): void {
    (this.r[i] *= k), (this.g[i] *= k * 1.01 > 1 ? 1 : k * 1.01), (this.b[i] *= k);
  }
  leaf(o: Drawn): void {
    const { n, manner } = this, { leaf: l, tone, part = false, petal = false } = o, cut = cutOf(l), L = o.long * n, W = (l.wide * L * (o.squash ?? 1)) / 2, x0 = o.x * n - 0.5, y0 = o.y * n - 0.5, ca = COS(o.turn), sa = SIN(o.turn), bow = (o.bow ?? 0) * L, pen = this.line * n, thin = Math.min(pen, W * 0.3), halo = part || manner === 'ink' ? 0 : Math.min(n * (manner === 'real' ? 0.016 : manner === 'painted' ? 0.02 : 0.012), W * 0.45);
    const ex = x0 + ca * L, ey = y0 + sa * L, pad = W + Math.abs(bow) + halo + 2, i0 = Math.max(0, Math.floor(Math.min(x0, ex) - pad)), i1 = Math.min(n - 1, Math.ceil(Math.max(x0, ex) + pad)), j0 = Math.max(0, Math.floor(Math.min(y0, ey) - pad)), j1 = Math.min(n - 1, Math.ceil(Math.max(y0, ey) + pad));
    const lobes = l.lobes?.[0] ?? 0, lobeDeep = l.lobes?.[1] ?? 0, teeth = l.teeth?.[0] ?? 0, toothDeep = l.teeth?.[1] ?? 0, heart = l.heart ?? 0, veins = l.veins ?? 0, steep = l.steep ?? 0.8, along = l.along ?? 0, fold = l.fold ?? 0.35, seen = clamp(L / 26 - 0.4), tiltA = (roll2(o.seed, 1, 2) - 0.5) * 0.5, tiltB = (roll2(o.seed, 3, 4) - 0.5) * 0.6, dusk = 1 + (roll2(o.seed, 5, 6) - 0.5) * 0.06, streak = hash(o.seed, 'streak');
    const flip = -sa * 0.5 + ca * 0.6 > 0 ? 1 : -1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i - x0, dy = j - y0, u = dx * ca + dy * sa, t = u / L;
      if (t < -0.04 || t > 1.04) continue;
      const tc = clamp(t), v = -dx * sa + dy * ca - bow * 4 * tc * (1 - tc), s = Math.abs(v), q = tc * 64, e = Math.floor(q);
      let w = (cut[e] + (cut[e + 1] - cut[e]) * (q - e)) * W, lean = 1.16, front = 1e9;
      if (s > w + halo + 2) continue;
      const near = s / L;
      if (lobes) {
        // (how steep the edge is here, so that a line along it is of one width)
        const f = lobes * (tc - near * 0.55) + 0.35, c = 0.5 - 0.5 * COS(f * TAU), cutIn = lobeDeep * smooth(0.02, 0.2, tc) * smooth(1, 0.86, tc), g = (-w * cutIn * c * SIN(f * TAU) * TAU * lobes) / L, h = 1 - 0.55 * g;
        (w *= 1 - cutIn * c * c), (lean = Math.sqrt(g * g + h * h));
      }
      if (teeth) {
        // each tooth widens towards the tip, and ends at once
        const f = teeth * (tc - near * 0.7), left = 1 - f + Math.floor(f), deep = toothDeep * smooth(0, 0.1, tc) * smooth(1.02, 0.9, tc);
        if (s > w * (1 - deep)) front = (left / teeth) * L * 0.82;
        w *= 1 - deep * left;
      }
      let d = Math.min((w - s) / lean, front);
      if (heart && t < heart) d = Math.min(d, (s - (heart - tc) * L * 0.5) * 0.8);
      d = Math.min(d, u + 0.5, L - u + 0.5);
      const a = clamp(d + 0.5), at = j * n + i;
      if (a <= 0) {
        // what lies beneath is in its shade
        if (d > -halo && this.a[at] > 0) this.shade(at, 1 - (manner === 'flat' ? 0.1 : 0.3) * (1 + d / halo) * (dy * 0.4 - dx * 0.2 < w ? 1 : 0.6));
        continue;
      }
      const side = v * flip > 0 ? 1 : -1, z = w > 0.5 ? s / w : 1;
      let k = 1, nl = 0, na = (tc - 0.45) * 0.5;
      if (manner === 'real') {
        const rib = petal ? 0 : clamp(1.15 - s / Math.max(0.75, L * 0.011)) * smooth(1, 0.75, tc), g = along ? ((v / Math.max(W, 1)) * along + 9) % 1 : veins * (tc - near * steep), f = g - Math.floor(g), gap = along ? 1e9 : (Math.min(f, 1 - f) / veins) * L * 0.75, vein = along ? (f < 0.3 ? 0.4 * seen : 0) : veins ? clamp(1 - gap / 0.8) * seen * smooth(1.05, 0.7, z) : 0;
        k = (0.8 + 0.16 * tc + 0.06 * z) * (1 + 0.035 * side) * (1 + (f - 0.5) * 0.09 * seen * (veins ? 1 : 0)) * dusk;
        k += petal ? -vein * 0.05 : (rib * 0.16 * seen + vein * 0.1) * k;
        nl = (v > 0 ? 1 : -1) * -fold * (0.4 + 0.6 * (1 - z)) + (v / Math.max(W, 1)) * 0.55 + (f - 0.5) * 0.22 * seen * (v > 0 ? 1 : -1) + tiltB;
      } else if (manner === 'painted') {
        // laid on in a few strokes that run the way the leaf does
        const lane = Math.floor((v / Math.max(W, 1)) * 3.5 + 20 + tc * 1.2), hair = roll2(streak, lane, 0), rib = petal ? 0 : clamp(1.2 - s / Math.max(0.8, L * 0.016)) * smooth(0.95, 0.6, tc) * 0.12;
        k = 0.76 + 0.14 * tc + 0.1 * side * (petal ? 0.4 : 1) + (hair - 0.5) * 0.14 + rib;
        nl = (v / Math.max(W, 1)) * 0.5 + tiltB * 0.6, (na *= 0.8);
      } else if (manner === 'ink') {
        k = side > 0 || petal ? 1 : 0.8;
      } else k = side > 0 || petal ? 1 : 0.88;
      let r = tone[0] * k, g = tone[1] * k, b = tone[2] * k;
      // a leaf is a little yellower where it is thin and light comes through
      if (manner === 'real' && !petal) (r *= 1 + 0.05 * z), (b *= 1 - 0.08 * z);
      if (manner === 'painted' && !petal) (r *= 0.97 + 0.08 * (k - 0.6)), (b *= 1.12 - 0.3 * (k - 0.6));
      if (manner === 'ink') {
        const heavy = thin * (v * flip < 0 ? 1.25 : 0.8), out = part ? 0 : clamp(heavy - d + 0.5) * Math.min(1, heavy * 1.4), rib = petal || W < pen * 2 ? 0 : clamp(pen * 0.42 * (1 - tc * 0.6) - s + 0.5) * smooth(0.96, 0.86, tc), f = veins ? Math.min(6, Math.ceil(veins * 0.6)) * (tc - near * steep) : 0, c = f - Math.floor(f), vein = veins && !petal && L > n * 0.13 ? clamp(0.75 - (Math.min(c, 1 - c) / Math.min(6, Math.ceil(veins * 0.6))) * L * 0.8) * smooth(0.72, 0.5, z) * smooth(0, 0.12, tc) * 0.75 : 0, m = Math.max(out, rib, vein);
        (r += (INK[0] - r) * m), (g += (INK[1] - g) * m), (b += (INK[2] - b) * m);
      }
      this.over(at, a, r, g, b, clamp(ca * (na + tiltA) - sa * nl, -0.9, 0.9), clamp(sa * (na + tiltA) + ca * nl, -0.9, 0.9));
    }
  }
  /** A stalk or a blade along points, as wide as `wide` says from 0 at its foot to 1 at its tip. */
  ribbon(p: readonly number[], wide: (t: number) => number, tone: (t: number) => Tone, outline = true): void {
    const { manner } = this, m = p.length / 2 - 1, inked = manner === 'ink' && outline, grow = (w: number): number => w + Math.min(this.line * 1.5, w * 0.75);
    for (let pass = inked ? 0 : 1; pass < 2; pass++) for (let q = 0; q < m; q++) {
      const x = p[q * 2], y = p[q * 2 + 1], w0 = wide(q / m), w1 = wide((q + 1) / m);
      this.trace(x, y, p[q * 2 + 2] - x, p[q * 2 + 3] - y, pass ? w0 : grow(w0), pass ? w1 : grow(w1), (i, a, across, t, px, py) => {
        if (!pass) return this.over(i, a, INK[0], INK[1], INK[2], 0, 0);
        const c = tone((q + t) / m), k = manner === 'real' ? 1 - 0.16 * across * (px > 0 ? 1 : -1) : manner === 'painted' ? 1 - 0.12 * Math.sign(across) * (px > 0 ? 1 : -1) : 1, z = 0.55 * across;
        this.over(i, a, c[0] * k, c[1] * k, c[2] * k, px * z, py * z);
      });
    }
  }
  /** Along a straight line: how much of each pixel is covered, how far across and along, and the way across. */
  private trace(x: number, y: number, dx: number, dy: number, w0: number, w1: number, put: (i: number, a: number, s: number, t: number, px: number, py: number) => void): void {
    const { n } = this, flat = Math.abs(dx) > Math.abs(dy), a0 = (flat ? x : y) * n - 0.5, b0 = (flat ? y : x) * n - 0.5, da = (flat ? dx : dy) * n, db = (flat ? dy : dx) * n, l = Math.sqrt(da * da + db * db);
    if (l < 1e-6) return;
    const slope = Math.abs(da) < 1e-9 ? 0 : db / da, lean = Math.sqrt(1 + slope * slope), lo = Math.min(a0, a0 + da), hi = Math.max(a0, a0 + da), px = (flat ? -slope : 1) / lean, py = (flat ? 1 : -slope) / lean, last = Math.ceil(hi) - 1;
    for (let q = Math.max(0, Math.ceil(lo)); q <= Math.min(n - 1, Math.max(last, Math.ceil(lo))); q++) {
      const t = clamp((q - a0) / da), mid = b0 + db * t, w = (w0 + (w1 - w0) * t) * n * 0.5 * lean, hw = w < 0.5 ? 0.5 : w, a = w < 0.5 ? w * 2 : 1;
      for (let p = Math.max(0, Math.ceil(mid - hw - 0.5)); p < Math.min(n, mid + hw + 0.5); p++) {
        const c = Math.min(p + 0.5, mid + hw) - Math.max(p - 0.5, mid - hw);
        if (c > 0) put(flat ? p * n + q : q * n + p, c > 1 ? a : c * a, clamp((p - mid) / hw, -1, 1), t, px, py);
      }
    }
  }
  /** A round thing: a berry, a flower's eye, a bell. `high` is its height beside its width. */
  ball(x: number, y: number, r: number, tone: Tone, high = 1, o: { turn?: number; grain?: number } = {}): void {
    const { n, manner } = this, cx = x * n - 0.5, cy = y * n - 0.5, R = r * n, reach = R * Math.max(1, high) + 2, ca = COS(o.turn ?? 0), sa = SIN(o.turn ?? 0), pen = Math.min(this.line * n * 0.9, R * 0.35), halo = manner === 'ink' ? 0 : n * 0.01;
    for (let j = Math.max(0, Math.floor(cy - reach - halo)); j <= Math.min(n - 1, cy + reach + halo); j++) for (let i = Math.max(0, Math.floor(cx - reach - halo)); i <= Math.min(n - 1, cx + reach + halo); i++) {
      const dx = i - cx, dy = j - cy, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / high, f = Math.sqrt(u * u + v * v), d = (R - f) * Math.min(1, high), a = clamp(d + 0.5), at = j * n + i;
      if (a <= 0) {
        if (d > -halo && this.a[at] > 0) this.shade(at, 1 - 0.25 * (1 + d / halo));
        continue;
      }
      const z = f / R, up = (-dx * 0.5 + dy * 0.6) / reach;
      let k = manner === 'flat' ? (up > -0.12 ? 1 : 0.86) : manner === 'ink' ? 1 : 0.86 + up * 0.32 - z * z * 0.08;
      if (o.grain && manner !== 'flat') k *= 1 + o.grain * (roll2(7, Math.floor(i / 1.6), Math.floor(j / 1.6)) - 0.5);
      const m = manner === 'ink' ? clamp(pen - d + 0.5) : 0, s = z * 0.75 / Math.max(1, reach / R);
      this.over(at, a, tone[0] * k * (1 - m) + INK[0] * m, tone[1] * k * (1 - m) + INK[1] * m, tone[2] * k * (1 - m) + INK[2] * m, (dx / R) * s, (dy / R) * s);
    }
  }
  /** Any shape: `f` says how far inside it a place lies (in the square's side, below 0 outside), and what is there. */
  shape(x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number, put: Spot) => number): void {
    const { n } = this, put: Spot = { tone: [1, 1, 1], nx: 0, ny: 0 }, pen = this.line * n;
    for (let j = Math.max(0, Math.floor(y0 * n)); j < Math.min(n, y1 * n); j++) for (let i = Math.max(0, Math.floor(x0 * n)); i < Math.min(n, x1 * n); i++) {
      const d = f((i + 0.5) / n, (j + 0.5) / n, put) * n, a = clamp(d + 0.5);
      if (a <= 0) continue;
      const m = this.manner === 'ink' ? clamp(pen - d + 0.5) : 0, c = put.tone;
      this.over(j * n + i, a, c[0] + (INK[0] - c[0]) * m, c[1] + (INK[1] - c[1]) * m, c[2] + (INK[2] - c[2]) * m, put.nx, put.ny);
    }
  }
  /** The two pictures. What is cut away takes the colour of the nearest leaf, so that no dark rim shows when the picture is shrunk. `dull`: how little of it shines, 0 to 1. */
  finish(stalk: boolean, dull: number): { color: Uint8Array; ways: Uint8Array } {
    const { n, r, g, b, a, nx, ny } = this, c = n * n, color = new Uint8Array(c * 4), ways = new Uint8Array(c * 4);
    if (stalk) {
      const cx = PLAIN[0] * n - 0.5, cy = PLAIN[1] * n - 0.5, half = Math.max(1.5, n * 0.0095);
      for (let j = 0; j < Math.min(n, n * 0.06 + 2); j++) for (let i = Math.floor(cx - half - 1); i <= cx + half + 1; i++) {
        const e = clamp(half - Math.abs(i - cx) + 0.5) * clamp(cy + n * 0.03 - j < 0 ? 0 : (cy + n * 0.03 - j) / (n * 0.02));
        if (e > 0) this.over(j * n + i, Math.min(1, e), 1, 1, 1, 0, 0);
      }
    }
    // coarser and coarser pictures, each the mean of what is covered; then back down, filling what is not
    const fill = [r, g, b].map((f) => Float32Array.from(f)), full = Float32Array.from(a), sets: { n: number; f: Float32Array[]; a: Float32Array }[] = [{ n, f: fill, a: full }];
    for (let m = n >> 1; m >= 1; m >>= 1) {
      const last = sets[sets.length - 1], o = { n: m, f: [0, 1, 2].map(() => new Float32Array(m * m)), a: new Float32Array(m * m) };
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const p = j * 2 * last.n + i * 2, q = p + last.n, k = j * m + i, s = last.a[p] + last.a[p + 1] + last.a[q] + last.a[q + 1], w = s > 1 ? 1 / s : 1;
        o.a[k] = s * w;
        for (let e = 0; e < 3; e++) o.f[e][k] = (last.f[e][p] + last.f[e][p + 1] + last.f[e][q] + last.f[e][q + 1]) * w;
      }
      sets.push(o);
    }
    for (let q = sets.length - 2; q >= 0; q--) {
      const o = sets[q], up = sets[q + 1];
      for (let j = 0; j < o.n; j++) for (let i = 0; i < o.n; i++) {
        const k = j * o.n + i, w = 1 - o.a[k], p = (j >> 1) * up.n + (i >> 1);
        if (w > 0) for (let e = 0; e < 3; e++) o.f[e][k] += up.f[e][p] * w;
      }
    }
    for (let i = 0; i < c; i++) {
      for (let e = 0; e < 3; e++) color[i * 4 + e] = clamp(fill[e][i]) * 255 + 0.5;
      const s = a[i] > 0.02 ? 1 / a[i] : 0, x = nx[i] * s, y = ny[i] * s, l = 127 / Math.sqrt(1 + x * x + y * y);
      (color[i * 4 + 3] = clamp(a[i]) * 255 + 0.5), (ways[i * 4] = 128.5 + x * l), (ways[i * 4 + 1] = 128.5 + y * l), (ways[i * 4 + 2] = dull * 255), (ways[i * 4 + 3] = 255);
    }
    return { color, ways };
  }
}
interface Spot {
  tone: Tone;
  nx: number;
  ny: number;
}

// ---- pictures far off --------------------------------------------------------------------------------------
interface Picture {
  size: number;
  color: Uint8Array;
  ways: Uint8Array;
  /** How much of a crowd of small leaves it is, 0 to 1. */
  rough?: number;
}
/** How much of a picture is left when all that is covered less than `cut` is thrown away, 0 to 1. */
export function coverage(p: Picture, cut = 0.4): number {
  const least = cut * 255;
  let s = 0;
  for (let i = 3; i < p.color.length; i += 4) if (p.color[i] >= least) s++;
  return (s * 4) / p.color.length;
}
/** A picture and its halves down to one pixel, each as full of leaves as the first: a plain average grows thinner with each step, and trees far off go bald.
 * Where it is a crowd of small leaves its light and its holes are kept as well: as a plain mean it would run together to one smooth patch with a lobed rim, which the eye takes for one enormous leaf. */
export function leafMips<P extends Picture>(p: P, cut = 0.4): P[] {
  const out = [p], want = coverage(p, cut), rough = p.rough ?? 0, soft = Float32Array.from({ length: p.size * p.size }, (_, i) => p.color[i * 4 + 3]);
  let last = soft;
  for (let n = p.size >> 1; n >= 1; n >>= 1) {
    const from = out[out.length - 1], w = from.size, color = new Uint8Array(n * n * 4), ways = new Uint8Array(n * n * 4), a = new Float32Array(n * n), holes = rough * (n > 100 ? 0 : n > 50 ? 0.6 : 1.1), keep = rough * (n > 100 ? 0.3 : 0.65);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const at = [(j * 2 * w + i * 2), (j * 2 * w + i * 2 + 1), ((j * 2 + 1) * w + i * 2), ((j * 2 + 1) * w + i * 2 + 1)], k = j * n + i;
      let sum = 0;
      for (const q of at) sum += last[q];
      a[k] = sum / 4;
      // (one of the four, by lot, has more of a say than the rest)
      const one = at[Math.floor(roll2(n, k, 1) * 4)];
      for (let c = 0; c < 3; c++) {
        let s = 0, d = 0;
        for (const q of at) (s += LIGHT[from.color[q * 4 + c]] * (last[q] + 1)), (d += from.ways[q * 4 + c]);
        (color[k * 4 + c] = shown(lerp(s / (sum + 4), LIGHT[from.color[one * 4 + c]], keep)) + 0.5), (ways[k * 4 + c] = d / 4 + 0.5);
      }
      ways[k * 4 + 3] = 255;
    }
    // the covering that leaves as much standing as there was
    const score = holes ? a.map((v, k) => v * (1 + (roll2(n, k, 3) - 0.5) * holes)) : a, order = Float32Array.from(score).sort(), line = order[Math.min(order.length - 1, Math.max(0, Math.round(order.length * (1 - want))))], gain = line > 0 ? Math.min(8, (cut * 255 + 0.5) / line) : 1;
    // (between two pixels it is told by both: a hole must be as far below the cut as a leaf is above it, or it closes)
    for (let k = 0; k < a.length; k++) color[k * 4 + 3] = holes ? clamp(cut + ((score[k] - line) / 255) * 3) * 255 + 0.5 : Math.min(255, a[k] * gain + 0.5);
    out.push({ ...p, size: n, color, ways }), (last = a);
  }
  return out;
}
