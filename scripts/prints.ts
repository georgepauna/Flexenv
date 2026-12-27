// Writes tests/prints.json: the fingerprint of everything that is asked for here. `npm run prints`, after a change that is meant to
// change what is made; it says how much of each kind is other than it was, which belongs in the commit.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as env from '../src';
import { doJob, type Land, type Request, type V2 } from '../src';
import { givenBy, KINDS, landOf, NOTHING, TABLES, type Case, type LandAsk, type Prints } from '../tests/support/prints';

const line = (v: unknown): string => JSON.stringify(v), key = (c: Case): string => line([c.of, c.land, c.ask]);

/** A hill, and the same with works of every kind and without some of what stands there. */
const HILL: Request = { place: 'hills', seed: 3, size: 256 };
const built = (): Request => ({
  ...HILL, gone: (['trees', 'under', 'rocks'] as const).flatMap((layer) => ((s) => Array.from({ length: Math.min(3, s.count) }, (_, i) => ({ layer, at: [s.at[i * 3], s.at[i * 3 + 2]] as V2 })))(env.strew(landOf({ request: HILL }), layer, -1, -1))), works: [
    { id: 'yard', kind: 'level', outline: [[14, 4], [30, 6], [28, 20], [12, 16]], skirt: { slope: 30 } },
    { id: 'quay', kind: 'level', outline: [[-60, -60], [-40, -60], [-40, -45], [-60, -45]], skirt: 0, wall: 'limestone' },
    { id: 'road', kind: 'way', line: [[-110, 34], [-40, 38], [30, 52], [110, 44]], width: 4, skirt: { slope: 35 }, surface: 'gravel', grade: 0.12 },
    { id: 'cellar', kind: 'pit', outline: [[50, -20], [58, -20], [58, -12], [50, -12]], depth: 2.5, water: 0.6 },
    { id: 'pond', kind: 'pool', outline: [[-30, -10], [-12, -14], [-8, 2], [-26, 6]], depth: 1.4, edge: 1.5 },
    { id: 'ditch', kind: 'channel', line: [[40, -90], [70, -70], [100, -72]], width: 2, depth: 1, sides: 1, water: 0.4 },
    { id: 'court', kind: 'lay', outline: [[[[60, 70], [80, 70], [80, 90], [60, 90]], [[66, 76], [66, 84], [74, 84], [74, 76]]]], surface: 'cobbles', edge: 1 },
    { id: 'mound', kind: 'raise', outline: [[-90, 70], [-64, 68], [-60, 96], [-92, 94]], by: 3, skirt: 6 },
    { id: 'glade', kind: 'clear', outline: [[[[0, 80], [30, 80], [30, 110], [0, 110]]]], layers: ['trees', 'under'], margin: 1 },
    { id: 'roof', kind: 'cover', outline: [[84, 0], [96, 0], [96, 10], [84, 10]], y: 20, height: 30 },
    { id: 'stood', kind: 'put', things: [{ id: 'oak', kind: 'oak', at: [-100, -100] }, { id: 'stone', kind: 'boulder', at: [-80, -96], scale: 2, turn: 1 }] },
  ],
});
/** The same with a road across the middle of its first river, square to it: a gap for a bridge. */
function roaded(request: Request): Request {
  const { line } = landOf({ request }).rivers[0], i = line.length >> 1, [x, z] = line[i], d = [line[i + 1][0] - x, line[i + 1][1] - z], l = Math.sqrt(d[0] ** 2 + d[1] ** 2), at = (by: number): V2 => [Math.round(x - (d[1] / l) * by), Math.round(z + (d[0] / l) * by)];
  return { ...request, works: [{ id: 'road', kind: 'way', line: [at(-60), at(0), at(60)], width: 4, skirt: { slope: 35 }, surface: 'gravel' }] };
}
/** Lands as they are walked and drawn, small ones: a hill, one with works, farmed land with a road, falls, a marsh, an island, a cold country's lake of lava, another planet. */
const wholes = (): Record<string, LandAsk> => ({
  hills: { request: HILL },
  built: { request: built() },
  farmed: { request: roaded({ place: 'valley', world: 'medieval', seed: 5, size: 512 }) },
  falls: { request: { place: 'falls', seed: 5, size: 256 } },
  marsh: { request: { place: 'marsh', seed: 5, size: 256 } },
  island: { request: { place: 'island', seed: 2, size: 512 } },
  lava: { request: { place: 'hills', seed: 3, size: 256, climate: { warmth: 1, swing: 9, rain: 0.6, latitude: 60 }, waters: { of: 'lava', held: [{ at: [40, 30], radius: 40 }] } } },
  rust: { request: { place: 'craters', heavens: 'rust', seed: 5, size: 512 } },
});
/** How many points a side the coarse lands have, or somewhat more: enough for every rule of form, water and ice to have its say, in a fifth of a second. */
const COARSE = 96;
const coarse = (place: string): LandAsk => {
  const request: Request = { place, seed: 5 }, m = env.plan(request).model;
  return { request, cell: Math.max(m.grid.cell, 2 ** Math.round(Math.log2(Math.max(...m.size) / COARSE))), beyond: 'void' };
};
const EDGES = [0, 1e-300, 1e-9, 0.1, 0.5, 1, 1.5, 2, 3, 10, 100, 1e6].flatMap((v) => (v ? [v, -v] : [v]));
const ONE: [string, [number, number][]][] = [
  ['sin', [[-1000, 1000]]], ['cos', [[-1000, 1000]]], ['tan', [[-1.5, 1.5]]], ['exp', [[-700, 700]]], ['log', [[0, 1000]]], ['pow', [[0, 20], [-6, 6]]], ['atan', [[-50, 50]]], ['atan2', [[-9, 9], [-9, 9]]], ['asin', [[-1, 1]]], ['acos', [[-1, 1]]],
  ['smooth', [[0, 1], [1, 2], [-1, 3]]], ['smoother', [[0, 1], [1, 2], [-1, 3]]], ['smin', [[-2, 2], [-2, 2], [0.1, 1]]], ['smax', [[-2, 2], [-2, 2], [0.1, 1]]], ['len', [[-9, 9], [-9, 9], [-9, 9]]],
];
const NOISES: [string, unknown, number][] = [['noise2', undefined, 2], ['noise3', undefined, 3], ['fbm2', { octaves: 5 }, 2], ['fbm3', { octaves: 4, gain: 0.6 }, 3], ['ridged2', { octaves: 5, lacunarity: 2.1 }, 2], ['cells2', 0.8, 2]];
const STONES = ['granite', 'limestone', 'sandstone', 'basalt'];

/** Tiles of a level or plots by their numbers, from the middle of a land outwards, as far as its edge and one past it. */
const outward = (l: Land, side: number): [number, number][] => {
  const n = Math.round(l.model.size[0] / 2 / side) + 1;
  return Array.from({ length: 4 * n * n }, (_, k): [number, number] => [(k % (2 * n)) - n, Math.floor(k / (2 * n)) - n]).sort((a, b) => Math.max(...a.map((v) => Math.abs(v + 0.5))) - Math.max(...b.map((v) => Math.abs(v + 0.5))));
};
function ofLand(land: string, q: LandAsk): Case[] {
  const l = landOf(q), to = (of: string, ask: Case['ask']): Case => ({ of, land, ask }), half = l.model.size[0] / 2, tile = (level: number, [i, j]: readonly number[]) => ({ tile: { level, i, j } }), side = env.LATTICE * l.step, near = outward(l, side), edge = Math.round(half / side);
  // (what gives nothing is not asked for)
  const some = (many: number, asks: Case[], more = (_: never): boolean => true): Case[] => asks.filter((c) => ((v) => v && more(v as never))(doJob(l, c.of as 'water', c.ask as never))).slice(0, many), wet = (s: { here: unknown; open: unknown }): boolean => !!(s.here || s.open);
  return [
    to('land', {}), to('points', { seed: 1, count: 1500 }),
    ...[[0, 0], [-1, -1], [-2, 1]].map((t) => to('ground', tile(0, t))), to('ground', tile(1, [-1, 0])), to('ground', { ...tile(1, [0, -1]), wood: true }), to('ground', tile(env.topLevel(l), [0, 0])), to('ground', { ...tile(0, [edge, 0]), past: true }),
    ...some(2, [to('country', tile(2, [2, 0])), to('country', tile(2, [-3, 1])), to('country', { ...tile(3, [-2, -1]), past: true }), to('country', { ...tile(3, [2, 0]), past: true })]), to('rim', {}),
    ...some(3, near.map((t) => to('water', tile(1, t)))), ...some(3, near.map((t) => to('sheets', tile(0, t))), wet), ...some(1, near.map((t) => to('sheets', tile(0, t))), (s: { fall?: unknown }) => !!s.fall), ...some(1, near.map((t) => to('sheets', tile(0, t))), (s: { open: unknown }) => !!s.open), ...some(2, near.map(([i, j]) => to('sheets', tile(-1, [i * 2 + 1, j * 2]))), wet),
    // (the finest, which has blades of grass; the next, where there is water; one far out; one over the edge)
    ...[tile(env.finestOf(l), [0, 0]), tile(1, near.find((t) => env.waterFacets(l, tile(1, t).tile).index.length) ?? [0, 0]), tile(3, [-1, 0]), tile(4, [1, -1]), tile(2, [Math.ceil(half / (16 * env.facetStep(l, 2))), 0])].map((t) => to('facetland', t)), to('facetfalls', {}),
    ...env.LAYERS.flatMap((layer) => some(3, near.map(([px, pz]) => to('strew', { layer, px, pz })), (s: { count: number }) => s.count > 0)),
    ...(['trees', 'under', 'rocks', 'stones'] as const).flatMap((layer) => [[0, 0], [-1, 0], [edge * side >= 64 ? Math.round(half / 64) : 1, 0]].map(([px, pz]) => to('own', { layer, px, pz }))),
    ...(['grass', 'small'] as const).flatMap((layer) => [[0, 0, 5], [-1, 0, 14], [-1, -1, 0]].map(([px, pz, square], i) => to('tufts', { layer, px, pz, square, o: { blades: i === 1, thick: [0.6, 1, 0.25][i] } }))),
    ...[{ day: 172, hour: 12, weather: 'fair', time: 100 }, { day: 15, hour: 9, weather: 'snow', time: 5000, tide: 0.5 }, { day: 300, hour: 18, weather: 'storm', time: 77.5, flood: 0.3 }].map((state) => to('moment', { state, seed: 2, count: 400 })),
    ...[[78, 4, env.CELL], [edge * side - 20, 31, env.CELL], [-55, 40, 2.5]].map(([x, z, cell]) => to('patch', { at: [x, z], cell })),
    to('derive', {}), to('solids', { rect: [-60, -60, 60, 60] }), to('heightfield', tile(0, [-2, 1])),
    // (the longest to make, and the same rules in all)
    ...(['hills', 'built', 'farmed', 'marsh'].includes(land) ? [to('ways', { from: [-half * 0.6, -half * 0.5], to: [half * 0.55, half * 0.6] })] : []),
  ];
}
/** Everything that is asked for, in the order of `KINDS`. */
function asked(lands: Prints['lands']): Case[] {
  const out: Case[] = [], put = (of: string, ask: Case['ask']): number => out.push({ of, ask });
  ONE.forEach(([fn, within], i) => {
    put('maths', { fn, seed: i + 1, count: 4000, within });
    if (within.length === 1 && fn !== 'asin' && fn !== 'acos') put('maths', { fn, at: EDGES.filter((v) => (fn !== 'log' || v > 0) && (fn !== 'exp' || v <= 100)).map((v) => [v]) });
  });
  put('maths', { fn: 'pow', at: [[0, 0], [0, 2], [1, 1e6], [2, 0.5], [10, -3], [0.2, 1.45], [1e-9, 0.1], [9, 0.5]] }), put('maths', { fn: 'atan2', at: [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]] });
  for (const seed of [0, 1, 7, 123456789, -5]) put('rng', { seed, count: 1000 });
  put('hash', { seed: 5, names: ['', 'a', 'hills', 'rivers', 'río', 'trees/3'] }), put('hash2', { seed: 9, across: 40 });
  for (const [fn, o, many] of NOISES) for (const of of [1, 99]) put('noise', { fn, of, ...(o === undefined ? {} : { o }), seed: 3, count: 3000, within: Array.from({ length: many }, () => [-300, 300]) });
  for (const name of Object.keys(TABLES)) put('table', { name });
  for (const p of env.PLACES) for (const seed of [1, 5]) put('plan', { place: p.id, seed });
  for (const w of env.WORLDS) put('plan', { world: w.id, seed: 2 });
  for (const place of ['hills', 'jungle', 'dunes', 'icefield']) put('weather', { request: { place, seed: 1 }, days: 120, every: 3 });
  Object.keys(env.WEATHERS).forEach((weather, i) => put('now', { request: { place: 'coast', seed: 1 }, state: { day: (i * 53) % 365, hour: (i * 7) % 24, weather, time: i * 41 } }));
  Object.keys(env.HEAVENS).forEach((heavens, i) => put('now', { request: { place: 'craters', heavens, seed: 1 }, state: { day: i * 30, hour: 8 + (i % 3) * 5, weather: 'clear', time: 0 } }));
  put('clouds', {});
  Object.keys(env.HEAVENS).forEach((heavens, i) => [3, 7.2, 13, 19.5].forEach((hour, k) => put('sky', { request: { place: ['coast', 'craters', 'moor'][(i + k) % 3], heavens, seed: 1 }, state: { day: i * 41 + k * 90, hour, weather: Object.keys(env.WEATHERS)[(i * 5 + k * 3) % Object.keys(env.WEATHERS).length], time: k * 900 }, ...(k % 2 ? { goes: 37.5 } : {}) })));
  Object.keys(env.WEATHERS).forEach((weather, i) => env.WEATHERS[weather].falls !== 'none' && put('fall', { request: { place: ['coast', 'moor', 'dunes'][i % 3], seed: 1 }, state: { day: i * 41, hour: 9, weather, time: 100 + i * 7777.7, ...(i % 2 ? { drift: [i * 321.5, -70], run: 9000 + i } : {}) }, looks: ['real', 'painted', 'toon', 'ink'], asks: [
    { at: [12, 30, -900], calls: 250 }, { at: [-3000.25, 4, 77], calls: 4000 }, { at: [5, -2, 6], calls: 1200, under: [0.02, 0.1, 0.12] }, { at: [0, 10, 0], calls: 1200, flat: { box: 90.5, at: [3, 40, 5], large: 2.5 } }] }));
  for (const [land, q] of Object.entries(lands)) out.push(...(q.cell ? [{ of: 'land', land, ask: {} }] : ofLand(land, q)));
  env.SPECIES.forEach(({ id: species }, i) => {
    put('plantOf', { species });
    for (const lod of [0, 1, 2]) put('plant', { species, variant: (i + lod) % env.VARIANTS, lod, look: 'natural' });
    for (const look of ['painted', 'toon', 'lowpoly']) put('plant', { species, variant: (i + 3) % env.VARIANTS, lod: 1, look });
    for (const look of ['toon', 'lowpoly']) put('plant', { species, variant: (i + 4) % env.VARIANTS, lod: 0, look });
    for (const lod of [0, 1, 2]) put('plant', { species, variant: (i + lod + 1) % env.VARIANTS, lod, look: 'faceted' });
    for (const lod of [i % 3, 3]) put('facets', { of: 'plant', id: species, variant: (i + 1) % env.VARIANTS, lod, look: 'faceted' });
    // (what throws the shadow of a tree whose boughs are seen)
    if (i % 4 === 0) for (const lod of [1, 2]) put('facets', { of: 'plant', id: species, variant: (i + 1) % env.VARIANTS, lod, look: 'faceted', shade: true });
    if (i % 10 === 0) for (const look of ['real', 'ink']) put('plant', { species, variant: 1, lod: 0, look });
  });
  env.ROCKS.forEach(({ id: form, of }, i) => {
    const stone = of ?? STONES[i % STONES.length];
    put('rockOf', { form });
    for (const lod of [0, 1, 2]) put('rock', { form, variant: (i + lod) % env.ROCK_VARIANTS, stone, lod, look: 'natural' });
    for (const lod of [i % 3, 3]) put('facets', { of: 'rock', id: form, variant: i % env.ROCK_VARIANTS, stone, lod, look: 'faceted' });
    for (const look of ['real', 'ink', 'toon', 'lowpoly', 'faceted']) put('rock', { form, variant: (i + 3) % env.ROCK_VARIANTS, stone, lod: 1, look });
  });
  put('facets', { of: 'sky' }), put('facets', { of: 'sky', shut: true });
  for (const side of [64, 256]) put('facets', { of: 'cloth', side });
  env.ORES.forEach(({ id: ore, in: stones }, i) => ['boulder', 'crag', 'outcrop', 'tor'].forEach((form, k) => {
    const q = { form, stone: stones[k % stones.length][0], ore };
    for (const lod of [0, 1, 2]) put('rock', { ...q, variant: (i + k + lod) % env.ROCK_VARIANTS, lod, look: 'natural' });
    for (const [n, look] of ['real', 'ink', 'toon', 'lowpoly'].entries()) put('rock', { ...q, variant: (i + k + n) % env.ROCK_VARIANTS, lod: n % 2, look });
  }));
  const fine: env.Fineness[] = [[0, 18, 70, 500, 18, 0.25, 250], [25, 70, 200, 1600, 45, 0.6, 1200], [80, 200, 520, 5000, 110, 1, 4000]].map(([a, b, c, far, grass, thick, calls]) => ({ plants: [a, b, c], far, grass, thick, calls }));
  for (const { layer, id: kind } of [...env.SPECIES, ...env.ROCKS]) put('things', { layer, kind, fine });
  put('coats', { kinds: ['matte', 'leaf', 'glass', 'ice', 'water', 'glow', 'metal', 'ground'], pictures: [null, 'grass', 'round'], turns: Array.from({ length: 16 }, (_, b) => [0, 1, 2, 3].map((i) => (b & (1 << i) ? '#ffffff' : null))), years: Array.from({ length: 33 }, (_, k) => k / 8) });
  for (const id of env.SURFACE_IDS) put('surface', { id, size: 64, style: 'real' }), ['painted', 'ink', 'flat'].forEach((style) => put('surface', { id, size: 32, style }));
  for (const shape of env.LEAF_SHAPES) for (const style of ['real', 'painted', 'ink', 'flat']) put('leaf', { shape, size: 64, style });
  // (a tile may be chosen for two reasons)
  return [...new Map(out.map((c) => [key(c), c])).values()].sort((a, b) => KINDS.indexOf(a.of) - KINDS.indexOf(b.of));
}

const file = 'tests/prints.json', lands: Prints['lands'] = { ...wholes(), ...Object.fromEntries(env.PLACES.map((p) => [`${p.id}, coarse`, coarse(p.id)])) }, cases = asked(lands).map((c) => ({ ...c, gives: givenBy(c, lands) }));
const was = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Prints) : { lands: {}, cases: [] }, had = new Map(was.cases.map((c) => [key(c), line(c.gives)]));
writeFileSync(file, `{"lands": {\n${Object.entries(lands).map(([k, v]) => `${line(k)}: ${line(v)}`).join(',\n')}\n},\n"cases": [\n${cases.map(line).join(',\n')}\n]}\n`);
for (const of of KINDS) {
  const now = cases.filter((c) => c.of === of), other = now.filter((c) => had.has(key(c)) && had.get(key(c)) !== line(c.gives)).length, fresh = now.filter((c) => !had.has(key(c))).length;
  console.log(`${of.padEnd(12)}${String(now.length).padStart(5)}${other ? `, ${other} other than before` : ''}${fresh ? `, ${fresh} new` : ''}`);
  // (a field that is nothing in every case holds nothing)
  const fields = new Set(now.flatMap((c) => (typeof c.gives === 'string' ? [''] : Object.keys(c.gives))));
  for (const f of fields) if (now.every((c) => NOTHING.has(typeof c.gives === 'string' ? c.gives : (c.gives[f] ?? [...NOTHING][0])))) console.error(`${of} ${f}: nothing in any case`), (process.exitCode = 1);
}
