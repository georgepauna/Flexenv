// The ground of a tile as a grid of heights, for whatever a game reckons its bodies with: the points that are walked and drawn.
// Every square is cut from (i + 1, j) to (i, j + 1): on triangles cut the same way a body rests on what is seen.
import type { V2 } from '../geom';
import { splitBy, squaresOn } from '../mesh/cut';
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
   * floor, and between them and the points outside it slopes where a wall stands: `groundTriangles` has it as it is.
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

/**
 * The ground of a tile as triangles, for one a heightfield cannot be (`Heightfield.cut`): cut along the outlines of what was built, level where that is, and open
 * over a pit. The faces of walls and the floors of pits are not in it: `collidersIn` has them. Three numbers a point; three points a triangle, seen from above going round to the left.
 */
export function groundTriangles(land: Land, tile: Tile): { position: Float32Array; index: Uint32Array } {
  const n = LATTICE + 1, s = stepOf(land, tile), x0 = tile.i * LATTICE * s, z0 = tile.j * LATTICE * s, side = LATTICE * s, heights = tileOf(land, tile), cuts = cutsIn(land, [x0, z0, x0 + side, z0 + side]), at: number[] = [], index: number[] = [], on = new Uint8Array(LATTICE * LATTICE);
  const put = (x: number, y: number, z: number): number => at.push(x, y, z) / 3 - 1;
  for (let k = 0; k < n * n; k++) put(x0 + (k % n) * s, heights[k], z0 + ((k / n) | 0) * s);
  for (const c of cuts) squaresOn(c.ring, x0, z0, s, on);
  for (let j = 0; j < LATTICE; j++) for (let i = 0; i < LATTICE; i++) {
    const a = j * n + i, by = cuts.length && !on[j * LATTICE + i] ? cutAt(cuts, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s) : null;
    for (const t of [[a, a + n, a + 1], [a + 1, a + n, a + n + 1]]) {
      if (!on[j * LATTICE + i] && !by) {
        index.push(...t);
        continue;
      }
      const [ax, ay, az] = at.slice(t[0] * 3, t[0] * 3 + 3), [bx, b, bz] = at.slice(t[1] * 3, t[1] * 3 + 3), [cx, c, cz] = at.slice(t[2] * 3, t[2] * 3 + 3), ux = bx - ax, uz = bz - az, vx = cx - ax, vz = cz - az, det = ux * vz - uz * vx;
      for (const p of splitBy([ax, az, bx, bz, cx, cz], cuts)) {
        let mx = 0, mz = 0;
        for (let e = 0; e < p.length; e += 2) (mx += (p[e] * 2) / p.length), (mz += (p[e + 1] * 2) / p.length);
        const done = cutAt(cuts, mx, mz), v: number[] = [];
        if (done?.laid.work.kind === 'pit') continue;
        for (let e = 0; e < p.length; e += 2) v.push(put(p[e], done ? floorOf(done) : ay + ((b - ay) * ((p[e] - ax) * vz - (p[e + 1] - az) * vx) + (c - ay) * ((p[e + 1] - az) * ux - (p[e] - ax) * uz)) / det, p[e + 1]));
        // (a corner that lies on an outline makes a triangle of no width)
        for (let e = 1; e + 1 < v.length; e++) if ((at[v[e] * 3 + 2] - at[v[0] * 3 + 2]) * (at[v[e + 1] * 3] - at[v[0] * 3]) - (at[v[e] * 3] - at[v[0] * 3]) * (at[v[e + 1] * 3 + 2] - at[v[0] * 3 + 2]) > 1e-5) index.push(v[0], v[e], v[e + 1]);
      }
    }
  }
  return { position: Float32Array.from(at), index: Uint32Array.from(index) };
}
