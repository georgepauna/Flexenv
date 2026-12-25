// Weather by name, one weather on its way to another, and the weather a country has by itself: spells of some hours that
// follow from the climate, the season and the seed, the same for whoever asks, so a game may just let the clock run.
#pragma once
#include "../model.h"
#include "types.h"

namespace env::sky {

/** Sight is what a weather station would write down: the farthest dark hill one can still tell from the sky. Clean air reaches up a kilometre and more, so it lies even. */
const Named<Weather>& WEATHERS();
/** One weather `t` of the way to another. What falls stops before anything else begins to. */
Weather blend(const Weather& a, const Weather& b, double t);
/** The weather a place has of itself at a time: dry spells and wet ones as its climate has them, snow in the cold, thunder on hot afternoons. */
Weather weatherAt(const Model& m, double day, double hour);

}  // namespace env::sky
