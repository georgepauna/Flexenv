#include "../../game/heightfield.h"
#include "../makes.h"

namespace env::test {
Given make_heightfield(const Asked& q) { return given(game::heightfield(q.land(), q.get<Tile>("tile"))); }
}  // namespace env::test
