// Shrubs. First the bush itself, whatever the look: where its twigs end, on a crown of the species' own outline, and the
// stems that reach them, each new twig joining where the way to the root is short and the bend is slight. Every look and
// level then dresses that same bush: cards of leaves at its twigs, or a few round masses that hold the same twigs.
import type { P3 } from '../../geom';
import { clamp, cos, lerp, PI, pow, sin, smooth, TAU } from '../../maths';
import { cross, unit, type Sink } from '../../mesh/build';
import { noise3 } from '../../noise';
import { hash, roll2, stream } from '../../rng';
import { registerGrower } from '../registry';
import type { Grower, Plant, Species } from '../types';
import { about, add, apart, arc, between, blend, button, dot, dyed, GOLD, grey, hoop, Kit, long, mass, skin, spray, square, UP, way } from './kit';
import { DRESS } from './species';

interface Tip {
  at: P3;
  /** The way its twig grows, and the way out of the crown there. */
  way: P3;
  out: P3;
  /** 0 at the outside of the crown, 1 at its heart. */
  deep: number;
}
interface Limb {
  line: P3[];
  r: number[];
}
interface Bush {
  plant: Plant;
  /** The thickest first. */
  limbs: Limb[];
  tips: Tip[];
  /** Its masses, where it has a shape that finding them would lose: flames, a clipped hedge. */
  own?: Clump[];
  /** How long the twigs of leaves are that end at the tips, metres. */
  twig: number;
}

/** The outline of a crown: how wide it is at a height, both 0 to 1. */
const outline = (p: Record<string, number>) => (h: number): number => {
  if (h < p.mid) return lerp(p.foot, 1, sin((h / p.mid) * (TAU / 4)));
  return pow(Math.max(0, 1 - pow((h - p.mid) / (1 - p.mid), p.top)), p.top > 1 ? lerp(1, 0.5, Math.min(1, p.top - 1)) : 1);
};
/** Tips spread evenly over a crown that is turned from its outline, some of them within it. */
function crowned(s: Species, seed: number, plant: Plant, twig: number): Tip[] {
  const p = s.p, f = outline(p), lumps = noise3(hash(seed, 'lumps')), R = plant.crown - twig * 0.45 - plant.height * (p.head ?? 0) * 0.45, lo = plant.clear, H = plant.height * (1 - (p.head ?? 0)) - lo - twig * 0.5, n = p.tips, rows = 40, sum = [0];
  const at = (j: number): [number, number] => [f(j / rows) * R, lo + (j / rows) * H];
  for (let j = 0; j < rows; j++) { const a = at(j), b = at(j + 1); sum.push(sum[j] + ((a[0] + b[0]) / 2 + R * 0.04) * Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]))); }
  const tips: Tip[] = [];
  for (let i = 0, j = 0; i < n; i++) {
    const want = ((i + 0.5) / n) * sum[rows];
    while (sum[j + 1] < want) j++;
    const u = (want - sum[j]) / (sum[j + 1] - sum[j]), a = at(j), b = at(j + 1), turn = i * GOLD + (roll2(seed, i, 1) - 0.5) * 0.5, h: number = lerp(a[1], b[1], u), r = lerp(a[0], b[0], u), l = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) || 1;
    const out = unit(add(way(turn), UP, ((a[0] - b[0]) / l) / Math.max(0.05, (b[1] - a[1]) / l))), deep = p.shell * pow(roll2(seed, i, 2), 1.4), w = way(turn), bump = 1 + p.lobe * lumps(w[0] * 1.6 + 3.1, (h / plant.height) * 2.2, w[2] * 1.6) - p.lobe * 0.35;
    const on = add([0, lo + (h - lo) * lerp(1, bump, 0.35), 0], w, r * bump), heart: P3 = [0, lo + H * 0.35 * (h / plant.height + 0.4), 0];
    tips.push({ at: between(on, heart, deep), way: out, out, deep });
  }
  return tips;
}
/** Stems from the ground to the tips. */
function stemmed(s: Species, seed: number, plant: Plant, tips: Tip[]): Limb[] {
  const p = s.p, crook = noise3(hash(seed, 'crook')), at: P3[] = [], from: number[] = [], gone: number[] = [], dir: P3[] = [], wt: number[] = [], step = plant.height * 0.13;
  const node = (a: P3, parent: number): number => (at.push(a), from.push(parent), gone.push(parent < 0 ? 0 : gone[parent] + apart(a, at[parent])), dir.push(parent < 0 ? UP : unit(add(a, at[parent], -1))), wt.push(0), at.length - 1);
  for (let i = 0; i < p.stems; i++) {
    const w = way((i / p.stems) * TAU + roll2(seed, i, 11) * 1.2), r = plant.crown * p.base * (p.stems > 1 ? 0.5 + 0.5 * roll2(seed, i, 12) : 0), foot = node(add([0, -0.02, 0], w, r), -1);
    let last = foot;
    for (let q = 1; q <= (p.bole ? 3 : 1); q++) last = node(add(add(add(at[foot], UP, plant.height * (p.bole ? (p.bole * q) / 3 : 0.05)), w, p.stems > 1 ? plant.height * 0.02 * q : 0), way(roll2(seed, i, 13) * TAU + q * 2), p.bole ? plant.height * p.crook * 0.5 : 0), last);
  }
  for (const i of tips.map((_, i) => i).sort((a, b) => long(tips[a].at) - long(tips[b].at) || a - b)) {
    const t = tips[i].at;
    let best = 0, least = Infinity;
    for (let q = 0; q < at.length; q++) {
      const d = add(t, at[q], -1), l = long(d), cost = l * (1 + p.stiff * (1 - dot(d, dir[q]) / (l || 1))) + gone[q] * p.short;
      if (cost < least) (least = cost), (best = q);
    }
    const a = at[best], l = apart(a, t), n = Math.max(1, Math.round(l / step)), pull = add(a, dir[best], l * 0.45), lift = add(pull, UP, l * p.arch);
    let last = best;
    for (let q = 1; q <= n; q++) {
      const u = q / n, c = between(between(a, lift, u), between(lift, t, u), u), k = q < n ? plant.height * p.crook : 0;
      last = node(k ? [c[0] + k * crook(c[0] * 7 / plant.height, c[1] * 7 / plant.height, c[2] * 7 / plant.height), c[1] + k * 0.6 * crook(c[1] * 7 / plant.height + 9, c[2] * 7 / plant.height, c[0] * 7 / plant.height), c[2] + k * crook(c[2] * 7 / plant.height, c[0] * 7 / plant.height + 5, c[1] * 7 / plant.height)] : c, last);
    }
    tips[i] = { ...tips[i], way: unit(add(dir[last], tips[i].out, 0.5)) };
    for (let q = last; q >= 0; q = from[q]) wt[q]++;
  }
  // a stem is as thick as all it feeds, and each line of it runs on along its thickest branch
  const most = Math.max(...wt), r = (q: number): number => plant.trunk * pow(wt[q] / most, 0.46), next = new Int32Array(at.length).fill(-1), limbs: Limb[] = [];
  for (let q = 0; q < at.length; q++) if (from[q] >= 0 && (next[from[q]] < 0 || wt[q] > wt[next[from[q]]])) next[from[q]] = q;
  for (let q = 0; q < at.length; q++) if ((from[q] < 0 || next[from[q]] !== q) && wt[q]) {
    const line: P3[] = [], radii: number[] = [];
    if (from[q] >= 0) line.push(at[from[q]]), radii.push(r(q));
    for (let k = q; k >= 0; k = next[k]) line.push(at[k]), radii.push(r(k));
    limbs.push({ line, r: radii });
  }
  return limbs.sort((a, b) => b.r[0] - a.r[0]);
}
/** Canes: whips that all spring from the foot and bend over, with leaves all along them. */
function whipped(s: Species, seed: number, plant: Plant, twig: number): { limbs: Limb[]; tips: Tip[] } {
  const p = s.p, limbs: Limb[] = [], tips: Tip[] = [], n = p.canes, each = Math.max(2, Math.round(p.tips / n)), lines: P3[][] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, turn = i * GOLD + (roll2(seed, i, 21) - 0.5) * 0.6, a = arc({ at: add([0, -0.02, 0], way(turn), plant.crown * p.base * Math.sqrt(u)), turn: turn + (roll2(seed, i, 22) - 0.5) * 0.8, rise: lerp(p.rise, p.lean, u), bend: lerp(p.bend * 0.6, p.bend, u) * (0.8 + 0.4 * roll2(seed, i, 23)), late: p.late, long: lerp(1, p.least, u) * (0.88 + 0.24 * roll2(seed, i, 24)), veer: (roll2(seed, i, 25) - 0.5) * 0.7 }, 8);
    lines.push(a.line);
  }
  // (drawn out to the height and the width the plant is said to have)
  let high = 0, wide = 0;
  for (const l of lines) for (const q of l) (high = Math.max(high, q[1])), (wide = Math.max(wide, Math.sqrt(q[0] * q[0] + q[2] * q[2])));
  const ky = (plant.height - twig * 0.55) / high, kx = (plant.crown - twig * 0.4) / wide;
  lines.forEach((l, i) => {
    const line = l.map((q): P3 => [q[0] * kx, Math.max(q[1] * ky, q[1] < 0 ? -0.02 : 0.02), q[2] * kx]);
    limbs.push({ line, r: line.map((_, j) => plant.trunk * (0.75 + 0.5 * roll2(seed, i, 26)) * lerp(1, 0.3, j / 8)) });
    for (let j = 0; j < each; j++) {
      const t = lerp(p.from, 1, (j + 1) / each) * 8, q = Math.min(7, Math.floor(t - 1e-6)), a = between(line[q], line[q + 1], t - q), d = unit(add(line[q + 1], line[q], -1)), out = unit(add(add(a, [0, plant.height * 0.35, 0], -1), UP, plant.height * 0.1));
      tips.push({ at: a, way: d, out, deep: clamp(1 - Math.sqrt((a[0] * a[0] + a[2] * a[2]) / (plant.crown * plant.crown) + (a[1] * a[1]) / (plant.height * plant.height))) });
    }
  });
  return { limbs, tips };
}
/** How one grows that is several stems from a foot, each clothed in green to the ground: how tall beside its kind, how wide beside what is said, how many stems, how stout each is beside the whole, how far they lie out before they rise, and how far all of it leans one way. */
type Habit = Record<'tall' | 'wide' | 'stems' | 'stout' | 'lies' | 'leans', number>;
const HABITS: readonly Habit[] = [
  { tall: 0.7, wide: 1.15, stems: 5, stout: 0.42, lies: 0.35, leans: 0.35 },
  { tall: 0.12, wide: 2, stems: 7, stout: 0.36, lies: 1, leans: 0.1 },
  { tall: 1, wide: 0.8, stems: 3, stout: 0.5, lies: 0.15, leans: 0.45 },
  { tall: 0.4, wide: 1.6, stems: 6, stout: 0.36, lies: 0.7, leans: 0.6 },
  { tall: 0.3, wide: 1.45, stems: 6, stout: 0.4, lies: 0.6, leans: 0.1 },
];
const habitOf = (variant: number): Habit => HABITS[variant % HABITS.length];
/** Where the middle of a flame is, foot to tip. */
const spine = (c: Clump, t: number): P3 => add(between(c.at, c.to!, t), c.bow ?? [0, 0, 0], 4 * t * (1 - t));
/** Two ways across a flame at a height of it. */
function acrossOf(c: Clump, t: number): [P3, P3, P3] {
  const d = unit(add(spine(c, Math.min(1, t + 0.05)), spine(c, Math.max(0, t - 0.05)), -1)), s = c.side ?? [1, 0, 0], x = unit(add(s, d, -dot(s, d)));
  return [x, cross(x, d), d];
}
/** Several ragged flames from one foot, no two alike: some stand, some lie out over the ground and turn up at their ends. */
function spired(s: Species, seed: number, plant: Plant, twig: number, o: Habit): { limbs: Limb[]; tips: Tip[]; own: Clump[] } {
  const p = s.p, R = plant.crown, blown = roll2(seed, 0, 60) * TAU, rag = noise3(hash(seed, 'rag')), limbs: Limb[] = [], tips: Tip[] = [], own = Array.from({ length: o.stems }, (_, i): Clump => {
    const roll = (q: number): number => roll2(seed, i, q), turn = blown + 1.2 + i * GOLD + (roll(61) - 0.5) * 0.8, w = way(turn), lies = clamp(o.lies + (roll(62) - 0.5) * 0.5 - (i ? 0 : 0.25)), high = plant.height * (i ? lerp(lerp(0.62, 0.95, roll(63)), lerp(0.42, 0.7, roll(63)), lies) : 1), r = R * o.stout * lerp(0.75, 1.1, roll(64)) * (i ? 0.9 : 1), far = R * lerp(0.3, 0.9, i ? lies : lies * 0.5) * lerp(0.8, 1.1, roll(65));
    return { at: add([0, 0, 0], w, R * 0.1), size: [r, high, r], to: add(add([0, high, 0], w, far), way(blown), R * o.leans * lerp(0.6, 1.2, roll(66))), bow: add(add([0, 0, 0], w, far * 0.3 * lies), UP, -high * 0.24 * lies), side: way(turn + TAU / 4) };
  });
  // (drawn out to the width it is said to have)
  const reach = Math.max(...own.flatMap((c) => [0.2, 0.4, 0.6, 0.8, 1].map((t) => { const q = spine(c, t); return Math.sqrt(q[0] * q[0] + q[2] * q[2]) + flame(t) * c.size[0]; }))), kx = R / reach, wide = (v: P3): P3 => [v[0] * kx, v[1], v[2] * kx];
  for (const c of own) (c.at = wide(c.at)), (c.to = wide(c.to!)), (c.bow = wide(c.bow!)), (c.size = [c.size[0] * kx, c.size[1], c.size[2] * kx]);
  const share = own.map((c) => long(add(c.to!, c.at, -1)) * c.size[0]), total = share.reduce((a, b) => a + b, 0);
  own.forEach((c, i) => {
    const line = [0, 0.3, 0.6, 0.88].map((t) => add(spine(c, t), UP, t ? 0 : -0.02)), many = Math.round((p.tips * share[i]) / total);
    limbs.push({ line, r: [1, 0.7, 0.4, 0.12].map((v) => v * plant.trunk * (i ? 0.65 : 1)) });
    for (let q = 0; q < many; q++) {
      const t = lerp(0.03, 1, pow((q + 0.5) / many, 1.1)), a = q * GOLD + i, [x, y, d] = acrossOf(c, t), w = add(add([0, 0, 0], x, cos(a)), y, sin(a)), deep = p.shell * roll2(seed, q, 67 + i), torn = 1 + 0.55 * rag(cos(a) * 1.3 + i * 5.1, t * 4.3, sin(a) * 1.3) + (roll2(seed, q, 75 + i) > 0.86 ? 0.3 : 0), at = add(add(spine(c, t), d, -twig * 0.35 * t), w, Math.max(0.02, (flame(t) * c.size[0] - twig * 0.3) * (1 - deep) * torn));
      tips.push({ at: [at[0], Math.max(at[1], twig * 0.2), at[2]], way: unit(add(add(dyed(d, 0.9), w, lerp(0.75, 0.2, t)), UP, 0.35)), out: unit(add(w, UP, 0.25 + 0.6 * t * t)), deep });
    }
  });
  return { limbs, tips, own };
}
/** How wide a flame is, foot to tip. */
const flame = (t: number): number => (t < 0.32 ? lerp(0.72, 1, sin((t / 0.32) * (TAU / 4))) : pow(Math.max(0, 1 - pow((t - 0.32) / 0.68, 1.5)), 0.75));
const bushes = new Map<string, Bush>();
function bushOf(s: Species, variant: number): Bush {
  const key = `${s.id}/${variant}`, kept = bushes.get(key);
  if (kept) return kept;
  const seed = hash(variant, s.id), r = stream(seed, 'size'), habit = s.p.spires ? habitOf(variant) : undefined, high = r.range(...s.height), height = habit ? lerp(lerp(s.height[0], s.height[1], habit.tall), high, 0.3) : high, plant: Plant = { species: s.id, variant, height, trunk: (height * s.girth) / 2, crown: (height * s.spread * (habit?.wide ?? 1) * r.range(0.9, 1.1)) / 2, clear: height * s.clear, solids: [] }, twig = s.p.twig * lerp(1, height / ((s.height[0] + s.height[1]) / 2), 0.5);
  let b: Bush;
  if (habit) b = { plant, twig, ...spired(s, seed, plant, twig, habit) };
  else if (s.p.canes) b = { plant, twig, ...whipped(s, seed, plant, twig) };
  else {
    const tips = crowned(s, seed, plant, twig);
    b = { plant, twig, limbs: stemmed(s, seed, plant, tips), tips, ...(s.p.flame ? { own: [{ at: [0, 0, 0], size: [plant.crown, height, plant.crown], to: [0, height, 0] }] } : {}) };
  }
  bushes.set(key, b);
  return b;
}

/** So many of a list, spread through it. */
const some = <T>(list: readonly T[], n: number): T[] => (n >= list.length ? list.slice() : Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) / n) * list.length)]));
/** So many tips that stand well apart, those far out first. */
function spaced(tips: readonly Tip[], n: number): Tip[] {
  const far = tips.map((t) => 0.6 + 0.4 * (1 - t.deep)), out: Tip[] = [], near = tips.map(() => Infinity);
  let k = tips.reduce((b, t, i) => (t.at[1] > tips[b].at[1] ? i : b), 0);
  while (out.length < Math.min(n, tips.length)) {
    out.push(tips[k]);
    tips.forEach((t, i) => (near[i] = Math.min(near[i], apart(t.at, tips[k].at) * far[i])));
    k = near.reduce((b, d, i) => (d > near[b] ? i : b), 0);
  }
  return out;
}
/** Tips gathered about so many places, each to the one it is nearest to, and the places moved to the middle of what is theirs. */
function gathered(tips: readonly Tip[], mids: P3[]): { mid: P3; own: Tip[] }[] {
  let sets = mids.map((mid) => ({ mid, own: [] as Tip[] }));
  for (let turn = 0; turn < 5; turn++) {
    const own = sets.map((): Tip[] => []);
    for (const t of tips) {
      let k = 0, near = Infinity;
      for (let q = 0; q < sets.length; q++) {
        const d = apart(t.at, sets[q].mid);
        if (d < near) near = d, k = q;
      }
      own[k].push(t);
    }
    // (nobody has moved: nor will they)
    if (turn && own.every((l, q) => l.length === sets[q].own.length && l.every((t, i) => t === sets[q].own[i]))) break;
    sets = own.map((l, q) => ({ mid: l.length ? l.reduce((a, t) => add(a, t.at, 1 / l.length), [0, 0, 0] as P3) : sets[q].mid, own: l }));
  }
  return sets;
}
interface Clump {
  at: P3;
  size: P3;
  /** Not round but a flame, `at` its foot and this its tip; how far its middle is off the straight way between them, and one way across it. */
  to?: P3;
  bow?: P3;
  side?: P3;
}
/** The round masses that hold the tips of a bush, so many of them, drawn to the very height and width it has. */
function clumps(b: Bush, n: number, of: Record<string, number>): Clump[] {
  const head = of.head ?? 0, flat = of.squash ?? 0.88;
  if (b.own) return some(b.own, Math.max(1, n));
  const sets = gathered(b.tips, spaced(b.tips, n).map((t) => t.at));
  // (spikes of flowers stand above the leaves)
  const p = { ...b.plant, height: b.plant.height * (1 - head * 0.9) }, out = sets.map(({ mid: m, own: l }): Clump => {
    const mean = (f: (t: Tip) => number) => l.reduce((a, t) => a + f(t), 0) / Math.max(1, l.length), r = Math.sqrt(mean((t) => { const d = add(t.at, m, -1); return dot(d, d); })) * 1.06 + b.twig * 0.4;
    return { at: m, size: [r, r * flat, r] };
  });
  // one more in the middle, so that they are one bush and not a bunch of balloons
  if (n > 3 && of.cards > 300) {
    const heart = b.tips.reduce((a, t) => add(a, t.at, 1 / b.tips.length), [0, 0, 0] as P3), r = p.crown * 0.66;
    out[out.length - 1] = { at: heart, size: [r, Math.min(r, (p.height - p.clear) * 0.42), r] };
  }
  // (their places are drawn out until they fill the height and the width it has, their roundness is left)
  let ky = Infinity, kx = Infinity;
  for (const c of out) {
    const q = Math.min(1, (p.crown * 0.92) / c.size[0]), h = Math.min(1, (p.height * 0.62) / c.size[1]);
    c.size = [c.size[0] * q, c.size[1] * Math.min(q, h), c.size[2] * q];
    const w = Math.sqrt(c.at[0] * c.at[0] + c.at[2] * c.at[2]);
    (ky = Math.min(ky, (p.height - c.size[1]) / c.at[1])), w > p.crown * 0.1 && (kx = Math.min(kx, (p.crown - c.size[0]) / w));
  }
  for (const c of out) c.at = [c.at[0] * (kx < 9 ? kx : 1), p.clear > p.height * 0.06 ? Math.max(c.at[1] * ky, c.size[1] * 0.72) : lerp(c.at[1] * ky, Math.min(c.at[1] * ky, c.size[1] * 0.6), clamp(2 - (c.at[1] * ky) / c.size[1])), c.at[2] * (kx < 9 ? kx : 1)];
  return out.sort((a, c) => c.size[0] * c.size[1] - a.size[0] * a.size[1]);
}
/** What is under the spikes of a bush of flowers far off: its crown as one shape of a few faces. */
function cushion(k: Kit, b: Bush, out: Sink): void {
  const p = b.plant, s = k.s.p, f = outline(s), H = p.height * (1 - s.head * 0.5) + 0.03, puff = noise3(hash(k.seed, 'lumps')), at = [0, 1 - pow(0.5, 1.25), 1];
  skin(out, at.map((h, j) => hoop([0, H * (0.15 + h * 0.7) - 0.03, 0], 4, (_, a) => (j === 2 ? 0 : p.crown * 0.7 * Math.max(f(h * 0.94 + 0.02), 0.12) * (1 + 0.22 * puff(cos(a) * 1.6 + 3.1, h * 2.2, sin(a) * 1.6))))), { round: true, tint: (j) => grey(lerp(0.55, 1.05, at[j])), moves: (j) => [swayAt(b, H * at[j]), 0, 0.5] });
}

const shade = (b: Bush, y: number, deep: number): number => lerp(0.34, 1.08, smooth(-0.15, 0.95, y / b.plant.height)) * lerp(1, 0.55, deep);
const swayAt = (b: Bush, y: number): number => 0.09 * b.plant.height * pow(clamp(y / b.plant.height), 1.5);

/** The stems of a bush, as many as show. */
function drawStems(k: Kit, b: Bush, bark: Sink, many: number, fat = k.by(1, 2.1)): void {
  for (const [q, l] of b.limbs.slice(0, many).entries()) {
    const thin = l.r[0] * fat, sides = k.at(thin > 0.05 ? 6 : thin > 0.018 ? 4 : 3, 3, 3), at = k.lod === 2 ? [l.line[0], l.line[l.line.length - 1]] : some(l.line.slice(1, -1), k.at(3, 1, 0)), line = k.lod === 2 ? at : [l.line[0], ...at, l.line[l.line.length - 1]], r = line.map((p) => Math.max(l.r[l.line.indexOf(p)] * fat, b.plant.height * k.at(0.0015, 0.003, 0.006)));
    r[r.length - 1] *= 0.5;
    bark.tube(line, r, sides, (i) => [swayAt(b, line[i][1]), 0, roll2(k.seed, q, 31)], (i) => grey(lerp(0.55, 1, smooth(0, 0.7, line[i][1] / b.plant.height))));
  }
}
/** The lumps of a bush far off: what grows about seven places in it, each as large as nearly all of that; where it has a shape of its own, so many beads to each of its flames. */
function farLumps(b: Bush, head: number): Clump[] {
  if (b.own) return b.own.flatMap((c, _, all) => {
    const n = all.length > 4 ? 1 : all.length > 1 ? 2 : 4;
    return Array.from({ length: n }, (_, q): Clump => {
      const t = (q + 0.45) / n, r = flame(t) * c.size[0], d = acrossOf(c, t)[2], half = (long(add(c.to!, c.at, -1)) / n) * 0.62, flat = Math.max(r, half * Math.sqrt(d[0] * d[0] + d[2] * d[2]));
      return { at: spine(c, t), size: [flat, Math.max(r * 0.8, half * d[1]), flat], to: d };
    });
  });
  const lumps = gathered(b.tips, spaced(b.tips, 7).map((t) => t.at)).filter((l) => l.own.length).map(({ mid, own }): Clump => {
    const out = (f: (d: P3) => number): number => Math.sqrt(own.reduce((a, t) => a + f(add(t.at, mid, -1)), 0) / own.length) * 2.3 + b.twig * 0.6, r = out((d) => (d[0] * d[0] + d[2] * d[2]) / 2);
    return { at: mid, size: [r, Math.max(out((d) => d[1] * d[1]), r * 0.5), r] };
  });
  // (spikes of flowers stand above the leaves, all of them together)
  if (head) lumps[0] = { at: [0, b.plant.height * (1 - head * 0.85), 0], size: [b.plant.crown * 0.9, b.plant.height * head * 0.9, b.plant.crown * 0.9], to: UP };
  return lumps;
}
/** A bush far off: each lump of it a few cards as large as it is, that cross in its middle along the way it stands out of the bush, so many of them in flower. Its outline is that of the bush near by, from wherever one looks. */
function drawFar(k: Kit, b: Bush, leaves: Sink, flowers: Sink | undefined, many: number, bloom: number): void {
  const head = k.s.p.head ?? 0, lumps = farLumps(b, head), heart: P3 = [0, b.plant.height * 0.25, 0];
  let n = 0;
  lumps.forEach((c, i) => {
    const out = unit(add(add(c.at, heart, -1), UP, c.size[1] * 0.3)), go = c.to ?? unit(add(out, UP, 0.5)), x = about(square(go), go, roll2(k.seed, i, 41) * TAU), y = cross(go, x), mine = Math.floor(((i + 1) * many) / lumps.length) - n, across = mine > 2 ? mine - 1 : mine, reach = (d: P3): number => (k.s.p.airy ?? 1.05) / long([d[0] / c.size[0], d[1] / c.size[1], d[2] / c.size[2]]);
    for (let q = 0; q < mine; q++, n++) {
      const a = (q / across) * PI, side0 = add(add([0, 0, 0], x, cos(a)), y, sin(a)), up = q < across ? go : cross(go, side0), side = dot(cross(side0, up), out) < 0 ? dyed(side0, -1) : side0, high = reach(up), wide = reach(side), v = shade(b, c.at[1] + c.size[1] * 0.4, 0) * (0.74 + 0.2 * roll2(k.seed, n, 45)), s0 = swayAt(b, c.at[1]), blooms = flowers && (head ? !i : Math.floor(((n + 1) * bloom) / many) > Math.floor((n * bloom) / many));
      spray(blooms ? flowers : leaves, add(c.at, up, -high), up, side, high * 2, wide * 2, unit(add(out, cross(side, up), 0.35)), grey(v * 0.72), grey(v * 1.05), [s0 * 0.7, 0, 0.5], [s0, 0.02, roll2(k.seed, i, 46)]);
    }
  });
}
/** Twigs with leaves at the tips, as cards. */
function drawTwigs(k: Kit, b: Bush, leaves: Sink, many: number, o: { open: number; aspect: number; size?: number; hang?: number }): void {
  const each = many / b.tips.length, full = Math.sqrt((k.s.p.cards || many) / many), len = b.twig * lerp(1, full, 0.8) * (o.size ?? 1), over = len - b.twig;
  let owed = 0;
  b.tips.forEach((t, i) => {
    owed += each;
    for (let j = 0; owed >= 1; j++, owed--) {
      const roll = (q: number) => roll2(k.seed, i * 16 + j, q), turn = j * GOLD + roll(41) * TAU, x = square(t.way), y = cross(t.way, x), side0 = add(add([0, 0, 0], x, cos(turn)), y, sin(turn)), lay = j ? o.open * (0.65 + 0.7 * roll(42)) : 0.15;
      let d = unit(add(add(add([0, 0, 0], t.way, cos(lay)), side0, sin(lay)), [0, -1, 0], o.hang ?? 0));
      if (dot(d, t.out) < 0) d = unit(add(d, t.out, -dot(d, t.out) * 1.4));
      const foot = add(add(t.at, t.way, -b.twig * (j ? 0.15 + 0.55 * roll(43) : 0.3)), d, -over * 0.7), end = add(foot, d, len), c = cross(d, t.out), flat = dot(c, c) > 0.02 ? unit(c) : side0, face = about(flat, d, (roll(44) - 0.5) * 1.7), v = shade(b, (foot[1] + end[1]) / 2, t.deep) * (0.88 + 0.24 * roll(45)), s0 = swayAt(b, Math.max(0, foot[1])), ground = Math.max(0, 0.02 - end[1]);
      spray(leaves, add(foot, UP, ground), d, face, len, len * o.aspect, unit(add(add(t.out, UP, 0.15), cross(face, d), dot(cross(face, d), t.out) < 0 ? -0.25 : 0.25)), grey(v * 0.62), grey(v), [s0, 0.004, roll(46)], [s0 + 0.02, Math.min(0.05, len * 0.08), roll(46)]);
    }
  });
}
/** A mass far off: a tub of a few faces with a lid to it, a dozen triangles. */
function tub(k: Kit, out: Sink, b: Bush, c: Clump, v: number, i: number): void {
  const [x, y, z] = c.at, h = c.size[1], cut = k.look.leaves === 'shards';
  // (of shards no two are alike, or a heath is a yard full of boxes)
  const off = (j: number, e: number): number => (cut ? 0.84 + 0.28 * roll2(k.seed, i * 16 + j * 4 + (e % 4), 49) : 1);
  skin(out, [[-0.8, 0.82], [0.3, 1], [1, 0]].map(([q, r], j) => hoop([x, Math.max(-0.03, y + h * q), z], 4, (e) => c.size[0] * r * 1.15 * off(j, e)).map((p): P3 => { const a = i * 0.9, d = add(p, c.at, -1); return [x + d[0] * cos(a) - d[2] * sin(a), p[1], z + d[0] * sin(a) + d[2] * cos(a)]; })), { round: true, tint: (j) => grey(v * lerp(0.74, 1.14, smooth(-0.1, 0.9, (y + h * [-0.8, 0.3, 1][j]) / b.plant.height)) * [0.84, 0.98, 1.05][j]), moves: (j) => [swayAt(b, Math.max(0, y + h * (j - 1))), 0.01, roll2(k.seed, i, 48)] });
}
/** The same bush as round masses: what of one lies within another is left out. */
function drawMasses(k: Kit, b: Bush, leaves: Sink, list: Clump[], cuts: (i: number) => number, rough: number, all = list): void {
  const lumps = noise3(hash(k.seed, 'mass')), sharp = k.look.facet, cut = k.look.leaves === 'shards';
  list.forEach((c, i) => {
    const v = 0.96 + 0.08 * roll2(k.seed, i, 47), f = 1.9 + 0.2 * i, from = leaves.idx.length;
    if (k.lod === 2 && !c.to) return tub(k, leaves, b, c, v, i);
    if (c.to) {
      const rows = k.at(sharp ? 6 : 9, 4, 2), sides = k.at(sharp ? 7 : 12, 6, 4), torn = rough * (c.bow ? 4 : 1.5);
      return skin(leaves, Array.from({ length: rows + 1 }, (_, j) => {
        const t = j / rows, mid = spine(c, t), [x, y] = acrossOf(c, t);
        return Array.from({ length: sides }, (_, q): P3 => {
          const a = (q / sides) * TAU, r = j === rows ? 0 : flame(t) * c.size[0] * k.at(1, 1.05, 1.15) * (c.bow && k.lod < 2 && j ? (j % 2 ? 1.1 : 0.86) : 1) * (1 + torn * lumps(cos(a) * 1.7 + i * 3.3, t * 3.5, sin(a) * 1.7) + (sharp ? 0.09 * ((q + j) % 2) : 0)), v = add(add(mid, x, cos(a) * r), y, sin(a) * r);
          return [v[0], Math.max(v[1], -0.02), v[2]];
        });
      }), { round: true, uv: (j, q) => [(q / sides) * TAU * c.size[0], (j / rows) * c.size[1]], tint: (j) => grey(v * lerp(0.62, 1.12, j / rows)), moves: (j) => [swayAt(b, (j / rows) * c.size[1]), 0.01, roll2(k.seed, i, 48)] });
    }
    // (crumpled, where all the light on it goes by how it lies)
    mass(leaves, c.at, [c.size[0], 0, 0], [0, c.size[1], 0], [0, 0, c.size[2]], cut ? (k.lod || all.length > 3 ? 1 : 2) : cuts(i), { lump: (w) => 1 + rough * lumps(w[0] * f + i * 3.3, w[1] * f, w[2] * f) + (cut ? 0.12 * lumps(w[0] * 5.3 + i * 7.1, w[1] * 5.3, w[2] * 5.3) : 0), tint: (p, n) => grey(v * lerp(sharp ? 0.6 : 0.62, 1.12, smooth(-0.1, 0.9, p[1] / b.plant.height)) * lerp(0.74, 1.05, smooth(-0.9, 0.5, n[1]))), moves: (p) => [swayAt(b, Math.max(0, p[1])), 0.01, roll2(k.seed, i, 48)] });
    const kept = leaves.idx.splice(from), within = (q: number): boolean => {
      const x = leaves.pos[q * 3], y = leaves.pos[q * 3 + 1], z = leaves.pos[q * 3 + 2];
      return y < -0.05 || all.some((d) => d !== c && !d.to && ((x - d.at[0]) * (x - d.at[0])) / (d.size[0] * d.size[0]) + ((y - d.at[1]) * (y - d.at[1])) / (d.size[1] * d.size[1]) + ((z - d.at[2]) * (z - d.at[2])) / (d.size[2] * d.size[2]) < 0.8);
    };
    for (let q = 0; q < kept.length; q += 3) if (!(within(kept[q]) && within(kept[q + 1]) && within(kept[q + 2]))) leaves.idx.push(kept[q], kept[q + 1], kept[q + 2]);
  });
}
/** Where a way out of a mass comes through its skin, seen from outside: places for flowers and berries. */
function upon(list: Clump[], seed: number, n: number, low: number): { at: P3; out: P3 }[] {
  const found: { at: P3; out: P3 }[] = [];
  for (let i = 0; found.length < n && i < n * 6; i++) {
    const c = list[i % list.length], u = lerp(low, 1, roll2(seed, i, 52)), w = way(i * GOLD + roll2(seed, i, 51), 0);
    if (c.to) {
      const t = lerp(0.12, 0.9, roll2(seed, i, 52));
      found.push({ at: add(spine(c, t), w, flame(t) * c.size[0] * 0.97), out: unit(add(w, UP, 0.35)) });
      continue;
    }
    const o: P3 = [w[0] * Math.sqrt(1 - u * u), u, w[2] * Math.sqrt(1 - u * u)], at: P3 = [c.at[0] + o[0] * c.size[0] * 0.95, c.at[1] + o[1] * c.size[1] * 0.95, c.at[2] + o[2] * c.size[2] * 0.95];
    if (at[1] > 0.03 && list.every((d) => d === c || ((at[0] - d.at[0]) * (at[0] - d.at[0]) + (at[2] - d.at[2]) * (at[2] - d.at[2])) / (d.size[0] * d.size[0]) + ((at[1] - d.at[1]) * (at[1] - d.at[1])) / (d.size[1] * d.size[1]) > 0.85)) found.push({ at, out: o });
  }
  return found;
}

/** A splinter of three corners that stands up out of what it grows from, dark at its foot. */
function splinter(k: Kit, b: Bush, out: Sink, foot: P3, up: P3, l: number, wide: number, i: number, v: number): void {
  const side = about(square(up), up, roll2(k.seed, i, 71) * TAU), face = unit(add(cross(side, up), UP, 0.5)), s0 = swayAt(b, Math.max(0, foot[1])), n = out.count;
  for (const q of [-0.5, 0.5]) out.vertex(add(foot, side, wide * q), face, [q + 0.5, 0], grey(v * 0.55), [s0, 0, 0.5]);
  out.vertex(add(foot, up, l), face, [0.5, 1], grey(v * 1.1), [s0 + 0.02, 0.02, roll2(k.seed, i, 72)]), out.tri(n, n + 1, n + 2);
}
/** A low peak that rises from the skin of a mass, lit as that is and as broad from every side: what stood off it by itself would be a spike to whoever sees it from its edge. */
function peak(k: Kit, b: Bush, to: Sink, at: P3, out: P3, l: number, i: number): void {
  const x = square(out), y = cross(out, x), a0 = roll2(k.seed, i, 71) * TAU, foot = add(at, out, -0.3 * l), move: P3 = [swayAt(b, Math.max(0, at[1])), 0.01, roll2(k.seed, i, 72)], v = lerp(0.6, 1.12, smooth(-0.1, 0.9, at[1] / b.plant.height)) * lerp(0.74, 1.05, smooth(-0.9, 0.5, out[1])), n = to.count;
  for (let e = 0; e < 3; e++) { const a = a0 + (e * TAU) / 3; to.vertex(add(add(foot, x, 0.85 * l * cos(a)), y, 0.85 * l * sin(a)), out, [e * 0.5, 0], grey(v), move); }
  to.vertex(add(at, unit(add(out, UP, 0.25)), 0.26 * l), out, [0.5, 1], grey(v * 1.08), move);
  for (let e = 0; e < 3; e++) to.tri(n + e, n + ((e + 1) % 3), n + 3);
}
/** What is no higher than a knee, of shards: no lump, but an open tuft of splinters that point up, and at its edge outward. `bloom`: how many in ten are of its flowers. */
function tuft(k: Kit, b: Bush, leaves: Sink, flowers: Sink | undefined, bloom: number): void {
  const n = k.at(120, 44, 15), H = b.plant.height, R = b.plant.crown;
  for (let i = 0; i < n; i++) {
    const u = Math.sqrt((i + 0.5) / n), o = way(i * GOLD), roll = (q: number): number => roll2(k.seed, i, q), l = H * lerp(1.15, 0.7, u * u) * (0.7 + 0.5 * roll(73));
    splinter(k, b, flowers && roll(74) * 10 < bloom ? flowers : leaves, [o[0] * u * R * 0.85, -0.02, o[2] * u * R * 0.85], unit(add(add(UP, o, u * 0.75), way(roll(75) * TAU), 0.32)), l, Math.min(l * k.at(0.5, 0.5, 0.9), R * k.at(0.2, 0.33, 0.9)) * (0.75 + 0.5 * roll(76)), i, 1.25 + 0.3 * roll(77));
  }
}

/** Whether a bush is known from afar by its flowers' own shapes: a heath that is all bloom, spikes that stand above the leaves. */
const whole = (f: { share?: number }, p: Record<string, number>): boolean => (f.share ?? 0) > 0.5 || !!p.head;

const shrub: Grower = {
  plant: (s, variant) => bushOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const b = bushOf(s, variant), k = new Kit(s, variant, look, lod), p = s.p, d = DRESS[s.id], bark = k.part('bark', { color: d.bark, kind: 'matte', surface: s.bark });
    const stems = Math.round(k.by(p.show, Math.min(p.show, p.few)));
    if (k.drawn) {
      const twigs = d.bare && lod < 2 ? k.part('twigs', { color: d.bark, kind: 'matte', both: true, picture: 'bare' }) : undefined, leaves = k.leaves(), cards = Math.round(k.at(p.cards * k.by(1, 0.45), Math.min(125, p.cards * 0.34), 0));
      drawStems(k, b, bark, k.at(stems, Math.min(stems, 4), Math.min(p.few, s.clear > 0.1 ? 2 : 1)));
      if (lod === 2) {
        const f = d.flower, share = f?.share ?? 0, many = Math.floor((40 - k.spent) / 2);
        drawFar(k, b, leaves, f && k.part('flowers', { color: f.color, ...(f.turns ? { turns: f.turns } : {}), share, kind: 'leaf', picture: f.picture ?? 'blossom' }), many, f && whole(f, p) ? Math.round(many * share) : 0);
        return k.mesh({ ...b.plant, boughs: k.at(0.98, 0.98, 0.965) });
      }
      if (twigs) { const n = k.at(40, 16, 0); drawTwigs(k, { ...b, tips: some(b.tips, n) }, twigs, n, { open: 0.5, aspect: 0.8, size: 1.7 * Math.sqrt(k.at(40, 26, 0) / p.cards) }); }
      if (d.flower) {
        // (one tint cannot be right for a part that is white in May and red in September: from a little way off, such flowers only colour the leaves)
        const f = d.flower, solid = f.berry || f.umbel, part = k.part('flowers', { color: f.color, ...(f.turns ? { turns: f.turns } : {}), kind: solid ? 'matte' : 'leaf', both: true, ...(solid ? {} : { picture: f.picture ?? 'blossom' }), share: f.share ?? 0.1 }), n = Math.round(k.at(f.many * k.by(1, f.umbel ? 1 : 0.6), whole(f, p) ? Math.max(18, (f.share ?? 0) * 110) : f.turns ? 0 : f.many * 0.24, 0)), high = [...b.tips].filter((t) => t.deep < 0.45 && t.out[1] > (f.low ?? -0.3)), size = Math.min(f.size * k.by(1, 1.4) * k.at(1, whole(f, p) ? 1.7 : 1.2, 0), b.plant.height * 0.6);
        const on = some(high, n);
        for (let i = 0; i < n; i++) {
          // (more flowers than twigs: a second and a third sit lower along the same ones)
          const t = on[i % on.length], round = Math.floor(i / on.length), at = add(add(t.at, t.way, b.twig * ((f.berry ? 0.15 : 0.35) - 0.45 * round)), way(i * GOLD), b.twig * 0.4 * Math.min(1, round)), v = shade(b, at[1], 0) * (0.95 + 0.2 * roll2(k.seed, i, 54)), out = unit(add(t.out, UP, 0.3)), s0 = swayAt(b, at[1]);
          if (f.umbel) for (let q = 0; q < 4; q++) {
            // four small plates to a head, near enough level
            const face = unit(add(add(UP, t.out, 0.75), way(i * 2.3), 0.2)), x = square(face), y = cross(face, x), a = q * 2.09 + i, c = add(add(at, UP, size * 0.5), add(add([0, 0, 0], x, cos(a)), y, sin(a)), q ? size * 0.3 : 0);
            (part.moves = [s0, 0.02, roll2(k.seed, i, 55)]), (part.tint = grey(v * 1.05)), button(part, add(c, face, q ? 0 : size * 0.05), face, size * (q ? 0.26 : 0.3), 5, 0.22, grey(v * 0.8));
          } else if (f.berry && !lod) for (let q = 0; q < 3; q++) part.moves = [s0, 0.02, roll2(k.seed, i, 55)], (part.tint = grey(v)), button(part, add(at, add(way(q * 2.1 + i), t.out, 0.8), size * 1.4), out, size, 4, 0.9, grey(v * 0.55));
          else {
            const w = unit(add(t.way, out, 0.8)), c = cross(w, out), side = dot(c, c) > 0.02 ? unit(c) : square(w);
            spray(part, add(at, w, -size * 0.4), w, about(side, w, (roll2(k.seed, i, 56) - 0.5) * 1.6), size, size * (f.aspect ?? 0.8), out, grey(v * 0.8), grey(v * 1.1), [s0, 0, 0.5], [s0 + 0.02, 0.02, roll2(k.seed, i, 55)]);
          }
        }
      }
      // (the leaves take what is left of what a bush may cost)
      drawTwigs(k, b, leaves, Math.min(cards, Math.floor((k.at(1490, 348, 0) - k.spent) / 2)), { open: p.open, aspect: p.aspect, hang: p.hang ?? 0 });
      return k.mesh({ ...b.plant, boughs: k.at(0.98, 0.98, 0.965) });
    }
    const leaves = k.leaves({ surface: 'leaf' }), f = d.flower, bloom = f && (f.share ?? 0) > 0.5;
    // (a triangle of white blossom is as large as many flowers with the leaves between them, or it is a hole that the sky shows through)
    const white = look.leaves === 'shards' && !!f && !bloom && !p.head && parseInt(f.color.slice(5), 16) > 200, among = (c: string, q: number): string => (white ? blend(s.leaves[q] ?? c, c, 0.2) : c);
    const flowers = f && k.part('flowers', { color: among(f.color, 1), ...(f.turns ? { turns: f.turns.map((c, q) => (c === null || (q === 3 && !s.leaves[3]) ? null : among(c, q))) as NonNullable<typeof f.turns> } : {}), share: (f.share ?? 0.1) * (bloom || p.head ? 1 : 0.4), kind: 'matte' });
    if (lod === 2 && (p.sheaf || p.head)) {
      // (what bristles near by bristles far off)
      const H = b.plant.height, l = p.sheaf ? some(b.limbs, 11).map((q) => [q.line[0], q.line[q.line.length - 1]]) : Array.from({ length: 8 }, (_, i): P3[] => { const u = Math.sqrt((i + 0.5) / 8), o = way(i * GOLD); return [[o[0] * u * b.plant.crown * 0.5, H * 0.3, o[2] * u * b.plant.crown * 0.5], [o[0] * u * b.plant.crown, H * lerp(1, 0.7, u), o[2] * u * b.plant.crown]]; });
      l.forEach((q, i) => (p.sheaf && i % 4 !== 1 ? leaves : flowers!).tube(q, [H * 0.055, 0], 3, (j) => [j * swayAt(b, H), 0, roll2(k.seed, i, 26)], (j) => grey(j ? 1.1 : 0.7)));
      if (p.head) cushion(k, b, leaves);
      return k.mesh({ ...b.plant, boughs: k.at(0.98, 0.98, 0.965) });
    }
    if (p.sheaf) {
      // a sheaf of whips has no masses: each cane is a thick green blade, and its flowers sit along it
      const show = some(b.limbs, k.at(p.sheaf, 9, 0));
      show.forEach((l, i) => leaves.tube(some(l.line, k.at(5, 3, 0)), k.at([0.6, 0.9, 1, 0.75, 0], [0.6, 1, 0], []).map((v) => v * b.plant.height * k.at(0.026, 0.05, 0)), k.at(4, 4, 3), (q) => [swayAt(b, b.plant.height * 0.25 * q), 0, roll2(k.seed, i, 26)], (q) => grey(lerp(0.6, 1.1, q / 4) * (0.9 + 0.2 * roll2(k.seed, i, 27)))));
      if (f) for (let i = 0; i < k.at(58, 16, 0); i++) { const l = show[i % show.length].line, t = lerp(3, 7.7, roll2(k.seed, i, 28)), q = Math.min(7, Math.floor(t)), at = between(l[q], l[q + 1], t - q), o = way(i * GOLD, 0.2); flowers!.moves = [swayAt(b, at[1]), 0, 0.5], button(flowers!, add(at, o, b.plant.height * 0.024), o, f.size * k.at(0.36, 0.5, 0), 5, 0.7, grey(0.85)); }
      return k.mesh({ ...b.plant, boughs: k.at(0.98, 0.98, 0.965) });
    }
    if (look.leaves === 'shards' && s.height[1] <= 1 && !p.head) {
      // (what sheds its leaves has its wood in it, or nothing were left in winter)
      if (d.bare) drawStems(k, b, bark, k.at(Math.min(p.show, 10), Math.min(p.show, 5), 0));
      return tuft(k, b, leaves, flowers, bloom ? 4.5 : 0), k.mesh({ ...b.plant, boughs: k.at(0.98, 0.98, 0.965) });
    }
    const great = clumps(b, k.at(p.lumps, Math.min(p.lumps, b.own ? 5 : 3), s.clear > 0.1 ? 2 : 3), p).map((c): Clump => {
      // (from some way off the lower ones of shards go down before its stems, or it is a hat on a stick)
      const low = c.at[1] - c.size[1], by = look.leaves === 'shards' && lod && s.clear > 0.1 && !c.to && low > 0 && low < 0.5 * b.plant.height ? low * k.at(0, 0.3, 0.42) : 0;
      return by ? { ...c, at: [c.at[0], c.at[1] - by, c.at[2]], size: [c.size[0], c.size[1] + by, c.size[2]] } : c;
    });
    // (small puffs on the shoulders of the great ones: a crown of a few balls alone is a bunch of balloons)
    const list = lod || b.own || look.facet ? great : [...great, ...upon(great, hash(k.seed, 'puffs'), 8, 0.05).map(({ at, out }, i): Clump => { const r = great[i % great.length].size[0] * lerp(0.36, 0.52, roll2(k.seed, i, 64)); return { at: add(at, out, -r * 0.45), size: [r, r * 0.85, r] }; })];
    // (first those that come out of the ground and keep within its leaves above their lowest: none sticks out of a smooth crown, nor loops out of it and in again. One whose leaves reach the ground does without the rest)
    const foot = Math.min(...great.map((c) => c.at[1] - c.size[1])), within = (p: P3): boolean => great.some((c) => { const q = add(p, c.at, -1).map((v, i) => v / c.size[i]) as P3; return !c.to && dot(q, q) < 0.9; });
    const over = new Map(b.limbs.map((l) => [l, l.line.filter((p) => p[1] > foot + 0.2 * great[0].size[1] && !within(p)).length + (within(l.line[l.line.length - 1]) ? 0 : l.line.length) + (l.line[0][1] > b.plant.height * 0.08 ? 100 : 0)])), limbs = [...b.limbs].sort((x, y) => over.get(x)! - over.get(y)!);
    drawStems(k, { ...b, limbs: d.bare || s.clear > 0.1 ? limbs : limbs.filter((l) => !over.get(l)) }, bark, k.at(d.bare ? Math.min(p.show, 10) : Math.min(stems, 7), d.bare ? Math.min(p.show, 5) : Math.min(p.few, 2), s.clear > 0.1 ? 1 : 0));
    // (a heath in flower is more flower than leaf: whole masses of it are)
    // (the great ones round, so far as there are triangles for it once each of the rest has the fewest it can)
    const fine = (i: number): number => (lod || (look.facet && i) || k.spent + 300 + 70 * (list.length - i) + (f ? 220 : 0) > 1480 ? 1 : 2), rough = look.facet ? 0.3 : 0.09;
    if (bloom) drawMasses(k, b, flowers!, list.filter((_, i) => i % 3 !== 1), fine, rough, list), drawMasses(k, b, leaves, list.filter((_, i) => i % 3 === 1), fine, rough, list);
    else drawMasses(k, b, leaves, list, fine, rough);
    // (and in places the skin of what is higher rises, or it would be a boulder)
    if (look.leaves === 'shards' && !p.head) upon(list, hash(k.seed, 'splinters'), k.at(14, 6, Math.min(3, Math.floor((40 - k.spent) / 3))), 0).forEach(({ at, out }, i) => peak(k, b, leaves, at, out, b.plant.height * lerp(0.12, 0.2, roll2(k.seed, i, 78)), i));
    // (what is white in May and black in September is not drawn where one tint has to do for all the year)
    if (f && !bloom && (!lod || !f.turns || p.head)) {
      // (on a crumpled skin a round button is a ball that somebody threw there: twice as many small splinters)
      const cut = look.leaves === 'shards' && !p.head && !f.umbel, many = Math.round(k.at(Math.min(k.s.p.head ? 20 : 34, f.many * 0.42), p.head ? 6 : 8, 0)) * (cut ? 2 : 1), size = f.size * (f.berry ? 2.4 : 0.42) * (lod && !p.head ? 1.7 : 1) * (cut ? 0.66 : 1);
      upon(list, hash(k.seed, 'flowers'), many, f.low ?? -0.1).forEach(({ at, out }, i) => {
        const z = size * (0.75 + 0.5 * roll2(k.seed, i, 58)), v = grey(1.05);
        flowers!.moves = [swayAt(b, at[1]), 0, roll2(k.seed, i, 57)], (flowers!.tint = v);
        if (p.head) { const d = unit(add(out, UP, 0.9)), l = b.plant.height * p.head * lerp(0.75, 1.15, roll2(k.seed, i, 59)); leaves.moves = flowers!.moves, leaves.tube([add(at, d, -l * 0.1), add(at, d, l * 0.38)], [0.012, 0.012], 3), flowers!.tube([add(at, d, l * 0.35), add(at, d, l * 0.55), add(at, d, l)], [0.01, l * 0.13, 0], lod ? 3 : 5, undefined, (q) => grey(1 + 0.1 * q)); }
        else if (f.umbel) button(flowers!, at, unit(add(UP, out, 0.6)), z * 2, lod ? 5 : 8, 0.28, grey(0.84));
        else button(flowers!, at, out, z, cut ? 3 : lod ? 4 : 6, f.berry ? 0.9 : white ? 0.35 : 0.55, grey(0.84));
      });
    }
    return k.mesh({ ...b.plant, boughs: k.at(0.98, 0.98, 0.965) });
  },
};
registerGrower('shrub', shrub);

// ---- a hedge ---------------------------------------------------------------------------------------------
/** A length of hedge along x that its like joins at both ends: `p.unit` metres of it, whatever its height. */
const hedgeOf = (s: Species, variant: number): Plant => {
  const height = stream(hash(variant, s.id), 'size').range(...s.height), unit = s.p.unit;
  return { species: s.id, variant, height, trunk: height * s.girth * 0.5, crown: unit / 2, clear: 0, solids: [{ shape: 'box', at: [0, 0, 0], size: [unit, height * 0.95, s.p.deep], yaw: 0 }] };
};
const hedge: Grower = {
  plant: hedgeOf,
  mesh(s, variant, { look, lod }) {
    const p = hedgeOf(s, variant), k = new Kit(s, variant, look, lod), d = DRESS[s.id], leaves = k.leaves(k.drawn ? {} : { surface: 'leaf' }), bark = k.part('bark', { color: d.bark, kind: 'matte', surface: s.bark }), L = s.p.unit / 2, D = s.p.deep / 2, H = p.height, wave = noise3(hash(k.seed, 'clip')), twig = s.p.twig;
    // its outline across: a little wider at the foot than at the top, the corners rounded by the shears; the same at both ends of every length, so that any two meet
    const tall = (x: number): number => H * (0.93 + 0.07 * (1 - (x / L) * (x / L)) * (0.5 + 0.9 * wave(x * 2, 1, 1))), across = (a: number): [number, number] => { const c = cos(a), u = sin(a), q = 3.2, m = pow(pow(Math.abs(c), q) + pow(Math.abs(u), q), -1 / q); return [c * m, u * m]; };
    const at = (x: number, a: number, puff: number): P3 => { const [z, y] = across(a), end = 1 - (x / L) * (x / L), bump = 1 + puff * end * wave(x * 2.1, a * 1.4, 4); return [x, Math.max(-0.05, (-0.04 + 1.04 * smooth(-0.55, 1, y)) * tall(x) * lerp(1, bump, 0.5)), z * D * lerp(1, 0.86, smooth(0, 1, y)) * bump]; };
    // clipped so close that no light comes through: a shape for the far levels and the simple looks, and a dark heart behind the leaves of the others
    const block = (out: Sink, in_: number, dark: number): void => {
      const full = in_ === 1, cols = full ? k.at(look.facet ? 7 : 10, 4, 1) : k.at(3, 1, 1), rows = full ? k.at(12, 6, 6) : k.at(6, 6, 4), a0 = -0.6, a1 = PI + 0.6, puff = k.at(look.facet ? 0.5 : 0.36, 0.2, 0);
      const rowsOf = Array.from({ length: cols + 1 }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => at(lerp(-L, L, i / cols) + (look.facet && i && i < cols ? 0.08 * (roll2(k.seed, i, j) - 0.5) : 0), lerp(a1, a0, j / rows), puff)).map((q): P3 => [q[0], q[1] * lerp(in_, 1, 0.5), q[2] * in_]));
      const tint = (q: P3): P3 => grey(dark * lerp(0.5, 1.1, smooth(0, H, q[1])));
      const from = out.count;
      skin(out, rowsOf, { uv: (i, j) => [rowsOf[i][j][0], rowsOf[i][j][1] + rowsOf[i][j][2]], tint: (i, j) => tint(rowsOf[i][j]), moves: () => [0.01, 0.01, 0.3] });
      // (lit as if it went on past its ends, as it does where another joins it)
      for (const i of [0, cols]) for (let j = 0; j <= rows; j++) { const q = (from + i * (rows + 1) + j) * 3, n = unit([0, out.nor[q + 1], out.nor[q + 2]]); (out.nor[q] = 0), (out.nor[q + 1] = n[1]), (out.nor[q + 2] = n[2]); }
      // its ends are closed for the last length of the line
      for (const i of [0, cols]) { const f = out.count, r = rowsOf[i], n: P3 = [i ? 1 : -1, 0, 0]; out.vertex([r[0][0], H * 0.45, 0], n, [0, 0], grey(0.7)); for (const q of r) out.vertex(q, n, [q[2], q[1]], tint(q)); for (let j = 0; j < rows; j++) i ? out.tri(f, f + 1 + j, f + 2 + j) : out.tri(f, f + 2 + j, f + 1 + j); }
    };
    if (!k.drawn) return block(leaves, 1, 1), k.mesh({ height: H });
    block(k.part('core', { color: s.leaves[1], turns: s.leaves, share: 0, kind: 'matte' }), k.at(0.74, 0.74, 0.8), k.at(0.36, 0.36, 0.5));
    const total = k.at(Math.round(k.by(560, 330)), 140, 12), size = k.at(twig * k.by(1, 1.25), twig * 1.7, H * 0.78);
    for (let i = 0; i < total; i++) {
      // (so few that they are dealt out one by one: to either side and along the top)
      const far = lod === 2, x = lerp(-L, L, far ? ((i / 3 | 0) + 0.5) / 4 : (i + 0.5) / total), g = (i * 0.618034 + 0.2 * roll2(k.seed, i, 1)) % 1, a = far ? [0.42, PI - 0.42, PI / 2][i % 3] : g < 0.36 ? lerp(-0.6, 0.72, g / 0.36) : g < 0.72 ? lerp(PI + 0.6, PI - 0.72, (g - 0.36) / 0.36) : lerp(0.72, PI - 0.72, (g - 0.72) / 0.28), deep = lod ? 0 : 0.5 * roll2(k.seed, i, 2) * roll2(k.seed, i, 3), on = at(x, a, 0.12), out = unit([(roll2(k.seed, i, 4) - 0.5) * 0.5, on[1] / H - 0.45 + 0.4 * Math.max(0, sin(a)), (on[2] / D) * 0.8]), side: P3 = [1, 0, 0], d = unit(add(far ? add(UP, out, 0.2) : add(out, UP, 0.55), side, (roll2(k.seed, i, 5) - 0.5) * 1.1)), foot = add(add(on, out, size * (far ? 0.03 : -0.12 - deep)), d, -size * (!far ? 0.45 : i % 3 === 2 ? 0.8 : 0.55)), c = cross(d, out), v = lerp(0.6, 1.08, smooth(0, H, on[1])) * lerp(1, 0.55, deep * 2) * (0.88 + 0.24 * roll2(k.seed, i, 6)), ground = Math.max(0, 0.01 - foot[1] - Math.min(0, d[1]) * size);
      spray(leaves, [clamp(foot[0], -L, L), foot[1] + ground, foot[2]], d, about(dot(c, c) > 0.02 ? unit(c) : side, d, (roll2(k.seed, i, 7) - 0.5) * 1.3), size, size * 0.95, unit(add(out, UP, 0.15)), grey(v * 0.65), grey(v), [0.005, 0.004, roll2(k.seed, i, 8)], [0.02, 0.02, roll2(k.seed, i, 8)]);
    }
    for (let i = 0; i < k.at(6, 0, 0); i++) { const x = lerp(-L, L, (i + 0.5) / 6), z = (roll2(k.seed, i, 10) - 0.5) * 0.3, r = 0.022 + 0.02 * roll2(k.seed, i, 11); bark.tube([[x, -0.02, z], [x + 0.08 * (roll2(k.seed, i, 12) - 0.5), H * 0.35, z * 0.6], [x + 0.2 * (roll2(k.seed, i, 13) - 0.5), H * 0.75, 0]], [r, r * 0.8, r * 0.4], 4, undefined, (q) => grey(0.5 + 0.15 * q)); }
    return k.mesh({ height: H });
  },
};
registerGrower('hedge', hedge);
