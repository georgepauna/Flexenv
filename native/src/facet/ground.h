// The ground as a mesh of loose triangles: a net whose points lie so that no two triangles are alike and no row of them is straight. A net twice as
// wide goes with every doubling of the distance, and every point knows where it goes on that and what is there, so that a change of level is a
// slow one and leaves no crack. What it is made of and how it lies is told at its points; the small triangles that are seen on it are a cloth's (`shards.h`).
#pragma once
#include "net.h"

namespace env::facet {

struct GroundFacets {
  /** Three a vertex: metres from the tile's corner along x and z, and over the sea; and where that is on the net of the next level. */
  Floats at, to;
  /** Two a vertex: where a regular net has it, in squares from the tile's corner. How far off that is says how far it has gone to the next level: the same for both tiles that share it. */
  Bytes grid;
  /** Four a vertex, -1 to 1 in 16 bits: x and z of the way the land faces there, whatever the triangles do, and of the way it does as the next level has it. */
  List<int16_t> normal;
  /** Four a vertex: what lies there, by its place in `SURFACE_IDS`, and the two things that it becomes half of each; and 1 for a corner of a blade of grass. */
  Bytes kind;
  /** Two a vertex: how far that goes towards its surface's other colour, now and on the next level. */
  Bytes other;
  /** As `mesh::Lies` has them, four of the place and four of the next level's: how things lie; and the place. The place's second number is how much of the wood over it is drawn by nobody else. */
  Bytes lies, place;
  /** Three a triangle. The blocks follow one another as `z` does (0, 1 over 2, 3, and so on inward); `blocks` says where each begins, and the end. */
  List<uint16_t> index;
  List<int> blocks;
  double low = 0, high = 0;
};
FIELDS(GroundFacets, at, to, grid, normal, kind, other, lies, place, index, blocks, low, high)
GroundFacets groundFacets(const Land& land, const Tile& tile);

}  // namespace env::facet
