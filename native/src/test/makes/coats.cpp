#include "../../paint/index.h"
#include "../makes.h"

namespace env::test {
Given make_coats(const Asked& q) {
  struct All { List<paint::Nature> nature; List<List<paint::Leaves>> leaves; } o;
  for (const Str& kind : q.get<List<Str>>("kinds")) for (const auto& p : q.get<List<Opt<Str>>>("pictures")) o.nature.push_back(paint::natureOf(kind, p));
  const auto years = q.get<Floats>("years");
  for (const auto& t : q.get<List<std::array<Opt<Str>, 4>>>("turns")) o.leaves.push_back(map(years, [&](double y) { return paint::leavesNow(t, y); }));
  return Given{true, {}}.add("nature", o.nature).add("leaves", o.leaves);
}
}  // namespace env::test
