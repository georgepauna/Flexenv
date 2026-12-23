// The pictures on cards: twigs with their own leaves, fronds, blades, ears, flowers, and things of no world of ours. Each is
// put together from single leaves as the plant does it, in units of its own, and then made to fill the square with its foot
// at the middle of the lower edge. A manner that is drawn with fewer strokes gets fewer leaves, and larger ones.
//
// Colours are beside the paint's own: a leaf is nearly white, so that it comes out as the paint; its twig is darker and
// browner. Where something flowers the petals are white, so that the paint is the colour of the flower; what else there is
// (its eye, its leaves, its stalk) is told as it looks beside a white one, and comes out darker under a strong paint. That
// is so for `blossom heather lavender` and all of the flowers. `bare` is a twig with nothing on it, and white itself.
import { atan2, clamp, lerp, pow, smooth, TAU } from '../maths';
import { noise2 } from '../noise';
import { hash, stream, type Rng } from '../rng';
import { between, Card, INK, times, type Drawn, type Leaf, type Manner, type Tone } from './card';
import { COS, SIN } from './sheet';

const Q = TAU / 4, sq = (v: number): number => v * v;
const WHITE: Tone = [1, 1, 1], WOOD: Tone = [0.6, 0.47, 0.37], GREEN: Tone = [0.47, 0.63, 0.32], YOUNG: Tone = [0.68, 0.8, 0.46], YOLK: Tone = [1, 0.76, 0.16], STRAW: Tone = [0.86, 0.72, 0.44];

/** How each manner simplifies: how many leaves of those there are, how much larger, and how thick a stalk is. */
const HAND: Record<Manner, { few: number; big: number; thick: number }> = { real: { few: 1, big: 1, thick: 1 }, painted: { few: 0.62, big: 1.5, thick: 1.5 }, ink: { few: 0.46, big: 1.85, thick: 1.7 }, flat: { few: 0.36, big: 2.3, thick: 2.2 } };

type Item = { z: number } & ({ is: 'leaf'; o: Drawn } | { is: 'line'; p: number[]; w0: number; w1: number; tone: Tone; tip?: Tone; plain?: boolean; as?: 'blade' | 'club' } | { is: 'ball'; x: number; y: number; r: number; tone: Tone; high: number; turn: number; grain: number });
/** A plant in units of its own, its foot at 0, 0 and up along y. */
class Sprig {
  readonly items: Item[] = [];
  readonly few: number;
  readonly big: number;
  readonly thick: number;
  readonly manner: Manner;
  readonly r: Rng;
  constructor(manner: Manner, r: Rng) {
    (this.manner = manner), (this.r = r);
    ({ few: this.few, big: this.big, thick: this.thick } = HAND[manner]);
  }
  leaf(leaf: Leaf, x: number, y: number, turn: number, long: number, z: number, o: { tone?: Tone; squash?: number; bow?: number; part?: boolean; petal?: boolean; seed?: number } = {}): void {
    this.items.push({ is: 'leaf', z, o: { leaf, x, y, turn, long, tone: WHITE, ...o, seed: o.seed ?? this.r.int(0, 1e9) } });
  }
  line(p: number[], w0: number, w1: number, z: number, tone: Tone = WOOD, tip?: Tone, plain?: boolean, as?: 'blade' | 'club'): void {
    this.items.push({ is: 'line', z, p, w0: w0 * this.thick, w1: w1 * this.thick, tone, tip, plain, as });
  }
  ball(x: number, y: number, r: number, z: number, tone: Tone, high = 1, turn = 0, grain = 0): void {
    this.items.push({ is: 'ball', z, x, y, r, tone, high, turn, grain });
  }
  /** Drawn so that it fills the square. `most`: how much more one way may be stretched than the other. */
  put(card: Card, o: { most?: number } = {}): void {
    let wide = 1e-6, high = 1e-6;
    const see = (x: number, y: number, w: number): void => void ((wide = Math.max(wide, Math.abs(x) + w)), (high = Math.max(high, y + w)));
    for (const i of this.items) {
      if (i.is === 'ball') see(i.x, i.y, i.r * Math.max(1, i.high));
      else if (i.is === 'line') for (let q = 0; q < i.p.length; q += 2) see(i.p[q], i.p[q + 1], i.w1 / 2);
      else {
        const { x, y, turn, long, leaf, bow = 0, squash = 1 } = i.o, w = (leaf.wide * squash * long) / 2;
        for (const t of [0.35, 0.65, 0.85, 1]) see(x + COS(turn) * long * t - SIN(turn) * bow * long * 4 * t * (1 - t), y + SIN(turn) * long * t + COS(turn) * bow * long * 4 * t * (1 - t), w * (t === 1 ? 0 : t > 0.8 && leaf.tip < 0.6 ? 0.9 : 0.75));
      }
    }
    const { most = 1.3 } = o, kx0 = 0.488 / wide, ky0 = 0.985 / high, kx = Math.min(kx0, ky0 * most), ky = Math.min(ky0, kx0 * most), k = Math.sqrt(kx * ky);
    this.items.sort((a, b) => a.z - b.z);
    for (const i of this.items) {
      const X = (x: number) => 0.5 + x * kx, Y = (y: number) => y * ky;
      if (i.is === 'ball') card.ball(X(i.x), Y(i.y), i.r * k, i.tone, i.high, { turn: i.turn, grain: i.grain });
      else if (i.is === 'line') card.ribbon(i.p.map((v, q) => (q % 2 ? Y(v) : X(v))), (t) => (i.as === 'blade' ? i.w0 * (0.72 + 0.28 * smooth(0, 0.3, t)) * Math.sqrt(1 - t) : i.as === 'club' ? i.w0 * Math.sqrt(1 - sq(sq(2 * t - 1))) : lerp(i.w0, i.w1, t)) * k, (t) => (i.tip ? between(i.tone, i.tip, t) : i.tone), !i.plain);
      else {
        // (stretched with the rest, so that it still ends where it did)
        const dx = COS(i.o.turn) * i.o.long * kx, dy = SIN(i.o.turn) * i.o.long * ky, l = Math.sqrt(dx * dx + dy * dy);
        card.leaf({ ...i.o, x: X(i.o.x), y: Y(i.o.y), turn: atan2(dy, dx), long: l, squash: ((i.o.squash ?? 1) * i.o.long * k) / l });
      }
    }
  }
}
// ---- twigs ---------------------------------------------------------------------------------------------------
interface Twig {
  leaf: Leaf;
  /** A leaf's length beside the twig's, how far apart they stand along it, and how many side twigs there are. */
  size: number;
  every: number;
  sides: number;
  /** How far side twigs and leaves stand off, radians. */
  open?: number;
  out?: number;
  pairs?: boolean;
  /** The leaf's own stalk, beside its length. */
  stalk?: number;
  /** How far everything hangs, 0 to 1. */
  hang?: number;
  long?: number;
  /** Several leaves from one place at the ends. */
  tuft?: number;
  /** How often its side twigs part again: 1 for a sprig in the hand, 2 for the end of a bough. */
  deep?: number;
  wood?: Tone;
  tone?: (r: Rng) => Tone;
  crook?: number;
  /** In place of one leaf: what is put there. */
  each?: (s: Sprig, x: number, y: number, turn: number, long: number, z: number, open: number) => void;
}
/** Walks a twig: calls at each step with where it is and which way it goes, and gives its points back. */
function walk(x: number, y: number, turn: number, long: number, bend: number, crook: number, r: Rng, steps: number, at?: (x: number, y: number, turn: number, t: number) => void): number[] {
  const p = [x, y];
  for (let q = 0; q < steps; q++) {
    turn += bend / steps + (r() - 0.5) * crook, (x += (COS(turn) * long) / steps), (y += (SIN(turn) * long) / steps), p.push(x, y);
    at?.(x, y, turn, (q + 1) / steps);
  }
  return p;
}
const turnTo = (turn: number, to: number, by: number): number => {
  let d = to - turn;
  d -= Math.round(d / TAU) * TAU;
  return turn + d * by;
};
function twig(s: Sprig, o: Twig): void {
  const { r } = s, { open = 0.85, out = 0.95, pairs = false, stalk = 0.12, hang = 0, tuft = 1, wood = WOOD, crook = 0.1, long = 1, deep = 1 } = o, drawn = s.manner === 'ink' || s.manner === 'flat', depth = drawn ? 1 : deep;
  // (the end of a bough is a crowd of small leaves: a pen or a brush says it with some of them, larger)
  const bold = deep < 2 || s.manner === 'real' ? 1 : drawn ? 1.55 : 1.2, every = (o.every * (depth > 1 ? 0.72 : 0.86) * bold) / Math.sqrt(s.few), sides = Math.max(2, Math.round((o.sides / (drawn ? bold : 1)) * Math.sqrt(s.few))), size = o.size * 1.14 * (drawn && bold > 1 ? 1.75 : bold) * Math.sqrt(s.big);
  // (and there is sky between its sprays, each of which is dim at its rim: from ten steps away that is what tells it from one great leaf)
  const gaps = depth > 1 ? noise2(r.int(0, 1e9)) : undefined;
  const one = (x: number, y: number, turn: number, k: number): void => {
    const full = gaps ? gaps(x * 5.2, y * 5.2) : 1;
    if (full < -0.2) return;
    const l = size * k * r.range(0.82, 1.1), way = hang ? turnTo(turn, -Q, hang * r.range(0.5, 1)) : turn, z = r(), px = x + COS(way) * l * stalk, py = y + SIN(way) * l * stalk;
    if (stalk > 0.04) s.line([x, y, px, py], Math.min(0.008, l * 0.05), Math.min(0.006, l * 0.04), 0.9 + z, wood, undefined, true);
    if (o.each) o.each(s, px, py, way, l, 1 + z, gaps ? smooth(-0.3, 0.35, full) : 1);
    else s.leaf(o.leaf, px, py, way, l, 1 + z, { tone: inDepth(o.tone ? o.tone(r) : hue(r), z, s.manner, gaps ? smooth(-0.3, 0.35, full) : 1), squash: r.range(0.55, 1), bow: r.range(-0.1, 0.1) });
  };
  const axis = (x: number, y: number, turn: number, len: number, level: number, bend: number): void => {
    const steps = Math.max(level > 1 ? 2 : 3, Math.round(len / every)), many = level >= depth ? 0 : level ? Math.max(1, Math.round((sides * len) / long * 0.8)) : sides, sideAt = Array.from({ length: many }, (_, q) => Math.max(1, Math.round((level || deep < 2 ? ((q + 0.6) / (many + 0.35)) * 0.86 : 0.17 + (0.72 * (q + 0.5)) / many) * steps)));
    let flip = r() < 0.5 ? 1 : -1, arm = flip;
    const p = walk(x, y, turn, len, bend, crook, r, steps, (ax, ay, a, t) => {
      const q = Math.round(t * steps), branch = sideAt.filter((v) => v === q).length;
      for (let w = 0; w < branch; w++) (arm = -arm), axis(ax, ay, a + arm * open * r.range(0.85, 1.15), len * lerp(0.66, 0.34, t) * r.range(0.88, 1.1), level + 1, -arm * 0.3 - hang * arm * 0.5);
      if (q >= steps) {
        for (let w = 0; w < tuft; w++) one(ax, ay, a + (w - (tuft - 1) / 2) * 0.75 + r.range(-0.12, 0.12), 1.05);
        return;
      }
      if (branch || (level < depth && t < (deep > 1 && !level ? 0.42 : 0.16))) return;
      if (pairs) one(ax, ay, a + out * r.range(0.85, 1.1), 0.78 + 0.22 * t), one(ax, ay, a - out * r.range(0.85, 1.1), 0.78 + 0.22 * t);
      else (flip = -flip), one(ax, ay, a + flip * out * r.range(0.8, 1.15), 0.8 + 0.2 * t);
    });
    s.line(p, [0.026, 0.014, 0.008][level] ?? 0.007, level ? 0.006 : 0.01, 0.5 - level * 0.1, wood);
  };
  axis(0, 0, Q + r.range(-0.04, 0.04), long, 0, r.range(-0.1, 0.1));
}
/** No two leaves of a tree are of one green. */
const hue = (r: Rng): Tone => {
  const a = r.range(-0.05, 0.05), l = r.range(0.93, 1.02);
  return [l * (1 + a), l, l * (0.97 - a * 1.4)];
};

/** Leaves far down in a spray are dim, and what light they have is blue; those on top are bright, and yellower. `open`: how far from the rim of its spray one is, 0 to 1. */
const inDepth = (c: Tone, z: number, manner: Manner, open = 1): Tone => { const k = (manner === 'real' || manner === 'painted' ? 0.48 + 0.66 * z : 0.84 + 0.18 * z) * (manner === 'real' ? lerp(0.58, 1.12, open) : manner === 'painted' ? lerp(0.76, 1.06, open) : 1); return [c[0] * k * (0.86 + 0.1 * z), c[1] * k, c[2] * k * ((manner === 'real' ? 1 : 1.1) - 0.16 * z)]; };

const LEAF: Record<string, Leaf> = {
  oak: { wide: 0.56, belly: 0.62, tip: 0.55, foot: 0.75, lobes: [4, 0.42], veins: 5, steep: 0.75 },
  beech: { wide: 0.62, belly: 0.48, tip: 0.95, foot: 0.7, veins: 7, steep: 0.7 },
  birch: { wide: 0.76, belly: 0.33, tip: 1.25, foot: 0.45, teeth: [9, 0.17], veins: 6, steep: 0.75 },
  lobe: { wide: 0.54, belly: 0.5, tip: 1, foot: 0.8, teeth: [3, 0.36], veins: 4, steep: 0.6 },
  leaflet: { wide: 0.38, belly: 0.45, tip: 1.05, foot: 0.7, teeth: [8, 0.12], veins: 6, steep: 0.7 },
  willow: { wide: 0.17, belly: 0.42, tip: 1.25, foot: 0.7, veins: 9, steep: 0.9 },
  poplar: { wide: 0.95, belly: 0.3, tip: 1.3, foot: 0.35, teeth: [8, 0.1], veins: 5, steep: 0.75 },
  olive: { wide: 0.22, belly: 0.5, tip: 0.7, foot: 0.6, veins: 0 },
  holly: { wide: 0.6, belly: 0.5, tip: 0.8, foot: 0.7, teeth: [4, 0.42], veins: 4, steep: 0.6, fold: 0.6 },
  hazel: { wide: 0.86, belly: 0.55, tip: 0.72, foot: 0.4, teeth: [11, 0.14], veins: 6, steep: 0.75, heart: 0.1 },
  round: { wide: 0.92, belly: 0.46, tip: 0.62, foot: 0.42, veins: 4, steep: 0.7 },
  small: { wide: 0.62, belly: 0.5, tip: 0.65, foot: 0.55, veins: 3, steep: 0.7 },
  pinna: { wide: 0.36, belly: 0.5, tip: 0.5, foot: 0.5, veins: 0 },
  fig: { wide: 0.6, belly: 0.46, tip: 0.72, foot: 0.45, veins: 6, steep: 0.6, fold: 0.4 },
  jungle: { wide: 0.44, belly: 0.52, tip: 0.95, foot: 0.7, veins: 8, steep: 0.5, fold: 0.45 },
  gum: { wide: 0.2, belly: 0.36, tip: 1.5, foot: 0.7, veins: 8, steep: 0.6 },
  petal: { wide: 0.86, belly: 0.62, tip: 0.5, foot: 0.8, veins: 0, along: 5, fold: 0.2 },
  ray: { wide: 0.27, belly: 0.62, tip: 0.45, foot: 0.4, along: 3, fold: 0.1 },
  sepal: { wide: 0.34, belly: 0.42, tip: 1, foot: 0.5, along: 3 },
  blade: { wide: 0.1, belly: 0.4, tip: 1.2, foot: 0.35, along: 3, fold: 0.5 },
  frond: { wide: 0.085, belly: 0.35, tip: 1.1, foot: 0.4, veins: 0, fold: 0.6 },
  fernleaf: { wide: 0.3, belly: 0.2, tip: 1.05, foot: 0.3, lobes: [10, 0.72], veins: 10, steep: 0.55 },
  feather: { wide: 0.46, belly: 0.3, tip: 0.8, foot: 0.4, teeth: [10, 0.52], veins: 0 },
  spray: { wide: 0.4, belly: 0.4, tip: 0.7, foot: 0.6, lobes: [8, 0.62], veins: 0 },
  scale: { wide: 0.62, belly: 0.35, tip: 1, foot: 0.4, along: 3, fold: 0.5 },
};
/** Lobes that spread from one place, as fingers do. */
const hand = (s: Sprig, x: number, y: number, turn: number, long: number, z: number, leaf: Leaf, fingers: readonly (readonly [number, number])[], tone: Tone): void => {
  const seed = s.r.int(0, 1e9), q = s.r.range(0.75, 1);
  // (lines round each finger and not round the whole: the great one goes last, and hides where they begin)
  for (const [e, [a, l]] of fingers.entries()) s.leaf(leaf, x, y, turn + a, long * l, z + e * 1e-5, { tone, seed: seed + e, squash: q, part: e < fingers.length - 1 && s.manner !== 'ink' });
};
const MAPLE = [[2.1, 0.45], [-2.1, 0.45], [0.98, 0.84], [-0.98, 0.84], [0, 1]] as const;
/** Leaflets in rows on both sides of a rib. */
function pinnate(s: Sprig, x: number, y: number, turn: number, long: number, z: number, o: { pairs: number; leaf: Leaf; size: number; out: number; rise?: (t: number) => number; from?: number; tone?: Tone; rib?: Tone; bend?: number; thick?: number; hang?: number }): void {
  const { r } = s, { rise = () => 1, from = 0.2, tone = WHITE, rib = [0.74, 0.76, 0.5], bend = r.range(-0.25, 0.25), thick = 0.016, hang = 0 } = o, steps = Math.max(3, Math.round(o.pairs * pow(s.few, s.manner === 'real' ? 1 : 0.8)));
  const size = o.size * pow(o.pairs / steps, 0.75);
  const p = walk(x, y, turn, long, bend, 0, r, steps, (ax, ay, a, t) => {
    if (t < from) return;
    const l = size * long * rise(t);
    for (const side of [1, -1]) {
      const way = a + side * o.out * lerp(1.08, 0.72, t) * r.range(0.94, 1.06), w = hang ? turnTo(way, -Q, hang * r.range(0.6, 1.1)) : way;
      s.leaf(o.leaf, ax, ay, w, l * r.range(0.92, 1.05), z + t * 0.02 + r() * 0.01, { tone: times(tone, r.range(0.86, 1)), bow: -side * 0.05, squash: r.range(0.8, 1) });
    }
    if (t >= 1) s.leaf(o.leaf, ax, ay, a, l * 1.05, z + 0.03, { tone: times(tone, 0.97) });
  });
  s.line(p, long * thick, long * thick * 0.4, z + 0.05, rib);
}
/** Needles along a twig, on both sides of it and towards the eye. */
function needles(s: Sprig, p: readonly number[], o: { every: number; long: number; wide: number; out: number; toward?: number; from?: number }, z: number): void {
  // (a twig is one of many: one is in the light and the next beneath it)
  const { r } = s, { toward = 0.35, from = 0 } = o, light = s.manner === 'real' ? r.range(0.6, 1.1) : r.range(0.84, 1.04);
  let left = 0;
  const parts = p.length / 2 - 1;
  for (let q = 0; q < parts; q++) {
    const x = p[q * 2], y = p[q * 2 + 1], dx = p[q * 2 + 2] - x, dy = p[q * 2 + 3] - y, l = Math.sqrt(dx * dx + dy * dy), a = atan2(dy, dx);
    for (; left < l; left += o.every / s.few) {
      const f = left / l, t = (q + f) / parts;
      if (t < from) continue;
      for (const side of [1, -1]) {
        const up = r() < toward ? r.range(0.35, 0.8) : 1, way = a + side * o.out * up * r.range(0.85, 1.15) * lerp(1, 0.6, smooth(0.85, 1, t)), long = o.long * lerp(1, 0.75, t) * (up < 1 ? 0.8 : 1) * r.range(0.85, 1.1), g = r.range(0.72, 1) * lerp(0.84, 1.06, t) * light, c: Tone = [g * 0.98, g, g * 0.94];
        s.line([x + dx * f, y + dy * f, x + dx * f + COS(way) * long, y + dy * f + SIN(way) * long], o.wide * Math.sqrt(s.big) / s.thick, (o.wide * 0.35) / s.thick, z + (up < 1 ? 0.3 : 0.1) + r() * 0.1, times(c, 0.78), c, true);
      }
    }
    left -= l;
  }
}
/** A spray of a tree that keeps its needles: a twig, side twigs in a plane, and needles on them all. A pen draws each twig as one feather. */
function conifer(s: Sprig, o: { sides: number; open: number; reach: number; needle: Parameters<typeof needles>[2]; droop?: number; taper?: number; /** Twigs on its side twigs, a side of each. */ again?: number }): void {
  const { r } = s, drawn = s.manner === 'ink' || s.manner === 'flat', sides = Math.max(4, Math.round(o.sides * (drawn ? 0.8 : s.manner === 'painted' ? 0.85 : 1))), main = walk(0, 0, Q, 1, r.range(-0.12, 0.12), 0.02, r, 24);
  const spray = (p: number[], z: number, w: number): void => {
    if (drawn) {
      const m = p.length, dx = p[m - 2] - p[0], dy = p[m - 1] - p[1], needle = o.needle.long * (o.again ? 1.9 : 1), l = Math.sqrt(dx * dx + dy * dy) + needle * 0.8;
      return s.leaf(LEAF.feather, p[0], p[1], atan2(dy, dx), l, z, { tone: times(WHITE, r.range(0.84, 1)), squash: Math.min(1, ((needle * 1.8) / l) * 2.2) });
    }
    s.line(p, w, w * 0.4, z, WOOD), needles(s, p, o.needle, z);
  };
  for (let q = 0; q < sides; q++) {
    const t = lerp(0.1, 0.93, (q + 0.5) / sides), side = q % 2 ? 1 : -1, e = Math.floor(t * 24), long = o.reach * lerp(1, 0.3, pow(Math.max(0, t - 0.1), o.taper ?? 1)) * r.range(0.9, 1.08), p = walk(main[e * 2], main[e * 2 + 1], Q + side * o.open * r.range(0.9, 1.1), long, -side * 0.35 + side * (o.droop ?? 0), 0.05, r, 8);
    // (what lies under is dim, and the young ends are the brightest)
    if (!drawn && o.again) for (let w = 0; w < o.again * 2; w++) {
      const f = (w + 1.2) / (o.again * 2 + 1), k = Math.min(7, Math.floor(f * 8)), way = atan2(p[k * 2 + 3] - p[k * 2 + 1], p[k * 2 + 2] - p[k * 2]), l = long * lerp(0.42, 0.16, f) * r.range(0.8, 1.15);
      if (l > o.needle.long) spray(walk(p[k * 2], p[k * 2 + 1], way + (w % 2 ? 1 : -1) * 0.72, l, 0, 0.05, r, 4), 0.9 + t + r() * 0.35, 0.007);
    }
    spray(p, 1 + t + r() * 0.2, 0.013);
  }
  if (drawn) s.leaf(LEAF.feather, main[24], main[25], Q, 0.55, 2.4, { squash: 0.62 }), s.line(main.slice(0, 28), 0.024, 0.014, 0.6, WOOD);
  else s.line(main, 0.026, 0.01, 2.05, WOOD), needles(s, main, { ...o.needle, from: 0.14 }, 2.1);
}
/** Bunches of needles that start from one place. */
function bunch(s: Sprig, x: number, y: number, turn: number, z: number, o: { many: number; long: number; wide: number; fan: number; tone?: Tone; /** How much shorter than the rest some are, 0 to 1: a brush that ends in points and not in a round rim. */ ragged?: number }): void {
  const { r } = s, many = Math.max(5, Math.round(o.many * s.few));
  for (let q = 0; q < many; q++) {
    const f = ((q + r.range(0.2, 0.8)) / many - 0.5) * 2, a = turn + f * o.fan, l = o.long * (1 - Math.abs(f) * 0.22) * r.range(0.82 - (o.ragged ?? 0), 1.06), k = r.range(0.72, 1), c = times(o.tone ?? [0.98, 1, 0.93], k), b = f * 0.12 * l;
    s.line([x, y, x + COS(a) * l * 0.5 - SIN(a) * b, y + SIN(a) * l * 0.5 + COS(a) * b, x + COS(a) * l, y + SIN(a) * l], (o.wide * 1.25 * s.big) / s.thick, (o.wide * 0.5) / s.thick, z + k * 0.4, times(c, 0.75), c, s.manner !== 'ink');
  }
}
/** A twig whose ends and joints carry bunches. */
function bunches(s: Sprig, o: { sides: number; open: number; reach: number; along: number; one: Parameters<typeof bunch>[5]; out?: number }): void {
  const { r } = s, sides = Math.max(2, Math.round(o.sides * (s.manner === 'real' ? 1 : 0.8)));
  const tuft = (x: number, y: number, t: number, z: number, one: typeof o.one): void => { const d = r(); bunch(s, x, y, t, z + d * 0.7, { ...one, tone: times([0.96, 1, 0.94], s.manner === 'real' ? lerp(0.55, 1.12, d) : lerp(0.82, 1.04, d)) }); };
  const arm = (x: number, y: number, a: number, long: number, w: number, z: number): void => {
    const n = Math.max(1, Math.round((long / o.along) * (s.manner === 'real' ? 1 : 0.72)));
    let side = 1;
    s.line(walk(x, y, a, long, r.range(-0.2, 0.2), 0.06, r, n * 2, (ax, ay, t, f) => {
      const q = Math.round(f * n * 2);
      if (q === n * 2) tuft(ax, ay, t, z + 0.6, o.one);
      else if (q % 2 && (f > 0.25 || w < 0.02)) (side = -side), tuft(ax, ay, t + side * (o.out ?? 0.9), z + 0.3 * f, { ...o.one, long: o.one.long * 0.85, fan: o.one.fan * 0.8 });
    }), w, w * 0.45, z, WOOD);
  };
  arm(0, 0, Q, 1, 0.03, 0.5);
  for (let q = 0; q < sides; q++) {
    const t = lerp(0.2, 0.75, (q + 0.5) / sides), side = q % 2 ? 1 : -1;
    arm(0, t, Q + side * o.open * r.range(0.85, 1.12), o.reach * lerp(1, 0.6, t), 0.018, 0.3 + r() * 0.3);
  }
}

// ---- blades ---------------------------------------------------------------------------------------------------
interface Tuft {
  many: number;
  wide: number;
  /** How far the outermost lean, radians, and how much each bends over. */
  lean: number;
  bend: number;
  least?: number;
  foot?: number;
  tone?: Tone;
  tip?: Tone;
}
/** Blades from one foot, the outer ones shorter and bent farther over. Gives back where each ends and which way it points. */
function blades(s: Sprig, o: Tuft): { x: number; y: number; turn: number; z: number }[] {
  const { r } = s, many = Math.max(4, Math.round(o.many * s.few)), { least = 0.5, foot = 0.09, tone = [0.62, 0.64, 0.56], tip = WHITE } = o, out: { x: number; y: number; turn: number; z: number }[] = [];
  for (let q = 0; q < many; q++) {
    const f = many > 1 ? ((q + 0.5) / many - 0.5) * 2 + r.range(-0.12, 0.12) : 0, a = Q - f * o.lean, long = lerp(1, least, Math.abs(f)) * r.range(0.76, 1.04), x = f * foot * r.range(0.4, 1), z = r(), k = 0.78 + 0.22 * z, w = o.wide * s.big * 1.1 * r.range(0.8, 1.15);
    let last: [number, number] = [x, 0], turn = a;
    const p = walk(x, 0, a, long, -Math.sign(f || 1) * o.bend * (0.35 + Math.abs(f)) * r.range(0.6, 1.3), 0, r, 9, (px, py, t) => ((last = [px, py]), (turn = t)));
    s.line(p, w / s.thick, 0, z, times(tone, k), times(tip, k), false, 'blade'), out.push({ x: last[0], y: last[1], turn, z });
  }
  return out;
}
/** An ear: grains in two rows with a beard, or a loose one that hangs. */
function ear(s: Sprig, x: number, y: number, turn: number, long: number, z: number, o: { grain: number; beard: number; tone?: Tone }): void {
  const { r } = s, tone = o.tone ?? WHITE, many = Math.max(4, Math.round((long / o.grain) * 1.5 * (s.manner === 'real' ? 1 : 0.7))), size = o.grain * (s.manner === 'real' ? 1 : 1.35);
  for (let q = 0; q < many; q++) {
    const t = q / many, side = q % 2 ? 1 : -1, px = x + COS(turn) * long * t, py = y + SIN(turn) * long * t, a = turn + side * 0.42, k = r.range(0.84, 1);
    if (o.beard) s.line([px, py, px + COS(turn + side * 0.3) * o.beard, py + SIN(turn + side * 0.3) * o.beard], 0.006 / s.thick, 0.003 / s.thick, z + t * 0.1, times(tone, 0.9), times(tone, 0.98), true);
    s.leaf(LEAF.small, px, py, a, size * lerp(1.7, 1.25, t), z + 0.1 + t * 0.1, { tone: times(tone, k), squash: 0.85 });
  }
}

// ---- flowers ---------------------------------------------------------------------------------------------------
/** Petals round an eye, seen a little from the side: `tilt` 1 straight on, less leaning back. */
function head(s: Sprig, x: number, y: number, size: number, z: number, o: { petals: number; leaf: Leaf; eye: number; eyeTone?: Tone; tilt?: number; tone?: Tone; rows?: number }): void {
  const { r } = s, { tilt = 0.85, rows = 1, tone = WHITE, eyeTone = YOLK } = o, many = Math.max(4, Math.round(o.petals * (s.manner === 'real' ? 1 : s.manner === 'painted' ? 0.85 : 0.7))), fat = o.petals / many, first = r() * TAU;
  for (let w = 0; w < rows; w++) for (let q = 0; q < many; q++) {
    const a = first + ((q + w * 0.5) / many) * TAU, dx = COS(a), dy = SIN(a) * tilt, l = size * (1 - w * 0.22) * Math.sqrt(dx * dx + dy * dy) * r.range(0.94, 1.05);
    s.leaf(o.leaf, x + dx * size * o.eye * 0.4, y + dy * size * o.eye * 0.4, atan2(dy, dx), l, z + w * 0.02 + (q % 2) * 0.004, { petal: true, tone: times(tone, r.range(0.9, 1) * (dy < 0 ? 1 : 0.95)), squash: fat, bow: r.range(-0.05, 0.05) });
  }
  if (o.eye) s.ball(x, y, size * o.eye, z + 0.05, eyeTone, tilt, 0, 0.35);
}
/** Stalks from one foot, each with a head, and leaves low down. */
function posy(s: Sprig, o: { heads: number; lean: number; from?: number; head: (x: number, y: number, turn: number, z: number, k: number) => void; leaf?: Leaf; leaves?: number; leafSize?: number; leafTone?: Tone; stalk?: number; up?: number }): void {
  const { r } = s, many = Math.max(1, Math.round(o.heads * (s.manner === 'real' ? 1 : s.manner === 'painted' ? 0.8 : 0.62))), { from = 0.62, stalk = 0.012, leafTone = GREEN, leafSize = 0.3, up = 0.5 } = o;
  for (let q = 0; q < many; q++) {
    const f = many > 1 ? (q / (many - 1) - 0.5) * 2 : 0, a = Q - f * o.lean, long = lerp(1, from, Math.abs(f) * 0.6 + r() * 0.4), z = 1 + r() * 0.8;
    let e: [number, number, number] = [0, 0, Q];
    s.line(walk(f * 0.03, 0, a, long, f * 0.28, 0.02, r, 8, (x, y, t) => (e = [x, y, t])), stalk, stalk * 0.75, 0.3 + z * 0.1, times(GREEN, 0.95), GREEN), o.head(e[0], e[1], e[2], z, 1 - Math.abs(f) * 0.12);
  }
  const n = Math.round((o.leaves ?? 0) * Math.sqrt(s.few));
  for (let q = 0; q < n; q++) {
    const f = ((q + 0.5) / n - 0.5) * 2, high = r() * up * (1 - Math.abs(f) * 0.6);
    s.leaf(o.leaf ?? LEAF.sepal, f * high * o.lean * 0.7, high, Q - f * 1.25 + r.range(-0.2, 0.2), leafSize * Math.sqrt(s.big) * r.range(0.75, 1.1), 0.5 + r() * 0.3, { tone: times(leafTone, r.range(0.8, 1.05)), bow: f * 0.12 });
  }
}
/** Flowers up a stalk, thick below and small above, the last of them still green. */
function spike(s: Sprig, x: number, y: number, turn: number, long: number, z: number, o: { rows: number; size: number; leaf: Leaf }): void {
  const { r } = s, rows = Math.max(5, Math.round(o.rows * (s.manner === 'real' ? 1 : s.manner === 'painted' ? 0.8 : 0.62))), size = o.size * pow(o.rows / rows, 0.8);
  s.line([x, y, x + COS(turn) * long, y + SIN(turn) * long], 0.014, 0.006, z - 0.05, GREEN);
  for (let q = 0; q < rows; q++) for (const side of [1, 0, -1]) {
    const t = q / rows, px = x + COS(turn) * long * t, py = y + SIN(turn) * long * t, white = times(WHITE, r.range(0.88, 1) * lerp(1, 0.86, t)), tone = t > 0.82 ? between(white, YOUNG, 0.4) : white, l = size * lerp(1, 0.32, pow(t, 1.2)) * (side ? 1 : 0.8);
    if (side) s.leaf(o.leaf, px, py, turn - side * lerp(1.45, 0.7, t), l, z + t * 0.3, { petal: true, tone, squash: 0.9 });
    else s.leaf(o.leaf, px, py - l * 0.3, turn + r.range(-0.3, 0.3), l, z + 0.2 + t * 0.3, { petal: true, tone });
  }
}

// ---- every one of them -------------------------------------------------------------------------------------------
type Maker = (s: Sprig, card: Card) => void;
const of = (o: Twig, fit: { most?: number } = {}): Maker => (s, card) => (twig(s, o), s.put(card, fit));
const MAKERS: Record<string, Maker> = {
  oak: of({ leaf: LEAF.oak, size: 0.115, every: 0.05, sides: 7, deep: 2, tuft: 4, open: 0.8, stalk: 0.05, crook: 0.2 }),
  beech: of({ leaf: LEAF.beech, size: 0.092, every: 0.034, sides: 8, deep: 2, open: 0.8, crook: 0.14 }),
  birch: of({ leaf: LEAF.birch, size: 0.108, every: 0.046, sides: 8, deep: 2, open: 0.66, stalk: 0.35, hang: 0.3 }),
  maple: of({ leaf: LEAF.lobe, size: 0.115, every: 0.1, sides: 6, deep: 2, pairs: true, open: 0.8, out: 1, stalk: 0.5, each: (s, x, y, t, l, z, open) => hand(s, x, y, t, l, z, LEAF.lobe, MAPLE, inDepth(hue(s.r), z - 1, s.manner, open)) }),
  ash: of({ leaf: LEAF.leaflet, size: 0.27, every: 0.105, sides: 4, deep: 2, pairs: true, open: 0.75, out: 0.85, stalk: 0.04, each: (s, x, y, t, l, z, open) => pinnate(s, x, y, t, l, z, { pairs: 5, leaf: LEAF.leaflet, size: 0.36, out: 1.05, tone: inDepth(hue(s.r), z - 1, s.manner, open) }) }),
  willow: of({ leaf: { ...LEAF.willow, wide: 0.2 }, size: 0.16, every: 0.034, sides: 11, open: 0.42, out: 0.4, stalk: 0.05 }, { most: 1.9 }),
  poplar: of({ leaf: LEAF.poplar, size: 0.08, every: 0.036, sides: 8, deep: 2, open: 0.55, out: 1, stalk: 0.42 }),
  olive: of({ leaf: LEAF.olive, size: 0.13, every: 0.037, sides: 6, deep: 2, pairs: true, open: 0.6, out: 0.8, stalk: 0.05, tone: (r) => (r() < 0.32 ? [1, 1.03, 1.04] : [0.82, 0.85, 0.8]) }),
  holly: of({ leaf: LEAF.holly, size: 0.26, every: 0.095, sides: 5, open: 0.8, out: 1, stalk: 0.08 }),
  hazel: of({ leaf: LEAF.hazel, size: 0.12, every: 0.054, sides: 7, deep: 2, open: 0.8, out: 1, stalk: 0.12, crook: 0.16 }),
  round: of({ leaf: LEAF.round, size: 0.095, every: 0.042, sides: 7, deep: 2, open: 0.75, out: 1, stalk: 0.25 }),
  small: of({ leaf: LEAF.small, size: 0.125, every: 0.048, sides: 9, open: 0.8, out: 0.95, stalk: 0.08, crook: 0.14 }),
  acacia: of({ leaf: LEAF.pinna, size: 0.19, every: 0.066, sides: 6, deep: 2, open: 0.75, out: 1, stalk: 0.04, crook: 0.22, each: (s, x, y, t, l, z, open) => pinnate(s, x, y, t, l, z, { pairs: 9, leaf: LEAF.pinna, size: 0.26, out: 1.25, from: 0.1, tone: inDepth(hue(s.r), z - 1, s.manner, open), thick: 0.022 }) }),
  fig: of({ leaf: LEAF.fig, size: 0.165, every: 0.085, sides: 5, deep: 2, tuft: 3, open: 0.8, out: 1, stalk: 0.18 }),
  jungle: of({ leaf: LEAF.jungle, size: 0.2, every: 0.075, sides: 5, deep: 2, tuft: 4, open: 0.75, out: 0.95, stalk: 0.08 }),
  eucalyptus: of({ leaf: LEAF.gum, size: 0.155, every: 0.035, sides: 7, deep: 2, open: 0.75, out: 0.8, stalk: 0.12, hang: 0.78, wood: [0.78, 0.6, 0.48] }),
  blossom(s, card) {
    twig(s, { leaf: LEAF.small, size: 0.095, every: 0.06, sides: 7, deep: 2, open: 0.75, out: 0.9, stalk: 0.1, tone: (r) => times(YOUNG, r.range(0.85, 1.1)) });
    const { r } = s, at = s.items.flatMap((i) => (i.is === 'line' && i.p.length > 6 ? Array.from({ length: i.p.length / 2 - 1 }, (_, q) => [i.p[q * 2 + 2], i.p[q * 2 + 3]]) : []));
    for (const [x, y] of at) for (let w = 0, m = s.manner === 'real' ? 2 : 1; w < m; w++) if (y > 0.12 && r() < 0.8) head(s, x + r.range(-0.035, 0.035), y + r.range(-0.03, 0.035), 0.036 * Math.sqrt(s.big) * r.range(0.8, 1.15), 2 + r(), { petals: 5, leaf: LEAF.petal, eye: 0.22, eyeTone: [0.96, 0.8, 0.5], tilt: r.range(0.6, 1) });
    s.put(card);
  },
  ginkgo: of({ leaf: LEAF.round, size: 0.105, every: 0.075, sides: 6, deep: 2, tuft: 3, open: 0.85, out: 1, stalk: 0.4, each: (s, x, y, t, l, z, open) => {
    // a fan: the veins all start at its stalk
    const tone = inDepth(hue(s.r), z - 1, s.manner, open), seed = s.r.int(0, 1e9), n = 7;
    for (let q = 0; q < n; q++) {
      const f = Math.abs(q - (n - 1) / 2) / ((n - 1) / 2), side = q % 2 ? 1 : -1, a = side * (Math.floor((n - q) / 2) / ((n - 1) / 2)) * 0.82;
      s.leaf({ ...FAN }, x, y, t + a, l * (Math.abs(a) < 0.1 ? 0.9 : 1.02 - 0.08 * f), z + q * 1e-5, { tone, seed, part: q < n - 1, squash: 1 });
    }
  } }),

  spruce: (s, card) => (conifer(s, { sides: 16, open: 0.9, reach: 0.64, needle: { every: 0.0105, long: 0.036, wide: 0.0076, out: 0.8 }, taper: 0.85, again: 3 }), s.put(card)),
  fir: (s, card) => (conifer(s, { sides: 13, open: 1.05, reach: 0.6, needle: { every: 0.0102, long: 0.042, wide: 0.0082, out: 1.15, toward: 0.15 }, taper: 0.8, again: 3 }), s.put(card)),
  yew: (s, card) => (conifer(s, { sides: 11, open: 0.85, reach: 0.62, needle: { every: 0.0135, long: 0.052, wide: 0.0105, out: 1.1, toward: 0.1 }, taper: 0.7, droop: 0.1, again: 3 }), s.put(card)),
  pine: (s, card) => (bunches(s, { sides: 9, open: 0.85, reach: 0.6, along: 0.12, one: { many: 23, long: 0.215, wide: 0.0104, fan: 1.75, ragged: 0.3 }, out: 1.1 }), s.put(card)),
  larch: (s, card) => (bunches(s, { sides: 10, open: 0.9, reach: 0.64, along: 0.068, one: { many: 21, long: 0.1, wide: 0.0092, fan: 1.35 }, out: 1.45 }), s.put(card)),
  cedar: (s, card) => (bunches(s, { sides: 12, open: 1.02, reach: 0.62, along: 0.058, one: { many: 18, long: 0.082, wide: 0.0102, fan: 1.4 }, out: 1.4 }), s.put(card)),
  cypress(s, card) {
    // cords of scales that part and part again, all in one plane
    const { r } = s, drawn = s.manner === 'ink' || s.manner === 'flat';
    const cord = (x: number, y: number, a: number, long: number, level: number, z: number): void => {
      const n = Math.max(3, Math.round((long / (level > 1 ? 0.021 : 0.044)) * (drawn ? 0.66 : s.manner === 'painted' ? 0.7 : 1)));
      let side = r() < 0.5 ? 1 : -1;
      const p = walk(x, y, a, long, r.range(-0.25, 0.25), 0.05, r, n, (ax, ay, t, f) => {
        side = -side;
        if (level < (drawn ? 1 : 2) && f > 0.08 && f < 0.96) cord(ax, ay, t + side * r.range(0.55, 0.85), long * lerp(level ? 0.42 : 0.56, 0.2, f), level + 1, z + 0.1 + r() * 0.3);
        else if (!drawn) for (const w of [1, -1]) s.leaf(LEAF.scale, ax - COS(t) * 0.012, ay - SIN(t) * 0.012, t + w * 0.36, 0.034 * Math.sqrt(s.big), z + 0.2 + f * 0.1, { tone: times([0.98, 1, 0.92], r.range(0.8, 1)), part: w > 0 });
      });
      if (drawn && level) s.leaf(LEAF.spray, x, y, atan2(p[p.length - 1] - y, p[p.length - 2] - x), long * 1.1, z + r() * 0.2, { tone: times(WHITE, r.range(0.8, 1)), squash: 0.9 });
      else if (drawn) s.line(p, 0.024, 0.01, 0.5, WOOD), s.leaf(LEAF.spray, p[p.length - 6], p[p.length - 5], a, 0.4, 2, {});
      else s.line(p, level ? 0.018 : 0.026, 0.013, z, level ? [0.74, 0.78, 0.64] : WOOD, [0.9, 0.94, 0.84]);
    };
    cord(0, 0, Q, 1, 0, 1), s.put(card);
  },
  araucaria(s, card) {
    // ropes thick with scales like little knives
    const { r } = s, rope = (x: number, y: number, a: number, long: number, z: number, w: number): void => {
      const n = Math.max(5, Math.round((long / 0.026) * s.few));
      s.line(walk(x, y, a, long, r.range(-0.3, 0.3), 0.02, r, n, (ax, ay, t, f) => {
        for (const side of [1, 0, -1]) s.leaf(LEAF.scale, ax, ay, t + side * r.range(0.6, 0.85), w * lerp(1, 0.6, f * f * f) * Math.sqrt(s.big), z + (side ? 0 : 0.02) + f * 0.4, { tone: times([0.97, 1, 0.9], (side ? 0.84 : 0.98) * r.range(0.88, 1.02)) });
      }), 0.02, 0.012, z - 0.1, WOOD);
    };
    for (let q = 0, m = s.manner === 'real' ? 6 : 5; q < m; q++) rope(0, 0.12 + q * 0.12, Q + (q % 2 ? 1 : -1) * r.range(0.72, 0.95), lerp(0.66, 0.36, q / m), 1 + r() * 0.4, 0.095);
    rope(0, 0.04, Q, 0.96, 1.6, 0.1), s.put(card);
  },
  heather(s, card) {
    const { r } = s, stems = Math.max(4, Math.round(9 * Math.sqrt(s.few)));
    for (let q = 0; q < stems; q++) {
      const f = ((q + 0.5) / stems - 0.5) * 2, long = lerp(1, 0.72, Math.abs(f)) * r.range(0.85, 1), n = Math.max(12, Math.round(40 * s.few)), z = 1 + r() * 0.6;
      s.line(walk(f * 0.03, 0, Q - f * 0.62, long, f * 0.3, 0.05, r, n, (x, y, a, t) => {
        if (t < 0.12) return;
        const bloom = t > 0.42 && t < 0.96;
        for (const side of [1, -1]) {
          if (bloom) s.ball(x - SIN(a) * side * r.range(0.008, 0.026), y + COS(a) * side * r.range(0.008, 0.026) - r.range(0, 0.014), 0.0175 * Math.sqrt(s.big) * lerp(1, 0.66, t) * r.range(0.8, 1.15), z + 0.1 + r() * 0.1, times([1, 0.98, 1], r.range(0.84, 1)), 1.25, a + side * 0.7);
          if (!bloom || r() < 0.4) s.leaf(LEAF.scale, x, y, a + side * 0.75, 0.042 * Math.sqrt(s.big), z + r() * 0.1, { tone: times([0.72, 0.8, 0.58], r.range(0.85, 1.1)) });
        }
      }), 0.013, 0.007, z - 0.2, WOOD, [0.68, 0.62, 0.46]);
    }
    s.put(card);
  },
  gorse(s, card) {
    // more thorn than leaf
    const { r } = s;
    twig(s, { leaf: LEAF.scale, size: 0.115, every: 0.037, sides: 11, open: 0.78, out: 0.9, stalk: 0.02, crook: 0.14, wood: [0.72, 0.74, 0.54], each: (q, x, y, t, l, z) => {
      for (let w = 0; w < 5; w++) {
        const a = t + (w - 2) * 0.5 + r.range(-0.12, 0.12), k = r.range(0.76, 1);
        q.line([x, y, x + COS(a) * l, y + SIN(a) * l], 0.0125 / q.thick * Math.sqrt(q.big), 0.003 / q.thick, z + r() * 0.1, times([0.94, 1, 0.84], k * 0.85), times([1, 1, 0.92], k), true);
      }
    } });
    s.put(card);
  },
  broom(s, card) {
    const { r } = s, many = Math.max(6, Math.round(17 * Math.sqrt(s.few)));
    for (let q = 0; q < many; q++) {
      const f = ((q + 0.5) / many - 0.5) * 2, k = r.range(0.76, 1), z = r();
      s.line(walk(f * 0.04, 0, Q - f * 0.55, lerp(1, 0.78, Math.abs(f)) * r.range(0.8, 1.02), f * 0.45, 0.02, r, 14, (x, y, a, t) => {
        if (t < 0.2 || r() < 0.25) return;
        const side = r() < 0.5 ? 1 : -1;
        s.leaf(LEAF.small, x, y, a + side * 0.7, 0.058 * Math.sqrt(s.big) * r.range(0.7, 1.1), 1 + z + r() * 0.2, { tone: times(hue(r), k) });
      }), 0.016, 0.006, 0.8 + z, times([0.82, 0.88, 0.68], k), times(WHITE, k));
    }
    s.put(card);
  },
  sage: of({ leaf: { wide: 0.34, belly: 0.5, tip: 0.6, foot: 0.7, veins: 5, steep: 0.7 }, size: 0.2, every: 0.07, sides: 5, pairs: true, open: 0.6, out: 0.8, stalk: 0.08, tone: (r) => times([0.98, 1, 1], r.range(0.88, 1.02)) }),
  lavender(s, card) {
    const { r } = s, stems = Math.max(4, Math.round(10 * Math.sqrt(s.few)));
    for (let q = 0; q < stems; q++) {
      const f = ((q + 0.5) / stems - 0.5) * 2, z = 1 + r();
      let e: [number, number, number] = [0, 0, Q];
      s.line(walk(f * 0.05, 0, Q - f * 0.5, lerp(0.74, 0.56, Math.abs(f)) * r.range(0.85, 1.06), f * 0.12, 0.02, r, 6, (x, y, a) => (e = [x, y, a])), 0.011, 0.008, z - 0.6, GREEN, times(GREEN, 1.1));
      const n = Math.max(4, Math.round(9 * Math.sqrt(s.few))), long = 0.3;
      for (let w = 0; w < n; w++) for (const side of [1, -1, 0]) {
        const t = w / n, x = e[0] + COS(e[2]) * long * t, y = e[1] + SIN(e[2]) * long * t, k = lerp(0.066, 0.036, t) * (s.manner === 'real' ? 1 : 1.35);
        s.leaf(LEAF.small, x, y, e[2] + side * 0.75, k, z + t * 0.2 + (side ? 0 : 0.03), { petal: true, tone: times([0.98, 0.97, 1], r.range(0.8, 1)) });
      }
    }
    for (let q = 0, n = Math.round(16 * Math.sqrt(s.few)); q < n; q++) s.leaf(LEAF.olive, r.range(-0.1, 0.1), r() * 0.14, Q + r.range(-1.15, 1.15), 0.24 * r.range(0.7, 1.1), 0.2 + r() * 0.5, { tone: times([0.62, 0.72, 0.56], r.range(0.8, 1.1)) });
    s.put(card);
  },
  bare(s, card) {
    const { r } = s, limb = (x: number, y: number, a: number, long: number, w: number, level: number): void => {
      const n = level > 1 ? 5 : 9;
      let side = r() < 0.5 ? 1 : -1;
      s.line(walk(x, y, a, long, r.range(-0.3, 0.3), 0.22, r, n, (ax, ay, t, f) => {
        if (level < (s.manner === 'flat' ? 2 : 3) && f > 0.15 && f < 0.95 && r() < 0.86) (side = -side), limb(ax, ay, t + side * r.range(0.45, 0.85), long * lerp(0.62, 0.36, f) * r.range(0.8, 1.1), w * lerp(0.62, 0.42, f), level + 1);
      }), Math.max(w, 0.008), Math.max(w * 0.34, 0.0055), 1 - level * 0.2 + r() * 0.1, times(WHITE, r.range(0.8, 0.98)));
    };
    limb(0, 0, Q, 1, 0.04, 0), s.put(card);
  },

  palm: (s, card) => (feathered(s, { pairs: 34, size: 0.4, out: 0.95, hang: 0.16, leaf: LEAF.frond, thick: 0.022 }), s.put(card, { most: 1.4 })),
  datepalm: (s, card) => (feathered(s, { pairs: 40, size: 0.29, out: 0.72, hang: 0, leaf: LEAF.frond, thick: 0.03 }), s.put(card, { most: 1.7 })),
  cycad: (s, card) => (feathered(s, { pairs: 32, size: 0.27, out: 1.15, hang: 0, leaf: { ...LEAF.frond, wide: 0.12, tip: 0.9 }, thick: 0.024 }), s.put(card, { most: 1.7 })),
  fern: (s, card) => (feathered(s, { pairs: 21, size: 0.36, out: 1.18, hang: 0, leaf: LEAF.fernleaf, thick: 0.014, low: true }), s.put(card, { most: 1.3 })),
  treefern: (s, card) => (feathered(s, { pairs: 24, size: 0.38, out: 1.1, hang: 0.08, leaf: { ...LEAF.fernleaf, wide: 0.24, lobes: [14, 0.72], veins: 14 }, thick: 0.02 }), s.put(card, { most: 1.3 })),
  bracken(s, card) {
    // three times divided: fronds on a frond
    const { r } = s, pairs = s.manner === 'real' ? 7 : 5;
    const p = walk(0, 0, Q, 1, r.range(-0.1, 0.1), 0, r, pairs + 2, (x, y, a, t) => {
      if (t < 0.22) return;
      const l = 0.56 * lerp(1, 0.2, (t - 0.22) / 0.78);
      for (const side of [1, -1]) pinnate(s, x, y, a + side * lerp(1.2, 0.8, t), l, 1 + t * 0.3 + r() * 0.1, { pairs: 9, leaf: LEAF.fernleaf, size: 0.38, out: 1.2, from: 0.1, rise: (q) => 1.1 - q * 0.8, tone: times(hue(r), r.range(0.86, 1)), bend: -side * 0.2 });
      if (t >= 1) s.leaf(LEAF.fernleaf, x, y, a, 0.14, 1.6);
    });
    s.line(p, 0.024, 0.008, 1.5, [0.78, 0.74, 0.5]), s.put(card);
  },
  banana(s, card) {
    // a great leaf that the wind has torn along its veins
    const { r } = s, bow = 0.045, n = s.manner === 'real' ? 15 : s.manner === 'painted' ? 11 : 8, tears = Array.from({ length: n * 2 }, () => [r() < 0.4 ? r.range(0.3, 0.75) : 1, r.range(0.94, 1.03), r.range(-0.05, 0.05)]), veins = s.manner === 'real' ? 58 : 0, seen = clamp(card.n / 160);
    card.shape(0.02, 0.05, 0.98, 1, (x, y, put) => {
      const t = (y - 0.06) / 0.925, mid = 0.5 + bow * 4 * t * (1 - t), v = x - mid, w = 0.335 * Math.sqrt(clamp(1 - (2 * t - 1) * (2 * t - 1))) * (0.92 + 0.16 * (1 - t)), f = (t - Math.abs(v) * 0.55) * n, q = Math.floor(f), c = f - q, side = v > 0 ? 1 : 0, tear = tears[(((q % n) + n) % n) * 2 + side], off = Math.abs(v) / Math.max(w, 1e-6);
      const vein = (t - Math.abs(v) * 0.55) * veins, line = vein - Math.floor(vein), rib = clamp(1.2 - Math.abs(v) / (0.012 * (1.2 - t)));
      const lightness = (0.82 + 0.12 * t + tear[2] + (side ? 0.02 : -0.05)) * (1 + (veins ? (line - 0.5) * 0.11 * seen : 0)) * (s.manner === 'painted' ? 0.94 + 0.12 * Math.abs(c - 0.5) : 1);
      put.tone = rib > 0 ? between([lightness, lightness, lightness * 0.93], [1, 1, 0.86], rib) : [lightness, lightness, lightness * 0.93], (put.nx = clamp(v * 1.7 + (side ? -0.3 : 0.3), -0.7, 0.7)), (put.ny = (0.4 - t) * 0.35 + tear[2] * 3);
      const gap = off > tear[0] ? Math.min(c, 1 - c) / n - 0.0085 * smooth(tear[0], 1, off) * 1.6 : 1;
      return Math.min((w * tear[1] - Math.abs(v)) * 0.8, gap, 0.985 - y, y - 0.055);
    });
    card.ribbon([0.5, 0, 0.5, 0.05, 0.5 + bow * 0.4, 0.14], () => 0.034 * (s.manner === 'flat' ? 1.4 : 1), () => [0.92, 0.95, 0.76]);
  },
  elephantear(s, card) {
    const { manner } = s, veins = 7, seed = s.r.range(0, 6), joint = 0.3;
    card.shape(0, 0, 1, 1, (x, y, put) => {
      const u = x - 0.5, m = Math.abs(u), t = (y - 0.035) / 0.95, wave = 0.007 * SIN(t * 26 + seed + (u > 0 ? 1.7 : 0));
      // a long heart: a point above, and two round lobes that hang behind the stalk
      const top = t > 0.27 ? 0.477 * pow(clamp(1 - sq((t - 0.27) / 0.735)), 0.5 + 0.55 * smooth(0.27, 0.95, t)) - m : -1, lx = (m - 0.225) / 0.252, ly = (t - 0.27) / 0.262, low = t > 0.27 ? -1 : (1 - Math.sqrt(lx * lx + ly * ly)) * 0.24, cleft = t < joint ? m - (joint - t) * 0.17 - 0.004 : 1;
      const a = t > joint ? (t - joint) * 1.1 - m * 0.55 : -1, f = a * veins * 1.45, c = Math.abs(f - Math.round(f)), rib = clamp(1.3 - m / 0.0085) * smooth(joint - 0.02, joint, t), side = a > 0 && f > 0.4 ? clamp(1.2 - (c / veins) * 105) : 0, far = Math.abs(m * 0.78 - (joint - t) - 0.01), back = t < joint + 0.04 ? clamp(1.2 - far / 0.0055) * smooth(0.42, 0.3, m) : 0, vein = Math.max(rib, side * 0.8, back * 0.75);
      const k = (0.84 + 0.12 * t + (u > 0 ? 0.02 : -0.05)) * (1 - 0.05 * COS(f * TAU) * (a > 0 ? 1 : 0)), flat = u > 0 ? 1 : manner === 'ink' ? 0.82 : 0.9;
      put.tone = manner === 'ink' ? (vein > 0.6 ? INK : [flat, flat, flat]) : manner === 'flat' ? [flat, flat, flat] : between([k, k, k * 0.94], [1, 1, 0.88], vein * 0.8), (put.nx = clamp(u * 1.5 - (u > 0 ? 0.25 : -0.25), -0.7, 0.7)), (put.ny = (0.45 - t) * 0.5);
      return Math.min(Math.max(top * 0.8, low) + wave, cleft);
    });
    card.ribbon([0.5, 0, 0.5, 0.33], (t) => lerp(0.03, 0.018, t), () => [0.9, 0.95, 0.78]);
  },
  bamboo: of({ leaf: { wide: 0.17, belly: 0.3, tip: 1.3, foot: 0.45, along: 5, fold: 0.3 }, size: 0.42, every: 0.12, sides: 5, tuft: 3, open: 0.6, out: 0.6, stalk: 0.03, hang: 0.22, wood: [0.84, 0.86, 0.6] }),

  grass: (s, card) => (blades(s, { many: 42, wide: 0.034, lean: 0.62, bend: 0.75, foot: 0.13 }), s.put(card, { most: 1.6 })),
  drygrass(s, card) {
    for (const e of blades(s, { many: 46, wide: 0.026, lean: 0.72, bend: 0.85, foot: 0.12, tone: [0.7, 0.64, 0.54], tip: [1, 0.98, 0.92] })) if (e.z > 0.72) ear(s, e.x, e.y, e.turn, 0.12, 2, { grain: 0.02, beard: 0, tone: [0.98, 0.92, 0.82] });
    s.put(card, { most: 1.6 });
  },
  sedge: (s, card) => (blades(s, { many: 52, wide: 0.028, lean: 0.78, bend: 0.85, foot: 0.08, least: 0.75 }), s.put(card, { most: 1.6 })),
  reed(s, card) {
    const { r } = s, stems = 2 * Math.round(4 * Math.sqrt(s.few)) + 1;
    for (let q = 0; q < stems; q++) {
      const f = ((q + 0.5) / stems - 0.5) * 2, long = lerp(1, 0.78, Math.abs(f)) * r.range(0.86, 1), z = r(), k = 0.8 + 0.2 * z;
      let e: [number, number, number] = [0, 0, Q], side = r() < 0.5 ? 1 : -1;
      s.line(walk(f * 0.22, 0, Q - f * 0.12, long, -f * 0.12, 0.02, r, 6 + (q % 3), (x, y, a, t) => {
        (e = [x, y, a]), (side = r() < 0.8 ? -side : side);
        if (t > 0.12 && t < 0.92 && r() < 0.85) s.leaf(LEAF.blade, x, y, a + side * r.range(0.3, 0.62), 0.38 * r.range(0.65, 1.15), z + 0.2 + r() * 0.3, { tone: times(WHITE, k * r.range(0.82, 1)), bow: -side * r.range(0.06, 0.2), squash: 0.85 * Math.sqrt(s.big) });
      }), 0.013, 0.008, z, times([0.8, 0.8, 0.62], k), times([0.96, 0.94, 0.78], k));
      // the plume, brown and leaning
      for (let w = 0, n = Math.round(12 * s.few + 3); w < n; w++) s.leaf(LEAF.sepal, e[0] + COS(e[2]) * 0.14 * (w / n), e[1] + SIN(e[2]) * 0.14 * (w / n), e[2] + r.range(-0.45, 0.45), 0.085, 1.4 + z + w * 0.01, { tone: times([0.86, 0.66, 0.5], r.range(0.8, 1.1)) });
    }
    s.put(card, { most: 1.7 });
  },
  cattail(s, card) {
    const { r } = s;
    blades(s, { many: 21, wide: 0.031, lean: 0.36, bend: 0.4, foot: 0.17, least: 0.7 });
    for (let q = 0, n = s.manner === 'real' ? 4 : 3; q < n; q++) {
      const f = ((q + 0.5) / n - 0.5) * 2, x = f * 0.13, long = r.range(0.8, 0.98), a = Q - f * 0.2, tx = x + COS(a) * long, ty = SIN(a) * long;
      s.line([x, 0, tx, ty], 0.012, 0.007, 0.8, [0.82, 0.86, 0.62]);
      const p = Array.from({ length: 34 }, (_, e) => (e % 2 ? ty - SIN(a) * (0.25 - (e >> 1) * 0.0115) : tx - COS(a) * (0.25 - (e >> 1) * 0.0115)));
      s.line(p, (0.05 / s.thick) * (s.manner === 'real' ? 1 : 1.3), 0, 1.4, [0.62, 0.36, 0.2], [0.74, 0.46, 0.27], false, 'club');
    }
    s.put(card, { most: 1.8 });
  },
  wheat(s, card) {
    for (const e of blades(s, { many: 21, wide: 0.0135, lean: 0.34, bend: 0.34, foot: 0.26, least: 0.82, tone: [0.7, 0.66, 0.5], tip: [0.94, 0.9, 0.74] })) ear(s, e.x, e.y, e.turn, 0.23, 1 + e.z, { grain: 0.036, beard: 0.14, tone: times([1, 0.95, 0.82], 0.86 + 0.14 * e.z) });
    const { r } = s;
    for (let q = 0, n = Math.round(18 * Math.sqrt(s.few)); q < n; q++) s.leaf(LEAF.blade, r.range(-0.22, 0.22), r.range(0.06, 0.5), Q + r.range(-0.95, 0.95), 0.4 * Math.sqrt(s.big), r() * 0.8, { tone: times([0.86, 0.84, 0.68], r.range(0.8, 1.05)), bow: r.range(-0.2, 0.2) });
    s.put(card, { most: 1.6 });
  },
  rice(s, card) {
    blades(s, { many: 28, wide: 0.022, lean: 0.55, bend: 0.5, foot: 0.12, least: 0.75 });
    for (const e of blades(s, { many: 8, wide: 0.01, lean: 0.4, bend: 0.75, foot: 0.08, least: 0.86, tone: [0.7, 0.7, 0.5], tip: [0.95, 0.92, 0.7] })) for (let w = 0; w < 4; w++) ear(s, e.x, e.y, turnTo(e.turn, -Q, 0.35 + w * 0.17), 0.19 - w * 0.02, 1.2 + e.z, { grain: 0.024, beard: 0, tone: [1, 0.94, 0.74] });
    s.put(card, { most: 1.5 });
  },
  maize(s, card) {
    const { r } = s, n = s.manner === 'real' ? 11 : s.manner === 'painted' ? 9 : 7;
    let side = 1, top: [number, number, number] = [0, 0, Q];
    s.line(walk(0, 0, Q, 0.92, r.range(-0.05, 0.05), 0.02, r, n + 1, (x, y, a, t) => {
      (side = -side), (top = [x, y, a]);
      if (t < 0.99) s.leaf({ wide: 0.13, belly: 0.35, tip: 1.2, foot: 0.4, along: 4, fold: 0.6 }, x, y, a + side * lerp(1, 0.5, t), 0.56 * lerp(1, 0.66, t) * r.range(0.9, 1.08), 1 + r() * 0.6, { tone: times(hue(r), r.range(0.8, 1)), bow: -side * 0.2 });
    }), 0.032, 0.014, 0.9, [0.78, 0.84, 0.58], [0.92, 0.95, 0.7]);
    for (let q = 0; q < 7; q++) ear(s, top[0], top[1], top[2] + (q - 3) * 0.24, 0.2, 2, { grain: 0.018, beard: 0, tone: STRAW });
    for (const w of s.manner === 'flat' ? [1] : [1, -1]) s.leaf({ wide: 0.3, belly: 0.4, tip: 0.8, foot: 0.4, along: 4 }, w * 0.012, 0.36 + w * 0.07, Q - w * 0.36, 0.27, 2.2, { tone: [0.95, 0.96, 0.66] }), bunch(s, w * 0.1, 0.6 + w * 0.07, Q - w * 0.36, 2.3, { many: 8, long: 0.07, wide: 0.006, fan: 0.5, tone: [0.8, 0.46, 0.26] });
    s.put(card, { most: 1.5 });
  },
  papyrus(s, card) {
    const { r } = s, many = s.manner === 'real' ? 6 : s.manner === 'painted' ? 5 : 4;
    for (const e of blades(s, { many: many / s.few, wide: 0.018, lean: 0.42, bend: 0.25, foot: 0.07, least: 0.72, tone: [0.7, 0.78, 0.5], tip: [0.9, 0.96, 0.7] })) {
      // a mop of threads
      for (let q = 0, n = Math.round(46 * s.few + 6); q < n; q++) {
        const a = e.turn + ((q + 0.5) / n - 0.5) * 4.6, l = 0.2 * r.range(0.75, 1.1), k = r.range(0.76, 1), dx = COS(a) * l, dy = SIN(a) * l;
        s.line([e.x, e.y, e.x + dx * 0.55, e.y + dy * 0.55 + 0.012, e.x + dx, e.y + dy - 0.02], 0.0072 * Math.sqrt(s.big) / s.thick * 1.2, 0.004 / s.thick, 1 + e.z + r() * 0.1, times([0.86, 0.92, 0.7], k), times(WHITE, k), true);
      }
    }
    s.put(card, { most: 1.3 });
  },
  cottongrass(s, card) {
    const { r } = s, tips = blades(s, { many: 8, wide: 0.0115, lean: 0.4, bend: 0.4, foot: 0.12, least: 0.75, tone: times(GREEN, 0.9), tip: GREEN });
    blades(s, { many: 13, wide: 0.012, lean: 0.8, bend: 0.8, foot: 0.12, least: 0.4, tone: times(GREEN, 0.8), tip: times(GREEN, 1.1) });
    for (const e of tips) {
      const q = 0.085 * Math.sqrt(s.big), way = turnTo(e.turn, -Q, 0.35), n = Math.round(70 * s.few);
      if (s.manner === 'ink' || s.manner === 'flat') for (let w = 0; w < 7; w++) s.leaf(LEAF.small, e.x, e.y, way + (((w * 5) % 7) - 3) * 0.42, q * (1.5 - Math.abs(((w * 5) % 7) - 3) * 0.12), 1.5 + e.z + w * 0.01, { petal: true, tone: times(WHITE, r.range(0.9, 1)) });
      else s.ball(e.x + COS(way) * q * 0.25, e.y + SIN(way) * q * 0.25, q * 0.6, 1.5 + e.z, [0.96, 0.96, 0.94], 0.85, way);
      if (s.manner === 'real' || s.manner === 'painted') for (let w = 0; w < n; w++) {
        // threads that hang out of it, longest downwards
        const a = r() * TAU, down = 0.5 - 0.5 * SIN(a), l = q * lerp(0.7, 1.5, down) * r.range(0.8, 1.1), dx = COS(a) * l * 0.8, dy = SIN(a) * l * 0.8;
        s.line([e.x + dx * 0.15, e.y + dy * 0.15, e.x + dx * 0.7, e.y + dy * 0.6, e.x + dx, e.y + dy - l * 0.18], 0.012 / s.thick, 0.003 / s.thick, 1.6 + e.z + r() * 0.1, times(WHITE, r.range(0.86, 0.98)), WHITE, true);
      }
    }
    s.put(card, { most: 1.6 });
  },
  kelp(s, card) {
    const { r } = s, stems = s.manner === 'real' ? 3 : 2;
    for (let q = 0; q < stems; q++) {
      const f = stems > 1 ? (q / (stems - 1) - 0.5) * 2 : 0, z = 1 + r();
      let side = 1;
      s.line(walk(f * 0.008, 0, Q - f * 0.24, lerp(1, 0.86, Math.abs(f)), f * 0.22, 0.07, r, Math.round(15 * Math.sqrt(s.few)), (x, y, a, t) => {
        side = -side;
        if (t < 0.1) return;
        const l = 0.29 * lerp(1, 0.62, t) * Math.sqrt(s.big) * r.range(0.88, 1.08), w = turnTo(a + side * 0.85, Q, 0.2);
        s.ball(x + COS(w) * 0.024, y + SIN(w) * 0.024, 0.0165, z + 0.12, [0.98, 0.93, 0.78], 1.35, w), s.leaf({ wide: 0.23, belly: 0.4, tip: 0.85, foot: 0.5, teeth: [7, 0.13], along: 3, fold: 0.2 }, x + COS(w) * 0.03, y + SIN(w) * 0.03, w, l, z + r() * 0.1, { tone: times(hue(r), r.range(0.8, 1)), bow: side * 0.13 });
      }), 0.017, 0.01, z - 0.1, [0.74, 0.7, 0.5]);
    }
    s.put(card, { most: 1.5 });
  },
  seagrass(s, card) {
    const { r } = s, many = Math.max(6, Math.round(24 * s.few));
    for (let q = 0; q < many; q++) {
      const f = ((q + 0.5) / many - 0.5) * 2, k = r.range(0.76, 1), w = 0.024 * Math.sqrt(s.big) / s.thick * 1.2;
      s.line(walk(f * 0.2, 0, Q - f * 0.26 + r.range(-0.1, 0.1), lerp(1, 0.7, r()), r.range(-0.5, 0.8), 0.13, r, 12), w * 1.15, 0, r(), times([0.62, 0.66, 0.52], k), times(WHITE, k), false, 'blade');
    }
    s.put(card, { most: 1.7 });
  },

  daisy(s, card) {
    posy(s, { heads: 5, lean: 0.55, from: 0.55, leaf: { ...LEAF.small, wide: 0.36, teeth: [5, 0.2] }, leaves: 13, leafSize: 0.2, up: 0.3, head: (x, y, _, z, k) => head(s, x, y, 0.15 * k * Math.sqrt(s.big), z, { petals: 17, leaf: LEAF.ray, eye: 0.34, tilt: s.r.range(0.7, 0.95) }) }), s.put(card, { most: 1.3 });
  },
  poppy(s, card) {
    posy(s, { heads: 3, lean: 0.42, from: 0.6, leaf: { wide: 0.46, belly: 0.45, tip: 1, foot: 0.8, lobes: [4, 0.62], veins: 4, steep: 0.7 }, leaves: 9, leafSize: 0.32, up: 0.35, stalk: 0.011, head: (x, y, _, z, k) => {
      const q = 0.19 * k * Math.sqrt(s.big) * 0.92;
      for (const [a, l, e] of [[Q + 0.75, 0.95, 0], [Q - 0.75, 0.95, 0], [Q + 1.95, 0.9, 1], [Q - 1.95, 0.9, 1], [-Q, 0.78, 2]] as const) s.leaf({ ...LEAF.petal, wide: 1.18, belly: 0.66, tip: 0.36 }, x, y - q * 0.1, a, q * l, z + e * 0.02, { petal: true, tone: times(WHITE, e ? 1 : 0.86) });
      s.ball(x, y + q * 0.04, q * 0.24, z + 0.06, [0.2, 0.18, 0.2], 0.8, 0, 0.6), s.ball(x, y + q * 0.07, q * 0.11, z + 0.07, [0.5, 0.62, 0.36], 0.8);
    } }), s.put(card, { most: 1.3 });
  },
  buttercup(s, card) {
    posy(s, { heads: 5, lean: 0.6, from: 0.5, leaf: { wide: 0.7, belly: 0.6, tip: 0.7, foot: 0.8, lobes: [2, 0.6], veins: 3 }, leaves: 11, leafSize: 0.23, up: 0.4, stalk: 0.009, head: (x, y, _, z, k) => head(s, x, y, 0.115 * k * Math.sqrt(s.big), z, { petals: 5, leaf: { ...LEAF.petal, wide: 1.1, tip: 0.38 }, eye: 0.27, eyeTone: [0.92, 0.72, 0.2], tilt: s.r.range(0.65, 0.95) }) }), s.put(card, { most: 1.3 });
  },
  bluebell(s, card) {
    const { r } = s;
    for (let q = 0, n = Math.round(13 * Math.sqrt(s.few)); q < n; q++) s.leaf(STRAP, 0, 0, Q - ((q + 0.5) / n - 0.5) * 1.7, r.range(0.55, 0.85), r() * 0.5, { tone: times(GREEN, r.range(0.8, 1.1)), bow: ((q + 0.5) / n - 0.5) * 0.4 });
    for (const f of s.manner === 'real' || s.manner === 'painted' ? [-0.6, 0.05, 0.7] : [-0.35, 0.5]) {
      let side = 1;
      const hang = f < 0 ? -1 : 1, z = 1 + r() * 0.5;
      s.line(walk(0, 0, Q - f * 0.16, 1.1 - Math.abs(f) * 0.16, -hang * 1.05, 0, r, 14, (x, y, a, t) => {
        if (t < 0.5) return;
        side = -side;
        const w = turnTo(a - hang * (side > 0 ? 0.9 : 1.7), -Q, 0.55), l = 0.185 * lerp(1.05, 0.62, (t - 0.5) * 2) * Math.sqrt(s.big) * 0.95, bx = x + COS(w) * 0.03, by = y + SIN(w) * 0.03;
        s.line([x, y, bx, by], 0.006, 0.006, z, GREEN, undefined, true), s.leaf({ wide: 0.52, belly: 0.4, tip: 0.38, foot: 0.4, along: 3, fold: 0.1 }, bx, by, w, l * 0.86, z + 0.1 + t * 0.1, { petal: true, tone: times([0.97, 0.97, 1], r.range(0.84, 1)) });
        for (const e of [-1, 1]) s.leaf(LEAF.sepal, bx + COS(w) * l * 0.72, by + SIN(w) * l * 0.72, w + e * 0.95, l * 0.36, z + 0.1 + t * 0.1, { petal: true, tone: WHITE });
      }), 0.013, 0.008, z - 0.2, GREEN);
    }
    s.put(card, { most: 1.3 });
  },
  foxglove(s, card) {
    const { r } = s;
    for (let q = 0; q < 9; q++) s.leaf({ wide: 0.42, belly: 0.45, tip: 0.9, foot: 0.7, veins: 6, steep: 0.6 }, 0, r() * 0.1, Q - ((q + 0.5) / 9 - 0.5) * 2.7, r.range(0.26, 0.36), r() * 0.5, { tone: times(GREEN, r.range(0.8, 1.1)) });
    s.line([0, 0, 0, 0.3], 0.02, 0.016, 0.4, GREEN), s.line([0, 0.28, 0, 1], 0.015, 0.005, 0.5, GREEN);
    // bells that hang to one side and the other, the lowest open and the highest still shut
    const n = s.manner === 'real' ? 17 : s.manner === 'painted' ? 14 : 9;
    for (let q = 0; q < n; q++) {
      const t = q / n, side = q % 3 === 2 ? 0 : q % 3 ? 1 : -1, y = 0.36 + t * 0.62, l = lerp(0.19, 0.05, pow(t, 1.3)) * (s.manner === 'real' ? 1 : 1.25), a = -Q + side * lerp(1, 0.72, t) + r.range(-0.1, 0.1), z = 1 + t, g = r.range(0.9, 1), ex = COS(a) * l, ey = SIN(a) * l;
      s.leaf({ wide: 0.62, belly: 0.74, tip: 0.3, foot: 0.62, along: 3, fold: 0.1 }, side * 0.012, y, a, l, z, { petal: true, tone: t > 0.74 ? between(times(WHITE, g), YOUNG, 0.45) : times(WHITE, g) });
      if (t < 0.7) s.ball(side * 0.012 + ex * 0.9, y + ey * 0.9, l * 0.25, z + 0.01, [0.94, 0.9, 0.92], 0.62, a + Q), s.ball(side * 0.012 + ex * 0.9, y + ey * 0.9, l * 0.175, z + 0.02, [0.62, 0.46, 0.54], 0.6, a + Q);
      s.leaf(LEAF.sepal, side * 0.006, y, a, l * 0.3, z + 0.03, { tone: times(GREEN, 1.05) });
    }
    s.put(card, { most: 1.7 });
  },
  clover(s, card) {
    const { r } = s, low = s.manner === 'real' ? 11 : 7;
    for (let q = 0; q < low; q++) {
      const f = ((q + 0.5) / low - 0.5) * 2, a = Q - f * 1.05, l = r.range(0.32, 0.6), x = COS(a) * l, y = SIN(a) * l, z = r() * 0.5, seed = r.int(0, 1e9);
      s.line([0, 0, x, y], 0.007, 0.006, z, GREEN);
      for (let w = 0; w < 3; w++) s.leaf({ wide: 0.88, belly: 0.6, tip: 0.42, foot: 0.8, veins: 5, steep: 0.6 }, x, y, a + (w - 1) * 1.75, 0.13 * Math.sqrt(s.big), z + 0.1 + w * 1e-4, { tone: times([0.52, 0.7, 0.38], r.range(0.85, 1.1)), seed: seed + w });
    }
    posy(s, { heads: 4, lean: 0.55, from: 0.62, stalk: 0.009, head: (x, y, t, z, k) => {
      const q = 0.085 * k * Math.sqrt(s.big), n = s.manner === 'real' ? 40 : 18;
      for (let w = 0; w < n; w++) {
        const f = w / n, a = t + (w % 2 ? 1 : -1) * (1 - f) * 2.1 + r.range(-0.1, 0.1), e = q * lerp(1, 0.75, f);
        s.leaf(LEAF.sepal, x, y, a, e * 1.15, z + f * 0.1, { petal: true, tone: between([0.94, 0.8, 0.82], WHITE, f), squash: 1 });
      }
    } }), s.put(card, { most: 1.3 });
  },
  fireweed(s, card) {
    const { r } = s;
    let side = 1;
    s.line(walk(0, 0, Q, 0.55, 0, 0.01, r, Math.round(17 * Math.sqrt(s.few)), (x, y, a, t) => (side = -side, s.leaf(LEAF.willow, x, y, a + side * r.range(0.9, 1.2), 0.3 * lerp(1, 0.75, t) * Math.sqrt(s.big), r(), { tone: times(GREEN, r.range(0.85, 1.12)) }))), 0.017, 0.012, 0.6, [0.7, 0.44, 0.36]);
    s.line([0, 0.54, 0, 1.08], 0.012, 0.005, 0.6, [0.7, 0.44, 0.36]);
    // open flowers of four petals below, buds that hang above them
    const n = s.manner === 'real' ? 26 : s.manner === 'painted' ? 18 : 12;
    for (let q = 0; q < n; q++) {
      const t = q / n, way = q % 3 === 2 ? 0 : q % 3 ? 1 : -1, y = 0.56 + t * 0.5, open_ = t < 0.62, l = open_ ? lerp(0.13, 0.085, t) : lerp(0.075, 0.03, (t - 0.62) / 0.38), a = way ? Q - way * lerp(1.35, 0.9, t) : Q, x = way ? COS(a) * l : r.range(-0.02, 0.02), hy = y + (way ? SIN(a) * l * 0.7 : -0.01);
      s.line([0, y - 0.02, x, hy], 0.0065, 0.005, 0.7, [0.78, 0.5, 0.5], undefined, true);
      if (open_) head(s, x, hy, lerp(0.078, 0.055, t) * Math.sqrt(s.big), 1 + r(), { petals: 4, leaf: { ...LEAF.petal, wide: 0.92 }, eye: 0.16, eyeTone: [0.9, 0.86, 0.8], tilt: r.range(0.75, 1) });
      else s.leaf(LEAF.sepal, x, hy, way ? turnTo(a, -Q, 0.35) : Q, l * 1.1 * Math.sqrt(s.big), 1.4, { petal: true, tone: [0.92, 0.8, 0.84] });
    }
    s.put(card, { most: 1.5 });
  },
  edelweiss(s, card) {
    posy(s, { heads: 3, lean: 0.55, from: 0.6, leaf: LEAF.olive, leaves: 15, leafSize: 0.28, up: 0.35, leafTone: [0.72, 0.8, 0.66], stalk: 0.013, head: (x, y, _, z, k) => {
      const q = 0.2 * k * Math.sqrt(s.big) * 0.92, tilt = s.r.range(0.7, 0.95);
      head(s, x, y, q, z, { petals: 9, leaf: { ...LEAF.sepal, wide: 0.36, tip: 0.8 }, eye: 0, rows: 2, tilt });
      for (let w = 0; w < 7; w++) s.ball(x + (w ? COS((w / 6) * TAU) * q * 0.19 : 0), y + (w ? SIN((w / 6) * TAU) * q * 0.19 * tilt : 0), q * 0.105, z + 0.1, [0.98, 0.84, 0.42], 1, 0, 0.5);
    } }), s.put(card, { most: 1.3 });
  },
  yarrow(s, card) {
    const { r } = s;
    posy(s, { heads: 3, lean: 0.34, from: 0.7, leaf: LEAF.fernleaf, leaves: 9, leafSize: 0.34, up: 0.55, stalk: 0.013, head: (x, y, _, z, k) => {
      // a flat plate of small heads, each on its own ray
      const n = s.manner === 'real' ? 34 : s.manner === 'painted' ? 22 : 13, w = 0.2 * k;
      for (let q = 0; q < n; q++) {
        const f = (q / (n - 1) - 0.5) * 2, hx = x + f * w + r.range(-0.012, 0.012), hy = y + 0.07 - f * f * 0.035 + r.range(-0.022, 0.022);
        if (q % 3 === 0) s.line([x, y - 0.05, hx, hy], 0.006, 0.005, z - 0.1, GREEN, undefined, true);
        head(s, hx, hy, 0.034 * Math.sqrt(s.big) * (s.manner === 'real' ? 1 : 1.15), z + r() * 0.2, { petals: 5, leaf: LEAF.petal, eye: 0.36, eyeTone: [0.96, 0.88, 0.6], tilt: 0.7 });
      }
    } }), s.put(card, { most: 1.3 });
  },
  lupin(s, card) {
    const { r } = s, low = s.manner === 'real' ? 6 : 4;
    for (let q = 0; q < low; q++) {
      const f = ((q + 0.5) / low - 0.5) * 2, a = Q - f * 1.15, l = r.range(0.25, 0.4), x = COS(a) * l, y = SIN(a) * l;
      s.line([0, 0, x, y], 0.009, 0.008, 0.2, GREEN);
      for (let w = 0; w < 9; w++) s.leaf({ ...LEAF.olive, wide: 0.26 }, x, y, (w / 9) * TAU + f, 0.16 * Math.sqrt(s.big), 0.3 + r() * 0.3, { tone: times(GREEN, r.range(0.85, 1.12)) });
    }
    for (const [x, a, l] of (s.manner === 'real' || s.manner === 'painted' ? [[0.01, Q, 0.7], [-0.06, Q + 0.3, 0.5], [0.07, Q - 0.32, 0.54]] : [[0, Q + 0.12, 0.72], [0.05, Q - 0.34, 0.5]]) as [number, number, number][]) s.line([0, 0, x * 2, 0.32], 0.013, 0.012, 0.6, GREEN), spike(s, x * 2, 0.3, a, l, 1 + x * x, { rows: 17, size: 0.085, leaf: { ...LEAF.petal, wide: 0.95, tip: 0.4 } });
    s.put(card, { most: 1.4 });
  },
  sunflower(s, card) {
    const { r } = s, n = s.manner === 'real' ? 7 : 5;
    let side = 1;
    s.line(walk(0, 0, Q, 0.76, 0.06, 0.01, r, n, (x, y, a, t) => (side = -side, void (t < 0.86 && s.leaf({ ...LEAF.poplar, wide: 0.82, veins: 5 }, x + side * 0.05, y, a + side * 1.02, 0.31 * lerp(1.05, 0.8, t), 1 + r() * 0.3, { tone: times(GREEN, r.range(0.9, 1.15)) }), t < 0.86 && s.line([x, y, x + side * 0.055, y + 0.004], 0.01, 0.01, 0.9, GREEN)))), 0.026, 0.02, 0.8, times(GREEN, 1.05));
    head(s, 0, 0.8, 0.27, 2, { petals: 19, rows: 2, leaf: { ...LEAF.sepal, wide: 0.33 }, eye: 0.47, eyeTone: [0.4, 0.26, 0.14], tilt: 0.95 }), s.put(card, { most: 1.25 });
  },
  desertbloom(s, card) {
    posy(s, { heads: 6, lean: 0.85, from: 0.45, leaf: LEAF.olive, leaves: 16, leafSize: 0.24, up: 0.35, leafTone: [0.62, 0.72, 0.5], stalk: 0.009, head: (x, y, _, z, k) => head(s, x, y, 0.15 * k * Math.sqrt(s.big), z, { petals: 7, leaf: { ...LEAF.petal, wide: 0.62, tip: 0.6 }, eye: 0.23, eyeTone: [0.98, 0.72, 0.24], tilt: s.r.range(0.65, 0.95) }) }), s.put(card, { most: 1.3 });
  },
  // (seen from above, and round its own middle: a pad lies flat on the water)
  lilypad(s, card) {
    const { manner } = s, r = s.r, turn = -Q + 0.2, veins = manner === 'flat' ? 0 : manner === 'real' ? 19 : 11, seed = r.range(0, 6);
    card.shape(0, 0, 1, 1, (x, y, put) => {
      const u = x - 0.5, v = y - 0.5, d = Math.sqrt(u * u + v * v), a = atan2(v, u), edge = 0.485 + 0.006 * SIN(a * 5 + seed), off = Math.abs(((((a - turn) / TAU + 1.5) % 1) - 0.5) * TAU), notch = d * SIN(Math.min(off, Q)) - 0.012 - 0.05 * d;
      const f = ((a - turn) / TAU + 1) * veins, c = Math.min(f - Math.floor(f), 1 - f + Math.floor(f)), vein = veins ? clamp(1.1 - (c * d * 26) / 1.5 * (24 / veins)) * smooth(0.47, 0.3, d) : 0, rim = smooth(0.455, 0.475, d), k = 0.88 + 0.08 * SIN(a * 2 + 1) + 0.05 * d;
      put.tone = manner === 'ink' ? (vein > 0.55 ? INK : [k + 0.06, k + 0.06, k + 0.02]) : between([k, k, k * 0.94], [0.99, 0.94, 0.78], Math.max(vein * 0.55, rim * 0.6)), (put.nx = u * 0.5 * rim), (put.ny = v * 0.5 * rim);
      return Math.min(edge - d, off < Q ? notch : 1);
    });
  },
  petal(s, card) {
    const { manner } = s;
    card.shape(0, 0, 1, 1, (x, y, put) => {
      const u = x - 0.5, t = y / 0.985, w = 0.47 * pow(clamp(1 - sq((t - 0.64) / (t > 0.64 ? 0.36 : 0.66))), t > 0.64 ? 0.5 : 0.68) + 0.018, f = (u / Math.max(w, 0.02)) * 6.5, c = Math.abs(f - Math.round(f)), vein = manner === 'real' ? clamp(1 - c * 7) * smooth(1, 0.35, t) * 0.09 : 0, dent = 0.02 * smooth(0.1, 0, Math.abs(u)) * smooth(0.8, 1, t), k = (manner === 'flat' ? 1 : 0.9 + 0.1 * smooth(0, 0.5, t)) - vein - (manner === 'painted' ? 0.05 * Math.abs(Math.floor(f) % 2) : 0), low = smooth(0.24, 0.02, t);
      put.tone = [k, k * (1 - 0.06 * low), k * (1 - 0.35 * low)], (put.nx = clamp(u * 1.1, -0.6, 0.6)), (put.ny = (t - 0.4) * 0.5);
      return Math.min((w - Math.abs(u)) * 0.85, 0.985 - y - dent);
    });
  },

  // ---- of no world of ours: one kin, that grows in spirals and hangs out skins
  glowbud(s, card) {
    const { r } = s, many = s.manner === 'real' ? 7 : 5;
    for (let q = 0; q < many; q++) {
      const f = ((q + 0.5) / many - 0.5) * 2, long = lerp(0.95, 0.45, Math.abs(f) * 0.7 + r() * 0.3), z = 1 + r() * 0.8, size = 0.085 * Math.sqrt(s.big) * lerp(1.1, 0.75, Math.abs(f)) * r.range(0.85, 1.15);
      let e: [number, number, number] = [0, 0, Q];
      s.line(walk(f * 0.05, 0, Q - f * 0.75, long, f * 0.9, 0.02, r, 9, (x, y, a) => (e = [x, y, a])), 0.017, 0.009, z - 0.5, [0.42, 0.36, 0.5], [0.66, 0.6, 0.72]);
      const way = turnTo(e[2], -Q, 0.15), cx = e[0] + COS(way) * size * 0.7, cy = e[1] + SIN(way) * size * 0.7;
      s.ball(cx, cy, size, z, [0.8, 0.84, 0.86], 1.25, way), s.ball(cx, cy, size * 0.66, z + 0.01, [0.93, 0.96, 0.95], 1.3, way), s.ball(cx + size * 0.05, cy + size * 0.1, size * 0.36, z + 0.02, WHITE, 1.3, way);
      // the husk it broke out of
      for (const w of [-1, 0, 1]) s.leaf(LEAF.sepal, e[0], e[1], way + w * 0.72, size * 1.5, z + 0.05 + (w ? 0 : 0.01), { tone: times([0.5, 0.44, 0.58], r.range(0.85, 1.1)), bow: -w * 0.16 });
    }
    s.put(card, { most: 1.3 });
  },
  coil(s, card) {
    // a frond still rolled up, with its leaflets on the outer side
    const { r } = s, frond = (x: number, y: number, a: number, long: number, dir: number, z: number): void => {
      const n = Math.round(46 * (s.manner === 'real' ? 1 : 0.62)), p = [x, y];
      let turn = a;
      for (let q = 0; q < n; q++) {
        const t = q / n, step = (long / n) * lerp(1.5, 0.4, t);
        turn += dir * (t < 0.45 ? 0.35 / n : (lerp(4, 26, (t - 0.45) / 0.55) / n)), (x += COS(turn) * step), (y += SIN(turn) * step), p.push(x, y);
        if (t > 0.1) s.leaf(LEAF.pinna, x, y, turn - dir * 1.25, 0.11 * lerp(1, 0.32, t) * long * Math.sqrt(s.big), z + t * 0.1, { tone: times(hue(r), r.range(0.8, 1)) });
        if (t > 0.1 && t < 0.6) s.leaf(LEAF.pinna, x, y, turn + dir * 1.25, 0.085 * lerp(1, 0.4, t) * long * Math.sqrt(s.big), z + t * 0.1, { tone: times(hue(r), r.range(0.74, 0.9)) });
      }
      s.line(p, 0.034 * long, 0.012 * long, z + 0.2, [0.7, 0.72, 0.62], [0.96, 0.98, 0.9]);
    };
    frond(0, 0, Q + 0.12, 1.15, -1, 1.5), frond(0, 0, Q + 0.55, 0.8, 1, 1), frond(0, 0, Q - 0.62, 0.72, -1, 0.8), s.put(card, { most: 1.3 });
  },
  veil(s, card) {
    // a skin hung between ribs, thin, and holed at its hem
    const { manner } = s, r = s.r, ribs = manner === 'real' ? 7 : 5, seed = r.range(0, 6), holes = Array.from({ length: manner === 'real' ? 46 : 20 }, () => [r.range(-0.96, 0.96), 0.24 + 0.62 * r(), r.range(0.4, 1)]);
    card.shape(0, 0, 1, 1, (x, y, put) => {
      const u = x - 0.5, d = Math.sqrt(u * u + y * y * 0.98), a = u / Math.max(d, 1e-6), f = (a / 0.48) * (ribs / 2) + 0.5, c = Math.abs(f - Math.round(f)), scallop = 0.045 * (1 - (2 * c) * (2 * c)), rim = 0.965 - scallop - 0.02 * SIN(a * 7 + seed), wide = 0.46 * smooth(0, 0.4, d) + 0.035, rib = clamp(1.15 - (c * d * 2.4) / ribs / 0.0095 * (0.55 + d)) * (0.5 + 0.5 * smooth(1, 0.4, d));
      const ring = d * 13 + SIN(a * 5) * 0.8, e = Math.abs(ring - Math.round(ring)), net = manner === 'real' ? clamp(1 - e * 9) * smooth(0.3, 0.6, d) * 0.4 : 0, k = 0.74 + 0.16 * d + 0.08 * COS(f * TAU);
      let hole = 1;
      for (const [hu, hd, hr] of holes) {
        const q = hd * 0.9, dx = u - hu * wide * q, dy = y - Math.sqrt(Math.max(0, 1 - sq(hu * wide))) * q, l = Math.sqrt(dx * dx + dy * dy * 0.55) - 0.024 * hr * (0.3 + hd);
        if (l < hole) hole = l;
      }
      const line = Math.max(rib, net, clamp(1 - Math.abs(hole - 0.006) / 0.006) * 0.6, clamp(1 - (rim - d) / 0.018) * 0.8);
      put.tone = manner === 'ink' ? (rib > 0.6 ? INK : [k + 0.14, k + 0.14, k + 0.16]) : between([k * 0.92, k * 0.95, k], WHITE, line), (put.nx = clamp(a * 0.6 + SIN(f * TAU) * 0.28, -0.7, 0.7)), (put.ny = 0.1);
      return Math.min(rim - d, (wide - Math.abs(a)) * d * 0.9, hole);
    });
    card.ribbon([0.5, 0, 0.5, 0.13], (t) => lerp(0.04, 0.024, t), () => [0.72, 0.68, 0.76]);
  },
  chitin(s, card) {
    // a blade built of plates, each out of the one below
    const { r } = s, n = s.manner === 'real' ? 11 : s.manner === 'painted' ? 9 : 6;
    s.line(walk(0, 0, Q + 0.06, 0.92, -0.12, 0, r, n, (x, y, a, t) => {
      const w = 0.4 * Math.sqrt(clamp(1.08 - t)) * (0.55 + 0.55 * smooth(0, 0.3, t)), z = 2 - t, g = 0.78 + 0.2 * t;
      for (const side of [1, -1]) s.leaf({ wide: 0.62, belly: 0.4, tip: 0.8, foot: 0.45, along: 6, fold: 0.6 }, x - COS(a) * 0.05, y - SIN(a) * 0.05, a - side * lerp(1, 0.55, t), w, z, { tone: times([0.96, 0.95, 1], g * r.range(0.93, 1.04)), bow: side * 0.16 });
      s.leaf({ wide: 0.9, belly: 0.45, tip: 0.8, foot: 0.4, along: 5, fold: 0.5 }, x - COS(a) * 0.06, y - SIN(a) * 0.06, a, w * 0.62, z + 0.03, { tone: times([1, 0.98, 1], g) });
    }), 0.05, 0.02, 0.5, [0.6, 0.55, 0.66]), s.put(card, { most: 1.4 });
  },
};
const STRAP: Leaf = { wide: 0.12, belly: 0.5, tip: 0.8, foot: 0.45, along: 4, fold: 0.5 };
const FAN: Leaf = { wide: 0.36, belly: 0.8, tip: 0.3, foot: 1.1, along: 5, fold: 0.05 };
/** A frond with narrow leaflets close along it. */
function feathered(s: Sprig, o: { pairs: number; size: number; out: number; hang: number; leaf: Leaf; thick: number; low?: boolean }): void {
  pinnate(s, 0, 0, Q, 1, 1, { pairs: o.pairs, leaf: o.leaf, size: o.size, out: o.out, hang: o.hang, from: o.low ? 0.1 : 0.16, thick: o.thick, bend: s.r.range(-0.1, 0.1), rib: [0.8, 0.8, 0.56], rise: (t) => (o.low ? smooth(-0.12, 0.3, t) * (1.08 - 0.98 * smooth(0.25, 1.05, t)) : smooth(-0.15, 0.34, t) * (1.05 - 0.62 * smooth(0.45, 1.05, t))) });
}

/** The twigs: what comes after them in the list is one leaf, a blade or a flower, whose rim is its own. */
const CROWDS = new Set(Object.keys(MAKERS).slice(0, Object.keys(MAKERS).indexOf('bare')));
/** One picture, by name: the same whoever asks, at any size. */
export function drawLeaf(shape: string, size: number, manner: Manner): { color: Uint8Array; ways: Uint8Array; rough: number } {
  const make = MAKERS[shape];
  if (!make) throw new Error(`no picture of a leaf called "${shape}"`);
  const card = new Card(size, manner), sprig = new Sprig(manner, stream(hash(3, shape), 'sprig'));
  make(sprig, card);
  // (a crowd of leaves shines less than one of them: they lie every way)
  const crowd = CROWDS.has(shape) ? smooth(60, 160, sprig.items.length) : 0;
  return { ...card.finish(shape !== 'lilypad' && shape !== 'petal', lerp(0.72, 0.87, crowd)), rough: crowd * { real: 1, painted: 0.6, ink: 0, flat: 0 }[manner] };
}
