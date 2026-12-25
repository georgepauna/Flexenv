// Great leaves that come straight from the ground, or near it: ferns, bracken, arums and bananas.
#pragma once
#include "kit.h"

namespace env::flora::low {

/** A leaf still rolled up at its tip like a bishop's staff. */
void crozier(Sink& out, const P3& foot, double turn, double high, double r, int turns, double sway = 0, int sides = 4);
const Grower& fern();
const Grower& bracken();
const Grower& ear();
const Grower& banana();

}  // namespace env::flora::low
