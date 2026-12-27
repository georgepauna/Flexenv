// The sky as half a ball, and what closes it below: its colours at its points, a cloth of triangles over it (`shards.h`).
#pragma once
#include "../base.h"

namespace env::facet {

struct SkyFacets {
  /** Three a vertex: the way there from the eye, a unit vector. */
  Floats at;
  /** Two a vertex: where that is on the cloth, in ways between two of its points. */
  Floats on;
  List<uint16_t> index;
};
FIELDS(SkyFacets, at, on, index)
/** Always the same two: `shut`, for a sky that is all cloud. */
SkyFacets skyFacets(bool shut = false);

}  // namespace env::facet
