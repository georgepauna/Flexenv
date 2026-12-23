// The land as it was made: rasters over the place, and the rivers and lakes that were found in it. It is made from the
// model (`shape`): a few megabytes of plain arrays, which can be posted to a worker. What is worked out from it to answer
// fast (buckets, tiles) lies beside it and not in it.
//
// A raster has `nx` x `nz` points `cell` metres apart; point (i, j) stands at x = -size[0]/2 + i * cell, z = -size[1]/2 + j * cell
// and is number j * nx + i. The rasters are the land's large shape. The ground itself is `heightAt`: the raster drawn
// smooth, with the small unevenness of rock and turf on it, the beds of rivers cut into it, the works that were done to it
// and the ice that lies on it the year round.
import type { Rect, V2 } from '../geom';
import type { Liquid, Model, Work } from '../model';

/** The level told where there is no water. */
export const DRY = -1e6;
/** What `Land.body` holds: no water, the sea, or lake number `body - LAKE`. */
export const NONE = 0;
export const SEA = 1;
export const LAKE = 2;

export interface River {
  id: string;
  /** Where it begins (`spring`, `in` over the edge of the place, a lake's id, or the id of the river it is an arm of), and what it runs into: `sea`, a lake's id, another river's id, `ice` it goes in under, or `out` over the edge. */
  from: string;
  into: string;
  /** Its way, points no farther apart than twice the lattice's step or half its width, whichever is more, with the water's level at each. It never rises; its last level is that of what it runs into there, its first that of a lake it leaves. */
  line: V2[];
  level: Float32Array;
  /** Metres across at each point, how wide its bank is on either side past that, how deep it is in the middle, and how fast it runs, m/s. */
  width: Float32Array;
  bank: Float32Array;
  depth: Float32Array;
  speed: Float32Array;
  /** Where it falls: the lip is point `at` of the line and the foot the point after it, close under it; the levels of both, and how deep the pool is. Between the two there is no level: it is drawn as a fall. */
  falls: { at: number; top: number; foot: number; pool: number }[];
}
export interface Lake {
  id: string;
  level: number;
  /** Its deepest place, how deep that is, and how much of the place it covers, m². */
  middle: V2;
  deep: number;
  area: number;
  /** The river that runs out of it; a lake none leaves is salt where the country is dry. */
  out?: string;
  salt?: boolean;
}

export interface Land {
  model: Model;
  nx: number;
  nz: number;
  cell: number;
  /** How far apart the points of the ground's finest lattice are, metres: what is drawn near by and what is walked. */
  step: number;
  /** The rock and earth, or the bed under water, metres over the sea. */
  height: Float32Array;
  /** Ice that lies on that the year round, metres thick. It is ground: `heightAt` stands on it. */
  ice: Float32Array;
  /** Whose water is over a point: `NONE`, `SEA`, or `LAKE + n` for `lakes[n]`. It goes on some way under the banks (24 m or two points, whichever is more), so that whether a place is wet is settled by the ground there and never by the raster. Rivers are not in it: they are lines. */
  body: Uint16Array;
  /** How much land drains through a point, km². */
  drain: Float32Array;
  /** How deep loose ground lies on the rock, metres. */
  soil: Float32Array;
  /** How damp the ground is, 0 to 255. */
  damp: Uint8Array;
  /** How much of the sky a point sees, 0 (the foot of a gorge) to 255: what light painted into the ground goes by. */
  open: Uint8Array;
  /** Which country a point is: a place in `model.kinds`. */
  kind: Uint8Array;
  rivers: River[];
  lakes: Lake[];
  /** The least and the greatest height of the ground. */
  low: number;
  high: number;
  /**
   * The country round the place, on a coarse raster four times as wide with the same middle, met at the place's edge: what
   * the rivers come in from and what one sees past the edge. `kind` and `body` as above. It is ground to `heightAt`.
   */
  beyond?: { nx: number; nz: number; cell: number; height: Float32Array; body: Uint16Array; kind: Uint8Array; /** How much of that height is ice, metres, where there is any. */ ice?: Float32Array };
  /** The works, each with what it left open settled. */
  laid: Laid[];
}

/** A work with its numbers settled: plain data, so that it goes wherever the land goes. `box` is all it reaches, in plan. */
export interface Laid {
  work: Work;
  box: Rect;
  /** The height of a level, the edge of a pit, or the level of a pool. */
  y?: number;
  /** A way or a channel: its line with a point every 2 m or less, and its height at each. */
  line?: V2[];
  ys?: Float32Array;
  /** Where a way comes to water: metres along it from and to, whose water, its level and how deep, and how high the way is over it. A bridge belongs there, unless the way fords or fills it. */
  crossings?: { of: string; from: number; to: number; at: V2; turn: number; level: number; deep: number; over: number }[];
  /** How far past its level part it changes the ground, metres; of a way, and of the banks of a wet channel, at each point of its line. */
  reach?: number;
  reaches?: Float32Array;
  /** Whose water a pool or a channel is joined to, the lower of two: `sea`, or the id of a lake, a river or another work. */
  tied?: string;
  /** Of such a channel, whose is the water at its first end, and at its last. */
  joins?: [string | null, string | null];
  /** Where the edge of such a pool lies in that water, and how far along from either end such a channel does, metres. */
  mouth?: V2[];
  mouths?: [number, number];
  /** The level of the water in a channel at each point of its line. */
  wet?: Float32Array;
  /** Stretches of a way's line that are left open for a bridge, by number of point. */
  gaps?: [from: number, to: number][];
}

export interface Water {
  kind: 'sea' | 'lake' | 'river' | 'pool';
  /** The river's, the lake's or the work's id; `sea` for the sea. */
  of: string;
  liquid: Liquid;
  level: number;
  /** From the level down to the bed. */
  depth: number;
  /** How it runs in plan, m/s. */
  flow: V2;
  /** Ice on it, metres: 0.1 bears a body, 0.4 a cart. */
  ice: number;
}
/** What `withWorks` gives: the land with the works on it, and where the ground may now be other than it was. */
export interface Changed {
  land: Land;
  dirty: Rect[];
}
/** A tile of ground: `LATTICE` squares a side whatever its level, each square `step * 2^level` metres, so a tile of the next level covers four of this one. */
export interface Tile {
  level: number;
  i: number;
  j: number;
}
