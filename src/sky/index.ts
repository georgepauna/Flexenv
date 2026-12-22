// The moment: the light of an hour, the weather by name, the wind, what lies on the land and how the sea stands. A game keeps
// a `State` and settles it once a frame (`now`); every question that depends on the moment takes the `Now` it gives.
import type { Model } from '../model';
import { EARTH } from './heavens';
import { daylight } from './light';
import { lyingOf } from './lying';
import type { Now, State, Weather } from './types';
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
export { GUST_GLSL, GUST_LOOP, gustAt, windOf } from './wind';
export { snowLine, warmthOn } from './year';

/** What a caller may say of a state: any part of it, the weather by name. */
export type StateLike = Partial<Omit<State, 'weather'>> & { weather?: string | Weather };
export function stateOf(model: Model, from: StateLike = {}): State {
  const { weather: named, ...rest } = from, w = named ?? model.state.weather, weather = typeof w === 'string' ? WEATHERS[w] : w;
  if (!weather) throw new Error(`no weather "${w}": there are ${Object.keys(WEATHERS).join(', ')}`);
  return { time: 0, day: model.state.day, hour: model.state.hour, ...rest, weather };
}
/** A state settled: all a frame needs. */
export function now(model: Model, s: State): Now {
  const wind = windOf(model, s);
  return { state: s, light: daylight(model, s), wind, lying: lyingOf(model, s), swell: swellOf(model, wind) };
}
export interface AdvanceOptions {
  /** Hours of the day that go by in a second of the game; left out, as fast as real ones. */
  hoursPerSecond?: number;
  /** The weather goes its own way (`weatherAt`); left out, it stays what it is. */
  wander?: boolean;
}
/** The state some seconds later: the clock, the hour and the day go on, and the air by as much as the wind has blown. */
export function advance(model: Model, s: State, seconds: number, o: AdvanceOptions = {}): State {
  const hours = s.hour + seconds * (o.hoursPerSecond ?? 24 / ((model.heavens ?? EARTH).hours * 3600)), days = Math.floor(hours / 24), hour = hours - days * 24, day = s.day + days, wind = windOf(model, s);
  return { ...s, time: s.time + seconds, hour, day, run: wind.run + wind.speed * seconds, ...(o.wander ? { weather: weatherAt(model, day, hour) } : {}) };
}
