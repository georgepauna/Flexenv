// What plants there are, and who makes them. A species is data; a grower makes every species of its form.
#pragma once
#include "types.h"

namespace env {

/** All there are, in the order `src/flora/index.ts` brings them: what the library has is there from the first call. Each stays where it is when more are registered. */
const std::deque<Species>& SPECIES();
/** The grower of a form, or null. */
const Grower* growerOf(std::string_view form);
/** A project's own, before the first place is made. */
void registerSpecies(List<Species> list);
void registerGrower(const Str& form, Grower g);

}  // namespace env
