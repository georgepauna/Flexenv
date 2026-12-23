// Every name one table takes from another is there. A word that means nothing is not an error where it stands: it is a wood without
// its oak, found by a player.
import { describe, expect, it } from 'vitest';
import { AGES, BIOMES, CULTURES, GENRES, LEAF_SHAPES, LOOKS, PLACES, plan, plantMesh, ROCKS, SPECIES, SURFACE_INFO, WEATHERS, WORLDS, type Shares } from '../src';
import { cropOf } from '../src/fields';

const ids = (list: readonly { id: string }[]): Set<string> => new Set(list.map((x) => x.id));
const species = ids(SPECIES), rocks = ids(ROCKS), surfaces = ids(SURFACE_INFO), places = ids(PLACES), biomes = ids(BIOMES), leaves = new Set<string>(LEAF_SHAPES), layer = new Map(SPECIES.map((s) => [s.id, s.layer]));
const missing = (named: Iterable<string>, there: Set<string>): string[] => [...new Set(named)].filter((x) => !there.has(x));

describe('names', () => {
  it('are each given once', () => {
    for (const [what, list] of Object.entries({ SPECIES, ROCKS, SURFACE_INFO, PLACES, BIOMES, WORLDS, LOOKS })) expect(ids(list).size, what).toBe(list.length);
    for (const s of species) expect(rocks.has(s), `${s} is a plant and a rock`).toBe(false);
  });
  it('of what grows and lies in a kind of country are there, in the layer it says', () => {
    for (const b of BIOMES) {
      const { stand: s } = b, of = (l: Shares): string[] => l.map(([id, share]) => (expect(share, `${b.id}: ${id}`).toBeGreaterThan(0), id));
      expect(missing([...of(s.trees), ...of(s.under), ...of(s.small), ...of(s.grass)], species), b.id).toEqual([]);
      expect(missing([...of(s.rocks.of), ...of(s.stones.of)], rocks), b.id).toEqual([]);
      expect(missing(of(b.floor), surfaces), b.id).toEqual([]);
      if (b.shade) expect(surfaces.has(b.shade), b.id).toBe(true);
      for (const [want, list] of [['trees', s.trees], ['under', s.under], ['small', s.small], ['grass', s.grass]] as const) for (const [id] of list) expect(layer.get(id), `${b.id}: ${id}`).toBe(want);
    }
  });
  it('of the banks a country has, and of what worlds sow and make, are there', () => {
    expect(missing(BIOMES.flatMap((b) => (b.bank ? [b.bank] : [])), biomes)).toEqual([]);
    for (const b of BIOMES) if (b.bank && b.bank !== b.id) expect(BIOMES.find((x) => x.id === b.bank)!.only, b.bank).toBe('made');
    for (const w of WORLDS) {
      expect(missing((w.patch ?? []).flatMap(([p]) => (p ? [p] : [])), biomes), w.id).toEqual([]);
      for (const [word] of w.use?.crops ?? []) {
        const c = cropOf(word);
        expect(missing([c.surface, c.thin], surfaces), `${w.id}: ${word}`).toEqual([]);
        if (c.rows) expect(layer.get(c.rows.of), `${w.id}: ${word}`).toBe(c.rows.layer);
      }
    }
  });
  it('of kinds of place and of weather that worlds take are there, and the words are the shared ones', () => {
    for (const w of WORLDS) {
      expect(missing(w.places.map(([p]) => p), places), w.id).toEqual([]);
      expect(missing(w.weather.map(([p]) => p), new Set(Object.keys(WEATHERS))), w.id).toEqual([]);
      expect(missing(w.ages, new Set(AGES)), w.id).toEqual([]);
      expect(missing(w.cultures, new Set(CULTURES)), w.id).toEqual([]);
      expect(missing(w.genres, new Set(GENRES)), w.id).toEqual([]);
    }
    expect(missing(SPECIES.flatMap((s) => s.tags), new Set([...AGES, ...CULTURES, ...GENRES])), 'tags of species').toEqual([]);
  });
  it('of surfaces and pictures in the paints of plants are there', () => {
    for (const look of [LOOKS[0], LOOKS[4]]) for (const s of SPECIES) for (const lod of [1, 2] as const) for (const p of Object.values(plantMesh(s.id, 0, { look, lod }).paints)) {
      if (p.surface) expect(surfaces.has(p.surface), `${s.id}: ${p.surface}`).toBe(true);
      if (p.picture) expect(leaves.has(p.picture), `${s.id}: ${p.picture}`).toBe(true);
    }
  });
});
describe('use', () => {
  it('is made of every plant, rock and kind of place there is, or it could as well not be there', () => {
    // (hedges and field walls, crops and vines come from fields and works, not from country)
    const grown = new Set(BIOMES.flatMap((b) => [...b.stand.trees, ...b.stand.under, ...b.stand.small, ...b.stand.grass].map(([id]) => id)));
    const lying = new Set(BIOMES.flatMap((b) => [...b.stand.rocks.of, ...b.stand.stones.of].map(([id]) => id)));
    const sown = new Set(['hedgebush', 'poplar', 'rice', ...WORLDS.flatMap((w) => (w.use?.crops ?? []).map(([c]) => cropOf(c).rows?.of ?? c))]);
    expect([...species].filter((s) => !grown.has(s) && !sown.has(s)), 'plants no country has').toEqual([]);
    expect([...rocks].filter((s) => !lying.has(s) && s !== 'drystone'), 'rocks no country has').toEqual([]);
    const gone = new Set(WORLDS.flatMap((w) => w.places.map(([p]) => p)));
    expect([...places].filter((p) => !gone.has(p)), 'places no world goes to').toEqual([]);
  });
});
describe('a request', () => {
  it('for any world, or any kind of place, gives a model whose every name is there', () => {
    for (const q of [...WORLDS.map((w) => ({ world: w.id, seed: 5 })), ...PLACES.map((p) => ({ place: p.id, seed: 5 }))]) {
      const { model } = plan(q);
      expect(places.has(model.place), JSON.stringify(q)).toBe(true);
      for (const k of model.kinds) {
        expect(biomes.has(k.biome), `${JSON.stringify(q)}: ${k.biome}`).toBe(true);
        expect(surfaces.has(k.stone), `${JSON.stringify(q)}: ${k.stone}`).toBe(true);
        expect(missing([...k.stand.trees, ...k.stand.under, ...k.stand.small, ...k.stand.grass].map(([s]) => s), species), JSON.stringify(q)).toEqual([]);
        expect(missing([...k.stand.rocks.of, ...k.stand.stones.of].map(([s]) => s), rocks), JSON.stringify(q)).toEqual([]);
      }
      expect(missing([model.state.weather], new Set(Object.keys(WEATHERS)))).toEqual([]);
      expect(JSON.parse(JSON.stringify(model))).toEqual(model);
    }
  });
});
