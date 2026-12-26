// Lands to play in, each made once to a file of tests, and what the tests of them ask.
import { shape, withWorks, type Collider, type Land, type V2, type Work } from '../../src';
import { roll2 } from '../../src/rng';
import { modelOf } from './cover';
import { madeLand, vale as valley } from './made';


// (lands with their forms said here, so that what the kinds of place are like today is nothing to these tests)
export let rolling: Land | null = null, isle: Land | null = null, farmed: Land | null = null, green: Land | null = null;
/** Two kilometres of hills with woods and brooks up to 6 m wide. */
export const hills = (): Land => (rolling ??= shape(modelOf({ warmth: 9, rain: 0.62 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 60, length: 620, crest: 0.3, rough: 0.35 }], undefined, { size: 2048, seed: 3 })));
/** A kilometre of sea with a mountain in it, its shore in bays and capes. */
export const island = (): Land => (isle ??= shape(modelOf({ warmth: 14, rain: 0.6 }, [{ kind: 'base', height: 9 }, { kind: 'peak', at: [-30, 20], radius: 240, height: 110, shape: 'cone', rough: 0.4 }, { kind: 'coast', outline: Array.from({ length: 48 }, (_, i): V2 => {
  const a = (i * Math.PI) / 24, r = 330 * (1 + 0.16 * Math.sin(3 * a) + 0.08 * Math.cos(5 * a + 1));
  return [r * Math.cos(a), r * Math.sin(a)];
}), shore: 70, deep: 40, rough: 0.35 }], undefined, { size: 1024, seed: 3, waters: { sea: true } })));
export const vale = (works: Work[] = []): Land => ((green ??= valley()), works.length ? withWorks(green, works).land : green);
export const farm = (): Land => (farmed ??= shape(modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 18, length: 480, crest: 0.2, rough: 0.3 }], undefined, { size: 512, use: { share: 0.8, parcel: 90, crops: [['pasture', 1]], bounds: 'hedge', lay: 'patch' } })));
/** Farms of small fields between hedges or walls, a brook or two among them. */
export const farms = (seed: number, cell = 2): Land => {
  const m = modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 18, length: 480, crest: 0.2, rough: 0.3 }], undefined, { size: 512, seed, use: { share: 0.8, parcel: 60, crops: [['pasture', 1]], bounds: seed % 3 ? 'hedge' : 'wall', lay: 'patch' } });
  return shape({ ...m, grid: { cell, step: 1 } });
};
export const square = (x: number, z: number, w: number, d = w): V2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
export let level: Land | null = null;
/** Dry land of any height, without making the rest of one each time: 512 m, of flat ground unless it is told, with the grain that all ground has. */
export const dry = (height: (x: number, z: number) => number = () => 10, works: Work[] = []): Land => {
  const l = (level ??= madeLand({ height: () => 10 })), h = Float32Array.from(l.height, (_, k) => height((k % l.nx) * l.cell - 256, ((k / l.nx) | 0) * l.cell - 256));
  return withWorks({ ...l, height: h, low: Math.min(...h.subarray(0, 60000)), high: Math.max(...h.subarray(0, 60000)) }, works).land;
};
export let stream: Land | null = null;
/** Two level banks with a river 8 m wide between them; `rough` is laid on the west one. */
export const river = (works: Work[], depth = 1.8, speed = 0.8, rough: (x: number, z: number) => number = () => 0): Land => {
  const l = (stream ??= madeLand({ height: (x) => 10 - (Math.abs(x) < 5 ? 1.5 : 0), rivers: [{ id: 'r', line: [[0, -256], [0, 256]], level: [9.6, 9.2], width: 8 }] }));
  return withWorks({ ...l, height: l.height.map((h, k) => h + ((k % l.nx) * l.cell < 248 ? rough((k % l.nx) * l.cell - 256, ((k / l.nx) | 0) * l.cell - 256) : 0)), rivers: l.rivers.map((r) => ({ ...r, depth: r.depth.map(() => depth), speed: r.speed.map(() => speed) })) }, works).land;
};
/** Places by a rule, the same each time, within `by` metres of the middle. */
export const places = (n: number, by: number, seed = 5): V2[] => Array.from({ length: n }, (_, i) => [(roll2(seed, i, 0) * 2 - 1) * by, (roll2(seed, i, 1) * 2 - 1) * by]);
export const long = (a: ArrayLike<number>): number => Math.hypot(...Array.from(a));
export const cornersOf = (c: Collider): V2[] => {
  if (c.shape === 'prism') return c.outline[0][0];
  if (c.shape === 'cylinder') return Array.from({ length: 12 }, (_, i): V2 => [c.at[0] + c.radius * Math.cos((i * Math.PI) / 6), c.at[2] + c.radius * Math.sin((i * Math.PI) / 6)]);
  return square(0, 0, c.size[0], c.size[2]).map(([x, z]): V2 => [c.at[0] + x * Math.cos(c.yaw) + z * Math.sin(c.yaw), c.at[2] - x * Math.sin(c.yaw) + z * Math.cos(c.yaw)]);
};
/** How high a collider's top is at a place: of a prism that lies with a slope, the plane through its corners. */
export const topOf = (c: Collider, x: number, z: number): number => {
  if (c.shape !== 'prism' || !c.tops) return heightsOf(c)[1];
  const r = c.outline[0][0], h = c.tops, n = r.length, mx = r.reduce((s, p) => s + p[0], 0) / n, mz = r.reduce((s, p) => s + p[1], 0) / n, my = h.reduce((s, y) => s + y, 0) / n;
  let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0;
  r.forEach(([a, b], i) => ((xx += (a - mx) ** 2), (xz += (a - mx) * (b - mz)), (zz += (b - mz) ** 2), (xy += (a - mx) * (h[i] - my)), (zy += (b - mz) * (h[i] - my))));
  const d = xx * zz - xz * xz;
  return my + ((xy * zz - zy * xz) / d) * (x - mx) + ((zy * xx - xy * xz) / d) * (z - mz);
};
export const heightsOf = (c: Collider): [number, number] => (c.shape === 'prism' ? [c.y - c.thick, c.y] : [c.at[1], c.at[1] + (c.shape === 'box' ? c.size[1] : c.height)]);
/** Milliseconds of the processor's own time: what else the machine does is not in it. */
export const spent = (f: () => void): number => {
  const t = process.cpuUsage();
  f();
  const u = process.cpuUsage(t);
  return (u.user + u.system) / 1000;
};
