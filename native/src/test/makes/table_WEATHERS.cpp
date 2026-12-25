#include "../../sky/weather.h"
#include "../makes.h"

namespace env::test {
Given make_table_WEATHERS(const Asked&) { return given(sky::WEATHERS()); }
}  // namespace env::test
