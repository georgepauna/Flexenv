// The pictures on cards: twigs with their own leaves, fronds, blades, ears, flowers, and things of no world of ours. Each is put together from
// single leaves as the plant does it, in units of its own, and then made to fill the square with its foot at the middle of the lower edge. A
// manner that is drawn with fewer strokes gets fewer leaves, and larger ones.
//
// Colours are beside the paint's own: a leaf is nearly white, so that it comes out as the paint; its twig is darker and browner. Where
// something flowers the petals are white, so that the paint is the colour of the flower; what else there is (its eye, its leaves, its stalk)
// is told as it looks beside a white one, and comes out darker under a strong paint. That is so for `blossom heather lavender` and all of the
// flowers. `bare` is a twig with nothing on it, and white itself.
#pragma once
#include "card.h"

namespace env::surface {

/** One picture, by name: the same whoever asks, at any size. */
LeafPicture drawLeaf(std::string_view shape, int size, const Manner& manner);

}  // namespace env::surface
