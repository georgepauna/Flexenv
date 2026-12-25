// What grows low, and what is strange: grass, flowers, crops, what stands in water, and what grows on no world of ours.
#pragma once
#include "../types.h"

namespace env::flora::ground {

/** The forms made here, each with its grower, in the order of `grass`, `flowers`, `crops`, `wet` and `strange`. */
const Named<Grower>& GROWERS();

}  // namespace env::flora::ground
