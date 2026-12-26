// What a sky shows besides its air and its clouds, as plain numbers for every renderer: where the stars are and how they are turned
// just now, the suns, moons and planets as large as they are drawn, and its colours as a look shows them.
#pragma once
#include "../look/index.h"
#include "../model.h"
#include "../sky/types.h"

namespace env::paint {

inline constexpr int STARS = 2400;
/** The stars, thicker along the milky way, three numbers each: the way to it; and how bright it is, how warm its light, and when it twinkles. */
struct StarField { Floats at, of; };
FIELDS(StarField, at, of)
StarField starField();

/** A sun, a moon or a planet as a card that is turned to the eye. */
struct BodyTold {
  Str id, kind;
  bool rings = false;
  /** The way to it, and which ways are right and up on the card: unit vectors. */
  P3 to{}, right{}, up{};
  /** Half as wide as it is drawn, at one metre. (Larger than it is: on a screen the true moon is a crumb.) */
  double size = 0;
  P3 color{};
  /** The way to what it has its light from. */
  P3 lamp{};
  double bright = 0;
  /** Whether any of it is over the edge of the sky. */
  bool seen = false;
};
FIELDS(BodyTold, id, kind, rings, to, right, up, size, color, lamp, bright, seen)
struct SkyTold {
  /** The colours of the moment as a look shows them: the haze, towards the sun and away from it, the sky overhead and at its edge, and clouds in the light, underneath and high up. */
  P3 fog{}, glow{}, zenith{}, horizon{}, lit{}, shade{}, high{};
  /** How many stars are seen, how strong a glow the northern lights are, which way the pole is (-1 south of the equator), and whether a sun is up, 0 to 1. */
  std::array<double, 4> night{};
  /** How the stars' own sky is turned: three columns. */
  std::array<P3, 3> turn{};
  /** How much ice and how much fleece there is high up, and how much of a cloud a kilometre of air takes. */
  P3 veils{};
  List<BodyTold> bodies;
  /** Behind what no star is seen, four of them: the way to it, and the cosine of half as wide as it is. */
  List<std::array<double, 4>> hidden;
};
FIELDS(SkyTold, fog, glow, zenith, horizon, lit, shade, high, night, turn, veils, bodies, hidden)
/** `fill`: how much lighter than it is the look keeps shade (`shadeTold`). */
SkyTold skyTold(const Model& model, const Look& look, const Now& n, double fill);

}  // namespace env::paint
