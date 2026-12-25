// The surfaces there are, by name. What each looks like is painted by the makers beside this; a map, a sound and a foot need no picture.
#pragma once
#include "types.h"

namespace env::surface {

const List<SurfaceInfo>& SURFACE_INFO();
const List<Str>& SURFACE_IDS();
/** The place of a surface in `SURFACE_INFO`, by its id. */
const Named<int>& SURFACE_AT();
const SurfaceInfo& surfaceInfo(std::string_view id);
/** What breaks off a rock and lies about under it is of that rock's colour: the loose surface (`gravel`, `pebbles`, `scree`) that goes with a stone. */
Str looseOf(std::string_view loose, std::string_view stone);
/** The loose surface that another is a colour of; any other surface is its own. */
Str uncoloured(const Str& id);

}  // namespace env::surface
