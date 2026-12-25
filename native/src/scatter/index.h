// What is strewn over the land, plot by plot. What stands where comes from the rules (`rules.ts`), which know the wild land
// alone; here it is set on the ground as it is now, with the rows of the fields, their hedges, and what somebody put there,
// and without what was built on or taken away.
#pragma once
#include "../fields/index.h"
#include "../land/types.h"
#include "held.h"
#include "types.h"

namespace env::scatter {

/** What stands in a plot: of a layer, by the plot's number along x and along z. Kept, and the same one to whoever asks again. */
StrewnPtr strew(const Land& land, const Layer& layer, int px, int pz);
/** What of a layer has its foot within `r` metres of a place, the nearest first. */
List<Standing> thingsNear(const Land& land, const Layer& layer, double x, double z, double r);
/** The thing of an id as `idOf` gives it, or nothing if it does not stand there now. */
Opt<Standing> thingOf(const Land& land, const Str& id);
/** How much of the sky the crowns of a place shut out, 0 to 1, and how high they stand, metres: from how the woods are laid out and not from the trees, so that far country can be painted by it. */
V2 treesOver(const Land& land, double x, double z);

}  // namespace env::scatter
