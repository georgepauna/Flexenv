// What a game is given about a place, in the shapes the sibling libraries use: colliders as Flexitect tells them, so one
// physics world takes both.
import type { P3, Rect, Ring, Solid, V2 } from '../geom';
import type { Layer } from '../model';
import type { Ground } from '../surface/ids';

/** `post`: a trunk; `prop`: what is gone round; `wall`: an upright face of a work; `rail`: a hedge or a field's wall; `floor`: what is stood on and gone under. */
export type Role = 'post' | 'prop' | 'wall' | 'rail' | 'floor';
export type Collider = Solid & {
  role: Role;
  /** The thing, the work or the parcel it is of. */
  of: string;
  /** Always 0: a land has no storeys. Flexitect's have one, and so one list takes both. */
  storey: 0;
  /** Of a prism that lies with a slope: how high its top is at each corner of the outline, where `y` has it level at the height of its middle. The same slope `floorAt` stands on. */
  tops?: number[];
};
/** An edge one can get up onto, as Flexoid takes it: from `a` to `b` along its top, `inward` the level way onto it, `depth` of floor behind it. */
export interface Ledge {
  a: P3;
  b: P3;
  inward: V2;
  depth: number;
  of: string;
}
/** A floor of the game's own: a bridge's deck, a jetty, a floor of a house. */
export interface Floor {
  y: number;
  /** Its name, as `Footing.on` gives it. */
  on: string;
  /** The surface it is of; left out, boards. */
  surface?: string;
}
/**
 * What a game has for a floor under a foot that comes down from height `from`, or null where it has none there or none that such a foot can step
 * onto. Where there is one it is the floor, though the ground be higher: what is a way under a bridge or a cellar under a house is the game's to say.
 */
export type Floors = (x: number, z: number, from: number) => Floor | null;
/** What a foot finds: how high, on what, how far it goes in, how it holds. */
export interface Footing {
  y: number;
  /** `ground`, `glacier`, `frozen` (ice on water), or the id of the thing it stands on. */
  on: string;
  surface: string;
  /** Metres a foot goes in: snow and mud. `y` is where the ground is drawn, and the foot is so far under it. */
  sinks: number;
  grip: number;
  pace: number;
  /** What a step on it sounds like. */
  sound: Ground['sound'];
  /** How deep water stands over it, metres; left out where none does. */
  water?: number;
}
/** Somewhere a structure can stand: where, which way its front faces, how high its floor would lie, and how much earth is cut and filled for it. */
export interface Site {
  at: P3;
  turn: number;
  width: number;
  depth: number;
  /** m³ of earth taken away and brought, to make it level. */
  cut: number;
  fill: number;
  /** The steepest the ground was under it, degrees, and how far it is to water a body could drink or land at. */
  slope: number;
  toWater: number;
  /** The way from its middle by which it is easiest come to, level, a unit vector: before its front, unless the ground there is steep or wet. */
  access: V2;
  /** How good it is beside the others of its list, 0 to 1. */
  worth: number;
}
/** Somewhere worth a name: a summit, a spring, a mouth, a ford, a fall, a beach, a clearing, a view. */
export interface Mark {
  id: string;
  kind: 'summit' | 'pass' | 'spring' | 'mouth' | 'meeting' | 'fall' | 'ford' | 'beach' | 'cove' | 'clearing' | 'view' | 'lake' | 'headland' | 'crossing' | 'spawn';
  at: P3;
  /** Level, a unit vector: over the water from a shore, down the stream of a mouth, a meeting and a fall, across it at a ford, through a pass, along a bridge, to what is worth seeing from a view and the place one begins. */
  facing?: V2;
  /** Metres: how far it reaches, how high it stands over what is round it, or how far a fall drops. */
  size: number;
  of?: string;
}
/** A field, with what stands round it: `gates` are places in the outline that are open. */
export interface Parcel {
  id: string;
  outline: Ring;
  crop: string;
  bounds: 'hedge' | 'wall' | 'ditch' | 'trees' | 'none';
  gates: { at: V2; width: number }[];
}
/** Where a way comes to water and leaves a gap for a bridge. */
export interface Crossing {
  id: string;
  /** The way, and whose water it is. */
  way: string;
  of: string;
  /** The middle of the gap, as high as the way. */
  at: P3;
  /** Of a bridge whose length lies along its z. */
  turn: number;
  /** From bank to bank, metres, and how wide the way is. */
  span: number;
  wide: number;
  /** How far from `at` a deck of that height must go, against `turn` and along it, for its ends to be no more than a step over the ground: a bank can be lower than the way. */
  reach: [back: number, on: number];
  level: number;
  deep: number;
}
export interface GameData {
  /** The place in plan, and the least and greatest height in it. */
  bounds: { rect: Rect; low: number; high: number };
  marks: Mark[];
  parcels: Parcel[];
  /** Rivers and lakes as a map draws them. `from`: `spring`, `in` over the edge, or a lake's or a river's id; `into`: `sea`, a lake's or a river's id, `ice` it goes in under, or `out` over the edge. */
  rivers: { id: string; from: string; line: P3[]; width: number[]; into: string }[];
  lakes: { id: string; middle: V2; level: number; deep: number; area: number }[];
  crossings: Crossing[];
}
export type { Layer };
