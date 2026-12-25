#include "../../land/index.h"
#include "../../mesh/around.h"
#include "../makes.h"

namespace env::test {
Given make_points(const Asked& q) {
  const Land& l = q.land();
  const List<V2> at = spots(l, q.get<double>("seed"), q.get<int>("count"));
  const auto each = [&](auto f) { return map(at, [&](const V2& p) { return f(p[0], p[1]); }); };
  Given g{true};
  g.add("height", each([&](double x, double z) { return land::heightAt(l, x, z); }));
  g.add("ground", each([&](double x, double z) { return land::groundAt(l, x, z); }));
  g.add("bed", each([&](double x, double z) { return land::bedAt(l, x, z); }));
  g.add("ice", each([&](double x, double z) { return land::iceAt(l, x, z); }));
  g.add("body", each([&](double x, double z) { return land::bodyAt(l, x, z); }));
  g.add("normal", each([&](double x, double z) { return land::normalAt(l, x, z); }));
  g.add("open", each([&](double x, double z) { return land::openAt(l, x, z); }));
  g.add("water", each([&](double x, double z) { return land::waterAt(l, x, z); }));
  g.add("cover", each([&](double x, double z) { return land::coverAt(l, x, z); }));
  g.add("country", each([&](double x, double z) { return mesh::countryAt(l, x, z); }));
  return g;
}
}  // namespace env::test
