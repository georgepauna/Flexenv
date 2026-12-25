// What goes over the sky: the way to the sun, the moon, other worlds' suns and planets, and how the stars are turned. All of
// it is geometry of one ball: a body stands somewhere along the year's path among the stars, the day turns the stars, and
// the latitude leans them.
#pragma once
#include "../request.h"
#include "types.h"

namespace env::sky {

/** Earth's sky, for what a project leaves open of another world's. The colours are only used where one of them is changed: Earth's own come from its air. */
const Heavens& EARTH();
/** Skies of other worlds, to ask for by name or to start one's own from. */
const Named<Heavens>& HEAVENS();
/** Another world's sky from its name, or from whatever of it a request says. */
Heavens heavensOf(std::string_view name);
Heavens heavensOf(const SomeHeavens& from);

/** How far along the year's path the sun is, radians past the first of spring in the north. The first of January stands at the same share of any world's year. */
double season(const Heavens& h, double at);
/** The way to go towards the sun: at a latitude, on a day, at an hour by the sun (it is highest at 12). North is -Z. */
P3 sunAt(double latitude, double day, double hour, const Heavens& h = EARTH());
/** How far the moon has gone from new, 0 to 1 (0.5 is full): the same for all the Earth. */
double moonAge(double day, double hour);
struct Body {
  Str id;
  /** `sun`, `moon` or `planet`. */
  Str kind;
  P3 to{}, color{};
  double size = 0, full = 0, light = 0;
  Opt<bool> rings;
};
FIELDS(Body, id, kind, to, color, size, full, light, rings)
/** Everything in the sky, the first sun first. Of the state only its day and its hour. */
List<Body> bodiesAt(const Model& model, const State& s);
/**
 * How the stars are turned: a quaternion `[x, y, z, w]` that takes a star's own place (+Y the pole of the north, +X where the
 * sun stands on the first of spring) to the way one sees it. A little farther every night, so winter has other stars than summer.
 */
std::array<double, 4> starsTurn(const Model& model, const State& s);

}  // namespace env::sky
