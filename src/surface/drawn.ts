// Two manners that say what a ground is with a few marks: `ink`, a pen on flat colour, as a comic is drawn: outlines that
// swell and thin, hatching on the side away from the light, and much left bare; and `flat`, plain colour with a few large
// soft shapes in a tone beside its own. Both are drawn from one list of what each surface is made up of.
import { clamp, lerp, smooth, TAU } from '../maths';
import { hash, roll2, type Rng } from '../rng';
import { lit, luma, meanOf, mix, rgb, tonesOf, type Rgb } from './colour';
import { uncoloured } from './ids';
import { COS, SIN, type Sheet } from './sheet';

/** What a surface is made up of, for a pen. Sizes are fractions of the square's side. */
type Mark =
  | { is: 'tufts'; every: number; size: number; blades?: number; bend?: number }
  | { is: 'leaves'; every: number; size: number; lobed?: boolean }
  | { is: 'stones'; great: number; small: number; sharp?: boolean; share?: number; colors?: readonly string[] }
  | { is: 'plates'; every: number; tall?: number; gap?: number; bend?: number; round?: number }
  /** Lines that run on across the square (`up`: up it), and swell and break off. */
  | { is: 'lines'; every: number; wave: number; up?: boolean; keep: number; hatch?: number; wide?: number }
  | { is: 'dots'; every: number; size: number; keep?: number; ring?: boolean }
  | { is: 'dashes'; every: number; long: number; turn?: number; keep?: number }
  | { is: 'cracks'; many: number; long: number; wide?: number }
  | { is: 'bricks'; rows: number; many: number; round: number }
  | { is: 'pits'; every: number; size: number }
  | { is: 'stars'; every: number; size: number; points: number }
  | { is: 'scales'; every: number }
  /** Rock in its beds, `rows` of them up the square, cut by `many` upright joints at which they slip: no line of it runs right across. */
  | { is: 'beds'; rows: number; many: number; slip?: number; hatch?: number }
  /** Round heads that stand up out of the rest. */
  | { is: 'humps'; every: number; size: number };

const GRASS: Mark[] = [{ is: 'tufts', every: 0.17, size: 0.075 }, { is: 'dashes', every: 0.12, long: 0.025, keep: 0.35 }];
const ROCKS: Mark[] = [{ is: 'plates', every: 0.34, bend: 0.06, gap: 0.45 }, { is: 'cracks', many: 5, long: 0.3 }];
const MADE: Record<string, Mark[]> = {
  grass: GRASS, pasture: [{ is: 'tufts', every: 0.2, size: 0.055 }, { is: 'dots', every: 0.13, size: 0.007, keep: 0.4 }], meadow: [{ is: 'tufts', every: 0.18, size: 0.115, bend: 0.4 }], drygrass: [{ is: 'tufts', every: 0.18, size: 0.1, bend: 0.35 }, { is: 'dashes', every: 0.14, long: 0.04, keep: 0.4 }],
  litter: [{ is: 'leaves', every: 0.15, size: 0.12, lobed: true }], needles: [{ is: 'dashes', every: 0.052, long: 0.07, keep: 0.62 }], moss: [{ is: 'humps', every: 0.105, size: 0.062 }, { is: 'dots', every: 0.045, size: 0.0045, keep: 0.5 }],
  heath: [{ is: 'tufts', every: 0.16, size: 0.065, blades: 7 }, { is: 'dots', every: 0.05, size: 0.011, keep: 0.45 }], lichen: [{ is: 'dots', every: 0.045, size: 0.008, keep: 0.4 }, { is: 'stones', great: 0.045, small: 0.02, share: 0.12 }], jungle: [{ is: 'leaves', every: 0.17, size: 0.17 }, { is: 'tufts', every: 0.4, size: 0.08 }],
  dirt: [{ is: 'stones', great: 0.018, small: 0.008, share: 0.14 }, { is: 'dashes', every: 0.11, long: 0.028, keep: 0.4 }, { is: 'dots', every: 0.06, size: 0.0045, keep: 0.4 }], redearth: [{ is: 'cracks', many: 5, long: 0.28 }, { is: 'dots', every: 0.05, size: 0.006, keep: 0.45 }, { is: 'stones', great: 0.02, small: 0.012, share: 0.1 }],
  mud: [{ is: 'lines', every: 0.2, wave: 0.07, keep: 0.42 }, { is: 'pits', every: 0.4, size: 0.05 }], cracked: [{ is: 'plates', every: 0.21, bend: 0.03, gap: 0.08 }, { is: 'cracks', many: 9, long: 0.12, wide: 0.6 }], peat: [{ is: 'dashes', every: 0.07, long: 0.045, keep: 0.5 }, { is: 'lines', every: 0.33, wave: 0.1, keep: 0.4 }],
  sand: [{ is: 'lines', every: 0.125, wave: 0.035, keep: 0.5 }, { is: 'dots', every: 0.05, size: 0.004, keep: 0.45 }], wetsand: [{ is: 'lines', every: 0.11, wave: 0.03, keep: 0.42 }, { is: 'pits', every: 0.4, size: 0.022 }], dune: [{ is: 'lines', every: 0.09, wave: 0.04, keep: 0.62 }],
  coral: [{ is: 'dots', every: 0.05, size: 0.005, keep: 0.5 }, { is: 'dashes', every: 0.13, long: 0.03, keep: 0.4 }, { is: 'stones', great: 0.016, small: 0.01, share: 0.1 }], blacksand: [{ is: 'dots', every: 0.042, size: 0.005, keep: 0.6 }, { is: 'lines', every: 0.17, wave: 0.04, keep: 0.4 }],
  gravel: [{ is: 'stones', great: 0.042, small: 0.014, share: 0.62 }], pebbles: [{ is: 'stones', great: 0.07, small: 0.022, share: 0.85, colors: ['#8b8880', '#77695a', '#a39c8c', '#6c6a66', '#94806c', '#6f7672'] }], scree: [{ is: 'stones', great: 0.09, small: 0.026, sharp: true, share: 0.75 }],
  granite: [{ is: 'cracks', many: 6, long: 0.42 }, { is: 'dots', every: 0.045, size: 0.005, keep: 0.4 }, { is: 'plates', every: 0.45, bend: 0.07, gap: 0.6 }], limestone: [{ is: 'beds', rows: 5, many: 3 }, { is: 'cracks', many: 5, long: 0.14 }, { is: 'pits', every: 0.36, size: 0.013 }],
  sandstone: [{ is: 'beds', rows: 5, many: 2, slip: 0.25 }, { is: 'cracks', many: 3, long: 0.12 }], redrock: [{ is: 'beds', rows: 6, many: 2, slip: 0.25, hatch: 0.6 }, { is: 'cracks', many: 4, long: 0.14 }],
  basalt: [{ is: 'beds', rows: 2.4, many: 7, slip: 1, hatch: 0 }], slate: [{ is: 'beds', rows: 11, many: 2, slip: 0.5, hatch: 0.25 }, { is: 'cracks', many: 5, long: 0.1 }], chalk: [{ is: 'lines', every: 0.17, wave: 0.03, keep: 0.6 }, { is: 'cracks', many: 5, long: 0.16 }], fieldstone: [{ is: 'cracks', many: 4, long: 0.22 }, { is: 'dots', every: 0.07, size: 0.006, keep: 0.35 }], lava: [{ is: 'lines', every: 0.075, wave: 0.13, keep: 0.66 }, { is: 'cracks', many: 5, long: 0.3, wide: 1.8 }],
  snow: [{ is: 'lines', every: 0.34, wave: 0.07, keep: 0.34 }, { is: 'stars', every: 0.3, size: 0.013, points: 4 }], firn: [{ is: 'plates', every: 0.2, tall: 0.15, bend: 0.03, gap: 0.78 }], glacier: [{ is: 'cracks', many: 8, long: 0.36 }, { is: 'lines', every: 0.22, wave: 0.08, keep: 0.5, hatch: 0.25 }], ice: [{ is: 'cracks', many: 7, long: 0.5 }, { is: 'dots', every: 0.12, size: 0.011, keep: 0.35, ring: true }, { is: 'dashes', every: 0.17, long: 0.06, turn: 0.9, keep: 0.45 }],
  ash: [{ is: 'dots', every: 0.05, size: 0.006, keep: 0.45 }, { is: 'dashes', every: 0.2, long: 0.04, keep: 0.4 }], salt: [{ is: 'plates', every: 0.24, bend: 0.03, gap: 0.12 }, { is: 'dots', every: 0.08, size: 0.004, keep: 0.4 }], regolith: [{ is: 'pits', every: 0.22, size: 0.045 }, { is: 'dots', every: 0.06, size: 0.0045, keep: 0.4 }], rust: [{ is: 'lines', every: 0.17, wave: 0.05, keep: 0.45 }, { is: 'stones', great: 0.026, small: 0.012, sharp: true, share: 0.14 }],
  mycelium: [{ is: 'plates', every: 0.25, bend: 0.08, gap: 0.15 }, { is: 'dots', every: 0.12, size: 0.016, keep: 0.45, ring: true }], chitin: [{ is: 'scales', every: 0.2 }],
  wheat: [{ is: 'tufts', every: 0.13, size: 0.11, blades: 4, bend: 0.3 }, { is: 'dots', every: 0.055, size: 0.008, keep: 0.4 }], plough: [{ is: 'lines', every: 0.1, wave: 0.008, keep: 0.86, hatch: 0.35 }, { is: 'stones', great: 0.02, small: 0.012, share: 0.16 }], paddy: [{ is: 'tufts', every: 0.143, size: 0.07, blades: 6 }],
  track: [{ is: 'stones', great: 0.022, small: 0.01, share: 0.18 }, { is: 'dashes', every: 0.14, long: 0.045, keep: 0.4 }], cobbles: [{ is: 'bricks', rows: 9, many: 8, round: 0.4 }], asphalt: [{ is: 'dots', every: 0.045, size: 0.0045, keep: 0.42 }, { is: 'cracks', many: 2, long: 0.6 }], paving: [{ is: 'bricks', rows: 5, many: 3, round: 0.08 }, { is: 'cracks', many: 4, long: 0.12, wide: 0.6 }],
  bark: [{ is: 'lines', every: 0.12, wave: 0.045, up: true, keep: 0.72, hatch: 0.25, wide: 1.4 }, { is: 'dashes', every: 0.13, long: 0.035, turn: 1.4, keep: 0.4 }], pinebark: [{ is: 'plates', every: 0.17, tall: 0.3, bend: 0.03, gap: 0.12 }], birchbark: [{ is: 'dashes', every: 0.085, long: 0.075, turn: 0, keep: 0.5 }, { is: 'pits', every: 0.5, size: 0.035 }], smoothbark: [{ is: 'dashes', every: 0.16, long: 0.09, turn: 0, keep: 0.45 }, { is: 'pits', every: 0.5, size: 0.03 }],
  palmbark: [{ is: 'lines', every: 0.125, wave: 0.02, keep: 0.94, hatch: 0.4, wide: 1.3 }], deadwood: [{ is: 'lines', every: 0.085, wave: 0.025, up: true, keep: 0.66 }, { is: 'pits', every: 0.5, size: 0.032 }], bamboo: [{ is: 'lines', every: 0.5, wave: 0.002, keep: 1, wide: 1.5 }, { is: 'dashes', every: 0.15, long: 0.12, turn: TAU / 4, keep: 0.4 }],
  succulent: [{ is: 'stars', every: 0.17, size: 0.034, points: 5 }], fungus: [{ is: 'dots', every: 0.16, size: 0.032, keep: 0.6, ring: true }], leaf: [{ is: 'leaves', every: 0.17, size: 0.17 }],
  seabed: [{ is: 'lines', every: 0.16, wave: 0.05, keep: 0.5 }, { is: 'tufts', every: 0.34, size: 0.09, bend: 0.5 }, { is: 'dots', every: 0.08, size: 0.005, keep: 0.35 }], reef: [{ is: 'stones', great: 0.1, small: 0.03, share: 0.7, colors: ['#a88462', '#b8705e', '#968560', '#c29a72', '#94727a', '#86876a'] }, { is: 'dots', every: 0.05, size: 0.007, keep: 0.4 }], streambed: [{ is: 'stones', great: 0.075, small: 0.024, share: 0.6 }],
};

/** The hand that draws: every line wanders a little, and presses harder in some places. */
class Hand {
  readonly side: number;
  /** The thickness of a middling line, metres. */
  readonly line: number;
  readonly s: Sheet;
  readonly ink: Rgb;
  readonly inked: boolean;
  constructor(s: Sheet, ink: Rgb, inked: boolean) {
    (this.s = s), (this.ink = ink), (this.inked = inked);
    (this.side = s.metres), (this.line = Math.max(s.metres * 0.0058, s.px * 1.15));
  }
  stroke(p: readonly number[], w0: number, w1: number, a = 1, color = this.ink): void {
    const m = p.length / 2 - 1;
    for (let q = 0; q < m; q++) {
      const x = p[q * 2], y = p[q * 2 + 1];
      this.s.trace(x, y, p[q * 2 + 2] - x, p[q * 2 + 3] - y, 0, lerp(w0, w1, q / m) * this.line, lerp(w0, w1, (q + 1) / m) * this.line, (i, c) => this.s.over(i, c * a, color));
    }
  }
  /** A closed shape filled: four rows to a pixel, so that its edge is clean. */
  fill(p: readonly number[], color: Rgb, a = 1): void {
    const { s } = this, { n, m, px } = s, many = p.length / 2;
    let lo = Infinity, hi = -Infinity, left = Infinity, right = -Infinity;
    for (let q = 0; q < many; q++) (lo = Math.min(lo, p[q * 2 + 1])), (hi = Math.max(hi, p[q * 2 + 1])), (left = Math.min(left, p[q * 2])), (right = Math.max(right, p[q * 2]));
    const i0 = Math.floor(left / px), wide = Math.ceil(right / px) - i0 + 2, row = new Float32Array(wide), cuts: number[] = [];
    for (let j = Math.floor(lo / px); j <= hi / px; j++) {
      row.fill(0);
      for (let w = 0; w < 4; w++) {
        const y = (j + (w + 0.5) / 4) * px;
        cuts.length = 0;
        for (let q = 0; q < many; q++) {
          const o = (q + 1) % many, ya = p[q * 2 + 1], yb = p[o * 2 + 1];
          if (ya <= y !== yb <= y) cuts.push((p[q * 2] + ((y - ya) / (yb - ya)) * (p[o * 2] - p[q * 2])) / px - i0);
        }
        cuts.sort((u, v) => u - v);
        for (let q = 0; q + 1 < cuts.length; q += 2) for (let i = Math.floor(cuts[q]); i < cuts[q + 1]; i++) row[i] += 0.25 * (Math.min(i + 1, cuts[q + 1]) - Math.max(i, cuts[q]));
      }
      for (let i = 0; i < wide; i++) if (row[i] > 0) s.over((j & m) * n + ((i + i0) & m), Math.min(1, row[i]) * a, color);
    }
  }
  /** Round a shape: heavy on the side away from the light, thin on the side to it. */
  outline(p: readonly number[], weight: number, gap: number, r: Rng): void {
    const many = p.length / 2;
    let cx = 0, cy = 0;
    for (let q = 0; q < many; q++) (cx += p[q * 2] / many), (cy += p[q * 2 + 1] / many);
    let far = 0;
    for (let q = 0; q < many; q++) far = Math.max(far, Math.abs(p[q * 2] - cx) + Math.abs(p[q * 2 + 1] - cy));
    const press = (q: number): number => {
      const v = ((p[(q % many) * 2] - cx) * 0.6 - (p[(q % many) * 2 + 1] - cy) * 0.75) / (far || 1);
      return weight * clamp(0.85 + v * 1.1, 0.3, 1.9);
    };
    const skip = Math.floor(r() * many);
    for (let q = 0; q < many; q++) {
      const o = (q + 1) % many;
      // (a line that never lifts is a machine's: it breaks off once, on the light side)
      if (press(q) < weight * 0.72 && (q + skip) % many < many * gap) continue;
      this.stroke([p[q * 2], p[q * 2 + 1], p[o * 2], p[o * 2 + 1]], press(q), press(q + 1));
    }
  }
  /** Short strokes side by side, one way over everything as a hand does it. */
  hatch(x: number, y: number, long: number, many: number, r: Rng, a = 0.9): void {
    const step = this.line * 2.9, dx = 0.62, dy = 0.78;
    for (let q = 0; q < many; q++) {
      const o = (q - (many - 1) / 2) * step, l = long * (1 - Math.abs(q / Math.max(1, many - 1) - 0.45) * 0.9) * r.range(0.8, 1.1), ox = x + dy * o, oy = y - dx * o;
      this.stroke([ox - dx * l * 0.5, oy - dy * l * 0.5, ox + dx * l * 0.5, oy + dy * l * 0.5], 0.85, 0.35, a);
    }
  }
}

const round = (x: number, y: number, r: number, long: number, turn: number, rough: number, sharp: boolean, rnd: Rng): number[] => {
  const many = sharp ? rnd.int(5, 7) : 16, out: number[] = [], p = rnd() * TAU, q = rnd() * TAU, ca = COS(turn), sa = SIN(turn);
  for (let i = 0; i < many; i++) {
    const a = ((i + (sharp ? rnd.range(-0.28, 0.28) : 0)) / many) * TAU, f = r * (sharp ? rnd.range(0.8, 1.1) : 1 + rough * (0.6 * SIN(a * 2 + p) + 0.4 * SIN(a * 3 + q))), u = COS(a) * f * long, v = SIN(a) * f;
    out.push(x + u * ca - v * sa, y + u * sa + v * ca);
  }
  return out;
};
const leafLine = (x: number, y: number, long: number, turn: number, lobed: boolean, r: Rng): number[] => {
  const out: number[] = [], ca = COS(turn), sa = SIN(turn), bow = r.range(-0.12, 0.12), many = lobed ? 28 : 8, put = (t: number, w: number) => {
    const u = (t - 0.5) * long, v = w * long + bow * long * 4 * t * (1 - t);
    out.push(x + u * ca - v * sa, y + u * sa + v * ca);
  };
  const w = (t: number) => (lobed ? (0.15 + 0.17 * t) * (1 + 0.36 * SIN(t * 20 - 1)) * Math.sqrt(Math.max(0, 1 - t * t * t * t)) + 0.015 : 0.62 * Math.sqrt(t) * (1 - t) * (1.15 - 0.3 * t));
  for (let q = 0; q <= many; q++) put(q / many, w(q / many));
  for (let q = many - 1; q > 0; q--) put(q / many, -w(q / many));
  return out;
};

export function drawn(id: string, s: Sheet, inked: boolean): void {
  const plain = uncoloured(id), grey = meanOf(plain), tones = tonesOf(id), mean = meanOf(id), base = tones[3], light = inked ? tones[4] : mix(tones[3], tones[4], 0.62), dark = inked ? tones[2] : mix(tones[3], tones[2], 0.5), ink = mix([22, 19, 16], lit(tones[0], 0.45), 0.35), hand = new Hand(s, ink, inked), M = s.metres;
  // black hardly shows on what is nearly black: what is only a line there is scratched in light
  const loose = luma(mean) < 74 ? mix(tones[5], tones[6], 0.6) : ink;
  // ---- the ground coat: two flat tones with a clean edge between
  const patch = s.noise('patch', M / 2.6, 3, 0.35), edge = Math.max(inked ? 0.012 : 0.05, (s.px / M) * 6);
  for (let i = 0; i < s.count; i++) s.over(i, 1, mix(base, inked ? mix(base, tones[2], 0.42) : mix(base, tones[2], 0.24), smooth(0.13 - edge, 0.13 + edge, patch[i])));
  if (!inked) for (let i = 0; i < s.count; i++) s.over(i, smooth(0.16 - edge, 0.16 + edge, -patch[i]) * 0.3, tones[4]);
  const crowd = s.noise('crowd', M / 3, 2), few = (x: number, y: number) => 0.55 + 0.9 * crowd[s.pixel(x, y)];
  // (a cartoon has fewer marks, and larger)
  const wide = inked ? 1 : 1.55;
  for (const [at, k] of (MADE[plain] ?? ROCKS).entries()) {
    if (!inked && at > 0 && k.is !== 'tufts' && k.is !== 'stones') continue;
    const name = `${k.is}${at}`, r = s.rng(name);
    if (k.is === 'tufts') s.scatter(name, k.every * M * wide, (x, y) => {
      if (r() > few(x, y) + 0.35) return;
      const size = k.size * M * wide * r.range(0.75, 1.2), turn = r() * TAU, many = k.blades ?? 5, tips: number[] = [];
      for (let q = 0; q < many; q++) {
        const f = many > 1 ? q / (many - 1) - 0.5 : 0, a = turn + f * 1.7 + r.range(-0.1, 0.1), l = size * (1 - Math.abs(f) * 0.7), fx = x + COS(turn + TAU / 4) * f * size * 0.3, fy = y + SIN(turn + TAU / 4) * f * size * 0.3, b = (k.bend ?? 0.18) * f * 2;
        const ex = fx + COS(a) * l, ey = fy + SIN(a) * l, mx = (fx + ex) / 2 - SIN(a) * l * b * 0.4, my = (fy + ey) / 2 + COS(a) * l * b * 0.4;
        tips.push(fx, fy, mx, my, ex, ey);
      }
      for (let q = 0; q < many; q++) {
        const p = tips.slice(q * 6, q * 6 + 6), line = [p[0], p[1], (p[0] + p[2]) / 2, (p[1] + p[3]) / 2, p[2], p[3], (p[2] + p[4]) / 2, (p[3] + p[5]) / 2, p[4], p[5]];
        if (inked) hand.stroke(line, 3.4, 0.9, 1, q % 2 ? tones[5] : tones[4]), hand.stroke(line, 1.5, 0.35);
        else hand.stroke(line, 5.2, 0.8, 0.9, q % 2 ? light : mix(base, light, 0.45));
      }
    });
    else if (k.is === 'leaves') for (let l = 0; l < (inked ? 2 : 1); l++) s.scatter(`${name}${l}`, k.every * M * wide, (x, y) => {
      if (r() > few(x, y) + (l ? 0.2 : 0.5)) return;
      const long = k.size * M * wide * r.range(0.8, 1.2), turn = r() * TAU, p = leafLine(x, y, long, turn, !!k.lobed && r() < 0.6, r), c = r.pick(inked ? [tones[4], tones[5], tones[2], mix(tones[4], mean, 0.5)] : [light, dark, mix(tones[4], tones[5], 0.5), mix(base, dark, 0.5)]);
      hand.fill(p, c);
      if (!inked) return;
      hand.outline(p, 1.05, 0.2, r);
      const ca = COS(turn), sa = SIN(turn), rib = [x - ca * long * 0.6, y - sa * long * 0.6, x, y, x + ca * long * 0.42, y + sa * long * 0.42];
      hand.stroke(rib, 0.95, 0.4);
      for (let q = -1; q <= 1; q++) for (const d of [-1, 1]) {
        const u = q * 0.2 * long, v = 0.13 * long;
        hand.stroke([x + ca * u, y + sa * u, x + ca * (u + v) - sa * v * d, y + sa * (u + v) + ca * v * d], 0.55, 0.3);
      }
    });
    else if (k.is === 'stones') {
      const share = k.share ?? 0.6, set = k.colors?.map(rgb).map((c) => mix(mean, [(c[0] * mean[0]) / grey[0], (c[1] * mean[1]) / grey[1], (c[2] * mean[2]) / grey[2]], inked ? 1 : 0.45));
      for (const c of s.pack(name, k.great * M * wide, k.small * M * wide, { grow: 0.62, close: 1.12, tries: 1.6 })) {
        if (r() > share * (0.45 + few(c.x, c.y))) continue;
        const p = round(c.x, c.y, c.r, r.range(1, 1.3), r() * TAU, 0.07, !!k.sharp, r), q = set ? lit(r.pick(set), r.range(0.92, 1.12)) : r.pick(inked ? [tones[4], tones[5], mix(tones[3], tones[4], 0.5)] : [light, mix(base, light, 0.5), dark]);
        if (!inked) hand.fill(p.map((v, i) => v + (i % 2 ? -1 : 0.6) * c.r * 0.16), dark, 0.8);
        hand.fill(p, q);
        if (!inked) continue;
        hand.outline(p, clamp(c.r / M / 0.035, 0.6, 1.35), 0.22, r);
        if (c.r > M * 0.03) hand.hatch(c.x + c.r * 0.4, c.y - c.r * 0.42, c.r * 0.62, Math.round(clamp(c.r / hand.line / 3.4, 2, 5)), r);
        else if (c.r > M * 0.018) hand.hatch(c.x + c.r * 0.35, c.y - c.r * 0.4, c.r * 0.6, 2, r);
      }
    } else if (k.is === 'plates') {
      const wx = s.noise('wx', M / 6, 3), wy = s.noise('wy', M / 6, 3), c = s.cells(name, k.every * M * (inked ? 1 : 1.3), { tall: (k.tall ?? k.every) * M * (inked ? 1 : 1.3), even: 2, bend: [wx, wy, (k.bend ?? 0.03) * M] }), tone = Float32Array.from({ length: c.count }, () => r()), press = s.noise('press', M / 5, 2);
      for (let i = 0; i < s.count; i++) {
        const t = tone[c.id[i]], e = c.edge[i];
        if (inked) {
          s.over(i, t > 0.66 ? 0.5 : t < 0.2 ? 0.45 : 0, t > 0.66 ? tones[5] : tones[2]);
          const w = hand.line * (0.8 + 1.1 * press[i] + (k.round ? 0.2 : 0)) * 0.95, lift = smooth((k.gap ?? 0.2) - 0.5 - 0.06, (k.gap ?? 0.2) - 0.5 + 0.06, press[i] + 0.12);
          if (w > 0) s.over(i, clamp((w * 0.62 - e) / s.px + 0.5) * lift, ink);
        } else s.over(i, clamp((e - M * 0.008) / s.px + 0.5), t > 0.5 ? mix(base, light, (t - 0.5) * 2) : mix(base, dark, (0.5 - t) * 0.9)), s.over(i, clamp((M * 0.011 - e) / s.px + 0.5) * 0.7, dark);
      }
      // the shade in the corner of a few
      if (inked) for (let q = 0; q < c.count; q++) if (tone[q] < 0.42) hand.hatch(c.x[q] + k.every * M * 0.14, c.y[q] - k.every * M * 0.14, k.every * M * 0.26, 4, r);
    } else if (k.is === 'lines') {
      const many = Math.max(1, Math.round(1 / (k.every * (inked ? 1 : 1.5)))), wave = s.noise(`${name}wave`, M / 3, 2, 0.4), fine = s.noise(`${name}fine`, M / 9, 2), step = M / 40, seed = hash(s.seed, name);
      for (let q = 0; q < many; q++) {
        const y0 = ((q + 0.5 + r.range(-0.2, 0.2)) / many) * M, at_ = (u: number): [number, number] => {
          const i = k.up ? s.pixel(y0, u) : s.pixel(u, y0), v = y0 + (wave[i] * 1.7 + fine[i] * 0.35) * k.wave * M;
          return k.up ? [v, u] : [u, v];
        };
        const press = (w: number): number => clamp(1.25 * smooth(1 - k.keep - 0.16, 1 - k.keep + 0.2, 0.5 + 0.5 * lineNoise(seed + q, (((w % 40) + 40) % 40) / 4, 10)), 0, 1.25);
        for (let w = 0; w < 40; w++) {
          const a = at_(w * step), b = at_((w + 1) * step), p0 = press(w), p1 = press(w + 1);
          if (inked) {
            if (Math.max(p0, p1) > 0.12) hand.stroke([...a, ...b], p0 * 1.1 * (k.wide ?? 1), p1 * 1.1 * (k.wide ?? 1), 1, loose);
            if (k.hatch && roll2(seed, q, Math.floor(w / 5)) < k.hatch && p0 > 0.5) {
              const long = (M / many) * 0.5 * (0.35 + 0.65 * SIN((((w % 5) + 0.5) / 5) * 3.1)) * (0.75 + 0.5 * roll2(seed, w, q));
              for (const f of [0.25, 0.75]) {
                const hx = lerp(a[0], b[0], f), hy = lerp(a[1], b[1], f);
                hand.stroke(k.up ? [hx, hy, hx + long * 0.8, hy - long * 0.35] : [hx, hy, hx - long * 0.35, hy - long], 0.8, 0.3, 1, loose);
              }
            }
          } else if (p0 + p1 > 0) hand.stroke([...a, ...b], p0 * 4.4, p1 * 4.4, 0.85, q % 2 ? dark : light);
        }
      }
    } else if (k.is === 'dots') s.scatter(name, k.every * M * wide, (x, y) => {
      if (r() > (k.keep ?? 0.5) * (0.2 + 1.5 * few(x, y))) return;
      const z = k.size * M * wide * r.range(0.6, 1.35), p = round(x, y, z, r.range(1, 1.3), r() * TAU, 0.08, false, r);
      if (!inked) hand.fill(p.map((v, i) => (i % 2 ? y + (v - y) * 1.9 : x + (v - x) * 1.9)), r() < 0.5 ? light : dark, 0.8);
      else if (k.ring) hand.fill(p, tones[6]), hand.outline(p, 0.95, 0.2, r);
      else hand.fill(p, r() < 0.7 ? loose : tones[5]);
    });
    else if (k.is === 'dashes') s.scatter(name, k.every * M * wide, (x, y) => {
      if (r() > (k.keep ?? 0.5) * (0.3 + 1.3 * few(x, y))) return;
      const a = (k.turn ?? r() * TAU) + r.range(-0.12, 0.12), l = k.long * M * wide * r.range(0.6, 1.3), b = r.range(-0.12, 0.12) * l, dx = COS(a) * l * 0.5, dy = SIN(a) * l * 0.5, p = [x - dx, y - dy, x - (dy / l) * 2 * b, y + (dx / l) * 2 * b, x + dx, y + dy];
      inked ? hand.stroke(p, r.range(0.7, 1.4), 0.4, 1, loose) : hand.stroke(p, 4, 1.5, 0.8, r() < 0.5 ? light : dark);
    });
    else if (k.is === 'cracks') {
      for (let q = 0; q < k.many * (inked ? 1 : 0.6); q++) {
        const run = (x: number, y: number, a: number, long: number, w: number, left: number): void => {
          const parts = Math.max(3, Math.round(long / (M * 0.045))), p = [x, y];
          for (let e = 0; e < parts; e++) {
            (a += r.range(-0.55, 0.55)), (x += (COS(a) * long) / parts), (y += (SIN(a) * long) / parts), p.push(x, y);
            if (left > 0 && r() < 0.3) run(x, y, a + (r() < 0.5 ? 1 : -1) * r.range(0.6, 1.1), long * r.range(0.25, 0.45), w * 0.7, left - 1);
          }
          inked ? hand.stroke(p, w, w * 0.25, 1, loose) : hand.stroke(p, w * 3.4, w, 0.8, dark);
        };
        run(r() * M, r() * M, r() * TAU, k.long * M * r.range(0.6, 1.2), (k.wide ?? 1) * r.range(1, 1.7), 2);
      }
    } else if (k.is === 'bricks') {
      const lines = inked ? k.rows : Math.max(3, Math.round(k.rows / 1.5)), many = inked ? k.many : Math.max(2, Math.round(k.many / 1.5)), tall = M / lines;
      for (let j = 0; j < lines; j++) {
        const cuts = Array.from({ length: many }, () => r.range(0.75, 1.25)), total = cuts.reduce((p, v) => p + v, 0);
        let x = (j % 2 ? 0.5 / many : 0) * M + r() * M * 0.03;
        for (const cut of cuts) {
          const w = (cut / total) * M, hw = w / 2 - M * 0.007, hh = tall / 2 - M * 0.007, rr = Math.min(hw, hh) * k.round, cx = x + w / 2, cy = (j + 0.5) * tall, p: number[] = [];
          for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 0.25], [-1, -1, 0.5], [1, -1, 0.75]] as const) for (let e = 0; e <= 3; e++) {
            const a = (a0 + e / 12) * TAU, jig = r.range(-0.02, 0.02) * tall;
            p.push(cx + sx * (hw - rr) + COS(a) * rr + jig, cy + sy * (hh - rr) + SIN(a) * rr - jig);
          }
          hand.fill(p, r.pick(inked ? [tones[4], tones[3], tones[5], mix(tones[3], tones[2], 0.5)] : [light, base, mix(base, dark, 0.5)]));
          if (inked) {
            hand.outline(p, 1.1, 0.12, r);
            if (r() < 0.4) hand.hatch(cx + hw * 0.55, cy - hh * 0.4, tall * 0.4, 4, r);
          }
          x += w;
        }
      }
    } else if (k.is === 'beds') {
      const upright = k.many > k.rows, sx = s.noise('bedx', M / 2.4, 4, 0.5), sy = s.noise('bedy', M / 2.4, 4, 0.5), wx = M * (upright ? 0.06 : 0.2), wy = M * 0.13, cutsOf = (many: number): number[] => {
        const list = [0];
        for (let q = 0; q < many; q++) list.push(list[q] + (r() < 0.3 ? 0.4 : r.range(0.75, 1.5)));
        return list.map((v) => (v / list[list.length - 1]) * M);
      };
      const side = (x0: number, y0: number, x1: number, y1: number): number[] => Array.from({ length: 9 }, (_, e) => {
        const x = lerp(x0, x1, e / 8), y = lerp(y0, y1, e / 8), i = s.pixel(x, y);
        return [x + sx[i] * wx, y + sy[i] * wy];
      }).flat();
      const xs = cutsOf(inked ? k.many : Math.max(2, Math.round(k.many / 1.4))), ys = cutsOf(Math.max(2, Math.round(k.rows / (inked ? 1 : 1.4)))).slice(0, -1), high = M / ys.length, off = r() * M;
      for (let c = 0; c + 1 < xs.length; c++) {
        const own = ys.filter(() => r() > 0.18), slip = r.range(-1, 1) * high * (k.slip ?? 0.4), up = (own.length ? own : ys).map((v) => v + slip);
        for (let q = 0; q < up.length; q++) {
          const x0 = off + xs[c], x1 = off + xs[c + 1], y0 = up[q], y1 = q + 1 < up.length ? up[q + 1] : up[0] + M, foot = side(x0, y0, x1, y0), right = side(x1, y0, x1, y1), head = side(x1, y1, x0, y1), left = side(x0, y1, x0, y0), p = [...foot, ...right, ...head, ...left], t = r();
          if (inked) {
            if (t > 0.72 || t < 0.2) hand.fill(p, t > 0.72 ? mix(base, tones[4], 0.7) : mix(base, tones[2], 0.4));
            // (a pen says where one stands out over the next, and leaves the rest to be guessed)
            const from = r() < 0.5 ? 0 : r.int(0, 4) * 2, w = r.range(0.8, 1.9);
            hand.stroke(foot.slice(from, from + 10 + r.int(0, 4) * 2), w, w * 0.45, 1, loose), r() < 0.7 && hand.stroke(right.slice(0, 6 + r.int(0, 6) * 2), 0.6, 1.3, 1, loose);
            if (r() < (k.hatch ?? 0.4)) for (let e = from / 2, m = Math.min(8, e + r.int(3, 6)); e < m; e++) for (const f of [0.1, 0.43, 0.77]) {
              const hx = lerp(foot[e * 2], foot[e * 2 + 2], f), hy = lerp(foot[e * 2 + 1], foot[e * 2 + 3], f), l = Math.min(high, y1 - y0) * r.range(0.22, 0.4);
              hand.stroke([hx, hy, hx - l * 0.35, hy - l], 0.75, 0.25, 1, loose);
            }
          } else hand.fill(p, t > 0.5 ? mix(base, light, (t - 0.5) * 2) : mix(base, dark, (0.5 - t) * 1.6)), hand.stroke(foot, 5, 2.5, 0.85, dark), hand.stroke(right, 3, 1.5, 0.6, dark), hand.stroke(head.map((v, i) => v - (i % 2 ? hand.line * 3 : 0)), 1.5, 4, 0.55, tones[4]);
        }
      }
    } else if (k.is === 'pits') s.scatter(name, k.every * M * wide, (x, y) => {
      if (r() < 0.35) return;
      const z = k.size * M * wide * r.range(0.45, 1.3), p = round(x, y, z, 1.15, r.range(-0.3, 0.3), 0.06, false, r);
      hand.fill(p, dark, inked ? 1 : 0.9);
      if (!inked) return;
      const q = round(x - z * 0.12, y + z * 0.14, z * 1.02, 1.15, 0, 0.05, false, r);
      hand.stroke(q.slice(0, 18), 1.2, 0.8), hand.stroke(p.slice(16, 32), 0.5, 0.9), hand.hatch(x - z * 0.3, y + z * 0.35, z * 0.8, Math.round(clamp(z / hand.line / 2.6, 2, 6)), r);
    });
    else if (k.is === 'stars') s.scatter(name, k.every * M * wide, (x, y) => {
      const z = k.size * M * wide * r.range(0.7, 1.3), t = k.points === 4 ? 0 : r() * TAU;
      for (let q = 0; q < k.points; q++) {
        const a = t + (q / k.points) * TAU, l = k.points === 4 && q % 2 ? z * 0.6 : z;
        inked ? hand.stroke([x, y, x + COS(a) * l, y + SIN(a) * l], 1.25, 0.35) : hand.stroke([x, y, x + COS(a) * l, y + SIN(a) * l], 3.6, 0.8, 0.9, light);
      }
    });
    else if (k.is === 'humps') s.scatter(name, k.every * M * wide, (x, y) => {
      if (r() > few(x, y) + 0.4) return;
      const z = k.size * M * wide * r.range(0.6, 1.15), p = round(x, y, z, 1.1, r() * TAU, 0.13, false, r);
      hand.fill(p.map((v, i) => v + (i % 2 ? -1 : 0.7) * z * 0.14), dark, 0.85), hand.fill(p, r.pick(inked ? [tones[3], tones[4], mix(tones[3], tones[2], 0.5)] : [light, mix(base, light, 0.5), base]));
      if (inked) hand.outline(p, 0.95, 0.75, r), hand.hatch(x + z * 0.3, y - z * 0.4, z * 0.5, 3, r);
      else hand.fill(round(x - z * 0.25, y + z * 0.3, z * 0.4, 1.2, 0.6, 0.1, false, r), tones[4], 0.6);
    });
    else {
      const { n, px } = s, lines = 2 * Math.max(1, Math.round(1 / (k.every * wide * 1.1))), many = Math.max(2, Math.round(1 / (k.every * wide * 1.15))), tall = M / lines, w = M / many, deep = 2.2 * tall, of = inked ? [tones[4], tones[3], tones[2], tones[3]] : [light, base, dark, mix(base, light, 0.5)];
      for (let j = 0, i = 0; j < n; j++) for (let q = 0; q < n; q++, i++) {
        const x = (q + 0.5) * px, y = (j + 0.5) * px;
        // of the scales that reach here that of the highest row lies on top
        for (let l = Math.floor((y + deep) / tall); l * tall >= y; l--) {
          const u = x / w + (l & 1) * 0.5, c = Math.floor(u), du = (u - c - 0.5) * 1.78, dv = (l * tall - y) / deep, d = Math.sqrt(du * du + dv * dv);
          if (d >= 1) continue;
          const who = ((c % many) + many) % many * 7 + (l % lines) * 5, off = ((1 - d) * w) / 1.78;
          s.over(i, 1, of[who % 4]);
          if (inked) s.over(i, clamp((hand.line * 1.25 * (0.75 + 0.5 * d * Math.abs(dv)) - off) / px + 0.5), ink), s.over(i, clamp((hand.line * 0.28 - Math.abs(off - w * 0.13)) / px + 0.5) * smooth(0.15, 0.5, du + 0.3), ink);
          else s.over(i, clamp((M * 0.012 - off) / px + 0.5) * 0.6, tones[5]);
          break;
        }
      }
    }
  }
  (s.bake = 0), (s.even = 0), (s.hollow = []);
}
/** One number along a line that closes on itself after `round_` steps, -1 to 1. */
function lineNoise(seed: number, x: number, round_: number): number {
  const i = Math.floor(x), t = x - i, f = t * t * (3 - 2 * t), a = roll2(seed, i % round_, 17), b = roll2(seed, (i + 1) % round_, 17);
  return (a + (b - a) * f) * 2 - 1;
}
