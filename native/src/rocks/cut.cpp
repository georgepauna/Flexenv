#include "cut.h"

namespace env::rocks {

Cut cutBy(const Planes& planes, double big) {
  Cut c;
  List<P3>& at = c.at;
  for (int i = 0; i < 8; i++) at.push_back({i & 1 ? big : -big, i & 2 ? big : -big, i & 4 ? big : -big});
  c.faces = {{{1, 3, 7, 5}, -1}, {{0, 4, 6, 2}, -1}, {{2, 6, 7, 3}, -1}, {{0, 1, 5, 4}, -1}, {{4, 5, 7, 6}, -1}, {{0, 2, 3, 1}, -1}};
  List<double> off;
  // (few at a time: they are looked through and not hashed)
  List<std::array<int, 3>> made;
  List<std::array<int, 2>> next;
  for (std::size_t n = 0; n < planes.size(); n++) {
    const Plane& q = planes[n];
    off.clear(), made.clear(), next.clear();
    for (const P3& p : at) off.push_back(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3]);
    List<Cut::Face> kept;
    // (a corner that all but lies in the plane is taken as within it, so no face is a hair wide)
    const auto out = [&](int i) { return off[i] > 1e-7; };
    const auto meet = [&](int a, int b) {
      const int lo = min(a, b), hi = max(a, b);
      for (const auto& m : made) if (m[0] == lo && m[1] == hi) return m[2];
      const P3 p = at[lo], r = at[hi];
      const double u = off[lo], v = off[hi], t = u / (u - v);
      at.push_back({p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, p[2] + (r[2] - p[2]) * t});
      made.push_back({lo, hi, static_cast<int>(at.size()) - 1});
      return made.back()[2];
    };
    for (const Cut::Face& f : c.faces) {
      Cut::Face left{{}, f.of};
      List<int>& ring = left.ring;
      int from = -1, to = -1;
      for (std::size_t i = 0; i < f.ring.size(); i++) {
        const int a = f.ring[i], b = f.ring[(i + 1) % f.ring.size()];
        if (!out(a)) ring.push_back(a);
        if (!out(a) && out(b)) ring.push_back(from = meet(a, b));
        if (out(a) && !out(b)) ring.push_back(to = meet(a, b));
      }
      if (from >= 0) {
        auto it = std::find_if(next.begin(), next.end(), [&](const auto& e) { return e[0] == to; });
        if (it != next.end()) (*it)[1] = from;
        else next.push_back({to, from});
      }
      if (ring.size() > 2) kept.push_back(std::move(left));
    }
    if (next.size() > 2) {
      // (the new face goes round against the way its neighbours leave it)
      const auto after = [&](int i) { for (const auto& e : next) if (e[0] == i) return e[1]; return -1; };
      const int start = next[0][0];
      List<int> ring{start};
      for (int i = after(start); i != start && i != -1 && ring.size() <= next.size(); i = after(i)) ring.push_back(i);
      kept.push_back({std::move(ring), static_cast<int>(n)});
    }
    c.faces = std::move(kept);
  }
  return c;
}
Ring sectionAt(const Planes& planes, double y, double big) {
  Ring ring{{-big, -big}, {big, -big}, {big, big}, {-big, big}};
  for (const Plane& q : planes) {
    if (ring.empty()) break;
    ring = clipped(ring, q[0], q[2], q[3] - q[1] * y);
  }
  return ring;
}
Ring clipped(const Ring& ring, double a, double b, double w) {
  Ring out;
  for (std::size_t i = 0; i < ring.size(); i++) {
    const V2 &p = ring[i], &q = ring[(i + 1) % ring.size()];
    const double u = a * p[0] + b * p[1] - w, v = a * q[0] + b * q[1] - w;
    if (u <= 0) out.push_back(p);
    if ((u <= 0) != (v <= 0)) out.push_back({p[0] + ((q[0] - p[0]) * u) / (u - v), p[1] + ((q[1] - p[1]) * u) / (u - v)});
  }
  if (out.size() <= 2) out.clear();
  return out;
}
double areaOf(const Ring& ring) {
  double s = 0;
  for (std::size_t i = 0, j = ring.size() - 1; i < ring.size(); j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return abs(s) / 2;
}

}  // namespace env::rocks
