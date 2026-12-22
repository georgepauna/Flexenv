// Kept land as data.
import type { Rect, V2 } from '../geom';
import type { Parcel } from '../game/types';

/** A field: what a game is told of a parcel, and how it is worked. */
export interface Field extends Parcel {
  /** The turn about +Y of its furrows: they run along +Z turned by it. On a terrace they follow the hill (`furrowAt`). */
  turn: number;
  /** Of a terrace: how high its level would lie, metres over the sea. The ground is not changed for it: a game that wants steps makes `level` works of these. */
  level?: number;
  /** How much shows between what grows there of what `Crop.thin` names, 0 to 1: sown late or thin, grazed or let go. No two fields side by side are of one colour. */
  thin: number;
  box: Rect;
}
/** What stands between fields, along a line: a hedge has its gates, a track none. */
export interface Bound {
  kind: 'hedge' | 'wall' | 'ditch' | 'trees' | 'track';
  line: V2[];
  /** Metres across. */
  width: number;
  /** The least number of a thing on it: its own, whatever else is there. */
  number: number;
}
/** What a crop is on the ground, and in rows of what. `across` and `along` are metres between rows and in them. */
export interface Crop {
  surface: string;
  /** The ground that shows through it. */
  thin: string;
  rows?: { layer: 'trees' | 'under' | 'small' | 'grass'; of: string; across: number; along: number; scale: number };
  /** How steep and how damp it is put: below 0 the flat, the dry. */
  steep: number;
  wet: number;
}
const row = (surface: string, layer: 'trees' | 'under' | 'small' | 'grass', of: string, across: number, along: number, steep: number, wet: number, scale = 1): Crop => ({ surface, thin: 'dirt', rows: { layer, of, across, along, scale }, steep, wet });
const CROPS: Record<string, Crop> = {
  wheat: { surface: 'wheat', thin: 'dirt', steep: -0.6, wet: -0.4 }, plough: { surface: 'plough', thin: 'dirt', steep: -0.6, wet: -0.3 }, pasture: { surface: 'pasture', thin: 'meadow', steep: 0.9, wet: 0.5 }, meadow: { surface: 'meadow', thin: 'grass', steep: 0.4, wet: 0.6 }, paddy: { surface: 'paddy', thin: 'mud', steep: -0.5, wet: 0.9 },
  barley: row('plough', 'grass', 'barley', 0.45, 0.4, -0.3, -0.4), maize: row('plough', 'grass', 'maize', 0.8, 0.45, -0.6, 0), cabbages: row('plough', 'small', 'cabbages', 0.8, 0.7, -0.6, 0.2),
  vines: row('dirt', 'under', 'vines', 2.4, 1.6, 0.8, -0.6), apple: row('pasture', 'trees', 'apple', 7, 6, 0.2, 0, 0.85), cherry: row('pasture', 'trees', 'cherry', 7, 6, 0.3, 0, 0.8), olive: row('drygrass', 'trees', 'olive', 8, 7.5, 0.8, -0.8, 0.85), fig: row('dirt', 'trees', 'fig', 10, 10, 0, 0, 0.45), datepalm: row('dirt', 'trees', 'datepalm', 8, 8, -0.4, 0.4, 0.85),
};
/** The steepest ground a crop is put on, rise over run: a plough turns over on what vines and sheep are content with. */
export const steepest = (c: Crop): number => 0.23 + 0.14 * c.steep;
/** What a word of `Use.crops` stands for: one of these, or any surface by its own name. */
export const cropOf = (word: string): Crop => CROPS[word] ?? { surface: word, thin: word, steep: 0, wet: 0 };
