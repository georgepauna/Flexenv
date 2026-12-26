// The ground as big flat triangles, each a patch of one colour: a net whose points lie loose, so that no two triangles are alike and no row of
// them is straight. A net twice as wide goes with every doubling of the distance, and every triangle knows the one it becomes a part of there:
// its points slide to their places on that and its colour to that one's, so that a change of level is a slow one and leaves no crack.
#pragma once
#include "../land/types.h"

namespace env::facet {

/** Squares along the side of a tile, whatever its level; and along that of a block, the least of it that is drawn or left out by itself. */
inline constexpr int SIDE = 16, BLOCK = 4;
/** How far a point lies from where a regular net has it, along x and along z, in squares: with a little more a triangle could turn over. */
inline constexpr double LOOSE = 0.24;
/** No level is higher than this: which way a square is cut goes by those over it. */
inline constexpr int HIGHEST = 18;

/** Metres along a square of a level. Below level 0 squares are finer than those that are walked. */
double stepOf(const Land& land, int level);
/** The level whose squares are about half a metre, or the first above it that the land has something to say to. */
int finestOf(const Land& land);
/** What is told of a triangle, by its number: which way it faces, its middle, and small numbers. */
struct GroundFacets {
  /** Three a vertex: metres from the tile's corner along x and z, and over the sea; and where that is on the net of the next level. */
  Floats at, to;
  /** Two a vertex: where a regular net has it, in squares from the tile's corner. How far off that is says how far it has gone to the next level: the same for both tiles that share it. */
  Bytes grid;
  /**
   * What follows is of the triangle whose first corner the vertex is; no two triangles have the same first corner, and what other vertices hold here nobody reads.
   * The middle of the triangle, as `at` has places, and that of the one it goes into.
   */
  Floats mid, over;
  /** Four a vertex, -1 to 1 in 16 bits: x and z of the way it faces, and of the way the next one does. */
  List<int16_t> normal;
  /** Eight a vertex, four of the triangle and four of the next one: its surface, by its place in `SURFACE_IDS`; how light and how warm it is beside others; how far it goes towards the surface's other colour. */
  Bytes kind;
  /** As `mesh::Lies` has them, four of the triangle and four of the next one: how things lie; and the place. The place's second number is how much of the wood over it is drawn by nobody else. */
  Bytes lies, place;
  /** Three a triangle, the first its own. The blocks follow one another as `z` does (0, 1 over 2, 3, and so on inward); `blocks` says where each begins, and the end. */
  List<uint16_t> index;
  List<int> blocks;
  double low = 0, high = 0;
};
GroundFacets groundFacets(const Land& land, const Tile& tile);

}  // namespace env::facet
