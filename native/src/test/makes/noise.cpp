#include "../../noise.h"
#include "../makes.h"

namespace env {
FIELDS(Octaves, octaves, lacunarity, gain)
FIELDS(Cell, near, next, id, x, y)
}
namespace env::test {
Given make_noise(const Asked& q) {
  const Str fn = q.get<Str>("fn");
  const double of = q.get<double>("of");
  const auto at = drawn(q.get<double>("seed"), q.get<int>("count"), q.get<List<V2>>("within"));
  const auto plan = [&](auto f) { return given(map(at, [&](const List<double>& n) { return f(n[0], n[1]); })); };
  const auto space = [&](auto f) { return given(map(at, [&](const List<double>& n) { return f(n[0], n[1], n[2]); })); };
  if (fn == "noise2") return plan(noise2(of));
  if (fn == "noise3") return space(noise3(of));
  if (fn == "cells2") return plan(cells2(of, q.get<double>("o", 0.9)));
  const Octaves o = q.get<Octaves>("o", {});
  if (fn == "fbm2") return plan(fbm2(of, o));
  if (fn == "ridged2") return plan(ridged2(of, o));
  return space(fbm3(of, o));
}
}  // namespace env::test
