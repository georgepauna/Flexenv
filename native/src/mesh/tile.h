// A tile of ground made ready to be drawn: the mesh of it, packed small, and at every vertex what a picture of it goes by
// that no mesh tells: how it faces at the next level up, how snow, puddles and damp take to it, what water it lies by, and
// which wood stands on it. None of it is the moment's: what the snow is just now a shader works out from these.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::mesh {

/** Metres the snow's line is thrown up or down by where `lies` holds 0 or 255, and what its second number stands for at 255. */
inline constexpr double RAGGED = 80, FOLD = 2.4;
/** An index in as few bytes as its points allow. */
using Packed = std::variant<List<uint16_t>, List<uint32_t>>;
/** How things lie at the points of a lattice. */
struct Lies {
  /** Four a vertex: how far the snow's line is thrown up (`RAGGED`), how much gathers beside level open ground (`FOLD`; 0 under a roof), how low it lies for puddles, how damp it is. */
  Bytes lies;
  /** Four a vertex: how much light the country round it lets come there; whether the sea is its water; how near it is to the water of a lake or a river, 1 at its edge; how much the trees over it shut out. */
  Bytes place;
  /** Four a vertex, for ground that is seen from past where trees are drawn: which country of the model (its number), and how high its trees are (255: 40 m); 0, 0. */
  Opt<Bytes> wood;
};
/** What there is of a tile for whoever draws it. All but `position` and `index` are numbers a vertex, small ones: -1 to 1 in 16 bits, or 0 to 1 in 8. */
struct GroundTile {
  Floats position;
  Packed index;
  /** Four a vertex: the way it faces, and 0. */
  List<int16_t> normal;
  /** x and z of the way the next level up faces there, and its height there, metres. */
  List<int16_t> above;
  Floats morph;
  /** Eight a vertex, of the surfaces in `palette`; and what they come to at the next level up. */
  Bytes share, over;
  List<Str> palette;
  /** As in `Lies`. */
  Bytes lies, place;
  Opt<Bytes> wood;
  /** The least and greatest height, at either level. */
  double low = 0, high = 0;
  /** Upright faces of what was built, with paints, if there are any. */
  Opt<Mesh> walls;
};
FIELDS(GroundTile, position, index, normal, above, morph, share, over, palette, lies, place, wood, low, high, walls)
struct TileOptions {
  /** With the woods on it, for where no tree is drawn. */
  bool wood = false;
  /** It goes on over the edge of the place, as far as `aroundOf`. */
  bool past = false;
};

/**
 * What `lies`, `place` and `wood` are at places `step` metres apart. What is finer than that is left out of the noises, or far hills would glitter with it.
 * The first of them are a lattice of `m` by `m`: what changes slowly from place to place is asked for at every second point and is between two what lies between.
 * The rest hang from one of those before them (`from`) or, at -1, are asked for themselves. `at` is where on the land each lies, `past` whether some lie past its edge.
 */
Lies lying(const Land& land, const Floats& at, double step, bool wood, int m, const List<int>& from, bool past = false);
/** Every point of a lattice with the two of the next one up it lies between there (twice the same where it is one of them): on its own squares' one diagonal. */
template <class F> void between(int half, F&& f) {
  const int m = half * 2 - 1;
  for (int j = 0, o = 0; j < m; j++) for (int i = 0; i < m; i++, o++) {
    const int c = (j >> 1) * half + (i >> 1);
    i & 1 ? (j & 1 ? f(o, c + 1, c + half) : f(o, c, c + 1)) : j & 1 ? f(o, c, c + half) : f(o, c, c);
  }
}
/** Shares of a lattice's points as the next level up has them, which lies on every second one. What is past the lattice (cut edges, skirts) keeps its own. */
Bytes sharesAbove(const Bytes& share, int m);
Packed packed(List<uint32_t> index, int points);
/** The same directions in 16 bits, four numbers each. */
List<int16_t> shorts(const Floats& normal);
GroundTile groundTile(const Land& land, const Tile& tile, const TileOptions& o = {});

}  // namespace env::mesh
