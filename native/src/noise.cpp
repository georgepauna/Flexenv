#include "noise.h"

namespace env {
namespace {
// sixteen even ways round, written out as numbers made by the exact root alone
constexpr double A = 0.9238795325112867, B = 0.3826834323650898, C = 0.7071067811865476;
constexpr double G2[32] = {1, 0, A, B, C, C, B, A, 0, 1, -B, A, -C, C, -A, B, -1, 0, -A, -B, -C, -C, -B, -A, 0, -1, B, -A, C, -C, A, -B};
constexpr double G3[48] = {1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1};
double fade(double t) { return t * t * t * (t * (t * 6 - 15) + 10); }
}  // namespace

double Gradient2::operator()(double x, double y) const {
  const double fi = std::floor(x), fj = std::floor(y), u = x - fi, v = y - fj;
  const uint32_t i = word(fi), j = word(fj);
  const double *g00 = G2 + (hash2(seed, i, j) & 15) * 2, *g10 = G2 + (hash2(seed, i + 1, j) & 15) * 2, *g01 = G2 + (hash2(seed, i, j + 1) & 15) * 2, *g11 = G2 + (hash2(seed, i + 1, j + 1) & 15) * 2;
  const double a = g00[0] * u + g00[1] * v, b = g10[0] * (u - 1) + g10[1] * v;
  const double c = g01[0] * u + g01[1] * (v - 1), d = g11[0] * (u - 1) + g11[1] * (v - 1);
  const double s = fade(u), t = fade(v), p = a + (b - a) * s, q = c + (d - c) * s;
  return (p + (q - p) * t) * 1.5;
}
double Gradient3::operator()(double x, double y, double z) const {
  const double fi = std::floor(x), fj = std::floor(y), fk = std::floor(z), u = x - fi, v = y - fj, w = z - fk;
  const uint32_t i = word(fi), j = word(fj), k = word(fk);
  const auto g = [&](uint32_t a, uint32_t b, uint32_t c) {
    const double* h = G3 + (hash2(seed + imul(k + c, 0x2545f491u), i + a, j + b) & 15) * 3;
    return h[0] * (u - a) + h[1] * (v - b) + h[2] * (w - c);
  };
  const auto mix = [](double a, double b, double q) { return a + (b - a) * q; };
  const double s = fade(u), t = fade(v), r = fade(w);
  return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), s), mix(g(0, 1, 0), g(1, 1, 0), s), t), mix(mix(g(0, 0, 1), g(1, 0, 1), s), mix(g(0, 1, 1), g(1, 1, 1), s), t), r);
}

Layers layersOf(uint32_t seed, const Octaves& o, int octaves) {
  Layers l{seed, orElse(o.octaves, octaves), orElse(o.lacunarity, 2.03), orElse(o.gain, 0.5), 0};
  double a = 1;
  for (int i = 0; i < l.octaves; i++, a *= l.gain) l.total += a;
  return l;
}
double Fbm2::operator()(double x, double y) const {
  double s = 0, a = 1 / total;
  for (int i = 0; i < octaves; i++, a *= gain, x = x * lacunarity + 17.13, y = y * lacunarity - 9.77) s += Gradient2{seed + static_cast<uint32_t>(i) * 7919u}(x, y) * a;
  return s;
}
double Fbm3::operator()(double x, double y, double z) const {
  double s = 0, a = 1 / total;
  for (int i = 0; i < octaves; i++, a *= gain, x = x * lacunarity + 17.13, y = y * lacunarity - 9.77, z = z * lacunarity + 5.31) s += Gradient3{seed + static_cast<uint32_t>(i) * 7919u}(x, y, z) * a;
  return s;
}
double Ridged2::operator()(double x, double y) const {
  double s = 0, a = 1 / total, last = 1;
  for (int i = 0; i < octaves; i++, a *= gain, x = x * lacunarity + 17.13, y = y * lacunarity - 9.77) {
    double v = 1 - std::fabs(Gradient2{seed + static_cast<uint32_t>(i) * 7919u}(x, y));
    v *= v * last;
    last = v < 0 ? 0 : v > 1 ? 1 : v;
    s += v * a;
  }
  return s;
}

Cell Cells2::operator()(double x, double y) const {
  Cell out;
  const double i = std::floor(x), j = std::floor(y);
  double a = INF, b = INF;
  for (int q = -1; q <= 1; q++)
    for (int p = -1; p <= 1; p++) {
      const uint32_t h = hash2(seed, i + p, j + q);
      const double px = i + p + 0.5 + ((h & 0xffff) / 65536.0 - 0.5) * jitter, py = j + q + 0.5 + ((h >> 16) / 65536.0 - 0.5) * jitter;
      const double d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < a) b = a, a = d, out.id = h, out.x = px, out.y = py;
      else if (d < b) b = d;
    }
  out.near = std::sqrt(a);
  out.next = std::sqrt(b);
  return out;
}

}  // namespace env
