#include "../../game/index.h"
#include "../makes.h"

namespace env::test {
Given make_derive(const Asked& q) { return apart(game::derive(q.land())); }
}  // namespace env::test
