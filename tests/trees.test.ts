// Trees: each is one tree whatever it is drawn as, stands on its own feet, and costs no more than was agreed.
import { describe, expect, it } from 'vitest';
import { GROWERS, SPECIES } from '../src/flora/registry';
import { PALE } from '../src/flora/trees';
import { STALK } from '../src/flora/trees/crown';
import { frameOf, treeOf } from '../src/flora/trees/grow';
import { grewClose, VARIANTS_AT, type Species } from '../src/flora/types';
import { LOOKS } from '../src/look';
import { linearOf } from '../src/flora/trees/wood';
import type { Buffers, Mesh } from '../src/mesh/types';
import { leafPicture, LEAF_SHAPES, SURFACE_AT } from '../src/surface';
import { alike, heldOff, outlineOf, spans } from './support/outline';

const NAMES = 'oak beech birch maple redmaple ash rowan linden poplar willow alder plane olive apple cherry ginkgo eucalyptus fig teak kapok acacia baobab mangrove greatoak dragontree spruce pine fir larch stonepine cypress sequoia cedar yew araucaria deadtree snag burnttree'.split(' ');
const trees = SPECIES.filter((s) => NAMES.includes(s.id)), of = (id: string): Species => trees.find((s) => s.id === id)!, LODS = [0, 1, 2] as const;
const mesh = (s: Species, v: number, look: (typeof LOOKS)[number], lod: 0 | 1 | 2): Mesh => GROWERS[s.form].mesh(s, v, { look, lod, shade: false }), plant = (s: Species, v: number) => GROWERS[s.form].plant(s, v);
const parts = (m: Mesh): [string, Buffers][] => m.groups.flatMap((g) => Object.entries(g.parts));
const MOST: Record<string, [number, number, number]> = { cards: [23000, 4000, 190], clumps: [8600, 2000, 190], blobs: [4500, 1300, 120], facets: [2300, 1100, 120], shards: [2600, 900, 140] };

describe('the list', () => {
  it('has every tree, each with a grower and numbers that hold together', () => {
    expect(trees.map((s) => s.id).sort()).toEqual([...NAMES].sort());
    for (const s of trees) {
      expect(GROWERS[s.form], s.id).toBeTruthy();
      expect(s.height[0], s.id).toBeLessThan(s.height[1]);
      expect(s.warmth[0], s.id).toBeLessThan(s.warmth[1]);
      expect(s.rain[0], s.id).toBeLessThan(s.rain[1]);
      expect(s.damp[0], s.id).toBeLessThan(s.damp[1]);
      expect(s.steep).toBeGreaterThan(5);
      expect(SURFACE_AT[s.bark], s.bark).toBeDefined();
      expect(LEAF_SHAPES as readonly string[], s.leaf).toContain(s.leaf);
      expect(s.says.length).toBeGreaterThan(20);
    }
  });
});
describe('what a tree takes up', () => {
  it('is within what its species says, and has something to walk into', () => {
    for (const s of trees) for (let v = 0; v < 5; v++) {
      const p = plant(s, v);
      expect(p.height, s.id).toBeGreaterThanOrEqual(s.height[0]);
      expect(p.height, s.id).toBeLessThanOrEqual(s.height[1]);
      // (what grew in a wood is narrower, by as much as its kind says)
      const close = grewClose(v) ? (s.p.close ?? 0) : 0, wide = p.crown / ((p.height * s.spread * (1 - 0.5 * close)) / 2);
      expect(wide, `${s.id} ${v}`).toBeGreaterThan(0.75);
      expect(wide, `${s.id} ${v}`).toBeLessThan(1.25);
      expect(p.trunk, s.id).toBeGreaterThan(0.05);
      expect(p.clear, s.id).toBeLessThan(p.height);
      expect(p.solids.length, s.id).toBeGreaterThan(0);
      for (const b of p.solids) if (b.shape !== 'prism') expect(b.at.every(Number.isFinite), s.id).toBe(true);
    }
  });
  it('is the same whatever was asked for first, and is not five times the same tree', () => {
    for (const id of ['oak', 'spruce', 'dragontree', 'snag']) {
      const s = of(id), before = structuredClone(plant(s, 2)), again: Species = { ...s, p: { ...s.p } };
      for (const look of LOOKS) mesh(s, 2, look, 1);
      expect(plant(s, 2)).toEqual(before);
      // (a species' twin has no memory of anything drawn: it must come to the same by itself, tree first or frame first)
      const t = treeOf(again, 2), f = frameOf(again, 2);
      expect(plant(again, 2)).toEqual(before);
      expect(t.x).toEqual(treeOf(s, 2).x);
      expect(f.lobes).toEqual(frameOf(s, 2).lobes);
      expect(new Set([0, 1, 2, 3, 4].map((v) => plant(s, v).height)).size).toBe(5);
    }
  });
  it('stands narrow under a high crown where it grew in a wood, and broad and low where it had the light to itself', () => {
    for (const id of ['oak', 'beech', 'maple', 'linden', 'spruce']) {
      const all = [0, 1, 2, 3, 4].map((v) => plant(of(id), v)), of_ = (close: boolean, f: (p: (typeof all)[0]) => number): number[] => all.filter((p) => grewClose(p.variant) === close).map(f);
      expect(Math.max(...of_(true, (p) => p.crown / p.height)), id).toBeLessThan(Math.min(...of_(false, (p) => p.crown / p.height)) * 0.95);
      expect(Math.min(...of_(true, (p) => p.clear / p.height)), id).toBeGreaterThan(Math.max(...of_(false, (p) => p.clear / p.height)) * 1.4);
      // (five of them near by are three across a clearing: each must be drawn there by one that grew as it did)
      for (const p of all) expect(grewClose(p.variant % VARIANTS_AT[1])).toBe(grewClose(p.variant));
    }
  });
  it('stops a body where its trunk is drawn, in the finest look and in the fattest', () => {
    // (one post cannot stand for stems that part at the knee, for a fence of arches, or for boughs that sweep the ground)
    const bad: string[] = [];
    for (const s of trees) if (!['redmaple', 'apple', 'mangrove', 'spruce', 'greatoak'].includes(s.id)) for (let v = 0; v < 5; v++) for (const id of ['real', 'toon']) {
      const { stop, off } = heldOff(plant(s, v), mesh(s, v, LOOKS.find((l) => l.id === id)!, 0));
      if (Math.abs(off) > Math.max(0.07, stop * 0.12)) bad.push(`${s.id} ${v} in ${id}: stopped at ${stop.toFixed(2)}, drawn ${off.toFixed(2)} off that`);
    }
    expect(bad).toEqual([]);
  });
  it('lets the roots of a fig down as deep as the steepest ground falls that it stands on', () => {
    const s = of('fig'), fall = Math.tan((s.steep * Math.PI) / 180);
    for (let v = 0; v < 5; v++) {
      const { props } = frameOf(s, v), m = mesh(s, v, LOOKS[0], 0), P = m.groups[0].parts.bark.position;
      // (of all that is drawn beside a root the deepest point, against the ground there on a slope that falls that way)
      for (const [x, z] of props) {
        let near = Infinity, low = Infinity;
        for (let i = 0; i < P.length; i += 3) { const d = Math.hypot(P[i] - x, P[i + 2] - z); if (d < 0.6) (near = Math.min(near, d)), (low = Math.min(low, P[i + 1])); }
        if (near < 0.6 && low < 0.1) expect(low, `fig ${v}`).toBeLessThan(-fall * Math.hypot(x, z));
      }
      for (const b of plant(s, v).solids.filter((b) => b.shape === 'cylinder').slice(1)) expect(b.at[1]).toBeLessThan(-fall * Math.hypot(b.at[0], b.at[2]));
    }
  });
  it('leaves the elder oak open to the south and nowhere else', () => {
    const p = plant(of('greatoak'), 0), ways = p.solids.flatMap((b) => (b.shape === 'box' ? [Math.atan2(b.at[0], b.at[2])] : []));
    expect(ways.length).toBeGreaterThan(5);
    for (const w of ways) expect(Math.abs(w)).toBeGreaterThan(0.5);
  });
});

/** Everything a mesh must be; what is wrong with it, in words. */
function faults(s: Species, v: number, m: Mesh, lod: number): string[] {
  const p = plant(s, v), t0 = treeOf(s, v), bad: string[] = [];
  let high = 0, low = Infinity, wide = 0, level = false, n = 0;
  for (const [name, b] of parts(m)) {
    const count = b.position.length / 3, paint = m.paints[name], idx = b.index ?? Uint32Array.from({ length: count }, (_, i) => i);
    n += idx.length / 3;
    if (!paint) bad.push(`${name} has no paint`);
    if (paint?.picture && !(LEAF_SHAPES as readonly string[]).includes(paint.picture)) bad.push(`no picture ${paint.picture}`);
    if (paint?.surface && SURFACE_AT[paint.surface] === undefined) bad.push(`no surface ${paint.surface}`);
    for (const [k, a, w] of [['position', b.position, 3], ['normal', b.normal, 3], ['color', b.color, 3], ['uv', b.uv, 2], ['sway', b.sway!, 3]] as const) {
      if (a.length !== count * w) bad.push(`${name}.${k} is ${a.length} long and not ${count * w}`);
      if (!a.every(Number.isFinite)) bad.push(`${name}.${k} is not all numbers`);
    }
    if (paint?.picture) for (const u of b.uv) if (u < 0 || u > 1) { bad.push(`${name} reaches off its picture`); break; }
    for (let i = 0; i < idx.length; i++) if (idx[i] >= count) { bad.push(`${name} points past its end`); break; }
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [b.position[i * 3], b.position[i * 3 + 1], b.position[i * 3 + 2]], l = Math.hypot(b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2]);
      (high = Math.max(high, y)), (low = Math.min(low, y)), (wide = Math.max(wide, Math.hypot(x, z)));
      if (Math.abs(y) < 1e-3) level = true;
      if (Math.abs(l - 1) > 0.01) { bad.push(`${name} has a normal ${l} long`); break; }
      if (y < 0.03 && Math.abs(b.sway![i * 3]) > 0.02 && name === 'bark') { bad.push(`${name} moves by ${b.sway![i * 3]} at the foot`); break; }
      if (b.sway![i * 3] < 0 || b.sway![i * 3] > p.height * 0.12 || b.sway![i * 3 + 2] < 0 || b.sway![i * 3 + 2] > 1) { bad.push(`${name} sways ${b.sway![i * 3]}, ${b.sway![i * 3 + 2]}`); break; }
      if (Math.max(b.color[i * 3], b.color[i * 3 + 1], b.color[i * 3 + 2]) > 30 || Math.min(b.color[i * 3], b.color[i * 3 + 1], b.color[i * 3 + 2]) < 0) { bad.push(`${name} is tinted ${b.color.slice(i * 3, i * 3 + 3)}`); break; }
    }
    // wound the way it faces: the sum of agreements, and nearly every triangle by itself
    let wrong = 0, seen = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, c, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], P = b.position, N = b.normal;
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
      if (l < 1e-8) continue;
      // (where a limb comes out of the middle of a trunk it bends as it likes: nobody sees it)
      const c0 = t0.axis(P[a + 1]);
      if (name !== 'leaves' && Math.hypot(P[a] - c0[0], P[a + 2] - c0[2]) < p.trunk * 0.6 && P[a + 1] > 0) continue;
      seen++;
      if ((x * (N[a] + N[c] + N[d]) + y * (N[a + 1] + N[c + 1] + N[d + 1]) + z * (N[a + 2] + N[c + 2] + N[d + 2])) / l < -0.05) wrong++;
    }
    if (wrong > seen * 0.03 + 2) bad.push(`${name}: ${wrong} of ${seen} triangles face the wrong way`);
  }
  if (lod === 2) ({ high, wide } = spans(m));
  if (Math.round(n) !== m.triangles) bad.push(`says ${m.triangles} triangles and has ${n}`);
  if (Math.abs(high / p.height - 1) > 0.05) bad.push(`is ${high.toFixed(1)} m high and not ${p.height.toFixed(1)}`);
  if (wide > p.crown * 1.06 + 0.02 && wide > p.trunk * 5) bad.push(`is ${wide.toFixed(1)} m wide and not ${p.crown.toFixed(1)}`);
  // (its foot is at 0, and goes on a little way under it: no ground is level)
  if (!level || low < (p.solids.length > 9 && s.p.props ? -t0.crown : -1) || low > -0.03) bad.push(`stands from ${low}`);
  if (m.lod !== lod) bad.push('says the wrong level');
  return bad;
}
describe('every tree', () => {
  for (const look of LOOKS) it(`is whole in ${look.id}, at every level, and within its triangles`, () => {
    const all: string[] = [];
    for (const s of trees) for (const lod of LODS) {
      const v = (NAMES.indexOf(s.id) + lod) % 5, m = mesh(s, v, look, lod), most = MOST[look.leaves][lod];
      for (const f of faults(s, v, m, lod)) all.push(`${s.id} ${v}, level ${lod}: ${f}`);
      if (m.triangles > most) all.push(`${s.id} ${v}, level ${lod}: ${m.triangles} triangles, ${most} at the most`);
      // (blossom hangs where leaves will: what counts is how many there are at one time of the year)
      const seen = Math.max(...[0, 1, 2, 3].map((q) => Object.keys(m.groups[0].parts).filter((k) => m.paints[k].turns?.[q] !== null).length));
      if (seen > [4, 2, 1][lod]) all.push(`${s.id}, level ${lod}: ${seen} parts`);
    }
    expect(all).toEqual([]);
  }, 60000);
  it('comes out the same twice', () => {
    const a = mesh(of('oak'), 1, LOOKS[1], 0), b = mesh(of('oak'), 1, LOOKS[1], 0);
    expect(Buffer.from(a.groups[0].parts.leaves.position.buffer).equals(Buffer.from(b.groups[0].parts.leaves.position.buffer))).toBe(true);
  });
});
describe('leaves', () => {
  it('have a place on their picture that is white and whole, for wood to be laid on', () => {
    for (const shape of new Set([...trees.map((s) => s.leaf), 'bare'])) for (const style of ['real', 'painted', 'ink', 'flat'] as const) {
      const n = 64, { color } = leafPicture(shape, { size: n, style }), at = (Math.floor(STALK[1] * n) * n + Math.floor(STALK[0] * n)) * 4;
      for (const k of [0, 1, 2]) expect(color[at + k], `${shape}, ${style}`).toBeGreaterThan(235);
      expect(color[at + 3], `${shape}, ${style}`).toBeGreaterThan(200);
    }
  });
  it('fall in winter near by, and from afar turn to the grey of twigs', () => {
    const s = of('oak'), near = mesh(s, 0, LOOKS[1], 0).paints.leaves.turns!, far = mesh(s, 0, LOOKS[1], 2).paints.leaves.turns!;
    expect(near[3]).toBeNull();
    expect(far.every((c) => typeof c === 'string')).toBe(true);
    expect(mesh(of('spruce'), 0, LOOKS[1], 0).paints.leaves.turns![3]).not.toBeNull();
    // (where leaves are solid lumps too there is a tree within them, and it is not made for one that never drops them)
    const toon = LOOKS.find((l) => l.leaves === 'blobs')!, wood = (id: string): Buffers => mesh(of(id), 0, toon, 0).groups[0].parts.bark, wide = (b: Buffers): number => b.position.reduce((m, v, i) => (i % 3 === 1 ? m : Math.max(m, Math.abs(v))), 0);
    expect(wide(wood('oak'))).toBeGreaterThan(plant(s, 0).crown * 0.5);
    expect(wide(wood('poplar'))).toBeGreaterThan(plant(of('poplar'), 0).trunk * 1.8);
    expect(wide(wood('cypress'))).toBeLessThan(plant(of('cypress'), 0).crown * 0.6);
  });
  it('are darker deep in a crown and beneath it than at its top', () => {
    const s = of('beech'), p = plant(s, 0), b = mesh(s, 0, LOOKS[0], 0).groups[0].parts.leaves, sum = [0, 0], n = [0, 0];
    for (let i = 0; i < b.position.length / 3; i++) {
      const h = (b.position[i * 3 + 1] - p.clear) / (p.height - p.clear), k = h < 0.25 ? 0 : h > 0.8 ? 1 : -1;
      if (k >= 0) (sum[k] += b.color[i * 3 + 1]), n[k]++;
    }
    expect(sum[0] / n[0]).toBeLessThan((sum[1] / n[1]) * 0.85);
  });
  it('move more than the wood they grow on, and the top more than the foot', () => {
    const { bark, leaves } = mesh(of('birch'), 0, LOOKS[0], 0).groups[0].parts, top = (b: Buffers): number => b.sway!.reduce((m, v, i) => (i % 3 === 0 ? Math.max(m, v) : m), 0);
    expect(top(leaves)).toBeGreaterThan(0.6);
    expect(top(bark)).toBeGreaterThan(0.6);
    expect(leaves.sway!.some((v, i) => i % 3 === 1 && v > 0.02)).toBe(true);
  });
});
/** What a tree shows of its leaves from all sides: how light they are by the area they take, and how far the wind moves them. */
function shown(m: Mesh, leafy: string): { area: number; color: number[]; sway: number } {
  const b = m.groups[0].parts.leaves, sum = [0, 0, 0], idx = b.index ?? Uint32Array.from({ length: b.position.length / 3 }, (_, i) => i), own = linearOf(leafy);
  let area = 0, sway = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]], P = b.position, on = [i, j, k].some((v) => Math.abs(b.uv[v * 2] - STALK[0]) + Math.abs(b.uv[v * 2 + 1] - STALK[1]) > 1e-4);
    if (m.paints.leaves.picture && !on) continue;
    const u = [0, 1, 2].map((c) => P[j * 3 + c] - P[i * 3 + c]), w = [0, 1, 2].map((c) => P[k * 3 + c] - P[i * 3 + c]), a = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
    area += a;
    for (const v of [i, j, k]) (sway += (b.sway![v * 3] * a) / 3), sum.forEach((_, c) => (sum[c] += (b.color[v * 3 + c] * own[c] * a) / 3));
  }
  return { area, color: sum.map((v) => v / area), sway: sway / area };
}
describe('the levels of a tree', () => {
  const leafy = trees.filter((s) => mesh(s, 0, LOOKS[0], 2).paints.leaves);
  for (const id of ['real', 'natural', 'painted', 'ink']) it(`have the same colour and move alike in ${id}`, () => {
    const look = LOOKS.find((l) => l.id === id)!, all: string[] = [];
    for (const s of leafy) {
      const [a, ...rest] = LODS.map((lod) => { const m = mesh(s, 1, look, lod); return shown(m, m.paints.leaves.color); });
      rest.forEach((b, i) => {
        const light = (b.color[0] + b.color[1] + b.color[2]) / (a.color[0] + a.color[1] + a.color[2]), sway = b.sway / a.sway;
        if (light < 0.8 || light > 1.25) all.push(`${s.id}, level ${i + 1}: ${light.toFixed(2)} times as light`);
        if (sway < 0.6 || sway > 1.65) all.push(`${s.id}, level ${i + 1}: moves ${sway.toFixed(2)} times as far`);
      });
    }
    expect(all).toEqual([]);
  }, 60000);
});
describe('the outline of a tree', () => {
  /** How far a level has the outline of the one before it, from two sides, 0 to 1. */
  const same = (s: Species, v: number, look: (typeof LOOKS)[number], lod: 1 | 2): number => {
    const side = Math.max(plant(s, v).height * 1.1, plant(s, v).crown * 2.3), at = (l: 0 | 1 | 2, turn: number) => outlineOf(mesh(s, v, look, l), side, turn);
    return Math.min(...[0.3, 1.9].map((turn) => alike(at((lod - 1) as 0 | 1, turn), at(lod, turn))));
  };
  // (what has no leaves is all twigs thinner than a cell of the grid it is measured on)
  const leafy = trees.filter((s) => treeOf(s, 0).sites.length);
  it('is still its own from across a clearing to a far hill, where all the woods of a place are drawn by the last level', () => {
    const all: string[] = [];
    for (const [id, least] of [['natural', 0.62], ['ink', 0.62], ['toon', 0.52]] as const) for (const s of leafy) for (const v of [0, 1]) {
      const k = same(s, v, LOOKS.find((l) => l.id === id)!, 2);
      if (k < least) all.push(`${s.id} ${v}, ${id}: ${k.toFixed(2)}`);
    }
    expect(all).toEqual([]);
  }, 60000);
  it('is a cedar in its plates, and a dead tree with the boughs it had, on a far hill too', () => {
    const all: string[] = [];
    for (const [id, least] of [['cedar', 0.6], ['deadtree', 0.54]] as const) for (const l of LOOKS) {
      const k = [0, 1, 2].reduce((n, v) => n + same(of(id), v, l, 2) / 3, 0);
      if (k < least) all.push(`${id}, ${l.id}: ${k.toFixed(2)}`);
    }
    expect(all).toEqual([]);
  });
  it('has the shelves of a spruce and the sky between them a step back too', () => {
    const all: string[] = [];
    for (const id of ['spruce', 'fir', 'larch']) for (const v of [0, 1, 2]) {
      const k = same(of(id), v, LOOKS[1], 1);
      if (k < 0.74) all.push(`${id} ${v}: ${k.toFixed(2)}`);
    }
    expect(all).toEqual([]);
  });
});
describe('near the eye', () => {
  it('a card is the end of a bough, and there are enough of them', () => {
    for (const [id, least] of Object.entries({ oak: 2000, beech: 5000, birch: 2000, maple: 2000, linden: 4000, ash: 1000, apple: 500 })) {
      const s = of(id), b = mesh(s, 0, LOOKS[0], 0).groups[0].parts.leaves, long: number[] = [];
      for (let i = 0; i < b.position.length / 3; i += 4) long.push(Math.hypot(...[0, 1, 2].map((c) => (b.position[(i + 2) * 3 + c] + b.position[(i + 3) * 3 + c] - b.position[i * 3 + c] - b.position[(i + 1) * 3 + c]) / 2)));
      long.sort((p, q) => p - q);
      expect(long.length, id).toBeGreaterThan(least);
      expect(long[Math.floor(long.length * 0.9)], id).toBeLessThan(1.35);
    }
  });
  it('a tree leans to another green and not to the white of its blossom', () => {
    for (const s of trees) for (const look of LOOKS) {
      const { leaves } = mesh(s, 0, look, 2).paints;
      if (!leaves) continue;
      const own = linearOf(leaves.color), beside = linearOf(leaves.varies!), most = (c: number[]): number => c.indexOf(Math.max(...c)), pale = (c: number[]): number => Math.min(...c) / Math.max(...c);
      expect(most(beside), `${s.id} in ${look.id}`).toBe(most(own));
      expect(pale(beside), `${s.id} in ${look.id}`).toBeLessThan(pale(own) * 1.25);
      expect(Math.max(...beside) / Math.max(...own), `${s.id} in ${look.id}`).toBeLessThan(1.8);
    }
  });
  it('a mass that is drawn as one has no grain, and lies in the light above and in shade beneath', () => {
    for (const look of LOOKS.filter((l) => l.leaves === 'blobs' || l.leaves === 'facets')) for (const id of ['oak', 'birch', 'spruce']) {
      const m = mesh(of(id), 0, look, 0), b = m.groups[0].parts.leaves, sum = [0, 0], n = [0, 0];
      expect(m.paints.leaves.surface, id).toBeUndefined();
      for (let i = 0; i < b.normal.length / 3; i++) { const k = b.normal[i * 3 + 1] > 0.15 ? 0 : b.normal[i * 3 + 1] < -0.4 ? 1 : -1; if (k >= 0) (sum[k] += b.color[i * 3 + 1]), n[k]++; }
      expect(sum[1] / n[1], `${id} in ${look.id}`).toBeLessThan((sum[0] / n[0]) * 0.75);
    }
  });
});
describe('colours of wood', () => {
  it('are read as light', () => {
    const c = linearOf('#ff8000');
    expect(c[0]).toBeCloseTo(1, 6);
    expect(c[1]).toBeCloseTo(0.21586, 4);
    expect(c[2]).toBe(0);
  });
});
it('a crown without a picture is as much paler as the picture of its leaf is', () => {
  const light = (id: string): number => { const { color } = leafPicture(id, { size: 64, style: 'real' }); let sum = 0, n = 0; for (let i = 0; i < color.length; i += 4) if (color[i + 3] > 101) { const v = color[i + 1] / 255; (sum += v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), n++; } return sum / n; };
  for (const [id, by] of Object.entries(PALE)) expect(Math.abs(light(id) / light('oak') - by), id).toBeLessThan(0.03);
});
