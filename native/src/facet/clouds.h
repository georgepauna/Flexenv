// A heap of cloud as flat triangles: heads one over and beside another on a level foot, under one skin.
#pragma once
#include "../base.h"

namespace env::facet {

/** How many heaps there are that are not alike. */
inline constexpr int HEAPS = 6;
struct CloudFacets {
  /** Three a vertex: where it is, about 1 out from its middle and its foot at 0; and of the triangle whose first corner it is the middle, and the way it faces. */
  Floats at, mid, way;
  /** One a vertex: how light that triangle is beside others. */
  Bytes tone;
  List<uint16_t> index;
};
FIELDS(CloudFacets, at, mid, way, tone, index)
/** `cuts` 2 for one near by, 1 for one far off. */
CloudFacets cloudFacets(int which, int cuts);

}  // namespace env::facet
