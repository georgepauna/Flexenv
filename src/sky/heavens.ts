// What goes over the sky: the way to the sun, the moon, other worlds' suns and planets, and how the stars are turned. All of
// it is geometry of one ball: a body stands somewhere along the year's path among the stars, the day turns the stars, and
// the latitude leans them.
import type { P3 } from '../geom';
import { atan2, clamp, cos, PI, sin, TAU } from '../maths';
import type { Heavens, Model } from '../model';
import { lightOf } from './tint';
import type { State } from './types';

/** Earth's sky, for what a project leaves open of another world's. The colours are only used where one of them is changed: Earth's own come from its air. */
export const EARTH: Heavens = { air: 1, day: '#3f74c4', edge: '#b9d3ea', dusk: '#f2a565', tilt: 23.44, hours: 24, days: 365.25, gravity: 9.81, bodies: [{ id: 'sun', kind: 'sun', size: 0.53, color: '#fff6ea', light: 1, lag: 0 }, { id: 'moon', kind: 'moon', size: 0.52, color: '#e8e6df', light: 0.026, lag: 12 }] };
const other = (h: Partial<Heavens>): Heavens => ({ ...EARTH, ...h });
/** Skies of other worlds, to ask for by name or to start one's own from. */
export const HEAVENS: Record<string, Heavens> = {
  earth: EARTH,
  /** A small dry planet: thin dusty air, tan by day and blue round a low sun. */
  rust: other({ air: 0.6, day: '#9c7350', edge: '#d9b48c', dusk: '#8fb2d8', tilt: 25.2, hours: 24.6, days: 668.6, gravity: 3.71, bodies: [{ id: 'sun', kind: 'sun', size: 0.35, color: '#fff4e4', light: 0.6, lag: 0 }, { id: 'near', kind: 'moon', size: 0.24, color: '#a89a8c', light: 0.004, lag: 7 }, { id: 'far', kind: 'moon', size: 0.09, color: '#b5a898', light: 0.002, lag: 15 }] }),
  /** Two suns, a white and a small orange one an hour and a half behind. */
  twins: other({ day: '#4d86c0', edge: '#e6cfae', dusk: '#f08350', tilt: 12, hours: 30, days: 410, bodies: [{ id: 'sun', kind: 'sun', size: 0.6, color: '#fff3df', light: 0.8, lag: 0 }, { id: 'ember', kind: 'sun', size: 0.42, color: '#ff9a52', light: 0.32, lag: 1.6 }, { id: 'moon', kind: 'moon', size: 0.8, color: '#d9cfc4', light: 0.03, lag: 13 }] }),
  /** A moon of a great ringed planet, which hangs still in its sky. */
  ringed: other({ day: '#2f8f9c', edge: '#c4e4d2', dusk: '#f0a08c', tilt: 6, hours: 60, days: 180, gravity: 7.4, bodies: [{ id: 'sun', kind: 'sun', size: 0.4, color: '#fff7ec', light: 0.95, lag: 0 }, { id: 'giant', kind: 'planet', size: 17, color: '#d9b083', light: 0.06, lag: 0, rings: true, fixed: [0.5, 0.42, -0.757] }, { id: 'sister', kind: 'moon', size: 1.1, color: '#b8c4cc', light: 0.012, lag: 9 }] }),
  /** No air: black by day, hard light, the stars always out, and a blue planet over the hills. */
  airless: other({ air: 0, day: '#000000', edge: '#000000', dusk: '#000000', tilt: 1.5, hours: 708, gravity: 1.62, bodies: [{ id: 'sun', kind: 'sun', size: 0.53, color: '#ffffff', light: 1.08, lag: 0 }, { id: 'planet', kind: 'planet', size: 1.9, color: '#7fa6cf', light: 0.03, lag: 0, fixed: [-0.45, 0.5, -0.74] }] }),
  /** A dim red sun that never moves, low over the edge of night. */
  locked: other({ air: 1.2, day: '#6a4a5c', edge: '#d98a68', dusk: '#f0603c', tilt: 0, days: 12, gravity: 11, bodies: [{ id: 'sun', kind: 'sun', size: 2.4, color: '#ff8a5a', light: 0.7, lag: 0, fixed: [0.32, 0.26, -0.911] }, { id: 'inner', kind: 'planet', size: 0.9, color: '#b98f7c', light: 0.004, lag: 0, fixed: [-0.62, 0.55, -0.56] }] }),
  /** Violet air, a pale green edge, two moons. */
  violet: other({ day: '#5b45a8', edge: '#cfc0e6', dusk: '#f28fb0', tilt: 18, hours: 20, days: 290, bodies: [{ id: 'sun', kind: 'sun', size: 0.7, color: '#fff1f4', light: 0.95, lag: 0 }, { id: 'pale', kind: 'moon', size: 1.6, color: '#d8e6dc', light: 0.03, lag: 11 }, { id: 'red', kind: 'moon', size: 0.6, color: '#d99a86', light: 0.01, lag: 15.5 }] }),
};
/** Another world's sky from its name, or from whatever of it a request says. */
export function heavensOf(from: string | Partial<Heavens>): Heavens {
  if (typeof from !== 'string') return other(from);
  const h = HEAVENS[from];
  if (!h) throw new Error(`no heavens "${from}": there are ${Object.keys(HEAVENS).join(', ')}`);
  return h;
}

/** Days from one new moon to the next, how far the moon's way leans from the sun's, and days its nodes take to go round. */
const MONTH = 29.530588, LEAN = 0.0898, NODES = 6798.4;
/** How far along the year's path the sun is, radians past the first of spring in the north. The first of January stands at the same share of any world's year. */
export const season = (h: Heavens, at: number): number => {
  if (h.days !== EARTH.days) return (at / h.days - 0.2168) * TAU;
  // (Earth goes faster in January, so its spring and autumn are not half a year apart)
  const far = (at / h.days) * TAU, late = far - 0.05;
  return far - 1.3911 + 0.0334 * sin(late) + 0.0003 * sin(2 * late);
};
/** Kept between a body's place among the stars and its place over the land: the turn of the day, and the lean of axis and latitude. */
interface Turn {
  c: number;
  s: number;
  up: number;
  flat: number;
  ce: number;
  se: number;
}
function turnOf(latitude: number, tilt: number, sun: number, hour: number): Turn {
  const e = (tilt * PI) / 180, f = (latitude * PI) / 180, ce = cos(e), se = sin(e), a = ((hour - 12) / 24) * TAU + atan2(sin(sun) * ce, cos(sun));
  return { c: cos(a), s: sin(a), up: sin(f), flat: cos(f), ce, se };
}
/** From the frame of the equator (x to the first of spring, z to the north pole) to the land's: east, up, south. */
const over = (t: Turn, x: number, y: number, z: number): P3 => {
  const south = x * t.c + y * t.s;
  return [y * t.c - x * t.s, south * t.flat + z * t.up, south * t.up - z * t.flat];
};
/** What stands `along` the year's path and `off` it to the north, radians. */
const onPath = (t: Turn, along: number, off = 0): P3 => {
  const x = cos(off) * cos(along), y = cos(off) * sin(along), z = sin(off);
  return over(t, x, y * t.ce - z * t.se, y * t.se + z * t.ce);
};
/** The way to go towards the sun: at a latitude, on a day, at an hour by the sun (it is highest at 12). North is -Z. */
export function sunAt(latitude: number, day: number, hour: number, h: Heavens = EARTH): P3 {
  const sun = season(h, day + hour / 24);
  return onPath(turnOf(latitude, h.tilt, sun, hour), sun);
}
/** How far the moon has gone from new, 0 to 1 (0.5 is full): the same for all the Earth. */
export const moonAge = (day: number, hour: number): number => {
  const m = (day + hour / 24 + 17.7) / MONTH;
  return m - Math.floor(m);
};
export interface Body {
  id: string;
  kind: 'sun' | 'moon' | 'planet';
  to: P3;
  color: P3;
  size: number;
  full: number;
  light: number;
  rings?: boolean;
}
/** Everything in the sky, the first sun first. */
export function bodiesAt(model: Model, s: Pick<State, 'day' | 'hour'>): Body[] {
  const h = model.heavens ?? EARTH, sun = season(h, s.day + s.hour / 24), t = turnOf(model.climate.latitude, h.tilt, sun, s.hour), out: Body[] = [];
  let first: P3 | undefined;
  for (const b of h.bodies) {
    let to: P3;
    if (b.fixed) to = b.fixed;
    else if (!model.heavens && b.kind === 'moon') {
      const along = sun + moonAge(s.day, s.hour) * TAU;
      to = onPath(t, along, LEAN * sin(along - 2.18 + (s.day / NODES) * TAU));
    } else {
      // (a moon falls behind a little more every day, or it would always show the same face lit)
      const lag = b.lag + (b.kind === 'moon' ? ((s.day + s.hour / 24) * 24) / (MONTH * clamp(b.size, 0.4, 2)) : 0);
      to = onPath(t, sun + (lag / 24) * TAU);
    }
    if (b.kind === 'sun') first ??= to;
    const lit = first ? (1 - (to[0] * first[0] + to[1] * first[1] + to[2] * first[2])) / 2 : 1;
    out.push({ id: b.id, kind: b.kind, to, color: lightOf(b.color), size: b.size, full: b.kind === 'sun' ? 1 : lit, light: b.light, ...(b.rings ? { rings: true } : {}) });
  }
  return out;
}
/**
 * How the stars are turned: a quaternion `[x, y, z, w]` that takes a star's own place (+Y the pole of the north, +X where the
 * sun stands on the first of spring) to the way one sees it. A little farther every night, so winter has other stars than summer.
 */
export function starsTurn(model: Model, s: Pick<State, 'day' | 'hour'>): [number, number, number, number] {
  const h = model.heavens ?? EARTH, t = turnOf(model.climate.latitude, h.tilt, season(h, s.day + s.hour / 24), s.hour);
  const a = over(t, 1, 0, 0), b = over(t, 0, 0, 1), c = over(t, 0, -1, 0), sum = a[0] + b[1] + c[2];
  if (sum > 0) {
    const q = Math.sqrt(sum + 1) * 2;
    return [(b[2] - c[1]) / q, (c[0] - a[2]) / q, (a[1] - b[0]) / q, q / 4];
  }
  if (a[0] > b[1] && a[0] > c[2]) {
    const q = Math.sqrt(1 + a[0] - b[1] - c[2]) * 2;
    return [q / 4, (b[0] + a[1]) / q, (c[0] + a[2]) / q, (b[2] - c[1]) / q];
  }
  if (b[1] > c[2]) {
    const q = Math.sqrt(1 + b[1] - a[0] - c[2]) * 2;
    return [(b[0] + a[1]) / q, q / 4, (c[1] + b[2]) / q, (c[0] - a[2]) / q];
  }
  const q = Math.sqrt(1 + c[2] - a[0] - b[1]) * 2;
  return [(c[0] + a[2]) / q, (c[1] + b[2]) / q, q / 4, (a[1] - b[0]) / q];
}
