#include "../../mesh/around.h"
#include "../makes.h"

namespace env::test {
Given make_strew(const Asked& q) { return given(*mesh::strewAround(q.land(), q.get<Layer>("layer"), q.get<int>("px"), q.get<int>("pz"))); }
}  // namespace env::test
