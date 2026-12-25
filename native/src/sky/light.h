// The light of a moment: where the sun, the moon and other bodies stand, what the air makes of their light, what clouds and
// haze leave of it, and how far an eye opens to it.
#pragma once
#include "../model.h"
#include "types.h"

namespace env::sky {

Daylight daylight(const Model& model, const State& s);

}  // namespace env::sky
