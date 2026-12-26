// What is strewn where little grows: on snow, ice and rock, in the sea, and in the last of the woods.
import { describe, expect, it } from 'vitest';
import { collidersIn, groundAt, heightAt, iceAt, plan, plantOf, shape, strew, waterAt, type Land, type Layer, type V2 } from '../src';
import { offRing } from '../src/geom';
import { rockForm, rockOf } from '../src/rocks';
import { modelOf, spots } from './support/cover';
import { madeLand } from './support/made';
import { type One, list, all, wood } from './support/strewn';

describe('what is strewn where little grows', () => {
  it('has no stone on snow but what came down from rock above', () => {
    const rolling = shape(modelOf({ warmth: -13, rain: 0.6, swing: 11 }, undefined, { biomes: ['icecap'] })), under = shape(modelOf({ warmth: -11, rain: 0.6, swing: 11 }, [{ kind: 'base', height: 60 }, { kind: 'peak', at: [0, 0], radius: 190, height: 130, shape: 'mesa', rough: 0.5 }], { biomes: ['snowfield'] })), rock = (l: Land): number => (['rocks', 'stones'] as Layer[]).reduce((s, layer) => s + all(l, layer, 4).filter((t) => rockForm(t.kind).of === undefined).length, 0);
    expect(rock(rolling)).toBeLessThan(5), expect(rock(under)).toBeGreaterThan(100);
  });
  it('grows nothing on ice, and lays no stone where the sea is too deep to see it', () => {
    const land = shape(plan({ place: 'glacier', seed: 2 }).model), on = (['trees', 'under', 'small', 'grass'] as Layer[]).flatMap((layer) => all(land, layer, 6)).filter((t) => iceAt(land, t.x, t.z) > 10);
    let ice = 0;
    for (const [x, z] of spots(land, 2000)) if (iceAt(land, x, z) > 10) ice++;
    expect(ice).toBeGreaterThan(200), expect(on.map((t) => t.kind)).toEqual([]);
    const sea = shape(modelOf({ warmth: 10, rain: 0.6 }, [{ kind: 'base', height: -40 }], undefined, { waters: { sea: true } })), shoal = shape(modelOf({ warmth: 10, rain: 0.6 }, [{ kind: 'base', height: -8 }], undefined, { waters: { sea: true } })), stones = (l: Land): number => all(l, 'rocks').length + all(l, 'stones').length;
    expect(stones(sea)).toBe(0), expect(stones(shoal)).toBeGreaterThan(50);
  });
  it('has flowers in drifts, dense in their midst, with open grass between', () => {
    const land = shape(modelOf({ warmth: 9, rain: 0.47 }, [{ kind: 'base', height: 20 }], { biomes: ['grassland'] })), of = all(land, 'small', 4).filter((t) => t.kind === 'daisies'), square = new Map<string, number>();
    for (const t of of) square.set(`${Math.floor(t.x / 4)} ${Math.floor(t.z / 4)}`, (square.get(`${Math.floor(t.x / 4)} ${Math.floor(t.z / 4)}`) ?? 0) + 1);
    const many = [...square.values()].sort((a, b) => b - a), n = 128 * 128;
    expect(of.length).toBeGreaterThan(1000), expect(many.length / n).toBeLessThan(0.12);
    expect(many[Math.floor(many.length / 10)]).toBeGreaterThan(10);
  });
  it('says what each stone is of', () => {
    const { model } = wood, of = model.kinds[0].stone;
    for (const layer of ['rocks', 'stones'] as Layer[]) {
      const s = strew(wood, layer, 0, 0);
      expect(s.stone!.length).toBe(s.count);
      for (let i = 0; i < s.count; i++) expect(s.stones![s.stone![i]]).toBe(rockForm(s.kinds[s.kind[i]]).of ?? of);
    }
    expect(strew(wood, 'trees', 0, 0).stone).toBeUndefined();
  });
  it('floats ice on the water and nowhere else: not over a glacier that goes out to sea, and not on lava', () => {
    const sea = (of: 'water' | 'lava', rain: number): number => {
      const land = shape(modelOf({ warmth: -6, rain }, [{ kind: 'base', height: -30 }], undefined, { waters: { sea: true, of } })), ice = all(land, 'rocks', 4).filter((t) => rockForm(t.kind).floats);
      for (const t of ice) expect(t.y, t.id).toBeCloseTo(waterAt(land, t.x, t.z)?.level ?? NaN, 2);
      return ice.length;
    };
    // (with more snow the most of it lies under a glacier)
    expect(sea('water', 0.15)).toBeGreaterThan(100), expect(sea('water', 0.5)).toBeGreaterThan(0), expect(sea('lava', 0.15)).toBe(0);
  });
  const alp = shape(modelOf({ warmth: 3, swing: 11, rain: 0.65 }, [{ kind: 'base', height: 200 }, { kind: 'peak', at: [0, 0], radius: 420, height: 800, shape: 'dome', rough: 0.2 }], { biomes: ['boreal'] }, { size: 1024 })), line = ((3 + 11 - 7 - 2.75) / 6.5) * 1000;
  it('leaves each iceberg its own water: none stands through another, over the water or under it', () => {
    const sea = shape(modelOf({ warmth: -6, rain: 0.15 }, [{ kind: 'base', height: -60 }], undefined, { size: 1024, waters: { sea: true } })), bergs = all(sea, 'rocks', 8).filter((t) => t.kind === 'iceberg'), wide = (t: One): number => t.scale * Math.max(...rockOf(t.kind, t.variant).solids.flatMap((s) => (s.shape === 'prism' ? s.outline[0][0].map(([x, z]) => Math.hypot(x, z)) : [])));
    expect(bergs.length).toBeGreaterThan(30);
    bergs.forEach((a, i) => bergs.slice(0, i).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z) - wide(a) - wide(b), `${a.id}, ${b.id}`).toBeGreaterThan(0)));
  });
  it('stops trees at the height they stop at', () => {
    const trees = all(alp, 'trees', 8);
    expect(trees.filter((t) => heightAt(alp, t.x, t.z) > line + 160)).toEqual([]);
    expect(trees.filter((t) => heightAt(alp, t.x, t.z) < line - 160).length).toBeGreaterThan(300);
  });
  it('lays no log where no tree ever stood, and has no reeds in the mires over the last of them', () => {
    // (a shelf over a fjord, 319 m up; its trees stop at 175)
    const fell = shape(plan({ place: 'fjord', world: 'norse', seed: 7, size: 1536 }).model), near = (layer: Layer): One[] => [-10, -9, -8, -7, -6].flatMap((i) => [9, 10, 11, 12].flatMap((j) => list(strew(fell, layer, i, j)))).filter((t) => heightAt(fell, t.x, t.z) > 270);
    expect(near('trees')).toEqual([]);
    const under = near('under');
    expect(under.length).toBeGreaterThan(200);
    expect(under.filter((t) => ['log', 'stump', 'reeds', 'cattails'].includes(t.kind))).toEqual([]);
  });
  it('stands no trunk in a rock or a log, and no root that hangs from a bough, and no buttress', () => {
    let posts = 0, walls = 0;
    const middle = (r: V2[]): V2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length], cell = ([x, z]: V2): string => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    for (const land of [alp, wood, shape(plan({ place: 'jungle', seed: 5, size: 512 }).model)]) {
      const [w] = land.model.size, all = collidersIn(land, [-w / 2, -w / 2, w / 2, w / 2]), by = new Map<string, { ring: V2[]; y: number }[]>();
      // (by squares of 8 m, or it would be a million questions)
      for (const c of all) if (c.shape === 'prism' && c.role !== 'post') for (const k of new Set([...c.outline[0][0], middle(c.outline[0][0])].map(cell))) by.set(k, [...(by.get(k) ?? []), { ring: c.outline[0][0], y: c.y }]);
      for (const c of all) if (c.role === 'post') {
        const at: V2 = c.shape === 'prism' ? middle(c.outline[0][0]) : [c.at[0], c.at[2]], foot = c.shape === 'prism' ? c.y - c.thick : c.at[1];
        c.shape === 'cylinder' ? posts++ : walls++;
        // (a palm may lean out over a rock)
        for (const { ring, y } of by.get(cell(at)) ?? []) if (foot < y) expect(offRing(ring, ...at), c.of).toBeGreaterThan(0);
      }
    }
    expect(posts).toBeGreaterThan(1500), expect(walls).toBeGreaterThan(200);
  });
  it('leaves towers of rock standing before a coast the waves come to, a few together, and none in the arm of a fjord', () => {
    const cliff = (open: boolean): Land => madeLand({ size: [1024, 1024], cell: 4, sea: true, height: (x) => (x < -150 || (!open && x > 150) ? 45 : -12) }), stacks = (land: Land): One[] => all(land, 'rocks', 8).filter((t) => t.kind === 'stack'), out = stacks(cliff(true));
    expect(stacks(cliff(false))).toEqual([]);
    expect(out.length).toBeGreaterThan(2);
    for (const a of out) expect(out.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 60).length).toBeLessThan(5);
  });
  it('sinks no head of coral out of sight in a steep bed, and lets none hang over a ledge', () => {
    const bay = shape(plan({ place: 'bay', world: 'southseas', seed: 4, size: 512 }).model), heads = all(bay, 'under', 4).filter((t) => t.kind === 'coralhead');
    expect(heads.length).toBeGreaterThan(600);
    for (const t of heads) {
      const { height, trunk } = plantOf(t.kind, t.variant), low = Math.min(...Array.from({ length: 8 }, (_, e) => groundAt(bay, t.x + trunk * t.scale * Math.cos((e * Math.PI) / 4), t.z + trunk * t.scale * Math.sin((e * Math.PI) / 4))));
      expect(t.y - low, t.id).toBeLessThan(0.4);
      expect(groundAt(bay, t.x, t.z) - t.y, t.id).toBeLessThan(height * t.scale * 0.72);
    }
  });
  it('says which layers there are, if it is asked for another', () => {
    expect(() => strew(wood, 'tree' as Layer, 0, 0)).toThrow('there is no layer "tree": there are trees, under, rocks, stones, small, grass');
  });
});
