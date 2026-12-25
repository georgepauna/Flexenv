#include "raster.h"

namespace env::land {

Floats blur(const Floats& f, int nx, int nz, int r, int times) {
  Floats a = f, b(f.size());
  const double many = 2 * r + 1;
  // (what lies in reach is summed up as one goes along: a row for itself, the columns all at once, as they lie side by side)
  const auto rows = [&](const Floats& from, Floats& to) {
    for (int j = 0; j < nz; j++) {
      const F32* p = from.data() + static_cast<std::size_t>(j) * nx;
      F32* q = to.data() + static_cast<std::size_t>(j) * nx;
      double s = 0;
      for (int k = -r; k <= r; k++) s += p[clamp(k, 0, nx - 1)];
      for (int k = 0; k < nx; k++) q[k] = s / many, s += p[min(k + r + 1, nx - 1)] - p[max(k - r, 0)];
    }
  };
  Doubles sum(nx);
  const auto columns = [&](const Floats& from, Floats& to) {
    std::fill(sum.begin(), sum.end(), 0.0);
    double* s = sum.data();
    const auto row = [&](int j) { return from.data() + static_cast<std::size_t>(clamp(j, 0, nz - 1)) * nx; };
    for (int k = -r; k <= r; k++) {
      const F32* p = row(k);
      for (int i = 0; i < nx; i++) s[i] += p[i];
    }
    for (int k = 0; k < nz; k++) {
      F32* q = to.data() + static_cast<std::size_t>(k) * nx;
      const F32 *come = row(k + r + 1), *go = row(k - r);
      for (int i = 0; i < nx; i++) q[i] = s[i] / many, s[i] += come[i] - go[i];
    }
  };
  for (int t = 0; t < times; t++) rows(a, b), columns(b, a);
  return a;
}

namespace {
constexpr double A = 0.9238795325112867, B = 0.3826834323650898, C = 0.7071067811865476;
constexpr double WAYS[32] = {1, 0, A, B, C, C, B, A, 0, 1, -B, A, -C, C, -A, B, -1, 0, -A, -B, -C, -C, -B, -A, 0, -1, B, -A, C, -C, A, -B};
}  // namespace

Floats grain(uint32_t seed, int nx, int nz, double cell, double long_, double gain) {
  Floats out(static_cast<std::size_t>(nx) * nz, 0.0);
  const double hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2;
  double total = 0, high = 1, l = long_;
  for (int o = 0; o < 8 && (o == 0 || l > 2 * cell); o++, l /= 2.03, high *= gain) {
    const uint32_t s = seed + static_cast<uint32_t>(o) * 7919u;
    const double off = 17.13 * (o + 1);
    total += high;
    for (int j = 0, k = 0; j < nz; j++) {
      const double y = (j * cell - hz) / l - off, m = floor(y), v = y - m, t = v * v * v * (v * (v * 6 - 15) + 10);
      const int mi = static_cast<int>(m);
      double last = NaN, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0, dx = 0, dy = 0;
      for (int i = 0; i < nx; i++, k++) {
        const double x = (i * cell - hx) / l + off, n = floor(x), u = x - n;
        if (n != last) {
          const int ni = static_cast<int>(n);
          const uint32_t a = (hash2(s, ni, mi) & 15) * 2, b = (hash2(s, ni + 1, mi) & 15) * 2, c = (hash2(s, ni, mi + 1) & 15) * 2, d = (hash2(s, ni + 1, mi + 1) & 15) * 2;
          ax = WAYS[a], ay = WAYS[a + 1] * v, bx = WAYS[b], by = WAYS[b + 1] * v, cx = WAYS[c], cy = WAYS[c + 1] * (v - 1), dx = WAYS[d], dy = WAYS[d + 1] * (v - 1), last = n;
        }
        const double p = ax * u + ay, q = cx * u + cy, w = u * u * u * (u * (u * 6 - 15) + 10), e = p + (bx * (u - 1) + by - p) * w, f = q + (dx * (u - 1) + dy - q) * w;
        out[k] += (e + (f - e) * t) * 1.5 * high;
      }
    }
  }
  for (F32& v : out) v /= total;
  return out;
}

}  // namespace env::land
