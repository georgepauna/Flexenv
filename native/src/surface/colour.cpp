#include "colour.h"

namespace env::surface {
namespace {
Str hexOf(const Rgb& c) { Str s = "#"; for (const double v : c) s += hex(toUint(max(0, min(255, round(v)))), 2); return s; }
/** Stronger (above 1) or greyer. */
Rgb vivid(const Rgb& c, double k) {
  const double l = luma(c);
  return {l + (c[0] - l) * k, l + (c[1] - l) * k, l + (c[2] - l) * k};
}
}  // namespace

Rgb rgb(std::string_view hex) { return {double(parseHex(hex.substr(1, 2))), double(parseHex(hex.substr(3, 2))), double(parseHex(hex.substr(5, 2)))}; }

const std::array<double, 256>& LIGHT() {
  static const auto all = [] {
    std::array<double, 256> l;
    for (int i = 0; i < 256; i++) l[i] = i <= 10 ? i / 255.0 / 12.92 : pow((i / 255.0 + 0.055) / 1.055, 2.4);
    return l;
  }();
  return all;
}

Rgb meanOf(std::string_view id) { return rgb(surfaceInfo(id).color); }
std::array<Rgb, 7> tonesOf(std::string_view id) {
  const SurfaceInfo& info = surfaceInfo(id);
  const Rgb mid = rgb(info.color), other = rgb(info.varies), cool{58, 66, 116}, warm{255, 236, 190};
  // what is nearly white has its room below, what is nearly black above
  const double l = luma(mid) / 255, down = 0.5 + 0.28 * l, up = 1 + 0.5 * (1.1 - l);
  std::array<Rgb, 7> tones;
  for (int i = 0; i < 7; i++) {
    const double t = (i < 3 ? 3 - i : i - 3) / 3.0;
    if (i < 3) tones[i] = mix(lit(vivid(mid, 1.1), 1 - (1 - down) * t), cool, 0.2 * t);
    else tones[i] = mix(lit(mix(mid, other, 0.3 * t), 1 + (up - 1) * t), warm, 0.16 * t);
  }
  return tones;
}
Palette palette(std::string_view id) {
  const auto t = tonesOf(id);
  return {hexOf(t[5]), surfaceInfo(id).color, hexOf(t[1])};
}

}  // namespace env::surface
