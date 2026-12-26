// The net that ground and water of the faceted look are cut from: at each level a lattice whose points lie loose, each square cut one way or the
// other, so that four triangles of a level are one of the next.
#pragma once
#include "../land/types.h"
#include "ground.h"

namespace env::facet {

/** The seed of a level's chances. */
uint32_t netSeed(const Land& land, std::string_view of, int level);
/** A stretch of a net, `n` squares a side: its points, row by row, and how each square is cut. */
struct Net {
  int level = 0, i0 = 0, j0 = 0, n = 0;
  double s = 0;
  /** (n + 1) x (n + 1) places in plan; and of n x n squares whether each is cut from (i, j) to (i + 1, j + 1), or else from (i + 1, j) to (i, j + 1). */
  Doubles x, z;
  Bytes cut;
  /** The three points of the triangle `t` (0 or 1) of a square, seen from above the way the clock does not go. */
  std::array<int, 3> corners(int i, int j, int t) const {
    const int a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    return cut[j * n + i] ? (t ? std::array{a, d, b} : std::array{a, c, d}) : (t ? std::array{b, c, d} : std::array{a, c, b});
  }
  /** Which triangle of the next net (its number there, two to a square) one of this lies in. */
  int over(const Net& up, int i, int j, int t) const;
  /** The two points of the next net that a point of this lies between there; twice the same where it is one of them. */
  std::array<int, 2> between(const Net& up, int i, int j) const;
};
Net netOf(const Land& land, int level, int i0, int j0, int n);

}  // namespace env::facet
