// What a place is, decided: plain data, a few kilobytes of JSON, and all a game has to keep. The land, what grows on
// it and everything drawn are made from the model and from nothing else, so a model always gives the same place.
//
// Metres. +Y up, y = 0 is the level of the sea (of a place with no sea too). The place is a rectangle with its middle at the
// origin. North is -Z and east +X, so what faces +Z, as the front of a house does, faces south and the sun.
import type { MPoly, P3, Ring, V2 } from './geom';

/**
 * Which rules make land of a model. It goes up whenever a change to them would move the ground, a river or a tree of a model
 * that was made before, and `shape` refuses a model of other rules rather than give a saved game other ground.
 */
export const RULES = 4;

/** The weather a place has over the years: what grows there, what lies there and how the sun goes over it. */
export interface Climate {
  /** Mean temperature of the year at sea level, °C. It falls by 6.5 for every 1000 m up. */
  warmth: number;
  /** How much warmer than that the middle of summer is, and how much colder the middle of winter, °C. */
  swing: number;
  /** 0 a desert, 0.5 fields and woods, 1 a rain forest. */
  rain: number;
  /** Degrees north (below 0: south): the path of the sun and the length of the day. */
  latitude: number;
  /** The wind it mostly has: the way it blows to, in plan, a unit vector, and how fast, m/s. */
  wind: { to: V2; speed: number };
}

/**
 * The bones of a land, each said outright: what the ground is raised from before rain and frost have been at it. Heights
 * are metres over the sea or, where `add` says so, over what is there. They are laid in the order they stand.
 */
export type Form =
  /** Ground that rolls: noise of a height (from the middle to a crest) and a length (from crest to crest). `crest` 0 swells, 1 sharp ridges. */
  | { kind: 'rolls'; height: number; length: number; crest: number; rough: number; warp?: number; within?: Ring; fade?: number }
  /** A level everything stands on, sloping `tilt` metres a metre the way it goes down. */
  | { kind: 'base'; height: number; tilt?: V2 }
  /** A chain of mountains, or a single ridge: the line of its crest, the height at each point of it, and how wide it is from the crest to its foot. */
  | { kind: 'range'; line: V2[]; heights: number[]; width: number; sharp: number; rough: number }
  /** One hill or mountain. A `volcano` with a crater is as high as the rim of that. A `mesa` or a `butte` may say how high over the sea its top lies, whatever ground it stands on (`top`). */
  | { kind: 'peak'; at: V2; radius: number; height: number; shape: 'dome' | 'cone' | 'shield' | 'horn' | 'volcano' | 'mesa' | 'butte'; rough: number; crater?: number; top?: number }
  /** A hollow: a lake's bed, a crater, a lagoon. `rim` raises its edge. */
  | { kind: 'hollow'; at: V2; radius: number; depth: number; rim?: number; flat?: number }
  /** High ground with an edge: a plateau, a shelf. `steps` cuts its side into ledges, as rock that lies in beds is. */
  | { kind: 'shelf'; outline: Ring; height: number; edge: number; steps?: number; rough: number }
  /** A valley along a line: how wide its floor is, how far down, how wide its sides. `round` 0 cut by water (a V), 1 by ice (a U). */
  | { kind: 'valley'; line: V2[]; floor: number; depth: number; sides: number; round: number }
  /** Everything outside the outline goes down to the sea and under it. `shore` is how wide the slope from land to sea is, `deep` how deep it comes. */
  | { kind: 'coast'; outline: Ring; shore: number; deep: number; rough: number; cliff?: number }
  /** Sand in waves across the wind. */
  | { kind: 'dunes'; height: number; length: number; to: V2; shape: 'barchan' | 'line' | 'star'; within?: Ring; fade?: number }
  /** Ground shut in beds of rock, hard and soft by turns: it wears into steps. */
  | { kind: 'beds'; thick: number; hard: number; from?: number; to?: number }
  /** Pits blasted or struck into the ground. */
  | { kind: 'craters'; count: number; radius: [number, number]; within?: Ring };

/** What the weather of ages did to the bones. */
export interface Age {
  /** Rain and rivers, 0 (as raised) to 1 (worn into valleys, spurs and fans). */
  water: number;
  /** Frost and slips: how steep loose ground may stand, degrees; and how much of the ground is loose, 0 to 1. */
  repose: number;
  loose: number;
  /** Ice, 0 to 1: valleys scoured round, hollows under the peaks. */
  ice: number;
}

export type Liquid = 'water' | 'lava' | 'tar' | 'acid' | 'methane';
/** The water that lies and runs: found by where rain would go, unless it is said. */
export interface Waters {
  /** Whether there is a sea at y = 0. */
  sea: boolean;
  /** How readily rain gathers to a stream, 0 (none is drawn) to 1 (every valley has one). */
  rivers: number;
  /** How readily a hollow holds water, 0 to 1. */
  lakes: number;
  /** Rivers whose way is said: from its spring (or where it comes in) to where it ends. */
  said: { id: string; line: V2[]; width: number; depth: number }[];
  /** Lakes whose place is said; `level` left out, it fills to its lowest edge. */
  held: { id: string; at: V2; radius: number; level?: number }[];
  /** What it is, how far one sees through it, metres, and the colour of what is deep. */
  of: Liquid;
  clear: number;
  tint: string;
}

/** Forms of loose rock, or species, with how much of the whole each is. */
export type Shares = [id: string, share: number][];
/** What one kind of country grows, and what lies about in it. */
export interface Stand {
  /** How close trees stand, 0 (none) to 1 (a shut forest). */
  close: number;
  trees: Shares;
  /** What grows under them or in their place, and how much of the ground that is, 0 to 1. */
  under: Shares;
  thick: number;
  /** Flowers and small things drawn near by. */
  small: Shares;
  /** Grass, by species, and how much of the ground it stands on. */
  grass: Shares;
  sward: number;
  /** Rocks one goes round, and stones one steps over: how much there is of each, 0 to 1, and in which forms. */
  rocks: { share: number; of: Shares };
  stones: { share: number; of: Shares };
}
/** One kind of country in the place: a biome as it is here. The land's raster `kind` holds a place in `Model.kinds`. */
export interface Kind {
  biome: string;
  stand: Stand;
  /** The rock of its cliffs, boulders and scree, by id of surface. */
  stone: string;
  /** Only in the zone of this id; left out, wherever no zone says otherwise. */
  zone?: string;
}
/** A part of the place that is other country: snow in the north of it, a burnt belt, an enchanted wood. Later ones lie over earlier. */
export interface Zone {
  id: string;
  outline: Ring;
  /** Metres its edge is mixed over. */
  fade: number;
  /** Added to the place's own weather in it. */
  warmth?: number;
  rain?: number;
}

/** A thing somebody put somewhere: a landmark arch, an iceberg, the tree on the green, the log a felled tree left. */
export interface Thing {
  /** A name of its own; it is told by this and not by a tile's number. */
  id: string;
  /** A species or a form of rock. */
  kind: string;
  variant?: number;
  at: V2;
  /** Where its foot is; left out, on the ground, or on the water if it floats. */
  y?: number;
  turn?: number;
  scale?: number;
}
interface Of {
  id: string;
  /** What it is a part of: all the works of one house carry its id, and go when it goes. */
  of?: string;
}
/**
 * What was done to the ground: by a game, or for a structure that stands there. Works lie over the finished land and
 * change nothing outside themselves, and no river moves for one, so one can be added while a game runs without the land
 * being made again. Applied in the order they stand: a pit is open in what was laid before it (a cellar in the level its house
 * stands on), and what is laid over it afterwards shuts it where that lies: a level, a way, a pool or a channel with its slopes.
 * A mound, another surface and whatever changes no ground (`raise`, `lay`, `clear`, `cover`, `put`) leave it open.
 * Water somebody dug runs out as far as the lowest place that later works leave of its rim, the floor of a pit among them, and
 * is back when those are taken up. None of it is told inside an open pit, which has only water of its own.
 * On ice they do what they do on earth: it is cut and filled as ground is, and gone where one goes down to the rock.
 */
export type Work = Of & (
  /**
   * Ground made level inside an outline, at `y` (left out: the mean of what was there), and as far past it as makes every
   * place inside exactly level. It falls back to the land over `skirt` metres, or over as many as keep it under a slope in
   * degrees. `wall`: its sides stand upright instead, faced with this surface (a quay, a terrace), and are told as colliders.
   */
  | { kind: 'level'; outline: Ring; y?: number; skirt: number | { slope: number }; wall?: string; margin?: number }
  /**
   * A way: level across (or banked, radians at each point: above 0 it falls to the right of the way it goes), of a surface, its fall evened along its line and no steeper than
   * `grade`. `ys` says its height at points of the line. Where it comes to a river it leaves a gap for a bridge and says so
   * (`Laid.crossings`), goes through it, or dams it.
   */
  | { kind: 'way'; line: V2[]; width: number; skirt: number | { slope: number }; surface: string; even?: number; ys?: (number | null)[]; grade?: number; bank?: number[]; loop?: boolean; over?: 'gap' | 'ford' | 'fill' }
  /** A hole: the ground is open inside the outline, cut along it, and its floor is `depth` under `y` (left out: the ground at its edge, as a level leaves it). Water stands in it `water` metres under `y`. What stands there shows its own sides. */
  | { kind: 'pit'; outline: Ring; y?: number; depth: number; water?: number }
  /** Water somebody dug: its level (left out: of the sea or the lake it touches, or the ground at its edge less 0.3 m) and how deep it is, with a bank wherever the land round it is lower. `wall` as of a level. */
  | { kind: 'pool'; outline: Ring; level?: number; depth: number; edge: number; wall?: string }
  /** A trench or a canal along a line; with `water` it is wet to that far below its banks, which are built up where the land beside it falls away, or joins the water it comes to: level with it at each end, and sloping between two of different heights. */
  | { kind: 'channel'; line: V2[]; width: number; depth: number; sides: number; water?: number | 'joins'; surface?: string }
  /** Another surface laid on the ground as it lies. `edge` is how many metres it fades over. */
  | { kind: 'lay'; outline: MPoly; surface: string; edge?: number }
  /** Ground raised (or, below 0, dug) by `by` in the middle, down to nothing at the outline over `skirt` metres. */
  | { kind: 'raise'; outline: Ring; by: number; skirt: number }
  /** Nothing grows or lies here, or only some of it; `margin` metres past the outline too. */
  | { kind: 'clear'; outline: MPoly; layers?: Layer[]; margin?: number }
  /** There is a roof over this: no rain, no snow and no grass under it, between `y` and `y + height`. */
  | { kind: 'cover'; outline: Ring; y: number; height: number }
  /** Things put there. */
  | { kind: 'put'; things: Thing[] }
);
/** What is strewn over the ground, by size: each layer is laid by a rule and a cell of its own. */
export type Layer = 'trees' | 'under' | 'rocks' | 'stones' | 'small' | 'grass';

/** Land that people keep: parcels of field, pasture and orchard on what is level enough, with hedges, walls or ditches between. */
export interface Use {
  /** How much of the good ground is kept, 0 to 1. */
  share: number;
  /** The size of a parcel, metres. */
  parcel: number;
  /** What lies in them, by share: surfaces (`wheat`, `plough`, `pasture`, `paddy`). */
  crops: [surface: string, share: number][];
  /** What stands between them. */
  bounds: 'hedge' | 'wall' | 'ditch' | 'trees' | 'none';
  /** How they lie: thrown together, in strips, or square to one another. */
  lay: 'patch' | 'strip' | 'square' | 'terrace';
}

/** What goes over the sky of another world. Left out of a model, it is Earth's. */
export interface Heavens {
  /** How much air there is: 1 as on Earth, 0 none (a black sky by day, no haze, no weather). */
  air: number;
  /** The colour of the sky overhead at noon, at its edge, and round a low sun. */
  day: string;
  edge: string;
  dusk: string;
  /** Lean of the axis, degrees; hours in a day; days in a year. */
  tilt: number;
  hours: number;
  days: number;
  /** m/s²: 9.81 on Earth. For a game's bodies, and for how things fall out of the air. */
  gravity: number;
  bodies: { id: string; kind: 'sun' | 'moon' | 'planet'; /** Degrees across. */ size: number; color: string; /** Beside the sun of Earth. */ light: number; /** Hours behind the first sun. */ lag: number; /** Rings round a planet. */ rings?: boolean; /** It hangs still in this direction. */ fixed?: P3 }[];
}

export interface Model {
  v: 1;
  /** The rules it was made for (`RULES`). */
  rules: number;
  /** Metres between points of the land's rasters, and of the lattice the ground is drawn and walked on. Both are part of which land it is. */
  grid: { cell: number; step: number };
  /** What kind of place it is: an id of `PLACES`. */
  place: string;
  /** The world it was asked for, and the tags that stand for it with those the request added. Nothing of the land goes by the tags. */
  world?: string;
  tags: string[];
  seed: number;
  /** Metres along x and along z. */
  size: V2;
  climate: Climate;
  forms: Form[];
  age: Age;
  waters: Waters;
  /** What lies past its edge, as far as one sees: more of the same, the sea, higher country, or nothing. */
  beyond: 'same' | 'sea' | 'ranges' | 'void';
  kinds: Kind[];
  zones: Zone[];
  use?: Use;
  heavens?: Heavens;
  works: Work[];
  /** Things of the land that are gone: a tree that was felled. Each takes the nearest of that layer that stands within half a metre and no other, so that a stale one fells nothing else, and what is put there afterwards stands. */
  gone: { layer: Layer; at: V2 }[];
  /** How it is drawn. It changes nothing of the land: not a height, not a tree's place, not a collider. */
  look: { id: string; set?: Record<string, number | string | boolean>; paints?: Record<string, string> };
  /** When and in what weather it is first seen (a game changes it as it runs). */
  state: { day: number; hour: number; weather: string };
}

export const at3 = (p: V2, y: number): P3 => [p[0], y, p[1]];
