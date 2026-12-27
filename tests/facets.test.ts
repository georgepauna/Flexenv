// The ground, the water, the sky and what stands on the land as meshes of few triangles: whole, without cracks, told alike on both sides of a seam; and the cloth of small ones that lies over them.
import { describe, expect, it } from 'vitest';
import { farFacets, finestOf, groundFacets, HERE, lookOf, plan, plantMesh, shape, shardCloth, skyFacets, thingFacets, waterFacets, type GroundFacets, type Land, type Tile } from '../src/core';
import { LIFT } from '../src/facet/net';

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
/** The edges that only one triangle has, by what is asked of their ends. */
function rims(index: ArrayLike<number>, at: (v: number) => string): Set<string> {
  const open = new Set<string>();
  for (let k = 0; k < index.length; k += 3) for (let e = 0; e < 3; e++) { const name = [at(index[k + e]), at(index[k + ((e + 1) % 3)])].sort().join(' '); if (!open.delete(name)) open.add(name); }
  return open;
}

describe('ground of loose triangles', () => {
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
      for (const [a, b] of ends(land, t, groundFacets(land, t), 'to').values()) expect(Math.min(...edges.map((e) => Math.max(off(a, e), off(b, e))))).toBeLessThan(0.005 + (2 * LIFT * side(land, t)) / 16);
    }
  });
  it('is told of a place on a seam alike by both that share it, but for blades of grass', () => {
    const told = (l: Land, t: Tile): Map<string, string> => {
      const g = groundFacets(l, t), s = side(l, t), of = (a: ArrayLike<number>, n: number, v: number): string => Array.from({ length: n }, (_, e) => a[v * n + e]).join(), out = new Map<string, string>();
      for (let v = 0; v < g.at.length / 3; v++) if (!g.kind[v * 4 + 3]) out.set(key([g.at[v * 3] + t.i * s, g.at[v * 3 + 1], g.at[v * 3 + 2] + t.j * s]), [of(g.normal, 4, v), of(g.kind, 4, v), of(g.other, 2, v), of(g.lies, 8, v), of(g.place, 8, v)].join(' '));
      expect(g.blocks.at(-1)).toBe(g.index.length);
      return out;
    };
    for (const [l, t] of [...both, [land, { level: finestOf(land), i: 0, j: 0 }] as [Land, Tile]]) {
      const a = told(l, t), b = told(l, { ...t, i: t.i + 1 }), shared = [...a.keys()].filter((k) => b.has(k));
      expect(shared.length).toBeGreaterThanOrEqual(17);
      for (const k of shared) expect(b.get(k)).toBe(a.get(k));
    }
  });
});

it('water of loose triangles lies where the river is, and nowhere on dry land', () => {
  const tiles = [-2, -1, 0, 1].flatMap((i) => [-2, -1, 0, 1].map((j) => waterFacets(river, { level: 1, i, j }))), wet = tiles.filter((w) => w.index.length);
  expect(wet.length).toBeGreaterThan(0), expect(wet.length).toBeLessThan(tiles.length);
  // (corners are shared but where it falls: far fewer of them than of triangles' ends)
  for (const w of wet) expect(w.trees.length).toBeLessThanOrEqual(w.index.length), expect(w.around.length).toBe(w.trees.length * 8);
  expect(wet.reduce((s, w) => s + w.trees.length, 0)).toBeLessThan(wet.reduce((s, w) => s + w.index.length, 0) * 0.45);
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
it('the sky is closed, and its cloth lies on it as long as it is wide', () => {
  const a = skyFacets(), at = (v: number): number[] => [0, 1, 2].map((e) => a.at[v * 3 + e]), dot = (p: number[], q: number[]): number => p.reduce((s, v, e) => s + v * q[e], 0);
  // (open below, where nobody looks)
  for (const name of rims(a.index, (v) => key(at(v).map((w) => w * 9) as P))) for (const p of name.split(' ')) expect(+p.split(',')[1]).toBeLessThan(0);
  // (two short edges of a triangle that stand across one another in the sky do so on the cloth)
  for (let k = 0; k < a.index.length; k += 3) {
    const v = [0, 1, 2].map((e) => a.index[k + e]);
    if (v.some((w) => a.at[w * 3 + 1] < 0)) continue;
    const [p, q] = [1, 2].map((e) => at(v[e]).map((w, c) => w - at(v[0])[c])), [r, s] = [1, 2].map((e) => [0, 1].map((c) => a.on[v[e] * 2 + c] - a.on[v[0] * 2 + c]));
    expect(Math.abs(dot(p, q) / Math.sqrt(dot(p, p) * dot(q, q)) - dot(r, s) / Math.sqrt(dot(r, r) * dot(s, s)))).toBeLessThan(0.2);
  }
});
it('the cloth covers all of itself, goes on over its edge, and says where the triangle under a pixel lies', () => {
  const S = 160, { data, side: n } = shardCloth(S), on = (i: number, j: number): [number, number] => { const o = ((((j % S) + S) % S) * S + (((i % S) + S) % S)) * 4; return [i + data[o + 2] - HERE, j + data[o + 3] - HERE]; };
  expect(n).toBe(S), expect(data.length).toBe(S * S * 4);
  // most pixels go by the same place as the next one does, the seam not excepted
  for (const [i0, j0] of [[0, 0], [S - 8, S - 8], [60, 100]]) {
    let same = 0;
    for (let j = j0; j < j0 + 16; j++) for (let i = i0; i < i0 + 16; i++) { const a = on(i, j), b = on(i + 1, j); if (a[0] === b[0] && a[1] === b[1]) same++; }
    expect(same).toBeGreaterThan(150);
  }
  let sum = 0, least = 255;
  for (let o = 0; o < data.length; o += 4) (sum += data[o]), (least = Math.min(least, data[o]));
  expect(sum / (S * S)).toBeGreaterThan(118), expect(sum / (S * S)).toBeLessThan(138), expect(least).toBeGreaterThan(50);
});
it('from afar a tree is a crown on a stem that stands in the ground, and a bush lies on it', () => {
  const look = lookOf('faceted');
  for (const id of ['oak', 'spruce', 'birch', 'pine', 'deadtree', 'hazel', 'sage', 'fern']) for (const v of [0, 1, 2]) {
    const near = plantMesh(id, v, { look, lod: 2 }), far = farFacets(near, 7), at = (y: (h: number) => boolean): number => { let r = 0; for (let i = 0; i < far.at.length; i += 3) if (y(far.at[i + 1] / far.high)) r = Math.max(r, Math.hypot(far.at[i], far.at[i + 2])); return r; };
    const foot = at((h) => h < 0), all = at(() => true);
    expect(foot, id).toBeGreaterThan(0);
    // (some spruces have boughs down to the ground, and stand on them)
    if (['hazel', 'sage', 'fern'].includes(id)) expect(foot, id).toBeGreaterThan(0.5 * all); else if (id !== 'spruce') expect(foot, id).toBeLessThan(0.62 * all);
    for (let s = 0; s < far.paints.length; s += 4) if (s % 20 < 16) expect(far.paints[s + 3], id).toBe(1);
  }
});
it('a plant is of fewer triangles the farther it is, and of a couple of dozen at the last', () => {
  const look = lookOf('faceted');
  for (const id of ['oak', 'spruce']) {
    const many = [0, 1, 2].map((lod) => thingFacets(plantMesh(id, 1, { look, lod: lod as 0 }))), last = farFacets(plantMesh(id, 1, { look, lod: 2 }), 7);
    expect(many[0].index.length).toBeGreaterThan(many[1].index.length), expect(many[1].index.length).toBeGreaterThan(many[2].index.length), expect(last.index.length / 3).toBeLessThanOrEqual(30);
    expect(last.high).toBeGreaterThan(many[0].high * 0.7), expect(last.high).toBeLessThan(many[0].high * 1.3);
  }
});
