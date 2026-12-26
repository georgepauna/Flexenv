// What stands and lies on the ground, tile by tile. Where each thing is comes from the model alone, whoever asks, in
// whatever order, and whatever the look: a tile needs none of its neighbours to agree with them.
import type { P3, V2 } from '../geom';
import type { Layer } from '../model';

/** Metres along the side of a plot: what is strewn is asked for a plot at a time. Plot (0, 0) has its least corner at the origin. Not to be confused with a `Tile` of ground, whose size goes by its level. */
export const PLOT = 64;
/** Plots along the side of what a renderer draws in one go, by level: a plot is a source that is copied into those and never a draw of its own. */
export const BLOCK = [2, 2, 8, 8] as const;
/** What stands in a plot. Plots are kept and given to whoever asks again: copy the arrays before you send them away or change them. */
export interface Strewn {
  layer: Layer;
  px: number;
  pz: number;
  count: number;
  /** Species, or forms of rock; `kind` is a place in it. */
  kinds: string[];
  kind: Uint16Array;
  variant: Uint8Array;
  /** Three numbers a thing: where its foot is. */
  at: Float32Array;
  turn: Float32Array;
  scale: Float32Array;
  /** Two numbers a thing, x and z: its upright points along (x, 1, z), so (0, 0) stands straight. What lies goes with the ground, what grows stands up. It is turned about its upright first and leaned then. */
  lean: Float32Array;
  /** 0 to 1: where between its two colours it is, and how old or dry it looks. */
  tint: Float32Array;
  /** The rule's own number of each thing in its plot, whatever else of the plot is left out. */
  number: Uint32Array;
  /** Of rocks and stones: what each is of, a surface, by its place in `stones`. */
  stones?: string[];
  stone?: Uint8Array;
  /** Of rocks: what each bears that a game can win from it, one more than its place in `ORES`; 0 for nothing. */
  ore?: Uint8Array;
  /** Names of things that were put there (`Work` of kind `put`), by their place in the lists. */
  names?: Record<number, string>;
}
/** Where the numbers of what is not wild begin: rows of crops, the hedges and walls round fields, and what was put there. */
export const ROWS = 100000, EDGES = 200000, PUT = 0xf0000000;
/** One thing, taken out of its plot. */
export interface Standing {
  id: string;
  layer: Layer;
  kind: string;
  variant: number;
  at: P3;
  turn: number;
  scale: number;
  lean: V2;
  tint: number;
  /** What it is of, if it is a rock: a surface. */
  stone?: string;
  /** What it bears, if it is a rock that bears any: an id of `ORES`. */
  ore?: string;
}
/** `trees.3.-2.17`, or the name a thing was put there by. */
export const idOf = (s: Strewn, i: number): string => s.names?.[i] ?? `${s.layer}.${s.px}.${s.pz}.${s.number[i]}`;
