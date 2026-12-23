// What lies on the ground: shares that make a whole, rock where it is steep, a way as wide as it is, whatever the lattice.
import { describe, expect, it } from 'vitest';
import { BIOMES, coverAt, groundAt, heightAt, normalAt, now, ROCKS, plan, shape, SPECIES, stateOf, SURFACE_AT, SURFACE_IDS, SURFACE_INFO, waterAt, withWorks, type Cover, type Land, type Work } from '../src';
import { countriesAt, groveAt, lieOf, shutAt } from '../src/scatter/lie';
import { looseOf, uncoloured } from '../src/surface/ids';
import { landOf } from './support/lands';
import { modelOf, spots } from './support/cover';

/** How much of a cover is of these surfaces, loose stone whatever its colour. */
const of = (c: Cover, ...ids: string[]): number => [...c].reduce((s, [id, v]) => s + (ids.includes(uncoloured(SURFACE_IDS[id])) ? v : 0), 0);
const name = (c: Cover): string[] => c.ids.map((id) => SURFACE_IDS[id]);
const hills = landOf({ place: 'hills', seed: 3, size: 512 }), island = landOf({ place: 'island', seed: 3, size: 1024, climate: { warmth: 12, rain: 0.6 } });

describe('kinds of country', () => {
  it('name only surfaces, species and rocks there are', () => {
    const grown = new Set(SPECIES.map((s) => s.id)), rocks = new Map(ROCKS.map((r) => [r.id, r.layer])), lies = new Set(SURFACE_INFO.filter((s) => s.on === 'ground').map((s) => s.id));
    const bad = BIOMES.flatMap((b) => [
      ...b.floor.filter(([id]) => !lies.has(id)).map(([id]) => `${b.id}: ground "${id}"`), ...(b.shade && !lies.has(b.shade) ? [`${b.id}: ground "${b.shade}"`] : []),
      ...[...b.stand.trees, ...b.stand.under, ...b.stand.small, ...b.stand.grass].filter(([id]) => !grown.has(id)).map(([id]) => `${b.id}: plant "${id}"`),
      ...b.stand.rocks.of.filter(([id]) => rocks.get(id) !== 'rocks').map(([id]) => `${b.id}: rock "${id}"`), ...b.stand.stones.of.filter(([id]) => rocks.get(id) !== 'stones').map(([id]) => `${b.id}: stone "${id}"`),
    ]);
    expect(bad).toEqual([]);
    expect(new Set(BIOMES.map((b) => b.id)).size).toBe(BIOMES.length);
  });
  it('put each plant in the layer its list is for', () => {
    const layer = new Map(SPECIES.map((s) => [s.id, s.layer]));
    const bad = BIOMES.flatMap((b) => (['trees', 'under', 'small', 'grass'] as const).flatMap((l) => b.stand[l].filter(([id]) => layer.get(id) !== l).map(([id]) => `${b.id}: "${id}" is of ${layer.get(id)} and stands in ${l}`)));
    expect(bad).toEqual([]);
  });
  it('have shares between nothing and all', () => {
    for (const { stand: s, id } of BIOMES) for (const v of [s.close, s.thick, s.sward, s.rocks.share, s.stones.share]) expect(v >= 0 && v <= 1, id).toBe(true);
  });
});

describe('the cover of a place', () => {
  it('adds up to one, of four surfaces at the most, the greatest first', () => {
    for (const land of [hills, island]) for (const [x, z] of spots(land, 1000)) for (const wide of [0.5, 8]) {
      const c = coverAt(land, x, z, { wide }), pairs = [...c];
      expect(c.size).toBeGreaterThan(0), expect(c.size).toBeLessThanOrEqual(4);
      expect(pairs.reduce((s, [, v]) => s + v, 0)).toBeCloseTo(1, 6);
      pairs.forEach(([id, v], i) => (expect(c.get(id)).toBe(v), expect(v).toBeGreaterThan(0), i && expect(v).toBeLessThanOrEqual(pairs[i - 1][1])));
    }
  });
  it('is the same whoever asks first', () => {
    const at = spots(hills, 400), one = at.map(([x, z]) => JSON.stringify([...coverAt(hills, x, z)])), fresh = shape(hills.model);
    const two = [...at].reverse().map(([x, z]) => JSON.stringify([...coverAt(fresh, x, z)])).reverse();
    expect(two).toEqual(one);
  });
  it('does not mind being told the height it would have asked for', () => {
    for (const [x, z] of spots(island, 400)) expect([...coverAt(island, x, z, { y: heightAt(island, x, z) })]).toEqual([...coverAt(island, x, z)]);
  });
  it('is rock where earth will not lie, and not where it does', () => {
    const land = shape(modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'peak', at: [0, 0], radius: 190, height: 130, shape: 'mesa', rough: 0.5 }]));
    let steep = 0, flat = 0, bare = 0, turf = 0;
    for (const [x, z] of spots(land, 9000)) {
      const up = normalAt(land, x, z, 8)[1], rock = of(coverAt(land, x, z), land.model.kinds[0].stone);
      if (up < 0.58) steep++, (bare += rock);
      if (up > 0.985) flat++, (turf += rock);
    }
    expect(steep).toBeGreaterThan(50), expect(flat).toBeGreaterThan(50);
    expect(bare / steep).toBeGreaterThan(0.6), expect(turf / flat).toBeLessThan(0.02);
  });
  it('has leaves under a shut wood and more grass in its glades', () => {
    const land = shape(modelOf({ warmth: 9, rain: 0.62 }, undefined, { biomes: ['woodland'] })), l = lieOf(land), shut = [0, 0, 0], open = [0, 0, 0];
    for (const [x, z] of spots(land, 5000)) {
      const s = shutAt(l.countries[countriesAt(l, x, z).at[0]], groveAt(l, x, z)), into = s > 0.95 ? shut : s < 0.05 ? open : null, c = coverAt(land, x, z);
      if (into && !waterAt(land, x, z)) into[0]++, (into[1] += of(c, 'litter')), (into[2] += of(c, 'grass'));
    }
    expect(shut[1] / shut[0]).toBeGreaterThan(open[1] / open[0] + 0.15), expect(open[2] / open[0]).toBeGreaterThan(shut[2] / shut[0] + 0.15);
  });
  it('has no turf at the bottom of the sea, and sand or stones at its edge', () => {
    let under = 0, edge = 0;
    for (const [x, z] of spots(island, 6000)) {
      const y = heightAt(island, x, z), c = coverAt(island, x, z);
      if (y < -1) under++, expect(of(c, 'grass', 'litter', 'meadow', 'heath'), `${x} ${z}`).toBeLessThan(0.05);
      if (y > 0.05 && y < 0.5) edge++, expect(of(c, 'sand', 'wetsand', 'pebbles', 'coral', island.model.kinds[0].stone), name(c).join()).toBeGreaterThan(0.5);
    }
    expect(under).toBeGreaterThan(500), expect(edge).toBeGreaterThan(20);
  });
  it('has snow in winter where it is cold, and none in July', () => {
    const land = landOf({ place: 'hills', seed: 4, size: 256, climate: { warmth: -2, swing: 14, rain: 0.6, latitude: 60 } }), at = (day: number): number => spots(land, 300).reduce((s, [x, z]) => s + (waterAt(land, x, z) ? 0 : of(coverAt(land, x, z, { now: now(land.model, stateOf(land.model, { day, hour: 12, weather: 'clear' })) }), 'snow')), 0) / 300;
    expect(at(40)).toBeGreaterThan(0.5), expect(at(200)).toBeLessThan(0.1);
  });
  it('has loose stone of the rock it broke from, and none on the flanks of a dune', () => {
    const colours = (stone: string): Set<string> => {
      const land = landOf({ place: 'hills', seed: 5, size: 384, params: { relief: 90 }, climate: { warmth: 18, rain: 0.1, swing: 11, latitude: 32 }, country: { stone } });
      return new Set(spots(land, 1000).flatMap(([x, z]) => name(coverAt(land, x, z))).filter((id) => ['gravel', 'scree', 'pebbles'].includes(uncoloured(id))));
    };
    for (const stone of ['redrock', 'basalt']) {
      const has = colours(stone);
      expect(has.size, stone).toBeGreaterThan(0);
      for (const id of has) expect(looseOf(uncoloured(id) as 'gravel', stone), stone).toBe(id);
    }
    const dunes = landOf({ place: 'dunes', seed: 2, size: 1024 });
    let flank = 0, onIt = 0, flat = 0, inIt = 0;
    for (const [x, z] of spots(dunes, 2500)) {
      const up = normalAt(dunes, x, z, 8)[1], stones = of(coverAt(dunes, x, z), 'gravel');
      if (up < 0.985) flank++, (onIt += stones);
      else flat++, (inIt += stones);
    }
    expect(flank).toBeGreaterThan(150), expect(onIt / flank).toBeLessThan(0.02), expect(inIt / flat).toBeGreaterThan(0.05);
  });
  it('has no snow on what lava keeps warm', () => {
    const { model } = plan({ place: 'hills', seed: 3, size: 512, climate: { warmth: 1, swing: 9, rain: 0.6, latitude: 60 }, waters: { of: 'lava', held: [{ at: [60, 40], radius: 60 }] } }), land = shape(model), at = now(model, stateOf(model, { day: 30, hour: 12, weather: 'clear' })), w = land.lakes[0].level;
    let by = 0, off = 0, white = 0;
    for (const [x, z] of spots(land, 6000)) {
      const y = groundAt(land, x, z), d = Math.hypot(x - 60, z - 40), snow = of(coverAt(land, x, z, { now: at }), 'snow', 'firn');
      if (d < 80 && y > w && y < w + 0.8) by++, expect(snow, `${x} ${z}`).toBeLessThan(0.05);
      if (y > w + 15) off++, (white += snow);
    }
    expect(by).toBeGreaterThan(5), expect(off).toBeGreaterThan(100), expect(white / off).toBeGreaterThan(0.5);
  });
  it('is quick', () => {
    const at = spots(hills, 20000), t = process.cpuUsage();
    let s = 0;
    for (const [x, z] of at) s += coverAt(hills, x, z, { wide: 1 }).size;
    const { user } = process.cpuUsage(t);
    expect(s).toBeGreaterThan(0), expect(user / at.length).toBeLessThan(25);
  });
});

describe('works on the ground', () => {
  const lay = (land: Land, ...works: Work[]): Land => withWorks(land, works).land;
  it('a way is as wide as it is however coarsely it is asked about', () => {
    const base = shape(modelOf({ warmth: 9, rain: 0.4 }, [{ kind: 'base', height: 30 }], { biomes: ['grassland'] })), land = lay(base, { id: 'road', kind: 'way', line: [[-100, 0], [100, 0]], width: 3, skirt: 1, surface: 'asphalt' });
    for (const wide of [0.5, 1, 2, 4, 8]) for (const shift of [0, 0.31, 0.77]) {
      let across = 0;
      for (let z = -24 + shift * wide; z < 24; z += wide) across += of(coverAt(land, 11, z, { wide }), 'asphalt') * wide;
      expect(across, `at ${wide} m`).toBeGreaterThan(2.6), expect(across, `at ${wide} m`).toBeLessThan(3.4);
    }
  });
  it('a way lays nothing over the water that a bridge is to carry it across', () => {
    const base = shape(modelOf({ warmth: 9, rain: 0.4 }, [{ kind: 'base', height: 30, tilt: [0, 0.004] }], { biomes: ['grassland'] }, { waters: { rivers: 0, said: [{ id: 'brook', line: [[0, -260], [6, 0], [0, 260]], width: 14, depth: 1.4 }] } })), land = lay(base, { id: 'road', kind: 'way', line: [[-120, 8], [120, 8]], width: 5, skirt: 2, surface: 'cobbles', over: 'gap' }), [q] = land.laid[0].crossings!;
    expect(land.laid[0].gaps?.length).toBe(1);
    expect(of(coverAt(land, q.at[0], q.at[1]), 'cobbles')).toBe(0);
    for (const x of [-60, 60]) expect(of(coverAt(land, x, 8), 'cobbles')).toBeGreaterThan(0.9);
  });
  it('a way of many bends is not laid twice where its stretches meet', () => {
    const line: [number, number][] = Array.from({ length: 60 }, (_, i) => [i * 3 - 90, (i % 7) * 0.4]), base = shape(modelOf({ warmth: 9, rain: 0.4 }, [{ kind: 'base', height: 30 }], { biomes: ['grassland'] })), land = lay(base, { id: 'road', kind: 'way', line, width: 3, skirt: 1, surface: 'asphalt' });
    for (let x = -80; x < 80; x += 1.7) for (const wide of [4, 8]) expect(of(coverAt(land, x, 1, { wide }), 'asphalt')).toBeLessThanOrEqual(3 / wide + 0.02);
  });
  it('a surface laid covers its outline, crisp or faded', () => {
    const ring: [number, number][] = [[-20, -20], [20, -20], [20, 20], [-20, 20]], land = lay(hills, { id: 'yard', kind: 'lay', outline: [[ring]], surface: 'paving' }), soft = lay(hills, { id: 'yard', kind: 'lay', outline: [[ring]], surface: 'ash', edge: 8 });
    expect(of(coverAt(land, 0, 0), 'paving')).toBe(1), expect(of(coverAt(land, 19.4, 3), 'paving')).toBeGreaterThan(0.99), expect(of(coverAt(land, 20.6, 3), 'paving')).toBe(0);
    expect(of(coverAt(soft, 0, 0), 'ash')).toBe(1), expect(of(coverAt(soft, 16, 0), 'ash')).toBeGreaterThan(0.2), expect(of(coverAt(soft, 16, 0), 'ash')).toBeLessThan(0.8);
  });
});
