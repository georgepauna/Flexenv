// A tree before any look. First its frame: how tall and thick it is, the line of its trunk and the lumps its crown is made
// of. That costs next to nothing and gives all a game needs of it (`Plant`), so a wood is laid out without growing a
// twig. Then, when it is first drawn, limbs and leaves are grown into the frame. Every look and level draws this one tree.
import type { P3, V2 } from '../../geom';
import { clamp, cos, lerp, pow, sin, smooth, tan, TAU } from '../../maths';
import { unit } from '../../mesh/build';
import { noise3 } from '../../noise';
import { hash, roll2, stream, type Rng } from '../../rng';
import { grewClose, type Species } from '../types';
import { dot, less, long, mixed, plus, square, swung, times } from './wood';

export const GOLDEN = 2.399963229728653;
const RAD = TAU / 360;

/** The numbers a species may set (`Species.p`), and what they are where it does not. Lengths beside the height or the crown, angles in degrees from upright. */
export const PLAIN = {
  // the crown: how many lumps it is made of, how wide one is beside the crown and how flat; where it is widest, 0 foot to 1 top; how square its shoulders and its underside are (1 a cone, 2 round, 4 a box)
  lobes: 14, lump: 0.42, flat: 0.8, wide: 0.45, over: 2, below: 2.4,
  // limbs: how far up the trunk goes as one, how low the first leaves it, at what angle, whether it bows up and out (1) or out and up (-1), how crooked it is, how readily limbs share a way, how the thickness of a limb is shared out
  lead: 0.6, fork: 0.7, angle: 55, arch: 0.2, crook: 0.5, share: 0.35, pipe: 2.35, lean: 0.03,
  // twigs, and how far they seek the light; how full of leaves it is and how large a spray is, metres
  twigs: 520, rise: 0.12, full: 1, leaf: 0.75,
  // hanging twigs: how many, and how long beside the height
  strands: 0, hang: 0,
  // the foot: how far it flares beside its radius, into how many roots; buttresses, how far out and how high beside the height; a belly; ridges of bark, knots; grooves that split it and how they wind; stilts, props and a hollow
  flare: 0.5, roots: 6, buttress: 0, bottle: 0, ridge: 0.05, gnarl: 0.04, split: 0, twist: 0, stilts: 0, props: 0, hollow: 0, stems: 1,
  // tiers: how many, of how many boughs; angles at the foot and the top of the crown; sag and lift of a bough; sprays: how they hang, how long; how much of a bough is bare; round about the bough and not flat; a tuft at its end, how wide beside the crown
  tiers: 0, each: 6, base: 95, top: 50, sag: 0.1, lift: 0, hangs: 0.3, spray: 0.45, bare: 0.15, about: 0, jag: 0.15, tuft: 0,
  // broken limbs, a trunk that ends in a break
  broken: 0, snapped: 0, stubs: 0,
  // colours as whole numbers (-1 for none): bark, bark higher up, moss on what faces up, foot; fruit and how much of it
  wood: 0x5e4a38, high: -1, moss: -1, foot: -1, fruit: 0, fruitsize: 0.04,
  // how whippy it is; how much of the crown lets the sky through, 0 to 1
  whip: 1, airy: 0.3,
  // from afar: how many limbs show
  arms: 0,
  // how much one that stood among others all its life is drawn up: a narrower crown that begins higher, on a trunk that goes on as one
  close: 0,
};
export type Numbers = typeof PLAIN;

export interface Lobe {
  at: P3;
  wide: number;
  high: number;
}
/** A skirt of a crown in tiers: its hem and its peak on the trunk. */
export interface Skirt {
  hem: number;
  peak: number;
  wide: number;
}
export interface Frame {
  s: Species;
  p: Numbers;
  seed: number;
  height: number;
  trunk: number;
  crown: number;
  clear: number;
  /** Where the trunk is at a height, and how high it goes as one. */
  axis: (y: number) => P3;
  lead: number;
  lobes: Lobe[];
  skirts: Skirt[];
  /** Ways its roots go, and how strong each is; feet of what props it. */
  roots: [angle: number, strong: number][];
  props: V2[];
  /** Where it has several stems: the way each leans out, and by how much to a metre. */
  stems: [angle: number, out: number][];
  /** How wide the crown is at a height of it, 0 to 1 of `crown`. */
  outline: (t: number) => number;
}
/** How thick a trunk is at a height beside `trunk`, for as long as it carries the whole of the tree: it thins a little as it goes up, or swells to a bottle, and a pole runs out to its end. */
export function taper({ s, p, height, clear }: Pick<Frame, 's' | 'p' | 'height' | 'clear'>, y: number): number {
  const k = s.form === 'boughs' || s.form === 'forks' ? 1.06 - (p.bottle ? 0.1 : 0.25) * clamp(y / Math.max(clear, height * 0.3)) : s.form === 'tiers' ? lerp(1.05, 0.02, pow(y / height, 0.9)) : lerp(1.05, p.snapped, pow(y / height, 1.25));
  return k * bottled(p, y / clear);
}
const bottled = (p: Numbers, t: number): number => (p.bottle ? 1 + p.bottle * smooth(0, 0.4, t) * smooth(1.45, 0.55, t) : 1);
/** Where the middle of a stem is at a height: of one alone that of the trunk, of several each its own. */
export function stemAt(f: Pick<Frame, 'axis' | 'stems' | 'trunk'>, k: number, y: number): P3 {
  const o = f.axis(y), [a, out] = f.stems[k] ?? [0, 0], d = f.stems.length ? f.trunk * 0.5 + out * y : 0;
  return [o[0] + cos(a) * d, y, o[2] + sin(a) * d];
}
/** Where a spray of leaves sits: it grows along `way`, and light falls on it as on what faces `out`. */
export interface Site {
  at: P3;
  way: P3;
  out: P3;
  /** How much light reaches it, 0 to 1 and a little over. */
  light: number;
  long: number;
  sway: number;
  phase: number;
  /** A spray that lies one way and no other: what its upper side faces. */
  face?: P3;
}
export interface Tree extends Frame {
  x: number[];
  y: number[];
  z: number[];
  up: number[];
  r: number[];
  sway: number[];
  phase: number[];
  /** Limbs as nodes from where each leaves its parent to its end, the trunk first, then the thickest. */
  limbs: { nodes: number[]; broken: boolean; root: boolean }[];
  /** So ordered that any number of the first of them is spread over the whole crown. */
  sites: Site[];
  /** Square metres of crown the sites stand for. */
  skin: number;
  /** How far a gale moves its top, metres. */
  bends: number;
}

/** The side of a crown between its foot and its top as points (width, height), both 0 to 1. */
function profile(p: Numbers): V2[] {
  const out: V2[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48 - 0.5) * (TAU / 2), n = a < 0 ? p.below : p.over, c = pow(Math.max(0, cos(a)), 2 / n), s = pow(Math.abs(sin(a)), 2 / n);
    out.push([c, a < 0 ? p.wide * (1 - s) : p.wide + (1 - p.wide) * s]);
  }
  return out;
}
const outlineOf = (p: Numbers) => (t: number): number => {
  const u = t < p.wide ? (p.wide - t) / Math.max(p.wide, 1e-6) : (t - p.wide) / Math.max(1 - p.wide, 1e-6), n = t < p.wide ? p.below : p.over;
  return u >= 1 ? 0 : pow(1 - pow(clamp(u), n), 1 / n);
};

function lobesOf(f: Frame): Lobe[] {
  const { p, seed, crown, height, clear, axis } = f, r = stream(seed, 'lobes'), line = profile(p), deep = height - clear, near = roll2(seed, 1, 1) * TAU;
  const arc = [0];
  for (let i = 1; i < line.length; i++) arc.push(arc[i - 1] + (line[i][0] + line[i - 1][0] + 0.12) * long([(line[i][0] - line[i - 1][0]) * crown, (line[i][1] - line[i - 1][1]) * deep, 0]) * (line[i][1] < p.wide ? 0.7 : 1));
  // (spread out evenly: each the farthest of many tries from those already there)
  const out: Lobe[] = [], total = arc[arc.length - 1];
  for (let k = 0; k < p.lobes; k++) {
    const wide = crown * p.lump * r.range(0.82, 1.2), high = Math.min(wide * p.flat, deep * 0.48);
    let best: P3 | null = null, far = -1;
    for (let q = 0; q < 14; q++) {
      const s = r() * total, a = r() * TAU, j = r.range(0.86, 1);
      let i = 1;
      while (i < line.length - 1 && arc[i] < s) i++;
      const t = (s - arc[i - 1]) / Math.max(arc[i] - arc[i - 1], 1e-9), w = k ? lerp(line[i - 1][0], line[i][0], t) : 0.25, h = k ? lerp(line[i - 1][1], line[i][1], t) : 1;
      // (no crown is round: it reaches farther one way than another)
      const reach = Math.max(0, crown * (1 - 0.13 * (1 + cos(a - near)) * 0.5 - 0.06 * (1 + cos(a * 3 + near)) * 0.5) - wide), y = lerp(clear + high, height - high, h), o = axis(y), at: P3 = [o[0] + cos(a) * w * reach * j, y, o[2] + sin(a) * w * reach * j];
      let d = Infinity;
      for (const l of out) d = Math.min(d, long([l.at[0] - at[0], (l.at[1] - at[1]) / p.flat, l.at[2] - at[2]]) / (l.wide + wide));
      if (d > far) (far = d), (best = at);
    }
    out.push({ at: best!, wide, high });
  }
  return out;
}

const frames = new WeakMap<Species, Map<number, Frame>>();
export function frameOf(s: Species, variant: number): Frame {
  let of = frames.get(s);
  if (!of) frames.set(s, (of = new Map()));
  let f = of.get(variant);
  if (f) return f;
  const p: Numbers = { ...PLAIN, ...s.p }, close = grewClose(variant) ? p.close : 0, seed = hash(variant + 1, s.id), r = stream(seed, 'size'), grown = r(), height = lerp(s.height[0], s.height[1], (variant * 0.38196601 + grown * 0.3) % 1);
  const trunk = (height * s.girth * r.range(0.9, 1.1) * (1 - 0.2 * close)) / 2, crown = (height * s.spread * r.range(0.9, 1.1) * (1 - 0.5 * close)) / 2, clear = height * lerp(s.clear, 0.62, close) * r.range(0.88, 1.12), way = r() * TAU, lean = p.lean * r.range(0.3, 1), w1 = r() * TAU, w2 = r() * TAU, wander = p.crook * height * 0.02;
  (p.lead = lerp(p.lead, 0.9, close)), (p.angle *= 1 - 0.35 * close), (p.crook *= 1 - 0.4 * close);
  const axis = (y: number): P3 => {
    const t = y / height, u = t * 7.3;
    return [cos(way) * lean * y + (sin(u + w1) - sin(w1)) * wander * smooth(0, 0.3, t), y, sin(way) * lean * y + (sin(u * 0.83 + w2) - sin(w2)) * wander * smooth(0, 0.3, t)];
  };
  const n = Math.round(p.buttress ? p.roots : p.roots * r.range(0.85, 1.2)), turn = r() * TAU, roots: Frame['roots'] = [];
  for (let i = 0; i < n; i++) roots.push([turn + ((i + r.range(-0.28, 0.28)) / n) * TAU, r.range(0.6, 1.15)]);
  const props: V2[] = [];
  for (let i = 0; i < p.props; i++) {
    const a = turn + i * GOLDEN, d = crown * r.range(0.24, 0.72);
    props.push([cos(a) * d, sin(a) * d]);
  }
  f = { s, p, seed, height, trunk, crown, clear, axis, lead: height * p.lead, lobes: [], skirts: [], roots, props, stems: p.stems > 1 ? Array.from({ length: p.stems }, (_, k) => [(roll2(seed, 0, 81) * 0.5 + k + roll2(seed, k, 82) * 0.4) * (TAU / p.stems), lerp(0.16, 0.34, roll2(seed, k, 83))]) : [], outline: outlineOf(p) };
  if (s.form === 'boughs') {
    f.lobes = lobesOf(f);
    // (drawn out until the farthest of them is as far as the crown is wide)
    const o = axis(lerp(clear, height, 0.5)), wide = (): number => Math.max(...f!.lobes.map((l) => long([l.at[0], 0, l.at[2]]) + l.wide * 0.95));
    for (let i = 0; i < 2; i++) { const k = crown / wide(); for (const l of f.lobes) (l.at[0] = o[0] + (l.at[0] - o[0]) * k), (l.at[2] = o[2] + (l.at[2] - o[2]) * k), (l.wide *= Math.sqrt(k)); }
    f.crown = wide();
  }
  if (s.form === 'tiers' && !p.about) {
    const many = Math.max(4, Math.round(((height - clear) / crown) * 1.15));
    for (let i = 0; i < many; i++) {
      const uneven = i ? r.range(-0.22, 0.22) : 0, t = pow((i + uneven) / many, 0.92), hem = clear * 0.8 + (height - clear * 0.8) * t, peak = clear + (height - clear) * Math.min(1, pow((i + 1) / many, 0.92) + 0.55 / many);
      f.skirts.push({ hem, peak: i === many - 1 ? height : peak, wide: crown * Math.max(0.12, f.outline(Math.max(t, p.wide)) * (1 + uneven * 0.4)) });
    }
  }
  of.set(variant, f);
  return f;
}

// ---- growing ---------------------------------------------------------------------------------------------
class Nodes {
  x: number[] = [];
  y: number[] = [];
  z: number[] = [];
  up: number[] = [];
  bough: number[] = [];
  far: number[] = [];
  at = (i: number): P3 => [this.x[i], this.y[i], this.z[i]];
  /** The way a node was come to. */
  way(i: number): P3 {
    const u = this.up[i];
    return u < 0 ? [0, 1, 0] : unit([this.x[i] - this.x[u], this.y[i] - this.y[u], this.z[i] - this.z[u]]);
  }
  add(p: P3, up: number, bough: number): number {
    this.far.push(up < 0 || bough < 0 ? 0 : this.far[up] + long(less(p, this.at(up)))), this.x.push(p[0]), this.y.push(p[1]), this.z.push(p[2]), this.up.push(up), this.bough.push(bough);
    return this.x.length - 1;
  }
}
/** A limb from a node to a place, setting out one way and coming in another, with kinks: gives its last node. */
function reach(n: Nodes, from: number, to: P3, arch: number, crook: number, step: number, bough: number, r: Rng): number {
  const a = n.at(from), d = less(to, a), far = long(d), go = unit(d), out = unit(plus(go, [0, 1, 0], arch * 0.8)), end = unit(plus(go, [0, 1, 0], -arch * 0.7)), many = Math.max(2, Math.ceil(far / step)), kink: P3[] = [];
  for (let i = 0; i <= Math.ceil(many / 3) + 1; i++) kink.push([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
  let at = from;
  for (let i = 1; i <= many; i++) {
    const t = i / many, t2 = t * t, t3 = t2 * t, k = Math.floor(i / 3), e = crook * step * 0.62 * Math.min(1, (many - i) / 2) * Math.min(1, i / 2), w = mixed(kink[k], kink[k + 1], (i % 3) / 3);
    at = n.add(plus(plus(plus(plus(a, d, 3 * t2 - 2 * t3), out, (t3 - 2 * t2 + t) * far), end, (t3 - t2) * far), w, e), at, bough);
  }
  return at;
}
/** Leaf sites before they are told what they are. */
interface Bud {
  at: P3;
  out: P3;
  node: number;
  way?: P3;
  face?: P3;
  long: number;
}
/** How dark it is about a place inside a crown of lumps: 0 at its skin. */
function depth(lobes: Lobe[], p: P3): number {
  let sum = 0, own = 0;
  for (const l of lobes) {
    const q = 1 - long([(p[0] - l.at[0]) / l.wide, (p[1] - l.at[1]) / l.high, (p[2] - l.at[2]) / l.wide]);
    if (q > 0) (sum += q), (own = Math.max(own, q));
  }
  return sum - own * 0.3;
}

/** `thin`: from which node on it is all hanging twigs. */
interface Grown {
  n: Nodes;
  buds: Bud[];
  skin: number;
  thin?: number;
}
function boughs(f: Frame): Grown {
  const { p, seed, crown, height, clear, lobes, axis } = f, n = new Nodes(), buds: Bud[] = [], step = Math.max(crown, (height - clear) / 2) / 15, r = stream(seed, 'limbs'), low = clear * p.fork;
  // the trunk, or several
  const starts: number[] = [];
  // (a number that nothing asks for any more: without it every limb of every tree would grow another way)
  r();
  for (let k = 0; k < p.stems; k++) {
    const many = Math.ceil(f.lead / step);
    let at = -1;
    for (let i = 0; i <= many; i++) {
      const y = (i / many) * f.lead * (k ? r.range(0.97, 1) : 1);
      at = n.add(stemAt(f, k, y), at, -1);
      if (y >= low || i === many) starts.push(at);
    }
  }
  // a limb to every lump, the nearest first; one goes from the trunk or parts from a limb already there, whichever is less wood
  const order = lobes.map((l, i) => [i, long([l.at[0], 0, l.at[2]]) + Math.abs(l.at[1] - low) * 0.6] as V2).sort((a, b) => a[1] - b[1]), want = p.angle * RAD, first = n.x.length;
  for (const [i] of order) {
    const to = lobes[i].at;
    let best = starts[0], least = Infinity;
    const tries = (q: number, limb: boolean): void => {
      const d = less(to, n.at(q)), far = long(d), go = unit(d), c = limb ? dot(go, n.way(q)) : go[1], w = limb ? 0.82 : cos(want), cost = far * (1 + Math.abs(c - w) * 1.3) + n.far[q] * p.share;
      if (cost < least && (!limb || c > 0.3)) (least = cost), (best = q);
    };
    for (const q of starts) tries(q, false);
    for (let q = first; q < n.x.length; q++) tries(q, true);
    if (long(less(to, n.at(best))) > step * 0.6) reach(n, best, to, p.arch, p.crook, step, i, r);
  }
  // twigs: places that want one, over the skins of the lumps; each draws the nearest wood towards it until it is reached
  const ax: number[] = [], ay: number[] = [], az: number[] = [], outs: P3[] = [], heart: P3 = [axis(height * 0.6)[0], lerp(clear, height, 0.3), axis(height * 0.6)[2]], sizes = lobes.map((l) => l.wide * (l.wide + 2 * l.high)), all = sizes.reduce((a, b) => a + b, 0), q = stream(seed, 'twigs'), knob = noise3(hash(seed, 'knobs'));
  let skin = 0;
  lobes.forEach((l, i) => {
    const many = Math.max(6, Math.round((p.twigs * 1.75 * sizes[i]) / all)), turn = q() * TAU, share = (sizes[i] * 4.18879) / many;
    for (let k = 0; k < many; k++) {
      const h = 1 - (2 * (k + 0.5)) / many, w = Math.sqrt(1 - h * h), a = turn + k * GOLDEN + q.range(-0.3, 0.3), d: P3 = [cos(a) * w, h, sin(a) * w], in_ = clamp(q.range(0.8, 0.92) + 0.2 * knob(d[0] * 2.1 + i * 7, d[1] * 2.1, d[2] * 2.1), 0.6, 1), at: P3 = [l.at[0] + d[0] * l.wide * in_, l.at[1] + d[1] * l.high * in_, l.at[2] + d[2] * l.wide * in_], drop = q();
      const away = unit(less(at, heart)), face = unit([d[0] / l.wide, d[1] / l.high, d[2] / l.wide]);
      // (a bough bears its leaves on top and round its rim: from below one looks into it)
      if (dot(face, away) < -0.45 || (d[1] < -0.3 && drop < 0.8)) continue;
      if (lobes.some((o) => o !== l && long([(at[0] - o.at[0]) / o.wide, (at[1] - o.at[1]) / o.high, (at[2] - o.at[2]) / o.wide]) < 0.72)) continue;
      skin += share, ax.push(at[0]), ay.push(at[1]), az.push(at[2]), outs.push(unit(plus(times(face, 0.85), away, 0.35)));
    }
  });
  const A = ax.length, near = new Int32Array(A).fill(-1), d2 = new Float64Array(A).fill(Infinity), alive = new Uint8Array(A).fill(1), kill = step * 1.25 * step * 1.25, inert = 0.55, jit = stream(seed, 'jitter');
  const see = (k: number): void => {
    for (let a = 0; a < A; a++) if (alive[a]) {
      const dx = ax[a] - n.x[k], dy = ay[a] - n.y[k], dz = az[a] - n.z[k], d = dx * dx + dy * dy + dz * dz;
      if (d < d2[a]) (d2[a] = d), (near[a] = k);
    }
  };
  for (const k of starts) if (n.y[k] > clear) see(k);
  for (let k = first; k < n.x.length; k++) see(k);
  const heads = new Map<number, [number, number, number]>(), kids = new Map<number, number>();
  for (let round = 0; round < 60 && n.x.length < 3600; round++) {
    heads.clear();
    for (let a = 0; a < A; a++) if (alive[a] && near[a] >= 0) {
      if (d2[a] < kill) { alive[a] = 0; continue; }
      const k = near[a], d = 1 / Math.sqrt(d2[a]), h = heads.get(k) ?? [0, 0, 0];
      (h[0] += (ax[a] - n.x[k]) * d), (h[1] += (ay[a] - n.y[k]) * d), (h[2] += (az[a] - n.z[k]) * d), heads.set(k, h);
    }
    if (!heads.size) break;
    const news: number[] = [];
    for (const [k, h] of heads) {
      const had = kids.get(k) ?? 0;
      // (pulled two ways alike a bud would sprout for ever on the spot: it gives up, and what it pulled at takes its place as it is)
      if (had > 3) { for (let a = 0; a < A; a++) if (alive[a] && near[a] === k) alive[a] = 0; continue; }
      kids.set(k, had + 1);
      const go = unit(plus(plus(unit(h), n.way(k), inert * (had ? 0.2 : 1)), [jit.range(-1, 1), jit.range(-1, 1) + p.rise * 3, jit.range(-1, 1)], 0.12 + 0.3 * p.crook));
      news.push(n.add(plus(n.at(k), go, step), k, n.bough[k] < 0 ? k : n.bough[k]));
    }
    for (const k of news) see(k);
  }
  for (let pass = 0; pass < 2; pass++) for (let k = n.x.length - 1; k > first; k--) {
    // (the corners the growing left are drawn out, all but those a crooked tree keeps)
    const u = n.up[k], w = u < 0 ? -1 : n.up[u];
    if (w < 0 || n.bough[u] < 0) continue;
    const t = 0.32 * (1 - 0.6 * p.crook);
    (n.x[u] += ((n.x[k] + n.x[w]) / 2 - n.x[u]) * t), (n.y[u] += ((n.y[k] + n.y[w]) / 2 - n.y[u]) * t), (n.z[u] += ((n.z[k] + n.z[w]) / 2 - n.z[u]) * t);
  }
  for (let a = 0; a < A; a++) if (near[a] >= 0) buds.push({ at: [ax[a], ay[a], az[a]], out: outs[a], node: near[a], long: p.leaf });
  if (!p.strands) return { n, buds, skin };
  // hanging twigs: from the outermost buds, out a little and then straight down
  const thin = n.x.length, hung: Bud[] = [], outer = buds.map((b, i) => [i, long([b.at[0], 0, b.at[2]]) + roll2(seed, i, 5) * crown * 0.9] as V2).sort((a, b) => b[1] - a[1]).slice(0, p.strands), taken = new Set(outer.map((o) => o[0])), s = stream(seed, 'strands');
  for (const [i] of outer) {
    const b = buds[i], flat = unit([b.out[0] + 1e-6, 0, b.out[2]]), drop = Math.min(b.at[1] - height * 0.035 * s.range(0.8, 2.6), height * p.hang * s.range(0.6, 1.15)), many = Math.max(2, Math.round(drop / (p.leaf * 0.85)));
    if (drop < p.leaf * 0.7) { hung.push(b); continue; }
    let at = n.add(b.at, b.node, n.bough[b.node]);
    const go = s.range(0.1, 0.26) * Math.min(drop, 3), waves = s() * TAU;
    for (let k = 1; k <= many; k++) {
      const t = k / many, was = n.at(at), to: P3 = [b.at[0] + flat[0] * go * Math.sqrt(t) + sin(waves + t * 4) * 0.05, b.at[1] - drop * t * (0.55 + 0.45 * t), b.at[2] + flat[2] * go * Math.sqrt(t) + cos(waves + t * 4) * 0.05];
      at = n.add(to, at, n.bough[b.node]);
      hung.push({ at: was, out: unit([flat[0], 0.25, flat[2]]), node: at, way: unit(less(to, was)), long: p.leaf * 1.25 });
      skin += p.leaf * p.leaf * 0.4;
    }
  }
  return { n, buds: buds.filter((_, i) => !taken.has(i)).concat(hung), skin, thin };
}

/** A straight trunk with boughs in rings, each carrying sprays to both sides of it. */
function tiers(f: Frame): Grown {
  const { p, seed, crown, height, clear, axis, outline } = f, n = new Nodes(), buds: Bud[] = [], many = Math.max(6, p.tiers), r = stream(seed, 'tiers'), trunk: number[] = [], up = Math.ceil(height / 0.8);
  for (let i = 0; i <= up; i++) trunk.push(n.add(axis((i / up) * (height - p.leaf * 0.35)), i ? i - 1 : -1, -1));
  let skin = 0, bough = 0;
  for (let i = 0; i < many; i++) {
    const t0 = (i + 0.5) / many, count = Math.max(3, Math.round(p.each * lerp(1.3, 0.6, t0) + r.range(-0.6, 0.6))), turn = i * GOLDEN + r() * 0.6;
    for (let k = 0; k < count; k++) {
      const t = clamp(t0 + r.range(-0.55, 0.55) / many), wide = Math.max(crown * 0.06, crown * outline(t) * (1 - (p.leaf * (p.about ? 0.45 : 0.3)) / crown)) * r.range(1 - p.jag * 1.6, 1), yt = lerp(clear, height, t), rise = 1 / tan(clamp(lerp(p.base, p.top, pow(t, 0.8)) + r.range(-6, 6), 9, 171) * RAD), net = rise - p.sag + p.lift;
      // (the outline is where a bough ends; where it leaves the trunk goes by how it climbs)
      const y0 = clamp(yt - Math.max(0, net) * wide, clear * (net > 1 ? 0.55 : 0.9), height * 0.97), a = turn + (k / count) * TAU + r.range(-0.2, 0.2), bow = r.range(-0.15, 0.15), o = axis(y0), steps = Math.max(3, Math.min(9, Math.round((wide * (1 + Math.max(0, net))) / 0.55)));
      let at = trunk[clamp(Math.round((y0 / (height - p.leaf * 0.35)) * up), 1, up)];
      const line: P3[] = [], room = Math.min(1, (height * 0.99 - y0) / Math.max(0.01, net * wide));
      for (let j = 0; j <= steps; j++) {
        const s = j / steps, b = a + bow * s * s, climb = (rise * s - p.sag * s * s + p.lift * s * s * s) * wide * (net > 0 ? room : 1);
        const q: P3 = [o[0] + cos(b) * wide * s, y0 + climb, o[2] + sin(b) * wide * s];
        line.push(q);
        if (j) at = n.add(q, at, bough);
      }
      const end = n.x.length - 1, total = line.reduce((d, q, j) => d + (j ? long(less(q, line[j - 1])) : 0), 0);
      bough++;
      if (p.about) {
        // round about the bough's outer part, as on a twig of any broad tree
        const each = p.leaf * 0.5, spots = Math.max(1, Math.round((total * (1 - p.bare)) / each));
        for (let q = 0; q < spots; q++) {
          const s = p.bare + (1 - p.bare) * ((q + 0.7) / spots), j = Math.min(steps - 1, Math.floor(s * steps)), go = unit(less(line[j + 1], line[j])), c = mixed(line[j], line[j + 1], s * steps - j), side = swung(square([0, 1, 0], go), go, q * GOLDEN + k), flat = unit([c[0] - o[0] + 1e-6, 0, c[2] - o[2]]);
          buds.push({ at: plus(c, side, p.leaf * 0.12), out: unit([flat[0] + side[0] * 0.5, 0.35 + side[1] * 0.4, flat[2] + side[2] * 0.5]), node: end - steps + 1 + j, way: unit(plus(go, side, 0.55)), long: p.leaf }), (skin += p.leaf * p.leaf * 0.5);
        }
        continue;
      }
      const gap = p.leaf * 0.42, spots = Math.max(1, Math.round((total * (1 - p.bare)) / gap));
      for (let q = 0; q <= spots; q++) {
        const s = p.bare + (1 - p.bare) * (q / spots), j = Math.min(steps - 1, Math.floor(s * steps)), go = unit(less(line[j + 1], line[j])), c = mixed(line[j], line[j + 1], s * steps - j), flat = square([0, 1, 0], go), over = unit([go[0], 0.9, go[2]]), left = unit([go[2], 0, -go[0]]), node = end - steps + 1 + j;
        const size = clamp(total * (1 - s) * p.spray * 1.4 + p.leaf * 0.55, p.leaf * 0.5, p.leaf * 1.35);
        if (q === spots) buds.push({ at: c, out: over, node, way: go, face: flat, long: size * 1.1 });
        else for (const side of [-1, 1]) {
          const w = unit(plus(plus(times(go, 0.62), left, side * 0.8), [0, 1, 0], -p.hangs * r.range(0.6, 1.3))), roof = unit(plus(square(flat, w), left, side * p.hangs * 0.5));
          buds.push({ at: c, out: unit([over[0] + left[0] * side * 0.4, over[1], over[2] + left[2] * side * 0.4]), node, way: w, face: roof, long: size * r.range(0.8, 1.15) });
        }
      }
      skin += wide * wide * 0.5;
    }
  }
  return { n, buds, skin };
}

/** A tree that forks and forks again, and holds its tufts up side by side: grown back from the tufts to the trunk. */
function forks(f: Frame): Grown {
  const { p, seed, crown, height, clear, axis } = f, n = new Nodes(), buds: Bud[] = [], r = stream(seed, 'forks'), many = Math.ceil(clear / 0.4), tips: P3[] = [], out: P3[] = [];
  let at = -1;
  for (let i = 0; i <= many; i++) at = n.add(axis((i / many) * clear), at, -1);
  const top = n.at(at), rim = crown - p.leaf * 0.7;
  for (let k = 0; k < p.twigs; k++) {
    const w = Math.sqrt((k + 0.5) / p.twigs), a = k * GOLDEN + r.range(-0.15, 0.15), u = w * w;
    tips.push([top[0] + cos(a) * w * rim, height - p.leaf * 0.75 - u * u * (height - clear) * 0.42 - r() * 0.15, top[2] + sin(a) * w * rim]), out.push(unit([cos(a) * w * 0.9, 1.05 - w * 0.55, sin(a) * w * 0.9]));
  }
  const all = tips.map((_, i) => i), whole = 1 + Math.ceil(p.twigs);
  const grow = (from: number, of: number[], order: number, bough: number): void => {
    if (of.length === 1) {
      const end = reach(n, from, tips[of[0]], -0.35, p.crook, 0.35, bough, r);
      for (let k = 0; k < 2; k++) buds.push({ at: tips[of[0]], out: out[of[0]], node: end, way: out[of[0]], long: p.leaf });
      return;
    }
    // two parts, or three at the first fork, by the two (or three) farthest apart
    const parts = order === 0 ? 4 : of.length > 5 && r.chance(0.3) ? 3 : 2, heads = [of[Math.floor(r() * of.length)]];
    while (heads.length < parts) heads.push(of.reduce((b, i) => (Math.min(...heads.map((h) => long(less(tips[i], tips[h])))) > Math.min(...heads.map((h) => long(less(tips[b], tips[h])))) ? i : b), of[0]));
    const sets: number[][] = heads.map(() => []);
    for (const i of of) sets[heads.reduce((b, h, q) => (long(less(tips[i], tips[h])) < long(less(tips[i], tips[heads[b]])) ? q : b), 0)].push(i);
    for (const [q, set] of sets.entries()) {
      if (!set.length) continue;
      const mid = times(set.reduce((s, i) => plus(s, tips[i]), [0, 0, 0] as P3), 1 / set.length), t = 1 - pow(set.length / whole, 0.42), to: P3 = [lerp(top[0], mid[0], pow(t, 0.85)), lerp(top[1], mid[1], t), lerp(top[2], mid[2], pow(t, 0.85))], b = order === 0 ? q : bough;
      grow(set.length > 1 && long(less(to, n.at(from))) > 0.25 ? reach(n, from, to, -0.25, p.crook, 0.4, b, r) : from, set, order + 1, b);
    }
  };
  grow(at, all, 0, 0);
  return { n, buds, skin: TAU * rim * rim * 0.7 };
}

/** What is left of a tree: a pole and the stubs of its boughs. */
function stubs(f: Frame): Grown {
  const { p, seed, crown, height, clear, axis } = f, n = new Nodes(), r = stream(seed, 'stubs'), many = Math.ceil(height / 0.5), trunk: number[] = [];
  for (let i = 0; i <= many; i++) trunk.push(n.add(axis((i / many) * height), i - 1, -1));
  for (let k = 0; k < p.stubs; k++) {
    const t = (k + r()) / p.stubs, from = trunk[Math.round(lerp(clear, height * 0.94, t) / height * many)], a = k * GOLDEN + r.range(-0.5, 0.5), far = crown * lerp(1, 0.4, t) * (k === 0 ? 1 : r.range(0.25, 1)), tilt = 1 / tan(clamp(lerp(p.base, p.top, t) + r.range(-14, 14), 15, 165) * RAD), c = n.at(from);
    const end = reach(n, from, [c[0] + cos(a) * far, Math.min(c[1] + far * tilt, height * 0.98), c[2] + sin(a) * far], p.arch, p.crook, 0.35, k, r);
    if (r.chance(0.5) && far > crown * 0.4) {
      const mid = n.up[n.up[end]] >= 0 ? n.up[n.up[end]] : end, q = n.at(mid), b = a + r.range(0.5, 1) * (r.chance(0.5) ? 1 : -1);
      reach(n, mid, [q[0] + cos(b) * far * 0.4, q[1] + far * r.range(0, 0.35), q[2] + sin(b) * far * 0.4], 0, p.crook, 0.35, k, r);
    }
  }
  return { n, buds: [], skin: 0 };
}

const trees = new WeakMap<Species, Map<number, Tree>>();
export function treeOf(s: Species, variant: number): Tree {
  let of = trees.get(s);
  if (!of) trees.set(s, (of = new Map()));
  const was = of.get(variant);
  if (was) return was;
  const f = frameOf(s, variant), { p, seed, trunk, height, clear, crown } = f, { n, buds, skin, thin = Infinity } = (s.form === 'boughs' ? boughs : s.form === 'tiers' ? tiers : s.form === 'forks' ? forks : stubs)(f), N = n.x.length;
  // wood as thick as what it carries asks: a limb's section is what its boughs' come to
  const flow = new Float64Array(N), kids: number[][] = Array.from({ length: N }, () => []), r: number[] = new Array(N), gone = new Uint8Array(N);
  for (const b of buds) flow[b.node] += b.node < thin ? 1 : 0.15;
  for (let i = N - 1; i >= 0; i--) {
    if (!flow[i]) flow[i] = 0.5;
    if (n.up[i] >= 0) (flow[n.up[i]] += flow[i]), kids[n.up[i]].push(i);
  }
  const all = p.stems > 1 ? n.up.reduce((sum, u, i) => sum + (u < 0 ? flow[i] : 0), 0) * 0.7 : flow[0];
  for (let i = 0; i < N; i++) {
    const y = n.y[i];
    if (s.form === 'boughs' || s.form === 'forks') r[i] = trunk * pow(Math.min(1, flow[i] / all), 1 / p.pipe) * (n.bough[i] < 0 ? taper(f, y) : 0.92);
    else if (n.bough[i] < 0) r[i] = trunk * taper(f, y);
    else {
      // (a bough of a pole: by how long it is from here to its end)
      let end = i, d = 0;
      while (kids[end].length) (d += long(less(n.at(kids[end][0]), n.at(end)))), (end = kids[end][0]);
      r[i] = s.form === 'tiers' ? Math.min(r[n.up[i]] * 0.75, 0.012 + d * 0.0105) : Math.min(r[n.up[i]] * 0.8, trunk * 0.09 + d * 0.05);
    }
    if (i >= thin) r[i] = Math.min(r[i], 0.013);
    // (it has shoulders, and no steps, where limbs leave it)
    if (n.bough[i] < 0 && n.up[i] >= 0) { const on = bottled(p, y / clear), was = bottled(p, n.y[n.up[i]] / clear); r[i] = Math.max(r[i], (r[n.up[i]] / was - (y - n.y[n.up[i]]) * 0.55) * on); }
  }
  // limbs: along the thickest wood from each parting to the end
  const limbs: Tree['limbs'] = [], cut = stream(seed, 'broken'), open: number[] = [];
  for (let i = 0; i < N; i++) if (n.up[i] < 0) open.push(i);
  while (open.length) {
    const head = open.pop()!, nodes = n.up[head] < 0 ? [head] : [n.up[head], head];
    if (gone[head]) continue;
    for (let at = head; kids[at].length; ) {
      // (a hanging twig is no end of the bough it hangs from: a bough does not turn so sharply)
      const on = head < thin ? kids[at].filter((k) => k < thin) : kids[at];
      if (!on.length) { open.push(...kids[at]); break; }
      const next = on.reduce((b, k) => ((n.bough[k] < 0 ? 1e6 : 0) + flow[k] > (n.bough[b] < 0 ? 1e6 : 0) + flow[b] ? k : b));
      for (const k of kids[at]) if (k !== next) open.push(k);
      nodes.push((at = next));
    }
    let broken = p.snapped > 0.1 && n.up[head] < 0;
    if (p.broken && n.up[head] >= 0 && nodes.length > 3 && cut.chance(p.broken)) {
      const keep = Math.max(2, Math.floor(nodes.length * cut.range(0.3, 0.8)));
      for (const k of nodes.splice(keep)) gone[k] = 1;
      broken = true;
    }
    limbs.push({ nodes, broken, root: n.up[head] < 0 });
  }
  for (let i = 0; i < N; i++) if (n.up[i] >= 0 && gone[n.up[i]]) gone[i] = 1;
  const kept = limbs.filter((l) => !gone[l.nodes[1]]);
  kept.sort((a, b) => +b.root - +a.root || r[b.nodes[1]] - r[a.nodes[1]]);
  // how far a gale moves each part: the trunk as a rod that bends, a limb by how long and thin it is
  const most = height * 0.105, sway: number[] = new Array(N), phase: number[] = new Array(N);
  for (let i = 0; i < N; i++) {
    const u = n.up[i], t = n.y[i] / height;
    if (u < 0 || n.bough[i] < 0) sway[i] = t * t * height * 0.03 * p.whip * clamp(0.03 / s.girth, 0.3, 1.5);
    // (what hangs is moved by its foot, and swings in one piece)
    else sway[i] = sway[u] + long(less(n.at(i), n.at(u))) * (i >= thin ? 0.016 : 0.085) * p.whip * clamp(0.05 / r[i], 0.15, 1.5);
    sway[i] = Math.min(sway[i], most), phase[i] = n.bough[i] < 0 ? 0.5 : (n.bough[i] * 0.381966 + 0.5) % 1;
  }
  const sites = spread((s.leaf === 'bare' ? [] : buds).map((b): Site => {
    const way = b.way ?? unit(plus(plus(unit(less(b.at, n.at(b.node))), n.way(b.node), 0.4), b.out, 0.5)), h = clamp((b.at[1] - clear) / Math.max(height - clear, 1e-6)), axis = f.axis(b.at[1]);
    const dark = f.lobes.length ? depth(f.lobes, b.at) : 0.75 * clamp(1 - long([b.at[0] - axis[0], 0, b.at[2] - axis[2]]) / Math.max(crown * f.outline(h), 0.3));
    return { at: b.at, way, out: unit([b.out[0], b.out[1] + 0.3, b.out[2]]), light: clamp(0.7 + 0.25 * b.out[1] + 0.2 * h - 0.6 * dark, 0.44, 1.12), long: b.long, sway: sway[b.node], phase: phase[b.node], ...(b.face ? { face: b.face } : {}) };
  }), hash(seed, 'order'));
  if (p.tuft) for (const b of buds.filter((_, i) => i % 2 === 0 || s.form === 'tiers')) if (!f.lobes.some((l) => long(less(l.at, b.at)) < l.wide * 0.8)) f.lobes.push({ at: b.at, wide: crown * p.tuft, high: crown * p.tuft * p.flat });
  // (as near as one number for the whole crown comes to what its leaves do)
  const square2 = (y: number): number => (y / height) * (y / height), full = sites.reduce((q, { at }) => q + square2(at[1]) * square2(at[1]), 0), bends = full ? sites.reduce((q, l) => q + l.sway * square2(l.at[1]), 0) / full : sway[kept[0].nodes[kept[0].nodes.length - 1]];
  const t: Tree = { ...f, x: n.x, y: n.y, z: n.z, up: n.up, r, sway, phase, limbs: kept, sites, skin, bends: Math.min(bends, most) };
  of.set(variant, t);
  return t;
}
/** Things in such an order that the first so many of them are always spread over all of it. */
function spread(all: Site[], seed: number): Site[] {
  const n = all.length, out: Site[] = [];
  if (n > 1500) return all.map((s, i) => [s, roll2(seed, i, 0)] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const far = new Float64Array(n).fill(1e9), px = Float64Array.from(all, (s) => s.at[0]), py = Float64Array.from(all, (s) => s.at[1]), pz = Float64Array.from(all, (s) => s.at[2]);
  for (let k = 0, at = n ? Math.floor(roll2(seed, 0, 1) * n) : 0; k < n; k++) {
    out.push(all[at]), (far[at] = -1);
    let best = -1, d = -1;
    for (let i = 0; i < n; i++) {
      if (far[i] < 0) continue;
      const x = px[i] - px[at], y = py[i] - py[at], z = pz[i] - pz[at], q = x * x + y * y + z * z;
      if (q < far[i]) far[i] = q;
      if (far[i] > d) (d = far[i]), (best = i);
    }
    at = best;
  }
  return out;
}
