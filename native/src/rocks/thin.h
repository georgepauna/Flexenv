// Fewer triangles for the same shape: the edge whose loss moves the skin least is drawn together to a point, again and
// again. What is flat goes first and edges stay; the skin stays shut and simple, for an edge is only taken whose two ends
// have two neighbours in common and no more.
#pragma once
#include "skin.h"

namespace env::rocks {

/** `light` says how much a place counts beside others: what nobody sees can go first. */
Skin thinned(const Skin& s, int most, Call<double(double x, double y, double z)> light = nullptr);

}  // namespace env::rocks
