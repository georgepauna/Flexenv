import { describe, expect, it } from 'vitest';
import { heightAt, plan, shape, type Land } from '../src';
import { latticeOf, slimTo, streamsOf, type Stream } from '../src/land/sample';

/** The ground as the triangles of a level have it. */
const drawn = (land: Land, level: number) => {
  const s = land.step * (1 << level), kept = new Map<number, number>(), at = (i: number, j: number): number => {
    const k = (i + 4096) * 8192 + j + 4096;
    let h = kept.get(k);
    if (h === undefined) kept.set(k, (h = latticeOf(land, level, i, j, 1, 1)[0]));
    return h;
  };
  return (x: number, z: number): number => {
    const i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, v = z / s - j, b = at(i + 1, j), c = at(i, j + 1);
    if (u + v < 1) return at(i, j) * (1 - u - v) + b * u + c * v;
    return at(i + 1, j + 1) * (u + v - 1) + c * (1 - u) + b * (1 - v);
  };
};
/** A row of places along a river, `off` metres from its edge, half a metre apart: how high each is over the water. */
function* along(st: Stream, side: number, off: number, n: number): Generator<{ x: number; z: number; y: number }[]> {
  let row: { x: number; z: number; y: number }[] = [];
  for (let i = 0; i + 1 < n; i++) {
    if (i && st.leg[i] !== st.leg[i - 1]) yield row, (row = []);
    const dx = st.x[i + 1] - st.x[i], dz = st.z[i + 1] - st.z[i], l = Math.hypot(dx, dz) || 1, m = Math.max(1, Math.round(l * 2)), o = (st.half[i] + off) * side;
    for (let q = 0; q < m; q++) row.push({ x: st.x[i] + (dx * q) / m - (dz / l) * o, z: st.z[i] + (dz * q) / m + (dx / l) * o, y: st.from[i] + ((st.to[i] - st.from[i]) * q) / m });
  }
  yield row;
}
/** How much the drawn bank goes up and down along the water, metres (of what is within two squares, its mean over them taken off), where the land rises by more than a metre. */
function teeth(land: Land, level: number): number {
  const s = land.step * (1 << level), h = drawn(land, level), R = Math.round(s * 2);
  let sum = 0, many = 0;
  for (const st of streamsOf(land)) for (const side of [1, -1]) for (const row of along(st, side, s * 1.5, slimTo(st, s))) {
    const v = row.map((p) => h(p.x, p.z) - p.y);
    for (let k = R; k + R < v.length; k++) {
      if (heightAt(land, row[k].x, row[k].z) - row[k].y < 1) continue;
      let mean = 0;
      for (let q = -R; q <= R; q++) mean += v[k + q] / (2 * R + 1);
      (sum += (v[k] - mean) ** 2), many++;
    }
  }
  return many > 50 ? Math.sqrt(sum / many) : 0;
}

describe('banks from afar', () => {
  for (const [place, seed] of [['hills', 3], ['valley', 1], ['canyon', 2]] as const) it(`has no row of teeth beside a river of ${place} ${seed}`, () => {
    const land = shape(plan({ place, seed }).model);
    // (0.26 to 0.37 and 0.37 to 0.53 where all within a fixed distance of the water lay low and all past it stood as high as it is)
    expect(teeth(land, 1)).toBeLessThan(0.15);
    expect(teeth(land, 2)).toBeLessThan(0.22);
  });
});
