#include "../../rocks/ore.h"
#include "../makes.h"

namespace env::test {
Given make_table_ORES(const Asked&) { return given(rocks::ORES()); }
}  // namespace env::test
