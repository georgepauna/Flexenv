#include "../../paint/index.h"
#include "../makes.h"

namespace env::test {
Given make_patch(const Asked& q) {
  const V2 at = q.get<V2>("at");
  const double cell = q.get<double>("cell");
  Floats out(static_cast<std::size_t>(paint::PATCH * paint::PATCH * 4));
  paint::patchOf(q.land(), paint::patchFrom(at[0], at[1], cell), cell, 0, paint::PATCH, out);
  return given(std::move(out));
}
}  // namespace env::test
