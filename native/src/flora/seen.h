// What of a plant there is to be seen, for whoever draws it to just the height and the width that it is said to have.
#pragma once
#include "../mesh/build.h"

namespace env::flora {

/** Eight places round the rim of what a card's picture covers, across it and up it: a twig fills the round within its card, and leaves the corners empty. */
const std::array<V2, 8>& RIM();
/** Every point of a sink, but of a card that shows the whole of its picture those round its rim. From afar cards are as large as boughs, and a plant measured by their corners would be drawn a fifth too small. */
void seen(const mesh::Sink& s, Call<void(double x, double y, double z)> see);

}  // namespace env::flora
