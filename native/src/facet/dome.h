// The sky as flat triangles: a half ball cut into pieces of about four degrees that lie as loose as the ground's, and what closes it below.
#pragma once
#include "../base.h"

namespace env::facet {

struct SkyFacets {
  /** Three a vertex: the way there from the eye, a unit vector; and the way to the middle of the triangle whose first corner it is (each has one of its own). */
  Floats at, mid;
  /** Two a vertex: how light and how warm that triangle is beside others. */
  Bytes tone;
  List<uint16_t> index;
};
/** The same sky every time. */
SkyFacets skyFacets(uint32_t seed);
/** Gives every triangle a first corner that is no other's: the corners of a mesh and three a triangle in, the points it stands for (some twice) and the triangles in their new numbers out. The first of a triangle's new three is its own. */
struct Owned { List<int> from, index; };
Owned ownCorners(int points, const List<int>& index);

}  // namespace env::facet
