#include "dome.h"
#include "../rng.h"
#include "ground.h"

namespace env::facet {
namespace {
/** Squares along the side of the sheet that is folded over the sky. */
constexpr int FOLDS = 36;
}  // namespace

Owned ownCorners(int points, const List<int>& index) {
  Owned o;
  for (int i = 0; i < points; i++) o.from.push_back(i);
  Bytes taken(static_cast<std::size_t>(points));
  for (std::size_t t = 0; t < index.size(); t += 3) {
    int e = 0;
    while (e < 3 && taken[index[t + e]]) e++;
    int first;
    if (e < 3) first = index[t + e], taken[first] = 1;
    else e = 0, first = static_cast<int>(o.from.size()), o.from.push_back(index[t]);
    append(o.index, std::array{first, index[t + (e + 1) % 3], index[t + (e + 2) % 3]});
  }
  return o;
}

SkyFacets skyFacets(uint32_t seed) {
  const uint32_t loose = hash(seed, "facet sky"), tones = hash(seed, "facet sky tones");
  const int m = FOLDS + 1;
  List<P3> points;
  // (a square folded into a pyramid and blown up to a half ball: its middle is over the eye and its rim the horizon)
  for (int j = 0; j < m; j++) for (int i = 0; i < m; i++) {
    const uint32_t h = hash2(loose, i, j);
    const bool ei = i == 0 || i == FOLDS, ej = j == 0 || j == FOLDS;
    const double u = (i + (ei ? 0 : ((h & 0xffff) / 65536.0 - 0.5) * 2.4 * LOOSE)) / FOLDS * 2 - 1, v = (j + (ej ? 0 : ((h >> 16) / 65536.0 - 0.5) * 2.4 * LOOSE)) / FOLDS * 2 - 1;
    const double x = (u + v) / 2, z = (u - v) / 2, y = max(0, 1 - abs(x) - abs(z)), l = sqrt(x * x + y * y + z * z);
    points.push_back({x / l, y / l, z / l});
  }
  List<int> index;
  const auto far = [&](int a, int b) { const P3 &p = points[a], &q = points[b]; return (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]); };
  for (int j = 0; j < FOLDS; j++) for (int i = 0; i < FOLDS; i++) {
    const int a = j * m + i, b = a + 1, c = a + m, d = c + 1;
    if (far(a, d) < far(b, c)) append(index, std::array{a, b, d, a, d, c});
    else append(index, std::array{a, b, c, b, d, c});
  }
  // under the horizon it goes on for a little and is shut there: one who stands high looks down on where land and air end
  List<int> rim;
  for (int i = 0; i < FOLDS; i++) rim.push_back(i);
  for (int j = 0; j < FOLDS; j++) rim.push_back(j * m + FOLDS);
  for (int i = FOLDS; i > 0; i--) rim.push_back(FOLDS * m + i);
  for (int j = FOLDS; j > 0; j--) rim.push_back(j * m);
  const int n = static_cast<int>(rim.size()), low = static_cast<int>(points.size());
  for (const int r : rim) { const P3 p = points[r]; const double l = sqrt(p[0] * p[0] + p[2] * p[2] + 0.09); points.push_back({p[0] / l, -0.3 / l, p[2] / l}); }
  points.push_back({0, -1, 0});
  for (int k = 0; k < n; k++) { const int k1 = (k + 1) % n; append(index, std::array{rim[k], low + k, rim[k1], rim[k1], low + k, low + k1, low + k, low + n, low + k1}); }
  const Owned own = ownCorners(static_cast<int>(points.size()), index);
  SkyFacets o;
  for (const int f : own.from) append(o.at, points[f]);
  o.mid.resize(o.at.size()), o.tone.resize(own.from.size() * 2);
  for (std::size_t t = 0; t < own.index.size(); t += 3) {
    P3 mid{};
    for (int e = 0; e < 3; e++) { const P3& p = points[own.from[own.index[t + e]]]; for (int c = 0; c < 3; c++) mid[c] += p[c]; o.index.push_back(static_cast<uint16_t>(own.index[t + e])); }
    const double l = sqrt(mid[0] * mid[0] + mid[1] * mid[1] + mid[2] * mid[2]);
    const int v = own.index[t];
    const uint32_t h = hash2(tones, static_cast<int>(t / 3), 0);
    for (int c = 0; c < 3; c++) o.mid[v * 3 + c] = mid[c] / l;
    o.tone[v * 2] = static_cast<uint8_t>(h & 255), o.tone[v * 2 + 1] = static_cast<uint8_t>(h >> 8 & 255);
  }
  return o;
}

}  // namespace env::facet
