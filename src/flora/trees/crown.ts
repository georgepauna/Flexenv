// Leaves, as a look would have them, on the tree that `grow.ts` grew: sprays on cards, clumps of painted leaves, round
// masses or cut ones. Whatever they are made of they fill the same lumps of the same crown.
import type { P3, V2 } from '../../geom';
import type { Look } from '../../look';
import { clamp, cos, lerp, sin, smooth, TAU } from '../../maths';
import { ball, cross, Sink, unit } from '../../mesh/build';
import { noise3 } from '../../noise';
import { hash, roll2 } from '../../rng';
import { PLAIN } from '../../surface';
import { GOLDEN, type Lobe, type Site, type Tree } from './grow';
import { dot, lathe, less, long, mixed, plus, square, times } from './wood';

/** Three numbers from -1 to 1, a thing's own. */
const wild = (seed: number, k: number, of: number): P3 => [roll2(seed, k, of) * 2 - 1, roll2(seed, k, of + 1) * 2 - 1, roll2(seed, k, of + 2) * 2 - 1];
/** Light as a tint: warmer where it is bright, bluer where it is dim, more so in a painter's hand. */
const lit = (l: number, hue = 0, paint = 0): P3 => [l * (1 + hue + (l - 0.8) * (0.2 + paint * 0.12)), l, l * (1 - hue * 0.6 + (0.8 - l) * (0.45 + paint * 0.2))];

/**
 * Where every leaf picture that stands on a stalk is white and has no hole. What is all of one colour (a trunk far off, the
 * dim heart of a crown) is put on the leaves' own paint with every corner at this one place, and is one draw with them.
 */
export const STALK: V2 = [PLAIN[0], PLAIN[1]];

// ---- cards -----------------------------------------------------------------------------------------------
interface Hand {
  /** How far a card may turn from the way its site faces, 0 to 1, and how wide it is beside its length. */
  loose: number;
  wide: number;
  /** How much of a painter's colour is in its light and shade, 0 or 1; how dim it is at its foot. */
  paint: number;
  deep: number;
}
/** One card at a site, its picture's foot on the twig and its front out of the crown, so that the eye outside meets fronts. */
function spray(t: Tree, to: Sink, s: Site, k: number, size: number, h: Hand): void {
  const seed = t.seed, a = wild(seed, k, 11), b = wild(seed, k, 21), up = unit(s.face ? plus(s.way, a, 0.18) : plus(plus(times(s.way, 0.8), s.out, 0.3), a, 0.75 * h.loose)), face0 = square(s.face ? plus(s.face, b, 0.2) : plus(s.out, b, 1.05 * h.loose), up), face = dot(face0, s.out) < 0 ? times(face0, -1) : face0;
  const side = cross(up, face), foot = s.face ? [s.at[0], s.at[1], s.at[2]] as P3 : plus(plus(s.at, b, size * 0.26), up, -size * 0.42), l = s.light * (0.93 + 0.14 * roll2(seed, k, 5)), hue = (roll2(seed, k, 6) - 0.5) * 0.12;
  within(t, foot, up, side, size, size * h.wide);
  to.tint = lit(l, hue, h.paint);
  const at = to.count;
  to.card(foot, up, side, size, size * h.wide, unit(plus(s.out, face, 0.2)), 0, [s.sway, size * 0.02, s.phase], [s.sway * 1.05, size * 0.07, s.phase]);
  cupped(to, at, face, side, up, size * (s.face ? 0.06 : 0.17));
  shaded(to, at, h.deep, 1.06, roll2(seed, k, 7) < 0.5);
}
/** Sprays over the whole crown, so many of them: the fewer the larger, so the crown stays as full. Those of one site start from its twig and spread from there, as the end of a bough does. */
export function sprays(t: Tree, to: Sink, many: number, look: Look, most = 1): void {
  const n = t.sites.length, { p, seed } = t;
  if (!n) return;
  const hangs = p.hang > 0.3, h: Hand = { loose: 1, wide: t.sites[0].face ? 0.8 : hangs ? 0.44 : 1, paint: 0, deep: 0.8 };
  if (t.sites[0].face) {
    const use = Math.min(n, many), grow = Math.sqrt(n / use);
    for (let k = 0; k < use; k++) spray(t, to, t.sites[k], k, t.sites[k].long * grow * (1 + 0.15 * look.chunk), h);
    return;
  }
  const size = p.leaf * (1 + 0.3 * look.chunk), want = Math.round((t.skin * p.full * 2.9) / (size * size)), use = Math.min(want, many), grown = Math.min(size * Math.sqrt(want / use), t.crown * most), level = p.flat < 0.45 && grown > size * 1.25, about = p.about > 0;
  // (large ones lie in the plates of a crown that has plates, or they would fill the sky between them)
  for (let k = 0; k < use; k++) {
    const s = t.sites[k % n], ring = Math.floor(k / n), a = ring * GOLDEN + roll2(seed, k % n, 44) * TAU, long = grown * lerp(0.78, 1.18, roll2(seed, k, 9));
    // (what hangs from the top of a weeping crown first lies over it: else its limbs would show bare up there)
    const over = hangs ? 1.6 * smooth(0.62, 0.95, s.at[1] / t.height) : 0;
    if (over || level || hangs || about) {
      if (level) h.loose = 0.45;
      const way = over ? unit(plus(s.way, [s.out[0], 0.75, s.out[2]], over)) : level ? unit([s.way[0] + s.out[0] * 0.5, s.way[1] * 0.2, s.way[2] + s.out[2] * 0.5]) : s.way;
      spray(t, to, { ...s, way }, k, long, h);
      continue;
    }
    // every seventh stays behind in the shade, where the eye looks into the crown
    const inner = k % 7 === 6 && p.airy < 0.7, one = square([cos(a), 0.2, sin(a)], s.way), other = cross(s.way, one), wide = ring ? lerp(0.55, 1.5, roll2(seed, k, 45)) : 0.2, way = unit(plus(plus(plus(times(s.way, 0.7), s.out, 0.25), one, wide * cos(a)), other, wide * sin(a)));
    fan(t, to, s, k, long, way, inner);
  }
}
/** A card that starts from its site's twig and goes one way from there, its face as far to the light as that allows. */
function fan(t: Tree, to: Sink, s: Site, k: number, size: number, way: P3, inner: boolean): void {
  const b = wild(t.seed, k, 21), face0 = square(plus(s.out, b, 0.75), way), face = dot(face0, s.out) < 0 ? times(face0, -1) : face0, side = cross(way, face), foot = plus(plus(plus(s.at, way, -size * 0.22), b, size * 0.08), s.out, inner ? -size * 0.9 : 0);
  within(t, foot, way, side, size, size);
  to.tint = lit(s.light * (inner ? 0.74 : 1) * lerp(0.9, 1.1, roll2(t.seed, k, 5)), (roll2(t.seed, k, 6) - 0.5) * 0.14);
  const at = to.count;
  to.card(foot, way, side, size, size, unit(plus(s.out, face, 0.2)), 0, [s.sway, size * 0.02, s.phase], [s.sway * 1.05, size * 0.07, s.phase]);
  cupped(to, at, face, side, way, size * 0.17);
  shaded(to, at, 0.8, 1.08, roll2(t.seed, k, 7) < 0.5);
}
/** A flat card seen from its edge is a line of leaves like a needle: folded over its diagonal it never is one, and with each corner facing a little its own way the light goes round it as round a bunch of leaves. */
function cupped(to: Sink, from: number, face: P3, side: P3, up: P3, deep: number): void {
  for (let i = from; i < from + 4; i++) {
    const a = (i - from) % 2 ? 0.45 : -0.45, b = i - from > 1 ? 0.4 : -0.3, back = (i - from) % 3 ? 0 : -deep, n = unit([0, 1, 2].map((c) => to.nor[i * 3 + c] + side[c] * a + up[c] * b) as P3);
    for (let c = 0; c < 3; c++) (to.pos[i * 3 + c] += face[c] * back), (to.nor[i * 3 + c] = n[c]);
  }
}
/** Dim where it leaves the twig and light at its tip: what tells one spray from the next. And every other picture is turned over, so that no two beside each other are the same. */
function shaded(to: Sink, from: number, foot: number, tip: number, turned: boolean): void {
  for (let i = from; i < to.count; i++) {
    const l = to.uv[i * 2 + 1] < 0.4 ? foot : tip;
    for (let c = i * 3; c < i * 3 + 3; c++) to.col[c] *= l;
    if (turned) to.uv[i * 2] = 1 - to.uv[i * 2];
  }
}
/** Moves a card's foot so that it does not reach out of the crown, or into the ground: large cards make no larger tree. */
function within(t: Tree, foot: P3, up: P3, side: P3, size: number, wide: number): void {
  const x = foot[0] + up[0] * size, z = foot[2] + up[2] * size, far = Math.sqrt(x * x + z * z) || 1, out = far + (Math.abs(side[0] * x + side[2] * z) / far) * wide * 0.5 - t.crown * 1.02, tall = Math.abs(side[1]) * wide * 0.5;
  if (out > 0) (foot[0] -= (x / far) * out), (foot[2] -= (z / far) * out);
  foot[1] -= Math.max(0, Math.max(foot[1], foot[1] + up[1] * size) + tall - t.height * 1.01);
  foot[1] += Math.max(0, t.height * 0.02 - Math.min(foot[1], foot[1] + up[1] * size) + tall);
}
/** What shows between the leaves, and is all there is in winter: fine twigs, on cards. */
export function brush(t: Tree, to: Sink, many: number): void {
  const n = t.sites.length, use = Math.min(n, many), size = Math.min(t.crown * 0.5, t.p.leaf * 2.8, Math.max(t.p.leaf * 1.4, Math.sqrt((t.skin * 2) / use)));
  for (let k = 0; k < use; k++) {
    const s = t.sites[k];
    spray(t, to, { ...s, at: plus(plus(s.at, s.way, -size * 0.35), s.out, -size * 0.36), way: unit(plus(s.way, s.out, 0.6)), light: 0.6 }, k + 5000, size * lerp(0.8, 1.2, roll2(t.seed, k, 13)), { loose: 0.4, wide: 0.9, paint: 0, deep: 0.8 });
  }
}
/** A tree in tiers with fewer cards than it has twigs: shingles laid round the trunk in rings, each ring over the top of the one below. */
export function shingles(t: Tree, to: Sink, many: number, paint: number): void {
  const low = t.skirts[0].hem, round = Math.sqrt(many) * 0.57, rings = Math.max(4, Math.floor(many / round)), seed = hash(t.seed, 'shingles');
  for (let q = 0, k = 0; q < rings; q++) {
    const h = q / rings, n = Math.min(many - k, Math.round(round * lerp(1.27, 0.73, h))), y = lerp(low, t.height * 0.96, h), wide = t.crown * Math.max(0.05, t.outline(Math.max(t.p.wide, h)));
    for (let i = 0; i < n; i++, k++) {
      const a = ((i + 0.5 * roll2(seed, k, 1)) / n) * TAU + q * GOLDEN, out: P3 = [cos(a), 0, sin(a)], far = wide * lerp(0.82, 1.1, roll2(seed, k, 2)), hem = y + (roll2(seed, k, 3) - 0.5) * wide * 0.36, top = Math.min(t.height, hem + far * lerp(0.75, 1.5, h)), from = plus([t.axis(top)[0], top, t.axis(top)[2]], out, far * 0.04), way = less([t.axis(hem)[0] + out[0] * far, hem, t.axis(hem)[2] + out[2] * far], from), size = long(way), up = unit(way), side = cross(up, square([out[0], 0.8, out[2]], up));
      to.tint = lit((0.6 + 0.36 * h) * lerp(0.88, 1.1, roll2(seed, k, 4)), (roll2(seed, k, 5) - 0.5) * 0.12, paint);
      const at = to.count;
      to.card(from, up, side, size, Math.min(size * 1.1, (far * TAU * 1.35) / n), unit([out[0], 0.6, out[2]]), 0, [swayOf(t, top), 0, 0.5], [swayOf(t, hem), size * 0.03, roll2(seed, q, 6)]);
      shaded(to, at, 0.72, 1.06, roll2(seed, k, 7) < 0.5);
    }
  }
}

// ---- masses ----------------------------------------------------------------------------------------------
/** The lumps of a crown gathered into fewer and larger ones that take up the same room; none flatter than `least` beside its width. */
export function masses(t: Tree, many: number, least = 0): Lobe[] {
  // (flat lumps are gathered with those beside them and not with those above, or a cedar's plates would come out as a heap)
  const steep = 1 / clamp(t.p.flat * 1.4, 0.25, 1), all = t.lobes, dist = (a: P3, b: P3): number => long([a[0] - b[0], (a[1] - b[1]) * steep, a[2] - b[2]]), least_ = (l: Lobe): Lobe => ({ ...l, high: Math.max(l.high, l.wide * least) });
  if (all.length <= many) return all.map(least_);
  const heads: P3[] = [all[0].at];
  while (heads.length < many) heads.push(all.reduce((b, l) => (Math.min(...heads.map((h) => dist(l.at, h))) > Math.min(...heads.map((h) => dist(b.at, h))) ? l : b)).at);
  let sets: Lobe[][] = [];
  for (let pass = 0; pass < 4; pass++) {
    sets = heads.map(() => []);
    for (const l of all) sets[heads.reduce((b, h, i) => (dist(l.at, h) < dist(l.at, heads[b]) ? i : b), 0)].push(l);
    sets.forEach((set, i) => set.length && (heads[i] = times(set.reduce((s, l) => plus(s, l.at), [0, 0, 0] as P3), 1 / set.length)));
  }
  return sets.filter((s) => s.length).map((set) => {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const l of set) [l.at[0] - l.wide, l.at[1] - l.high, l.at[2] - l.wide].forEach((v, i) => (box[i] = Math.min(box[i], v))), [l.at[0] + l.wide, l.at[1] + l.high, l.at[2] + l.wide].forEach((v, i) => (box[i + 3] = Math.max(box[i + 3], v)));
    return { at: [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2] as P3, wide: ((box[3] - box[0] + box[5] - box[2]) / 4) * 0.94, high: (box[4] - box[1]) / 2 };
  }).map(least_);
}
/** Lumps drawn as solids have no twigs to bridge the sky between them: one that touches no other below it or beside it reaches out until it does (`near`: how much of the way between two their skins may cover, 1 is just touching). */
export function joined(lumps: Lobe[], near: number): Lobe[] {
  const reach = (l: Lobe, d: P3): number => 1 / long([d[0] / l.wide, d[1] / l.high, d[2] / l.wide]);
  return lumps.map((l, i) => {
    let gap = Infinity;
    lumps.forEach((o, j) => {
      if (i === j || o.at[1] > l.at[1]) return;
      const d = less(l.at, o.at), u = unit(d);
      gap = Math.min(gap, long(d) / (reach(o, u) + reach(l, u) * 0.75));
    });
    const k = gap === Infinity ? 1 : clamp(gap / near, 1, 1.35);
    return k === 1 ? l : { at: [l.at[0], l.at[1] - l.high * (k - 1) * 0.7, l.at[2]], wide: l.wide * lerp(1, k, 0.5), high: l.high * k };
  });
}
const swayOf = (t: Tree, y: number): number => (y / t.height) * (y / t.height) * t.bends;
/** A lump as a ball drawn out of shape: `rough` is how uneven, `under` how full its underside is. */
export function lump(t: Tree, to: Sink, l: Lobe, cuts: number, o: { rough: number; under: number; grow: number; tint: (way: P3, at: P3) => P3; seed: number }): void {
  const { ways, faces } = ball(cuts), first = to.count, f = noise3(o.seed), p = ways.map((w): P3 => {
    const k = o.grow * (1 + o.rough * f(w[0] * 1.7 + 3, w[1] * 1.7, w[2] * 1.7));
    return [l.at[0] + w[0] * l.wide * k, l.at[1] + w[1] * l.high * k * (w[1] < 0 ? o.under : 1), l.at[2] + w[2] * l.wide * k];
  }), n = ways.map((): P3 => [0, 0, 0]);
  for (const [a, b, c] of faces) {
    const g = cross(less(p[b], p[a]), less(p[c], p[a]));
    for (const q of [a, b, c]) (n[q][0] += g[0]), (n[q][1] += g[1]), (n[q][2] += g[2]);
  }
  const phase = roll2(o.seed, 1, 2);
  ways.forEach((w, i) => to.vertex(p[i], unit(n[i]), [p[i][0] + p[i][2], p[i][1]], o.tint(w, p[i]), [swayOf(t, p[i][1]), 0.02, phase]));
  for (const [a, b, c] of faces) to.tri(first + a, first + b, first + c);
}
/** What hangs from a weeping crown, as so many long drops round it. */
export function drapes(t: Tree, many: number): Lobe[] {
  const seed = hash(t.seed, 'drapes'), base = Math.max(...t.lobes.map((l) => l.at[1]));
  return Array.from({ length: many }, (_, i) => {
    const a = ((i + 0.3 * roll2(seed, i, 1)) / many) * TAU, d = t.crown * lerp(0.56, 0.76, roll2(seed, i, 2)), wide = t.crown * lerp(0.2, 0.28, roll2(seed, i, 3)) * Math.sqrt(9 / many), foot = t.height * lerp(0.05, 0.24, roll2(seed, i, 4)), top = lerp(base, t.height, 0.1) - (d / t.crown) * t.height * 0.12, c = t.axis(top);
    return { at: [c[0] + cos(a) * d, (top + foot) / 2, c[2] + sin(a) * d], wide, high: (top - foot) / 2 };
  });
}
/** Skirts of a tree in tiers: from under the hem out over it and up to the peak. */
export function skirts(t: Tree, to: Sink, o: { sides: number; grow: number; wave: number; tint: (h: number, i: number) => P3; many: number; droop: number; plain?: boolean }): void {
  const low = t.skirts[0].hem, use = Math.min(o.many, t.skirts.length), hems = Array.from({ length: use + 1 }, (_, q) => lerp(low, t.height, 1 - (1 - q / use) * (1 - (0.22 * q) / use)));
  for (let q = 0; q < use; q++) {
    const a = { hem: hems[q] }, b = { peak: q === use - 1 ? t.height : lerp(hems[q + 1], hems[Math.min(use, q + 2)], 0.45) }, wide = t.crown * Math.max(0.16, t.outline(Math.max(t.p.wide, (a.hem - low) / (t.height - low)))) * o.grow, high = b.peak - a.hem, h = (a.hem - t.clear) / (t.height - t.clear), turn = roll2(t.seed, q, 31) * TAU, c = t.axis(a.hem), top = t.axis(b.peak), many = Math.max(3, Math.round(o.sides / 2.6)), drop = wide * o.droop;
    const rings = o.plain ? [{ at: plus(c, [0, -drop, 0]), wide }, { at: top, wide: 0 }] : [{ at: plus(c, [0, high * 0.1, 0]), wide: wide * 0.35 }, { at: plus(c, [0, -drop, 0]), wide }, { at: mixed(plus(c, [0, -drop * 0.3, 0]), top, 0.36), wide: wide * 0.66 }, { at: top, wide: 0 }];
    lathe(to, rings, { sides: o.sides, shape: (x, i) => { const w = sin(x * many + turn) * 0.6 + sin(x * 2 + turn * 3) * 0.4, e = i === (o.plain ? 0 : 1) ? 1 : 0.4; return [1 + o.wave * w * e, -Math.abs(w) * o.wave * wide * 0.5 * e]; }, tint: (i) => o.tint(h, o.plain ? i * 2 + 1 : i), moves: (i) => [swayOf(t, rings[i].at[1]), 0.03 * (i === 1 ? 1 : 0), roll2(t.seed, q, 32)] });
  }
}
/** A crown as one tall shape: a flame, a column. */
export function flame(t: Tree, to: Sink, o: { sides: number; rings: number; grow: number; rough: number; tint: (h: number, out: P3) => P3 }): void {
  const f = noise3(t.seed), rings = Array.from({ length: o.rings + 1 }, (_, i) => {
    const h = i / o.rings, u = h * h * (3 - 2 * h) * 0.5 + h * 0.5, y = lerp(t.clear * 0.8, t.height, u);
    return { at: t.axis(y), wide: i === o.rings || i === 0 ? 0 : Math.max(0.1, t.outline(u)) * t.crown * o.grow };
  });
  lathe(to, rings, { sides: o.sides, shape: (a, i) => [1 + o.rough * f(cos(a) * 1.6, rings[i].at[1] / t.crown * 0.7, sin(a) * 1.6), 0], tint: (i, out) => o.tint(i / o.rings, out), moves: (i) => [swayOf(t, rings[i].at[1]), 0.02, 0.5] });
}

/** Cards of larger leaves over the skins of lumps, facing out of them: a brush's dabs. */
export function dabs(t: Tree, to: Sink, lumps: Lobe[], many: number, o: { paint: number; fill: number; most: number; inset?: number; loose?: number }): void {
  const { inset = 0.86, loose = 0.5 } = o, weeps = t.p.hang > 0.3, flat = t.p.flat < 0.45, size = lumps.map((l) => l.wide * (l.wide + 2 * l.high)), all = size.reduce((a, b) => a + b, 0), seed = hash(t.seed, 'dabs'), heart: P3 = [t.axis(t.height * 0.6)[0], lerp(t.clear, t.height, 0.25), t.axis(t.height * 0.6)[2]], spot: Site[] = [];
  lumps.forEach((l, i) => {
    const n = Math.max(6, Math.round((many * 1.75 * size[i]) / all)), turn = roll2(seed, i, 1) * TAU;
    for (let k = 0; k < n; k++) {
      const h = 1 - (2 * (k + 0.5)) / n, w = Math.sqrt(1 - h * h), a = turn + k * GOLDEN, d: P3 = [cos(a) * w, h, sin(a) * w], at: P3 = [l.at[0] + d[0] * l.wide * inset, l.at[1] + d[1] * l.high * inset, l.at[2] + d[2] * l.wide * inset], out = unit([d[0] / l.wide, d[1] / l.high, d[2] / l.wide]), away = unit(less(at, heart));
      if (dot(out, away) < -0.3 || (h < -0.7 && roll2(seed, k, i) < 0.5)) continue;
      let deep = 0;
      for (const o of lumps) if (o !== l) deep = Math.max(deep, 1 - long([(at[0] - o.at[0]) / o.wide, (at[1] - o.at[1]) / o.high, (at[2] - o.at[2]) / o.wide]));
      if (deep > 0.3) continue;
      // (none faces the ground: from a man's height it would be a black line. And what hangs moves as what it hangs from)
      const up = clamp((at[1] - t.clear) / (t.height - t.clear)), face = plus(times(out, 0.75), away, 0.35);
      spot.push({ at: weeps ? plus(at, [0, l.high * 0.3, 0]) : at, way: unit(weeps ? [out[0] * 0.25, -1, out[2] * 0.25] : flat ? [out[0] * 1.5, out[1] * 0.25 - 0.1, out[2] * 1.5] : plus(plus(square([0, 1, 0], out), out, 0.45), wild(seed, k, i * 7 + 3), 0.7)), out: unit([face[0], Math.max(face[1], -0.25), face[2]]), light: clamp(((weeps ? 0.68 : 0.55) + 0.27 * out[1] + 0.24 * up - 0.5 * deep) * (1 + 0.24 * o.paint), 0.3, 1.2), long: 1, sway: swayOf(t, weeps ? lerp(at[1], t.height, 0.25) : at[1]), phase: roll2(seed, i, 2) });
    }
  });
  if (!spot.length) return;
  // (more places than cards: every so many of them, so that all sides get their share)
  const use = Math.min(many, spot.length), each = Math.min(Math.sqrt((t.skin * o.fill) / use), t.crown * o.most);
  for (let k = 0; k < use; k++) spray(t, to, spot[Math.floor((k * spot.length) / use)], k, each * lerp(0.8, 1.2, roll2(seed, k, 8)), { loose, wide: weeps ? 0.75 : 1, paint: o.paint, deep: 0.72 });
}
/** A crown in plates from afar: each a thin disc, and leaves that reach out over its rim and droop. */
export function trays(t: Tree, to: { solid: Sink; cards: Sink }, lumps: Lobe[], left: (solid: Sink) => number, paint: number): void {
  const seed = hash(t.seed, 'trays'), thick = (l: Lobe): number => clamp(l.high, l.wide * 0.3, l.wide * 0.5), up = (l: Lobe): number => clamp((l.at[1] - t.clear) / (t.height - t.clear));
  lumps.forEach((l, q) => {
    const high = thick(l), dim = 0.4 + 0.16 * up(l);
    lathe(to.solid, [{ at: plus(l.at, [0, -high * 0.5, 0]), wide: 0 }, { at: l.at, wide: l.wide * 0.8 }, { at: plus(l.at, [0, high, 0]), wide: 0 }], { sides: 5, tint: (i) => { const k = dim * [0.6, 0.85, 1.15][i]; return [k, k, k]; }, moves: () => [swayOf(t, l.at[1]), 0, roll2(seed, q, 1)] });
  });
  const each = Math.max(3, Math.floor(left(to.solid) / lumps.length));
  lumps.forEach((l, q) => {
    const high = thick(l);
    for (let i = 0; i < each; i++) {
      const a = ((i + 0.4 * roll2(seed, q, i + 3)) / each) * TAU + q * 2.4, out: P3 = [cos(a), 0, sin(a)], top = plus(plus(l.at, out, l.wide * 0.16), [0, high * 0.95, 0]), down = less(plus(plus(l.at, out, l.wide * lerp(1, 1.15, roll2(seed, q, i + 23))), [0, -high * 0.75, 0]), top), way = unit(down);
      spray(t, to.cards, { at: top, way, out: unit([out[0] * 0.8, 1, out[2] * 0.8]), face: square([out[0] * 0.4, 1, out[2] * 0.4], way), light: lerp(0.72, 1, up(l)), long: 1, sway: swayOf(t, l.at[1]), phase: roll2(seed, q, 1) }, q * 32 + i, long(down), { loose: 0.2, wide: Math.min(1.3, 7.5 / each), paint, deep: 0.85 });
    }
  });
}
