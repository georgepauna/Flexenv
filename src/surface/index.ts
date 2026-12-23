// What surfaces look like close to: pictures made by rule, that repeat without a seam.
import { hash } from '../rng';
import type { Look } from '../look';
import { ownOf } from '../own';
import { surfaceInfo } from './ids';
import { meanOf } from './colour';
import { EARTH, type Recipe } from './earth';
import { drawn } from './drawn';
import { drawLeaf } from './leaves';
import { painted } from './painted';
import { ROCK } from './rock';
import { Sheet } from './sheet';
import { THING } from './thing';

const REAL: Record<string, Recipe> = { ...EARTH, ...ROCK, ...THING };

export * from './ids';
export { meanOf, palette } from './colour';
export { coverage, HEART, leafMips, PLAIN } from './card';
export interface MapOptions {
  /** Pixels along a side: a power of two. */
  size: number;
  style: Look['surface'];
}
/** A surface as two pictures. Rows run from v = 0 up, as GL takes them. */
export interface SurfaceMaps {
  size: number;
  /** Metres the picture covers before it repeats. */
  metres: number;
  /** Metres from the lowest height in it to the highest: what 0 and 255 in the fourth number of `color` stand for. */
  deep: number;
  /** sRGB colour, and in the fourth number the height, 0 to 255: what stands highest shows where two surfaces meet. */
  color: Uint8Array;
  /** The way it faces in x and y (128: straight out), how dull it is, and how much light reaches it. */
  detail: Uint8Array;
}
/** A picture on a card: colour (white is the paint's own) and what is cut away (0). `ways`: which way it faces, as `SurfaceMaps.detail`. */
export interface LeafPicture {
  size: number;
  color: Uint8Array;
  ways: Uint8Array;
  /** How crowded it is with leaves, 0 to 1: how much of its holes and of its light and dark its small sizes keep (`leafMips`). */
  rough?: number;
}
/** The pictures there are for cards. A twig, a frond or a blade stands with its foot at the middle of the lower edge. */
export const LEAF_SHAPES = [
  // twigs with their leaves on
  'oak', 'beech', 'birch', 'maple', 'ash', 'willow', 'poplar', 'olive', 'holly', 'hazel', 'round', 'small', 'acacia', 'fig', 'jungle', 'eucalyptus', 'blossom', 'ginkgo', 'spruce', 'pine', 'fir', 'larch', 'cypress', 'cedar', 'yew', 'araucaria', 'heather', 'gorse', 'broom', 'sage', 'lavender', 'bare',
  // one great leaf
  'palm', 'datepalm', 'fern', 'bracken', 'treefern', 'cycad', 'banana', 'elephantear', 'bamboo',
  // blades and ears
  'grass', 'drygrass', 'sedge', 'reed', 'cattail', 'wheat', 'rice', 'maize', 'papyrus', 'cottongrass', 'kelp', 'seagrass',
  // flowers
  'daisy', 'poppy', 'buttercup', 'bluebell', 'foxglove', 'clover', 'fireweed', 'edelweiss', 'yarrow', 'lupin', 'sunflower', 'desertbloom', 'lilypad', 'petal',
  // of no world of ours
  'glowbud', 'coil', 'veil', 'chitin',
] as const;
export type LeafShape = (typeof LEAF_SHAPES)[number];

/** Wrapping and halving both count on it, and any other size would come out as a patchwork with no word said. */
const sized = (size: number): void => {
  if (!(size >= 8) || (size & (size - 1)) !== 0) throw new Error(`a picture's side is a power of two from 8 up, not ${size}`);
};
/** A picture of a project's own, if it is as large as was asked: one of another size would be drawn as stripes. */
function whole<P extends { size: number; color: Uint8Array }>(p: P, what: string, other: keyof P): P {
  for (const k of ['color', other] as const) if ((p[k] as Uint8Array)?.length !== p.size * p.size * 4) throw new Error(`${what} was asked for ${p.size} pixels a side, four numbers each, and its \`${String(k)}\` has ${(p[k] as Uint8Array)?.length ?? 'nothing'}`);
  return p;
}
export function surfaceMaps(id: string, o: MapOptions): SurfaceMaps {
  sized(o.size);
  const info = surfaceInfo(id), own = ownOf('surfaces', id)?.(o);
  if (own) return whole({ size: o.size, metres: info.metres, deep: 0.05 * info.metres, ...own }, `the surface "${id}"`, 'detail');
  const s = new Sheet(o.size, info.metres, hash(1, id), info.rough);
  o.style === 'real' ? REAL[id](s) : o.style === 'painted' ? painted(id, REAL[id], s, info.rough) : drawn(id, s, o.style === 'ink');
  const { color, detail, deep } = s.finish(meanOf(id));
  return { size: o.size, metres: info.metres, deep, color, detail };
}
export function leafPicture(shape: string, o: MapOptions): LeafPicture {
  sized(o.size);
  const own = ownOf('leaves', shape)?.(o);
  if (own) return whole({ size: o.size, ...own }, `the leaf "${shape}"`, 'ways');
  return { size: o.size, ...drawLeaf(shape, o.size, o.style) };
}
