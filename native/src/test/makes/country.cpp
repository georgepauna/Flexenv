#include "../../mesh/country.h"
#include "../makes.h"

namespace env::test {
Given make_country(const Asked& q) { return apart(mesh::countryTile(q.land(), q.get<Tile>("tile"), q.get<bool>("past", false))); }
}  // namespace env::test
