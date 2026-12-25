#include "../../flora/index.h"
#include "../makes.h"

namespace env::test {
Given make_plant(const Asked& q) { return given(flora::plantMesh(q.get<Str>("species"), q.get<int>("variant"), {.look = lookOf(q.get<Str>("look")), .lod = q.get<int>("lod")})); }
}  // namespace env::test
