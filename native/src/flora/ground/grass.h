// Grass. One plant is a tuft that a renderer draws a hundred thousand times, so every triangle is counted. A tuft stands
// in the colour of the ground it grows on and is lighter only at its tips, so that where drawn grass ends the eye finds no edge.
#pragma once
#include "parts.h"

namespace env::flora::ground {

/** Draws a tuft, or a clump, in one of the ways a look has grass (`Look.grass`). */
void sward(Bunch& b, std::string_view style);
namespace grass { const List<Form>& FORMS(); }

}  // namespace env::flora::ground
