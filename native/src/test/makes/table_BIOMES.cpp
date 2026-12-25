#include "../../catalogue/biomes.h"
#include "../makes.h"

namespace env::test {
Given make_table_BIOMES(const Asked&) { return given(catalogue::BIOMES()); }
}  // namespace env::test
