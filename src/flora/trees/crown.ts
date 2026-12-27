// Leaves, as a look would have them, on the tree that `grow.ts` grew: sprays on cards, clumps of painted leaves, round
// masses or cut ones. Whatever they are made of they fill the same lumps of the same crown.
import type { P3, V2 } from '../../geom';
import type { Look } from '../../look';
import { clamp, cos, lerp, pow, sin, smooth, TAU } from '../../maths';
import { ball, cross, Sink, unit } from '../../mesh/build';
import { noise3 } from '../../noise';
import { hash, roll2 } from '../../rng';
import { PLAIN } from '../../surface';
import { RIM } from '../seen';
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
  const low = t.skirts[0].hem, round = Math.sqrt(many) * 0.57, rings = Math.max(4, Math.floor(many / round)), step = (t.height * 0.96 - low) / rings, seed = hash(t.seed, 'shingles');
  for (let q = 0, k = 0; q < rings; q++) {
    const h = q / rings, n = Math.min(many - k, Math.round(round * lerp(1.27, 0.73, h))), y = lerp(low, t.height * 0.96, h), wide = t.crown * Math.max(0.05, t.outline(Math.max(t.p.wide, h)));
    for (let i = 0; i < n; i++, k++) {
      const a = ((i + 0.5 * roll2(seed, k, 1)) / n) * TAU + q * GOLDEN, out: P3 = [cos(a), 0, sin(a)], far = wide * lerp(0.82, 1.1, roll2(seed, k, 2)), hem = y + (roll2(seed, k, 3) - 0.5) * wide * 0.36, top = Math.min(t.height, hem + Math.max(far * lerp(0.45, 1.5, h), step * 1.6)), from = plus([t.axis(top)[0], top, t.axis(top)[2]], out, far * 0.04), way = less([t.axis(hem)[0] + out[0] * far, hem, t.axis(hem)[2] + out[2] * far], from), size = long(way), up = unit(way), side = cross(up, square([out[0], 0.8, out[2]], up));
      to.tint = lit((0.6 + 0.36 * h) * lerp(0.88, 1.1, roll2(seed, k, 4)), (roll2(seed, k, 5) - 0.5) * 0.12, paint);
      const at = to.count;
      to.card(from, up, side, size, Math.min(size * 1.1, (far * TAU * lerp(1.4, 1, t.p.airy)) / n), unit([out[0], 0.6, out[2]]), 0, [swayOf(t, top), 0, 0.5], [swayOf(t, hem), size * 0.03, roll2(seed, q, 6)]);
      shaded(to, at, 0.72, 1.06, roll2(seed, k, 7) < 0.5);
    }
  }
}
/** A tree in tiers across a clearing: each bough a pair of long cards, one falling to either side of it as a roof does, so that the shelves it stands in are still there. With fewer cards than boughs some are left out, and the others are the broader for it. */
export function roofs(t: Tree, to: Sink, many: number, look: Look): void {
  const { p } = t, seed = hash(t.seed, 'roofs'), all = t.limbs.filter((l) => !l.root).sort((a, b) => t.y[a.nodes[0]] - t.y[b.nodes[0]]), use = Math.min(all.length, Math.ceil(many / 2)), grown = pow(all.length / use, 0.6);
  for (let k = 0; k < use; k++) {
    const { nodes: n } = all[Math.floor(((k + 0.5) * all.length) / use)], at = (i: number): P3 => [t.x[i], t.y[i], t.z[i]], foot = at(n[0]), end = at(n[n.length - 1]), go = unit(less(end, foot)), far = long(less(end, foot));
    // (its needles reach out past the wood, and its picture is bare where the twig begins: that is put behind the trunk)
    const size = (far + p.leaf * 0.45) * 1.16, from = plus(plus(end, go, p.leaf * 0.45 - size), less(at(n[n.length >> 1]), mixed(foot, end, 0.5)), 1.2), left = unit([go[2], 0, -go[0]]), h = clamp((end[1] - t.clear) / (t.height - t.clear)), wide = Math.min(size * 1.4, (p.leaf * 0.95 + far * p.spray * 0.4) * (1 + 0.15 * look.chunk) * grown);
    for (const side of [-1, 1]) {
      const down = unit(plus(times(left, side), [0, 1, 0], -(p.hangs + 0.25 * (grown - 1)) * lerp(0.8, 1.3, roll2(seed, k, side + 1)))), one = square(down, go), face = cross(one, go), out = unit([go[0] * 0.7, 1, go[2] * 0.7]);
      to.tint = lit((0.62 + 0.34 * h) * lerp(0.86, 1.1, roll2(seed, k, side + 5)), (roll2(seed, k, side + 9) - 0.5) * 0.12);
      const first = to.count;
      to.card(plus(from, one, wide * 0.4), go, dot(face, out) < 0 ? times(one, -1) : one, size, wide, out, 0, [swayOf(t, foot[1]), 0, t.phase[n[1]]], [t.sway[n[n.length - 1]], 0.04, t.phase[n[1]]]);
      shaded(to, first, 0.62, 1.08, roll2(seed, k, side + 13) < 0.5);
    }
  }
}

// ---- masses ----------------------------------------------------------------------------------------------
/** The lumps of a crown gathered into fewer and larger ones that take up the same room; none flatter than `least` beside its width. */
export function masses(t: Tree, many: number, least = 0): Lobe[] {
  // (flat lumps are gathered with those beside them and not with those above, or a cedar's plates would come out as a heap)
  const steep = 1 / clamp(t.p.flat * 1.4, 0.25, 1), all = t.lobes, dist = (a: P3, b: P3): number => long([a[0] - b[0], (a[1] - b[1]) * steep, a[2] - b[2]]), least_ = (l: Lobe): Lobe => ({ ...l, high: Math.max(l.high, l.wide * least) });
  if (all.length <= many) return all.map(least_);
  // (each begins at the lump that is farthest from all those before)
  const heads: P3[] = [all[0].at], near = all.map((l) => dist(l.at, heads[0]));
  while (heads.length < many) {
    const far = all[near.reduce((b, d, i) => (d > near[b] ? i : b), 0)].at;
    heads.push(far);
    all.forEach((l, i) => (near[i] = Math.min(near[i], dist(l.at, far))));
  }
  let sets: Lobe[][] = [];
  for (let pass = 0; pass < 4; pass++) {
    sets = heads.map(() => []);
    for (const l of all) {
      let k = 0, nearest = Infinity;
      heads.forEach((h, i) => { const d = dist(l.at, h); if (d < nearest) (nearest = d), (k = i); });
      sets[k].push(l);
    }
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
const swayOf = (t: Tree, y: number): number => Math.min(1, (y / t.height) * (y / t.height)) * t.bends;
/** The ball of twenty faces has an edge at its top, which makes a flat roof of a lump: turned so that one of its corners is there. */
const peaked = ({ ways, faces }: ReturnType<typeof ball>): ReturnType<typeof ball> => ({ ways: ways.map(([x, y, z]): P3 => [x * 0.850650808 - y * 0.525731112, x * 0.525731112 + y * 0.850650808, z]), faces });
/** A lump as a ball drawn out of shape: `rough` is how uneven, `under` how full its underside is. */
export function lump(t: Tree, to: Sink, l: Lobe, cuts: number, o: { rough: number; under: number; grow: number; tint: (way: P3, at: P3) => P3; seed: number }): void {
  const { ways, faces } = cuts ? ball(cuts) : peaked(ball(0)), first = to.count, f = noise3(o.seed), p = ways.map((w): P3 => {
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
/**
 * One closed and crumpled skin over all the lumps of a crown: as far out from its middle every way as the last of them goes. Here and there it stands up in leaves, so that its outline is not that of a stone. `cuts`: how often the ball it is
 * made of is cut; `rough`: how uneven it is besides; `leaves`: how many of them, and `leaf`: how large, metres; `hangs`: how much of the way from its lowest leaves to the ground it goes down before its stem; `roof`: how far its underside arches up over the trunk, as a share of its height.
 */
export function hull(t: Tree, to: Sink, lumps: Lobe[], o: { cuts: number; rough: number; leaves: number; leaf: number; hangs: number; roof: number; tint: (way: P3, at: P3) => P3 }): void {
  const seed = hash(t.seed, 'hull');
  let all = 0, from: P3 = [0, 0, 0], half: P3 = [0, 0, 0];
  for (const l of lumps) { const v = l.wide * l.wide * l.high; (all += v), (from = plus(from, l.at, v)); }
  from = times(from, 1 / all);
  for (const l of lumps) half = [Math.max(half[0], Math.abs(l.at[0] - from[0]) + l.wide), Math.max(half[1], Math.abs(l.at[1] - from[1]) + l.high), Math.max(half[2], Math.abs(l.at[2] - from[2]) + l.wide)];
  const b = ball(o.cuts), n = b.ways.length, first = to.count, loose = o.cuts > 2 ? 0.1 : o.cuts > 1 ? 0.18 : 0.3, phase = roll2(seed, 1, 2), far: number[] = [], beside = new Array<number>(n).fill(0), many = new Array<number>(n).fill(0);
  const ways = b.ways.map((v, i): P3 => {
    const w = unit(plus(v, wild(seed, i, 3), loose * 0.5)), d: P3 = [w[0] * half[0], w[1] * half[1], w[2] * half[2]];
    let out = 0;
    for (const l of lumps) {
      const g: P3 = [d[0] / l.wide, d[1] / l.high, d[2] / l.wide], h: P3 = [(from[0] - l.at[0]) / l.wide, (from[1] - l.at[1]) / l.high, (from[2] - l.at[2]) / l.wide], a = dot(g, g), c = dot(g, h), left = c * c - a * (dot(h, h) - 1);
      if (left > 0) out = Math.max(out, (Math.sqrt(left) - c) / a);
    }
    far.push(Math.max(out, 0.3));
    return d;
  });
  // (between two lumps it does not go down to where they meet: leaves bridge that)
  for (const f of b.faces) for (let e = 0; e < 3; e++) { const p = f[e], q = f[(e + 1) % 3]; (beside[p] += far[q]), (beside[q] += far[p]), many[p]++, many[q]++; }
  const at = ways.map((d, i) => plus(from, d, lerp(far[i], beside[i] / many[i], 0.35) * (1 + (roll2(seed, i, 7) - 0.5) * 2 * o.rough))), sum = at.map((): P3 => [0, 0, 0]), low = at.reduce((m, p) => Math.min(m, p[1]), Infinity);
  if (o.hangs && low > 0) at.forEach((p, i) => { const k = clamp((from[1] - p[1]) / (from[1] - low)); p[1] -= low * o.hangs * k * k * lerp(0.6, 1.1, roll2(seed, i, 8)), (p[0] += (p[0] - from[0]) * o.hangs * k), (p[2] += (p[2] - from[2]) * o.hangs * k); });
  if (o.roof) for (const p of at) if (p[1] < from[1]) {
    const c = t.axis(p[1]), out = clamp(long([p[0] - c[0], 0, p[2] - c[2]]) / t.crown), u = (from[1] - p[1]) / (from[1] - low), high = low + (t.height - low) * o.roof * (1 - out * out);
    p[1] = Math.max(p[1], lerp(from[1], high, u));
  }
  for (const f of b.faces) { const g = cross(less(at[f[1]], at[f[0]]), less(at[f[2]], at[f[0]])); for (const q of f) sum[q] = plus(sum[q], g); }
  const nor = sum.map(unit);
  at.forEach((p, i) => to.vertex(p, nor[i], [p[0] + p[2], p[1]], o.tint(nor[i], p), [swayOf(t, p[1]), 0.02, phase]));
  // (a leaf that stood off by itself would be a dark spike to whoever sees it from its edge: so it is a piece of the skin that rises to a low peak, broad at its foot from every side. None in a fold, where it would lie dark on what is lit)
  b.faces.forEach((f, i) => {
    const out = unit(plus(plus(nor[f[0]], nor[f[1]]), nor[f[2]]));
    if (roll2(seed, i, 11) * b.faces.length >= o.leaves || dot(out, unit(ways[f[0]])) < 0.75) return void to.tri(first + f[0], first + f[1], first + f[2]);
    const p = plus(times(plus(plus(at[f[0]], at[f[1]]), at[f[2]]), 1 / 3), out, o.leaf * lerp(0.2, 0.45, roll2(seed, i, 15))), top = to.vertex(p, out, [p[0] + p[2], p[1]], o.tint(out, p), [swayOf(t, p[1]), 0.04, phase]);
    for (let e = 0; e < 3; e++) to.tri(first + f[e], first + f[(e + 1) % 3], top);
  });
}
/** A column as lumps one over another, each near as wide as the crown is there: the twig of a cypress fills more of its card than the round. */
export const beads = (t: Tree, many: number): Lobe[] => Array.from({ length: many }, (_, i) => {
  const h = (i + 0.5) / many, low = t.clear * 0.8, y = lerp(low, t.height, h), c = t.axis(y);
  return { at: c, wide: t.crown * Math.max(0.1, t.outline(h)) * 0.86, high: ((t.height - low) / many) * 0.62 };
});
/** What hangs from a weeping crown, as so many long drops round it. */
export function drapes(t: Tree, many: number): Lobe[] {
  const seed = hash(t.seed, 'drapes'), base = Math.max(...t.lobes.map((l) => l.at[1]));
  return Array.from({ length: many }, (_, i) => {
    const a = ((i + 0.3 * roll2(seed, i, 1)) / many) * TAU, d = t.crown * lerp(0.56, 0.76, roll2(seed, i, 2)), wide = t.crown * lerp(0.2, 0.28, roll2(seed, i, 3)) * Math.sqrt(9 / many), foot = t.height * lerp(0.05, 0.24, roll2(seed, i, 4)), top = lerp(base, t.height, 0.1) - (d / t.crown) * t.height * 0.12, c = t.axis(top);
    return { at: [c[0] + cos(a) * d, (top + foot) / 2, c[2] + sin(a) * d], wide, high: (top - foot) / 2 };
  });
}
/** Skirts of a tree in tiers: from under the hem out over it and up to the peak. */
export function skirts(t: Tree, to: Sink, o: { sides: number; grow: number; wave: number; tint: (h: number, i: number) => P3; many: number; droop: number; plain?: boolean; star?: number }): void {
  const low = t.skirts[0].hem, use = Math.min(o.many, t.skirts.length), hems = Array.from({ length: use + 1 }, (_, q) => lerp(low, t.height, 1 - (1 - q / use) * (1 - (0.22 * q) / use)));
  for (let q = 0; q < use; q++) {
    const a = { hem: hems[q] }, b = { peak: q === use - 1 ? t.height : lerp(hems[q + 1], hems[Math.min(use, q + 2)], 0.45) }, wide = t.crown * Math.max(0.16, t.outline(Math.max(t.p.wide, (a.hem - low) / (t.height - low)))) * o.grow, high = b.peak - a.hem, h = (a.hem - t.clear) / (t.height - t.clear), turn = roll2(t.seed, q, 31) * TAU, c = t.axis(a.hem), top = t.axis(b.peak), many = Math.max(3, Math.round(o.sides / 2.6)), drop = wide * o.droop;
    const rings = o.plain ? [{ at: plus(c, [0, -drop, 0]), wide }, { at: top, wide: 0 }] : [{ at: plus(c, [0, high * 0.1, 0]), wide: wide * 0.35 }, { at: plus(c, [0, -drop, 0]), wide }, { at: mixed(plus(c, [0, -drop * 0.3, 0]), top, 0.36), wide: wide * 0.66 }, { at: top, wide: 0 }];
    lathe(to, rings, { sides: o.sides, shape: (x, i) => {
      const e = i === (o.plain ? 0 : 1) ? 1 : 0.4;
      // (every other point of a star is out and hangs, and none is as long as the next)
      if (o.star) { const k = Math.round((x / TAU) * o.sides) % o.sides, w = k % 2 ? -1 : 1, by = roll2(hash(t.seed, `star${q}`), k, i) - 0.5; return [1 + (o.star * w + by * 0.24) * e, -Math.max(0, w + by) * o.star * wide * 0.5 * e]; }
      const w = sin(x * many + turn) * 0.6 + sin(x * 2 + turn * 3) * 0.4;
      return [1 + o.wave * w * e, -Math.abs(w) * o.wave * wide * 0.5 * e];
    }, tint: (i) => o.tint(h, o.plain ? i * 2 + 1 : i), moves: (i) => [swayOf(t, rings[i].at[1]), 0.03 * (i === 1 ? 1 : 0), roll2(t.seed, q, 32)] });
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
  const { inset = 0.86, loose = 0.5 } = o, flat = t.p.flat < 0.45, size = lumps.map((l) => l.wide * (l.wide + 2 * l.high)), all = size.reduce((a, b) => a + b, 0), seed = hash(t.seed, 'dabs'), heart: P3 = [t.axis(t.height * 0.6)[0], lerp(t.clear, t.height, 0.25), t.axis(t.height * 0.6)[2]], spot: Site[] = [];
  lumps.forEach((l, i) => {
    const n = Math.max(6, Math.round((many * 1.75 * size[i]) / all)), turn = roll2(seed, i, 1) * TAU;
    for (let k = 0; k < n; k++) {
      const h = 1 - (2 * (k + 0.5)) / n, w = Math.sqrt(1 - h * h), a = turn + k * GOLDEN, d: P3 = [cos(a) * w, h, sin(a) * w], at: P3 = [l.at[0] + d[0] * l.wide * inset, l.at[1] + d[1] * l.high * inset, l.at[2] + d[2] * l.wide * inset], out = unit([d[0] / l.wide, d[1] / l.high, d[2] / l.wide]), away = unit(less(at, heart));
      if (dot(out, away) < -0.3 || (h < -0.7 && roll2(seed, k, i) < 0.5)) continue;
      let deep = 0;
      for (const o of lumps) if (o !== l) deep = Math.max(deep, 1 - long([(at[0] - o.at[0]) / o.wide, (at[1] - o.at[1]) / o.high, (at[2] - o.at[2]) / o.wide]));
      if (deep > 0.3) continue;
      // (none faces the ground: from a man's height it would be a black line)
      const up = clamp((at[1] - t.clear) / (t.height - t.clear)), face = plus(times(out, 0.75), away, 0.35);
      spot.push({ at, way: unit(flat ? [out[0] * 1.5, out[1] * 0.25 - 0.1, out[2] * 1.5] : plus(plus(square([0, 1, 0], out), out, 0.45), wild(seed, k, i * 7 + 3), 0.7)), out: unit([face[0], Math.max(face[1], -0.25), face[2]]), light: clamp((0.55 + 0.27 * out[1] + 0.24 * up - 0.5 * deep) * (1 + 0.24 * o.paint), 0.3, 1.2), long: 1, sway: swayOf(t, at[1]), phase: roll2(seed, i, 2) });
    }
  });
  if (!spot.length) return;
  // (more places than cards: every so many of them, so that all sides get their share)
  const use = Math.min(many, spot.length), each = Math.min(Math.sqrt((t.skin * o.fill) / use), t.crown * o.most);
  for (let k = 0; k < use; k++) spray(t, to, spot[Math.floor((k * spot.length) / use)], k, each * lerp(0.8, 1.2, roll2(seed, k, 8)), { loose, wide: 1, paint: o.paint, deep: 0.72 });
}
/**
 * A crown from afar: each lump of it some large cards that cross in its middle, most of them along the way it stands out of the crown. From wherever one looks one of them faces the eye, and they are as large as the lump
 * with the leaves on it: the crown keeps its outline and its clefts.
 */
export function puffs(t: Tree, to: Sink, lumps: Lobe[], many: number, o: { paint: number; dim: number; /** The way the twigs of a lump go, where it is not out of the crown. */ way?: (l: Lobe) => P3 }): void {
  const { p } = t, seed = hash(t.seed, 'puffs'), mid = t.axis(t.height * 0.6), heart: P3 = [mid[0], lerp(t.clear, t.height, 0.3), mid[2]], each = many / lumps.length, flat = p.flat < 0.45, size = (v: number): number => (v * 0.94 + p.leaf * (p.tuft ? 0.1 : 0.5)) * 1.12;
  lumps.forEach((l, i) => {
    const w = size(l.wide), h = size(flat ? Math.max(l.high, l.wide * 0.3) : l.high), away = less(l.at, heart), out = unit([away[0], flat ? 0.12 * long(away) : away[1] + l.high * 0.25, away[2]]), go = o.way?.(l) ?? out, n = Math.floor((i + 1) * each) - Math.floor(i * each), turn = flat ? 0 : roll2(seed, i, 1) * TAU, one = square(flat ? [0, 1, 0] : [cos(turn), 0.3, sin(turn)], go), other = cross(go, one), up = clamp((l.at[1] - t.clear) / (t.height - t.clear)), across = n - Math.floor(n / 3);
    const reach = (d: P3): number => 1 / long([d[0] / w, d[1] / h, d[2] / w]);
    for (let k = 0, q = 0; k < n; k++) {
      const shut = k % 3 === 2, a = shut ? roll2(seed, i, 5) * TAU : ((q++) / across) * TAU * 0.5, side0 = plus(times(one, cos(a)), other, sin(a)), way = shut ? cross(go, side0) : go, side = dot(cross(side0, way), out) < 0 ? times(side0, -1) : side0, high = reach(way), wide = reach(side), foot = plus(l.at, way, -high);
      // (no lump reaches over the crown's own top or out of its width)
      let over = 0, off = 0, x = 0, z = 0;
      for (const [u, v] of RIM) {
        const c = plus(plus(foot, side, (u - 0.5) * wide * 2), way, v * high * 2), far = Math.sqrt(c[0] * c[0] + c[2] * c[2]) || 1;
        over = Math.max(over, c[1] - t.height);
        if (far - t.crown > off) (off = far - t.crown), (x = c[0] / far), (z = c[2] / far);
      }
      (foot[0] -= x * off), (foot[1] -= over), (foot[2] -= z * off);
      to.tint = lit(o.dim * (0.72 + 0.4 * up) * lerp(0.9, 1.1, roll2(seed, i * 8 + k, 2)), (roll2(seed, i * 8 + k, 3) - 0.5) * 0.14, o.paint);
      const at = to.count, sway = swayOf(t, p.hang > 0.3 ? lerp(l.at[1], t.height, 0.35) : l.at[1]), phase = roll2(seed, i, 4);
      to.card(foot, way, side, high * 2, wide * 2, unit(plus(out, cross(side, way), 0.35)), 0, [sway, 0.02, phase], [sway * 1.05, 0.05, phase]);
      shaded(to, at, 0.78, 1.1, roll2(seed, i * 8 + k, 7) < 0.5);
    }
  });
}
