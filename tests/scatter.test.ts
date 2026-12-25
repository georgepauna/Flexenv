// What is strewn: the same whoever asks first, with room round each, out of the water and off the works; and the fields.
import { describe, expect, it } from 'vitest';
import { collidersIn, furrowAt, groundAt, heightAt, iceAt, idOf, LAYERS, parcelsOf, plan, plantOf, PLOT, shape, speciesOf, strew, thingOf, thingsNear, treesOver, waterAt, withGone, withWorks, type Climate, type Field, type Land, type Layer, type Strewn, type Use, type V2, type Work } from '../src';
import { alongLine, inside, offRing } from '../src/geom';
import { boundsNear, fieldAt } from '../src/fields';
import { riversAt } from '../src/land/sample';
import { rockForm, rockOf } from '../src/rocks';
import { habitOf } from '../src/scatter/habits';
import { modelOf, spots } from './support/cover';
import { madeLand } from './support/made';

const plots = (_: Land, r = 3): V2[] => Array.from({ length: 4 * r * r }, (_, i) => [(i % (2 * r)) - r, Math.floor(i / (2 * r)) - r]);
type One = { id: string; kind: string; x: number; y: number; z: number; scale: number; variant: number };
const list = (s: Strewn): One[] => Array.from({ length: s.count }, (_, i) => ({ id: idOf(s, i), kind: s.kinds[s.kind[i]], x: s.at[i * 3], y: s.at[i * 3 + 1], z: s.at[i * 3 + 2], scale: s.scale[i], variant: s.variant[i] }));
const all = (land: Land, layer: Layer, r = 3): One[] => plots(land, r).flatMap(([i, j]) => list(strew(land, layer, i, j)));
const fresh = (land: Land): Land => shape(JSON.parse(JSON.stringify(land.model)));
const areaOf = (r: readonly V2[]): number => Math.abs(r.reduce((s, [x, z], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * z, 0)) / 2;

const wood = shape(modelOf({ warmth: 9, rain: 0.62 }, undefined, { biomes: ['woodland', 'riparian'] }));
/** A round island of one country: a shore all round it, whatever makes lakes and marshes elsewhere. */
const isle = (biome: string, warmth: number, rain: number): Land => {
  const m = modelOf({ warmth, rain }, [{ kind: 'base', height: 6 }, { kind: 'rolls', height: 1.5, length: 160, crest: 0.1, rough: 0.2 }, { kind: 'coast', outline: Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * 6.2832) * 150, Math.sin((i / 24) * 6.2832) * 150] as V2), shore: 60, deep: 9, rough: 0.2 }], { biomes: [biome] }, { waters: { sea: true, rivers: 0, lakes: 0 } }), l = shape({ ...m, age: { water: 0, repose: 40, loose: 0, ice: 0 } });
  return { ...l, kind: l.kind.map(() => l.model.kinds.findIndex((k) => k.biome === biome)) };
};
const fen = isle('marsh', 9, 0.8), meadow = isle('grassland', 9, 0.5);

describe('what is strewn', () => {
  it('is the same whichever plot is asked for first', () => {
    const other = fresh(wood), at = plots(wood, 2);
    for (const layer of LAYERS) {
      const one = at.map(([i, j]) => JSON.stringify(list(strew(wood, layer, i, j)))), two = [...at].reverse().map(([i, j]) => JSON.stringify(list(strew(other, layer, i, j)))).reverse();
      expect(two, layer).toEqual(one);
    }
  });
  it('stays in its plot, on the ground, each with a number of its own', () => {
    for (const layer of LAYERS) for (const [i, j] of plots(wood, 2)) {
      const s = strew(wood, layer, i, j);
      expect(new Set(s.number).size, layer).toBe(s.count);
      for (const o of list(s)) {
        expect(o.x >= i * PLOT && o.x <= (i + 1) * PLOT && o.z >= j * PLOT && o.z <= (j + 1) * PLOT).toBe(true);
        if (layer !== 'grass' && layer !== 'small') expect(Math.abs(o.y - groundAt(wood, o.x, o.z)), `${o.kind} ${o.id}`).toBeLessThan(1);
        expect(Number.isFinite(o.y) && o.scale > 0.1 && o.scale < 3).toBe(true);
      }
    }
  });
  it('leaves room: no two trunks stand in one another, and a wood is thick where it is shut', () => {
    const trees = all(wood, 'trees');
    expect(trees.length).toBeGreaterThan(200);
    let least = Infinity;
    for (let a = 0; a < trees.length; a++) for (let b = a + 1; b < trees.length; b++) {
      const dx = trees[a].x - trees[b].x, dz = trees[a].z - trees[b].z, r = plantOf(trees[a].kind, trees[a].variant).crown * trees[a].scale + plantOf(trees[b].kind, trees[b].variant).crown * trees[b].scale;
      if (Math.abs(dx) < 30 && Math.abs(dz) < 30) least = Math.min(least, Math.sqrt(dx * dx + dz * dz) / r);
    }
    expect(least).toBeGreaterThan(0.36);
  });
  it('tells what stands where the painted woods say it does', () => {
    const trees = all(wood, 'trees', 4), under = (x: number, z: number): boolean => trees.some((t) => (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < (plantOf(t.kind, t.variant).crown * t.scale) ** 2);
    let thick = 0, shut = 0, thin = 0, open = 0;
    for (const [x, z] of spots(wood, 4000)) if (!waterAt(wood, x, z)) {
      const [s, high] = treesOver(wood, x, z);
      if (s > 0.8) thick++, (shut += under(x, z) ? 1 : 0), expect(high).toBeGreaterThan(5), expect(high).toBeLessThan(45);
      if (s < 0.1) thin++, (open += under(x, z) ? 1 : 0);
    }
    expect(thick).toBeGreaterThan(30), expect(thin).toBeGreaterThan(30);
    expect(shut / thick).toBeGreaterThan(0.72), expect(open / thin).toBeLessThan(0.4);
  });
  it('keeps trees out of water, and brings reeds to its edge', () => {
    for (const land of [fen, meadow]) for (const t of all(land, 'trees')) expect(waterAt(land, t.x, t.z)?.depth ?? 0, t.kind).toBeLessThan(0.2);
    const reeds = all(fen, 'under').filter((t) => habitOf(t.kind).brink && Math.abs(heightAt(fen, t.x, t.z)) < 0.9);
    expect(reeds.length).toBeGreaterThan(100);
    for (const t of reeds) expect(waterAt(fen, t.x, t.z)?.depth ?? 0, t.kind).toBeLessThan(0.9);
    expect(all(fen, 'small').filter((t) => t.kind === 'lilypads').every((t) => Math.abs(t.y) < 0.02 && waterAt(fen, t.x, t.z))).toBe(true);
  });
  it('grows no grass in the water, and plenty in a meadow', () => {
    let tufts = 0;
    for (const [i, j] of plots(meadow, 4)) for (const g of list(strew(meadow, 'grass', i, j))) tufts++, expect(g.y, `${g.x} ${g.z}`).toBeGreaterThan(-0.05);
    expect(tufts / (150 * 150 * 3.14)).toBeGreaterThan(1.5);
  });
  it('grows things in the sea that live there and nowhere else', () => {
    const reef = isle('jungle', 27, 0.9), under = all(reef, 'under', 4).filter((t) => t.kind.startsWith('coral') || t.kind === 'seagrass');
    expect(under.length).toBeGreaterThan(100);
    for (const t of under) expect(t.y, t.kind).toBeLessThan(-0.2);
  });
  it('makes a country one knows: more trees in the north woods than on a savanna, by far', () => {
    const count = (biome: string, warmth: number, rain: number): number => all(shape(modelOf({ warmth, rain }, undefined, { biomes: [biome] })), 'trees').length;
    const north = count('boreal', 2, 0.65), savanna = count('savanna', 25, 0.33), dunes = count('desert', 24, 0.03);
    expect(north).toBeGreaterThan(savanna * 5), expect(savanna).toBeGreaterThan(8), expect(dunes).toBe(0);
  });
  it('leaves empty what the plants of the waterside do not reach, and does not fill it with the rest of the list', () => {
    const under = all(shape(modelOf({ warmth: 10, rain: 0.85 }, undefined, { biomes: ['marsh'] })), 'under'), logs = under.filter((t) => t.kind === 'log');
    // (thirty-six plots of a thousand square metres: a log or two in each, where there were thirty)
    expect(under.length).toBeGreaterThan(200), expect(logs.length / 36).toBeLessThan(3);
  });
  it('gives a river the banks of the country it runs through', () => {
    const banks = (climate: Partial<Climate>, ...biomes: string[]): Record<string, number> => {
      const land = shape(modelOf(climate, [{ kind: 'base', height: 20, tilt: [0.004, 0] }, { kind: 'rolls', height: 6, length: 300, crest: 0, rough: 0.3 }], { biomes: [...biomes, 'riparian'] }, { waters: { rivers: 0, lakes: 0, said: [{ id: 'river', line: [[-300, -20], [-80, 30], [60, -20], [300, 10]], width: 12, depth: 1.2 }] } })), n: Record<string, number> = {};
      for (const layer of ['trees', 'under'] as Layer[]) for (const t of all(land, layer, 4)) if (riversAt(land, t.x, t.z).some((r) => r.far < 6 + 20)) n[t.kind] = (n[t.kind] ?? 0) + 1;
      return n;
    }, sum = (n: Record<string, number>, ...ids: string[]): number => ids.reduce((s, id) => s + (n[id] ?? 0), 0), trees = (n: Record<string, number>): number => Object.entries(n).reduce((s, [id, v]) => s + (speciesOf(id).layer === 'trees' ? v : 0), 0);
    const moor = banks({ warmth: 7, rain: 0.75 }, 'heathland'), wood = banks({ warmth: 9, rain: 0.6 }, 'woodland'), steppe = banks({ warmth: 3, rain: 0.27, swing: 18 }, 'coldsteppe'), savanna = banks({ warmth: 25, rain: 0.33, swing: 4 }, 'savanna');
    expect(trees(moor)).toBeLessThan(trees(wood) / 3), expect(moor.sedgeclump).toBeGreaterThan(20);
    expect(sum(steppe, 'willow', 'birch') / trees(steppe)).toBeGreaterThan(0.9), expect(trees(steppe)).toBeGreaterThan(10);
    expect(sum(savanna, 'fig', 'acacia') / trees(savanna)).toBeGreaterThan(0.9), expect(savanna.papyrus).toBeGreaterThan(5);
    // (no lane of planted poplars, no garden shrub)
    for (const n of [moor, wood, steppe, savanna]) expect(sum(n, 'poplar', 'oleander', 'cypress')).toBe(0);
  });
  it('gathers stones into fields with clear ground between, few great ones and many small', () => {
    const land = shape(modelOf({ warmth: -6, rain: 0.5, swing: 14 }, undefined, { biomes: ['tundra'] })), stones = all(land, 'rocks', 4), square = new Map<string, number>();
    for (const t of stones) square.set(`${Math.floor(t.x / 16)} ${Math.floor(t.z / 16)}`, (square.get(`${Math.floor(t.x / 16)} ${Math.floor(t.z / 16)}`) ?? 0) + 1);
    const n = 32 * 32, mean = stones.length / n, spread = [...Array(n).keys()].reduce((s, i) => s + ((square.get(`${(i % 32) - 16} ${Math.floor(i / 32) - 16}`) ?? 0) - mean) ** 2, 0) / n;
    // (thrown about evenly the one would be the other)
    expect(stones.length).toBeGreaterThan(300), expect(spread / mean).toBeGreaterThan(2.5);
    const sizes = stones.filter((t) => t.kind === 'boulder').map((t) => t.scale).sort((a, b) => a - b);
    expect(sizes[sizes.length >> 1]).toBeLessThan(0.55), expect(sizes[sizes.length - 1]).toBeGreaterThan(0.9);
  });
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

describe('what was done to the land', () => {
  const road = { id: 'road', kind: 'way', line: [[-150, -20], [0, 15], [150, 5]] as V2[], width: 4, skirt: 2, surface: 'track' } as const, pad = { id: 'pad', kind: 'level', outline: [[20, -80], [50, -80], [50, -50], [20, -50]] as V2[], skirt: 3 } as const, clear = { id: 'green', kind: 'clear', outline: [[[[-90, 40], [-40, 40], [-40, 90], [-90, 90]]]] as V2[][][], layers: ['trees', 'under'] as Layer[], margin: 5 } as const;
  const { land } = withWorks(wood, [road, pad, clear]);
  it('takes away what stood there and moves nothing else', () => {
    for (const layer of ['trees', 'under', 'rocks', 'stones', 'small'] as Layer[]) {
      const was = new Map(all(wood, layer).map((t) => [t.id, t])), is = all(land, layer);
      expect(is.length, layer).toBeLessThan(was.size);
      for (const t of is) expect([t.x, t.z, t.kind, t.scale], layer).toEqual([was.get(t.id)!.x, was.get(t.id)!.z, was.get(t.id)!.kind, was.get(t.id)!.scale]);
      const has = new Set(is.map((t) => t.id)), near = (t: One): boolean => alongLine(road.line, t.x, t.z).far < 16 || offRing(pad.outline, t.x, t.z) < 16 || offRing(clear.outline[0][0], t.x, t.z) < 6;
      for (const t of was.values()) if (!near(t)) expect(has.has(t.id), `${layer} ${t.id}`).toBe(true);
    }
  });
  it('carries over what stands where nothing was done', () => {
    for (const layer of LAYERS) {
      expect(strew(land, layer, 3, 3), layer).toBe(strew(wood, layer, 3, 3)), expect(strew(land, layer, 0, -1), layer).not.toBe(strew(wood, layer, 0, -1));
      const [first] = all(wood, 'trees', 1), less = withGone(wood, [{ layer: 'trees', at: [first.x, first.z] }]).land;
      expect(strew(less, layer, 3, 3), layer).toBe(strew(wood, layer, 3, 3));
    }
  });
  it('keeps every tree off by a metre and by half its crown', () => {
    for (const t of all(land, 'trees')) {
      const p = plantOf(t.kind, t.variant), off = Math.max(p.trunk * t.scale + 1, (p.crown * t.scale) / 2) - 0.02;
      expect(alongLine(land.laid[0].line!, t.x, t.z).far - 2, t.id).toBeGreaterThanOrEqual(off), expect(offRing(pad.outline, t.x, t.z), t.id).toBeGreaterThanOrEqual(off), expect(offRing(clear.outline[0][0], t.x, t.z)).toBeGreaterThan(5 - 1e-6);
    }
    for (const g of all(land, 'grass', 2)) expect(alongLine(land.laid[0].line!, g.x, g.z).far).toBeGreaterThan(2);
  });
  it('fells a tree and only that one, and nothing where none stands', () => {
    const [first, second] = all(wood, 'trees', 1), less = withGone(wood, [{ layer: 'trees', at: [first.x + 0.2, first.z] }, { layer: 'under', at: [second.x, second.z] }, { layer: 'trees', at: [first.x + 3, first.z + 3] }]).land;
    expect(all(less, 'trees').map((t) => t.id)).toEqual(all(wood, 'trees').map((t) => t.id).filter((id) => id !== first.id));
    expect(thingOf(less, first.id)).toBeNull(), expect(thingOf(wood, first.id)?.kind).toBe(first.kind);
  });
  it('fells one thing for each place it is told, and not what is planted there afterwards', () => {
    const [x, z] = [-70, -40], pair = [{ id: 'one', kind: 'cobble', at: [x, z] as V2 }, { id: 'two', kind: 'cobble', at: [x + 0.3, z] as V2 }], stones = withWorks(meadow, [{ id: 'pair', kind: 'put', things: pair }]).land;
    expect([thingOf(withGone(stones, [{ layer: 'stones', at: [x, z] }]).land, 'one'), thingOf(withGone(stones, [{ layer: 'stones', at: [x, z] }]).land, 'two')?.kind]).toEqual([null, 'cobble']);
    expect(['one', 'two'].map((id) => thingOf(withGone(stones, [{ layer: 'stones', at: [x, z] }, { layer: 'stones', at: [x, z] }]).land, id))).toEqual([null, null]);
    // somebody fells a tree and plants another in its place
    const [old] = all(wood, 'trees', 1), felled = withGone(wood, [{ layer: 'trees', at: [old.x, old.z] }]).land, again = withWorks(felled, [{ id: 'garden', kind: 'put', things: [{ id: 'new', kind: 'oak', at: [old.x + 0.1, old.z] }] }]).land;
    expect([thingOf(again, old.id), thingOf(again, 'new')?.kind]).toEqual([null, 'oak']);
    expect(thingOf(withGone(again, [...again.model.gone, { layer: 'trees', at: [old.x + 0.1, old.z] }]).land, 'new')).toBeNull();
    // (and out of a file, where one place may stand twice: a view that is told of nothing goes on drawing what is gone)
    const e = { layer: 'trees' as const, at: [-31.5, 22.25] as V2 }, one = withGone(wood, [e]).land, box = [[-32.5, 21.25, -30.5, 23.25]];
    expect(withGone(one, JSON.parse(JSON.stringify([e, e]))).dirty).toEqual(box), expect(withGone(one, JSON.parse(JSON.stringify([e]))).dirty).toEqual([]), expect(withGone(withGone(wood, [e, { ...e }]).land, [{ ...e }]).dirty).toEqual(box);
  });
  it('is the same land whether trees were felled and houses laid one by one, or it is loaded with all of it', () => {
    const gone = (['trees', 'under', 'stones', 'rocks'] as Layer[]).flatMap((layer) => all(wood, layer, 1).filter((_, i) => i % 5 === 0).slice(0, 25).map((t) => ({ layer, at: [t.x, t.z] as V2 })));
    const house = (i: number): Work => ({ id: `h${i}`, kind: 'level', outline: [[0, 0], [9, 0], [9, 7], [0, 7]].map(([x, z]): V2 => [x + ((i * 37) % 110) - 60, z + ((i * 53) % 110) - 60]), skirt: { slope: 30 } });
    let land = wood;
    gone.forEach((g, i) => {
      land = withGone(land, [...land.model.gone, g]).land;
      if (i % 5 === 0) land = withWorks(land, [...land.model.works, house(i)]).land;
      // (and some are taken away again)
      if (i % 15 === 10) land = withWorks(land, land.model.works.filter((_, k) => k !== 1)).land;
      for (const layer of ['trees', 'under', 'rocks', 'stones'] as Layer[]) strew(land, layer, (i % 2) - 1, ((i >> 1) % 2) - 1);
    });
    const other = withGone(withWorks({ ...wood, height: wood.height.slice() }, land.model.works).land, [...land.model.gone].reverse()).land;
    expect(land.laid.length).toBeGreaterThan(8);
    for (const layer of ['trees', 'under', 'rocks', 'stones', 'small'] as Layer[]) expect(all(land, layer, 1), layer).toEqual(all(other, layer, 1));
  });
  it('is rooted on both sides of a ledge, and nothing of dry land stands in the water under one', () => {
    const steps = { ...wood, height: wood.height.map((y) => Math.floor(y / 2.4) * 2.4) };
    let wide = 0;
    for (const t of all(steps, 'trees')) {
      // (as wide as it is drawn where it comes out of the ground)
      const foot = plantOf(t.kind, t.variant).trunk * t.scale, low = Math.min(...Array.from({ length: 8 }, (_, a) => groundAt(steps, t.x + 1.7 * foot * Math.cos(a * 0.7854), t.z + 1.7 * foot * Math.sin(a * 0.7854))));
      if (foot < 0.3 || groundAt(steps, t.x, t.z) - low > foot * 2.5) continue;
      wide++, expect(t.y - low, t.id).toBeLessThan(0.12 + 0.3 * foot);
    }
    expect(wide).toBeGreaterThan(40);
    const cliffs = shape(modelOf({ warmth: 9, rain: 0.62 }, [{ kind: 'base', height: 14 }, { kind: 'coast', outline: Array.from({ length: 48 }, (_, i): V2 => [Math.cos(i * 0.1309) * (170 + 40 * Math.sin(i * 1.3)), Math.sin(i * 0.1309) * (170 + 40 * Math.sin(i * 1.3))]), shore: 3, deep: 20, rough: 0.6 }], undefined, { size: 512, seed: 4, waters: { sea: true } }));
    let shoreside = 0;
    for (const t of [...all(cliffs, 'under', 4), ...all(cliffs, 'trees', 4)]) if (!habitOf(t.kind).brink && !speciesOf(t.kind).under) shoreside++, expect(waterAt(cliffs, t.x, t.z)?.depth ?? 0, t.id).toBeLessThan(0.02);
    expect(shoreside).toBeGreaterThan(500);
  });
  it('finds a thing by its id, and what is near by how near it is', () => {
    for (const layer of ['trees', 'rocks', 'under'] as Layer[]) {
      const near = thingsNear(wood, layer, 5, 5, 60);
      expect(near.length).toBeGreaterThan(0);
      for (const t of near) expect(thingOf(wood, t.id)).toEqual(t);
      const far = near.map((t) => (t.at[0] - 5) ** 2 + (t.at[2] - 5) ** 2);
      expect(far).toEqual([...far].sort((a, b) => a - b)), expect(far[far.length - 1]).toBeLessThanOrEqual(3600);
      expect(near.length).toBe(all(wood, layer).filter((t) => (t.x - 5) ** 2 + (t.z - 5) ** 2 <= 3600).length);
    }
    expect(thingOf(wood, 'trees.0.0.99999')).toBeNull(), expect(thingOf(wood, 'no such thing')).toBeNull();
    // one thing has one id: a plot so far out that its number runs over into another's has nothing in it
    const [tree] = thingsNear(wood, 'trees', 0, 0, 200), [, px, pz, k] = tree.id.split('.');
    expect(thingOf(wood, `trees.${+px - 1}.${+pz + 65536}.${k}`)).toBeNull(), expect(thingOf(wood, `trees.${+px + 1}.${+pz - 65536}.${k}`)).toBeNull();
  });
  it('strews what was put there by its own name, in the plot it stands in', () => {
    const put = withWorks(meadow, [{ id: 'mine', kind: 'put', things: [{ id: 'the oak', kind: 'oak', at: [-70, -40], turn: 1, scale: 1.2 }, { id: 'the stone', kind: 'boulder', variant: 2, at: [70.5, -30] }, { id: 'the berg', kind: 'iceberg', at: [40, 230] }] }]).land;
    const oak = thingOf(put, 'the oak')!, berg = thingOf(put, 'the berg')!;
    expect([oak.layer, oak.kind, oak.at[0], oak.at[2]]).toEqual(['trees', 'oak', -70, -40]), expect(oak.scale).toBeCloseTo(1.2), expect(oak.at[1]).toBeCloseTo(groundAt(put, -70, -40), 3);
    expect(thingOf(put, 'the stone')!.layer).toBe('rocks'), expect(berg.at[1]).toBeCloseTo(0, 2);
    expect(thingsNear(put, 'trees', -70, -40, 1).map((t) => t.id)).toEqual(['the oak']);
    // (and what the rules strewed keeps its number whatever is put beside it)
    const was = new Set(all(meadow, 'trees').map((t) => t.id));
    for (const t of all(put, 'trees')) if (t.id !== 'the oak') expect(was.has(t.id)).toBe(true);
  });
  it('costs a tree in a wood nothing that a town stands somewhere', () => {
    const houses = Array.from({ length: 900 }, (_, i) => ({ id: `h${i}`, kind: 'level', outline: [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, z]) => [x + (i % 30) * 6 + 60, z + Math.floor(i / 30) * 6 + 60]) as V2[], y: 40, skirt: 1 }) as const), town = withWorks(wood, houses).land, time = (l: Land): number => {
      const t = process.cpuUsage();
      for (const [i, j] of plots(l, 2)) if (i < 0 || j < 0) strew(l, 'trees', i, j), strew(l, 'under', i, j);
      return process.cpuUsage(t).user / 1000;
    };
    all(wood, 'under'), strew(town, 'trees', 9, 9);
    expect(time(town)).toBeLessThan(120);
  });
});

describe('fields', () => {
  const use = (lay: Use['lay'], bounds: Use['bounds'], crops: Use['crops'] = [['wheat', 3], ['pasture', 3], ['plough', 2]], parcel = 50): Use => ({ share: 0.5, parcel, crops, bounds, lay });
  const farm = (u: Use, warmth = 9, rain = 0.5): Land => shape(modelOf({ warmth, rain }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 22, length: 480, crest: 0.2, rough: 0.3 }], undefined, { use: u, size: 768, waters: { said: [{ id: 'brook', line: [[-380, -60], [-100, 20], [60, -10], [380, 70]], width: 7, depth: 1 }] } }));
  const lands: [string, Land][] = [['patch', farm(use('patch', 'hedge'))], ['strip', farm(use('strip', 'hedge'))], ['square', farm(use('square', 'trees', [['maize', 1], ['pasture', 1]], 90))], ['terrace', farm(use('terrace', 'none', [['paddy', 4], ['plough', 1]], 26), 15, 0.8)]];
  it('have flowers in the grass and none in a hedge', () => {
    const land = farm(use('patch', 'hedge', [['meadow', 1]], 45)), flowers = all(land, 'small', 5).filter((t) => !/lil/.test(t.kind));
    let near = 0;
    for (const t of flowers) for (const b of boundsNear(land, t.x, t.z)) {
      const { far } = alongLine(b.line, t.x, t.z);
      if (b.kind === 'hedge' && far < 2) near++, expect(far, t.id).toBeGreaterThan(0.4);
    }
    expect(near).toBeGreaterThan(5);
  });
  it('are parcels with an outline each, none over another, clear of rivers and lakes', () => {
    for (const [what, land] of lands) {
      const fields = parcelsOf(land), rects = fields.map((f) => f.box);
      expect(fields.length, what).toBeGreaterThan(8), expect(new Set(fields.map((f) => f.id)).size).toBe(fields.length);
      for (const f of fields) expect(f.outline.length).toBeGreaterThan(2), expect(areaOf(f.outline), `${what} ${f.id}`).toBeGreaterThan(10);
      for (const [x, z] of spots(land, 6000)) {
        const on = fields.filter((f, i) => x > rects[i][0] && x < rects[i][2] && z > rects[i][1] && z < rects[i][3] && inside(f.outline, x, z));
        expect(on.length, `${what} at ${x} ${z}: ${on.map((f) => f.id)}`).toBeLessThanOrEqual(1);
        if (on.length) expect(waterAt(land, x, z), `${what} ${on[0].id}`).toBeNull();
        if (on.length && what !== 'terrace') expect(fieldAt(land, x, z)?.id).toBe(on[0].id);
        // (a terrace's outline is drawn with a point every two metres and more: its own edge is a little to either side)
        if (on.length && offRing(on[0].outline, x, z) < -1) expect(furrowAt(land, x, z), `${what} ${on[0].id}`).not.toBeNull();
      }
    }
  });
  it('are found the same whatever was asked before', () => {
    for (const [what, land] of lands) {
      const at = spots(land, 3000), one = at.map(([x, z]) => fieldAt(land, x, z)?.id), two = [...at].reverse().map(([x, z]) => (fieldAt(lands[0][1], z, x), fieldAt(land, x, z)?.id)).reverse();
      expect(two, what).toEqual(one), expect(one.filter(Boolean).length).toBeGreaterThan(300);
    }
  });
  it('are about as much of the good ground as was asked for, of the crops asked for', () => {
    for (const [what, land] of lands.slice(0, 3)) {
      const fields = parcelsOf(land), kept = fields.reduce((s, f) => s + areaOf(f.outline), 0) / (768 * 768);
      expect(kept, what).toBeGreaterThan(0.15), expect(kept, what).toBeLessThan(0.55);
      expect(fields.every((f) => land.model.use!.crops.some(([c]) => c === f.crop))).toBe(true);
      expect(new Set(fields.map((f) => f.crop)).size).toBeGreaterThan(1);
    }
  });
  it('have hedges with their gates open, and no wood in the corn', () => {
    const land = lands[0][1], hedge = all(land, 'under', 6).filter((t) => t.kind === 'hedgebush'), fields = parcelsOf(land);
    expect(hedge.length).toBeGreaterThan(300);
    for (const f of fields) for (const g of f.gates) expect(hedge.some((h) => (h.x - g.at[0]) ** 2 + (h.z - g.at[1]) ** 2 < 1.7 ** 2), f.id).toBe(false);
    for (const layer of ['trees', 'under', 'rocks'] as Layer[]) for (const t of all(land, layer, 6)) {
      const f = fieldAt(land, t.x, t.z) as Field | null;
      if (f) expect(offRing(f.outline, t.x, t.z), `${t.kind} in ${f.id}`).toBeGreaterThan(-1.3);
    }
  });
  it('have their crops in rows along the furrows', () => {
    const land = farm(use('patch', 'wall', [['apple', 1]], 80), 11, 0.5), trees = all(land, 'trees', 6).filter((t) => t.kind === 'apple' && fieldAt(land, t.x, t.z));
    expect(trees.length).toBeGreaterThan(100);
    // the distance from row to row is seven metres, across the way the furrows run
    for (const t of trees.slice(0, 400)) {
      const a = furrowAt(land, t.x, t.z)!, v = t.x * Math.cos(a) - t.z * Math.sin(a);
      expect(Math.abs(v / 7 - Math.round(v / 7)) * 7).toBeLessThan(0.7);
    }
    expect(all(land, 'stones', 6).filter((t) => t.kind === 'drystone').length).toBeGreaterThan(100);
  });
  it('step down a hill: each terrace lies at the level it says', () => {
    const land = lands[3][1], fields = parcelsOf(land).filter((f) => areaOf(f.outline) > 60);
    for (const f of fields) {
      // (the ground is left as it is: a step's edge is no farther from its level than its rise and what was evened out)
      for (const [x, z] of f.outline) expect(Math.abs(heightAt(land, x, z) - f.level!), f.id).toBeLessThan(4);
    }
  });
  it('are cut round what was built on them, and lie where they lay', () => {
    const land = lands[0][1], f = parcelsOf(land).reduce((a, b) => (areaOf(b.outline) > areaOf(a.outline) ? b : a)), [x0, z0, x1, z1] = f.box, mid: V2 = [(x0 + x1) / 2, (z0 + z1) / 2];
    const { land: next } = withWorks(land, [{ id: 'lane', kind: 'way', line: [[mid[0], z0 - 30], [mid[0], z1 + 30]], width: 4, skirt: 1, surface: 'track' }]), now = parcelsOf(next);
    expect(now.length).toBeGreaterThan(parcelsOf(land).length);
    for (const g of now) for (let z = z0; z < z1; z += 3) expect(inside(g.outline, mid[0], z)).toBe(false);
    expect(now.filter((g) => g.box[0] > x1 + 40 || g.box[2] < x0 - 40)).toEqual(parcelsOf(land).filter((g) => g.box[0] > x1 + 40 || g.box[2] < x0 - 40));
  });
  it('tell of the gates of their own bounds only, each half of one that a way cuts in two', () => {
    const land = lands[0][1], whole = parcelsOf(land).filter((f) => f.gates.length > 1), ways = whole.slice(0, 12).map(({ outline: o, gates: [a, b] }, i): Work => {
      // (across between two of its gates)
      const mid: V2 = [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2], d = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]), u: V2 = [(a.at[1] - b.at[1]) / d, (b.at[0] - a.at[0]) / d], far = Math.max(...o.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1])));
      return { id: `lane${i}`, kind: 'way', line: [[mid[0] - u[0] * far, mid[1] - u[1] * far], [mid[0] + u[0] * far, mid[1] + u[1] * far]], width: 3, skirt: 1, surface: 'track' };
    });
    expect(ways.length).toBeGreaterThan(5);
    let halves = 0;
    for (const way of ways) for (const f of parcelsOf(withWorks(land, [way]).land)) {
      if (f.id.includes('/')) halves++;
      for (const g of f.gates) expect(Math.abs(offRing(f.outline, ...g.at)), f.id).toBeLessThan(4);
    }
    expect(halves).toBeGreaterThan(5);
  });
  it('are none where none are asked for', () => {
    expect(parcelsOf(wood)).toEqual([]), expect(furrowAt(wood, 0, 0)).toBeNull();
  });
});
