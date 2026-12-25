// What the ground of each point is like: how deep its earth lies, how damp it is, how much of the sky it sees, and which
// kind of country that makes it. Weather sets the bounds, water draws them again near by, and none of them is a smooth curve.
#pragma once
#include "types.h"
#include "waters.h"

namespace env::land {

struct Fields {
  Floats soil;
  Bytes damp, open, kind;
  Opt<Land::Beyond> beyond;
};
Fields fields(const Model& model, const Ground& g, const Floats& ice, const Lying& w, const List<River>& found, const Ground* wide);

}  // namespace env::land
