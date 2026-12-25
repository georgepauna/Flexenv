// Plants: what there is, how much room one takes, and its shape in a look.
#pragma once
#include "growers.h"
#include "registry.h"
#include "types.h"

namespace env::flora {

/** It stays where it is: a pointer to it may be kept. */
const Species& speciesOf(std::string_view id);
/** What one takes up, whatever the look: the same each time it is asked for, and it stays where it is. */
const Plant& plantOf(const Str& species, int variant);
Mesh plantMesh(const Str& species, int variant, const PlantOptions& o);

}  // namespace env::flora
