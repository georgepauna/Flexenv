// The course of the year: how warm a day is, where the season stands, and how much snow and ice a winter has laid by it. The
// snow is reckoned day by day for a stair of heights over two years, once for a model; a frame only looks it up.
import { clamp, cos, lerp, smooth, TAU } from '../maths';
import type { Model } from '../model';
import { EARTH, season } from './heavens';

const heavens = (m: Model) => m.heavens ?? EARTH;
/** North 1, south -1, and nothing between where there is no summer to speak of. */
const side = (m: Model): number => (heavens(m).tilt < 4 ? 0 : clamp(m.climate.latitude / 10, -1, 1));
/** How warm the days are at the sea's height at a time of the year, °C: the greatest heat is a month behind the highest sun. */
export const warmthOn = (m: Model, day: number): number => m.climate.warmth + m.climate.swing * side(m) * cos((day / heavens(m).days - 0.553) * TAU);
/**
 * Where the year stands for what grows, 0 to 4 (`Lying.year`). In a cold country spring comes late and autumn early; near the
 * equator it is always summer.
 */
export function yearAt(m: Model, day: number): number {
  const s = side(m);
  if (Math.abs(s) < 1) return 1.5;
  const turn = (season(heavens(m), day) / TAU) * 4 + (s < 0 ? 2 : 0), y = turn - 0.28 * clamp((10 - m.climate.warmth) / 10, -0.5, 1) * cos((turn / 4) * TAU);
  const at = y - Math.floor(y / 4) * 4;
  // (leaves come with the spring but are down a month before midwinter)
  return at + 0.3 * smooth(2, 2.72, at) * smooth(4, 2.9, at);
}

const STAIR = 300, LOW = -1500, STEPS = 25, PARTS = 73;
interface Winter {
  snow: Float32Array;
  ice: Float32Array;
}
const kept = new WeakMap<Model, Winter>();
/** Metres of settled snow, and of ice on still water, at each height of the stair and each seventy-third of the year. */
function winterOf(m: Model): Winter {
  let w = kept.get(m);
  if (w) return w;
  w = { snow: new Float32Array(STEPS * PARTS), ice: new Float32Array(STEPS * PARTS) };
  const warm = Float64Array.from({ length: PARTS * 5 }, (_, d) => warmthOn(m, (d / (PARTS * 5)) * heavens(m).days)), falls = 4.5 * m.climate.rain;
  for (let j = 0; j < STEPS; j++) {
    // (begun in the warmest of the year; what still lies after a year of it is there to stay)
    let water = 0, ice = 0;
    const from = m.climate.latitude < 0 ? 20 : 200;
    for (let q = 0; q < PARTS * 10; q++) {
      const d = (from + q) % (PARTS * 5), t = warm[d] - ((LOW + j * STAIR) / 1000) * 6.5;
      water = clamp(water + falls * clamp(1 + t / 40, 0.4, 1) * smooth(2.5, -1.5, t) - 3 * Math.max(0, t + 1), 0, 1400);
      // (ice grows by the root of the frost there has been, and thaws by the warmth)
      ice = Math.max(0, t < -0.5 ? Math.sqrt(ice * ice - 0.0007 * (t + 0.5)) : ice - 0.007 * (t + 0.5));
      if (d % 5 === 0) (w.snow[(d / 5) * STEPS + j] = water * 0.0024), (w.ice[(d / 5) * STEPS + j] = Math.min(ice, 2.5));
    }
  }
  kept.set(m, w);
  return w;
}
function look(m: Model, table: Float32Array, day: number, height: number): number {
  const y = day / heavens(m).days, a = (y - Math.floor(y)) * PARTS, i = Math.min(Math.floor(a), PARTS - 1), h = clamp((height - LOW) / STAIR, 0, STEPS - 1.001), j = Math.floor(h), row = (r: number): number => lerp(table[r * STEPS + j], table[r * STEPS + j + 1], h - j);
  return lerp(row(i), row((i + 1) % PARTS), a - i);
}
/** Metres of snow the season has laid on level open ground so high over the sea, and of ice on still water there. */
export const snowOn = (m: Model, day: number, height: number): number => look(m, winterOf(m).snow, day, height);
export const iceOn = (m: Model, day: number, height: number): number => look(m, winterOf(m).ice, day, height);
/** How high over the sea snow begins to lie, metres; past the top of the stair, none does. */
export function snowLine(m: Model, day: number): number {
  const thin = 0.06, { snow } = winterOf(m);
  let below = look(m, snow, day, LOW);
  if (below >= thin) return LOW;
  for (let j = 1; j < STEPS; j++) {
    const v = look(m, snow, day, LOW + j * STAIR);
    if (v >= thin) return LOW + (j - 1 + (thin - below) / (v - below)) * STAIR;
    below = v;
  }
  return LOW + STEPS * STAIR;
}
