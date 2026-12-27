// Trees with a trunk and boughs: broadleaves, conifers and dead ones.
#pragma once
#include "../types.h"

namespace env::flora::trees {

/** The forms made here, each with its grower: `boughs`, `tiers`, `forks` and `stubs`. */
const Named<Grower>& GROWERS();
/** From afar a season without leaves is the brown of its twigs, so that a bare wood is a haze and not a gap. */
/** Whether one looks into a tree from below in a look and sees its boughs: then its shadow is that of another shape (`PlantOptions::shade`). */
bool showsBoughs(const Species& s, int variant, const Look& look);
inline constexpr const char* HAZE = "#685c44";

}  // namespace env::flora::trees
