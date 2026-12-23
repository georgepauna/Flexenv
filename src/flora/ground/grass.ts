// Grass. One plant is a tuft that a renderer draws a hundred thousand times, so every triangle is counted. A tuft stands
// in the colour of the ground it grows on and is lighter only at its tips, so that where drawn grass ends the eye finds no edge.
import type { P3 } from '../../geom';
import type { Look } from '../../look';
import { clamp, cos, lerp, sin, TAU } from '../../maths';
import { add, along, arc, cards, dim, few, form, give, grow, linear, mix, over, printed, ribbon, sideOf, skin, stalks, way, type Bunch, type Stalk } from './parts';

/** Tint up a blade, by its own number: in shade at the foot, light and a little yellow at the tip; now and then a dry one. */
const blade = (own: number, foot = 0.62, tip = 1.25): ((t: number) => P3) => {
  const k = 0.84 + 0.32 * own, dry = own > 0.86 ? 1 : 0;
  return (t) => {
    const v = lerp(foot, tip, 1 - (1 - t) * (1 - t)) * k, y = 0.02 + t * (0.07 + 0.4 * dry);
    return [v * (1 + y), v * (1 + y * 0.6), v * (1 - y * 0.6)];
  };
};
/** What stands on a stalk of grass in seed: 1 a loose plume, 2 a tight spike, 3 a haze of single seeds, 4 brown knots that hang to one side. */
/** An ear's own colour, over that of the leaves, as it is multiplied by theirs: half-way between their summer and their autumn, so that it is straw in both and turns red in neither. */
const eared = (b: Bunch): P3 => {
  const c = linear(b.s.p.ear), s = linear(b.s.leaves[1]), a = linear(b.s.leaves[2] ?? b.s.leaves[1]);
  return over(c, [Math.sqrt(s[0] * a[0]), Math.sqrt(s[1] * a[1]), Math.sqrt(s[2] * a[2])]);
};
function ear(b: Bunch, s: Stalk, line: readonly P3[], kind: number, bend: number): void {
  const k = b.leaves(), c = eared(b), g = give(bend, b.size.height, s.phase), h = b.size.height, long = h * b.s.p.long, fat = lerp(1, 1.9, b.c), r = b.dice(`ear${s.own[0]}`);
  const tip = line[line.length - 1], { to } = along(line, 1);
  if (kind === 2) {
    const w = long * 0.085 * fat, foot = add(tip, to, -long);
    ribbon(k, [foot, add(foot, to, long * 0.4), tip], sideOf(s.yaw), { wide: [0, w * 2, 0], tint: (t) => dim(c, 0.75 + 0.4 * t), give: g, up: 0.45 });
    ribbon(k, [foot, add(foot, to, long * 0.4), tip], sideOf(s.yaw + 1.57), { wide: [0, w * 2, 0], tint: (t) => dim(c, 0.7 + 0.35 * t), give: g, up: 0.45 });
    return;
  }
  const n = kind === 4 || b.c > 0.5 ? 4 : kind === 3 ? 7 : 6;
  for (let i = 0; i < n; i++) {
    const t = kind === 4 ? 0.62 + 0.13 * i : 1 - (long / h) * (1 - i / n), a = s.yaw + (kind === 4 ? (i % 2 ? 0.7 : -0.7) : i * 2.4 + r()), foot = along(line, t).at, spread = (kind === 3 ? 0.75 : kind === 4 ? 0.5 : 0.42) * (1 - (0.55 * i) / n), out = way(a, kind === 4 ? -0.5 : 0.9 - 0.25 * r());
    const far = add(foot, out, long * spread), mid = add(add(foot, out, long * spread * 0.55), [0, long * 0.05, 0]), wide = long * (kind === 3 ? 0.035 : kind === 4 ? 0.12 : 0.075) * fat;
    ribbon(k, [foot, mid, far], sideOf(a), { wide: [0, wide, 0], tint: (u) => dim(c, 0.8 + 0.35 * u), give: g, flutter: 0.01, up: 0.5 });
  }
}

/** Draws a tuft, or a clump, in one of the ways a look has grass. */
export function sward(b: Bunch, style: Look['grass']): void {
  const { p } = b.s, h = b.size.height, bend = p.bend * h, foot = b.size.crown * p.foot, big = p.blades > 30, k = b.leaves({}, true);
  b.whole = 'first';
  if (style === 'none') return;
  const go = (s: Stalk): [number, number] => [p.from + p.lean * s.out * (0.6 + 0.6 * s.own[1]), lerp(p.from, p.to, 0.35 + 0.65 * s.own[2]) + p.lean * s.out];
  const seeds = (n: number, segs: number): void => {
    if (p.ear) for (const s of stalks(b, n, foot * 0.7, 0.84, 'seeds')) {
      const line = arc(s.at, s.yaw, { high: s.high }, 0.04 + 0.1 * s.own[0], 0.2 + p.nod * (0.6 + 0.6 * s.own[1]), segs, 2), c = eared(b), w = p.wide * 0.35 * lerp(1, 2.4, b.c);
      ribbon(k, line, sideOf(s.yaw), { wide: [...line.slice(1).map(() => w), 0], tint: (t) => mix([0.5, 0.55, 0.4], dim(c, 0.85), clamp(t * 1.3)), give: give(bend, h, s.phase), up: 0.5 });
      if (segs > 1) ear(b, s, line, p.kind, bend);
      else ribbon(k, [along(line, 1 - p.long).at, along(line, 1 - p.long * 0.55).at, line[1]], sideOf(s.yaw + 0.8), { wide: [0, h * p.long * 0.26, 0], tint: (t) => dim(c, 0.85 + 0.2 * t), give: give(bend, h, s.phase), up: 0.5 });
    }
  };
  // blades stand lower than the seed heads above them
  const under = p.ear && !(b.lod === 2 && style === 'spikes') ? p.sward : 1;
  if (b.lod === 2 && style !== 'spikes') {
    // (there are half as many of them from here on: each stands for two. A picture is denser than a tuft of blades)
    style === 'blades' && p.foot < 0.7 ? cards(b, 1, 1.25) : cards(b, 2);
  } else if (style === 'blades') {
    const near = b.lod === 0, n = near ? p.blades : big ? 16 : 8 - (p.ear ? 2 : 0);
    for (const s of stalks(b, n, foot, p.least)) {
      const [from, to] = go(s), segs = near ? (s.high * under > 0.22 ? 3 : 2) : 2, w = p.wide * (near ? 1 : 2.1) * lerp(0.8, 1.2, s.own[1]);
      const line = arc(s.at, s.yaw, to > 1.4 && s.out ? { long: s.high * under * 1.25 } : { high: s.high * under }, from, to, segs, p.ease);
      ribbon(k, line, sideOf(s.yaw + (s.own[0] - 0.5) * 1.4), { wide: near ? (segs === 3 ? [w * 0.75, w, w * 0.72, 0] : [w * 0.85, w * 0.9, 0]) : [0, w, 0], tint: blade(s.own[0]), give: give(bend, h, s.phase), flutter: h * 0.05, up: 0.72 });
    }
    seeds(near ? p.seeds : Math.min(big ? 3 : 1, p.seeds), near ? 2 : 1);
  } else if (style === 'tufts') {
    // (the picture is of one tight tuft: grass that makes a sward is spread at the foot)
    const pic = b.card(), n = b.lod ? 2 : 4, tight = 1 - 0.55 * p.foot, light = printed(b.s.leaf, b.look.surface === 'ink'), r = b.dice('cards'), turn = r() * TAU;
    for (let i = 0; i < n; i++) {
      // each card stands off the middle and leans outward, so that no two share a line and the tuft is round from above too
      const a = turn + (i / n) * TAU * (b.lod ? 0.5 : 1) + (r() - 0.5) * 0.5, off = b.lod ? 0 : foot * 0.45, high = h * (i ? lerp(0.82, 1, r()) : 1), wide = b.size.crown * (b.lod ? 1.9 : 1.55), k1 = 0.9 + 0.22 * r();
      const line = arc([cos(a) * off, 0, sin(a) * off], a, { high }, b.lod ? 0 : 0.02, b.lod ? 0 : 0.25 + p.to * 0.42, b.lod ? 1 : 2, 1.4);
      ribbon(pic, line, sideOf(a), { wide: line.map(() => wide), shows: line.map((_, j) => (j ? lerp(tight, 1, 0.75 + 0.25 * j) : tight)), tint: (t) => dim(light(t), k1), give: give(bend, h, r()), flutter: h * 0.04, up: 0.75 });
    }
    if (!b.lod && b.s.leaf !== 'drygrass') seeds(Math.min(2, p.seeds ?? 0), 2);
  } else {
    // chunky leaves with a keel, broadest a third of the way up: few, fat and bent well apart
    const n = b.lod === 0 ? few(big ? 22 : p.ear ? 5 : 8, big ? 10 : p.ear ? 4 : 6, b.c) : b.lod === 1 ? (big ? 8 : 3) : big ? 5 : 2, width = Math.sqrt(b.size.crown * h) * lerp(0.13, 0.22, b.c) * (big ? 0.72 : 1) * (b.lod === 2 ? 1.5 : b.lod ? 1.25 : 1);
    stalks(b, n, foot * 0.8, p.least * 0.9, 'spikes').forEach((s, i) => {
      const lean = i ? 0.15 + 0.65 * s.out + 0.15 * s.own[1] : 0.04, tall = s.high * under * (i ? 0.95 : 1), line = arc(s.at, i ? s.yaw : 0, i ? { long: tall * 1.12 } : { high: tall }, lean * 0.5, lean + 0.3 + 0.45 * p.to, b.lod ? 2 : 3, 1.3), side = sideOf(i ? s.yaw : 0), back = way(i ? s.yaw : 0), g = give(bend, h, s.phase), k1 = 0.94 + 0.14 * s.own[0], w = width * lerp(0.85, 1.1, s.own[2]);
      const tint = (t: number): P3 => dim(mix([0.86, 0.88, 0.84], [1.24, 1.2, 0.96], t), k1);
      if (b.lod) return ribbon(k, line, side, { wide: [0, w, 0], tint, give: g, up: 0.5 });
      // three sides: flat towards the middle of the tuft, a keel on its back
      skin(k, line.map((q, j) => (j === 3 ? [q, q, q] : [add(q, side, [0.3, 0.5, 0.38][j] * w), add(q, back, [0.2, 0.26, 0.18][j] * w), add(q, side, [-0.3, -0.5, -0.38][j] * w)])), { give: g, tint, up: 0.35 });
    });
    if (b.lod < 2 && p.ear) seeds(b.lod ? 1 : Math.min(big ? 3 : 2, p.seeds), b.lod ? 1 : 2);
  }
}
form('grass', (b) => sward(b, b.look.grass));

const summer = (spring: string, high: string, autumn: string, winter: string): [string, string, string, string] => [spring, high, autumn, winter];
grow('grass',
  { id: 'turf', label: 'Short grass', says: 'The green of lawns, banks and grazed hills', form: 'grass', height: [0.09, 0.16], spread: 4.2, warmth: [-6, 22], rain: [0.25, 1], damp: [0.2, 0.85], steep: 48, leaves: summer('#648a38', '#5d7a38', '#74763c', '#6d6a42'), leaf: 'grass', p: { blades: 24, wide: 0.016, foot: 0.8, from: 0.08, to: 0.8, lean: 0.3, ease: 1.2, least: 0.5, bend: 0.35 } },
  { id: 'meadowgrass', label: 'Meadow grass', says: 'Knee-high grass in seed, as it stands before it is mown', form: 'grass', height: [0.45, 0.7], spread: 1.18, warmth: [-2, 20], rain: [0.3, 0.9], damp: [0.25, 0.8], leaves: summer('#6f913c', '#6f8440', '#90874b', '#847a50'), leaf: 'grass', p: { blades: 14, wide: 0.014, foot: 0.55, from: 0.05, to: 1.15, lean: 0.25, ease: 1.5, least: 0.55, bend: 0.5, sward: 0.72, seeds: 2, ear: 0xb79f6c, kind: 1, long: 0.3, nod: 0.5 } },
  { id: 'drytuft', label: 'Dry grass', says: 'Bunches of straw-coloured grass with bare earth between', form: 'grass', height: [0.28, 0.5], spread: 1.35, warmth: [4, 30], rain: [0.05, 0.45], damp: [0, 0.45], leaves: summer('#99954f', '#a8965a', '#ab915a', '#9c885a'), leaf: 'drygrass', p: { blades: 20, wide: 0.009, foot: 0.31, from: 0.06, to: 0.8, lean: 0.5, ease: 1.1, least: 0.5, bend: 0.3, sward: 0.85, seeds: 2, ear: 0xcbb27a, kind: 2, long: 0.22, nod: 0.25 } },
  { id: 'tussock', label: 'Tussock', says: 'A mop of long grass on a mound of its own dead leaves', form: 'grass', height: [0.45, 0.8], spread: 1.9, warmth: [-6, 14], rain: [0.25, 0.95], damp: [0.3, 1], leaves: summer('#87904a', '#928c4c', '#a88a4a', '#a08a58'), leaf: 'drygrass', p: { blades: 22, wide: 0.017, foot: 0.22, from: 0.08, to: 2.1, lean: 0.45, ease: 1.2, least: 0.62, bend: 0.3 } },
  { id: 'marram', label: 'Marram', says: 'The stiff grey-green grass that holds a sand dune together', form: 'grass', height: [0.5, 0.9], spread: 1, warmth: [2, 24], rain: [0.05, 0.9], damp: [0, 0.4], steep: 42, leaves: summer('#8c9c68', '#8f9a66', '#a09a68', '#9c946c'), leaf: 'drygrass', p: { blades: 19, wide: 0.01, foot: 0.45, from: 0.03, to: 0.7, lean: 0.3, ease: 2, least: 0.5, bend: 0.35, sward: 0.9, seeds: 1, ear: 0xd2bf8c, kind: 2, long: 0.2, nod: 0.05 } },
  { id: 'sedge', label: 'Sedge', says: 'Three-sided blades and brown knots of seed on wet ground', form: 'grass', height: [0.35, 0.6], spread: 1.48, warmth: [-8, 22], rain: [0.35, 1], damp: [0.6, 1], leaves: summer('#66803a', '#6a7a3a', '#94803e', '#857444'), leaf: 'sedge', p: { blades: 15, wide: 0.015, foot: 0.45, from: 0.06, to: 1.35, lean: 0.3, ease: 1.6, least: 0.55, bend: 0.35, sward: 0.86, seeds: 2, ear: 0x5a4028, kind: 4, long: 0.2, nod: 0.5 } },
  { id: 'ricegrass', label: 'Rice grass', says: 'Wiry bunches under a haze of seed, out on dry sand', form: 'grass', height: [0.35, 0.6], spread: 1.2, warmth: [2, 24], rain: [0.03, 0.4], damp: [0, 0.35], leaves: summer('#94995a', '#a39a62', '#b39c68', '#a08e64'), leaf: 'drygrass', p: { blades: 15, wide: 0.008, foot: 0.35, from: 0.04, to: 0.75, lean: 0.4, ease: 1.2, least: 0.5, bend: 0.35, sward: 0.75, seeds: 2, ear: 0xd9c89c, kind: 3, long: 0.42, nod: 0.25 } },
);
