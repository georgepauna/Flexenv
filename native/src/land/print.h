#pragma once
#include "types.h"

namespace env::land {

/** Sixteen hexadecimal digits that stand for a land: every raster to its last bit, the rivers and the lakes. Two machines that made the same land print the same. What was built on it and what was felled (`works` and `gone` of its model) is not in them. */
Str printOf(const Land& land);

}  // namespace env::land
