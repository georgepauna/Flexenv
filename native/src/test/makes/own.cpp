#include "../../mesh/around.h"
#include "../../paint/index.h"
#include "../makes.h"

namespace env::test {
Given make_own(const Asked& q) {
  const Layer layer = q.get<Layer>("layer");
  Given g{true};
  g.add("own", paint::ownOf(q.land(), *mesh::strewAround(q.land(), layer, q.get<int>("px"), q.get<int>("pz")))).add("kinds", paint::kindsIn(*q.land().model, layer));
  return g;
}
}  // namespace env::test
