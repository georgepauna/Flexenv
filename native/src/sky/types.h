// The hour, the day of the year and the weather: what changes while a game runs. None of it changes the land. A game keeps a
// `State`; `now` settles it once a frame into a `Now`, and every question that depends on the moment (how deep the snow lies, whether a
// lake bears, how high a wave stands) takes that, in the core and in the shaders alike.
#pragma once
#include "../model.h"

namespace env {

struct Weather {
  /** How much of the sky is cloud, 0 to 1, and how thick and dark that cloud is. */
  double cloud = 0, dark = 0;
  /** What falls (`none`, `rain`, `snow`, `hail`, `dust`, `ash`, `spores`, `embers`), and how hard, 0 to 1. */
  Str falls;
  double hard = 0;
  /** How far one sees on level ground, metres; how thick it lies in hollows (0 even, 1 only there) and of what colour, where it is not the sky's. */
  double sight = 0, lies = 0;
  Opt<Str> haze;
  /** How much of its colour that haze has, 0 to 1; left out, all of it. */
  Opt<double> tints;
  /** Beside the wind of the place: how strong, and how gusty, 0 to 1. */
  double wind = 0, gusts = 0, thunder = 0;
};
FIELDS(Weather, cloud, dark, falls, hard, sight, lies, haze, tints, wind, gusts, thunder)
/** What a game keeps and sends: plain JSON. Two machines with the same model and state see the same waves. */
struct State {
  /** Seconds on the game's own clock, the same on every machine of it. Waves go by it. */
  double time = 0;
  /** Day of the year, 0 to 365, 0 the first of January. It may run on past the end of the year: the seasons go round by it, and the moon and the weather simply go on. */
  double day = 0;
  /** Hour of the day by the sun, 0 to 24. */
  double hour = 0;
  Weather weather;
  /** The wind, where it is not the place's own: the way it blows to, a unit vector, and m/s. */
  Opt<Blows> wind;
  /** Metres of air gone by since the clock began: gusts, clouds and rain go by it, never by time times speed, which would jump when the wind changes. Left out, as if this wind had blown all along. */
  Opt<double> run;
  /** Metres the clouds have gone by now, along x and z: with the air, and as the wind turns they turn from where they are. Left out, as if this wind had blown all along. */
  Opt<V2> drift;
  /** Metres the sea stands over its mean, and rivers and their lakes over theirs. */
  Opt<double> tide, flood;
  /** Lying snow on level open ground at the sea's height, metres. Left out, the season's own. */
  Opt<double> snow;
  /** How wet everything is, 0 to 1, and how thick ice lies on still water, metres. Left out, what weather and season make them. */
  Opt<double> wet, ice;
  /** How much hard frost lies on the ground and on what is low on it, 0 to 1: white on the edges of grass and on earth, with the ground to be seen through it. The sun takes it off the slopes that it shines on. Left out, none. */
  Opt<double> frost;
};
FIELDS(State, time, day, hour, weather, wind, run, drift, tide, flood, snow, wet, ice, frost)
/** What a clear sky is made of just now: all that `skyAt` and the shader beside it need to colour any part of it. */
struct Sky {
  struct Lamp { P3 to{}, light{}; };
  struct Own { P3 day{}, edge{}, dusk{}; double low = 0; };
  /** The one or two brightest lights that shine through the air: the way to each (it may stand under the horizon), and its light over the air. */
  List<Lamp> lights;
  /** What a kilometre of air at the sea's height scatters of red, green and blue; the same of haze; and what haze takes from a ray in all. */
  P3 ray{}, mie{}, lost{};
  /** How much ozone lies overhead, 1 as on Earth: it is what makes dusk blue. */
  double ozone = 0;
  /** What it is all multiplied by, as an eye opens at dusk. */
  double gain = 0;
  /** The brightest any part of it is told to be, its colour kept: round a low sun it would be past all that a picture can show. */
  double most = 0;
  /** What is there without any light: overhead, and at the edge. */
  P3 night{}, edge{};
  /** Another world's own colours, each for the brightness the air gives: overhead, at the edge, round a low sun, and how low the sun is, 0 to 1. */
  Opt<Own> own;
};
FIELDS(Sky::Lamp, to, light)
FIELDS(Sky::Own, day, edge, dusk, low)
FIELDS(Sky, lights, ray, mie, lost, ozone, gain, most, night, edge, own)
/**
 * The light there is: plain numbers, for any engine's lamps. Colours are linear, 1 a white sheet in full sun. By night, and already at dusk, there
 * is told to be more light than a meter would find, or no screen could show it: a full moon is about a fortieth of the sun and not a
 * four hundred thousandth, and a lamp or a fire is chosen beside that.
 */
struct Daylight {
  struct Body { Str id, kind; P3 to{}, color{}; double size = 0, full = 0; Opt<bool> rings; };
  struct Other { P3 to{}, sun{}; };
  struct Cloud { P3 lit{}, shade{}, high{}; };
  struct Fog { P3 color{}; double dense = 0; P3 hue{}; double thins = 0; };
  struct Under { P3 color{}; double dense = 0; /** How much of the red, green and blue that comes from above is gone at each metre down. */ P3 fades{}; };
  /** The way to go towards the main light, the sun's or at night the moon's, a unit vector, and its light. */
  P3 to{}, sun{};
  bool night = false;
  /** Everything in the sky: suns, moons, planets. `full` is how much of its face is lit, `size` degrees across. */
  List<Body> bodies;
  /** Other suns that are up, as `to` and `sun`. */
  List<Other> others;
  /** The light of the sky from above and what the ground throws back from below. */
  P3 above{}, below{};
  /** The sky's colour overhead and at its edge, away from the sun and towards it. */
  P3 zenith{}, horizon{}, glow{};
  /** The clear sky behind the clouds, for a shader; and how bright a cloud is where the sun is on it, and underneath; and one of ice eight kilometres up, which has the sun when it is down for the land. */
  Sky sky;
  Cloud cloud;
  /** The air between: its colour, how much of a thing is gone in it at each metre, how much sooner or later than that its red, green and blue go (blue first in clean air: that is why far hills are blue), and how fast it thins with height (a metre). */
  Fog fog;
  /** The same under water. */
  Under under;
  /** How many stars are seen, 0 to 1, and how strong a glow the northern lights are. */
  double stars = 0, aurora = 0;
  /** What to multiply light by to show it as an eye would see it. */
  double expose = 0;
};
FIELDS(Daylight::Body, id, kind, to, color, size, full, rings)
FIELDS(Daylight::Other, to, sun)
FIELDS(Daylight::Cloud, lit, shade, high)
FIELDS(Daylight::Fog, color, dense, hue, thins)
FIELDS(Daylight::Under, color, dense, fades)
FIELDS(Daylight, to, sun, night, bodies, others, above, below, zenith, horizon, glow, sky, cloud, fog, under, stars, aurora, expose)
/** The way it blows to, in plan, a unit vector; m/s; how gusty; metres of air gone by; and how far that has carried the clouds, metres along x and z. */
struct Wind { V2 to{}; double speed = 0, gusts = 0, run = 0; V2 drift{}; };
FIELDS(Wind, to, speed, gusts, run, drift)
/** What lies on the land for now. */
struct Lying {
  /** Metres of snow on level open ground at the snow line and above it, and how high the line is, metres over the sea: below it none lies. */
  double snow = 0, line = 0;
  /** 0 to 1: how wet things are, and how much of level ground is under puddles. */
  double wet = 0, pools = 0;
  /** Ice on still water at the sea's height, metres. */
  double frozen = 0;
  /** Where the year is, 0 to 4: 0 the first of spring, 1 of summer, 2 of autumn, 3 of winter. Turned over south of the equator, still near it. */
  double year = 0;
};
FIELDS(Lying, snow, line, wet, pools, frozen, year)
/**
 * The waves of open water as a sum of trains, the longest first: `way` two numbers a train, `k` radians a metre, `w` radians a second, `high` metres
 * from the middle to a crest. `way`, `k` and `w` come from the model alone and only `high` follows the wind, so a change of weather never throws a
 * boat; each `w` goes a whole number of times into `loop` seconds, so a clock of days is no trouble to a shader. Water only rises and falls:
 * nothing is moved sideways, so what floats is found with one sum.
 */
struct Swell { Floats way, k, w, high; double loop = 0; };
FIELDS(Swell, way, k, w, high, loop)
struct Now {
  State state;
  Daylight light;
  Wind wind;
  Lying lying;
  Swell swell;
};
FIELDS(Now, state, light, wind, lying, swell)

}  // namespace env
