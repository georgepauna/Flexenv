#include "../../sky/index.h"
#include "../makes.h"

namespace env::test {
Given make_now(const Asked& q) {
  const auto m = modelOf(q.at("request"));
  Now n = sky::now(*m, sky::stateOf(*m, q.get<sky::StateLike>("state", {})));
  Rng r = rng(7);
  List<P3> seen;
  for (int i = 0; i < 64; i++) {
    const double a = r() * TAU, y = r.range(-0.2, 1), c = sqrt(1 - min(1, y * y));
    seen.push_back(sky::skyAt(n.light.sky, {c * cos(a), y, c * sin(a)}));
  }
  return apart(std::move(n)).add("seen", seen);
}
}  // namespace env::test
