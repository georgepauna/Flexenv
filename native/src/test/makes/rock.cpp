#include "../../rocks/index.h"
#include "../makes.h"

namespace env::test {
Given make_rock(const Asked& q) { return given(rocks::rockMesh(q.get<Str>("form"), q.get<int>("variant"), q.get<Str>("stone"), {.look = lookOf(q.get<Str>("look")), .lod = q.get<int>("lod")})); }
}  // namespace env::test
