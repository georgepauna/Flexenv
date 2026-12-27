// The wind, and its gusts: long uneven fronts that travel over the land with the air. Grass, water, flags and a game's own
// sails lean by one rule, in the core and in every shader.
#pragma once
#include "../model.h"
#include "types.h"

namespace env::sky {

/** After this many metres of air the gusts are the same again: a shader is given `run` less whole times of it. */
inline constexpr double GUST_LOOP = 4096;
Wind windOf(const Model& model, const State& s);
/** How hard it blows at a place just now, beside the wind's own speed: about 1 on the whole, more in a gust, less behind it, never under 0. */
double gustAt(const Wind& wind, double x, double z);
inline double gustAt(const Now& n, double x, double z) { return gustAt(n.wind, x, z); }
/** What the gusts do to all that the air carries, wherever it is: metres it has come by them beside the steady wind, and how hard it blows on it just now, about 1 on the whole. (By the fronts as they pass one place, so that it follows from the state how far it is; an eye that walks does not drag it along.) */
std::array<double, 2> sweptBy(const Wind& wind);
/** The same for a shader: `gustAt(place.x, place.z, wind's way x, z, run less whole loops, gusts)`. */
const Str& GUST_GLSL();

}  // namespace env::sky
