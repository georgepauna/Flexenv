// A land made by hand from a height as a function of a place, with rivers and lakes where they are said to be: what tests of the
// ground and the water need, whatever the rules that find rivers are like today.
import { evenly, plan, shape, type Buffers, type Lake, type Land, type River, type V2, type Work } from '../../src';
import { lay } from '../../src/land/sample';
import { DRY, LAKE, NONE, SEA } from '../../src/land/types';

export interface RiverSaid {
  id: string;
  line: V2[];
  /** The level of its water at each point of the line. */
  level: number[];
  width: number | number[];
  depth?: number;
  bank?: number;
  speed?: number;
  from?: string;
  into?: string;
  /** Between point `at` of the line as said and the next it falls. */
  falls?: { at: number; pool: number }[];
}
export interface Made {
  size?: V2;
  cell?: number;
  step?: number;
  height: (x: number, z: number) => number;
  sea?: boolean;
  lakes?: { id: string; at: V2; level: number }[];
  rivers?: RiverSaid[];
  soil?: number;
  ice?: (x: number, z: number) => number;
  works?: Work[];
}
const riverOf = (r: RiverSaid, step: number): River => {
  const line: V2[] = [], level: number[] = [], width: number[] = [], falls: River['falls'] = [], wide = (i: number): number => (typeof r.width === 'number' ? r.width : r.width[i]);
  for (let i = 0; i + 1 < r.line.length; i++) {
    const f = r.falls?.find((q) => q.at === i), l = f ? [r.line[i], r.line[i + 1]] : evenly([r.line[i], r.line[i + 1]], Math.max(step * 2, Math.min(wide(i), wide(i + 1)) / 2));
    if (f) falls.push({ at: line.length, top: r.level[i], foot: r.level[i + 1], pool: f.pool });
    l.slice(0, -1).forEach((p, k) => (line.push(p), level.push(r.level[i] + ((r.level[i + 1] - r.level[i]) * k) / (l.length - 1)), width.push(wide(i) + ((wide(i + 1) - wide(i)) * k) / (l.length - 1))));
  }
  line.push(r.line[r.line.length - 1]), level.push(r.level[r.level.length - 1]), width.push(wide(r.line.length - 1));
  const all = (v: number): Float32Array => new Float32Array(line.length).fill(v);
  return { id: r.id, from: r.from ?? 'spring', into: r.into ?? 'out', line, level: Float32Array.from(level), width: Float32Array.from(width), bank: r.bank === undefined ? Float32Array.from(width, (w) => 1.5 + w * 0.6) : all(r.bank), depth: all(r.depth ?? 0.8), speed: all(r.speed ?? 1), falls };
};
let hills: Land | undefined;
export function madeLand(o: Made): Land {
  const size = o.size ?? [512, 512], cell = o.cell ?? 2, step = o.step ?? 1, base = (hills ??= shape(plan({ place: 'hills', seed: 1, size: 256 }).model)), nx = size[0] / cell + 1, nz = size[1] / cell + 1, N = nx * nz, height = new Float32Array(N), body = new Uint16Array(N), ice = new Float32Array(N), P = (k: number): V2 => [(k % nx) * cell - size[0] / 2, ((k / nx) | 0) * cell - size[1] / 2];
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < N; k++) (height[k] = o.height(...P(k))), (ice[k] = o.ice?.(...P(k)) ?? 0), (low = Math.min(low, height[k])), (high = Math.max(high, height[k]));
  const round = (k: number): number[] => {
    const i = k % nx, j = (k / nx) | 0, out: number[] = [];
    for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) out.push(b * nx + a);
    return out;
  }, fill = (from: number[], b: number, level: number): number => {
    const list = from.filter((k) => height[k] < level && body[k] === NONE);
    for (const k of list) body[k] = b;
    for (let c = 0; c < list.length; c++) for (const q of round(list[c])) if (body[q] === NONE && height[q] < level) (body[q] = b), list.push(q);
    return list.length;
  };
  if (o.sea) fill(Array.from({ length: N }, (_, k) => k).filter((k) => k % nx === 0 || k % nx === nx - 1 || k < nx || k >= N - nx), SEA, 0);
  const lakes: Lake[] = (o.lakes ?? []).map((l, n) => {
    const at = Math.round((l.at[1] + size[1] / 2) / cell) * nx + Math.round((l.at[0] + size[0] / 2) / cell), many = fill([at], LAKE + n, l.level);
    return { id: l.id, level: l.level, middle: P(at), deep: l.level - height[at], area: many * cell * cell };
  });
  const levelOf = (b: number): number => (b === NONE ? DRY : b === SEA ? 0 : lakes[b - LAKE].level);
  for (let pass = Math.max(2, Math.ceil(24 / cell)); pass > 0; pass--) {
    const was = Uint16Array.from(body);
    for (let k = 0; k < N; k++) if (was[k] === NONE) for (const q of round(k)) if (was[q] !== NONE && height[k] >= levelOf(was[q])) body[k] = was[q];
  }
  const land: Land = { model: { ...base.model, size, grid: { cell, step }, waters: { ...base.model.waters, sea: !!o.sea }, works: o.works ?? [], use: undefined }, nx, nz, cell, step, height, ice, body, drain: new Float32Array(N), soil: new Float32Array(N).fill(o.soil ?? 1.5), damp: new Uint8Array(N).fill(120), open: new Uint8Array(N).fill(255), kind: new Uint8Array(N).fill(Math.max(0, base.model.kinds.findIndex((k) => k.biome === 'grassland'))), rivers: (o.rivers ?? []).map((r) => riverOf(r, step)), lakes, low, high, laid: [] };
  return { ...land, laid: lay(land, land.model.works) };
}

const { sin, cos } = Math;
/** Where the river of `vale` runs, and its level. */
export const mid = (z: number): number => 26 * sin(z / 42);
export const fall = (z: number): number => 12 - (z + 256) * 0.012;
/** A valley with a river of 8 m, a brook of 2 m that joins it and a lake it runs into. */
export const vale = (works: Work[] = []): Land => {
  const height = (x: number, z: number): number => {
    const d = Math.abs(x - mid(z)), l = Math.hypot((x - 10) / 1.25, z - 205);
    return fall(z) + 0.9 + 0.06 * Math.max(0, d - 14) ** 1.25 + 1.5 * sin(x / 23) * cos(z / 31) * Math.min(1, d / 40) - (x > 20 ? 3 * Math.exp(-((z + 20) ** 2) / 400) * Math.min(1, (x - 20) / 40) : 0) - (l < 62 ? 9 * (1 - l / 62) ** 0.8 : 0);
  }, river: V2[] = [], levels: number[] = [], brook: V2[] = [], down: number[] = [];
  for (let z = -256; z <= 150; z += 6) river.push([mid(z), z]), levels.push(fall(z));
  for (let k = 0, top = 1e9; k <= 40; k++) {
    const x = 170 - (k * (170 - mid(-20))) / 40, z = -20 + 12 * sin(x / 18) * (1 - k / 40);
    brook.push([x, z]), (top = Math.min(top, height(x, z) - 0.5)), down.push(k === 40 ? fall(-20) : Math.max(top, fall(-20)));
  }
  return madeLand({ height, lakes: [{ id: 'mere', at: [10, 205], level: fall(150) }], rivers: [{ id: 'main', line: river, level: levels, width: 8, depth: 1.2, into: 'mere' }, { id: 'brook', line: brook, level: down, width: 2, depth: 0.5, into: 'main' }], works });
};
/** A shore with a cliff behind it that a river falls over. */
export const shore = (works: Work[] = []): Land => {
  const line: V2[] = [], level: number[] = [];
  for (let z = -250; z < -60; z += 6) line.push([0, z]), level.push(31 - (z + 250) * 0.006);
  line.push([0, -60], [0, -58.5]), level.push(29.8, 9);
  for (let z = -53; z <= 130; z += 6) line.push([14 * sin((z + 53) / 30), z]), level.push(9 - (9 * (z + 60)) / 190);
  level[level.length - 1] = 0;
  return madeLand({ sea: true, height: (x, z) => {
    const k = Math.min(1, Math.max(0, (z + 59.2 - 4 * sin(x / 19) * Math.min(1, Math.abs(x) / 12)) / 3)), up = 31.2 - (z + 250) * 0.004 + 1.2 * sin(x / 21) * sin(z / 33);
    return up + (Math.max(-9, Math.min(10, 10.4 - (10.4 * (z + 60)) / 191)) - up) * k * k * (3 - 2 * k);
  }, rivers: [{ id: 'beck', line, level, width: 9, depth: 1, into: 'sea', falls: [{ at: line.findIndex((p) => p[1] === -60), pool: 2.5 }] }], works });
};

/** The three corners of a triangle of a mesh, by where it begins in the index. */
export const corners = (b: Buffers, t: number): number[][] => [0, 1, 2].map((e) => Array.from(b.position.subarray(b.index![t + e] * 3, b.index![t + e] * 3 + 3)));
/** Twice the area of a triangle in plan, above 0 where it faces up. */
export const up = ([a, b, c]: number[][]): number => (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
/** The triangles of a mesh by the metre of plan they lie in, for asking what is drawn at a place. */
export const drawn = (b: Buffers): ((x: number, z: number) => number[]) => {
  const by = new Map<string, number[][][]>();
  for (let t = 0; t < b.index!.length; t += 3) {
    const p = corners(b, t), x = p.map((q) => q[0]), z = p.map((q) => q[2]);
    for (let i = Math.floor(Math.min(...x)); i <= Math.floor(Math.max(...x)); i++) for (let j = Math.floor(Math.min(...z)); j <= Math.floor(Math.max(...z)); j++) {
      const k = `${i},${j}`, list = by.get(k);
      list ? list.push(p) : by.set(k, [p]);
    }
  }
  return (x, z) => (by.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []).flatMap(([a, b, c]) => {
    const d = up([a, b, c]), at = [x, 0, z], u = up([at, b, c]) / d, v = up([a, at, c]) / d, w = 1 - u - v;
    return Math.abs(d) < 1e-9 || u < -1e-9 || v < -1e-9 || w < -1e-9 ? [] : [a[1] * u + b[1] * v + c[1] * w];
  });
};
