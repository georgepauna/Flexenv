#include "cut.h"

namespace env::mesh {
namespace {
constexpr double EPS = 1e-6;
/** Whether a place is inside a convex piece and not on its edge. */
bool within(const List<double>& p, double x, double z) {
  double side = 0;
  for (int n = static_cast<int>(p.size()), i = 0, j = n - 2; i < n; j = i, i += 2) {
    const double dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = sqrt(dx * dx + dz * dz), d = l < 1e-12 ? 0 : (dx * (z - p[j + 1]) - dz * (x - p[j])) / l;
    if (abs(d) <= EPS || (side != 0 && sign(d) != side)) return false;
    side = sign(d);
  }
  return true;
}
/** Whether the stretch from a on, `l` long, goes through the inside of a convex piece. */
bool crosses(const List<double>& p, double ax, double az, double dx, double dz, double l) {
  bool left = false, right = false;
  double from = INF, to = -INF;
  for (int n = static_cast<int>(p.size()), i = 0, j = n - 2; i < n; j = i, i += 2) {
    const double da = (p[j] - ax) * -dz + (p[j + 1] - az) * dx, db = (p[i] - ax) * -dz + (p[i + 1] - az) * dx;
    if (db > EPS) left = true;
    if (db < -EPS) right = true;
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS) || abs(db) <= EPS) {
      // where the line goes through the piece's edge, as metres along the stretch
      const double t = abs(db) <= EPS ? 1 : da / (da - db), u = (p[j] + (p[i] - p[j]) * t - ax) * dx + (p[j + 1] + (p[i + 1] - p[j + 1]) * t - az) * dz;
      from = min(from, u), to = max(to, u);
    }
  }
  return left && right && min(to, l) - max(from, 0) > EPS * 4;
}
double area(const List<double>& p) {
  double a = 0;
  for (std::size_t i = 2; i + 3 < p.size(); i += 2) a += (p[i] - p[0]) * (p[i + 3] - p[1]) - (p[i + 2] - p[0]) * (p[i + 1] - p[1]);
  return abs(a) / 2;
}
}  // namespace

void squaresOn(const Doubles& ring, double x0, double z0, double s, Bytes& mark) {
  const int side = toInt(sqrt(double(mark.size()))), n = static_cast<int>(ring.size());
  const double e = EPS / s;
  const auto clampTo = [&](double v) { return toInt(min(side - 1, max(0, v))); };
  for (int i = 0, k = n - 2; i < n; k = i, i += 2) {
    const double ax = (ring[k] - x0) / s, az = (ring[k + 1] - z0) / s, bx = (ring[i] - x0) / s, bz = (ring[i + 1] - z0) / s, lo = min(az, bz), hi = max(az, bz);
    if (hi < -e || lo > side + e || max(ax, bx) < -e || min(ax, bx) > side + e) continue;
    for (int j = clampTo(floor(lo - e)); j <= clampTo(floor(hi + e)); j++) {
      // the part of the edge that lies in this row
      const double t0 = hi - lo < 1e-12 ? 0 : min(1, max(0, (j - e - az) / (bz - az))), t1 = hi - lo < 1e-12 ? 1 : min(1, max(0, (j + 1 + e - az) / (bz - az))), p = ax + (bx - ax) * t0, q = ax + (bx - ax) * t1, a = floor(min(p, q) - e), b = floor(max(p, q) + e);
      if (b < 0 || a >= side) continue;
      for (int c = clampTo(a); c <= clampTo(b); c++) mark[j * side + c] = 1;
    }
  }
}
List<double> clipped(const List<double>& p, double nx, double nz, double c, int w) {
  List<double> out;
  const int n = static_cast<int>(p.size()) / w;
  out.reserve(p.size() + 2 * w);
  for (int i = 0; i < n; i++) {
    const int a = i * w, b = ((i + 1) % n) * w;
    const double da = nx * p[a] + nz * p[a + 1] - c, db = nx * p[b] + nz * p[b + 1] - c;
    if (da <= 0) for (int k = 0; k < w; k++) out.push_back(p[a + k]);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const double t = da / (da - db);
      for (int k = 0; k < w; k++) out.push_back(p[a + k] + (p[b + k] - p[a + k]) * t);
    }
  }
  return out;
}
List<List<double>> splitBy(const List<double>& triangle, const List<const Done*>& cuts) {
  List<List<double>> pieces{triangle};
  double x0 = INF, z0 = INF, x1 = -INF, z1 = -INF;
  for (std::size_t i = 0; i < triangle.size(); i += 2) x0 = min(x0, triangle[i]), x1 = max(x1, triangle[i]), z0 = min(z0, triangle[i + 1]), z1 = max(z1, triangle[i + 1]);
  const auto by = filter(cuts, [&](const Done* d) { const Rect& b = d->laid->box; return b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0; });
  for (const Done* d : by) {
    const Doubles& r = d->ring;
    for (std::size_t i = 0; i < r.size(); i += 2) {
      const double x = r[i], z = r[i + 1];
      if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
      const int k = findIndex(pieces, [&](const List<double>& p) { return within(p, x, z); });
      if (k < 0) continue;
      const List<double> p = pieces[k];
      const std::size_t n = p.size();
      List<List<double>> fan;
      for (std::size_t a = 0; a < n; a += 2) fan.push_back({x, z, p[a], p[a + 1], p[(a + 2) % n], p[(a + 3) % n]});
      pieces.erase(pieces.begin() + k), pieces.insert(pieces.begin() + k, fan.begin(), fan.end());
    }
  }
  for (const Done* d : by) {
    const Doubles& r = d->ring;
    for (int n = static_cast<int>(r.size()), i = 0, j = n - 2; i < n; j = i, i += 2) {
      const double ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1];
      if (max(ax, bx) < x0 || min(ax, bx) > x1 || max(az, bz) < z0 || min(az, bz) > z1) continue;
      const double l = sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
      if (l < EPS) continue;
      const double dx = (bx - ax) / l, dz = (bz - az) / l, nx = -dz, nz = dx, c = nx * ax + nz * az;
      List<List<double>> next;
      for (List<double>& p : pieces) {
        if (crosses(p, ax, az, dx, dz, l)) next.push_back(clipped(p, nx, nz, c)), next.push_back(clipped(p, -nx, -nz, -c));
        else next.push_back(std::move(p));
      }
      pieces = std::move(next);
    }
  }
  return filter(pieces, [](const List<double>& p) { return area(p) > 1e-9; });
}

}  // namespace env::mesh
