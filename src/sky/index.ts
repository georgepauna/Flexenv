// The moment: the light of an hour, the weather by name, the wind, what lies on the land and how the sea stands. A game keeps
// a `State` and settles it once a frame (`now`); every question that depends on the moment takes the `Now` it gives.
import type { V2 } from '../geom';
import type { Model } from '../model';
import { EARTH } from './heavens';
import { daylight } from './light';
import { lyingOf } from './lying';
import type { Now, State, Weather, Wind } from './types';
import { swellOf } from './waves';
import { weatherAt, WEATHERS } from './weather';
import { windOf } from './wind';

export * from './types';
export { capped, SKY_GLSL, skyAt } from './dome';
export { EARTH, HEAVENS, heavensOf, moonAge, starsTurn, sunAt } from './heavens';
export { daylight } from './light';
export { frozenAt, lyingOf, puddleAt, roofed, snowAt, snowLies, wetAt } from './lying';
export { calmAt, calmOver, swellOf, TRAINS, waveAt, WAVE_GLSL, WAVE_LOOP, waveHeight, waveNormal, waveNormalOver, waveOver, waveTable, waveTime } from './waves';
export { blend, weatherAt, WEATHERS } from './weather';
export { GUST_GLSL, GUST_LOOP, gustAt, sweptBy, windOf } from './wind';
export { snowLine, warmthOn } from './year';

const NUMBERS = ['cloud', 'dark', 'hard', 'sight', 'lies', 'wind', 'gusts', 'thunder'] as const;
/** What a caller may say of a state: any part of it, the weather by name. */
export type StateLike = Partial<Omit<State, 'weather'>> & { weather?: string | Weather };
export function stateOf(model: Model, from: StateLike = {}): State {
  const { weather: named, ...rest } = from, w = named ?? model.state.weather, weather = typeof w === 'string' ? WEATHERS[w] : w;
  if (!weather) throw new Error(`no weather "${w}": there are ${Object.keys(WEATHERS).join(', ')}`);
  const s: State = { ...rest, time: rest.time ?? 0, day: rest.day ?? model.state.day, hour: rest.hour ?? model.state.hour, weather };
  // (one number that is none and all light is none: the picture would be black, and nothing would say why)
  for (const k of ['time', 'day', 'hour'] as const) if (!Number.isFinite(s[k])) throw new Error(`the ${k} of a state is a number, not ${s[k]}`);
  for (const k of NUMBERS) if (typeof weather[k] !== 'number' || Number.isNaN(weather[k])) throw new Error(`a weather's \`${k}\` is a number, not ${weather[k]}: begin with one of WEATHERS and change what you like`);
  if (weather.haze !== undefined && !/^#[0-9a-f]{6}$/i.test(weather.haze)) throw new Error(`a weather's haze is a colour as #rrggbb, not "${weather.haze}"`);
  return s;
}
/** A state settled: all a frame needs. */
export function now(model: Model, s: State): Now {
  const wind = windOf(model, s);
  return { state: s, light: daylight(model, s), wind, lying: lyingOf(model, s), swell: swellOf(model, wind) };
}
/** Where the clouds are some seconds later. */
export const blown = ({ to, speed, drift: [x, z] }: Wind, seconds: number): V2 => [x + to[0] * speed * seconds, z + to[1] * speed * seconds];
export interface AdvanceOptions {
  /** Hours of the day that go by in a second of the game; left out, as fast as real ones. */
  hoursPerSecond?: number;
  /** The weather goes its own way (`weatherAt`); left out, it stays what it is. */
  wander?: boolean;
}
/** The state some seconds later: the clock, the hour and the day go on, and the air by as much as the wind has blown. */
export function advance(model: Model, s: State, seconds: number, o: AdvanceOptions = {}): State {
  const hours = s.hour + seconds * (o.hoursPerSecond ?? 24 / ((model.heavens ?? EARTH).hours * 3600)), days = Math.floor(hours / 24), hour = hours - days * 24, day = s.day + days, wind = windOf(model, s);
  return { ...s, time: s.time + seconds, hour, day, run: wind.run + wind.speed * seconds, drift: blown(wind, seconds), ...(o.wander ? { weather: weatherAt(model, day, hour) } : {}) };
}
