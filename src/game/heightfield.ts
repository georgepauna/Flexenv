// The ground of a tile as a grid of heights, for whatever a game reckons its bodies with: the points that are walked and drawn.
// Every square is cut from (i + 1, j) to (i, j + 1): on triangles cut the same way a body rests on what is seen.
import type { V2 } from '../geom';
import { cutsIn } from '../land/sample';
import { LATTICE, stepOf, tileOf } from '../land';
import type { Land, Tile } from '../land/types';
import { cutAt, floorOf } from '../land/works';

export interface Heightfield {
  /** Points along each side, metres between them, and where the least corner is in plan. */
  n: number;
  step: number;
  at: V2;
  low: number;
  high: number;
  /** Row by row along z, each row along x: point (i, j) at `j * n + i`. */
  heights: Float32Array;
  /**
   * What a heightfield cannot be here: a pit is open or a wall stands upright in this tile. The points inside are at the
   * floor, no square is left out, and `collidersIn` tells the faces and the floors. Whoever takes triangles is better given
   * `groundMesh(land, tile, { skirt: 0 })`, which has the holes and the upright edges as they are.
   */
  cut: boolean;
}
export function heightfield(land: Land, tile: Tile): Heightfield {
  const n = LATTICE + 1, step = stepOf(land, tile), at: V2 = [tile.i * LATTICE * step, tile.j * LATTICE * step], side = LATTICE * step, heights = Float32Array.from(tileOf(land, tile)), cuts = cutsIn(land, [at[0], at[1], at[0] + side, at[1] + side]);
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < heights.length; k++) {
    const c = cuts.length ? cutAt(cuts, at[0] + (k % n) * step, at[1] + ((k / n) | 0) * step) : null;
    // (never over the floor of what is cut, which a body stands on)
    if (c) heights[k] = Math.min(heights[k], floorOf(c));
    (low = Math.min(low, heights[k])), (high = Math.max(high, heights[k]));
  }
  return { n, step, at, low, high, heights, cut: cuts.length > 0 };
}
