// A request becomes a model, or is refused with everything that is wrong with it at once. What comes out of a file or off the
// net ends in one or the other, and never in a land of NaN.
import { describe, expect, it } from 'vitest';
import { heightAt, plan, PlanError, PLACES, shape, waterAt, WORLDS, type Constraint, type Land, type Model, type Request } from '../src';
import { placeOf, placesFor } from '../src/catalogue/places';
import { endsOf } from '../src/plan';
import { stream } from '../src/rng';

/** What is said against a request. */
const against = (r: unknown): string[] => {
  try {
    plan(r as Request);
  } catch (e) {
    if (e instanceof PlanError) return e.conflicts;
    throw e;
  }
  return [];
};
/** The path of the first thing in a value that no model may hold. */
function odd(v: unknown, at = ''): string | null {
  if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? null : `${at} is ${v}`;
  if (v === undefined) return `${at} is undefined`;
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    const o = odd(x, `${at}.${k}`);
    if (o) return o;
  }
  return null;
}
const box = (x: number, z: number, r: number): [number, number][] => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];

describe('a plan', () => {
  it('is made in every world, in a place that is at home there and in its weather', () => {
    for (const w of WORLDS) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { model, report } = plan({ world: w.id, seed });
      expect(w.places.map(([p]) => p), w.id).toContain(model.place);
      expect(odd(model), `${w.id} ${seed}`).toBeNull();
      expect(model.kinds.length, `${w.id} ${seed} ${model.place}`).toBeGreaterThan(0);
      expect(model.world).toBe(w.id);
      expect(report.chose.place).toBe(model.place);
      const p = PLACES.find((q) => q.id === model.place)!;
      for (const k of ['warmth', 'swing', 'rain', 'latitude'] as const) {
        // the world's own, or where the place must have another, the place's
        const own = w.climate[k], held = p.climate?.[k] ?? own, both = [Math.max(own[0], held[0]), Math.min(own[1], held[1])], [a, b] = both[0] <= both[1] ? both : held;
        expect(model.climate[k] >= a - 0.01 && model.climate[k] <= b + 0.01, `${w.id} ${model.place} ${k} ${model.climate[k]}`).toBe(true);
      }
    }
  });
  it('is made of every place at the least, the usual and the most of it, square or not', () => {
    for (const p of PLACES) for (const size of [p.size.least, p.size.usual, p.size.most, [p.size.least, p.size.usual], [p.size.most, p.size.least]] as Request['size'][]) for (const seed of [1, 2, 3]) {
      const { model } = plan({ place: p.id, size, seed });
      expect(odd(model), `${p.id} ${size}`).toBeNull();
      expect(model.size).toEqual(Array.isArray(size) ? size : [size, size]);
      // (a model is read by people, and sent about)
      expect(JSON.stringify(model.forms).length, `${p.id} ${size}`).toBeLessThan(60000);
      for (const f of model.forms) if ('height' in f && f.kind !== 'base' && f.kind !== 'shelf') expect(f.height, `${p.id} ${size}: ${f.kind}`).toBeGreaterThan(0);
    }
  });
  it('is the same every time, and the same after it was written down', () => {
    for (const p of PLACES) {
      const a = plan({ place: p.id, seed: 7 }).model, b = plan({ place: p.id, seed: 7 }).model;
      expect(b).toEqual(a);
      expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    }
    expect(plan({ world: 'norse', seed: 9 })).toEqual(plan({ world: 'norse', seed: 9 }));
  });
  it('differs by the seed in how it is laid out, not only in where', () => {
    for (const p of PLACES) {
      const words = Object.entries(p.params).filter(([, d]) => d.of), drawn = Array.from({ length: 24 }, (_, i) => plan({ place: p.id, seed: i + 1 }).report.chose);
      for (const [name, d] of words) expect(new Set(drawn.map((c) => c[name])).size, `${p.id} ${name}`).toBe(new Set(d.of).size);
      expect(new Set(Array.from({ length: 10 }, (_, i) => JSON.stringify(plan({ place: p.id, seed: i + 1 }).model.forms))).size, p.id).toBe(10);
    }
  });
  it('takes no time', () => {
    const times = PLACES.flatMap((p) => [1, 2, 3].map((seed) => {
      const t = performance.now();
      plan({ place: p.id, seed });
      return performance.now() - t;
    })).sort((a, b) => a - b);
    expect(times[times.length >> 1]).toBeLessThan(25);
  });
  it('without a place or a world is of the present day', () => {
    const at = new Set(placesFor('modern').map(([p]) => p.id));
    for (let seed = 1; seed < 12; seed++) expect(at.has(plan({ seed }).model.place)).toBe(true);
    expect(plan({}).model.world).toBeUndefined();
  });
  it('is drawn from the places of a world that can be so large', () => {
    for (let seed = 1; seed < 12; seed++) {
      const { model } = plan({ world: 'norse', size: 1024, seed }), p = PLACES.find((q) => q.id === model.place)!;
      expect(p.size.least).toBeLessThanOrEqual(1024);
    }
    expect(against({ world: 'caravan', size: 60000 })[0]).toContain('dunes');
  });
});

describe('a parameter', () => {
  const far: Request = { place: 'canyon', seed: 4 };
  it('is kept where it is a value, drawn within where it is a range, and leaves the others as they were', () => {
    const free = plan(far).report.chose, set = plan({ ...far, params: { deep: 300 } }).report.chose, within = plan({ ...far, params: { deep: [300, 310] } }).report.chose;
    expect(set).toEqual({ ...free, deep: 300 });
    expect(within.deep).toBeGreaterThanOrEqual(300);
    expect(within.deep).toBeLessThanOrEqual(310);
    expect({ ...within, deep: 0 }).toEqual({ ...free, deep: 0 });
  });
  it('lies in its own range where nobody says', () => {
    for (const p of PLACES) for (const seed of [1, 2, 3, 4]) {
      const { chose } = plan({ place: p.id, seed }).report;
      for (const [name, d] of Object.entries(p.params)) {
        if (d.range) expect((chose[name] as number) >= d.range[0] - 0.01 && (chose[name] as number) <= d.range[1] + 0.01, `${p.id} ${name} ${chose[name]}`).toBe(true);
        else expect(d.of ? d.of.includes(chose[name] as string) : typeof chose[name] === 'boolean', `${p.id} ${name}`).toBe(true);
      }
    }
  });
  it('is said in a sentence with what it is measured in', () => {
    for (const p of PLACES) {
      const all = Object.entries(p.params);
      expect(all.length, p.id).toBeGreaterThanOrEqual(2);
      expect(all.length, p.id).toBeLessThanOrEqual(6);
      for (const [name, d] of all) {
        expect(Number(!!d.range) + Number(!!d.of) + Number(d.chance !== undefined), `${p.id} ${name}`).toBe(1);
        if (d.range) expect(d.says, `${p.id} ${name}`).toMatch(/metres|Metres|how many|How many|0 to 1|0 straight|0 \(none\)/);
        if (d.of) for (const w of d.of) expect(d.says + p.params[name].of!.join(), `${p.id} ${name}`).toContain(w);
      }
    }
  });
  it('may be at either end of what it can be at every size, and no farther', () => {
    for (const p of PLACES) for (const size of [p.size.least, p.size.usual, p.size.most]) for (const end of [0, 1]) {
      const params = Object.fromEntries(Object.entries(p.params).map(([name, d]) => [name, d.range ? endsOf(p, name, size)!.may[end] : d.of ? d.of[end ? d.of.length - 1 : 0] : !!end]));
      expect(odd(plan({ place: p.id, seed: 3, size, params }).model), `${p.id} ${size} ${end}`).toBeNull();
      for (const [name, d] of Object.entries(p.params)) if (d.range) {
        const { drawn, may } = endsOf(p, name, size)!, past = may[end] + (end ? 1 : -1) * Math.max(0.02, Math.abs(may[end]) * 0.02);
        expect(may[0] - 0.01 <= drawn[0] && drawn[0] <= drawn[1] && drawn[1] <= may[1] + 0.01, `${p.id} ${name}`).toBe(true);
        expect(against({ place: p.id, size, params: { [name]: past } }).some((s) => s.includes(name)), `${p.id} ${name} ${past}`).toBe(true);
      }
    }
    expect(endsOf('fjord', 'walls', 1024)).toEqual(endsOf(placeOf('fjord'), 'walls', 1024)), expect(() => endsOf('fjörd', 'walls', 1024)).toThrow(/no place "fjörd"/);
    expect(endsOf(PLACES[0], 'nothing', 512)).toBeNull(), expect(endsOf(PLACES[0], 'toString', 512)).toBeNull();
  });
  it('is of metres where its sentence says so', () => {
    for (const p of PLACES) for (const [name, d] of Object.entries(p.params)) expect(d.unit === 'm', `${p.id} ${name}`).toBe(!!d.range && /metres/i.test(d.says));
  });
});

describe('a refusal', () => {
  it('names everything that is wrong at once', () => {
    const said = against({ place: 'fjord', seed: 1.5, size: 64, params: { walls: 99999, wide: 'very', arm: 3, depht: 2 }, waters: { rivers: 7, tint: 'blue' }, look: 'nice', state: { hour: 30, weather: 'frogs' }, zones: [{ id: 'a', outline: [[0, 0]] }], constraints: [{ place: 'peak', at: [99999, 0] }] });
    for (const word of ['walls', 'wide', 'arm', 'depht', 'rivers', 'tint', 'nice', 'hour', 'frogs', 'zones[0]', '64', 'seed', 'peak']) expect(said.some((s) => s.includes(word)), word).toBe(true);
    expect(said.length).toBeGreaterThanOrEqual(13);
    expect(() => plan({ place: 'fjordd' })).toThrow(PlanError);
    expect(() => plan({ place: 'fjordd' })).toThrow(/fjord/);
  });
  it('is what a road to the end of the world meets, and one that goes out over the edge does not', () => {
    const road = (x: number): Request => ({ place: 'hills', size: 256, works: [{ id: 'road', kind: 'way', line: [[0, 0], [x, 0]], width: 4, skirt: 2, surface: 'gravel' }] });
    expect(against(road(200))).toEqual([]);
    expect(against(road(9999))).toEqual([expect.stringMatching(/`works\[0\]\.line` goes to \[9999,0\], more than 512 m outside the place/)]);
  });
  it('is all that comes of nonsense', () => {
    const junk = [null, undefined, NaN, Infinity, -1, 0, 1e300, '', 'x', '__proto__', 'constructor', true, [], {}, [[]], [NaN, 1], { id: 1 }, [null], -0, '5'];
    for (const j of junk) if (j !== undefined && !(j && typeof j === 'object' && !Array.isArray(j) && !Object.keys(j).length)) expect(against(j).length, String(j)).toBeGreaterThan(0);
    const good: Request = {
      place: 'coast', world: 'sail', tags: ['sail'], seed: 3, size: [1024, 1024], params: { high: [20, 30], cliffs: 0.4 }, climate: { warmth: 10, wind: { to: [1, 0], speed: 4 } }, country: { biomes: ['grassland'], stand: { close: 0.2, trees: [['oak', 1]] }, stone: 'chalk' },
      zones: [{ id: 'snow', outline: [[0, 0], [100, 0], [0, 100]], warmth: -20, fade: 30 }], waters: { of: 'water', clear: 3, tint: '#102030', rivers: 0.4, lakes: 0.4, said: [{ id: 'brook', line: [[-100, 0], [100, 20]], width: 6, depth: 1 }], held: [{ id: 'pond', at: [60, 90], radius: 20, level: 40 }] }, beyond: 'sea', heavens: { hours: 20, bodies: [{ id: 'sun', kind: 'sun', size: 0.5, color: '#ffffff', light: 1, lag: 0 }] }, step: 1,
      use: { share: 0.4 }, works: [{ id: 'yard', kind: 'level', outline: [[0, 0], [20, 0], [20, 20]], skirt: 3 }], look: { id: 'natural' }, state: { hour: 9, weather: 'fair' },
    };
    expect(against(good)).toEqual([]);
    // every field in it, and every field of those, by turns made nonsense of
    const r = stream(1, 'junk'), paths: (string | number)[][] = [], walk = (v: unknown, at: (string | number)[]): void => {
      if (at.length) paths.push(at);
      if (v && typeof v === 'object') for (const k of Object.keys(v)) walk((v as Record<string, unknown>)[k], [...at, k]);
    };
    walk(good, []);
    let refused = 0;
    for (const path of paths) for (let n = 0; n < 5; n++) {
      const bad = structuredClone(good) as unknown as Record<string | number, unknown>;
      let at = bad;
      for (const k of path.slice(0, -1)) at = at[k] as typeof at;
      const j = r.pick(junk);
      at[path[path.length - 1]] = j;
      const what = `${path.join('.')} = ${String(j)}`;
      try {
        expect(odd(plan(bad as unknown as Request).model), what).toBeNull();
      } catch (e) {
        if (!(e instanceof PlanError)) throw new Error(`${what}: ${String(e)}`);
        expect(e.conflicts.every((c) => c.length > 10 && !/undefined is|\[object/.test(c)), `${what}: ${e.conflicts.join('; ')}`).toBe(true);
        refused++;
      }
    }
    expect(refused).toBeGreaterThan(paths.length * 2.5);
  });
});

describe('what is asked for over the place', () => {
  it('is weather, water, country, sky, fields and works of one\'s own', () => {
    const { model: m } = plan({ place: 'valley', world: 'medieval', seed: 2, climate: { warmth: -8, rain: 0.9 }, waters: { rivers: 0, lakes: 1, tint: '#102030' }, country: { biomes: ['boreal'], stone: 'basalt', stand: { close: 0.9 } }, beyond: 'ranges', use: { share: 0.7 }, state: { hour: 6 }, look: 'toon', step: 2, tags: ['fantasy'] });
    expect(m.climate).toMatchObject({ warmth: -8, rain: 0.9 });
    expect(m.waters).toMatchObject({ rivers: 0, lakes: 1, tint: '#102030' });
    expect(m.kinds.every((k) => k.biome === 'boreal' && k.stone === 'basalt' && k.stand.close === 0.9)).toBe(true);
    expect(m.beyond).toBe('ranges');
    expect(m.use!.share).toBe(0.7);
    expect(m.state.hour).toBe(6);
    expect(m.look).toEqual({ id: 'toon' });
    expect(m.grid.step).toBe(2);
    expect(m.tags).toContain('fantasy');
    expect(plan({ place: 'valley', world: 'medieval', use: false }).model.use).toBeUndefined();
  });
  it('is this river and that lake, where they are said', () => {
    const line: [number, number][] = [[-256, -90], [-60, -110], [70, -60], [256, -80]], { model: m } = plan({ place: 'river', seed: 2, size: 512, waters: { rivers: 0, lakes: 0, said: [{ line, width: 9 }], held: [{ id: 'mere', at: [40, 120], radius: 48 }] } }), land = shape(m);
    expect(m.waters.said).toEqual([{ id: 'said/1', line, width: 9, depth: 1.05 }]), expect(m.waters.held).toEqual([{ id: 'mere', at: [40, 120], radius: 48 }]);
    const [river, ...more] = land.rivers;
    expect(more).toEqual([]), expect(river.id).toBe('said/1');
    for (const [x, z] of [[-200, -96], [-60, -110], [70, -60], [200, -74]]) expect(waterAt(land, x, z)?.of, `${x} ${z}`).toBe('said/1');
    expect(waterAt(land, 40, 120)?.of).toBe('mere');
    // (the place's own river stays where only a lake is said)
    expect(plan({ place: 'river', seed: 2, waters: { held: [{ at: [0, 0], radius: 30 }] } }).model.waters.said).toEqual(plan({ place: 'river', seed: 2 }).model.waters.said);
  });
  it('is what a player took away, as the model has it', () => {
    const gone: Model['gone'] = [{ layer: 'trees', at: [12, -4] }];
    expect(plan({ place: 'hills', seed: 1, size: 256, gone }).model.gone).toEqual(gone), expect(plan({ place: 'hills', seed: 1, size: 256 }).model.gone).toEqual([]);
    expect(against({ gone: [{ layer: 'forest', at: [0, 0] }, { layer: 'trees' }, { layer: 'trees', at: [0, NaN] }] }).map((s) => s.match(/gone\[\d\]/)?.[0])).toEqual(['gone[0]', 'gone[1]', 'gone[2]']);
  });
  it('is refused where a river or a lake that is said makes no sense', () => {
    const said = against({ place: 'hills', size: 512, waters: { said: [{ line: [[0, 0]], width: 4 }, { line: [[900, 0], [990, 0]], width: 4 }, { line: [[-100, 0], [100, 0], [0, 80], [0, -80]], width: 9999, deep: 3 }], held: [{ at: [0, 0], radius: 50 }, { at: [60, 0], radius: 50 }, { at: [400, 0], radius: 9 }, { id: 'a', at: [0, 200], radius: 9 }, { id: 'a', at: [0, -200], radius: 9 }] } });
    for (const word of ['said[0].line', 'said[1]', 'crosses itself', 'said[2].width', '`deep`', 'over one another', 'held[2].at', 'held[4].id']) expect(said.some((s) => s.includes(word)), word).toBe(true);
    expect(said.length).toBe(8);
    expect(against({ place: 'hills', size: 512, constraints: [{ place: 'river', line: [[10, 0], [10, 0]] }] }).join()).toMatch(/`constraints\[0\]\.line` goes nowhere/);
    expect(against({ place: 'hills', size: 512, works: [{ id: 'a', kind: 'level', outline: [[0, 0], [5, 5], [10, 10]], skirt: 1 }] }).join()).toMatch(/`works\[0\]\.outline` has nothing inside it/);
  });
  it('has the banks of the country it has, and not those of others', () => {
    const banks = (q: Request): string[] => plan({ size: 1024, seed: 3, ...q }).model.kinds.map((k) => k.biome).filter((b) => /bank|burnside|riparian|wadi/.test(b));
    expect(banks({ place: 'moor' })).toContain('burnside'), expect(banks({ place: 'savanna' })).toContain('savannabank'), expect(banks({ place: 'savanna' })).not.toContain('burnside');
    expect(banks({ place: 'hills', climate: { warmth: 9, rain: 0.6 } })).toEqual(['riparian']);
  });
  it('has gums on dry hills of the south, and dragon trees on dry islands', () => {
    const has = (q: Request): string[] => plan({ seed: 3, ...q }).model.kinds.map((k) => k.biome), dry = { warmth: 17, rain: 0.35 };
    expect(has({ place: 'hills', climate: { ...dry, latitude: -33 } })).toContain('gumwood'), expect(has({ place: 'hills', climate: { ...dry, latitude: -33 } })).not.toContain('drywood');
    expect(has({ place: 'hills', climate: { ...dry, latitude: 38 } })).not.toContain('gumwood');
    expect(has({ place: 'island', climate: { warmth: 19, rain: 0.3, latitude: 28 } })).toContain('dragonheath'), expect(has({ place: 'island', climate: { warmth: 17, rain: 0.3, latitude: 38 } })).not.toContain('dragonheath');
  });
  it('has cactuses in the north of one continent alone', () => {
    const has = (latitude: number): string[] => plan({ place: 'hills', seed: 3, climate: { warmth: 20, rain: 0.12, latitude } }).model.kinds.map((k) => k.biome);
    expect(has(32)).toContain('semidesert'), expect(has(32)).not.toContain('thornland');
    for (const latitude of [4, -25]) expect(has(latitude)).toContain('thornland'), expect(has(latitude)).not.toContain('semidesert');
  });
  it('grows what is of the New World in no world that had not been there, and nothing dry where it rains', () => {
    const has = (world: string | undefined, rain: number, warmth: number): string[] => plan({ place: 'hills', world, seed: 3, climate: { warmth, rain, latitude: 40 } }).model.kinds.map((k) => k.biome);
    for (const world of ['medieval', 'nile', 'eastasia', 'stoneage']) for (const id of ['prairie', 'sagebrush', 'semidesert']) expect(has(world, 0.12, 18), `${world} ${id}`).not.toContain(id);
    for (const id of ['prairie', 'sagebrush', 'semidesert']) for (const world of ['americas', 'frontier', 'modern', undefined]) expect(has(world, 0.12, 18), `${world} ${id}`).toContain(id);
    expect(has('nile', 0.12, 18)).toContain('thornland'), expect(has('frontier', 0.12, 18)).not.toContain('thornland');
    for (const id of ['prairie', 'sagebrush', 'semidesert', 'coldsteppe']) expect(has(undefined, 0.5, 8), id).not.toContain(id);
    expect(has('stoneage', 0.5, 0)).toContain('coldsteppe');
  });
  it('changes a part of the place where it is a zone', () => {
    const outline = box(0, 0, 200), { model: m } = plan({ place: 'hills', seed: 2, zones: [{ id: 'burnt', outline, biomes: ['burnt'] }, { id: 'bare', outline, stand: { close: 0 } }] });
    expect(m.zones.map((z) => z.id)).toEqual(['burnt', 'bare']);
    expect(m.kinds.filter((k) => k.zone === 'burnt').map((k) => k.biome)).toEqual(['burnt']);
    // one that names no country has that of the place, changed
    expect(m.kinds.filter((k) => k.zone === 'bare').length).toBeGreaterThan(1);
    expect(m.kinds.filter((k) => k.zone === 'bare').every((k) => k.stand.close === 0)).toBe(true);
  });
  it('is another sky where the world has one, or by name', () => {
    expect(plan({ place: 'hills', world: 'medieval' }).model.heavens).toBeUndefined();
    // what nothing wore lies under no air or thin air, but where a world says otherwise
    for (const seed of [1, 2, 3]) {
      const m = plan({ place: 'craters', seed }).model;
      expect(m.heavens!.air).toBeLessThan(1);
      expect(m.waters.rivers + m.waters.lakes).toBe(0);
      // (grey dust where there is no air, red where the air is red with it)
      expect(m.kinds.map((k) => k.biome)).toEqual([m.heavens!.air ? 'redwaste' : 'barren']);
    }
    for (const place of ['craters', 'dunes']) expect(plan({ place, world: 'scifi', heavens: 'rust' }).model.kinds.map((k) => k.biome)).not.toContain('barren');
    expect(plan({ place: 'craters', world: 'medieval' }).model.heavens).toBeUndefined();
    expect(plan({ world: 'alien' }).model.heavens).toBeDefined();
    expect(plan({ place: 'hills', heavens: 'airless' }).model.heavens!.air).toBe(0);
    expect(plan({ place: 'hills', heavens: 'airless' }).model.state.weather).toBe('clear');
    expect(plan({ place: 'hills', heavens: { hours: 40 } }).model.heavens!.hours).toBe(40);
    expect(against({ place: 'hills', heavens: 'cheese' })[0]).toContain('cheese');
  });
  it('is what the worlds that are not Earth have of their own', () => {
    for (let seed = 1; seed < 6; seed++) {
      const alien = plan({ world: 'alien', seed }).model, waste = plan({ world: 'wasteland', seed }).model, far = plan({ world: 'scifi', seed }).model;
      expect(alien.kinds.some((k) => k.biome === 'otherworld')).toBe(true);
      expect(waste.kinds.some((k) => k.biome === 'deadland')).toBe(true);
      expect(far.waters.said.length + far.waters.held.length + far.waters.rivers).toBe(0);
    }
  });
});

describe('a pin', () => {
  const small: Request = { place: 'hills', seed: 3, size: 512 }, made = (constraints: Constraint[], more: Partial<Request> = {}): { land: Land; model: Model; report: ReturnType<typeof plan>['report'] } => {
    const p = plan({ ...small, ...more, constraints });
    return { land: shape({ ...p.model, grid: { ...p.model.grid, cell: 4 } }), ...p };
  };
  it('puts a summit where it is asked for, as high as it is asked for', () => {
    const { land } = made([{ place: 'peak', at: [80, -100], height: 150, radius: 190 }]);
    let best = -Infinity;
    for (let a = -40; a <= 40; a += 5) for (let b = -40; b <= 40; b += 5) best = Math.max(best, heightAt(land, 80 + a, -100 + b));
    expect(Math.abs(best - 150)).toBeLessThan(18);
  });
  it('puts water where it is asked for', () => {
    const { land } = made([{ place: 'lake', at: [-90, 60], radius: 45 }, { place: 'river', line: [[-256, -150], [0, -120], [256, -160]], width: 7 }]), w = waterAt(land, -90, 60);
    expect(w && w.level > heightAt(land, -90, 60)).toBe(true);
    const own = land.rivers.filter((r) => r.id.startsWith('pinned/river/2'));
    for (const [x, z] of [[-200, -143], [0, -120], [200, -151]]) expect(Math.min(...own.flatMap((r) => r.line.map((p) => Math.hypot(p[0] - x, p[1] - z))))).toBeLessThan(14);
  });
  it('keeps ground level and clear, and water and steep ground out of an outline', () => {
    const { land, model } = made([{ place: 'clearing', at: [60, 60], radius: 25 }, { forbid: 'water', within: box(-100, -100, 60) }, { forbid: 'trees', within: box(120, -120, 40) }]), fine = shape(model), hs = [[-20, 0], [20, 0], [0, -20], [0, 20], [0, 0]].map(([a, b]) => heightAt(fine, 60 + a, 60 + b));
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.3);
    for (let a = -55; a <= 55; a += 11) for (let b = -55; b <= 55; b += 11) {
      const w = waterAt(land, -100 + a, -100 + b);
      expect(!w || w.level <= heightAt(land, -100 + a, -100 + b)).toBe(true);
    }
    expect(model.works.filter((w) => w.kind === 'clear').length).toBe(2);
  });
  it('that cannot be is refused with why, all of them together, and before anything is made where they shut each other out', () => {
    const t = performance.now(), said = against({ ...small, constraints: [{ place: 'peak', at: [900, 0] }, { place: 'lake', at: [0, 0], radius: 40 }, { place: 'clearing', at: [20, 0], radius: 30 }, { forbid: 'water', within: box(0, 0, 60) }] });
    expect(performance.now() - t).toBeLessThan(400);
    expect(said.length).toBeGreaterThanOrEqual(3);
    expect(said.join()).toContain('outside the place');
    expect(against({ place: 'ocean', size: 512, constraints: [{ forbid: 'water', within: box(0, 0, 60) }] }).join()).toContain('the sea covers');
  });
  it('that is only wished for is told of where it does not hold', () => {
    const { report } = plan({ place: 'ocean', size: 512, constraints: [{ forbid: 'water', within: box(0, 0, 60), soft: true }] });
    expect(report.soft).toHaveLength(1);
    expect(report.soft[0].met).toBe(false);
    expect(report.soft[0].why).toBeTruthy();
    expect(report.rolled.length).toBeGreaterThan(0);
    expect(plan({ ...small, constraints: [{ place: 'lake', at: [0, 0], radius: 40, soft: true }] }).report.soft[0]).toMatchObject({ met: true });
  });
});
