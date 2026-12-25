#include "field.h"
#include "../maths.h"

namespace env::rocks {

const std::array<double, 4096>& THROWN() {
  static const auto all = [] {
    std::array<double, 4096> t{};
    for (int i = 0; i < 4096; i++) t[i] = (hash2(0x51ed27, i, 7) / 4294967296.0) * 2 - 1;
    return t;
  }();
  return all;
}
double lump(double x, double y, double z) {
  const double* const T = THROWN().data();
  const int i = toInt(floor(x)), j = toInt(floor(y)), k = toInt(floor(z));
  const double a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const int i0 = i & 15, i1 = (i + 1) & 15, j0 = (j & 15) << 4, j1 = ((j + 1) & 15) << 4, k0 = (k & 15) << 8, k1 = ((k + 1) & 15) << 8;
  const double p = T[i0 | j0 | k0], q = T[i0 | j1 | k0], r = T[i0 | j0 | k1], s = T[i0 | j1 | k1];
  const double e = p + (T[i1 | j0 | k0] - p) * u, f = q + (T[i1 | j1 | k0] - q) * u, g = r + (T[i1 | j0 | k1] - r) * u, h = s + (T[i1 | j1 | k1] - s) * u;
  const double m = e + (f - e) * v, n = g + (h - g) * v;
  return m + (n - m) * w;
}
double chip(double x, double y, double z) {
  const double* const T = THROWN().data();
  const auto thrown = [T](int i, int j, int k) { return T[(i & 15) | (j & 15) << 4 | (k & 15) << 8]; };
  const int i = toInt(floor(x)), j = toInt(floor(y)), k = toInt(floor(z));
  const double a = x - i, b = y - j, c = z - k, far = thrown(i + 1, j + 1, k + 1), p = thrown(i, j, k);
  // (which of the six tetrahedra of the cube: by which way is gone farthest, and which next)
  if (a >= b && a >= c) return p * (1 - a) + (b >= c ? thrown(i + 1, j, k) * (a - b) + thrown(i + 1, j + 1, k) * (b - c) + far * c : thrown(i + 1, j, k) * (a - c) + thrown(i + 1, j, k + 1) * (c - b) + far * b);
  if (b >= c) return p * (1 - b) + (a >= c ? thrown(i, j + 1, k) * (b - a) + thrown(i + 1, j + 1, k) * (a - c) + far * c : thrown(i, j + 1, k) * (b - c) + thrown(i, j + 1, k + 1) * (c - a) + far * a);
  return p * (1 - c) + (a >= b ? thrown(i, j, k + 1) * (c - a) + thrown(i + 1, j, k + 1) * (a - b) + far * b : thrown(i, j, k + 1) * (c - b) + thrown(i, j + 1, k + 1) * (b - a) + far * a);
}
Plane plane(const P3& n, double out) {
  const double l = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
  return {n[0] / l, n[1] / l, n[2] / l, out / l};
}
Plane through(const P3& n, const P3& at) { return plane(n, n[0] * at[0] + n[1] * at[1] + n[2] * at[2]); }
List<P3> ways(Rng& r, int count, double loose) {
  const double turn = r() * TAU;
  List<P3> out;
  for (int i = 0; i < count; i++) {
    const double y = 1 - (2 * (i + 0.5)) / count, s = sqrt(1 - y * y), a = turn + i * 2.399963229728653;
    const double x = s * cos(a) + (r() - 0.5) * loose, v = y + (r() - 0.5) * loose, z = s * sin(a) + (r() - 0.5) * loose, l = either(sqrt(x * x + v * v + z * z), 1);
    out.push_back({x / l, v / l, z / l});
  }
  return out;
}

}  // namespace env::rocks
