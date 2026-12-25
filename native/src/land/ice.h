// Ice: what the glaciers of an age that is gone did to the ground, and those that stand on it now. Both come of one reckoning:
// snow that outlives the summer above a line, runs down the valleys as ice and melts below it.
#pragma once
#include "flow.h"
#include "wear.h"

namespace env::land {

/** How high up snow outlives the summer, metres over the sea: glaciers are fed above it and melt below it. Much snow brings it down. */
double firnLine(const Climate& c);

/** What comes in over the edge of a raster from a wider one: at which point, and how much, m² of country. */
using Comes = List<std::pair<int, double>>;
struct Run {
  Flow flow;
  /** m² of snowfield that feed the ice at each point. */
  Floats fed;
};
/**
 * What the ice of the past took: valleys scoured round, deeper where more ice came together and shallow again where it ended,
 * so that water stands in them; hollows under the tops; and low country gone over to knolls and basins. Gives what fed the
 * ice at each point.
 */
Opt<Run> scour(const Model& model, Ground& g, const Comes& come);

struct Standing : Frame {
  /** The top of the ice, or of the ground where there is none, metres over the sea. */
  Floats top;
  Bytes on;
  Run run;
};
/**
 * The ice that stands on a land now, or nothing where the summers melt it all. Snow lies over the line wherever the ground can hold
 * it and runs down the valleys from there. How thick it is follows from how stiff ice is: it gives way where its slope times
 * its thickness is about eleven metres, so it stands steep at its edge and ever flatter behind it. `round` is the ice of the
 * wider raster, which this one meets at its edge.
 */
Opt<Standing> standing(const Model& model, const Floats& bed, const Frame& frame, const Comes& come, const Standing* round);
/** How thick the ice of a coarse raster lies on finer ground, metres. */
Floats laidOn(const Standing& ice, const Floats& h, const Frame& frame);

}  // namespace env::land
