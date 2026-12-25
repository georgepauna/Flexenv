#include "../../mesh/country.h"
#include "../makes.h"

namespace env::test {
Given make_rim(const Asked& q) { return given(mesh::rimMesh(q.land())); }
}  // namespace env::test
