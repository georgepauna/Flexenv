// What plants there are. A species is data; a grower (`growers.h`) makes every species of its form.
#pragma once
#include "types.h"

namespace env {

/** All there are, in the order `src/flora/index.ts` brings them: what the library has is there from the first call. Each stays where it is when more are registered. */
const std::deque<Species>& SPECIES();
/** A project's own, before the first place is made. */
void registerSpecies(const List<Species>& list);

}  // namespace env
