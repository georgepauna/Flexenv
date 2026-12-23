// Each kind of place keeps what its name promises, in numbers, at two seeds and on a coarse raster: a fjord has the sea between
// walls, a canyon its depth, an oasis water in a desert. And each has level ground to play on that leads somewhere.
import { describe, expect, it } from 'vitest';
import { bedAt, firnLine, plan, PLACES, rockOf, shape, LAKE, NONE, SEA, type Land, type Report, type Request } from '../src';
import { faultsOf, levelOf, type Level } from '../scripts/support/level';

interface Case {
  land: Land;
  level: Level;
  chose: Report['chose'];
}
/** A place on a coarse raster, by itself unless what comes in from round it matters. */
function made(place: string, seed: number, more: Partial<Request>, points: number, round = false): Case {
  const { model, report } = plan({ place, seed, ...more }), cell = Math.max(model.grid.cell, 2 ** Math.round(Math.log2(Math.max(...model.size) / points)));
  const land = shape({ ...model, grid: { ...model.grid, cell }, ...(round ? {} : { beyond: 'void' }) });
  return { land, level: levelOf(land), chose: report.chose };
}
const points = (l: Land): number[] => Array.from({ length: l.nx * l.nz }, (_, k) => k), xz = (l: Land, k: number): [number, number] => [(k % l.nx) * l.cell - l.model.size[0] / 2, ((k / l.nx) | 0) * l.cell - l.model.size[1] / 2];
const atSea = (l: Land, k: number): boolean => l.body[k] === SEA && l.height[k] < 0, inLake = (l: Land, k: number): boolean => l.body[k] >= LAKE && l.body[k] !== NONE && l.height[k] < l.lakes[l.body[k] - LAKE].level;
const share = (l: Land, is: (l: Land, k: number) => boolean, of = points(l)): number => of.filter((k) => is(l, k)).length / Math.max(1, of.length);
const edge = (l: Land): number[] => points(l).filter((k) => k < l.nx || k >= l.nx * (l.nz - 1) || k % l.nx === 0 || k % l.nx === l.nx - 1);
const near = (l: Land, [x, z]: readonly [number, number], r: number): number[] => points(l).filter((k) => Math.hypot(xz(l, k)[0] - x, xz(l, k)[1] - z) <= r);
const top = (l: Land, of: number[]): number => of.reduce((t, k) => Math.max(t, l.height[k]), -Infinity), part = (l: Land, q: number, of = points(l)): number => of.map((k) => l.height[k]).sort((a, b) => a - b)[Math.floor(q * (of.length - 1))];
const river = (l: Land, id = 'river'): Land['rivers'] => l.rivers.filter((r) => r.id === id || r.id.startsWith(`${id}/`));
const kindsOf = (l: Land): Map<string, number> => {
  const out = new Map<string, number>();
  for (const k of l.kind) out.set(l.model.kinds[k].biome, (out.get(l.model.kinds[k].biome) ?? 0) + 1 / l.kind.length);
  return out;
};
/** Of points along a river, how high the ground stands `off` metres to both sides of it, over the water. */
const walls = (l: Land, id: string, off: number): number[] => river(l, id).flatMap((r) => r.line.flatMap(([x, z], i) => {
  if (i % 4 || Math.abs(x) > l.model.size[0] / 2 - off || Math.abs(z) > l.model.size[1] / 2 - off) return [];
  return [top(l, near(l, [x, z], off)) - r.level[i]];
}));
const slope = (l: Land, k: number): number => (k < l.nx || k >= l.nx * (l.nz - 1) ? 0 : Math.hypot(l.height[k + 1] - l.height[k - 1], l.height[k + l.nx] - l.height[k - l.nx]) / (2 * l.cell));
const middle = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1];

const PROMISES: Record<string, (c: Case) => void> = {
  hills: ({ land: l, chose }) => {
    expect(l.high - l.low).toBeGreaterThan((chose.relief as number) * 0.5);
    expect(l.high - l.low).toBeLessThan((chose.relief as number) * 2);
  },
  valley: ({ land: l, chose }) => {
    expect(river(l).length).toBeGreaterThan(0);
    expect(middle(walls(l, 'river', 600))).toBeGreaterThan((chose.walls as number) * 0.45);
  },
  plains: ({ land: l, level }) => {
    expect(level.gentle).toBeGreaterThan(0.85);
    expect(l.high - l.low).toBeLessThan(60);
  },
  steppe: ({ level }) => expect(level.gentle).toBeGreaterThan(0.85),
  downs: ({ land: l, level, chose }) => {
    expect(part(l, 0.98) - part(l, 0.1)).toBeGreaterThan((chose.scarp as number) * 0.6);
    // (chalk is dry: no more than the one brook at its foot)
    expect(l.rivers.length).toBeLessThan(5);
    expect(level.side).toBeGreaterThan(200);
  },
  moor: ({ land: l }) => expect(l.model.works.some((w) => w.kind === 'put' && w.things.some((t) => t.kind === 'tor'))).toBe(true),
  savanna: ({ level }) => expect(level.gentle).toBeGreaterThan(0.75),
  jungle: ({ land: l }) => expect([...kindsOf(l)].filter(([k]) => /jungle|monsoon|rainwood/.test(k)).reduce((s, [, v]) => s + v, 0)).toBeGreaterThan(0.4),
  meadow: ({ level }) => {
    expect(level.gentle).toBeGreaterThan(0.6);
    expect(level.side).toBeGreaterThan(60);
  },
  lakeland: ({ land: l }) => {
    expect(share(l, inLake)).toBeGreaterThan(0.06);
    expect(l.lakes.length).toBeGreaterThan(1);
  },
  river: ({ land: l, chose }) => {
    expect(Math.max(...river(l).map((r) => Math.max(...r.width)))).toBeGreaterThan((chose.width as number) * 0.8);
    expect(river(l).reduce((s, r) => s + r.line.length, 0)).toBeGreaterThan(20);
  },
  greatriver: ({ land: l, level }) => {
    expect(Math.max(...river(l).map((r) => Math.max(...r.width)))).toBeGreaterThan(80);
    expect(level.gentle).toBeGreaterThan(0.5);
  },
  delta: ({ land: l, level, chose }) => {
    expect(share(l, atSea)).toBeGreaterThan(0.12);
    expect(level.gentle).toBeGreaterThan(0.95);
    // every arm comes to the sea
    expect(l.rivers.filter((r) => /^(river|arm)/.test(r.id) && r.level[r.level.length - 1] < 1.5).length).toBeGreaterThanOrEqual(Math.min(3, chose.arms as number));
  },
  marsh: ({ land: l, level }) => {
    // (half its pools are too small for this raster)
    expect(level.wet).toBeGreaterThan(0.05);
    expect(l.high - l.low).toBeLessThan(15);
    expect(kindsOf(l).get('marsh') ?? 0).toBeGreaterThan(0.03);
  },
  oasis: ({ land: l }) => {
    expect(l.model.climate.rain).toBeLessThanOrEqual(0.12);
    expect(l.lakes.map((q) => q.id)).toEqual(['pool']);
    const kinds = kindsOf(l);
    expect(kinds.get('oasis') ?? 0).toBeGreaterThan(0.01);
    expect((kinds.get('desert') ?? 0) + (kinds.get('semidesert') ?? 0)).toBeGreaterThan(0.6);
  },
  coast: ({ land: l }) => {
    expect(share(l, atSea)).toBeGreaterThan(0.2);
    expect(share(l, atSea)).toBeLessThan(0.7);
  },
  bay: ({ land: l, chose }) => {
    expect(share(l, atSea)).toBeGreaterThan(0.2);
    // land on both sides of the water, and higher there than behind it
    expect(part(l, 0.97)).toBeGreaterThan((chose.heads as number) * 0.5);
  },
  cliffs: ({ land: l, chose }) => {
    // from the water to well up it within fifty metres, along a good part of the shore
    const n = Math.ceil(48 / l.cell), cut = points(l).filter((k) => k % l.nx < l.nx - n && k + n * l.nx < l.nx * l.nz && [k + n, k + n * l.nx].some((q) => Math.max(l.height[q], l.height[k]) > (chose.high as number) * 0.5 && (atSea(l, q) || atSea(l, k))));
    expect(cut.length).toBeGreaterThan(l.nx * 0.3);
  },
  island: ({ land: l, chose }) => {
    expect(share(l, atSea, edge(l))).toBe(1);
    expect(l.high).toBeGreaterThan((chose.peak as number) * 0.6);
    expect(l.high).toBeLessThan((chose.peak as number) * 1.35);
  },
  archipelago: ({ land: l, chose }) => {
    // land that hangs together, by the piece
    const seen = new Uint8Array(l.nx * l.nz), sizes: number[] = [];
    for (const s of points(l)) if (!atSea(l, s) && !seen[s]) {
      const all = [s];
      seen[s] = 1;
      for (const k of all) for (const q of [k - 1, k + 1, k - l.nx, k + l.nx]) if (q >= 0 && q < seen.length && !seen[q] && !atSea(l, q)) (seen[q] = 1), all.push(q);
      sizes.push(all.length);
    }
    expect(sizes.filter((n) => n > 6).length).toBeGreaterThanOrEqual((chose.islands as number) * 0.5);
    expect(share(l, atSea)).toBeGreaterThan(0.6);
  },
  atoll: ({ land: l }) => {
    expect(share(l, atSea, edge(l))).toBe(1);
    expect(share(l, atSea)).toBeGreaterThan(0.85);
    // shallow inside, deep out, low land between
    expect(part(l, 0.5, near(l, [0, 0], Math.min(...l.model.size) * 0.15))).toBeGreaterThan(-30);
    expect(part(l, 0.5, edge(l))).toBeLessThan(-60);
    expect(l.high).toBeLessThan(12);
    expect(l.high).toBeGreaterThan(1);
  },
  reef: ({ land: l, chose }) => {
    expect(part(l, 0.6)).toBeGreaterThan(-3 * (chose.deep as number));
    expect(l.low).toBeLessThan(-(chose.edge as number) * 0.7);
    expect(l.high).toBeGreaterThan(0.8);
  },
  ocean: ({ land: l, chose }) => {
    expect(share(l, atSea)).toBeGreaterThan(0.97);
    expect(l.low).toBeLessThan(-(chose.deep as number) * 0.8);
  },
  highlands: ({ land: l, chose }) => {
    expect(l.high - l.low).toBeGreaterThan((chose.high as number) * 0.6);
    expect(l.lakes.length).toBeGreaterThan(0);
  },
  range: ({ land: l, chose }) => {
    // as high as it was said to be, with ice under its tops in high summer, and gentle ground between its faces
    const foot = l.model.forms[0] as { height: number };
    expect((l.high - foot.height) / (chose.high as number)).toBeGreaterThan(0.9);
    expect((l.high - foot.height) / (chose.high as number)).toBeLessThan(1.12);
    expect(l.high).toBeGreaterThan(firnLine(l.model.climate) + 200);
    expect(share(l, (q, k) => q.height[k] > firnLine(q.model.climate))).toBeGreaterThan(0.04);
    // (so coarse a raster holds only the greatest of its glaciers)
    expect(share(l, (q, k) => q.ice[k] > 0)).toBeGreaterThan(0);
    expect(share(l, (_, k) => slope(l, k) < 0.36)).toBeGreaterThan(0.15);
    expect(share(l, (_, k) => slope(l, k) > 1)).toBeGreaterThan(0.12);
  },
  plateau: ({ land: l, level, chose }) => {
    expect(part(l, 0.95) - part(l, 0.05)).toBeGreaterThan((chose.high as number) * 0.7);
    expect(level.gentle).toBeGreaterThan(0.4);
  },
  fjord: ({ land: l, chose }) => {
    const sea = points(l).filter((k) => atSea(l, k));
    expect(sea.length / l.height.length).toBeGreaterThan(0.08);
    expect(sea.length / l.height.length).toBeLessThan(0.5);
    // open to one side, deep, and walled: most of the shore has high ground within half a kilometre
    expect(share(l, atSea, edge(l))).toBeGreaterThan(0.02);
    expect(l.low).toBeLessThan(-40);
    const shore = sea.filter((k, n) => n % 7 === 0 && xz(l, k).every((v, a) => Math.abs(v) < l.model.size[a] / 2 - 600));
    expect(middle(shore.map((k) => top(l, near(l, xz(l, k), 600))))).toBeGreaterThan((chose.walls as number) * 0.5);
    expect(river(l).length).toBeGreaterThan(0);
  },
  falls: ({ land: l, chose }) => {
    // it is the broad river that falls, and it falls all but upright
    const all = river(l).flatMap((r) => r.falls.map((f) => f.top - f.foot));
    expect(Math.max(...river(l).map((r) => r.width[0]))).toBeGreaterThan((chose.width as number) * 0.9);
    expect(Math.max(...all)).toBeGreaterThan(((chose.drop as number) / (chose.leaps as number)) * 0.4);
  },
  gorge: ({ land: l, level, chose }) => {
    expect(middle(walls(l, 'river', (chose.deep as number) * 1.3))).toBeGreaterThan((chose.deep as number) * 0.6);
    expect(level.gentle).toBeGreaterThan(0.35);
  },
  glacier: ({ land: l }) => {
    expect(share(l, (q, k) => q.ice[k] > 10)).toBeGreaterThan(0.03);
    expect(share(l, (q, k) => q.ice[k] > 10)).toBeLessThan(0.7);
  },
  icefield: ({ land: l }) => expect(share(l, (q, k) => q.ice[k] > 5 || atSea(q, k))).toBeGreaterThan(0.6),
  volcano: ({ land: l, chose }) => {
    expect(l.high - part(l, 0.05)).toBeGreaterThan((chose.high as number) * 0.88);
    expect(l.high - part(l, 0.05)).toBeLessThan((chose.high as number) * 1.25);
    // a hole in its top
    const cone = l.model.forms.find((f) => f.kind === 'peak' && f.shape === 'volcano') as { at: [number, number]; radius: number; crater: number };
    expect(top(l, near(l, cone.at, cone.radius * cone.crater * 1.8)) - part(l, 0, near(l, cone.at, cone.radius * cone.crater * 0.6))).toBeGreaterThan(15);
    expect(kindsOf(l).get('volcanic') ?? 0).toBeGreaterThan(0.02);
  },
  dunes: ({ land: l, chose }) => {
    expect(l.high - l.low).toBeGreaterThan((chose.high as number) * 0.7);
    expect(share(l, atSea) + share(l, inLake)).toBe(0);
    expect(l.rivers.length).toBe(0);
  },
  mesa: ({ land: l, level, chose }) => {
    expect(l.high - part(l, 0.5)).toBeGreaterThan((chose.high as number) * 0.85);
    expect(l.high - part(l, 0.5)).toBeLessThan((chose.high as number) * 1.25);
    expect(level.gentle).toBeGreaterThan(0.6);
  },
  canyon: ({ land: l, level, chose }) => {
    expect(middle(walls(l, 'river', 900))).toBeGreaterThan((chose.deep as number) * 0.7);
    expect(level.side).toBeGreaterThan(150);
  },
  badlands: ({ land: l, chose }) => expect(part(l, 0.97) - part(l, 0.05)).toBeGreaterThan((chose.relief as number) * 0.6),
  karst: ({ land: l, chose }) => {
    expect(l.model.kinds.some((k) => k.stone === 'limestone')).toBe(true);
    expect(l.high - l.low).toBeGreaterThan((chose.high as number) * 0.6);
  },
  craters: ({ land: l }) => {
    expect(l.rivers.length + l.lakes.length).toBe(0);
    expect(l.high - l.low).toBeGreaterThan(40);
  },
  crater: ({ land: l, chose }) => {
    const ring = (l.model.forms.find((f) => f.kind === 'range') as { line: [number, number][] }).line, at = l.model.forms.find((f) => f.kind === 'hollow') as { at: [number, number] };
    // walled nearly all round, and lower in one place
    const round = ring.map((p) => top(l, near(l, p, l.cell * 2.5))), floor = part(l, 0.4, near(l, at.at, (chose.wide as number) * 0.2));
    expect(middle(round) - floor).toBeGreaterThan((chose.wall as number) * 0.5);
  },
  spires: ({ land: l }) => expect(l.model.forms.filter((f) => f.kind === 'peak' || f.kind === 'shelf').length).toBeGreaterThan(6),
};
const span = ({ land: l }: Case): number => part(l, 0.98) - part(l, 0.02), stands = ({ land: l }: Case): number => l.high, broad = ({ land: l }: Case): number => middle(river(l).flatMap((r) => [...r.width]));
/** How much of what lies within half a kilometre of the river is its floor, no more than `over` metres above it. */
const floor = (over: number) => ({ land: l }: Case): number => middle(river(l).flatMap((r) => [...r.level].flatMap((y, i) => (i % 5 || xz(l, 0).some((v, a) => Math.abs(r.line[i][a]) > -v - 500) ? [] : [share(l, (q, k) => q.height[k] < y + over, near(l, r.line[i], 500))]))));
/** How much of it is ground that was made firm. */
const firm = ({ land: l }: Case): number => share(l, (q, k) => !!q.model.kinds[q.kind[k]].zone?.startsWith('place/firm'));
/** What a word of a place is about, asked for low and high: what is measured then goes up by this many times, at the least. */
const SAID: [place: string, param: string, low: number, high: number, of: (c: Case) => number, times: number, more?: Request['params']][] = [
  ['hills', 'relief', 40, 130, span, 2],
  ['valley', 'walls', 120, 330, span, 1.6, { lie: 'through' }],
  ['valley', 'floor', 150, 600, floor(25), 1.5, { lie: 'through' }],
  ['plains', 'river', 6, 30, broad, 2.5],
  ['savanna', 'high', 18, 60, ({ land }) => land.high - part(land, 0.5), 1.5],
  ['lakeland', 'lakes', 0, 1, ({ land }) => 0.01 + share(land, inLake), 5, { lie: 'many' }],
  ['river', 'width', 12, 60, broad, 3],
  ['marsh', 'dry', 0.1, 0.85, firm, 3],
  ['island', 'peak', 120, 400, stands, 2],
  ['archipelago', 'high', 60, 220, stands, 2],
  ['cliffs', 'high', 45, 140, ({ land }) => part(land, 0.8), 1.7],
  ['falls', 'drop', 20, 70, span, 1.6],
  ['gorge', 'deep', 50, 140, span, 1.8],
  ['volcano', 'high', 400, 850, stands, 1.5],
  ['range', 'high', 600, 1400, span, 1.5],
  ['dunes', 'high', 15, 60, span, 2],
  ['mesa', 'high', 100, 260, span, 1.5],
  ['canyon', 'deep', 200, 480, span, 1.6],
  ['canyon', 'floor', 100, 700, floor(50), 1.5],
  ['crater', 'wall', 80, 200, span, 1.5],
];
/** Open water: nowhere to stand is what it is. */
const AFLOAT = new Set(['ocean']);
/** Where what comes in from round it makes the place. */
const ROUND = new Set(['glacier']);

describe('every kind of place', () => {
  it('is in the list with a promise of its own', () => expect(PLACES.map((p) => p.id).sort()).toEqual(Object.keys(PROMISES).sort()));
  for (const p of PLACES) it(`${p.id} is what it is called`, () => {
    for (const seed of [1, 2]) {
      const c = made(p.id, seed, {}, 110, ROUND.has(p.id));
      expect(faultsOf(c.land), `${p.id} ${seed}`).toEqual([]);
      PROMISES[p.id](c);
      if (AFLOAT.has(p.id)) continue;
      // somewhere to put a camp: forty metres square, or two points of this raster
      expect(c.level.side, `level ground in ${p.id} ${seed}`).toBeGreaterThanOrEqual(Math.min(40, c.land.cell * 2));
      expect(c.level.reach, `ways out of it in ${p.id} ${seed}`).toBeGreaterThan(0.02);
    }
  });
});
describe('what is said of a place', () => {
  it('a range in a warm country has no ice on it', () => expect(share(made('range', 1, { climate: { warmth: 25 } }, 110).land, (l, k) => l.ice[k] > 0)).toBe(0));
  it('a volcano and an island stand as high as was said, to a tenth, small and large', () => {
    for (const [place, params] of [['volcano', { stands: 'sea' }], ['volcano', { stands: 'land' }], ['island', {}]] as const) for (const size of [1024, 4096]) for (const seed of [3, 4]) {
      const { land, chose } = made(place, seed, { size, params }, 256), said = (place === 'volcano' ? chose.high : chose.peak) as number, foot = params && 'stands' in params && params.stands === 'land' ? part(land, 0.1) : 0;
      expect(Math.abs((land.high - foot) / said - 1), `${place} ${seed}, ${size} m, ${JSON.stringify(params)}: ${land.high - foot} for ${said}`).toBeLessThan(0.115);
    }
  });
  it('the stacks before a cliff stand on the bed and come out of the water', () => {
    for (const [seed, size] of [[28, 512], [2, 1024], [5, 2048]]) {
      const { model } = plan({ place: 'cliffs', seed, size }), l = shape(model), things = model.works.flatMap((w) => (w.kind === 'put' ? w.things : []));
      expect(things.length).toBeGreaterThan(1);
      for (const t of things) {
        const { size: s } = rockOf(t.kind, t.variant!), what = `${t.id} of ${seed}/${size}`;
        expect(t.y! + s[1] * t.scale!, what).toBeGreaterThan(6);
        for (let a = 0; a < 6; a += 0.5) expect(bedAt(l, t.at[0] + Math.cos(a) * s[0] * t.scale! * 0.5, t.at[1] + Math.sin(a) * s[2] * t.scale! * 0.5), what).toBeGreaterThan(t.y! + 0.5);
      }
    }
  });
  for (const [place, param, low, high, of, times, more] of SAID) it(`${param} of ${place} is what the land then has`, () => {
    const [a, b] = [low, high].map((v) => made(place, 3, { params: { ...more, [param]: v } }, 64)).map((c) => (expect(faultsOf(c.land)).toEqual([]), of(c)));
    expect(b, `${a} and then ${b}`).toBeGreaterThan(a * times);
  });
});
