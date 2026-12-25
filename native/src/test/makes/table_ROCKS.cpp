#include "../../rocks/forms.h"
#include "../makes.h"

namespace env::test {
Given make_table_ROCKS(const Asked&) { return given(List<RockForm>(rocks::ROCKS().begin(), rocks::ROCKS().end())); }
}  // namespace env::test
