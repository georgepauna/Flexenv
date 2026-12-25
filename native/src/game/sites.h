// Where something could be built. The whole land is gone over on its raster for ground that is level, dry and open; the best
// of it is then tried on the ground itself, turned eight ways, for how much earth would have to be moved.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::game {

struct SiteOptions {
  struct NearTo { V2 at{}; double within = 0; };
  struct AwayFrom { V2 at{}; double by = 0; };
  /** The ground it needs, metres along its front and from front to back. */
  double width = 0, depth = 0;
  /** How many (1): fewer are given where there is no room for more. */
  Opt<int> count;
  /** Near a place, and no farther from it than so many metres; away from others, each by as much as it says. */
  Opt<NearTo> near;
  Opt<List<AwayFrom>> away;
  /** Only where a body can walk to from here (`reach`): not over a wide river or on another island. */
  Opt<V2> from;
  /** The steepest ground it may be put on, degrees (12). */
  Opt<double> slope;
  /** With its front to the water, close over it: a harbour, a mill. Of any water (`true`), or of one kind (`sea`, `lake`, `river`). */
  Opt<std::variant<bool, Str>> byWater;
  /** Only where no trees stand now; left out, they would be cleared, and count a little against a place. */
  bool clearOfTrees = false;
  /** The way it must be turned. Left out, its front faces down the slope, or the sun where the ground is level. */
  Opt<double> turn;
  /** Metres between any two of them, edge to edge; left out, as many as the longer side. */
  Opt<double> apart;
  /** Other places of much the same worth. */
  Opt<double> seed;
};
FIELDS(SiteOptions::NearTo, at, within)
FIELDS(SiteOptions::AwayFrom, at, by)
FIELDS(SiteOptions, width, depth, count, near, away, from, slope, byWater, clearOfTrees, turn, apart, seed)
List<Site> sitesFor(const Land& land, const SiteOptions& o);
/** What has to be done to the ground for something to stand on a site: made level with a bank down to the land round it, and cleared of what grows and lies there. For a structure of Flexitect's use `worksFor`, which knows its cellars and its yard. */
List<Work> workFor(const Site& s, const Str& id = "site");

}  // namespace env::game
