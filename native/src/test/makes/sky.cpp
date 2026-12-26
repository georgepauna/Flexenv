#include "../../look/index.h"
#include "../../paint/index.h"
#include "../../sky/index.h"
#include "../makes.h"

namespace env::test {
Given make_sky(const Asked& q) {
  const auto m = modelOf(q.at("request"));
  State s = sky::stateOf(*m, q.get<sky::StateLike>("state"));
  if (const double goes = q.get<double>("goes", 0)) s = sky::advance(*m, s, goes);
  const Now n = sky::now(*m, s);
  List<paint::SkyTold> told;
  for (const char* look : {"real", "painted", "toon"}) told.push_back(paint::skyTold(*m, lookOf(look), n, 0.3));
  Given g{true};
  g.add("told", told).add("clouds", paint::cloudsTold(*m, n)).add("mood", paint::cloudMood(n)).add("state", n.state);
  return g;
}
}  // namespace env::test
