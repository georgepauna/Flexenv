#include "../makes.h"

namespace env::test {
Given make_rng(const Asked& q) {
  Rng r = rng(q.get<double>("seed"));
  Doubles out(q.get<int>("count"));
  for (double& v : out) v = r();
  return given(out);
}
}  // namespace env::test
