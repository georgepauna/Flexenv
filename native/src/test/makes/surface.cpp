#include "../../surface/index.h"
#include "../makes.h"

namespace env::test {
Given make_surface(const Asked& q) { return given(surface::surfaceMaps(q.get<Str>("id"), {.size = q.get<int>("size"), .style = q.get<Str>("style")})); }
}  // namespace env::test
