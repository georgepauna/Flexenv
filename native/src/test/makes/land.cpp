#include "../../land/print.h"
#include "../makes.h"

namespace env::test {
Given make_land(const Asked& q) { return apart(Land(q.land())).add("printOf", land::printOf(q.land())); }
}  // namespace env::test
