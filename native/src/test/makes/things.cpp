#include "../../paint/index.h"
#include "../makes.h"

namespace env::test {
Given make_things(const Asked& q) {
  const Layer layer = q.get<Layer>("layer");
  const Str kind = q.get<Str>("kind");
  const paint::Sizes s = paint::sizesOf(layer, kind);
  const auto fine = q.get<List<paint::Fineness>>("fine");
  Given g = apart(s);
  g.add("ranges", map(fine, [&](const paint::Fineness& f) { return paint::rangesOf(layer, s.high, f); })).add("variants", map(fine, [&](const paint::Fineness& f) { return paint::variantsOf(layer, f); }));
  if (layer == "trees") g.add("bole", paint::boleOf(kind));
  return g;
}
}  // namespace env::test
