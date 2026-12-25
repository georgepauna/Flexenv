#include "../../catalogue/worlds.h"
#include "../makes.h"

namespace env::test {
Given make_table_WORLDS(const Asked&) { return given(catalogue::WORLDS()); }
}  // namespace env::test
