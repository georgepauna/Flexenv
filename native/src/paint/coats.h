// What a paint is in light and through the year, whoever draws it: how dull it is, how much light comes through it, how much a pen has to
// say about it, and whether anything of it is there at a time of the year.
#pragma once
#include "../mesh/types.h"

namespace env::paint {

/** How dull it is and how much of a metal; how much light comes through it, 0 (stone) to 1, and what that does to the red, the green and the blue of it; whether as through a leaf, and then it holds snow as a crown does; and how much of a drawn look's lines are drawn round it: 1 all of them, two thirds its outline and its boldest folds, a third its outline alone, 0 none and no shade in corners either. */
struct Nature { double rough = 0, metal = 0; std::array<double, 4> through{}; bool leafy = false; double lines = 0; };
FIELDS(Nature, rough, metal, through, leafy, lines)
Nature natureOf(const Str& kind, const Opt<Str>& picture);

/** Of a paint that turns with the year: whether anything of it is there, on the earliest of its plants or on the latest; and whether all of it is, on all of them. One season gives way to the next in the middle third between them. */
struct Leaves { bool any = false, all = true; };
FIELDS(Leaves, any, all)
Leaves leavesNow(const std::array<Opt<Str>, 4>& turns, double year);

}  // namespace env::paint
