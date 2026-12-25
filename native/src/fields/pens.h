// Fields somebody can get into. Each has a gate by lot, and a gate can open on nothing but another field whose own gate opens
// back on the first, or on a lane that ends at a hedge: so the land is gone over on foot from outside, and whatever is shut in
// is given one gate more on the side it is come to from.
#pragma once
#include "../game/wild.h"
#include "types.h"

namespace env::fields {

/** How wide a gate is, metres. */
inline constexpr double GATE = 3.6;
/** Of each point of the land's raster, whether it is of a piece of ground large enough to be kept: 1, or 0 on an islet, a ledge and a bar in a river. */
const Bytes& mainland(const Land& land);
/** A pass between two points of the raster that a hedge or a wall stands across, and where. */
struct Across {
  int k = 0, way = 0, from = 0, to = 0;
  V2 at{};
  /** Which of the stretches of the line it is on. */
  int piece = 0;
};
/** The gates about a place, and the lines that pass by it, as whoever keeps them has them. */
using GatesBy = Call<const List<V2>&(double x, double z)>;
using BoundsBy = Call<const List<const Bound*>&(double x, double z)>;
/** Every pass over the raster that a hedge or a wall shuts. One gate opens at least one, though the points be too far apart for any to lead straight through it. */
void shutBy(const game::Going& g, const List<const Bound*>& bounds, GatesBy gates, Call<void(const Across& c, const Bound& b)> f);
/**
 * The gates that are wanting: places in hedges and walls that let a body into all that they shut in. `gates` says which there are about a place, `near` which lines pass
 * by it, and `isField` whether it is in a field: a gate is rather made from a lane than from a neighbour's wheat. In three steps, `found` first; one that gives false is the last.
 */
class Wanting {
  game::Going g;
  Bytes bars;
  double seed;
  struct Found { Across c; const Bound* b; };
  List<Found> found;
  game::Parts ground;
 public:
  List<V2> out;
  explicit Wanting(const Land& land);
  bool shut(const List<const Bound*>& bounds, GatesBy gates);
  void part();
  void open(BoundsBy near, Call<bool(double x, double z)> isField);
};

}  // namespace env::fields
