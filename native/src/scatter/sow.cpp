#include "sow.h"

namespace env::scatter {

Sower::Plot& Sower::plot(int i, int j) {
  const int64_t k = (int64_t(over(i, n)) + 32768) * 65536 + over(j, n) + 32768;
  if (k == last) return *lastPlot;
  auto& p = plots[k];
  Plot* const it = p ? p.get() : (p = std::make_unique<Plot>(n * n)).get();
  if (order.empty() || plots.size() > order.size()) {
    if (order.size() >= keep) { const auto old = plots.find(order.front()); gone.push_back(std::move(old->second)), plots.erase(old), order.pop_front(); }
    order.push_back(k);
  }
  last = k, lastPlot = it;
  return *it;
}
Sower::Cell& Sower::drawn(int i, int j) {
  Cell& c = plot(i, j)[cell(i, j)];
  if (c.state != UNASKED) return c;
  Seed s;
  if (!draw(i, j, s)) return c.state = EMPTY, c;
  int k = findIndex(names, [&](const Str* v) { return v == s.kind || *v == *s.kind; });
  if (k < 0) k = static_cast<int>(names.size()), names.push_back(s.kind);
  c.x = s.x, c.z = s.z, c.room = s.room, c.rank = s.rank, c.scale = s.scale, c.kind = static_cast<uint16_t>(k), c.variant = static_cast<uint8_t>(s.variant), c.state = MAYBE;
  return c;
}
bool Sower::stands(int i, int j) {
  Cell& p = drawn(i, j);
  if (p.state != MAYBE) return p.state == STANDS;
  const double x = p.x, z = p.z, room = p.room, rank = p.rank, size = double(PLOT) / n;
  const int r = static_cast<int>(ceil((room + most) / size));
  for (int b = -r; b <= r; b++)
    for (int a = -r; a <= r; a++) {
      if (!a && !b) continue;
      const Cell& t = drawn(i + a, j + b);
      if (t.state == EMPTY || t.state == OUT || t.rank < rank || (t.rank == rank && (b < 0 || (b == 0 && a < 0)))) continue;
      const double dx = t.x - x, dz = t.z - z, d = room + t.room;
      if (dx * dx + dz * dz < d * d && stands(i + a, j + b)) return p.state = OUT, false;
    }
  p.state = STANDS;
  return true;
}
void Sower::each(int px, int pz, int more, Call<void(int, double, double, const Str&, int, double, double)> f) {
  const Asked asked(*this);
  for (int j = pz * n - more; j < (pz + 1) * n + more; j++)
    for (int i = px * n - more; i < (px + 1) * n + more; i++) {
      if (!stands(i, j)) continue;
      const Cell& p = drawn(i, j);
      f(cell(i, j), p.x, p.z, *names[p.kind], p.variant, p.scale, p.room);
    }
}
bool Sower::some(double x, double z, double r, Call<bool(int, int, int, double, double, const Str&, int, double)> f) {
  const Asked asked(*this);
  const double size = double(PLOT) / n;
  for (int j = static_cast<int>(floor((z - r) / size)); j <= floor((z + r) / size); j++)
    for (int i = static_cast<int>(floor((x - r) / size)); i <= floor((x + r) / size); i++) {
      const Cell& p = drawn(i, j);
      if (p.state == EMPTY || p.state == OUT || (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) > r * r || !stands(i, j)) continue;
      if (f(over(i, n), over(j, n), cell(i, j), p.x, p.z, *names[p.kind], p.variant, p.scale)) return true;
    }
  return false;
}
double Sower::off(double x, double z, double r, double part) {
  const Asked asked(*this);
  const double size = double(PLOT) / n, R = r + most * part;
  double best = INF;
  for (int j = static_cast<int>(floor((z - R) / size)); j <= floor((z + R) / size); j++)
    for (int i = static_cast<int>(floor((x - R) / size)); i <= floor((x + R) / size); i++) {
      const Cell& p = drawn(i, j);
      if (p.state == EMPTY || p.state == OUT) continue;
      const double d = sqrt((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z)) - p.room * part;
      if (d < best && d < r && stands(i, j)) best = d;
    }
  return best;
}

}  // namespace env::scatter
