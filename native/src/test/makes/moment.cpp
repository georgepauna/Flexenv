#include "../../land/index.h"
#include "../../sky/index.h"
#include "../makes.h"

namespace env::test {
Given make_moment(const Asked& q) {
  const Land& l = q.land();
  const Now n = sky::now(*l.model, sky::stateOf(*l.model, q.get<sky::StateLike>("state")));
  const List<V2> at = spots(l, q.get<double>("seed"), q.get<int>("count"));
  const auto each = [&](auto f) { return map(at, [&](const V2& p) { return f(p[0], p[1]); }); };
  Given g{true};
  g.add("snow", each([&](double x, double z) { return sky::snowAt(l, x, z, n); }));
  g.add("wet", each([&](double x, double z) { return sky::wetAt(l, x, z, n); }));
  g.add("puddle", each([&](double x, double z) { return sky::puddleAt(l, x, z, n); }));
  g.add("frozen", each([&](double x, double z) { return sky::frozenAt(l, x, z, n); }));
  g.add("wave", each([&](double x, double z) { return sky::waveOver(l, x, z, n); }));
  g.add("facing", each([&](double x, double z) { return sky::waveNormalOver(l, x, z, n); }));
  g.add("water", each([&](double x, double z) { return orNull(land::waterAt(l, x, z, &n)); }));
  g.add("gust", each([&](double x, double z) { return sky::gustAt(n, x, z); }));
  g.add("cover", each([&](double x, double z) { return land::coverAt(l, x, z, {.now = &n}); }));
  return g;
}
}  // namespace env::test
