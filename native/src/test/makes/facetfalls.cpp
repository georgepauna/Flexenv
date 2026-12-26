#include "../../facet/falls.h"
#include "../makes.h"

namespace env::test {
Given make_facetfalls(const Asked& q) { return apart(facet::fallFacets(q.land())); }
}  // namespace env::test
