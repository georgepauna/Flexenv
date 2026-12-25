// Loose stone and ice: what there is, how much room one takes, and its shape in a look.
#pragma once
#include "forms.h"
#include "types.h"

namespace env::rocks {

using RockMesh = Fn<Mesh(const Str& form, int variant, const Str& stone, const RockOptions& o)>;
/** What a rock takes up, whatever it is of and however it is drawn. Kept and given again. */
const Rock& rockOf(const Str& form, int variant);
Mesh rockMesh(const Str& form, int variant, const Str& stone, const RockOptions& o);
/** Adds a form, before the first place is made: shaped as the one it is `like` (a boulder, if it does not say), or by a maker of the project's own, which must fill the size `rockOf` gives. */
void registerRock(const RockForm& f, RockMesh mesh = nullptr);

}  // namespace env::rocks
