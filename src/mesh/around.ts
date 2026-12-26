// What lies round a place: the same rules asked past its edge. The land knows the country there on a coarse raster four times as
// wide as the place (`Land.beyond`); past that it is laid out again turned over like a mirror, so that it goes on for ever and
// nowhere comes to an end or a step.
import type { Land } from '../land';
import { groundAt, heightAt, wildIceAt } from '../land/sample';
import { clamp, len, lerp, smooth } from '../maths';
import type { Layer } from '../model';
import { PLOT, strew, type Strewn } from '../scatter';
import { read, read8 } from '../scatter/lie';

const wides = new WeakMap<Float32Array, Land>(), worked = new WeakMap<Land, Land>();
/** The country round as a land of its own, so that every rule that asks a land what lies and grows at a place can be asked about it. What was built on the land is on it too. */
export function wideLand(land: Land): Land | null {
  const b = land.beyond;
  if (!b) return null;
  let mine = worked.get(land);
  if (mine) return mine;
  const wild = wides.get(b.height) ?? wildLand(land, b);
  mine = land.laid.length || land.model.gone.length ? { ...wild, laid: land.laid, model: { ...wild.model, gone: land.model.gone } } : wild;
  wides.set(b.height, wild), worked.set(land, mine);
  return mine;
}
function wildLand(land: Land, b: NonNullable<Land['beyond']>): Land {
  const N = b.nx * b.nz, soil = new Float32Array(N), damp = new Uint8Array(N), open = new Uint8Array(N), kind = b.kind.slice(), { model } = land, [hx, hz] = [model.size[0] / 2, model.size[1] / 2], over = Math.max(hx, hz) * 0.7;
  let low = Infinity, high = -Infinity;
  for (let j = 0, k = 0; j < b.nz; j++) for (let i = 0; i < b.nx; i++, k++) {
    const x = (i - (b.nx - 1) / 2) * b.cell, z = (j - (b.nz - 1) / 2) * b.cell, ex = clamp(x, -hx, hx), ez = clamp(z, -hz, hz), far = len(x - ex, z - ez), own = 1 - smooth(0, over, far), h = b.height;
    const dx = (h[k + (i < b.nx - 1 ? 1 : 0)] - h[k - (i > 0 ? 1 : 0)]) / (2 * b.cell), dz = (h[k + (j < b.nz - 1 ? b.nx : 0)] - h[k - (j > 0 ? b.nx : 0)]) / (2 * b.cell);
    // (at the edge what the place has there, and farther off what weather and slope alone would make)
    soil[k] = lerp((1 - smooth(0.42, 0.95, Math.sqrt(dx * dx + dz * dz))) * 0.95, read(land, land.soil, ex, ez), own);
    damp[k] = lerp(clamp(model.climate.rain * 0.92) * 255, read8(land, land.damp, ex, ez), own);
    open[k] = lerp(245, read8(land, land.open, ex, ez), own);
    if (far === 0) kind[k] = land.kind[clamp(Math.round((z + hz) / land.cell), 0, land.nz - 1) * land.nx + clamp(Math.round((x + hx) / land.cell), 0, land.nx - 1)];
    (low = Math.min(low, h[k])), (high = Math.max(high, h[k]));
  }
  const { use: _, ...wild } = model;
  return { ...land, model: { ...wild, size: [(b.nx - 1) * b.cell, (b.nz - 1) * b.cell], works: [], gone: [] }, nx: b.nx, nz: b.nz, cell: b.cell, step: Math.max(land.step, b.cell / 4), height: b.height, ice: new Float32Array(N), body: b.body, drain: new Float32Array(N), soil, damp, open, kind, rivers: [], lakes: [], low, high, laid: [], beyond: undefined };
}
const within = (land: Land, x: number, z: number): boolean => Math.abs(x) <= land.model.size[0] / 2 && Math.abs(z) <= land.model.size[1] / 2;
/** The land that knows what lies and grows at a place: the place's own within it, the country's past its edge. */
export const landAt = (land: Land, x: number, z: number): Land => (within(land, x, z) ? land : (wideLand(land) ?? land));
/** What stands and lies in a plot of the place or of the country round it. Of a plot that the edge goes through each side has its own. */
export function strewAround(land: Land, layer: Layer, px: number, pz: number): Strewn {
  const [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], x0 = px * PLOT, z0 = pz * PLOT, w = wideLand(land);
  if (!w || (x0 >= -hx && z0 >= -hz && x0 + PLOT <= hx && z0 + PLOT <= hz)) return strew(land, layer, px, pz);
  const out = strew(w, layer, px, pz), own = x0 < hx && z0 < hz && x0 + PLOT > -hx && z0 + PLOT > -hz ? strew(land, layer, px, pz) : null, keep: number[] = [];
  for (let i = 0; i < out.count; i++) if (!within(land, out.at[i * 3], out.at[i * 3 + 2])) keep.push(i);
  // (each half has lists of names of its own, which become one)
  const joined = (mine: readonly string[], theirs: readonly string[]): [all: string[], at: number[]] => ((all) => [all, theirs.map((k) => (all.includes(k) ? all.indexOf(k) : all.push(k) - 1))])([...mine]);
  const n = own?.count ?? 0, all = n + keep.length, [kinds, name] = joined(own?.kinds ?? [], out.kinds), [stones, of] = joined(own?.stones ?? [], out.stones ?? []);
  const list = <T extends Float32Array | Uint32Array | Uint16Array | Uint8Array>(of: (s: Strewn) => T, per: number): T => {
    const from = of(out), to = new (from.constructor as new (n: number) => T)(all * per);
    if (own) to.set(of(own));
    keep.forEach((i, q) => { for (let c = 0; c < per; c++) to[(n + q) * per + c] = from[i * per + c]; });
    return to;
  };
  const s: Strewn = { layer, px, pz, count: all, kinds, kind: list((x) => x.kind, 1), variant: list((x) => x.variant, 1), at: list((x) => x.at, 3), turn: list((x) => x.turn, 1), scale: list((x) => x.scale, 1), lean: list((x) => x.lean, 2), tint: list((x) => x.tint, 1), number: list((x) => x.number, 1), ...(out.stone ? { stones, stone: list((x) => x.stone!, 1) } : {}), ...(out.ore ? { ore: list((x) => x.ore!, 1) } : {}), ...(own?.names ? { names: own.names } : {}) };
  for (let k = n; k < all; k++) {
    // (the wide raster does not know the ground's small unevenness as the place has it: each is set down on what is walked)
    const x = s.at[k * 3], z = s.at[k * 3 + 2], on = groundAt(w, x, z);
    s.kind[k] = name[s.kind[k]];
    if (s.stone) s.stone[k] = of[s.stone[k]];
    // (but for what floats)
    if (s.at[k * 3 + 1] < on + 0.3) s.at[k * 3 + 1] += groundAt(land, x, z) - on;
  }
  return s;
}
/** A place anywhere, brought back into a raster that reaches `half` either way: turned over at its edge, again and again. */
export const mirrored = (v: number, half: number): number => {
  const t = v + half, w = t - Math.floor(t / (4 * half)) * 4 * half;
  return (w > 2 * half ? 4 * half - w : w) - half;
};
/** How high the country is anywhere past the edge, however far: what `heightAt` says, as far as the land knows it. */
export function countryAt(land: Land, x: number, z: number): number {
  const b = land.beyond;
  if (!b) return heightAt(land, x, z);
  const hx = ((b.nx - 1) * b.cell) / 2, hz = ((b.nz - 1) * b.cell) / 2;
  if (Math.abs(x) <= hx && Math.abs(z) <= hz) return heightAt(land, x, z);
  const u = mirrored(x, hx), v = mirrored(z, hz);
  return wildIceAt(land, u, v);
}
