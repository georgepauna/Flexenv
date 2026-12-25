#include "plots.h"
#include "../noise.h"
#include "../rng.h"

namespace env::fields {
namespace {
using Add = Call<void(double u0, double u1, double v0, double v1, bool down)>;
/** Long acres side by side, now and then two or three in one hand. */
void strips(Add add, double u0, double u1, double v0, double v1, double wide, bool down, Rng& r) {
  const double a = down ? u0 : v0, b = down ? u1 : v1;
  const int n = max(1, static_cast<int>(round((b - a) / wide)));
  for (int i = 0; i < n;) {
    int some = 2;
    if (!(r() < 0.22)) some = r() < 0.06 ? 3 : 1;
    const int k = min(n - i, some);
    const double p = i ? a + ((b - a) * i) / n : a, q = i + k == n ? b : a + ((b - a) * (i + k)) / n;
    if (down) add(p, q, v0, v1, true);
    else add(u0, u1, p, q, false);
    i += k;
  }
}
/** Halved and halved again across its longer side, not quite in the middle, until it is about the size asked for. */
void halve(Add add, double u0, double u1, double v0, double v1, double area, double off, Rng& r) {
  const double w = u1 - u0, h = v1 - v0;
  const double enough = r.range(0.75, 1.9);
  const double t = 0.5 + r.range(-off, off);
  const double lean = r.range(0.8, 1.25);
  if (w * h < area * enough) return add(u0, u1, v0, v1, h > w);
  if (w * lean > h) halve(add, u0, u0 + w * t, v0, v1, area, off, r), halve(add, u0 + w * t, u1, v0, v1, area, off, r);
  else halve(add, u0, u1, v0, v0 + h * t, area, off, r), halve(add, u0, u1, v0 + h * t, v1, area, off, r);
}
}  // namespace

Layout layout(double seed, const Use& use, double turn, const V2& half) {
  const double p = use.parcel;
  const bool strip = use.lay == "strip", square = use.lay == "square";
  const double S = p * (strip ? 3 : square ? 2.6 : 3), c = cos(turn), s = sin(turn), far = sqrt(half[0] * half[0] + half[1] * half[1]) + S;
  const Gradient2 big = noise2(hash(seed, "fields/bend")), fine = noise2(hash(seed, "fields/kink"));
  const double wild = square ? 0 : strip ? 0.6 : 1;
  const uint32_t lineSeed = hash(seed, "fields/lines"), trackSeed = hash(seed, "fields/tracks"), cutSeed = hash(seed, "fields/cut");
  Layout out;
  out.to = [=](double u, double v) -> V2 {
    const double k = S * 3.1, f = p * 2.1, du = (big(u / k, v / k) * 0.42 * S + fine(u / f, v / f) * 0.34 * p) * wild, dv = (big(u / k + 31.7, v / k - 12.3) * 0.42 * S + fine(u / f - 17.1, v / f + 5.3) * 0.34 * p) * wild;
    return {(u + du) * c + (v + dv) * s, -(u + du) * s + (v + dv) * c};
  };
  const int N = static_cast<int>(ceil(far / S));
  const auto at = [&](uint32_t axis, int i) { return (i + (square ? 0 : (roll2(lineSeed + axis, i, 7) - 0.5) * 0.44)) * S; };
  const auto isTrack = [&](uint32_t axis, int i) { return roll2(trackSeed + axis, i, 3) < (square ? 1 : 0.62); };
  const auto reach = [&](double u, double v) {
    const V2 q = out.to(u, v);
    return abs(q[0]) < half[0] + S && abs(q[1]) < half[1] + S;
  };
  for (int bj = -N; bj < N; bj++)
    for (int bi = -N; bi < N; bi++) {
      double u0 = at(0, bi), u1 = at(0, bi + 1), v0 = at(1, bj), v1 = at(1, bj + 1);
      if (!reach((u0 + u1) / 2, (v0 + v1) / 2)) continue;
      const bool left = isTrack(0, bi), right = isTrack(0, bi + 1), top = isTrack(1, bj), under = isTrack(1, bj + 1);
      const double side = TRACK / 2 + 1.6;
      Rng r = rng(hash2(cutSeed, bi, bj));
      if (left) out.tracks.push_back(Layout::Track{{u0, v0}, {u0, v1}, bi, bj, true});
      if (top) out.tracks.push_back(Layout::Track{{u0, v0}, {u1, v0}, bi, bj, false});
      u0 += left ? side : 0, u1 -= right ? side : 0, v0 += top ? side : 0, v1 -= under ? side : 0;
      const int way = (left ? 1 : 0) | (right ? 2 : 0) | (top ? 4 : 0) | (under ? 8 : 0);
      const bool down = r() < 0.3;
      int n = 0;
      const auto add = [&](double a, double b, double e, double d, bool dn) {
        const int edge = (a == u0 ? 1 : 0) | (b == u1 ? 2 : 0) | (e == v0 ? 4 : 0) | (d == v1 ? 8 : 0);
        out.plots.push_back(Plot{bi, bj, n++, a, b, e, d, edge & way, edge, dn});
      };
      if (strip) strips(add, u0, u1, v0, v1, clamp(p * 0.24, 7, 20), down, r);
      else halve(add, u0, u1, v0, v1, p * p, square ? 0 : 0.17, r);
    }
  return out;
}
double hang(const Floats& height, const Bytes& good, int nx, int nz) {
  double a = 0, b = 0;
  // (a slope to the east and one to the west ask for the same furrows, so the ways are added up at twice their angle)
  for (int j = 1; j < nz - 1; j++) for (int i = 1; i < nx - 1; i++) {
    const int k = j * nx + i;
    if (good[k] < 90) continue;
    const double dx = height[k + 1] - height[k - 1], dz = height[k + nx] - height[k - nx];
    a += dx * dx - dz * dz, b += 2 * dx * dz;
  }
  const double l = sqrt(a * a + b * b);
  if (l < 1e-9) return 0;
  // half the angle of (a, b), by the exact root, as a turn: u runs across the fall
  return atan2(sqrt((1 + a / l) / 2), (b < 0 ? -1 : 1) * sqrt((1 - a / l) / 2));
}

}  // namespace env::fields
