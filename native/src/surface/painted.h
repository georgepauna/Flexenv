// The same grounds as a painter of scenery lays them on. The rules that draw them as they are make a small study, with fewer and larger
// things in it; that is lit from the upper left, its tones are drawn towards seven of the surface's own (cool in the shade, warm in the
// light), and it is painted over with a broad, a middling and a fine brush, each stroke along the edge of what it paints.
#pragma once
#include "earth.h"

namespace env::surface {

void painted(const Str& id, const Recipe& recipe, Sheet& s, double rough);

}  // namespace env::surface
