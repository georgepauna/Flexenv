// The sky as half a ball, and what closes it below: its colours at its points, a cloth of triangles over it (`shards.ts`).
import type { P3, V2 } from '../geom';

/** Squares along the side of the sheet that is folded over the sky, and along that of a shut one, which has clouds told at its points. */
const OPEN = 20, SHUT = 40;
/** Ways between points of the cloth to one radian along the horizon; overhead, where few look, it is half as many. In a picture half as wide again as it is high, that takes in 55 degrees upright, an edge is 4.4 % of the width on the whole. */
export const CLOTHED = 25;
export interface SkyFacets {
  /** Three a vertex: the way there from the eye, a unit vector. */
  at: Float32Array;
  /** Two a vertex: where that is on the cloth, in ways between two of its points. */
  on: Float32Array;
  index: Uint16Array;
}
/** As a ball is seen from its lowest point on a sheet over it: what is as long as it is wide stays so. */
const onOf = (w: P3): V2 => [(w[0] / (1 + w[1])) * CLOTHED, (w[2] / (1 + w[1])) * CLOTHED];
/** Always the same two: `shut`, for a sky that is all cloud. */
export function skyFacets(shut = false): SkyFacets {
  const FOLDS = shut ? SHUT : OPEN, m = FOLDS + 1, points: P3[] = [], index: number[] = [];
  // (a square folded into a pyramid and blown up to a half ball: its middle is over the eye and its rim the horizon)
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const u = (i / FOLDS) * 2 - 1, v = (j / FOLDS) * 2 - 1, x = (u + v) / 2, z = (u - v) / 2, y = Math.max(0, 1 - Math.abs(x) - Math.abs(z)), l = Math.sqrt(x * x + y * y + z * z);
    points.push([x / l, y / l, z / l]);
  }
  // (cut so that none lies over a fold)
  for (let j = 0; j < FOLDS; j++) for (let i = 0; i < FOLDS; i++) {
    const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
    if (i < FOLDS / 2 === j < FOLDS / 2) index.push(a, b, d, a, d, c);
    else index.push(a, b, c, b, d, c);
  }
  // under the horizon it goes on for a little and is shut there: one who stands high looks down on where land and air end
  const rim: number[] = [];
  for (let i = 0; i < FOLDS; i++) rim.push(i);
  for (let j = 0; j < FOLDS; j++) rim.push(j * m + FOLDS);
  for (let i = FOLDS; i > 0; i--) rim.push(FOLDS * m + i);
  for (let j = FOLDS; j > 0; j--) rim.push(j * m);
  const n = rim.length, low = points.length;
  for (const r of rim) { const x = Math.fround(points[r][0]), z = Math.fround(points[r][2]), l = Math.sqrt(x * x + z * z + 0.09); points.push([x / l, -0.3 / l, z / l]); }
  const on = points.flatMap(onOf);
  points.push([0, -1, 0]), on.push(0, 0);
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; index.push(rim[k], low + k, rim[k1], rim[k1], low + k, low + k1, low + k, low + n, low + k1); }
  return { at: Float32Array.from(points.flat()), on: Float32Array.from(on), index: Uint16Array.from(index) };
}
