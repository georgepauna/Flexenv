// The country past the edge of a place, as far as one sees. The land knows it on a coarse raster four times as wide as the
// place (`Land.beyond`); past that it is laid out again turned over like a mirror, so that it goes on for ever and nowhere
// comes to an end or a step. It is for looking at: rivers are not cut into it, and nothing of a game's need stand there.
import type { P3 } from '../geom';
import { beyondAt, coverAt, LATTICE, stepOf, type Land, type Tile } from '../land';
import { cubic } from '../land/raster';
import { groundAt, heightAt } from '../land/sample';
import { clamp, len, lerp, smooth } from '../maths';
import { read } from '../scatter/lie';
import { SURFACE_IDS } from '../surface/ids';
import { between, lying, packed, sharesAbove, type GroundTile } from './tile';
import { tileRect } from './ground';
import type { Buffers, Mesh } from './types';

/** Metres past the edge over which the place's own shape goes on into the country's. */
const SEAM = 48;
/** Squares along the side of one of its tiles: half as many as of a tile of the place, for it is never near. */
const SIDE = LATTICE / 2;

const wides = new WeakMap<Float32Array, Land>();
/** The country round as a land of its own, so that every rule that asks a land what lies and grows at a place can be asked about it. */
export function wideLand(land: Land): Land | null {
  const b = land.beyond;
  if (!b) return null;
  let w = wides.get(b.height);
  if (w) return w;
  const N = b.nx * b.nz, soil = new Float32Array(N), damp = new Uint8Array(N), open = new Uint8Array(N), kind = b.kind.slice(), { model } = land, [hx, hz] = [model.size[0] / 2, model.size[1] / 2], over = Math.max(hx, hz) * 0.7;
  let low = Infinity, high = -Infinity;
  for (let j = 0, k = 0; j < b.nz; j++) for (let i = 0; i < b.nx; i++, k++) {
    const x = (i - (b.nx - 1) / 2) * b.cell, z = (j - (b.nz - 1) / 2) * b.cell, ex = clamp(x, -hx, hx), ez = clamp(z, -hz, hz), far = len(x - ex, z - ez), own = 1 - smooth(0, over, far), h = b.height;
    const dx = (h[k + (i < b.nx - 1 ? 1 : 0)] - h[k - (i > 0 ? 1 : 0)]) / (2 * b.cell), dz = (h[k + (j < b.nz - 1 ? b.nx : 0)] - h[k - (j > 0 ? b.nx : 0)]) / (2 * b.cell);
    // (at the edge what the place has there, and farther off what weather and slope alone would make)
    soil[k] = lerp((1 - smooth(0.42, 0.95, Math.sqrt(dx * dx + dz * dz))) * 0.95, read(land, land.soil, ex, ez), own);
    damp[k] = lerp(clamp(model.climate.rain * 0.92) * 255, read(land, land.damp, ex, ez), own);
    open[k] = lerp(245, read(land, land.open, ex, ez), own);
    if (far === 0) kind[k] = land.kind[clamp(Math.round((z + hz) / land.cell), 0, land.nz - 1) * land.nx + clamp(Math.round((x + hx) / land.cell), 0, land.nx - 1)];
    (low = Math.min(low, h[k])), (high = Math.max(high, h[k]));
  }
  const { use: _, ...wild } = model;
  w = { ...land, model: { ...wild, size: [(b.nx - 1) * b.cell, (b.nz - 1) * b.cell], works: [], gone: [] }, nx: b.nx, nz: b.nz, cell: b.cell, step: Math.max(land.step, b.cell / 4), height: b.height, ice: new Float32Array(N), body: b.body, drain: new Float32Array(N), soil, damp, open, kind, rivers: [], lakes: [], low, high, laid: [], beyond: undefined };
  wides.set(b.height, w);
  return w;
}
/** A place anywhere, brought back into a raster that reaches `half` either way: turned over at its edge, again and again. */
export const mirrored = (v: number, half: number): number => {
  const t = v + half, w = t - Math.floor(t / (4 * half)) * 4 * half;
  return (w > 2 * half ? 4 * half - w : w) - half;
};
/** How high the country is anywhere past the edge, however far. */
export function countryAt(land: Land, x: number, z: number): number {
  const b = land.beyond, ex = clamp(x, -land.model.size[0] / 2, land.model.size[0] / 2), ez = clamp(z, -land.model.size[1] / 2, land.model.size[1] / 2), near = 1 - smooth(0, SEAM, len(x - ex, z - ez));
  // (the raster knows neither the unevenness nor the river beds of the place, so along the edge what it lacks of them is put to it)
  if (near > 0) return beyondAt(land, x, z) + (heightAt(land, ex, ez) - beyondAt(land, ex, ez)) * near;
  if (!b) return beyondAt(land, x, z);
  const hx = ((b.nx - 1) * b.cell) / 2, hz = ((b.nz - 1) * b.cell) / 2;
  if (Math.abs(x) <= hx && Math.abs(z) <= hz) return beyondAt(land, x, z);
  return cubic(b.height, b.nx, b.nz, mirrored(x, hx) / b.cell + (b.nx - 1) / 2, mirrored(z, hz) / b.cell + (b.nz - 1) / 2);
}

/**
 * The tiles that cover the country from the place's edge to `far` metres past it, each at the level its distance from the eye asks
 * for, by the same measure as `tilesFor`. One that lies over the edge holds only what is outside.
 */
export function countryTiles(land: Land, eye: P3, near: number, far: number): Tile[] {
  if (land.model.beyond === 'void') return [];
  const [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], side = LATTICE * land.step, up = Math.max(land.low - eye[1], 0, eye[1] - land.high), out: Tile[] = [];
  let top = 0;
  while (side * (1 << top) < far) top++;
  const add = (level: number, i: number, j: number): void => {
    const s = side * (1 << level), x0 = i * s, z0 = j * s, x1 = x0 + s, z1 = z0 + s;
    if (x0 >= -hx && z0 >= -hz && x1 <= hx && z1 <= hz) return;
    if (len(Math.max(x0 - hx, -hx - x1, 0), Math.max(z0 - hz, -hz - z1, 0)) >= far) return;
    const dx = Math.max(x0 - eye[0], 0, eye[0] - x1), dz = Math.max(z0 - eye[2], 0, eye[2] - z1), d = near * (1 << level) * 0.5, wide = (s / SIDE);
    // (and at the place's edge its squares must end where the place does)
    const over = x0 < hx && z0 < hz && x1 > -hx && z1 > -hz, whole = !over || (hx % wide === 0 && hz % wide === 0);
    if (level > 0 && (!whole || dx * dx + up * up + dz * dz < d * d)) for (let q = 0; q < 4; q++) add(level - 1, i * 2 + (q & 1), j * 2 + (q >> 1));
    else out.push({ level, i, j });
  }, s = side * (1 << top), nx = Math.ceil((hx + far) / s), nz = Math.ceil((hz + far) / s);
  for (let j = -nz; j < nz; j++) for (let i = -nx; i < nx; i++) add(top, i, j);
  return out;
}

/** One of those tiles; null where it lies so deep under the sea that nobody sees it. */
export function countryTile(land: Land, tile: Tile): GroundTile | null {
  const w = wideLand(land), m = SIDE + 1, s = stepOf(land, tile) * 2, [x0, z0] = tileRect(land, tile), rim = m + 4, h = new Float32Array(rim * rim), [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2];
  if (!w) return null;
  const inside = (x: number, z: number): boolean => Math.abs(x) < hx && Math.abs(z) < hz;
  let top = -Infinity;
  for (let j = 0, k = 0; j < rim; j++) for (let i = 0; i < rim; i++, k++) {
    const x = x0 + (i - 2) * s, z = z0 + (j - 2) * s;
    (h[k] = inside(x, z) ? heightAt(land, x, z) : countryAt(land, x, z)), (top = Math.max(top, h[k]));
  }
  if (land.model.waters.sea && top < -Math.max(12, land.model.waters.clear * 1.5)) return null;
  const M = m * m, at = (i: number, j: number): number => (j + 2) * rim + i + 2, there = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < SIDE && j < SIDE && !inside(x0 + (i + 0.5) * s, z0 + (j + 0.5) * s);
  const pos: number[] = [], own = new Float32Array(M * 3), morph: number[] = [], up = new Int16Array(M * 2), index: number[] = [], from: number[] = [];
  const face = (i: number, j: number, by: number): [number, number] => {
    const dx = (h[at(i + by, j)] - h[at(i - by, j)]) / (2 * by * s), dz = (h[at(i, j + by)] - h[at(i, j - by)]) / (2 * by * s), l = Math.sqrt(dx * dx + 1 + dz * dz);
    return [-dx / l, -dz / l];
  };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) pos.push(x0 + i * s, h[at(i, j)], z0 + j * s);
  between(SIDE / 2 + 1, (o, p, q) => {
    const c = SIDE / 2 + 1, a = (p % c) * 2, b = ((p / c) | 0) * 2, d = (q % c) * 2, e = ((q / c) | 0) * 2, n = face(o % m, (o / m) | 0, 1), u = face(a, b, 2), v = face(d, e, 2);
    (own[o * 3] = n[0]), (own[o * 3 + 1] = Math.sqrt(Math.max(0, 1 - n[0] * n[0] - n[1] * n[1]))), (own[o * 3 + 2] = n[1]);
    (up[o * 2] = Math.round(((u[0] + v[0]) / 2) * 32767)), (up[o * 2 + 1] = Math.round(((u[1] + v[1]) / 2) * 32767)), morph.push((h[at(a, b)] + h[at(d, e)]) / 2);
  });
  // (a skirt hangs wherever a square has none beside it: at the sides of the tile and along the edge of the place)
  const hung = new Map<number, number>(), deep = 1 + 0.3 * s, foot = (k: number): number => {
    let f = hung.get(k);
    if (f === undefined) hung.set(k, (f = pos.length / 3)), pos.push(pos[k * 3], pos[k * 3 + 1] - deep, pos[k * 3 + 2]), morph.push(morph[k] - deep), from.push(k);
    return f;
  }, hang = (a: number, b: number): void => void index.push(a, foot(a), b, b, foot(a), foot(b));
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    if (!there(i, j)) continue;
    const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
    index.push(a, c, b, b, c, d);
    if (!there(i - 1, j)) hang(a, c);
    if (!there(i + 1, j)) hang(d, b);
    if (!there(i, j - 1)) hang(b, a);
    if (!there(i, j + 1)) hang(c, d);
  }
  if (!index.length) return null;
  const n = pos.length / 3, position = Float32Array.from(pos), W = w.model.size[0] / 2, D = w.model.size[1] / 2, seen = new Float32Array(n * 3), normal = new Int16Array(n * 4), above = new Int16Array(n * 2);
  above.set(up);
  for (let k = 0; k < n; k++) {
    const o = k < M ? k : from[k - M];
    for (let c = 0; c < 3; c++) normal[k * 4 + c] = Math.round(own[o * 3 + c] * 32767);
    if (k >= M) (above[k * 2] = up[o * 2]), (above[k * 2 + 1] = up[o * 2 + 1]);
    (seen[k * 3] = mirrored(pos[k * 3], W)), (seen[k * 3 + 1] = pos[o * 3 + 1]), (seen[k * 3 + 2] = mirrored(pos[k * 3 + 2], D));
  }
  const { share, palette } = sharesOf(w, seen, s, M, from);
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < n; k++) (low = Math.min(low, pos[k * 3 + 1], morph[k])), (high = Math.max(high, pos[k * 3 + 1], morph[k]));
  return { position, index: packed(Uint32Array.from(index), n), normal, above, morph: Float32Array.from(morph), share, over: sharesAbove(share, m), palette, ...lying(w, seen, s, true), low, high };
}
/** The surfaces at each place, as shares of the eight that matter most; those past `M` have what the point they hang from has. */
function sharesOf(land: Land, at: Float32Array, wide: number, M: number, from: number[]): { share: Uint8Array; palette: string[] } {
  const n = at.length / 3, share = new Uint8Array(n * 8), weight = new Float64Array(SURFACE_IDS.length), covers = Array.from({ length: M }, (_, k) => coverAt(land, at[k * 3], at[k * 3 + 2], { wide, y: at[k * 3 + 1] }));
  for (const c of covers) c.ids.forEach((id, q) => (weight[id] += c.shares[q] * c.shares[q]));
  const top = Array.from(weight, (v, id) => [id, v] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 8).map(([id]) => id);
  covers.forEach((c, k) => {
    let left = 255, big = 0, all = 0;
    c.ids.forEach((id, q) => (all += top.includes(id) ? c.shares[q] : 0));
    c.ids.forEach((id, q) => {
      const e = top.indexOf(id);
      if (e < 0) return;
      const b = Math.min(left, Math.round((c.shares[q] / all) * 255));
      (share[k * 8 + e] = b), (left -= b);
      if (b > share[k * 8 + big]) big = e;
    });
    share[k * 8 + big] += left;
  });
  for (let k = M; k < n; k++) share.copyWithin(k * 8, from[k - M] * 8, from[k - M] * 8 + 8);
  return { share, palette: top.map((id) => SURFACE_IDS[id]) };
}

/** The sides of a place that has nothing round it, as if it were cut out of its country: earth over rock, down to under its lowest ground. */
export function rimMesh(land: Land): Mesh {
  const [w, d] = land.model.size, hx = w / 2, hz = d / 2, s = land.step, foot = Math.min(land.low, land.model.waters.sea ? 0 : Infinity) - Math.max(5, Math.max(w, d) * 0.05), stone = land.model.kinds[land.kind[0]].stone, b: Record<'position' | 'normal' | 'uv' | 'color' | 'index', number[]> = { position: [], normal: [], uv: [], color: [], index: [] };
  // round it with the place to the left: what is on the right is outside
  const corners = [[-hx, -hz], [-hx, hz], [hx, hz], [hx, -hz]], ways = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  for (let c = 0, u = 0; c < 4; c++) {
    const [ax, az] = corners[c], [bx, bz] = corners[(c + 1) % 4], long = Math.abs(bx - ax) + Math.abs(bz - az), n = Math.round(long / s), [nx, nz] = ways[c];
    for (let i = 0; i <= n; i++) {
      const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), y = groundAt(land, x, z), first = b.position.length / 3;
      // (a dark band of earth under the turf, then rock)
      for (const [h, v] of [[y, 0.55], [y - 0.5, 0.45], [y - 1.1, 1], [Math.min(foot, y - 1.2), 0.8]]) b.position.push(x, h, z), b.normal.push(nx, 0, nz), b.uv.push(u + i * s, h), b.color.push(v, v, v);
      if (i < n) for (let q = 0; q < 3; q++) b.index.push(first + q, first + q + 1, first + q + 4, first + q + 4, first + q + 1, first + q + 5);
    }
    u += long;
  }
  const buffers: Buffers = { position: Float32Array.from(b.position), normal: Float32Array.from(b.normal), uv: Float32Array.from(b.uv), color: Float32Array.from(b.color), index: Uint32Array.from(b.index) };
  return { groups: [{ name: 'rim', layer: 'ground', parts: { rim: buffers } }], paints: { rim: { color: '#ffffff', kind: 'matte', surface: stone } }, triangles: b.index.length / 3, lod: 0 };
}
