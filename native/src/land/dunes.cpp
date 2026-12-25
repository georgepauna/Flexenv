#include "dunes.h"
#include "../noise.h"
#include "line.h"

namespace env::land {
namespace {

/** The tangent of 32 degrees: how steep dry sand lies on the lee of a dune. */
constexpr double LEE = 0.6248693519093275;

/** The side the wind blows on, from its foot 0 to the edge 1: hollow at first, then rising evenly, nearly level before the edge. */
double stoss(double t) { return t * t * (2.2 - 1.2 * t); }
/** Crescents across the wind, their horns before them; where sand is plenty they join into one another. */
Noise2 barchans(double H, double L, uint32_t seed) {
  const double wide = L * 1.25;
  const auto lay = fbm2(seed, {.octaves = 2});
  const auto much = noise2(seed + 1), ripple = noise2(seed + 2);
  return [=](double u0, double v0) {
    const double u = u0 + lay(u0 / L / 3.2, v0 / L / 3.2) * L * 0.9, v = v0 + lay(v0 / L / 3.7 + 9, u0 / L / 3.7) * L * 0.6;
    const int n = static_cast<int>(floor(u / L));
    double best = 0;
    for (int i = n - 1; i <= n + 1; i++) {
      const double shift = ((hash2(seed, i, 777) & 1023) / 1023.0) * wide;
      const int m = static_cast<int>(floor((v - shift) / wide));
      for (int j = m - 1; j <= m + 1; j++) {
        const uint32_t h = hash2(seed + 11, i, j);
        const double a = (h & 255) / 255.0, b = ((h >> 8) & 255) / 255.0, c = ((h >> 16) & 255) / 255.0, cv = (j + 0.5 + (a - 0.5) * 0.3) * wide + shift, cu = (i + 0.62 + (b - 0.5) * 0.3) * L, sand = clamp(0.72 + 0.7 * much(cu / L / 4, cv / L / 4)), size = (0.55 + 0.5 * c) * smooth(0.18, 0.62, sand);
        if (size <= 0.05) continue;
        const double half = wide * (0.42 + 0.36 * size), w = (v - cv) / half;
        if (w <= -1 || w >= 1) continue;
        // the crest bends back in the middle; the height goes off to the horns
        const double top = H * size * (1 - w * w) * (1 - 0.35 * w * w), d = cu + half * 0.62 * w * w - u, back = L * (0.5 + 0.38 * size);
        const double y = d >= 0 ? (d >= back ? 0 : top * stoss(1 - d / back)) : top + d * LEE;
        if (y > best) best = y;
      }
    }
    // (small ones ride on the backs of the great)
    return best > 0 ? best + min(1, best / (0.5 * H)) * 0.05 * H * ripple(u / (L * 0.16), v / (L * 0.4)) : 0;
  };
}

/** Long ridges the way the wind goes, winding a little, each side steep by turns. */
Noise2 lines(double H, double L, uint32_t seed) {
  const auto bend = fbm2(seed, {.octaves = 3});
  const auto much = noise2(seed + 1), snake = noise2(seed + 2);
  return [=](double u, double v) {
    const double p = v / L + bend(u / L / 5, v / L / 2.6) * 0.85;
    const int i = static_cast<int>(floor(p));
    double best = 0;
    for (int k = i - 1; k <= i + 1; k++) {
      const double a = (hash2(seed, k, 5) & 1023) / 1023.0, wind = snake(u / L / 0.9 + k * 7.3, k * 3.1) * 0.13, d = (p - k - 0.5 - (a - 0.5) * 0.36 - wind) * L, high = H * clamp(0.82 + 0.5 * much(u / L / 2.3 + k * 5.7, k * 1.7), 0.12, 1.15);
      // the crest leans to the side the wind last came from
      const double leans = snake(u / L / 1.8 + k * 2.9, 40) * 1.6, side = d * leans > 0 ? 1 : 0.55 + 0.45 * (1 - min(1, abs(leans))), q = abs(d), run = high / (LEE * side), t = 1 - q / (run * 1.5), y = t <= 0 ? 0 : high * (t > 0.4 ? 1 - (1 - t) * 1.2222 : t * t * 1.6667);
      if (y > best) best = y;
    }
    return best;
  };
}

/** Great heaps where the wind goes round with the year: three to five crests wind down from each top, steep by them and ever flatter to a broad foot. */
Noise2 stars(double H, double L, uint32_t seed) {
  struct Arm { V2 way; double bend, long_; };
  struct Star { double x, y, high; List<Arm> arms; };
  const auto warp = fbm2(seed, {.octaves = 3});
  const auto snake = noise2(seed + 1);
  const auto make = [=](int i, int j) {
    Rng r = rng(hash2(seed, i, j));
    const int many = r.int_(3, 5);
    const double turn = r() * TAU, x = (i + 0.5 + r.range(-0.3, 0.3)) * L, y = (j + 0.5 + r.range(-0.3, 0.3)) * L;
    Star one{x, y, H * r.range(0.45, 1), {}};
    for (int k = 0; k < many; k++) {
      const double a = turn + ((k + r.range(-0.28, 0.28)) / many) * TAU, bend = r.range(-0.55, 0.55);
      one.arms.push_back({{cos(a), sin(a)}, bend, L * r.range(0.55, 0.95)});
    }
    return one;
  };
  return [=, made = std::unordered_map<int, Star>()](double u0, double v0) mutable {
    const double u = u0 + warp(u0 / L / 0.9, v0 / L / 0.9) * L * 0.2, v = v0 + warp(v0 / L / 0.9 + 5, u0 / L / 0.9) * L * 0.2;
    const int i = static_cast<int>(floor(u / L)), j = static_cast<int>(floor(v / L));
    double best = 0;
    for (int q = j - 1; q <= j + 1; q++) for (int p = i - 1; p <= i + 1; p++) {
      const int key = (p + 4096) * 8192 + q + 4096;
      auto was = made.find(key);
      if (was == made.end()) was = made.emplace(key, make(p, q)).first;
      const Star& s = was->second;
      const double dx = u - s.x, dz = v - s.y;
      for (const Arm& arm : s.arms) {
        const double ax = arm.way[0], az = arm.way[1], along = dx * ax + dz * az, t = clamp(along / arm.long_), side = dx * az - dz * ax - arm.bend * arm.long_ * t * t - snake(along / (H * 2.2) + p * 3.1 + ax * 9, q * 5.3 + az * 9) * H * 0.55 * smooth(0, 0.25, t), over = max(0, along - arm.long_), off = sqrt(side * side + (along < 0 ? along * along : over * over)), top = s.high * (1 - 0.86 * t) * (1 - 0.25 * t);
        const double k = 1 + (off * LEE * 0.5) / max(1e-6, top), y = top / (k * k);
        if (y > best) best = y;
      }
    }
    return best;
  };
}

}  // namespace

Former dunes(const form::Dunes& f, uint32_t seed, const Model& model) {
  Rng r = rng(seed);
  const double H = f.height, L = f.length, ux = f.to[0], uz = f.to[1], fade = orElse(f.fade, 50), ox = r.range(-50, 50), oz = r.range(-50, 50);
  const bool sea = model.waters.sea;
  const auto rough = fbm2(seed + 7, {.octaves = 3});
  const Noise2 high = f.shape == "barchan" ? barchans(H, L, seed) : f.shape == "line" ? lines(H, L, seed) : stars(H, L, seed);
  Former out;
  if (f.within) out.box = boxOf(*f.within);
  out.late = "sand";
  out.lay = [=, ring = f.within ? Opt<Line>(Line(*f.within, true)) : Opt<Line>()](double x, double z, Spot& s) mutable {
    double share = ring ? 1 - smooth(-fade, 0, ring->off(x, z)) : 1;
    // (no dune goes on under the sea)
    if (sea) share *= smooth(1.5, 6, s.h);
    if (share <= 0) return;
    const double u = x * ux + z * uz, v = -x * uz + z * ux, y = high(u + ox * L, v + oz * L);
    s.h += share * (y + rough((u / L) * 1.3, (v / L) * 0.9) * H * 0.1);
  };
  return out;
}

}  // namespace env::land
