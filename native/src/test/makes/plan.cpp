#include "../makes.h"

namespace env::test {
Given make_plan(const Asked& q) { return Given{true, {}}.add("model", modelOf(q.ask)); }
}  // namespace env::test
