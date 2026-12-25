// Where water lies: the sea come in from the edge, and hollows filled to their lowest lip, or as far as the rain of a dry
// country keeps them filled. A hollow too small to keep, in country where rain falls, is half filled and half cut open.
#pragma once
#include "flow.h"
#include "types.h"
#include "wear.h"

namespace env::land {

struct Lying {
  Flow flow;
  /** m² that drain through each point. */
  Floats area;
  List<Lake> lakes;
  /** Which lake covers a point, or -1. */
  List<int16_t> lakeOf;
  /** The point outside each lake that its water runs over, or -1. */
  List<int> outlets;
};
/** How much of a year's rain runs off, metres. */
inline double runoff(double rain) { return max(rain * 0.03, (rain - 0.1) * 0.9); }
/** Finds them. `ice` is what of the ground is ice: no lake stands on it. */
Lying pools(const Model& model, Ground& g, const Floats& ice);
/** Makes ground that holds the lakes that were said: a bed under each, and round it a rim no lower than its water. */
void hold(const Model& model, Ground& g);
/**
 * Shuts what the cuts of rivers opened: every point beside a lake is of that lake or stands no lower than its water, but where a river
 * runs in or out; and ground under the sea's level beside the sea is under the sea.
 */
void shut(Ground& g, Lying& w, const List<River>& found);
/**
 * Whose water is over each point, spread some way under the banks: only over ground that stands above the water, so that no
 * low place behind a bank is taken for wet, and where two would meet the lower has it.
 */
List<uint16_t> bodies(const Ground& g, const List<Lake>& lakes, const List<int16_t>& lakeOf);
/** The points of a raster where water leaves: the sea, and the edge but near where a river comes in. */
Bytes openOf(const Frame& frame, const Bytes& sea, const List<int>& shut, double near);

}  // namespace env::land
