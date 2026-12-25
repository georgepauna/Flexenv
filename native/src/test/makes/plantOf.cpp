#include "../../flora/index.h"
#include "../makes.h"

namespace env::test {
Given make_plantOf(const Asked& q) {
  const Str species = q.get<Str>("species");
  List<Plant> out;
  for (int i = 0; i < VARIANTS; i++) out.push_back(flora::plantOf(species, i));
  return given(out);
}
}  // namespace env::test
