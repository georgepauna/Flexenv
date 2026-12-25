// A request made into a model: what the world, the place and the seed leave open is drawn, what was pinned is kept, and
// what cannot be is refused with the reason. No land is made here, but where something was pinned to the map: then a
// coarse one is tried, and what fails is rolled again.
#pragma once
#include "catalogue/places.h"
#include "json.h"
#include "request.h"

namespace env {

/** Throws a `PlanError` that says everything that stood in the way. */
Planned plan(const Request& request);
/** The same of a request as it was read from a file or off the net, of which nothing is taken for granted. */
Planned plan(const Json& request);

struct Ends { V2 drawn{}, may{}; };
/** How far a number of a place (its word, or its definition) goes at a size: what the seed draws it from, and what a request may say. Nothing for one that is no number, or that the place does not have. */
Opt<Ends> endsOf(const catalogue::PlaceDef& place, std::string_view param, const V2& size);
inline Opt<Ends> endsOf(const catalogue::PlaceDef& place, std::string_view param, double size) { return endsOf(place, param, V2{size, size}); }
template <class S> Opt<Ends> endsOf(std::string_view place, std::string_view param, const S& size) { return endsOf(catalogue::placeOf(place), param, size); }

}  // namespace env
