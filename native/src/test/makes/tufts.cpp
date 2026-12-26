#include "../../mesh/around.h"
#include "../../paint/index.h"
#include "../makes.h"

namespace env::test {
Given make_tufts(const Asked& q) {
  const auto s = mesh::strewAround(q.land(), q.get<Layer>("layer"), q.get<int>("px"), q.get<int>("pz"));
  const int square = q.get<int>("square");
  Given g{true};
  g.add("heights", paint::heightsIn(*s, square)).add("tufts", paint::tuftsIn(q.land(), *s, square, q.get<paint::TuftOptions>("o")));
  return g;
}
}  // namespace env::test
