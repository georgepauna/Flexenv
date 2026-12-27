#include "dome.h"

namespace env::facet {
namespace {
/** Squares along the side of the sheet that is folded over the sky, and along that of a shut one, which has clouds told at its points. */
constexpr int OPEN = 20, SHUT = 40;
/** Ways between points of the cloth to one radian along the horizon; overhead, where few look, it is half as many. In a picture half as wide again as it is high, that takes in 55 degrees upright, an edge is 4.4 % of the width on the whole. */
constexpr double CLOTHED = 25;
/** As a ball is seen from its lowest point on a sheet over it: what is as long as it is wide stays so. */
V2 onOf(const P3& w) { return {w[0] / (1 + w[1]) * CLOTHED, w[2] / (1 + w[1]) * CLOTHED}; }
}  // namespace

SkyFacets skyFacets(bool shut) {
  const int FOLDS = shut ? SHUT : OPEN, m = FOLDS + 1;
  SkyFacets o;
  // (a square folded into a pyramid and blown up to a half ball: its middle is over the eye and its rim the horizon)
  for (int j = 0; j < m; j++) for (int i = 0; i < m; i++) {
    const double u = double(i) / FOLDS * 2 - 1, v = double(j) / FOLDS * 2 - 1, x = (u + v) / 2, z = (u - v) / 2, y = max(0, 1 - abs(x) - abs(z)), l = sqrt(x * x + y * y + z * z);
    const P3 w{x / l, y / l, z / l};
    append(o.at, w), append(o.on, onOf(w));
  }
  // (cut so that none lies over a fold)
  for (int j = 0; j < FOLDS; j++) for (int i = 0; i < FOLDS; i++) {
    const uint16_t a = static_cast<uint16_t>(j * m + i), b = a + 1, c = static_cast<uint16_t>(a + m), d = c + 1;
    if ((i < FOLDS / 2) == (j < FOLDS / 2)) append(o.index, std::array<uint16_t, 6>{a, b, d, a, d, c});
    else append(o.index, std::array<uint16_t, 6>{a, b, c, b, d, c});
  }
  // under the horizon it goes on for a little and is shut there: one who stands high looks down on where land and air end
  List<uint16_t> rim;
  for (int i = 0; i < FOLDS; i++) rim.push_back(static_cast<uint16_t>(i));
  for (int j = 0; j < FOLDS; j++) rim.push_back(static_cast<uint16_t>(j * m + FOLDS));
  for (int i = FOLDS; i > 0; i--) rim.push_back(static_cast<uint16_t>(FOLDS * m + i));
  for (int j = FOLDS; j > 0; j--) rim.push_back(static_cast<uint16_t>(j * m));
  const int n = static_cast<int>(rim.size());
  const uint16_t low = static_cast<uint16_t>(m * m), foot = static_cast<uint16_t>(low + n);
  for (const uint16_t r : rim) {
    const double x = o.at[r * 3], z = o.at[r * 3 + 2], l = sqrt(x * x + z * z + 0.09);
    const P3 w{x / l, -0.3 / l, z / l};
    append(o.at, w), append(o.on, onOf(w));
  }
  append(o.at, P3{0, -1, 0}), append(o.on, V2{0, 0});
  for (int k = 0; k < n; k++) {
    const int k1 = (k + 1) % n;
    append(o.index, std::array<uint16_t, 9>{rim[k], static_cast<uint16_t>(low + k), rim[k1], rim[k1], static_cast<uint16_t>(low + k), static_cast<uint16_t>(low + k1), static_cast<uint16_t>(low + k), foot, static_cast<uint16_t>(low + k1)});
  }
  return o;
}

}  // namespace env::facet
