#include "../../mesh/water.h"
#include "../makes.h"

namespace env::test {
Given make_water(const Asked& q) { return given(orNull(mesh::waterMesh(q.land(), q.get<Tile>("tile")))); }
}  // namespace env::test
