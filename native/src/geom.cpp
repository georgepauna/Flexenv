#include "geom.h"

namespace env {

V2 turned(const V2& p, double a) {
  const double c = cos(a), s = sin(a);
  return {p[0] * c + p[1] * s, -p[0] * s + p[1] * c};
}
Ring rectangle(const V2& at, double width, double depth, double turn) {
  Ring r{{-width / 2, -depth / 2}, {width / 2, -depth / 2}, {width / 2, depth / 2}, {-width / 2, depth / 2}};
  for (V2& p : r) {
    const V2 q = turned(p, turn);
    p = {q[0] + at[0], q[1] + at[1]};
  }
  return r;
}
Rect boxOf(const Ring& ring) {
  Rect r{INF, INF, -INF, -INF};
  for (const V2& p : ring) r[0] = min(r[0], p[0]), r[1] = min(r[1], p[1]), r[2] = max(r[2], p[0]), r[3] = max(r[3], p[1]);
  return r;
}
bool inside(const Ring& ring, double x, double z) {
  bool c = false;
  const std::size_t n = ring.size();
  for (std::size_t i = 0, j = n - 1; i < n; j = i++) {
    const double ax = ring[i][0], az = ring[i][1], bx = ring[j][0], bz = ring[j][1];
    if ((az > z) != (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
  }
  return c;
}
Along alongLine(const Ring& line, double x, double z, bool closed) {
  double far = INF, along = 0, tt = 0, gone = 0;
  const int m = static_cast<int>(line.size()), n = closed ? m : m - 1;
  int at = 0;
  for (int i = 0; i < n; i++) {
    const V2 &a = line[i], &b = line[(i + 1) % m];
    const double ax = a[0], az = a[1], dx = b[0] - ax, dz = b[1] - az, l2 = dx * dx + dz * dz, l = std::sqrt(l2);
    const double t = l2 > 0 ? clamp(((x - ax) * dx + (z - az) * dz) / l2) : 0, px = ax + dx * t - x, pz = az + dz * t - z, d = px * px + pz * pz;
    if (d < far) far = d, along = gone + l * t, at = i, tt = t;
    gone += l;
  }
  return {std::sqrt(far), along, at, tt};
}
double offRing(const Ring& ring, double x, double z) {
  const double d = alongLine(ring, x, z, true).far;
  return inside(ring, x, z) ? -d : d;
}

}  // namespace env
