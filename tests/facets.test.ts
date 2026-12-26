// The ground, the water, the sky and what stands on the land as big triangles: whole, without cracks, each with a corner of its own.
import { describe, expect, it } from 'vitest';
import { farFacets, finestOf, groundFacets, lookOf, plan, plantMesh, shape, skyFacets, thingFacets, waterFacets, type GroundFacets, type Land, type Tile } from '../src/core';

const land = shape(plan({ place: 'gorge', seed: 1, size: 512 }).model), river = shape(plan({ place: 'river', seed: 2, size: 512 }).model);
type P = [number, number, number];
const key = (p: P): string => p.map((v) => Math.round(v * 256)).join(','), side = (l: Land, t: Tile): number => 16 * l.step * 2 ** t.level;
/** The edges that only one triangle has, by their ends: where a tile ends. */
function ends(l: Land, t: Tile, g: GroundFacets, of: 'at' | 'to'): Map<string, [P, P]> {
  const s = side(l, t), at = (v: number): P => [g[of][v * 3] + t.i * s, g[of][v * 3 + 1], g[of][v * 3 + 2] + t.j * s], out = new Map<string, [P, P]>();
  for (let k = 0; k < g.index.length; k += 3) for (let e = 0; e < 3; e++) {
    const a = at(g.index[k + e]), b = at(g.index[k + ((e + 1) % 3)]), name = [key(a), key(b)].sort().join(' ');
    if (key(a) === key(b)) continue;
    if (!out.delete(name)) out.set(name, [a, b]);
  }
  return out;
}
const off = (p: P, [a, b]: [P, P]): number => {
  const d = b.map((v, e) => v - a[e]), t = Math.min(1, Math.max(0, d.reduce((s, v, e) => s + v * (p[e] - a[e]), 0) / Math.max(1e-9, d.reduce((s, v) => s + v * v, 0))));
  return Math.hypot(...p.map((v, e) => v - a[e] - d[e] * t));
};
const own = (index: ArrayLike<number>): number => new Set(Array.from({ length: index.length / 3 }, (_, k) => index[k * 3])).size * 3;

describe('ground of big triangles', () => {
  const tiles: Tile[] = [{ level: 1, i: 0, j: 0 }, { level: 1, i: -1, j: 1 }, { level: 2, i: 0, j: -1 }];
  // (squares of about 8 and 16 m, which are folded on any slope)
  const hills = shape(plan({ place: 'range', seed: 1 }).model), wide = Math.round(Math.log2(16 / hills.step)), both: [Land, Tile][] = [...tiles.map((t): [Land, Tile] => [land, t]), [hills, { level: wide - 1, i: 5, j: -2 }], [hills, { level: wide, i: 2, j: -1 }]];
  it('is folded far off on any hillside, and not where it is level', () => {
    // (a lake among mountains, and two of the slopes round it)
    const many = [[-1, -1], [2, -1], [3, 1]].map(([i, j]) => groundFacets(hills, { level: wide, i, j }).index.length / 3);
    expect(many[0]).toBe(512), expect(many[1]).toBeGreaterThan(1200), expect(many[2]).toBeGreaterThan(1200), expect(Math.max(...many)).toBeLessThanOrEqual(2048);
  });
  it('is folded where it is steep, and nowhere else', () => {
    const many = tiles.map((t) => groundFacets(land, t).index.length / 3);
    expect(Math.min(...many)).toBeGreaterThanOrEqual(512), expect(Math.max(...many)).toBeGreaterThan(600), expect(Math.max(...many)).toBeLessThan(2048);
    expect(groundFacets(shape(plan({ place: 'plains', seed: 1, size: 512 }).model), tiles[0]).index.length / 3).toBe(512);
  });
  it('meets the tiles beside it edge for edge', () => {
    for (const [land, t] of both) {
      const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => ({ ...t, i: t.i + i, j: t.j + j })).map((n) => ends(land, n, groundFacets(land, n), 'at'));
      for (const name of ends(land, t, groundFacets(land, t), 'at').keys()) expect(beside.some((b) => b.has(name)), `${name} of ${JSON.stringify(t)}`).toBe(true);
    }
  });
  it('becomes the next level where that begins, without a crack', () => {
    for (const [land, t] of both) {
      const up = { level: t.level + 1, i: t.i >> 1, j: t.j >> 1 }, g = groundFacets(land, up), s = side(land, up), at = (v: number): P => [g.at[v * 3] + up.i * s, g.at[v * 3 + 1], g.at[v * 3 + 2] + up.j * s], edges: [P, P][] = [];
      for (let k = 0; k < g.index.length; k += 3) for (let e = 0; e < 3; e++) edges.push([at(g.index[k + e]), at(g.index[k + ((e + 1) % 3)])]);
      for (const [a, b] of ends(land, t, groundFacets(land, t), 'to').values()) expect(Math.min(...edges.map((e) => Math.max(off(a, e), off(b, e))))).toBeLessThan(0.02);
    }
  });
  it('gives every triangle a first corner that is no other\'s, and a face that looks up', () => {
    for (const t of [...tiles, { level: finestOf(land), i: 0, j: 0 }]) {
      const g = groundFacets(land, t);
      expect(own(g.index)).toBe(g.index.length), expect(g.blocks.at(-1)).toBe(g.index.length);
      for (let k = 0; k < g.normal.length; k += 4) expect(Math.hypot(g.normal[k], g.normal[k + 1])).toBeLessThanOrEqual(32769);
    }
  });
});

it('water of big triangles lies where the river is, and nowhere on dry land', () => {
  const tiles = [-2, -1, 0, 1].flatMap((i) => [-2, -1, 0, 1].map((j) => waterFacets(river, { level: 1, i, j }))), wet = tiles.filter((w) => w.index.length);
  expect(wet.length).toBeGreaterThan(0), expect(wet.length).toBeLessThan(tiles.length);
  for (const w of wet) expect(own(w.index)).toBe(w.index.length);
});
it('water of two levels meets at a fall and in no triangle', () => {
  const l = shape(plan({ place: 'falls', seed: 1 }).model), f = l.rivers.flatMap((r) => r.falls.map((q) => ({ at: r.line[q.at], top: q.top, foot: q.foot }))).sort((a, b) => b.top - b.foot - a.top + a.foot)[0], level = 0, s = side(l, { level, i: 0, j: 0 });
  let wet = 0, most = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const w = waterFacets(l, { level, i: Math.floor(f.at[0] / s) + i, j: Math.floor(f.at[1] / s) + j });
    for (const of of [w.at, w.to]) for (let k = 0; k < w.index.length; k += 3) { const y = [0, 1, 2].map((e) => of[w.index[k + e] * 3 + 1]); wet++, (most = Math.max(most, Math.max(...y) - Math.min(...y))); }
  }
  expect(f.top - f.foot).toBeGreaterThan(10), expect(wet).toBeGreaterThan(100), expect(most).toBeLessThan(3);
});
it('the sky is closed, and the same every time', () => {
  const a = skyFacets(3), b = skyFacets(3), open = new Set<string>(), at = (v: number): string => key([a.at[v * 3] * 9, a.at[v * 3 + 1] * 9, a.at[v * 3 + 2] * 9]);
  expect(a.at).toEqual(b.at), expect(own(a.index)).toBe(a.index.length);
  for (let k = 0; k < a.index.length; k += 3) for (let e = 0; e < 3; e++) { const name = [at(a.index[k + e]), at(a.index[k + ((e + 1) % 3)])].sort().join(' '); if (!open.delete(name)) open.add(name); }
  // (open below, where nobody looks)
  for (const name of open) for (const p of name.split(' ')) expect(+p.split(',')[1]).toBeLessThan(0);
});
it('a plant is of fewer triangles the farther it is, and of a couple of dozen at the last', () => {
  const look = lookOf('faceted');
  for (const id of ['oak', 'spruce']) {
    const many = [0, 1, 2].map((lod) => thingFacets(plantMesh(id, 1, { look, lod: lod as 0 }))), last = farFacets(plantMesh(id, 1, { look, lod: 2 }), 7);
    for (const t of [...many, last]) expect(own(t.index)).toBe(t.index.length);
    expect(many[0].index.length).toBeGreaterThan(many[1].index.length), expect(many[1].index.length).toBeGreaterThan(many[2].index.length), expect(last.index.length / 3).toBeLessThanOrEqual(30);
    expect(last.high).toBeGreaterThan(many[0].high * 0.7), expect(last.high).toBeLessThan(many[0].high * 1.3);
  }
});
