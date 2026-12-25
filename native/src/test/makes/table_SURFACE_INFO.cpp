#include "../../surface/ids.h"
#include "../makes.h"

namespace env::test {
Given make_table_SURFACE_INFO(const Asked&) { return given(surface::SURFACE_INFO()); }
}  // namespace env::test
