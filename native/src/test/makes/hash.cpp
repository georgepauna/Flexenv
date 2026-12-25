#include "../makes.h"

namespace env::test {
Given make_hash(const Asked& q) { return given(map(q.get<List<Str>>("names"), [&](const Str& n) { return double(hash(q.get<double>("seed"), n)); })); }
}  // namespace env::test
