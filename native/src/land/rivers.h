// Rivers as lines: the ways water takes over the raster, from the greatest down, each drawn smooth, wound where the ground
// lies level, given a level that never rises and the falls it needs, and cut into the raster so that its valley holds it.
#pragma once
#include "types.h"
#include "waters.h"
#include "wear.h"

namespace env::land {

/** How much country it takes to make a river so wide, m². */
double areaOf(double width, double rain);
/** Of a river, as the lattice can hold it: metres along it, half its width and its depth, with the pools under its falls. */
struct Bed { Doubles at, half, depth; };
Bed bedOf(const River& r, double step);
/** How high over a river one that runs into it may stand so many metres from that one's edge: it is level with it when it gets there, and farther off no lower for it than a river may be steep. */
inline double above(double off) { return off <= 0 ? 0 : off * (0.12 + 0.02 * off); }
/** The raster points a line goes over, each next to the last. */
List<int> track(const Ring& line, const Frame& g);
/**
 * Keeps the way of rivers that were said, so that all the wear works with the river where it is: the water of a point on one goes
 * to the next. Gives the points of the edge where they come in.
 */
List<int> keepSaid(const Model& model, Ground& g);
/** Cuts a bed that never rises along each river that was said. Asked before water is sent over the ground: a way that rose could lead it round in a ring. */
void runDown(Ground& g);
/** What ice dug under the sea beside a river that was said, that river has filled again: or the sea would stand at the edge it comes in by, and all its bed be cut down to that. */
void refill(Ground& g, const Floats& was);
/** Finds them, and cuts them into the ground. None runs on the ice: they begin where it ends. */
List<River> rivers(const Model& model, Ground& g, Lying& w, const Floats& ice);

}  // namespace env::land
