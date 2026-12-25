#include "../../flora/registry.h"
#include "../makes.h"

namespace env::test {
Given make_table_SPECIES(const Asked&) { return given(List<Species>(SPECIES().begin(), SPECIES().end())); }
}  // namespace env::test
