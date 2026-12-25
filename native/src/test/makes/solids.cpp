#include "../../game/colliders.h"
#include "../makes.h"

namespace env::test {
Given make_solids(const Asked& q) {
  const Rect r = q.get<Rect>("rect");
  return Given{true}.add("colliders", game::collidersIn(q.land(), r)).add("ledges", game::ledgesIn(q.land(), r));
}
}  // namespace env::test
