#include "../makes.h"

namespace env::test {
Given make_hash2(const Asked& q) {
  const double s = q.get<double>("seed");
  const int far = q.get<int>("across");
  List<double> out;
  for (int k = 0; k < far * far; k++) { const int i = k % far - (far >> 1), j = k / far - (far >> 1); out.push_back(hash2(s, i, j)), out.push_back(roll2(s, i, j)); }
  return given(out);
}
}  // namespace env::test
