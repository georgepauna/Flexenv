#include "../../mesh/sheets.h"
#include "../makes.h"

namespace env::test {
Given make_sheets(const Asked& q) { return apart(mesh::sheetsOf(q.land(), q.get<Tile>("tile"))); }
}  // namespace env::test
