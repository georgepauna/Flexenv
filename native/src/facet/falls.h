// What comes down where a river falls, as big flat triangles, and what leaps up at its foot. Its triangles stand still: the light and the dark
// of them run down it as fast as water falls.
#pragma once
#include "../land/types.h"

namespace env::facet {

/** Every triangle has three corners that are no other's. */
struct FallFacets {
  /** Three a vertex: where it is; the middle of its triangle; and the way that faces, or for a splash the way it leaps, m/s. */
  Floats at, mid, way;
  /** Two a vertex: seconds that the water has been falling when it is there; or for a splash how many a leap takes, and how much of one it is ahead of others, 0 to 1. */
  Floats down;
  /** Two a vertex: how light it is beside others, and 1 for a splash. */
  Bytes tone;
  /** Six a fall: its first vertex and how many are its own, the middle of it and how far round that it reaches. */
  Doubles each;
};
FIELDS(FallFacets, at, mid, way, down, tone, each)
FallFacets fallFacets(const Land& land);

}  // namespace env::facet
