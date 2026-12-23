// How the wild land goes underfoot, over the points of its raster: how high, how deep the water is, how far the nearest water or
// shore, and which of it hangs together. Nothing here knows what was built (`going.ts` does), so that the fields can ask it as well.
import type { V2 } from '../geom';
import { LAKE, NONE, SEA, type Land } from '../land/types';
import { clamp, len, lerp } from '../maths';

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
export const stamp = (g: Going, x: number, z: number, r: number, f: (k: number, d: number) => void): void => {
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
export function shores(g: Going): void {
  const { deep, wide, shore, nx, nz, cell } = g, N = nx * nz, dry = new Float32Array(N);
  for (let k = 0; k < N; k++) deep[k] > DAMP ? (dry[k] = 1) : (shore[k] = 1);
  distances(shore, nx, nz, cell), distances(dry, nx, nz, cell);
  for (let k = 0; k < N; k++) if (dry[k] > 0) shore[k] = -Math.max(dry[k], wide[k] / 2);
}
/** As deep as water feels: one stands in a slow stream to the waist and is taken off one's feet by a fast one at the knee. */
export const felt = (deep: number, speed: number): number => deep * Math.max(1, 0.4 + 0.6 * speed);

const wilds = new WeakMap<Float32Array, Going>();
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
// ---- what hangs together ----
/** A pass from one point to the next: how much it may rise in a metre, and how deep it may be there. */
export interface Legs {
  rise: number;
  wade: number;
}
/** How steep it is where one would stand at a point, metres a metre: along x and along z by the gentler of the two sides, so that the foot and the brow of a cliff are the level ground they are. */
export function stands(g: Going, k: number): number {
  const { nx, nz, cell, high: h, built } = g, i = k % nx, j = (k - i) / nx, y = h[k];
  // (a way is level across, whatever it lies on, and so is a bridge)
  if (built[k]) return 0;
  const dx = Math.min(i > 0 ? Math.abs(h[k - 1] - y) : Infinity, i < nx - 1 ? Math.abs(h[k + 1] - y) : Infinity), dz = Math.min(j > 0 ? Math.abs(h[k - nx] - y) : Infinity, j < nz - 1 ? Math.abs(h[k + nx] - y) : Infinity);
  return Math.sqrt(dx * dx + dz * dz) / cell;
}
/** The passes between two points of the raster that a line stands across: of point `k` to the one east of it, south, south-east (`way` 0, 1, 2), or from the one east of it to the one south of it (3); `from` and `to` are the two, and `t` is how far along the line. */
export function crossed({ nx, nz, cell, x0, z0 }: Going, [ax, az]: V2, [bx, bz]: V2, f: (k: number, way: number, from: number, to: number, t: number) => void): void {
  const u0 = (ax - x0) / cell, v0 = (az - z0) / cell, du = (bx - ax) / cell, dv = (bz - az) / cell;
  for (let j = Math.max(0, Math.floor(Math.min(v0, v0 + dv))); j <= Math.min(nz - 1, Math.floor(Math.max(v0, v0 + dv))); j++) for (let i = Math.max(0, Math.floor(Math.min(u0, u0 + du))); i <= Math.min(nx - 1, Math.floor(Math.max(u0, u0 + du))); i++) for (let q = 0; q < 4; q++) {
    // from (p, j) by (e, r)
    const p = i + (q === 3 ? 1 : 0), e = q === 0 || q === 2 ? 1 : q === 3 ? -1 : 0, r = q ? 1 : 0, d = du * r - dv * e;
    if (Math.abs(d) < 1e-12 || p + e >= nx || p >= nx || j + r >= nz) continue;
    const t = ((p - u0) * r - (j - v0) * e) / d, s = ((p - u0) * dv - (j - v0) * du) / d;
    if (t >= -1e-9 && t <= 1 + 1e-9 && s >= -1e-9 && s <= 1 + 1e-9) f(j * nx + i, q, j * nx + p, (j + r) * nx + p + e, t);
  }
}
/** Fills `mark` with `as` from a point on, where it is 0, and gives how many points it came to. */
export function flood(g: Going, from: number, l: Legs, mark: Uint8Array | Int32Array, as: number, list: Int32Array, bars?: Uint8Array): number {
  const { nx, nz, high, deep, cell } = g, side = l.rise * cell, slant = side * 1.4142;
  let n = 1;
  (list[0] = from), (mark[from] = as);
  for (let c = 0; c < n; c++) {
    const k = list[c], i = k % nx, j = (k - i) / nx, h = high[k];
    for (let b = j > 0 ? -1 : 0; b <= (j < nz - 1 ? 1 : 0); b++) for (let a = i > 0 ? -1 : 0; a <= (i < nx - 1 ? 1 : 0); a++) {
      const q = k + b * nx + a;
      if (mark[q] || deep[q] > l.wade) continue;
      const d = high[q] - h, most = a && b ? slant : side;
      if (d > most || d < -most || (bars && (b === 0 ? bars[a > 0 ? k : q] & 1 : a === 0 ? bars[b > 0 ? k : q] & 2 : a === b ? bars[a > 0 ? k : q] & 4 : bars[b > 0 ? k - 1 : k - nx] & 8)) || stands(g, q) > l.rise) continue;
      (mark[q] = as), (list[n++] = q);
    }
  }
  return n;
}
/** Every stretch of ground that hangs together, numbered from 1, the largest first in `sizes`. */
export function parts(g: Going, l: Legs, bars?: Uint8Array): { of: Int32Array; sizes: [part: number, points: number][] } {
  const of = new Int32Array(g.nx * g.nz), list = new Int32Array(g.nx * g.nz), sizes: [number, number][] = [];
  for (let k = 0, n = 0; k < of.length; k++) if (!of[k] && g.deep[k] <= l.wade) sizes.push([++n, flood(g, k, l, of, n, list, bars)]);
  return { of, sizes: sizes.sort((a, b) => b[1] - a[1] || a[0] - b[0]) };
}
export const pointAt = (g: Going, x: number, z: number): number => clamp(Math.round((z - g.z0) / g.cell), 0, g.nz - 1) * g.nx + clamp(Math.round((x - g.x0) / g.cell), 0, g.nx - 1);
export const spotOf = (g: Going, k: number): V2 => [g.x0 + (k % g.nx) * g.cell, g.z0 + ((k / g.nx) | 0) * g.cell];
