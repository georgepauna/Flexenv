// How a land goes underfoot as it is now, with all that was built on it. Everything that looks for a way or a place over the
// whole of a land (`reach`, `routeFor`, `sitesFor`, the marks) reads this and never asks the ground itself, which would take a second.
#pragma once
#include "wild.h"

namespace env::game {

const Going& goingOf(const Land& land);

}  // namespace env::game
