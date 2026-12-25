// Outlines out of a function of a place: where it is above 0, walked round square by square.
#pragma once
#include "../geom.h"

namespace env::fields {

/** Every ring round ground where `f` is above 0 inside a box, read at points about `step` apart and straight between them. What is cut out of a middle comes as a ring of its own, the other way round. */
List<Ring> rings(Call<double(double x, double z)> f, const Rect& box, double step);
/** Twice the ground a ring goes round, over 0 for one that `rings` gives round ground and under 0 for one round a hole. */
double turnOf(const Ring& r);
/** A ring with no more points than its shape needs: none that lies within `slack` metres of the line between its neighbours. */
Ring thinned(const Ring& ring, double slack);

}  // namespace env::fields
