#include "trace.h"

namespace env::fields {

List<Ring> rings(Call<double(double x, double z)> f, const Rect& box, double step) {
  const int nx = max(2, static_cast<int>(ceil((box[2] - box[0]) / step)) + 3), nz = max(2, static_cast<int>(ceil((box[3] - box[1]) / step)) + 3), N = nx * nz;
  Doubles v(static_cast<std::size_t>(N));
  const double x0 = box[0] - step, z0 = box[1] - step;
  // (nothing is inside at the edge of the box, so every ring closes)
  for (int j = 1; j < nz - 1; j++) for (int i = 1; i < nx - 1; i++) v[j * nx + i] = f(x0 + i * step, z0 + j * step);
  for (int k = 0; k < N; k++) if (k < nx || k >= N - nx || k % nx == 0 || k % nx == nx - 1) v[k] = min(v[k], -0.5 * step);
  // an edge of the lattice is told by its lesser point: twice that, and one more if it runs down. `next` holds what follows on each, -1 where nothing does, and `starts` those that something follows on, as they were found
  Ints next(static_cast<std::size_t>(N) * 2, -1), starts;
  const auto at = [&](int e) -> V2 {
    const int a = e >> 1, b = a + (e & 1 ? nx : 1), i = a % nx, j = (a - i) / nx;
    const double t = v[a] / (v[a] - v[b]);
    if (e & 1) return {x0 + i * step, z0 + (j + t) * step};
    return {x0 + (i + t) * step, z0 + j * step};
  };
  const auto go = [&](int p, int q) { if (next[p] < 0) starts.push_back(p); next[p] = q; };
  for (int j = 0; j < nz - 1; j++)
    for (int i = 0; i < nx - 1; i++) {
      const int a = j * nx + i, c = (v[a] > 0 ? 1 : 0) | (v[a + 1] > 0 ? 2 : 0) | (v[a + nx + 1] > 0 ? 4 : 0) | (v[a + nx] > 0 ? 8 : 0);
      const int n = a * 2, e = (a + 1) * 2 + 1, s = (a + nx) * 2, w = a * 2 + 1;
      // the ground inside is kept on the right hand
      switch (c) {
        case 1: go(w, n); break;
        case 2: go(n, e); break;
        case 3: go(w, e); break;
        case 4: go(e, s); break;
        case 5: go(w, n), go(e, s); break;
        case 6: go(n, s); break;
        case 7: go(w, s); break;
        case 8: go(s, w); break;
        case 9: go(s, n); break;
        case 10: go(n, e), go(s, w); break;
        case 11: go(s, e); break;
        case 12: go(e, w); break;
        case 13: go(e, n); break;
        case 14: go(n, w); break;
        default: break;
      }
    }
  List<Ring> out;
  for (const int start : starts) {
    if (next[start] < 0) continue;
    Ring ring;
    for (int e = start; next[e] >= 0;) {
      ring.push_back(at(e));
      const int to = next[e];
      next[e] = -1, e = to;
    }
    if (ring.size() > 2) out.push_back(std::move(ring));
  }
  return out;
}
double turnOf(const Ring& r) {
  double a = 0;
  for (std::size_t i = 0; i < r.size(); i++) {
    const V2 &p = r[i], &q = r[(i + 1) % r.size()];
    a += q[0] * p[1] - p[0] * q[1];
  }
  return a;
}
Ring thinned(const Ring& ring, double slack) {
  Ring out;
  for (std::size_t i = 0; i < ring.size(); i++) {
    const V2 a = out.empty() ? ring.back() : out.back(), &b = ring[i], &c = ring[(i + 1) % ring.size()];
    const double dx = c[0] - a[0], dz = c[1] - a[1], l = either(sqrt(dx * dx + dz * dz), 1);
    if (abs((b[0] - a[0]) * dz - (b[1] - a[1]) * dx) / l > slack || l > 24) out.push_back(b);
  }
  return out.size() > 2 ? out : ring;
}

}  // namespace env::fields
