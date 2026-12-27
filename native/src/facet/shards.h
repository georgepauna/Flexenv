// A cloth of small triangles that goes on over all its sides without a seam. A mesh cannot have as many triangles as a painter lays side by side, but it need not: a renderer lays this over what is one flat
// piece to it, as large as triangles are to be seen there. Each of them has a tone of its own, which grows from one of its sides to the other; and told apart from that, so that one may take less of it, paint: short dabs as of a dry brush on canvas, and here and there a crease along an edge.
#pragma once
#include "../base.h"

namespace env::facet {

/** Points along a side of it, as they would stand in rows; a triangle's edge is about 1.2 of the ways between two of them. */
inline constexpr int CLOTH = 20;
/** What tells a pixel that the place its triangle goes by is itself; one more is the next pixel. In whole pixels, so that all of a triangle are told the very same place. */
inline constexpr int HERE = 128;
/** By how much paint may make it lighter or darker than it is without. */
inline constexpr double PAINT = 0.25;
struct ShardCloth {
  /** Pixels along a side. */
  int side = 0;
  /**
   * Four a pixel, row by row. How light it is on the screen beside what lies there (128: as light); how much lighter or darker the paint makes that (128: not at all, 0 and 255: by `PAINT`); and, along and
   * across, how many pixels it is from this one (`HERE`: none) to the one whose light and colour all of its triangle has: somewhere about its middle, but not just there, so that where two surfaces meet some triangles are of the one and some of the other.
   */
  Bytes data;
};
FIELDS(ShardCloth, side, data)
/** The same cloth every time. `side`: how many pixels it has along a side; with more than some 1200 a middle can lie farther off than a byte tells. */
ShardCloth shardCloth(int side);

}  // namespace env::facet
