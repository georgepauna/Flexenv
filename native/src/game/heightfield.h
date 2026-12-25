// The ground of a tile as a grid of heights, for whatever a game reckons its bodies with: the points that are walked and drawn.
// Every square is cut from (i + 1, j) to (i, j + 1): on triangles cut the same way a body rests on what is seen.
#pragma once
#include "../land/types.h"

namespace env::game {

struct Heightfield {
  /** Points along each side, metres between them, and where the least corner is in plan. */
  int n = 0;
  double step = 0;
  V2 at{};
  double low = 0, high = 0;
  /** Row by row along z, each row along x: point (i, j) at `j * n + i`. */
  Floats heights;
  /**
   * What a heightfield cannot be here: a pit is open or a wall stands upright in this tile. The points inside are at the
   * floor, and between them and the points outside it slopes where a wall stands: `groundTriangles` has it as it is.
   */
  bool cut = false;
};
FIELDS(Heightfield, n, step, at, low, high, heights, cut)
Heightfield heightfield(const Land& land, const Tile& tile);
struct Triangles { Floats position; List<uint32_t> index; };
FIELDS(Triangles, position, index)
/**
 * The ground of a tile as triangles, for one a heightfield cannot be (`Heightfield.cut`): cut along the outlines of what was built, level where that is, and open
 * over a pit. The faces of walls and the floors of pits are not in it: `collidersIn` has them. Three numbers a point; three points a triangle, seen from above going round to the left.
 */
Triangles groundTriangles(const Land& land, const Tile& tile);

}  // namespace env::game
