// Trees with a trunk and boughs: broadleaves, conifers and dead ones.
import type { P3, Solid } from '../../geom';
import { clamp, cos, lerp, sin, smooth, TAU } from '../../maths';
import type { Look } from '../../look';
import { faceted, Sink } from '../../mesh/build';
import type { Buffers, Mesh, Paint } from '../../mesh/types';
import { roll2 } from '../../rng';
import { seen } from '../seen';
import { registerGrower, registerSpecies } from '../registry';
import type { Grower, Plant, PlantOptions, Species } from '../types';
import { drawFruit, drawWood, footOf, type Wood } from './bark';
import { brush, STALK } from './crown';
import { bulksOf, crownOf, foliage } from './foliage';
import { frameOf, treeOf, type Frame, type Lobe, type Tree } from './grow';
import { TREES } from './species';
import { between, hexOf, linearOf, pour, tinted, tintTo } from './wood';

/** What stops a body: a post, and what stands round it. */
function solidsOf(f: Frame): Solid[] {
  const { p, trunk, height, clear } = f, high = Math.max(Math.min(height * 0.9, clear + (height - clear) * 0.35), 2), post: Solid = { shape: 'cylinder', at: [0, 0, 0], radius: trunk, height: high }, foot = footOf(f);
  if (p.hollow) {
    // (a ring with a gap where the hollow opens, so that one can step in)
    const out: Solid[] = [{ shape: 'cylinder', at: [0, p.hollow * height, 0], radius: trunk, height: high - p.hollow * height }];
    for (let k = 0; k < 8; k++) { const a = -TAU / 4 + 0.72 + ((k + 0.5) / 8) * (TAU - 1.44); out.push({ shape: 'box', at: [cos(a) * trunk * 0.78, 0, -sin(a) * trunk * 0.78], size: [trunk * 0.5, p.hollow * height, trunk * 0.62], yaw: a }); }
    return out;
  }
  if (p.buttress) return [post, ...f.roots.map(([a, s]): Solid => { const far = trunk * (1 + p.buttress * s * 0.62); return { shape: 'box', at: [(cos(a) * far) / 2, 0, (-sin(a) * far) / 2], size: [far, foot * 0.42, trunk * 0.35], yaw: a }; })];
  if (p.stilts) return [{ ...post, radius: trunk + height * 0.13, height: height * 0.2 }, post];
  if (p.props) return [post, ...f.props.map(([x, z]): Solid => ({ shape: 'cylinder', at: [x, 0, z], radius: trunk * 0.24, height: clear }))];
  return [p.snapped > 0.1 ? { ...post, height } : post];
}
const kept = new WeakMap<Species, Map<number, Plant>>();
function plantOf(s: Species, variant: number): Plant {
  let of = kept.get(s);
  if (!of) kept.set(s, (of = new Map()));
  let k = of.get(variant);
  if (!k) { const f = frameOf(s, variant); of.set(variant, (k = { species: s.id, variant, height: f.height, trunk: f.trunk, crown: f.crown, clear: f.clear, solids: solidsOf(f) })); }
  return k;
}

/** Draws every part to exactly the height and the width the tree is said to have: no look or level is a head taller than another. */
function fit(t: Tree, sinks: Sink[], cards?: Sink): void {
  let high = 0, wide = 0;
  const see = (x: number, y: number, z: number): void => void ((high = Math.max(high, y)), (wide = Math.max(wide, x * x + z * z)));
  for (const s of sinks) if (s === cards) seen(s, see); else for (let i = 0; i < s.pos.length; i += 3) see(s.pos[i], s.pos[i + 1], s.pos[i + 2]);
  if (!high) return;
  // (the trunk keeps the thickness that stops a body: only what stands well out from it is moved)
  const up = t.height / high, out = clamp(t.crown / Math.sqrt(wide), 0.7, 1.4), near = Math.min(t.trunk * 1.5, t.crown * 0.3), far = Math.min(t.trunk * 4, t.crown * 0.75);
  for (const s of sinks) for (let i = 0; i < s.pos.length; i += 3) {
    const y = s.pos[i + 1], k = lerp(1, out, smooth(near, far, Math.sqrt(s.pos[i] * s.pos[i] + s.pos[i + 2] * s.pos[i + 2])));
    (s.pos[i] *= k), (s.pos[i + 2] *= k), (s.pos[i + 1] = y > 0 ? y * up : y);
  }
}
/** Flat facets, each of one tint a little its own. */
function cut(b: Buffers, seed: number): Buffers {
  const f = faceted(b);
  for (let t = 0; t < f.color.length; t += 9) {
    const k = lerp(0.9, 1.1, roll2(seed, t, 1));
    for (let c = 0; c < 3; c++) { const v = ((f.color[t + c] + f.color[t + c + 3] + f.color[t + c + 6]) / 3) * k; f.color[t + c] = f.color[t + c + 3] = f.color[t + c + 6] = v; }
  }
  return f;
}

type Level = 0 | 1 | 2;
/** The most triangles a tree may have, by level: with every leaf, and in the looks of few shapes. */
const MOST = { cards: [22000, 3900, 186], clumps: [8400, 1900, 186], blobs: [3200, 900, 118], facets: [2200, 700, 118] } as const;
function woodOf(t: Tree, o: Required<PlantOptions>, lod: Level, within?: Lobe[]): Wood {
  const { chunk, rough, leaves } = o.look, cards = leaves === 'cards', bare = !t.sites.length, { tiers, column } = crownOf(t), solid = leaves === 'blobs' || leaves === 'facets';
  // (what a close crown hides is not made, but if it is bare for a season there must be something to see then)
  const falls = t.s.leaves.includes(null) && solid && lod < 2, closed = (tiers && !cards) || (column && (lod > 0 || !cards)), hidden = within || closed;
  const base = { most: MOST[leaves][lod] * (bare ? 0.9 : 0.36), within, falls, reach: falls && closed ? (tiers ? 0.5 : 0.7) : 1 }, few = falls ? (leaves === 'blobs' ? 34 : 22) - 10 * lod : 1;
  if (lod === 0) return { ...base, limbs: hidden && !within ? few : within && falls ? few : column ? 40 : bare ? Math.round(lerp(1000, 60, Math.min(1, chunk * 1.15))) : chunk < 0.5 ? 1000 : Math.round(lerp(90, 14, clamp((chunk - 0.5) / 0.35))), sides: Math.round(lerp(24, 9, chunk) * (t.trunk > 1.2 ? 1.6 : 1)), least: falls ? 0 : within ? t.trunk * 0.17 : chunk * 0.055 * Math.min(1, t.trunk * 3), spare: lerp(2.2, 3.4, chunk), rough };
  if (lod === 1) return { ...base, limbs: falls ? few : hidden && !within ? 1 : cards || bare ? 34 : 9, sides: cards ? 8 : 7, least: falls ? 0 : within ? t.trunk * 0.17 : 0.012, spare: 3, rough: 0 };
  return { ...base, limbs: bare ? 20 : Math.min(3, t.p.arms), sides: bare ? 4 : 3, least: 0, spare: bare ? 8 : 14, rough: -1 };
}
/** The colour that a tree of a kind may lean to beside its fellows: lighter and a little warmer, and never that of another season. */
const cousin = (hex: string): string => tinted(hex, [1.7, 1.45, 1.25]);
/**
 * Leaves as a look would paint them. Where they are one mass and not many with shade between them they are fresh and light, as in a picture book: what is green all the year stays the deeper and cooler of the two, and what is not
 * green keeps its hue. A look that lays on more colour takes the blue out of a dark green, and what is left is yellow: it is given more of it to begin with.
 */
function drawnAs(s: Species, look: Look): Species['leaves'] {
  const solid = look.leaves === 'blobs' || look.leaves === 'facets', green = (c: string): boolean => { const l = linearOf(c); return l[1] > l[0] && l[1] > l[2]; };
  if (look.leaves === 'cards') return s.leaves;
  const by: P3 = !solid ? [0.94, 1.02, 1 + (look.saturation - 1) * (s.leaves[3] ? 2 : 4)] : s.leaves[3] ? [0.9, 1.25, 1.5] : [1.2, 1.42, 2], to = s.leaves[3] ? '#3f9a62' : '#5fae44';
  return s.leaves.map((c) => c && (green(c) ? between(tinted(c, by), to, solid ? 0.25 : 0) : solid ? tinted(c, [1.1, 1.6, 1.5]) : c)) as Species['leaves'];
}
/** From afar a season without leaves is the brown of its twigs, so that a bare wood is a haze and not a gap. */
const HAZE = '#685c44';

function mesh(s: Species, variant: number, o: Required<PlantOptions>): Mesh {
  const t = treeOf(s, variant), { look, lod } = o, { p } = t, wood = new Sink(), leaf = new Sink(), twigs = new Sink(), fruit = new Sink(), leafy = t.sites.length > 0, own = drawnAs(s, look), summer = own[1], paints: Record<string, Paint> = {}, parts: Record<string, Buffers> = {};
  const drawn = look.leaves === 'cards' || look.leaves === 'clumps', picture = leafy && drawn ? s.leaf : undefined, bulks = leafy && !drawn ? bulksOf(t, lod) : [], bareSome = s.leaves.includes(null);
  drawWood(t, wood, look, woodOf(t, o, lod, !drawn && bulks.length ? bulks : undefined));
  if (p.fruit && lod === 0) drawFruit(t, fruit, Math.round(p.fruit * lerp(1, 0.35, look.chunk)), p.fruitsize * (1 + 1.6 * look.chunk), drawn ? [] : bulks);
  if (bareSome && picture && lod < 2) brush(t, twigs, lod ? 110 : Math.round(lerp(340, 150, look.chunk)));
  const all = [wood, leaf, twigs, fruit], most = MOST[look.leaves][lod] * (look.leaves === 'cards' && !lod ? 1 - 0.75 * look.chunk * look.chunk - 0.38 * look.chunk : 1);
  if (leafy) foliage(t, leaf, { look, lod, picture: drawn, bulks, left: () => Math.max(lod < 2 ? 8 : 3, Math.floor((most - all.reduce((n, k) => n + k.idx.length, 0) / 3) / 2)) });
  fit(t, all, drawn && lod === 2 ? leaf : undefined);
  const bark: Paint = { color: hexOf(p.wood), varies: between(hexOf(p.wood), '#8a8478', 0.25), kind: 'matte', surface: s.bark }, make = (k: Sink): Buffers => (look.facet ? cut(k.buffers(), t.seed) : k.buffers());
  // (a tree of blossom is told near by from its leaves, which come when that has gone; farther off one picture is both)
  const blooms = s.leaf === 'blossom' && look.leaves === 'cards' && lod === 0;
  const leaves: Paint = { color: summer, varies: cousin(summer), turns: blooms ? [null, own[1], own[2], own[3]] : own, kind: 'leaf', ...(picture ? { picture: blooms ? 'beech' : picture, both: true, surface: 'leaf' } : {}) };
  // what is bare for a season keeps its twigs apart from its leaves; what never is needs but one paint as soon as its bark is too far off to be looked at
  const fine: Paint = { color: between(hexOf(p.wood), '#33261f', 0.82), kind: 'matte', picture: 'bare', both: true }, year = [own[0], own[1], own[2] ?? HAZE, own[3] ?? HAZE];
  if (!leafy) (parts.bark = make(wood)), (paints.bark = bark);
  else if (lod === 2 || (lod === 1 && !bareSome)) {
    // (right in summer: whoever turns the leaves with the year leaves out what is laid at the stalk)
    pour(wood, leaf, picture ? STALK : null, tintTo(leaves.color, hexOf(p.wood)));
    (parts.leaves = make(leaf)), (paints.leaves = { ...leaves, turns: [year[0], year[1], year[2], year[3]] });
  } else {
    if (lod === 1 && twigs.count) pour(wood, twigs, STALK, tintTo(fine.color, hexOf(p.wood))), (parts.twigs = make(twigs)), (paints.twigs = fine);
    else {
      (parts.bark = make(wood)), (paints.bark = bark);
      if (twigs.count) (parts.twigs = make(twigs)), (paints.twigs = fine);
    }
    (parts.leaves = make(leaf)), (paints.leaves = leaves);
    // (on the same twigs; `color` is for whoever has no year, and to them it is one with the leaves)
    if (blooms) (parts.blossom = parts.leaves), (paints.blossom = { ...leaves, picture, turns: [own[0], null, null, null] });
    if (fruit.count) (parts.fruit = make(fruit)), (paints.fruit = { color: '#b9352a', turns: [null, '#a8963c', '#b9352a', null], kind: 'matte' });
  }
  return { groups: [{ name: s.id, layer: 'plant', parts }], paints, triangles: Object.values(parts).reduce((n, b) => n + (b.index?.length ?? b.position.length / 3) / 3, 0), lod };
}
const grower: Grower = { plant: plantOf, mesh };
for (const form of ['boughs', 'tiers', 'forks', 'stubs']) registerGrower(form, grower);
registerSpecies(...TREES);
