#include "../../paint/index.h"
#include "../../sky/index.h"
#include "../makes.h"

namespace env::test {
namespace {
struct Asks { P3 at{}; double calls = 0; Opt<P3> under; Opt<paint::FallAsk::Flat> flat; };
FIELDS(Asks, at, calls, under, flat)
}  // namespace
Given make_fall(const Asked& q) {
  const auto m = modelOf(q.at("request"));
  const Now n = sky::now(*m, sky::stateOf(*m, q.get<sky::StateLike>("state")));
  List<List<OrNull<paint::Falling>>> falls;
  for (const Str& look : q.get<List<Str>>("looks")) {
    List<OrNull<paint::Falling>>& row = falls.emplace_back();
    for (const Asks& o : q.get<List<Asks>>("asks")) row.push_back(orNull(paint::fallOf(n.state, n.wind, {.at = o.at, .calls = o.calls, .look = lookOf(look), .under = o.under, .flat = o.flat})));
  }
  Given g{true};
  g.add("falls", falls).add("seeds", paint::fallSeeds(m->seed, 500));
  return g;
}
}  // namespace env::test
