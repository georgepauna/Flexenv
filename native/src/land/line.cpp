#include "line.h"

namespace env::land {

Line::Line(const Ring& points, bool closed) : closed(closed) {
  const Ring twice = points.size() > 1 ? Ring() : Ring{points[0], points[0]};
  const Ring& p = points.size() > 1 ? points : twice;
  const int size = static_cast<int>(p.size());
  many = closed ? size : size - 1;
  gone.assign(many + 1, 0.0), pieces.reserve(many);
  for (int i = 0; i < many; i++) {
    const V2 &a = p[i], &b = p[(i + 1) % size];
    const double dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    pieces.push_back({a[0], a[1], dx, dz, l2 > 0 ? 1 / l2 : 0}), gone[i + 1] = gone[i] + sqrt(l2);
  }
  long_ = gone[many];
}
V2 Line::place(double s) const {
  int i = 0;
  while (i < many - 1 && gone[i + 1] < s) i++;
  const double l = gone[i + 1] - gone[i], t = l > 0 ? min(1, max(0, (s - gone[i]) / l)) : 0;
  return {pieces[i].x + pieces[i].dx * t, pieces[i].z + pieces[i].dz * t};
}

}  // namespace env::land
