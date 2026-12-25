// The country ahead of a body, worked out before it gets there: a piece at a time, in what a frame has to spare.
#pragma once
#include "../land/types.h"

namespace env::game {

/**
 * Does one piece of what `floorAt`, `collidersIn` and the rest would have to work out when first asked about the country within `far` metres of a
 * place, and says how many pieces are left: some milliseconds each, so that nobody waits for a whole plot in the frame that comes to it. First what is
 * made once for a land: how it lies, its plants and rocks, a few at a time (how far its solids go is known from them, and no solid can be found before
 * that), its fields, what its works bring; then the country, the nearest first.
 */
int prepare(const Land& land, const V2& at, double far);
/** Whether there is nothing left for `prepare` to do there: whoever asks about that country is answered at once. */
bool prepared(const Land& land, const V2& at, double far);

}  // namespace env::game
