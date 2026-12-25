#include "../../mesh/tile.h"
#include "../makes.h"

namespace env::test {
Given make_ground(const Asked& q) { return apart(mesh::groundTile(q.land(), q.get<Tile>("tile"), {.wood = q.get<bool>("wood", false), .past = q.get<bool>("past", false)})); }
}  // namespace env::test
