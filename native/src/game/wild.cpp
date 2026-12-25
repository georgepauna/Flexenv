#include "wild.h"

namespace env::game {

void distances(Floats& f, int nx, int nz, double cell) {
  const double a = cell, b = cell * 1.4142;
  const int N = nx * nz;
  for (int k = 0; k < N; k++) if (f[k] != 0) f[k] = 1e9;
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    double d = f[k];
    if (d == 0) continue;
    if (i > 0 && f[k - 1] + a < d) d = f[k - 1] + a;
    if (j > 0) {
      const int q = k - nx;
      if (f[q] + a < d) d = f[q] + a;
      if (i > 0 && f[q - 1] + b < d) d = f[q - 1] + b;
      if (i < nx - 1 && f[q + 1] + b < d) d = f[q + 1] + b;
    }
    f[k] = d;
  }
  for (int j = nz - 1, k = N - 1; j >= 0; j--) for (int i = nx - 1; i >= 0; i--, k--) {
    double d = f[k];
    if (d == 0) continue;
    if (i < nx - 1 && f[k + 1] + a < d) d = f[k + 1] + a;
    if (j < nz - 1) {
      const int q = k + nx;
      if (f[q] + a < d) d = f[q] + a;
      if (i < nx - 1 && f[q + 1] + b < d) d = f[q + 1] + b;
      if (i > 0 && f[q - 1] + b < d) d = f[q - 1] + b;
    }
    f[k] = d;
  }
}
void shores(Going& g) {
  const int N = g.nx * g.nz;
  Floats dry(N, 0);
  for (int k = 0; k < N; k++) (g.deep[k] > DAMP ? dry : g.shore)[k] = 1;
  distances(g.shore, g.nx, g.nz, g.cell), distances(dry, g.nx, g.nz, g.cell);
  for (int k = 0; k < N; k++) if (dry[k] > 0) g.shore[k] = -max(dry[k], g.wide[k] / 2);
}

const Going& wildGoing(const Land& land) {
  return land.height.side().keep<Going>([&] {
    const int nx = land.nx, nz = land.nz, N = nx * nz;
    const double cell = land.cell;
    Going g{.nx = nx, .nz = nz, .cell = cell, .x0 = -land.model->size[0] / 2, .z0 = -land.model->size[1] / 2, .high = Floats(N, 0), .deep = Floats(N, 0), .wide = Floats(N, 0), .shore = Floats(N, 0), .built = Bytes(N)};
    Floats &high = g.high, &deep = g.deep, &wide = g.wide;
    for (int k = 0; k < N; k++) {
      // (as it is reckoned, before it is rounded to be kept)
      const double h = land.height[k] + land.ice[k];
      const int b = land.body[k];
      high[k] = h;
      if (b != NONE) deep[k] = max(0, (b == SEA ? 0 : land.lakes[b - LAKE].level) - h);
    }
    for (const River& r : land.rivers) for (std::size_t i = 0; i + 1 < r.line.size(); i++) {
      const V2 &a = r.line[i], &b = r.line[i + 1];
      const double half = max(r.width[i], r.width[i + 1]) / 2, d = felt((r.depth[i] + r.depth[i + 1]) / 2, r.speed[i]), level = r.level[i];
      along(g, a, b, [&](int k, double t) {
        if (deep[k] > d) return;
        deep[k] = max(deep[k], d), wide[k] = max(wide[k], half * 2), high[k] = min(high[k], lerp(r.level[i], r.level[i + 1], t));
      });
      if (half > cell * 0.7) stamp(g, a[0], a[1], half, [&](int k, double q) {
        const double e = d * (1 - (q / half) * (q / half));
        if (deep[k] < e) deep[k] = e, wide[k] = max(wide[k], half * 2), high[k] = min(high[k], level);
      });
    }
    shores(g);
    return g;
  });
}

double stands(const Going& g, int k) {
  const int nx = g.nx, nz = g.nz, i = k % nx, j = k / nx;
  const Floats& h = g.high;
  const double y = h[k];
  // (a way is level across, whatever it lies on, and so is a bridge)
  if (g.built[k]) return 0;
  const double dx = min(i > 0 ? abs(h[k - 1] - y) : INF, i < nx - 1 ? abs(h[k + 1] - y) : INF), dz = min(j > 0 ? abs(h[k - nx] - y) : INF, j < nz - 1 ? abs(h[k + nx] - y) : INF);
  return sqrt(dx * dx + dz * dz) / g.cell;
}
void crossed(const Going& g, const V2& a, const V2& b, Call<void(int, int, int, int, double)> f) {
  const int nx = g.nx, nz = g.nz;
  const double u0 = (a[0] - g.x0) / g.cell, v0 = (a[1] - g.z0) / g.cell, du = (b[0] - a[0]) / g.cell, dv = (b[1] - a[1]) / g.cell;
  const int i0 = static_cast<int>(max(0, floor(min(u0, u0 + du)))), i1 = static_cast<int>(min(nx - 1, floor(max(u0, u0 + du))));
  for (int j = static_cast<int>(max(0, floor(min(v0, v0 + dv)))); j <= min(nz - 1, floor(max(v0, v0 + dv))); j++) for (int i = i0; i <= i1; i++) for (int q = 0; q < 4; q++) {
    // from (p, j) by (e, r)
    const int p = i + (q == 3 ? 1 : 0), e = q == 0 || q == 2 ? 1 : q == 3 ? -1 : 0, r = q ? 1 : 0;
    const double d = du * r - dv * e;
    if (abs(d) < 1e-12 || p + e >= nx || p >= nx || j + r >= nz) continue;
    const double t = ((p - u0) * r - (j - v0) * e) / d, s = ((p - u0) * dv - (j - v0) * du) / d;
    if (t >= -1e-9 && t <= 1 + 1e-9 && s >= -1e-9 && s <= 1 + 1e-9) f(j * nx + i, q, j * nx + p, (j + r) * nx + p + e, t);
  }
}
Parts parts(const Going& g, const Legs& l, const Bytes* bars) {
  const int N = g.nx * g.nz;
  Parts all{Ints(N), {}};
  Ints list(N);
  for (int k = 0, n = 0; k < N; k++) if (!all.of[k] && g.deep[k] <= l.wade) {
    n++;
    all.sizes.push_back({n, flood(g, k, l, all.of, n, list, bars)});
  }
  sort(all.sizes, [](const auto& a, const auto& b) { return b[1] - a[1] ? b[1] - a[1] : a[0] - b[0]; });
  return all;
}

}  // namespace env::game
