// Models written by hand, one for each thing a form or an age must do: lands to try the making of land on, with no planner
// between. `npm run maps -- @fjord,@range 1,2` draws them too.
import { biomeOf } from '../../src/catalogue/biomes';
import type { V2 } from '../../src/geom';
import { RULES, type Age, type Climate, type Form, type Model, type Waters } from '../../src/model';
import { stream } from '../../src/rng';

const CLIMATE: Climate = { warmth: 9, swing: 9, rain: 0.55, latitude: 48, wind: { to: [0.8, 0.6], speed: 4 } };
const WATERS: Waters = { sea: false, rivers: 0.5, lakes: 0.4, said: [], held: [], of: 'water', clear: 4, tint: '#1d4a52' };
const MADE = ['beach', 'riparian', 'marsh'], WILD = ['icecap', 'tundra', 'alpine', 'boreal', 'coldsteppe', 'woodland', 'grassland', 'heathland', 'drywood', 'prairie', 'semidesert', 'desert', 'savanna', 'monsoon', 'jungle'];
interface Say {
  size?: number | V2;
  forms: Form[];
  age?: Partial<Age>;
  climate?: Partial<Climate>;
  waters?: Partial<Waters>;
  beyond?: Model['beyond'];
  made?: string[];
  more?: Partial<Model>;
}
export function modelOf(seed: number, s: Say): Model {
  const size = (typeof s.size === 'object' ? s.size : [s.size ?? 1024, s.size ?? 1024]) as V2, long = Math.max(...size);
  return {
    v: 1, rules: RULES, grid: { cell: long <= 1024 ? 2 : long <= 2048 ? 4 : long <= 4096 ? 8 : 16, step: long <= 4096 ? 1 : 2 }, place: 'by hand', tags: [], seed, size, climate: { ...CLIMATE, ...s.climate }, forms: s.forms,
    age: { water: 0.7, repose: 36, loose: 0.7, ice: 0, ...s.age }, waters: { ...WATERS, ...s.waters }, beyond: s.beyond ?? 'same', kinds: [...WILD, ...(s.made ?? MADE)].map((b) => ({ biome: b, stand: biomeOf(b).stand, stone: 'granite' })), zones: [], works: [], gone: [], look: { id: 'natural' }, state: { day: 172, hour: 10, weather: 'fair' }, ...s.more,
  };
}
/** A line drawn round through its points. */
export const bent = (p: V2[], n = 10): V2[] => p.flatMap((b, i) => {
  if (i === p.length - 1) return [b];
  const a = p[Math.max(0, i - 1)], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
  return Array.from({ length: n }, (_, k): V2 => {
    const t = k / n, w = [-0.5 * t * t * t + t * t - 0.5 * t, 1.5 * t * t * t - 2.5 * t * t + 1, -1.5 * t * t * t + 2 * t * t + 0.5 * t, 0.5 * t * t * t - 0.5 * t * t];
    return [a[0] * w[0] + b[0] * w[1] + c[0] * w[2] + d[0] * w[3], a[1] * w[0] + b[1] * w[1] + c[1] * w[2] + d[1] * w[3]];
  });
});
/** A ring round a place, going in and out. */
export const blob = (seed: number, at: V2, R: number, wild = 0.2, n = 24): V2[] => {
  const r = stream(seed, 'blob'), k = Array.from({ length: n }, () => r.range(1 - wild, 1 + wild));
  return k.map((_, i) => {
    const a = (i / n) * Math.PI * 2, q = (k[(i + n - 1) % n] + 2 * k[i] + k[(i + 1) % n]) / 4;
    return [at[0] + Math.cos(a) * R * q, at[1] + Math.sin(a) * R * q];
  });
};
export const BONES: Record<string, (seed: number) => Model> = {
  hills: (s) => modelOf(s, { forms: [{ kind: 'base', height: 60 }, { kind: 'rolls', height: 50, length: 460, crest: 0.25, rough: 0.45, warp: 0.4 }] }),
  range: (s) => modelOf(s, { size: 4096, forms: [{ kind: 'base', height: 500, tilt: [0, 0.03] }, { kind: 'rolls', height: 60, length: 1100, crest: 0.3, rough: 0.5, warp: 0.4 }, { kind: 'range', line: [[-9000, -900], [-2600, -700], [-900, -200], [700, -500], [2600, 200], [9000, 700]], heights: [900, 1000, 1250, 1100, 1300, 900], width: 1900, sharp: 0.8, rough: 0.7 }], age: { water: 0.8, repose: 38, loose: 0.5 }, climate: { warmth: 8 } }),
  valley: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 420 }, { kind: 'rolls', height: 110, length: 900, crest: 0.45, rough: 0.5, warp: 0.4 }, { kind: 'valley', line: [[-300, -5000], [-250, -900], [150, -250], [-100, 400], [250, 1100], [200, 5000]], floor: 260, depth: 260, sides: 520, round: 0.35 }], waters: { said: [{ id: 'main', line: bent([[-280, -1024], [-240, -700], [40, -260], [-40, 420], [160, 760], [230, 1024]]), width: 14, depth: 1.6 }] } }),
  fjord: (s) => modelOf(s, { size: 4096, forms: [{ kind: 'base', height: 620 }, { kind: 'rolls', height: 260, length: 1500, crest: 0.5, rough: 0.6, warp: 0.4 }, { kind: 'valley', line: [[-6000, 900], [-1900, 700], [-700, 150], [500, 250], [1500, -300]], floor: 420, depth: 900, sides: 620, round: 0.9 }, { kind: 'valley', line: [[1300, -200], [2100, -900], [4000, -1500]], floor: 240, depth: 480, sides: 500, round: 0.8 }], age: { water: 0.6, ice: 0.8, repose: 40, loose: 0.35 }, climate: { warmth: 3, swing: 10, rain: 0.7, latitude: 62 }, waters: { sea: true } }),
  canyon: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 420, tilt: [0.01, 0.02] }, { kind: 'rolls', height: 25, length: 700, crest: 0, rough: 0.5 }, { kind: 'beds', thick: 38, hard: 0.85 }], age: { water: 0.75, repose: 34, loose: 0.3 }, climate: { warmth: 17, rain: 0.12 }, waters: { rivers: 0.35, lakes: 0, said: [{ id: 'red', line: bent([[-1024, -520], [-640, -300], [-420, 60], [-60, 40], [120, -260], [420, -180], [560, 240], [1024, 420]]), width: 26, depth: 2.5 }] }, more: {} }),
  mesa: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 300 }, { kind: 'rolls', height: 14, length: 500, crest: 0.1, rough: 0.5 }, { kind: 'shelf', outline: blob(s, [-700, -600], 700, 0.35), height: 170, edge: 70, steps: 2, rough: 0.8 }, { kind: 'peak', at: [420, 200], radius: 330, height: 150, shape: 'mesa', rough: 0.6 }, { kind: 'peak', at: [650, -420], radius: 190, height: 140, shape: 'butte', rough: 0.6 }, { kind: 'peak', at: [-150, 620], radius: 170, height: 125, shape: 'butte', rough: 0.6 }, { kind: 'beds', thick: 34, hard: 0.8 }], age: { water: 0.4, repose: 33, loose: 0.3 }, climate: { warmth: 17, rain: 0.08 }, waters: { rivers: 0.2, lakes: 0 } }),
  barchans: (s) => modelOf(s, { forms: [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 6, length: 700, crest: 0, rough: 0.2 }, { kind: 'dunes', height: 16, length: 170, to: [0.8, 0.6], shape: 'barchan' }], age: { water: 0, loose: 1, repose: 33 }, climate: { warmth: 26, rain: 0.02 }, waters: { rivers: 0, lakes: 0 } }),
  seifs: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 40 }, { kind: 'dunes', height: 40, length: 330, to: [0.6, 0.8], shape: 'line' }], age: { water: 0, loose: 1, repose: 33 }, climate: { warmth: 26, rain: 0.02 }, waters: { rivers: 0, lakes: 0 } }),
  stars: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 40 }, { kind: 'dunes', height: 95, length: 620, to: [0.6, 0.8], shape: 'star' }], age: { water: 0, loose: 1, repose: 33 }, climate: { warmth: 26, rain: 0.02 }, waters: { rivers: 0, lakes: 0 } }),
  volcano: (s) => modelOf(s, { size: 4096, forms: [{ kind: 'base', height: 30 }, { kind: 'rolls', height: 30, length: 500, crest: 0.2, rough: 0.5 }, { kind: 'peak', at: [-150, -100], radius: 1500, height: 800, shape: 'volcano', rough: 0.6, crater: 0.13 }, { kind: 'coast', outline: blob(s, [0, 0], 1450, 0.25), shore: 200, deep: 90, rough: 0.6, cliff: 0.4 }], age: { water: 0.45, repose: 38, loose: 0.5 }, climate: { warmth: 26, rain: 0.8, latitude: 10 }, waters: { sea: true }, beyond: 'sea' }),
  craters: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 200 }, { kind: 'rolls', height: 22, length: 800, crest: 0, rough: 0.6 }, { kind: 'craters', count: 60, radius: [18, 380] }], age: { water: 0, loose: 0, repose: 38 }, climate: { warmth: -20, rain: 0 }, waters: { rivers: 0, lakes: 0 } }),
  coast: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 70 }, { kind: 'rolls', height: 45, length: 700, crest: 0.2, rough: 0.5, warp: 0.3 }, { kind: 'coast', outline: [[-9000, -9000], [9000, -9000], [9000, 350], [1300, 300], [700, 120], [350, -150], [-50, -180], [-350, 60], [-600, 330], [-1200, 260], [-9000, 200]], shore: 130, deep: 45, rough: 0.6, cliff: 0.5 }], waters: { sea: true }, climate: { warmth: 11 } }),
  delta: (s) => modelOf(s, { size: 4096, forms: [{ kind: 'base', height: 9, tilt: [0, 0.0035] }, { kind: 'rolls', height: 2.5, length: 500, crest: 0, rough: 0.4 }, { kind: 'coast', outline: [[-19000, -19000], [19000, -19000], [19000, 500], [1600, 700], [700, 1300], [0, 1500], [-800, 1250], [-1600, 700], [-19000, 500]], shore: 160, deep: 25, rough: 0.5 }], age: { water: 0.4 }, climate: { warmth: 22, rain: 0.4 }, waters: { sea: true, rivers: 0.4, lakes: 0.5, said: [{ id: 'nile', line: bent([[100, -2048], [-60, -1300], [40, -600], [-20, 0], [30, 800], [0, 1800]]), width: 90, depth: 5 }, { id: 'west', line: bent([[-20, 0], [-400, 500], [-900, 1000], [-1300, 1500]]), width: 45, depth: 3 }, { id: 'east', line: bent([[40, -600], [500, 100], [1000, 700], [1300, 1400]]), width: 50, depth: 3 }] } }),
  icefield: (s) => modelOf(s, { size: 4096, forms: [{ kind: 'base', height: 700, tilt: [0.02, 0.05] }, { kind: 'rolls', height: 170, length: 1500, crest: 0.4, rough: 0.6, warp: 0.4 }, { kind: 'range', line: [[-7000, -1500], [-1500, -1300], [900, -1500], [7000, -1200]], heights: [600, 700, 800, 600], width: 1700, sharp: 0.7, rough: 0.7 }], age: { water: 0.6, ice: 0.8, repose: 40, loose: 0.4 }, climate: { warmth: -4, swing: 8, rain: 0.7, latitude: 68 } }),
  lakeland: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 120 }, { kind: 'rolls', height: 40, length: 420, crest: 0.2, rough: 0.6, warp: 0.6 }], age: { water: 0.35, ice: 0.6 }, climate: { warmth: 3, rain: 0.6 }, waters: { lakes: 0.9, held: [{ id: 'mere', at: [100, -100], radius: 190 }] } }),
  plain: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 60, tilt: [0.004, 0.006] }, { kind: 'rolls', height: 7, length: 800, crest: 0, rough: 0.4, warp: 0.3 }], age: { water: 0.6 }, waters: { rivers: 0.6 } }),
  shield: (s) => modelOf(s, { size: 2048, forms: [{ kind: 'base', height: 20 }, { kind: 'peak', at: [0, 0], radius: 900, height: 160, shape: 'dome', rough: 0.5 }, { kind: 'peak', at: [500, 500], radius: 400, height: 260, shape: 'horn', rough: 0.6 }, { kind: 'peak', at: [-600, 400], radius: 420, height: 200, shape: 'cone', rough: 0.5 }], age: { water: 0 } }),
};
