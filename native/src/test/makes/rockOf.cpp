#include "../../rocks/index.h"
#include "../makes.h"

namespace env::test {
Given make_rockOf(const Asked& q) {
  const Str form = q.get<Str>("form");
  List<Rock> out;
  for (int i = 0; i < ROCK_VARIANTS; i++) out.push_back(rocks::rockOf(form, i));
  return given(out);
}
}  // namespace env::test
