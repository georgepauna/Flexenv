// How a land goes underfoot, over the points of its raster: how high, how deep the water is, how far the nearest water or
// shore. Everything that looks for a way or a place over the whole of a land (`reach`, `routeFor`, `sitesFor`, the marks)
// reads these and never asks the ground itself, which would take a second.
import { inside, type V2 } from '../geom';
import { heightAt, waterAt } from '../land';
import { LAKE, NONE, SEA, type Laid, type Land } from '../land/types';
import { clamp, len, lerp } from '../maths';
import { otherThan } from '../scatter/works';

/** What was built over a point. */
export const WAY = 1, BUILT = 2, BRIDGE = 3;
export interface Going {
  nx: number;
  nz: number;
  cell: number;
  /** Where point (0, 0) is. */
  x0: number;
  z0: number;
  /** The height of the ground, works and ice and all; the bed, where there is water. */
  high: Float32Array;
  /** How deep water is over a point, metres, 0 where it is dry. Fast water counts for deeper than it is, as it does to whoever wades it. */
  deep: Float32Array;
  /** How wide the river is that runs over a point, metres; 0 where none does. A river is told on an unbroken row of points, however narrow. */
  wide: Float32Array;
  /** Metres to the nearest water, or in it, below 0, to the nearest dry ground. */
  shore: Float32Array;
  built: Uint8Array;
}
/** No deeper water is waded, and a step into water shallower than this is none. */
export const WADE = 0.9, DAMP = 0.05;

/** The points a line goes through, each beside the last and never cornerwise, so that nothing slips between two. */
export function along(g: Going, a: V2, b: V2, f: (k: number, t: number) => void): void {
  const u0 = (a[0] - g.x0) / g.cell + 0.5, v0 = (a[1] - g.z0) / g.cell + 0.5, u1 = (b[0] - g.x0) / g.cell + 0.5, v1 = (b[1] - g.z0) / g.cell + 0.5, du = u1 - u0, dv = v1 - v0, su = du < 0 ? -1 : 1, sv = dv < 0 ? -1 : 1;
  let i = Math.floor(u0), j = Math.floor(v0), tu = du ? ((du > 0 ? i + 1 : i) - u0) / du : Infinity, tv = dv ? ((dv > 0 ? j + 1 : j) - v0) / dv : Infinity, t = 0;
  for (let n = Math.abs(Math.floor(u1) - i) + Math.abs(Math.floor(v1) - j); n >= 0; n--) {
    if (i >= 0 && j >= 0 && i < g.nx && j < g.nz) f(j * g.nx + i, Math.min(1, t));
    if (tu < tv) (t = tu), (tu += 1 / Math.abs(du)), (i += su);
    else (t = tv), (tv += 1 / Math.abs(dv)), (j += sv);
  }
}
const stamp = (g: Going, x: number, z: number, r: number, f: (k: number, d: number) => void): void => {
  const i0 = Math.max(0, Math.ceil((x - r - g.x0) / g.cell)), i1 = Math.min(g.nx - 1, Math.floor((x + r - g.x0) / g.cell));
  for (let j = Math.max(0, Math.ceil((z - r - g.z0) / g.cell)); j <= Math.min(g.nz - 1, Math.floor((z + r - g.z0) / g.cell)); j++) for (let i = i0; i <= i1; i++) {
    const d = len(g.x0 + i * g.cell - x, g.z0 + j * g.cell - z);
    if (d <= r) f(j * g.nx + i, d);
  }
};
/** Metres from each point to the nearest where `f` is 0, by steps along and across the raster: there, what was more than 0 gives way to them. */
export function distances(f: Float32Array, nx: number, nz: number, cell: number): Float32Array {
  const a = cell, b = cell * 1.4142, N = nx * nz;
  for (let k = 0; k < N; k++) if (f[k] !== 0) f[k] = 1e9;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    let d = f[k];
    if (d === 0) continue;
    if (i > 0 && f[k - 1] + a < d) d = f[k - 1] + a;
    if (j > 0) {
      const q = k - nx;
      if (f[q] + a < d) d = f[q] + a;
      if (i > 0 && f[q - 1] + b < d) d = f[q - 1] + b;
      if (i < nx - 1 && f[q + 1] + b < d) d = f[q + 1] + b;
    }
    f[k] = d;
  }
  for (let j = nz - 1, k = N - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--, k--) {
    let d = f[k];
    if (d === 0) continue;
    if (i < nx - 1 && f[k + 1] + a < d) d = f[k + 1] + a;
    if (j < nz - 1) {
      const q = k + nx;
      if (f[q] + a < d) d = f[q] + a;
      if (i < nx - 1 && f[q + 1] + b < d) d = f[q + 1] + b;
      if (i > 0 && f[q - 1] + b < d) d = f[q - 1] + b;
    }
    f[k] = d;
  }
  return f;
}
/** Below 0 from the shore out into the water, above it from the shore in. */
function shores(g: Going): void {
  const { deep, wide, shore, nx, nz, cell } = g, N = nx * nz, dry = new Float32Array(N);
  for (let k = 0; k < N; k++) deep[k] > DAMP ? (dry[k] = 1) : (shore[k] = 1);
  distances(shore, nx, nz, cell), distances(dry, nx, nz, cell);
  for (let k = 0; k < N; k++) if (dry[k] > 0) shore[k] = -Math.max(dry[k], wide[k] / 2);
}
/** As deep as water feels: one stands in a slow stream to the waist and is taken off one's feet by a fast one at the knee. */
const felt = (deep: number, speed: number): number => deep * Math.max(1, 0.4 + 0.6 * speed);

const wilds = new WeakMap<Float32Array, Going>(), laids = new WeakMap<Land, Going>();
/** The land as it is without what was built. */
export function wildGoing(land: Land): Going {
  let g = wilds.get(land.height);
  if (g) return g;
  const { nx, nz, cell, body, height, ice } = land, N = nx * nz;
  g = { nx, nz, cell, x0: -land.model.size[0] / 2, z0: -land.model.size[1] / 2, high: new Float32Array(N), deep: new Float32Array(N), wide: new Float32Array(N), shore: new Float32Array(N), built: new Uint8Array(N) };
  const { high, deep, wide } = g;
  for (let k = 0; k < N; k++) {
    const h = (high[k] = height[k] + ice[k]), b = body[k];
    if (b !== NONE) deep[k] = Math.max(0, (b === SEA ? 0 : land.lakes[b - LAKE].level) - h);
  }
  for (const r of land.rivers) for (let i = 0; i + 1 < r.line.length; i++) {
    const a = r.line[i], b = r.line[i + 1], half = Math.max(r.width[i], r.width[i + 1]) / 2, d = felt((r.depth[i] + r.depth[i + 1]) / 2, r.speed[i]), level = r.level[i];
    along(g, a, b, (k, t) => {
      if (deep[k] > d) return;
      (deep[k] = Math.max(deep[k], d)), (wide[k] = Math.max(wide[k], half * 2)), (high[k] = Math.min(high[k], lerp(r.level[i], r.level[i + 1], t)));
    });
    if (half > cell * 0.7) stamp(g, a[0], a[1], half, (k, q) => {
      const e = d * (1 - (q / half) * (q / half));
      if (deep[k] < e) (deep[k] = e), (wide[k] = Math.max(wide[k], half * 2)), (high[k] = Math.min(high[k], level));
    });
  }
  shores(g), wilds.set(land.height, g);
  return g;
}
/** The points of the raster whose ground or water a work may have changed. */
function touched(g: Going, { work: w, line, reaches, box }: Laid, f: (k: number) => void): void {
  if (w.kind === 'way' || w.kind === 'channel') (line ?? w.line).forEach((p, i) => stamp(g, p[0], p[1], w.width / 2 + (w.kind === 'channel' ? Math.max(8, w.sides + 4) : Math.max(8, 5 + (reaches?.[i] ?? 0))), f));
  else if (w.kind === 'level' || w.kind === 'pit' || w.kind === 'pool' || w.kind === 'raise') for (let j = Math.max(0, Math.ceil((box[1] - g.z0) / g.cell)); j <= Math.min(g.nz - 1, Math.floor((box[3] - g.z0) / g.cell)); j++) for (let i = Math.max(0, Math.ceil((box[0] - g.x0) / g.cell)); i <= Math.min(g.nx - 1, Math.floor((box[2] - g.x0) / g.cell)); i++) f(j * g.nx + i);
}
/** The last land of one wild land that was asked about, as it was before bridges were laid over it: one more house in a town is reckoned where it stands and nowhere else. */
const lasts = new WeakMap<Float32Array, { laid: Laid[] } & Pick<Going, 'high' | 'deep' | 'wide' | 'built'>>();
export function goingOf(land: Land): Going {
  if (!land.laid.length) return wildGoing(land);
  let g = laids.get(land);
  if (g) return g;
  const wild = wildGoing(land), last = lasts.get(land.height), other = otherThan(last?.laid ?? [], land.laid), from = last && other ? last : wild;
  g = { ...wild, high: Float32Array.from(from.high), deep: Float32Array.from(from.deep), wide: Float32Array.from(from.wide), shore: new Float32Array(wild.shore.length), built: Uint8Array.from(from.built) };
  const { x0, z0, nx, cell, high, deep, wide, built } = g, redo = new Uint8Array(high.length), again = (k: number): void => {
    if (redo[k] !== 1) return;
    const x = x0 + (k % nx) * cell, z = z0 + ((k / nx) | 0) * cell, w = waterAt(land, x, z);
    (redo[k] = 2), (high[k] = heightAt(land, x, z));
    if (w) (deep[k] = Math.max(wide[k] ? deep[k] : 0, felt(w.depth, len(w.flow[0], w.flow[1])))), wide[k] && (high[k] = w.level);
    else if (!wide[k]) deep[k] = 0;
  };
  for (const l of other ?? land.laid) touched(g, l, (k) => {
    if (!redo[k]) (redo[k] = 1), (high[k] = wild.high[k]), (deep[k] = wild.deep[k]), (wide[k] = wild.wide[k]), (built[k] = 0);
  });
  for (const l of land.laid) {
    const w = l.work;
    touched(g, l, again);
    if (w.kind === 'way' || w.kind === 'channel') {
      const line = l.line ?? w.line, wet = w.kind === 'channel' && w.water !== undefined;
      for (let i = 0; i + 1 < line.length; i++) along(g, line[i], line[i + 1], (k) => {
        if (!redo[k]) return;
        if (w.kind === 'way') built[k] = WAY;
        else if (wet) (deep[k] = Math.max(deep[k], w.depth)), (wide[k] = Math.max(wide[k], w.width));
      });
    } else if (w.kind === 'level' || w.kind === 'pit' || w.kind === 'pool') touched(g, l, (k) => {
      if (redo[k] && inside(w.outline, x0 + (k % nx) * cell, z0 + ((k / nx) | 0) * cell)) built[k] = BUILT;
    });
  }
  lasts.set(land.height, { laid: land.laid, high: Float32Array.from(high), deep: Float32Array.from(deep), wide: Float32Array.from(wide), built: Uint8Array.from(built) });
  // (over a river a way has left a gap in, a bridge is taken to stand)
  for (const l of land.laid) if (l.work.kind === 'way' && (l.work.over ?? 'gap') === 'gap' && l.line && l.ys) for (const c of l.crossings ?? []) {
    let gone = 0;
    for (let i = 0; i + 1 < l.line.length; i++) {
      const s = gone;
      gone += len(l.line[i + 1][0] - l.line[i][0], l.line[i + 1][1] - l.line[i][1]);
      if (gone >= c.from && s <= c.to) along(g, l.line[i], l.line[i + 1], (k, t) => ((built[k] = BRIDGE), (deep[k] = 0), (high[k] = lerp(l.ys![i], l.ys![i + 1], t))));
    }
  }
  shores(g), laids.set(land, g);
  return g;
}
export const pointAt = (g: Going, x: number, z: number): number => clamp(Math.round((z - g.z0) / g.cell), 0, g.nz - 1) * g.nx + clamp(Math.round((x - g.x0) / g.cell), 0, g.nx - 1);
export const spotOf = (g: Going, k: number): V2 => [g.x0 + (k % g.nx) * g.cell, g.z0 + ((k / g.nx) | 0) * g.cell];
