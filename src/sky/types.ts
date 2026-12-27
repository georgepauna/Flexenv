// The hour, the day of the year and the weather: what changes while a game runs. None of it changes the land. A game keeps a
// `State`; `now` settles it once a frame into a `Now`, and every question that depends on the moment (how deep the snow
// lies, whether a lake bears, how high a wave stands) takes that, in the core and in the shaders alike.
import type { P3, V2 } from '../geom';

export interface Weather {
  /** How much of the sky is cloud, 0 to 1, and how thick and dark that cloud is. */
  cloud: number;
  dark: number;
  /** What falls, and how hard, 0 to 1. */
  falls: 'none' | 'rain' | 'snow' | 'hail' | 'dust' | 'ash' | 'spores' | 'embers';
  hard: number;
  /** How far one sees on level ground, metres; how thick it lies in hollows (0 even, 1 only there) and of what colour, where it is not the sky's. */
  sight: number;
  lies: number;
  haze?: string;
  /** How much of its colour that haze has, 0 to 1; left out, all of it. */
  tints?: number;
  /** Beside the wind of the place: how strong, and how gusty, 0 to 1. */
  wind: number;
  gusts: number;
  thunder: number;
}
/** What a game keeps and sends: plain JSON. Two machines with the same model and state see the same waves. */
export interface State {
  /** Seconds on the game's own clock, the same on every machine of it. Waves go by it. */
  time: number;
  /** Day of the year, 0 to 365, 0 the first of January. It may run on past the end of the year: the seasons go round by it, and the moon and the weather simply go on. */
  day: number;
  /** Hour of the day by the sun, 0 to 24. */
  hour: number;
  weather: Weather;
  /** The wind, where it is not the place's own: the way it blows to, a unit vector, and m/s. */
  wind?: { to: V2; speed: number };
  /** Metres of air gone by since the clock began: gusts, clouds and rain go by it, never by time times speed, which would jump when the wind changes. Left out, as if this wind had blown all along. */
  run?: number;
  /** Metres the clouds have gone by now, along x and z: with the air, and as the wind turns they turn from where they are. Left out, as if this wind had blown all along. */
  drift?: V2;
  /** Metres the sea stands over its mean, and rivers and their lakes over theirs. */
  tide?: number;
  flood?: number;
  /** Lying snow on level open ground at the sea's height, metres. Left out, the season's own. */
  snow?: number;
  /** How wet everything is, 0 to 1, and how thick ice lies on still water, metres. Left out, what weather and season make them. */
  wet?: number;
  ice?: number;
  /** How much hard frost lies on the ground and on what is low on it, 0 to 1: white on the edges of grass and on earth, with the ground to be seen through it. The sun takes it off the slopes that it shines on. Left out, none. */
  frost?: number;
}
/** What a clear sky is made of just now: all that `skyAt` and the shader beside it need to colour any part of it. */
export interface Sky {
  /** The one or two brightest lights that shine through the air: the way to each (it may stand under the horizon), and its light over the air. */
  lights: { to: P3; light: P3 }[];
  /** What a kilometre of air at the sea's height scatters of red, green and blue; the same of haze; and what haze takes from a ray in all. */
  ray: P3;
  mie: P3;
  lost: P3;
  /** How much ozone lies overhead, 1 as on Earth: it is what makes dusk blue. */
  ozone: number;
  /** What it is all multiplied by, as an eye opens at dusk. */
  gain: number;
  /** The brightest any part of it is told to be, its colour kept: round a low sun it would be past all that a picture can show. */
  most: number;
  /** What is there without any light: overhead, and at the edge. */
  night: P3;
  edge: P3;
  /** Another world's own colours, each for the brightness the air gives: overhead, at the edge, round a low sun, and how low the sun is, 0 to 1. */
  own?: { day: P3; edge: P3; dusk: P3; low: number };
}
/**
 * The light there is: plain numbers, for any engine's lamps. Colours are linear, 1 a white sheet in full sun. By night, and
 * already at dusk, there is told to be more light than a meter would find, or no screen could show it: a full moon is
 * about a fortieth of the sun and not a four hundred thousandth, and a lamp or a fire is chosen beside that.
 */
export interface Daylight {
  /** The way to go towards the main light, the sun's or at night the moon's, a unit vector, and its light. */
  to: P3;
  sun: P3;
  night: boolean;
  /** Everything in the sky: suns, moons, planets. `full` is how much of its face is lit, `size` degrees across. */
  bodies: { id: string; kind: 'sun' | 'moon' | 'planet'; to: P3; color: P3; size: number; full: number; rings?: boolean }[];
  /** Other suns that are up, as `to` and `sun`. */
  others: { to: P3; sun: P3 }[];
  /** The light of the sky from above and what the ground throws back from below. */
  above: P3;
  below: P3;
  /** The sky's colour overhead and at its edge, away from the sun and towards it. */
  zenith: P3;
  horizon: P3;
  glow: P3;
  /** The clear sky behind the clouds, for a shader; and how bright a cloud is where the sun is on it, and underneath; and one of ice eight kilometres up, which has the sun when it is down for the land. */
  sky: Sky;
  cloud: { lit: P3; shade: P3; high: P3 };
  /** The air between: its colour, how much of a thing is gone in it at each metre, how much sooner or later than that its red, green and blue go (blue first in clean air: that is why far hills are blue), and how fast it thins with height (a metre). */
  fog: { color: P3; dense: number; hue: P3; thins: number };
  /** The same under water. */
  under: { color: P3; dense: number; /** How much of the red, green and blue that comes from above is gone at each metre down. */ fades: P3 };
  /** How many stars are seen, 0 to 1, and how strong a glow the northern lights are. */
  stars: number;
  aurora: number;
  /** What to multiply light by to show it as an eye would see it. */
  expose: number;
}
export interface Wind {
  /** The way it blows to, in plan, a unit vector; m/s; how gusty; metres of air gone by; and how far that has carried the clouds, metres along x and z. */
  to: V2;
  speed: number;
  gusts: number;
  run: number;
  drift: V2;
}
/** What lies on the land for now. */
export interface Lying {
  /** Metres of snow on level open ground at the snow line and above it, and how high the line is, metres over the sea: below it none lies. */
  snow: number;
  line: number;
  /** 0 to 1: how wet things are, and how much of level ground is under puddles. */
  wet: number;
  pools: number;
  /** Ice on still water at the sea's height, metres. */
  frozen: number;
  /** Where the year is, 0 to 4: 0 the first of spring, 1 of summer, 2 of autumn, 3 of winter. Turned over south of the equator, still near it. */
  year: number;
}
/**
 * The waves of open water as a sum of trains, the longest first: `way` two numbers a train, `k` radians a metre, `w` radians a second, `high`
 * metres from the middle to a crest. `way`, `k` and `w` come from the model alone and only `high` follows the wind, so a
 * change of weather never throws a boat; each `w` goes a whole number of times into `loop` seconds, so a clock of days is
 * no trouble to a shader. Water only rises and falls: nothing is moved sideways, so what floats is found with one sum.
 */
export interface Swell {
  way: Float32Array;
  k: Float32Array;
  w: Float32Array;
  high: Float32Array;
  loop: number;
}
export interface Now {
  state: State;
  light: Daylight;
  wind: Wind;
  lying: Lying;
  swell: Swell;
}
