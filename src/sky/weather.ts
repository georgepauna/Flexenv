// Weather by name, one weather on its way to another, and the weather a country has by itself: spells of some hours that
// follow from the climate, the season and the seed, the same for whoever asks, so a game may just let the clock run.
import { clamp, exp, lerp, log, smooth } from '../maths';
import type { Model } from '../model';
import { worldOf } from '../catalogue/worlds';
import { hash, roll2 } from '../rng';
import { mixHex } from './tint';
import type { Weather } from './types';
import { warmthOn } from './year';

const w = (cloud: number, dark: number, sight: number, wind: number, more: Partial<Weather> = {}): Weather => ({ cloud, dark, falls: 'none', hard: 0, sight, lies: 0.2, wind, gusts: 0.3, thunder: 0, ...more });
/** Sight is what a weather station would write down: the farthest dark hill one can still tell from the sky. Clean air reaches up a kilometre and more, so it lies even. */
export const WEATHERS: Record<string, Weather> = {
  clear: w(0.04, 0.05, 70000, 0.8, { gusts: 0.2, lies: 0.03 }),
  fair: w(0.34, 0.12, 45000, 1, { lies: 0.04 }),
  cloudy: w(0.66, 0.3, 32000, 1.1, { gusts: 0.4, lies: 0.05 }),
  overcast: w(1, 0.4, 20000, 1, { lies: 0.07 }),
  drizzle: w(1, 0.45, 7000, 0.9, { falls: 'rain', hard: 0.25, lies: 0.12 }),
  rain: w(1, 0.62, 4500, 1.4, { falls: 'rain', hard: 0.6, gusts: 0.45, lies: 0.15 }),
  downpour: w(1, 0.8, 1300, 1.3, { falls: 'rain', hard: 1, gusts: 0.5, thunder: 0.1 }),
  storm: w(1, 0.95, 4000, 3, { falls: 'rain', hard: 0.9, gusts: 0.85, thunder: 0.6, lies: 0.4 }),
  gale: w(0.72, 0.5, 20000, 3.4, { gusts: 0.8, lies: 0.06 }),
  hail: w(0.95, 0.85, 4000, 2, { falls: 'hail', hard: 0.7, gusts: 0.7, thunder: 0.25, lies: 0.2 }),
  flurries: w(0.8, 0.3, 7000, 0.9, { falls: 'snow', hard: 0.2, lies: 0.1 }),
  snow: w(1, 0.38, 1500, 0.8, { falls: 'snow', hard: 0.55 }),
  blizzard: w(1, 0.42, 130, 3.4, { falls: 'snow', hard: 1, gusts: 0.7, lies: 0.1 }),
  mist: w(0.55, 0.2, 1000, 0.3, { lies: 0.7, gusts: 0.1 }),
  fog: w(0.9, 0.3, 100, 0.2, { lies: 0.35, gusts: 0.05 }),
  haze: w(0.12, 0.1, 10000, 0.7, { haze: '#d6c3a0', lies: 0.08 }),
  dust: w(0.25, 0.2, 2200, 2, { falls: 'dust', hard: 0.4, haze: '#c69c6d', gusts: 0.5 }),
  sandstorm: w(0.5, 0.4, 170, 4, { falls: 'dust', hard: 1, haze: '#c18a52', gusts: 0.7, lies: 0.12 }),
  smog: w(0.75, 0.35, 1600, 0.4, { haze: '#968a6e', gusts: 0.1, lies: 0.3 }),
  ashfall: w(1, 0.75, 1500, 0.8, { falls: 'ash', hard: 0.5, haze: '#7d746c' }),
  embers: w(0.8, 0.6, 2000, 1.8, { falls: 'embers', hard: 0.5, haze: '#8f6a50', gusts: 0.6 }),
  spores: w(0.3, 0.15, 4000, 0.5, { falls: 'spores', hard: 0.5, haze: '#9cc0b0', gusts: 0.15 }),
};

/** One weather `t` of the way to another. What falls stops before anything else begins to. */
export function blend(a: Weather, b: Weather, t: number): Weather {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const same = a.falls === b.falls, near = t < 0.5 ? a : b, of = (k: 'cloud' | 'dark' | 'lies' | 'wind' | 'gusts' | 'thunder'): number => lerp(a[k], b[k], t), hard = same ? lerp(a.hard, b.hard, t) : near.hard * Math.abs(1 - 2 * t);
  const haze = a.haze && b.haze ? mixHex(a.haze, b.haze, t) : (a.haze ?? b.haze);
  return {
    cloud: of('cloud'), dark: of('dark'), falls: near.falls, hard, sight: a.sight === b.sight ? a.sight : exp(lerp(log(Math.max(a.sight, 1)), log(Math.max(b.sight, 1)), t)), lies: of('lies'), wind: of('wind'), gusts: of('gusts'), thunder: of('thunder'),
    ...(haze ? { haze, tints: lerp(a.haze ? (a.tints ?? 1) : 0, b.haze ? (b.tints ?? 1) : 0, t) } : {}),
  };
}

/** Spells to a day: each is one weather, and goes over into the next in its last third. */
const SPELLS = 4;
/** What weather makes of any country; whatever else a world names (smog, spores, ash) comes over it by its share. */
const PLAIN = new Set(['clear', 'fair', 'cloudy', 'overcast', 'rain', 'storm', 'snow']);
/** A number that wanders from 0 to 1 with the spells, about even over the range: `long` spells from one swing to the next. */
function wander(seed: number, i: number, long: number): number {
  const a = Math.floor(i / long), slow = lerp(roll2(seed, a, 0), roll2(seed, a + 1, 0), smooth(0, 1, i / long - a));
  return smooth(0.14, 0.86, slow * 0.68 + roll2(seed, i, 1) * 0.32);
}
function spell(m: Model, seed: number, i: number): string {
  const { rain, warmth } = m.climate, day = (i + 0.5) / SPELLS, warm = warmthOn(m, day), hour = ((i % SPELLS) + SPELLS) % SPELLS, wet = wander(hash(seed, 'wet'), i, 9), blows = wander(hash(seed, 'blows'), i, 7);
  const own = worldOf(m.world ?? '')?.weather ?? [], all = own.reduce((s, [, v]) => s + v, 0);
  let at = wander(hash(seed, 'own'), i, 5);
  for (const [id, v] of own) if (!PLAIN.has(id) && (at -= v / all) < 0) return id;
  // from the wettest down
  const falls = 0.4 * rain * (0.6 + 0.4 * rain), dull = 0.05 + 0.32 * rain, broken = 0.12 + 0.2 * rain, blue = 0.3;
  let u = 1 - wet;
  if (u < falls) {
    u /= falls;
    if (warm < 0.5) return u < 0.12 && blows > 0.6 ? 'blizzard' : u < 0.6 ? 'snow' : 'flurries';
    // (heat makes thunder, and most of it after noon)
    if (u < (warm > 14 ? (hour === 2 ? 0.4 : 0.2) : 0.1)) return warm > 23 && blows < 0.6 ? 'downpour' : 'storm';
    return u < 0.65 ? 'rain' : 'drizzle';
  }
  if (rain < 0.14 && warmth > 5 && blows > 0.93) return blows > 0.985 ? 'sandstorm' : 'dust';
  if (rain > 0.35 && hour < 2 && blows < 0.16 * rain) return blows < 0.04 * rain ? 'fog' : 'mist';
  if (blows > 0.965 && rain > 0.3) return 'gale';
  if ((u -= falls) < dull) return 'overcast';
  if ((u -= dull) < broken) return 'cloudy';
  if ((u -= broken) < blue) return 'fair';
  return rain < 0.3 && warm > 22 && blows < 0.12 ? 'haze' : 'clear';
}
/** The weather a place has of itself at a time: dry spells and wet ones as its climate has them, snow in the cold, thunder on hot afternoons. */
export function weatherAt(m: Model, day: number, hour: number): Weather {
  const at = (day + hour / 24) * SPELLS, i = Math.floor(at), seed = hash(m.seed, 'weather');
  if (m.heavens?.air === 0) return { ...WEATHERS.clear, cloud: 0, wind: 0 };
  const a = WEATHERS[spell(m, seed, i)], b = WEATHERS[spell(m, seed, i + 1)], now = blend(a, b, smooth(0.64, 1, at - i));
  // no two fair days have the same clouds
  const more = lerp(roll2(seed, i, 7), roll2(seed, i + 1, 7), smooth(0, 1, at - i)) - 0.5;
  return { ...now, cloud: clamp(now.cloud + more * 1.6 * now.cloud * (1 - now.cloud)) };
}
