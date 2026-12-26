// The net that ground and water of the faceted look are cut from: at each level a lattice whose points lie loose, each square cut one way or the
// other, so that four triangles of a level are one of the next.
#pragma once
#include "../land/types.h"

namespace env::facet {

/** Squares along the side of a tile, whatever its level; and along that of a block, the least of it that is drawn or left out by itself. */
inline constexpr int SIDE = 16, BLOCK = 4;
/** How far a point lies from where a regular net has it, along x and along z, in squares: with a little more a triangle could turn over. */
inline constexpr double LOOSE = 0.24;
/** How far an edge may fall, in squares, before it is folded: a triangle twice as long as it is wide is still one and no streak. */
inline constexpr double STEEP = 1.3;
/**
 * The same for squares of so many metres. Those that are only seen from a hundred metres on are folded on any slope: level ground lies there drawn together to nothing, but a hillside turns its whole
 * face to the eye, and would be a few large triangles among small ones.
 */
inline double steepOf(double s) { return lerp(STEEP, 0.3, smooth(4, 14, s)); }
/** To the 1024th of a metre: two tiles have a point they share on two sums, and only what a card can add up without a rest is the same on both, or the sky shines through between them here and there. */
inline double onGrid(double v) { return round(v * 1024) / 1024; }
/**
 * How much higher than the edge that it comes to lie on a point goes, in squares: the coarser tile beside it has no point there, and by a hair of that edge now the one and now the other would be left open.
 * So the finer one, which is the nearer, covers it.
 */
inline constexpr double LIFT = 0.001;
/** No level is higher than this: which way a square is cut goes by those over it. */
inline constexpr int HIGHEST = 18;

/** Metres along a square of a level. Below level 0 squares are finer than those that are walked. */
double facetStep(const Land& land, int level);
/** The level whose squares are about half a metre, or the first above it that the land has something to say to. */
int finestOf(const Land& land);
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
