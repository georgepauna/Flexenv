// In place of lands.cpp where nothing that is asked needs a land.
#include "makes.h"

namespace env::test {
LandPtr landOf(const Json&) { throw Refused("this program makes no land"); }
}  // namespace env::test
