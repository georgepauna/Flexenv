// A plant as data: what it is, where it will grow, and the numbers its grower makes it from. What it takes up (`Plant`) is
// settled before any look is asked for, so a tree is as thick and as tall in a cartoon as it is in the real.
import type { Solid } from '../geom';
import type { Mesh } from '../mesh/types';
import type { Look } from '../look';

export interface Species {
  id: string;
  label: string;
  says: string;
  /** Tags of the shared vocabulary, where it is of one age, culture or genre alone (a giant horsetail is `prehistoric`); none where it is of any. */
  tags: string[];
  layer: 'trees' | 'under' | 'small' | 'grass';
  /** Which grower makes it. */
  form: string;
  /** Metres tall, grown. */
  height: [number, number];
  /** How wide its crown is and how thick its trunk at the foot, each beside its height (across, not out). */
  spread: number;
  girth: number;
  /** How far up the crown begins, beside its height. */
  clear: number;
  /** Mean temperature of the year it lives in, °C, and rain, 0 to 1; how damp it wants the ground, 0 to 1. */
  warmth: [number, number];
  rain: [number, number];
  damp: [number, number];
  /** The steepest ground it stands on, degrees. */
  steep: number;
  /** Grows under water: how deep, metres from least to greatest. Left out, on dry land only. */
  under?: [number, number];
  bark: string;
  /** Leaf colours, spring to winter; a season it stands bare in is null. */
  leaves: [string, string, string | null, string | null];
  /** The picture on its leaf cards: a name of `LEAF_SHAPES`. */
  leaf: string;
  /** Numbers of its grower's own. */
  p: Record<string, number>;
}
/** What one plant takes up, at scale 1, standing at the origin. */
export interface Plant {
  species: string;
  variant: number;
  height: number;
  /** Radius of the trunk as it is drawn between a man's ankles and his head, in the mean of all looks. */
  trunk: number;
  /** Radius of the crown, and how far up it begins. */
  crown: number;
  clear: number;
  /** What stops a body, in its own frame at scale 1: none for a fern, a post for an oak, a row of low boxes for a log that lies. */
  solids: Solid[];
}
export interface PlantOptions {
  look: Look;
  /** 0 as near as one stands to it, 1 across a clearing, 2 across a valley. Farther than that a renderer shows a picture of level 2. From level 1 up it is one part: bark and leaves on one paint. */
  lod?: 0 | 1 | 2;
  /** The shape that throws its shadow: a crown one can look into from below is closed for the sun. */
  shade?: boolean;
}
/** A plant always has its leaves on: what season it is, is a matter of paint (`Paint.turns`) and of `Now.lying.year`. */
export type PlantMesh = (species: string, variant: number, o: PlantOptions) => Mesh;
/** What makes the plants of a form: their size and what stops a body, before any look; and their shape in one. */
export interface Grower {
  plant(s: Species, variant: number): Plant;
  mesh(s: Species, variant: number, o: Required<PlantOptions>): Mesh;
}
/** How many different plants there are of each species, and how many of them are told apart at each level: far off, two oaks are one oak turned. */
export const VARIANTS = 5;
export const VARIANTS_AT = [5, 3, 1] as const;
/** Which of a species' trees grew in a wood, narrow under a high crown (`close` in the numbers of its grower), and which had the light to themselves: one of the three that are told apart across a clearing, so that none changes its shape as one walks up to it. */
export const grewClose = (variant: number): boolean => variant % VARIANTS_AT[1] === 1;
const CLOSE = Array.from({ length: VARIANTS }, (_, v) => v).filter(grewClose), ALONE = Array.from({ length: VARIANTS }, (_, v) => v).filter((v) => !grewClose(v));
/** Which of a tree's kinds a whole number picks (0 and up): one that grew in a wood, or one that stood alone. */
export const treeVariant = (n: number, close: boolean): number => ((of) => of[n % of.length])(close ? CLOSE : ALONE);
