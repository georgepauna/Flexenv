// The moment: the light of an hour, the weather by name, the wind, what lies on the land and how the sea stands. A game keeps
// a `State` and settles it once a frame (`now`); every question that depends on the moment takes the `Now` it gives.
#pragma once
#include "dome.h"
#include "heavens.h"
#include "light.h"
#include "lying.h"
#include "types.h"
#include "waves.h"
#include "weather.h"
#include "wind.h"
#include "year.h"

namespace env::sky {

/** What a caller may say of a state: any part of it, the weather by name. */
struct StateLike {
  Opt<double> time, day, hour;
  Opt<std::variant<Str, Weather>> weather;
  Opt<Blows> wind;
  Opt<double> run;
  Opt<V2> drift;
  Opt<double> tide, flood, snow, wet, ice, frost;
};
FIELDS(StateLike, time, day, hour, weather, wind, run, drift, tide, flood, snow, wet, ice, frost)
State stateOf(const Model& model, const StateLike& from = {});
/** A state settled: all a frame needs. */
Now now(const Model& model, const State& s);
/** Where the clouds are some seconds later. */
V2 blown(const Wind& wind, double seconds);
struct AdvanceOptions {
  /** Hours of the day that go by in a second of the game; left out, as fast as real ones. */
  Opt<double> hoursPerSecond;
  /** The weather goes its own way (`weatherAt`); left out, it stays what it is. */
  bool wander = false;
};
/** The state some seconds later: the clock, the hour and the day go on, and the air by as much as the wind has blown. */
State advance(const Model& model, const State& s, double seconds, const AdvanceOptions& o = {});

}  // namespace env::sky
