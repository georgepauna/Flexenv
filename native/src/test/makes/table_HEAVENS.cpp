#include "../../sky/heavens.h"
#include "../makes.h"

namespace env::test {
Given make_table_HEAVENS(const Asked&) { return given(sky::HEAVENS()); }
}  // namespace env::test
