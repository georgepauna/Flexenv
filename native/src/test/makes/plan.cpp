#include "../../plan.h"
#include "../makes.h"

namespace env::test {
Given make_plan(const Asked& q) { return apart(plan(fromJson<Request>(q.ask))); }
}  // namespace env::test
