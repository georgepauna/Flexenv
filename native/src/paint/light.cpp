#include "light.h"
#include "../land/raster.h"
#include "../sky/tint.h"

namespace env::paint {
using sky::lightOf, sky::lumen;

namespace {
/** How much of its colour the sky's light loses on what it falls on. */
constexpr double PALE = 0.35;
}  // namespace
P3 paled(const P3& above) {
  const double white = lumen(above);
  return {above[0] + (white - above[0]) * PALE, above[1] + (white - above[1]) * PALE, above[2] + (white - above[2]) * PALE};
}

Hills hillsOf(const Land& land) {
  using env::land::cubic;
  const double w = land.model->size[0], d = land.model->size[1], long_ = max(w, d) * (land.beyond ? 1.6 : 1), wide = long_ / (SWEEP - 1), cell = land.cell;
  Hills out{Floats(SWEEP * SWEEP), wide, long_};
  const auto at = [&](const Shared<F32>& f, double x, double z) { return cubic(f.data(), land.nx, land.nz, (x + w / 2) / cell, (z + d / 2) / cell); };
  for (int j = 0, k = 0; j < SWEEP; j++) for (int i = 0; i < SWEEP; i++, k++) {
    const double x = i * wide - long_ / 2, z = j * wide - long_ / 2;
    if (abs(x) <= w / 2 && abs(z) <= d / 2) out.high[k] = at(land.height, x, z) + max(0, at(land.ice, x, z));
    else if (land.beyond) { const Land::Beyond& b = *land.beyond; out.high[k] = cubic(b.height.data(), b.nx, b.nz, x / b.cell + (b.nx - 1) / 2.0, z / b.cell + (b.nz - 1) / 2.0); }
    else out.high[k] = -1e4;
  }
  return out;
}
bool hasMoved(const P3& last, const P3& to) {
  const double by = 0.012 * max(0.02, to[1]) * (to[1] > 0 ? 1 : 100);
  return abs(last[0] - to[0]) >= by || abs(last[1] - to[1]) >= by || abs(last[2] - to[2]) >= by;
}
void shadeOfHills(const Floats& h, int nx, int nz, double cell, const P3& to, Floats& out) {
  constexpr double NONE = -1e5;
  const double flat = len(to[0], to[2]), low = to[1] / max(flat, 1e-4);
  if (flat < 0.02 || low <= 0) {
    for (int k = 0; k < nx * nz; k++) out[k * 2] = to[1] <= 0 && flat >= 0.02 ? 1e5 : NONE, out[k * 2 + 1] = 1;
    return;
  }
  // a row at a time away from the light, each from the one before it, askew by as much as the light goes sideways meanwhile
  const bool along = abs(to[0]) >= abs(to[2]);
  const int n = along ? nx : nz, m = along ? nz : nx, a = along ? 1 : nx, b = along ? nx : 1;
  const double main = along ? to[0] : to[2], side = along ? to[2] : to[0], slip = side / abs(main), far = cell * sqrt(1 + slip * slip), falls = low * far, soft = 0.009 * far;
  const int from = main > 0 ? n - 1 : 0, step = main > 0 ? -1 : 1;
  for (int q = 0; q < n; q++) {
    const int i = from + q * step;
    for (int j = 0; j < m; j++) {
      const int k = i * a + j * b;
      out[k * 2] = NONE, out[k * 2 + 1] = 1;
      if (!q) continue;
      const double v = j + slip;
      if (v < 0 || v > m - 1) continue;
      const int c = static_cast<int>(min(m - 2, max(0, floor(v)))), e = (i - step) * a + c * b, f = e + b;
      const double t = min(1, max(0, v - c)), over = h[e] + (h[f] - h[e]) * t, shade = out[e * 2] + (out[f * 2] - out[e * 2]) * t;
      // (the edge begins sharp at each crest and is the softer the farther it has come)
      if (over > shade) out[k * 2] = over - falls, out[k * 2 + 1] = 1 + soft;
      else out[k * 2] = shade - falls, out[k * 2 + 1] = out[e * 2 + 1] + (out[f * 2 + 1] - out[e * 2 + 1]) * t + soft;
    }
  }
}

LookTold lookTold(const Look& l) {
  return {.shade = {l.shade == "real" ? 0.0 : l.shade == "soft" ? 1.0 : 2.0, l.bands, l.edge, l.hatch}, .tint = lightOf(l.shadow), .grade = {l.saturation, l.contrast, l.warm, l.haze}, .poster = l.poster, .line = lightOf(l.lineColor)};
}
V2 frostTold(const Now& n) {
  const auto& l = n.light;
  return {clamp(n.state.frost ? *n.state.frost : 0), smooth(0.02, 0.12, l.to[1]) * smooth(0.05, 0.4, lumen(l.sun)) * (1 - 0.85 * smooth(0.3, 0.9, n.state.weather.cloud))};
}
ShadeTold shadeTold(const Look& l, const Now& n, double floor) {
  const Daylight& d = n.light;
  // (a painter's shade is blue beside the light of a sun; under a shut sky all is shade, and snow would be blue under grey)
  const double sunny = lumen(d.sun) / (lumen(d.sun) + lumen(d.above) + 1e-6);
  // (a look that keeps its shade light keeps all light under a shut sky, for all is shade there: and where the land is white too, nothing would be left to tell a tree from it)
  const double white = smooth(0, 0.1, n.lying.snow) * (1 - smooth(0, 300, n.lying.line - floor));
  return {l.shadowed * (0.3 + 0.7 * smooth(0.03, 0.4, sunny)), l.fill * (1 - 0.65 * smooth(0.42, 1, n.state.weather.cloud) * white)};
}

}  // namespace env::paint
