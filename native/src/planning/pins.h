// What a request pins to the map: a summit here, a lake there, no water in the middle. Some of it can be laid down (a said
// river runs where it is said); the rest is tried on a coarse land made of the model, and told where it does not hold.
#pragma once
#include "../request.h"

namespace env::planning {

/** Pins that no land could hold together, each said once. */
List<Str> clashes(const List<Constraint>& pins, const V2& size);
struct Tried { Model model; List<Opt<Str>> missed; };
struct HowTried { bool thirsty = false; };
/** Lays pins into a model and tries it. `missed` says of each why it does not hold, or nothing. `thirsty`: no more water than was said, which is the last way out of having some where none may be. */
Tried tryPins(const Model& bare, const List<Constraint>& pins, const HowTried& o);

}  // namespace env::planning
