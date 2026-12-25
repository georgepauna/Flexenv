#include "tint.h"

namespace env::sky {
namespace {
Str two(double v) { return hex(static_cast<uint32_t>(clamp(round(v), 0, 255)), 2); }
}  // namespace

const P3& lightOf(std::string_view hex) {
  static Once<Str, P3> kept;
  return kept.of(Str(hex), [&]() -> P3 {
    const int n = parseHex(hex.substr(1));
    const auto part = [](int v) { return v / 255.0 <= 0.04045 ? v / 255.0 / 12.92 : pow((v / 255.0 + 0.055) / 1.055, 2.4); };
    return {part(n >> 16), part((n >> 8) & 255), part(n & 255)};
  });
}
Str mixHex(std::string_view a, std::string_view b, double t) {
  if (t <= 0) return Str(a);
  if (t >= 1) return Str(b);
  const int x = parseHex(a.substr(1)), y = parseHex(b.substr(1));
  const auto of = [&](int s) { return two(lerp((x >> s) & 255, (y >> s) & 255, t)); };
  return "#" + of(16) + of(8) + of(0);
}

}  // namespace env::sky
