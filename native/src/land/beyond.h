// The country round a place: the same bones raised on a raster four times as wide and worn first, before the place is. So the
// great valleys run on over the edge, rivers come in with the water of all the country behind them, and what one sees past
// the edge is what the place is a part of.
#pragma once
#include "ice.h"
#include "types.h"

namespace env::land {

/** The raster it lies on: a quarter of its points a side are over the place. */
Frame wideFrame(const Model& model);
/** What is said of the country past the edge laid over the bones: the sea, or mountains. */
void outskirts(const Model& model, const Frame& frame, Floats& h);
/** Where water comes in over the edge of a raster from a wider one, and how much: raster points, each the lowest near by that is not in the `sea`, and m² of country. */
Comes comesIn(const Frame& wide, const Flow& flow, const Floats& area, const Frame& to, const Floats& h, const Bytes& sea);
/** The raster of the country round, bent so that it meets the finished place at its edge, and holding the place itself within. */
void meet(const Model& model, Raised& wide, const Raised& place);
/**
 * How high the country is past the edge of a place, metres over the sea, with the ice on it: the coarse raster there, and right at the edge what
 * the place's own is, so that the two meet with no step. Without country round it (`void`), the height at the edge goes on.
 */
double beyondAt(const Land& land, double x, double z);

}  // namespace env::land
