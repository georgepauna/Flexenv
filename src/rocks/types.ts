// Loose stone and ice as data. What a rock takes up (`Rock`) is settled before any look is asked for.
import type { Ring, Solid } from '../geom';
import type { Mesh } from '../mesh/types';
import type { Look } from '../look';

export interface RockForm {
  id: string;
  label: string;
  says: string;
  layer: 'rocks' | 'stones';
  /** Metres: across, high, deep, at scale 1, each a range over its variants. */
  size: [[number, number], [number, number], [number, number]];
  /** How far it is sunk in the ground, beside its height. */
  sunk: number;
  /** Of ice, or of snow, whatever the rock of the place is. */
  of?: string;
  /** Floats on water rather than lying on ground: y = 0 is then the line of the water. */
  floats?: boolean;
  /** Shaped as another form is, in sizes of its own. */
  like?: string;
}
export interface Rock {
  form: string;
  variant: number;
  /** The box it takes up over the ground: across, high, deep. */
  size: [number, number, number];
  /** What stops a body, in its own frame at scale 1: an arch is two legs and a slab over them, and is gone under. */
  solids: Solid[];
  /** Level enough to stand on: each an outline in plan and how high it is. */
  tops: { outline: Ring; y: number }[];
}
export interface RockOptions {
  look: Look;
  lod?: 0 | 1 | 2;
  /** What it bears: an id of `ORES`. */
  ore?: string;
}
export type RockMesh = (form: string, variant: number, stone: string, o: RockOptions) => Mesh;
export const ROCK_VARIANTS = 6;
export const ROCK_VARIANTS_AT = [6, 3, 1] as const;
