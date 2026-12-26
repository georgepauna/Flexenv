// What stands on the land as a renderer sorts it, whichever it is: how near a kind is drawn at which level, how large each of its variants
// is, and what its shaders like to know of one that stands there: how much moss is on a rock, how closely others stand round a tree, how much of the sky is shut out over a bush.
import { plantOf, speciesOf, SPECIES, VARIANTS, VARIANTS_AT } from '../flora';
import type { P3 } from '../geom';
import type { Land } from '../land';
import { landAt } from '../mesh/around';
import type { Layer, Model } from '../model';
import { PI, pow } from '../maths';
import { ROCK_VARIANTS_AT, rockOf, ROCKS } from '../rocks';
import { PLOT, treesOver, type Strewn } from '../scatter';

/** How much a machine is asked to do with them: metres to which plants and rocks are at levels 0, 1 and 2, and to which trees are drawn at all; metres to which there is grass, and how much of it, 0 to 1; and draws a frame may take. */
export interface Fineness {
  plants: readonly [number, number, number];
  far: number;
  grass: number;
  thick: number;
  calls: number;
}
/** To how many metres a thing is at levels 0, 1 and 2, and how far off it is last seen; `pictured`: from the end of level 2 on it is a picture. */
export interface Ranges {
  near: [number, number, number];
  far: number;
  pictured: boolean;
}
const isRock = (layer: Layer): boolean => layer === 'rocks' || layer === 'stones';
/** Metres off at which a metre is about seven pixels of a screen of 1080 lines, and is let go: less of a machine that is spared. */
const lets = (q: Fineness): number => 40 + q.far / 14;
/** A big thing is near from farther off than a small one: `Fineness.plants` is told of what stands twelve metres high. (Trees go on, however low, to where the ground begins to be painted as woods.) */
export function rangesOf(layer: Layer, high: number, q: Fineness): Ranges {
  if (layer === 'grass' || layer === 'small') {
    // (these are drawn round the eye alone; ears of corn and heads of flowers change late, for theirs is a change one sees)
    const k = Math.min(1.3, Math.max(0.75, Math.sqrt(high / 0.4))), most = q.grass;
    return { near: [Math.min(q.plants[0] * 0.36 * k, most * 0.3), Math.min((6 + q.plants[1] * (layer === 'small' ? 0.4 : 0.26)) * k, most * 0.75), most], far: most, pictured: false };
  }
  // (reeds are denser and bushes simpler at level 2, which is to be seen from afar alone)
  const k = Math.min(1.7, Math.max(0.3, Math.sqrt(high / 12))), far = layer === 'trees' ? q.far : Math.min(q.far * (layer === 'rocks' ? 0.75 : 0.32), lets(q) * high), near = q.plants.map((d, i) => Math.min(d * (i === 1 && layer === 'under' ? Math.max(k, 0.55) : k), far)) as Ranges['near'];
  const pictured = (layer === 'trees' || layer === 'under') && far > near[2] * 1.2;
  if (!pictured) near[2] = far;
  return { near, far, pictured };
}
/** How many variants of a thing are told apart at each level: a small machine, and what is small, make do with fewer. */
export function variantsOf(layer: Layer, q: Fineness): [number, number, number] {
  const at = isRock(layer) ? ROCK_VARIANTS_AT : VARIANTS_AT, small = layer === 'grass' || layer === 'small' || layer === 'stones', most = q.calls < 400 ? 1 : q.calls < 1000 ? 2 : small ? 3 : layer === 'under' && q.calls < 1600 ? 3 : 9;
  return [Math.min(at[0], most), small || most < 3 ? 1 : Math.min(at[1], most), 1];
}
/** Metres across, high and deep of each variant of a kind at scale 1; and how high it is on the whole, which `rangesOf` goes by. */
export function sizesOf(layer: Layer, kind: string): { size: P3[]; high: number } {
  const size = Array.from({ length: isRock(layer) ? ROCK_VARIANTS_AT[0] : VARIANTS }, (_, v): P3 => {
    if (isRock(layer)) return rockOf(kind, v).size;
    const p = plantOf(kind, v);
    return [Math.max(p.crown * 2, 0.02), Math.max(p.height, 0.02), Math.max(p.crown * 2, 0.02)];
  });
  return { size, high: size.reduce((s, x) => s + (isRock(layer) ? Math.max(x[1], (x[0] + x[2]) / 2) : Math.max(x[1], x[0] * 0.6)), 0) / size.length };
}
/** The kinds of a layer that may stand somewhere in a place: the tallest of them says how far off its plots are wanted. */
export function kindsIn(model: Model, layer: Layer): string[] {
  const stand = model.kinds.map((k) => k.stand), rock = isRock(layer), ids = new Set(stand.flatMap((s) => (layer === 'trees' ? s.trees : layer === 'under' ? s.under : layer === 'rocks' ? s.rocks.of : layer === 'stones' ? s.stones.of : layer === 'small' ? s.small : s.grass).map(([id]) => id)));
  // (a hedge or a wall is no country's own, nor what somebody puts there)
  if (layer === 'under') ids.add('hedgebush').add('reeds');
  if (layer === 'stones') ids.add('drystone');
  return [...ids].filter((id) => (rock ? ROCKS : SPECIES).some((x) => x.id === id));
}
/** Where a tree is bole and nothing else, to be told from its crown where one paint has both: under this share of its height and nearer than this to its middle; and 1 if it stands bare in winter. */
export function boleOf(kind: string): P3 {
  const all = Array.from({ length: VARIANTS }, (_, v) => plantOf(kind, v)), clear = Math.min(...all.map((p) => p.clear / p.height));
  // (it goes on for some way behind the lowest leaves)
  return [clear + 0.25 * (1 - clear), Math.max(...all.map((p) => p.trunk)) * 2.2 + 0.05, speciesOf(kind).leaves[3] ? 0 : 1];
}

/** How damp the ground is at a place, 0 to 1. */
function dampOf(from: Land, x: number, z: number): number {
  const land = landAt(from, x, z), i = Math.min(land.nx - 1, Math.max(0, Math.round((x + land.model.size[0] / 2) / land.cell))), j = Math.min(land.nz - 1, Math.max(0, Math.round((z + land.model.size[1] / 2) / land.cell)));
  return land.damp[j * land.nx + i] / 255;
}
/** How much moss is on a rock that lies at a place, 0 to 1. */
export const mossOn = (land: Land, x: number, z: number, tint: number): number => Math.max(0, Math.min(1, (land.model.climate.rain - 0.35) * 1.5 + (dampOf(land, x, z) - 0.45) * 0.8 + (tint - 0.5) * 0.5));
const over = (land: Land, x: number, z: number): number => treesOver(landAt(land, x, z), x, z)[0];
/** Writes how much of the sky the trees over each bush of a plot shut out, as it is in the middle of its eight metres. */
function shadeOver(land: Land, s: Strewn, to: Float32Array): void {
  const n = 8, side = PLOT / n, x0 = s.px * PLOT, z0 = s.pz * PLOT, shut = new Float32Array(n * n).fill(-1), at = (v: number): number => Math.min(n - 1, Math.max(0, Math.floor(v / side)));
  for (let k = 0; k < s.count; k++) {
    const i = at(s.at[k * 3] - x0), j = at(s.at[k * 3 + 2] - z0), o = j * n + i;
    if (shut[o] < 0) shut[o] = over(land, x0 + (i + 0.5) * side, z0 + (j + 0.5) * side);
    to[k] = shut[o];
  }
}
/** Writes how closely trees stand round each of a plot, 0 to 1: how much of the ground there their crowns cover. What is over the edge of the plot is reckoned from how the woods are laid out, by as much as that comes to in the plot itself. */
function crowds(land: Land, s: Strewn, to: Float32Array): void {
  const n = 8, m = n + 2, side = PLOT / n, cover = new Float32Array(m * m), at = (v: number, from: number): number => Math.min(n, Math.max(1, Math.floor((v - from) / side) + 1)), cell = (i: number): number => at(s.at[i * 3 + 2], s.pz * PLOT) * m + at(s.at[i * 3], s.px * PLOT);
  const laid = (i: number, j: number): number => over(land, s.px * PLOT + (i - 0.5) * side, s.pz * PLOT + (j - 0.5) * side), sizes = s.kinds.map((k) => sizesOf(s.layer, k).size);
  for (let i = 0; i < s.count; i++) {
    const size = sizes[s.kind[i]], r = (size[s.variant[i]] ?? size[0])[0] * 0.5 * s.scale[i];
    cover[cell(i)] += (PI * r * r) / (side * side);
  }
  let is = 0, ought = 0;
  for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) (is += Math.min(1.5, cover[j * m + i])), (i + j) % 4 || (ought += laid(i, j) * 4);
  const by = ought > 0 ? Math.min(2, is / ought) : 0;
  if (by) for (let k = 0; k < m; k++) for (const [i, j] of [[k, 0], [k, m - 1], [0, k], [m - 1, k]]) cover[j * m + i] = laid(i, j) * by;
  for (let i = 0; i < s.count; i++) {
    const o = cell(i);
    let sum = 0;
    for (let j = -m; j <= m; j += m) for (let k = -1; k <= 1; k++) sum += Math.min(1.5, cover[o + j + k]);
    const u = Math.min(1, Math.max(0, (sum / 9 - 0.15) / 0.75));
    to[i] = u * u * (3 - 2 * u);
  }
}
/** Of each thing of a plot what its shaders like to know of it, 0 to 1: of a rock, how much moss is on it, of a tree, how closely others stand round it, of a bush, how much of the sky the trees over it shut out. */
export function ownOf(land: Land, s: Strewn): Float32Array {
  const to = new Float32Array(s.count);
  if (isRock(s.layer)) for (let i = 0; i < s.count; i++) to[i] = mossOn(land, s.at[i * 3], s.at[i * 3 + 2], s.tint[i]);
  if (s.layer === 'under') shadeOver(land, s, to);
  if (s.layer === 'trees') crowds(land, s, to);
  return to;
}

/** Up to which share of the distance grass is drawn to it is as thick as it is anywhere, and how thick it is at the end before it sinks away. */
export const FULL = 0.3, THIN = 0.2;
/** How much of the grass there is stands at a distance, 0 to 1: the same here and in the shader, `most` the distance it is drawn to. */
export const thickAt = (far: number, most: number): number => {
  const u = far / most;
  return u >= 1 ? 0 : (u < FULL ? 1 : 1 - (1 - THIN) * pow((u - FULL) / (1 - FULL), 0.8)) * Math.min(1, (1 - u) * 8);
};
