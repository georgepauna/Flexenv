#include "../../surface/index.h"
#include "../makes.h"

namespace env::test {
Given make_leaf(const Asked& q) { return given(surface::leafMips(surface::leafPicture(q.get<Str>("shape"), {.size = q.get<int>("size"), .style = q.get<Str>("style")}))); }
}  // namespace env::test
