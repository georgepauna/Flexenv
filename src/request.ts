// What a project asks for. Every parameter is free (left out: drawn from the ranges the place and the world give),
// ranged ([lo, hi]: picked within) or pinned (a value: kept). A pin on the map is kept exactly, or refused with why.
import type { Ring, V2 } from './geom';
import type { Climate, Heavens, Liquid, Model, Stand, Use, Work } from './model';

export type Param = number | boolean | string | [number, number];

export type Constraint =
  /** A summit here, this high; a lake here; ground here that is level enough to build on (`radius` round it), a spring's or a river's way. */
  | { place: 'peak'; at: V2; height?: number; radius?: number; soft?: boolean }
  | { place: 'lake'; at: V2; radius: number; soft?: boolean }
  | { place: 'river'; line: V2[]; width?: number; soft?: boolean }
  | { place: 'clearing'; at: V2; radius: number; soft?: boolean }
  /** No water, no trees or no slope over `slope` degrees inside an outline. */
  | { forbid: 'water' | 'trees' | 'steep'; within: Ring; slope?: number; soft?: boolean };

/** Which country, where weather alone should not say: only these biomes, with changes to what they grow, other rock, other land use. */
export interface Country {
  biomes?: string[];
  stand?: Partial<Stand>;
  stone?: string;
}
/** A part of a place that is other country: inside an outline, that frays over so many metres. `warmth` and `rain` are added to the place's. */
export interface Region extends Country {
  id: string;
  outline: Ring;
  fade?: number;
  warmth?: number;
  rain?: number;
}

export interface Request {
  /** What kind of place: an id of `PLACES`. Left out, the world's own (a fjord for the north, dunes for the caravans), drawn by the seed. */
  place?: string;
  /** A world by name (`norse`, `medieval`, `scifi`): the same words Flexoid and Flexitect are asked by. One that is not there is refused. */
  world?: string;
  /** More ages, cultures and genres to be written in `Model.tags` after the world's own, for whoever reads the model. They choose nothing: place, weather, plants and fields go by the world. */
  tags?: string[];
  seed?: number;
  /** Metres along each side, 64 (a glade) to 16384; or along x and along z. */
  size?: number | V2;
  params?: Record<string, Param>;
  climate?: Partial<Climate>;
  country?: Country;
  /** Parts of the place that are other country, later ones over earlier. */
  zones?: Region[];
  /**
   * What its water is, how far one sees into it, and how readily streams and lakes are found (`Waters`). `said` are rivers whose
   * way you say, from where each begins (outside the place, if it comes in) to where it ends, and `held` lakes whose place you
   * say: they stand in place of the place's own, and are laid as they are. Where one cannot be, or may move the land about it
   * to be there at all, ask for it as a constraint, which is tried and refused with the reason.
   */
  waters?: { of?: Liquid; clear?: number; tint?: string; rivers?: number; lakes?: number; said?: { id?: string; line: V2[]; width: number; depth?: number }[]; held?: { id?: string; at: V2; radius: number; level?: number }[] };
  beyond?: Model['beyond'];
  /** The sky of another world: one of `HEAVENS` by name, or what differs from Earth's. Left out, that of the world asked for. */
  heavens?: string | Partial<Heavens>;
  /** Metres between points of the walked ground, 0.5, 1 or 2; left out, by the size. */
  step?: number;
  constraints?: Constraint[];
  /** Fields and hedges; `false` for wild land whatever the world. */
  use?: Partial<Use> | false;
  works?: Work[];
  /** Things of the land that are gone from the beginning, as `Model.gone` has them: what a player felled, told to the same request again. */
  gone?: Model['gone'];
  /** How it is drawn, by id of `LOOKS`, with sliders and colours of your own over it. */
  look?: string | { id: string; set?: Record<string, number | string | boolean>; paints?: Record<string, string> };
  state?: Partial<Model['state']>;
}

export interface Report {
  /** What the world, the place and the seed chose, as it ended up. */
  chose: Record<string, number | boolean | string>;
  /** How often something was rolled again, and what failed. */
  attempts: number;
  rolled: string[];
  soft: { constraint: Constraint; met: boolean; why?: string }[];
}
export interface Planned {
  model: Model;
  report: Report;
}

/** A request that cannot be met, or works that cannot be laid: each conflict says what stood in the way. */
export class PlanError extends Error {
  conflicts: string[];
  constructor(conflicts: string[], what = 'This request cannot be met') {
    super(`${what}:\n  - ${conflicts.join('\n  - ')}`);
    this.conflicts = conflicts;
    this.name = 'PlanError';
  }
}
