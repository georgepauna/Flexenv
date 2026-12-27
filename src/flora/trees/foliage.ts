// Which leaves a look would have on a tree at a level, and the lumps that stand for its crown where leaves are solid.
import type { P3 } from '../../geom';
import type { Look } from '../../look';
import { clamp, lerp, smooth } from '../../maths';
import { Sink, unit } from '../../mesh/build';
import { hash, roll2 } from '../../rng';
import { HEART } from '../../surface';
import { beads, dabs, drapes, flame, hull, joined, lump, masses, puffs, roofs, shingles, skirts, sprays } from './crown';
import type { Lobe, Tree } from './grow';
import { long, pour } from './wood';

/** What kind of crown it is, for all that draws it: in tiers, a column, weeping, or in plates one over another. */
export function crownOf(t: Tree): { tiers: boolean; column: boolean; weeps: boolean; plates: boolean } {
  const { p } = t, tiers = t.skirts.length > 0, column = p.about > 0 && !p.tuft;
  return { tiers, column, weeps: p.hang > 0.3, plates: p.flat < 0.45 && !tiers && !column };
}
/** The masses that stand for a crown: enough for the shape its nature gives it, and no more. None for one that is a stack of skirts or a flame. */
export function bulksOf(t: Tree, lod: 0 | 1 | 2): Lobe[] {
  const { p } = t, { tiers, column, weeps, plates } = crownOf(t);
  if (tiers || column) return [];
  const squat = p.flat < 0.6 ? p.flat * 1.1 : clamp((0.3 * (t.height - t.clear)) / t.crown, 0.74, 1.25);
  const many = lod === 2 ? (weeps ? 1 : p.arms > 2 || p.stilts || p.props || p.stems > 1 ? 3 : plates ? 5 : 4) : (p.tuft && p.about ? [18, 11] : plates ? [11, 9] : p.flat < 0.6 ? [8, 7] : weeps ? [6, 3] : t.height - t.clear > t.crown * 2.6 ? [7, 5] : [10, 7])[lod];
  const all = masses(t, many, squat).map((l) => ({ ...l, wide: l.wide * lerp(1.04, 0.84, p.airy), high: l.high * lerp(1.04, 0.86, p.airy) }));
  return (plates ? all : joined(all, lod === 2 ? 0.72 : 0.86)).concat(weeps ? drapes(t, 9 - 3 * lod) : []);
}
/**
 * The same of a crown one looks into from below: `up` the masses over its boughs, under one skin, and `low` those far out on a low bough, each a clump of its own. What is low and close round the trunk is left out, or it would hide
 * where the boughs part. Nothing for a crown of another kind, or one with too little over its boughs.
 */
export function openOf(t: Tree, lod: 0 | 1 | 2): { up: Lobe[]; low: Lobe[] } | undefined {
  const { tiers, column, weeps, plates } = crownOf(t);
  if (tiers || column || plates || weeps || t.p.tuft) return undefined;
  const over: Lobe[] = [], low: Lobe[] = [];
  for (const l of t.lobes) {
    const c = t.axis(l.at[1]);
    if (l.at[1] - l.high > t.clear + (t.height - t.clear) * 0.2) over.push(l);
    else if (long([l.at[0] - c[0], 0, l.at[2] - c[2]]) > 0.4 * t.crown) low.push({ at: l.at, wide: l.wide * 0.85, high: l.high * 0.8 });
  }
  return over.length < 4 ? undefined : { up: bulksOf({ ...t, lobes: lod < 2 ? over : over.concat(low) }, lod), low: lod < 2 ? low : [] };
}
/** Puts the leaves of a tree into `leaf`. `low`: how many of the last bulks are clumps of their own, under a crown that is open below. `left` is how many cards there may still be. */
export function foliage(t: Tree, leaf: Sink, o: { look: Look; lod: 0 | 1 | 2; picture: boolean; bulks: Lobe[]; low?: number; left: () => number }): void {
  const { look, lod, picture, bulks, low, left } = o, { p } = t, { tiers, column, weeps, plates } = crownOf(t);
  let plain = 0;
  // (the dark heart of a crown, that stops the sky from showing through all of it; flat beneath, where one who stands under it would see it bare)
  const heart = (many: number, cuts: number, size: number, dark: number, rough = 0.2): void => {
    const core = new Sink(), tint = (w: P3): P3 => { const l = dark * (0.8 + 0.3 * w[1]); return [l * 0.92, l, l * 1.06]; };
    if (column) flame(t, core, { sides: lod === 2 ? 4 : 8, rings: lod === 2 ? 4 : 6, grow: size, rough: 0.1, tint: (h) => tint([0, h, 0]) });
    else masses(t, many).forEach((l, i) => lump(t, core, l, cuts, { rough, under: 0.3, grow: size * (p.tuft ? 0.7 : 1), tint, seed: hash(t.seed, `heart${i}`) }));
    pour(core, leaf, picture ? [HEART[0], HEART[1]] : null), (plain = leaf.col.length);
  };
  const lights = (h: number, up: number, by = 1): P3 => { const l = clamp(0.68 + 0.16 * h + 0.3 * up, 0.42, 1.12) * by; return [l * (1 + (l - 0.8) * 0.35), l, l * (1 + (0.8 - l) * 0.7)]; };
  // (dim in the clefts between two masses: what makes a heap of clouds of them and not one slab)
  const shut = (own: Lobe, at: P3): number => bulks.reduce((most, l) => (l === own ? most : Math.max(most, smooth(1.3, 0.92, long([(at[0] - l.at[0]) / l.wide, (at[1] - l.at[1]) / l.high, (at[2] - l.at[2]) / l.wide])))), 0);
  const solid = (to: Sink, grow: number, dim: number): void => {
    const sharp = look.leaves === 'shards', flat = sharp || look.leaves === 'facets', tint = (h: number, up: number, by = 1): P3 => { const c = lights(h, up, by); return [c[0] * dim, c[1] * dim, c[2] * dim]; };
    if (sharp && !tiers && !column && !plates) {
      // (a clump is of 80 triangles, or of 20: from the fifth on, on a tree with fruit and from farther off)
      const open = low !== undefined, over = bulks.length - (low ?? 0), own = (w: P3, at: P3): P3 => tint((at[1] - t.clear) / (t.height - t.clear), w[1]);
      bulks.slice(over).forEach((l, i) => lump(t, to, l, lod || i > 3 || p.fruit ? 0 : 1, { rough: 0.5, under: 0.7, grow: 1, tint: own, seed: hash(t.seed, `low${i}`) }));
      hull(t, to, bulks.slice(0, over), { cuts: 3 - lod, rough: [0.085, 0.11, 0.1][lod], leaves: [54, 17, 0][lod] - (lod < 2 ? low ?? 0 : 0), leaf: t.crown * (lod ? 0.2 : 0.14), hangs: open ? 0 : [0, 0, 0.7][lod], roof: open ? 0.3 : 0, tint: own });
    } else if (tiers && sharp) skirts(t, to, { sides: [14, 10, 6][lod], grow, wave: 0, star: [0.2, 0.2, 0][lod], many: [7, 5, 3][lod], droop: 0.12 + p.hangs * 0.14, plain: lod === 2, tint: (h, i) => tint(h, [-1.2, -0.5, 0.4, 1][i]) });
    else if (tiers) skirts(t, to, { sides: (flat ? [8, 6, 5] : [22, 12, 6])[lod], grow, wave: flat ? 0.12 : 0.06, many: lod === 2 ? 4 : 5, droop: 0.12 + p.hangs * 0.14, plain: lod === 2, tint: (h, i) => tint(h, [-1.2, -0.5, 0.4, 1][i]) });
    else if (column) flame(t, to, { sides: (flat ? [8, 6, 5] : [18, 10, 5])[lod], rings: (flat ? [6, 5, 4] : [14, 8, 4])[lod], grow, rough: flat ? 0.2 : 0.18, tint: (h, out) => tint(h, out[1]) });
    else bulks.forEach((l, i) => {
      const how = { under: 0.72, grow, tint: (w: P3, at: P3): P3 => tint((at[1] - t.clear) / (t.height - t.clear), w[1], (0.93 + 0.14 * roll2(t.seed, i, 61)) * (1 - 0.4 * shut(l, at))), seed: hash(t.seed, `mass${i}`) };
      lump(t, to, l, lod === 2 || (sharp && lod && bulks.length > 6) ? 0 : flat || lod || bulks.length > 12 ? 1 : 2, { ...how, rough: flat ? 0.3 : lod === 2 ? 0.16 : 0.07 });
    });
  };
  if (picture && lod === 2) {
    // from afar: large cards all round, over a dim heart that keeps the sky out
    const paint = look.leaves === 'clumps' ? 1 : 0, many = (each: number): number => Math.max(1, Math.floor(left() / each)), o = { paint, dim: 0.93 };
    if (tiers) shingles(t, leaf, left(), paint);
    else if (column) heart(1, 0, 0.6, 0.36), ((n) => puffs(t, leaf, beads(t, n), left(), { paint, dim: 0.86, way: () => [0, 1, 0] }))(many(4));
    else if (weeps) heart(1, 0, 0.6, 0.36), ((n) => puffs(t, leaf, masses(t, n >> 1), n, o))(many(2.4)), ((n) => puffs(t, leaf, drapes(t, n), left(), { ...o, way: (l) => unit([(l.at[0] - t.axis(l.at[1])[0]) * 0.1, -t.crown, (l.at[2] - t.axis(l.at[1])[2]) * 0.1]) }))(many(3));
    else {
      if (p.airy < 0.6 && !plates) heart(1, 0, 0.5, 0.36);
      puffs(t, leaf, masses(t, many(2)), left(), o);
    }
  } else if (look.leaves === 'cards') {
    if (lod === 0) sprays(t, leaf, left(), look);
    else {
      if (p.airy < 0.6 && !tiers) heart(10, 0, 0.5, 0.36);
      tiers ? roofs(t, leaf, Math.min(420, left()), look) : sprays(t, leaf, Math.min(850, left()), look);
    }
  } else if (look.leaves === 'clumps') {
    const k = lod && !plates ? 7 : clamp(Math.round(t.lobes.length * 0.75), 5, 20);
    const tufts = p.tuft > 0 && p.about > 0;
    if (!tufts && !tiers && !(weeps && !lod)) heart(k, lod ? 0 : 1, column || weeps ? 0.6 : 0.56, look.surface === 'ink' ? 0.32 : 0.42, 0.25);
    const many = Math.min(left(), Math.round((lod ? 420 : 1700) * (1 - 0.45 * (look.chunk - 0.5))));
    if (tiers) shingles(t, leaf, Math.min(left(), lod ? 260 : 900), 1);
    else if (column || weeps || tufts) sprays(t, leaf, many, look);
    else dabs(t, leaf, masses(t, lod && !plates ? 14 : k), many, { paint: 1, fill: 3.1, most: 0.8, inset: 0.8 });
  } else solid(leaf, 1, 1);
  // (lines take near half of the light from a drawn leaf: what is between them is given it back)
  if (picture && look.surface === 'ink') for (let i = plain; i < leaf.col.length; i++) leaf.col[i] *= 1.75;
}
