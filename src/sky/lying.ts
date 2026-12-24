// What lies on the land for now: snow, ice, wet and puddles. The season and the weather say how much there is (`lyingOf`,
// once a frame); the rest say how much of it is at one place, for a foot, a wheel, or the shader that paints it.
import { inside, type Rect } from '../geom';
import { bodyAt, heightAt, normalAt, waterAt } from '../land/sample';
import { linear, linear8 } from '../land/raster';
import { SEA, type Laid, type Land } from '../land/types';
import { clamp, lerp, smooth } from '../maths';
import type { Model } from '../model';
import { noise2, type Noise2 } from '../noise';
import { hash } from '../rng';
import type { Lying, Now, State } from './types';
import { iceOn, snowLine, snowOn, warmthOn, yearAt } from './year';

/** How much further the snow line is told to be than any land goes, up or down. */
const FAR = 1e6;
export function lyingOf(model: Model, s: State): Lying {
  const day = s.day + s.hour / 24, w = s.weather, rains = w.falls === 'rain' || w.falls === 'hail', mist = smooth(1200, 200, w.sight) * (w.haze ? 0 : 0.3);
  let line = -FAR, snow = s.snow ?? 0;
  if (s.snow === undefined) {
    line = snowLine(model, day), (snow = snowOn(model, day, Math.max(0, line + 250)));
    // while it snows, the white comes down the hills, whatever the season says
    if (w.falls === 'snow' && w.hard > 0) {
      const t = smooth(0, 0.35, w.hard), low = clamp(((warmthOn(model, day) - 12) / 6.5) * 1000, -1500, 0);
      (line = lerp(line, Math.min(line, low), t)), (snow = Math.max(snow * (line < 0 ? 1 : 1 - 0.5 * t), 0.14 * t));
    }
  }
  const wet = s.wet ?? clamp(Math.max(rains ? w.hard * 1.7 : 0, mist, w.falls === 'snow' && warmthOn(model, day) > 0 ? 0.3 * w.hard : 0));
  return { snow, line, wet, pools: s.wet === undefined ? (rains ? w.hard * 0.55 : 0) : 0.5 * smooth(0.5, 1, s.wet), frozen: s.ice ?? iceOn(model, day, 0), year: yearAt(model, day) };
}

/** The edge of the snow: how many metres its bays are long, and how many each throws it up or down. And the hollows puddles stand in: how long, and their shares of the whole. */
export const BAYS = [[61, 55], [17, 16], [4.3, 5]] as const, HOLLOWS = [[7, 0.65], [2.3, 0.35]] as const;
/** How level ground must be for water to stand on it (how much it faces up): none past four degrees, all it can hold under a degree and a half. On anything steeper a puddle would be a mirror hung askew. */
export const LEVEL = [0.9976, 0.9996] as const;
/** How much of a hollow is under water that lies `low` (0 to 1) as `HOLLOWS` have it, where so much of level ground is (`Lying.pools`). */
const filled = (low: number, pools: number): number => smooth(0, 0.14, low - 0.82 + 0.55 * pools);
interface Local {
  ragged: Noise2;
  puddles: Noise2;
  /** Works that keep the weather off, by bucket, so that a town of them costs no more than one. */
  roofs: Map<number, Laid[]>;
}
const kept = new WeakMap<Land, Local>(), BUCKET = 32, key = (x: number, z: number): number => (Math.floor(x / BUCKET) + 4096) * 8192 + Math.floor(z / BUCKET) + 4096;
function local(land: Land): Local {
  let l = kept.get(land);
  if (l) return l;
  l = { ragged: noise2(hash(land.model.seed, 'snowline')), puddles: noise2(hash(land.model.seed, 'puddles')), roofs: new Map() };
  for (const w of land.laid) if (w.work.kind === 'cover') {
    const b: Rect = w.box;
    for (let x = Math.floor(b[0] / BUCKET); x <= Math.floor(b[2] / BUCKET); x++) for (let z = Math.floor(b[1] / BUCKET); z <= Math.floor(b[3] / BUCKET); z++) {
      const k = key(x * BUCKET, z * BUCKET), list = l.roofs.get(k);
      list ? list.push(w) : l.roofs.set(k, [w]);
    }
  }
  kept.set(land, l);
  return l;
}
/** The two noises of a land that `BAYS` and `HOLLOWS` are lengths in: for whoever paints the same snow and the same puddles. */
export const noisesOf = (land: Land): Pick<Local, 'ragged' | 'puddles'> => local(land);
/** Whether there is a roof over a place so high. */
export function roofed(land: Land, x: number, z: number, y = heightAt(land, x, z)): boolean {
  return !!local(land).roofs.get(key(x, z))?.some(({ work: w }) => w.kind === 'cover' && y >= w.y - 0.5 && y < w.y + w.height && inside(w.outline, x, z));
}
/** How close trees stand over a place, 0 to 1. */
const treesAt = (land: Land, x: number, z: number): number => {
  const i = clamp(Math.round((x + land.model.size[0] / 2) / land.cell), 0, land.nx - 1), j = clamp(Math.round((z + land.model.size[1] / 2) / land.cell), 0, land.nz - 1);
  return land.model.kinds[land.kind[j * land.nx + i]]?.stand.close ?? 0;
};
/**
 * Metres of snow on dry ground, for whoever has its height `y` and how much it faces up (`up`, 1 level) already, as a mesh does:
 * a ragged line, thin on steep ground and none on a cliff, blown off crests and into hollows and the lee of the wind the
 * place mostly has. It asks nothing about water or roofs.
 */
export function snowLies(land: Land, x: number, z: number, y: number, up: number, n: Pick<Now, 'lying'>): number {
  const { snow, line } = n.lying;
  if (snow <= 0 || up < 0.6) return 0;
  const r = local(land).ragged, on = line < -FAR / 2 ? 1 : smooth(-45, 110, BAYS.reduce((a, [long, by]) => a + r(x / long, z / long) * by, y - line));
  if (on <= 0) return 0;
  const e = Math.max(8, land.cell * 1.5), { nx, nz, cell, model } = land, u = (x + model.size[0] / 2) / cell, v = (z + model.size[1] / 2) / cell, d = e / cell, [wx, wz] = model.climate.wind.to, h = (a: number, b: number): number => linear(land.height, nx, nz, clamp(u + a * d, 0, nx - 1), clamp(v + b * d, 0, nz - 1));
  const here = h(0, 0), from = h(-wx, -wz), to = h(wx, wz), hollow = (from + to + h(-wz, wx) + h(wz, -wx) - 4 * here) / (4 * e), lee = (from - to) / (2 * e);
  return snow * on * smooth(0.6, 0.8, up) * clamp(1 + 5 * hollow + 1.6 * lee + 0.12 * r(x / 9 + 71, z / 9), 0.25, 2.4) * (1 - 0.45 * treesAt(land, x, z));
}
/** Metres of snow at a place just now: on the ground, or on ice that bears it; none on open water, under a roof or on a cliff. */
export function snowAt(land: Land, x: number, z: number, n: Now): number {
  if (n.lying.snow <= 0) return 0;
  const y = heightAt(land, x, z);
  if (roofed(land, x, z, y)) return 0;
  const w = waterAt(land, x, z, n);
  if (w) return frozenAt(land, x, z, n) > 0.08 ? 0.5 * snowLies(land, x, z, w.level, 1, n) : 0;
  return snowLies(land, x, z, y, normalAt(land, x, z)[1], n);
}
/**
 * Metres of ice on the water at a place just now, 0 where there is none: still water first and from its shores inwards, a lake
 * high up before one by the sea, a river where it is slow, salt water only in long hard frost.
 */
export function frozenAt(land: Land, x: number, z: number, n: Now): number {
  const { frozen } = n.lying, { state } = n, m = land.model, w = waterAt(land, x, z, n);
  if (!w || w.liquid !== 'water') return 0;
  // (a state that says how thick the ice is says it of the sea's height; it is thicker higher up by as much as it would have been)
  const day = state.day + state.hour / 24, still = w.level > 5 ? Math.max(0, frozen + iceOn(m, day, w.level) - (state.ice === undefined ? frozen : iceOn(m, day, 0))) : frozen;
  if (still <= 0) return 0;
  if (w.kind === 'river') return Math.max(0, still - 0.08 - 0.3 * (Math.abs(w.flow[0]) + Math.abs(w.flow[1])));
  if (w.kind === 'sea') return Math.max(0, still * 0.75 - 0.42 - 0.25 * smooth(0, 25, w.depth));
  return Math.max(0, still - 0.13 * smooth(0.3, 14, w.depth) * (bodyAt(land, x, z) === SEA ? 0 : 1));
}
/** How wet the ground is, 0 to 1: rain on it, water that stands in it, and the sea's edge as far as waves run up. */
export function wetAt(land: Land, x: number, z: number, n: Now): number {
  const y = heightAt(land, x, z), { nx, nz, cell, model } = land, u = clamp((x + model.size[0] / 2) / cell, 0, nx - 1), v = clamp((z + model.size[1] / 2) / cell, 0, nz - 1), rain = roofed(land, x, z, y) ? 0 : n.lying.wet * (1 - 0.35 * treesAt(land, x, z));
  let run = 0;
  if (model.waters.sea && y < 6 && bodyAt(land, x, z) === SEA) {
    let high = 0;
    for (const h of n.swell.high) high += h * h;
    const reach = 0.2 + 1.4 * Math.sqrt(high), top = (n.state.tide ?? 0) + reach;
    run = smooth(top, top - reach * 0.7, y);
  }
  return clamp(Math.max(rain, run, smooth(150, 250, linear8(land.damp, nx, nz, u, v)) * 0.6));
}
/** How much of a puddle there is at a place, 0 none to 1 its middle: on level ground after rain, more of it as `Lying.pools` rises. */
export function puddleAt(land: Land, x: number, z: number, n: Now): number {
  const { pools } = n.lying;
  if (pools <= 0 || waterAt(land, x, z, n)) return 0;
  const up = normalAt(land, x, z)[1];
  if (up < LEVEL[0] || roofed(land, x, z)) return 0;
  const p = local(land).puddles;
  return smooth(LEVEL[0], LEVEL[1], up) * filled(0.5 + 0.5 * HOLLOWS.reduce((a, [long, by]) => a + p(x / long, z / long) * by, 0), pools);
}
