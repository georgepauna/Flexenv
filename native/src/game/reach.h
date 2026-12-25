// Which ground a body on foot can come to: a flood over the land's raster, by slope and by water. A cliff, deep water and a
// fast river stop it, and what is built or planted in a line: a wall, the edge of a pit, a hedge but for its gates and where it was taken away. A ford
// and a bridge let it through. Rocks and trunks are gone round, and looked at only if that is asked for.
#pragma once
#include "wild.h"

namespace env::game {

struct ReachOptions {
  /** The steepest it goes up or down, degrees (40). */
  Opt<double> climb;
  /** The deepest it wades, metres; a boat's or a swimmer's is INF. Water that runs fast counts for deeper than it is. */
  Opt<double> wade;
  /** Looks at every rock, trunk and stump too: no point is come to that one of them stands on. It strews the whole of the land, some milliseconds for each 64 m, so it is for small ones and for a loading screen. */
  bool things = false;
};
struct Reached {
  /** How much of all the ground one could stand on it comes to, 0 to 1, and how much that is, m². */
  double share = 0, area = 0;
  /** 1 for each point of the land's raster it comes to: point (i, j) at `j * nx + i`, as every raster of a land. */
  Bytes mask;
  int nx = 0, nz = 0;
  /** Where point (0, 0) is, and how far apart they are. */
  double x0 = 0, z0 = 0, cell = 0;
  bool has(double x, double z) const { return mask[static_cast<int>(clamp(round((z - z0) / cell), 0, nz - 1)) * nx + static_cast<int>(clamp(round((x - x0) / cell), 0, nx - 1))] == 1; }
};
FIELDS(Reached, share, area, mask, nx, nz)
Legs legsOf(const ReachOptions& o);
/** Between which points of the raster a wall, a pit's edge or a hedge stands: of each point, a bit for the way east, south, south-east, and from the one east of it to the one south of it. */
const Bytes& barsOf(const Land& land, const Going& g);
/** The nearest point to a place that can be stood on, within a few points of it; the point itself if there is none. */
int footOn(const Going& g, double x, double z, double wade);
/** What of the land one can walk to from a place. Where ways leave gaps over water, bridges are taken to stand. */
Reached reach(const Land& land, const V2& from, const ReachOptions& o = {});
/** How steep the raster is at a point, metres a metre. */
double slopeAt(const Going& g, int k);

}  // namespace env::game
