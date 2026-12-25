#include "seen.h"

namespace env::flora {

const std::array<V2, 8>& RIM() {
  static const std::array<V2, 8> all = [] {
    std::array<V2, 8> of{};
    for (int i = 0; i < 8; i++) of[i] = {0.5 + 0.49 * cos((i / 8.0) * TAU), 0.5 + 0.49 * sin((i / 8.0) * TAU)};
    return of;
  }();
  return all;
}
void seen(const mesh::Sink& s, Call<void(double x, double y, double z)> see) {
  const auto &pos = s.pos, &uv = s.uv;
  const int n = s.count();
  // (past the end of the list there is nothing, which is not 1)
  const auto one = [&](int k) { return k < static_cast<int>(uv.size()) && uv[k] == 1; };
  const auto some = [&](int k) { return k < static_cast<int>(uv.size()) && uv[k] != 0; };
  for (int i = 0; i < n; i++) {
    if (some(i * 2 + 1) || some(i * 2 + 3) || !one(i * 2 + 5) || !one(i * 2 + 7)) { see(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); continue; }
    for (const V2& r : RIM()) {
      const auto at = [&](int c) { return lerp(lerp(pos[i * 3 + c], pos[i * 3 + 3 + c], r[0]), lerp(pos[i * 3 + 6 + c], pos[i * 3 + 9 + c], r[0]), r[1]); };
      see(at(0), at(1), at(2));
    }
    i += 3;
  }
}

}  // namespace env::flora
