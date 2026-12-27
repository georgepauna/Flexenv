// Water as a mesh of loose triangles, cut from the same net as the ground: a triangle at a level is where its tile of ground is, and turns into the
// next one with the distance as that does. Where the ground comes through it is its shore, which so is as angular as the ground.
#pragma once
#include "../land/types.h"

namespace env::facet {

/** How many ways round a point on water it is told how high what stands there is: the first along +x, the next a turn towards +z. */
inline constexpr int WAYS = 8;
struct WaterFacets {
  /** As `GroundFacets` has them. */
  Floats at, to;
  Bytes grid;
  /** Two a vertex: metres down to the bed, there and where it goes on the next level. And two: how it runs, m/s. */
  Floats depth, flow;
  /** Four a vertex: whose it is (0 the sea's, 1 a lake's, 2 a river's, 3 dug), what its bed is of, by its place in `SURFACE_IDS`, and two numbers of its own. */
  Bytes kind;
  /** `WAYS` a vertex: how high land and trees stand over it that way, by the tangent `t` of it as t / (1 + t); and how much of that is trees, one for all. */
  Bytes around, trees;
  List<uint16_t> index;
  List<int> blocks;
  double low = 0, high = 0;
};
FIELDS(WaterFacets, at, to, grid, depth, flow, kind, around, trees, index, blocks, low, high)
/** Nothing in it where there is no water. */
WaterFacets waterFacets(const Land& land, const Tile& tile);

}  // namespace env::facet
