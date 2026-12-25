// What surfaces look like close to: pictures made by rule, that repeat without a seam.
#pragma once
#include "card.h"
#include "colour.h"
#include "ids.h"
#include "types.h"

namespace env::surface {

/** The pictures there are for cards. A twig, a frond or a blade stands with its foot at the middle of the lower edge. */
const List<Str>& LEAF_SHAPES();
SurfaceMaps surfaceMaps(const Str& id, const MapOptions& o);
LeafPicture leafPicture(const Str& shape, const MapOptions& o);

}  // namespace env::surface
