#include "rays.h"
#include "../land/sample.h"
#include "bodies.h"

namespace env::game {
using land::groundAt;

namespace {
P3 unit(const P3& v) {
  const double l = either(len(v[0], v[1], v[2]), 1);
  return {v[0] / l, v[1] / l, v[2] / l};
}
/** The steepest ground that is reckoned with, metres a metre: a ray goes no farther at a time than it could come down on that. */
constexpr double STEEP = 2;
/** How far along a ray it goes under the ground, or -1. `s` metres are already gone. */
double under(const Land& land, const P3& from, const P3& way, double far) {
  const double x = from[0], y = from[1], z = from[2], dx = way[0], dy = way[1], dz = way[2];
  const double fine = land.step * 0.35, close = 1 / (sqrt(dx * dx + dz * dz) * STEEP + abs(dy) + 1e-6), top = land.high + 40;
  double s = 0, last = 0;
  // (from over the highest ground, straight down to it)
  if (y > top && dy < 0) s = last = min(far, (y - top) / -dy);
  while (s <= far) {
    const double h = y + dy * s - groundAt(land, x + dx * s, z + dz * s);
    if (h < 0) {
      if (s == 0) return 0;
      double a = last, b = s;
      for (int i = 0; i < 24 && b - a > 1e-4; i++) {
        const double m = (a + b) / 2;
        (y + dy * m < groundAt(land, x + dx * m, z + dz * m) ? b : a) = m;
      }
      return b;
    }
    if (dy >= 0 && y + dy * s > top) return -1;
    last = s;
    s = s < far ? min(far, s + max(fine, h * close)) : INF;
  }
  return -1;
}
struct Hit { double s = 0, x = 0, y = 0, z = 0; };
/** Where a ray comes into a solid, before `most`. */
bool meetsBody(const Body& b, const P3& from, const P3& way, double most, Hit& hit) {
  const double px = from[0], py = from[1], pz = from[2], dx = way[0], dy = way[1], dz = way[2];
  const double over = py - topOf(b, px, pz), up = dy - b.gx * dx - b.gz * dz, under = b.foot - py;
  // over its foot and under its top, which goes with the slope it lies on; then between its sides
  double a = 0, c = most, nx = 0, ny = 0, nz = 0;
  if (dy > 1e-12) { if (under / dy > a) a = under / dy, ny = -1; }
  else if (dy < -1e-12) c = min(c, under / dy);
  else if (under > 0) return false;
  if (up < -1e-12) { if (-over / up > a) a = -over / up, nx = -b.gx, ny = 1, nz = -b.gz; }
  else if (up > 1e-12) c = min(c, -over / up);
  else if (over > 0) return false;
  if (a > c) return false;
  if (const auto* q = b.solid.solid.as<CylinderSolid>()) {
    const double x = px - q->at[0], z = pz - q->at[2], A = dx * dx + dz * dz, B = x * dx + z * dz, C = x * x + z * z - q->radius * q->radius;
    if (A < 1e-12) {
      if (C > 0) return false;
    } else {
      const double D = B * B - A * C;
      if (D < 0) return false;
      const double r = sqrt(D), t0 = (-B - r) / A, t1 = (-B + r) / A;
      if (t0 > a) a = t0, nx = (x + dx * a) / q->radius, ny = 0, nz = (z + dz * a) / q->radius;
      if (t1 < c) c = t1;
    }
  } else {
    // (no outline of a thing goes in anywhere; one of a work's floor may, and there the ground is met first)
    const Doubles& ring = b.ring;
    const int n = static_cast<int>(ring.size());
    double area = 0;
    for (int i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    const int k = area > 0 ? 1 : -1;
    for (int i = 0, j = n - 2; i < n && a <= c; j = i, i += 2) {
      const double ex = ring[i] - ring[j], ez = ring[i + 1] - ring[j + 1], l = either(sqrt(ex * ex + ez * ez), 1), ox = (ez / l) * k, oz = (-ex / l) * k, out = (px - ring[j]) * ox + (pz - ring[j + 1]) * oz, by = dx * ox + dz * oz;
      if (abs(by) < 1e-12) {
        if (out > 0) return false;
      } else if (by < 0) {
        if (-out / by > a) a = -out / by, nx = ox, ny = 0, nz = oz;
      } else if (-out / by < c) c = -out / by;
    }
  }
  if (a > c || a > most) return false;
  hit = {a, nx, ny, nz};
  return true;
}
}  // namespace

Opt<Met> rayGround(const Land& land, const P3& from, const P3& way, double far) {
  const P3 d = unit(way);
  const double s = under(land, from, d, far);
  if (s < 0) return {};
  const double x = from[0] + d[0] * s, z = from[2] + d[2] * s, e = land.step * 0.5, gx = (groundAt(land, x + e, z) - groundAt(land, x - e, z)) / (2 * e), gz = (groundAt(land, x, z + e) - groundAt(land, x, z - e)) / (2 * e);
  return Met{.at = {x, groundAt(land, x, z), z}, .far = s, .normal = unit({-gx, 1, -gz})};
}
Opt<MetThing> rayThings(const Land& land, const P3& from, const P3& way, double far) {
  const P3 d = unit(way);
  const double flat = sqrt(d[0] * d[0] + d[2] * d[2]);
  std::unordered_set<const Body*> asked;
  double best = far;
  BodyPtr body;
  P3 n{};
  int i = static_cast<int>(floor(from[0] / 8)), j = static_cast<int>(floor(from[2] / 8));
  const int si = d[0] < 0 ? -1 : 1, sj = d[2] < 0 ? -1 : 1;
  const double di = abs(d[0]) < 1e-12 ? INF : 8 / abs(d[0]), dj = abs(d[2]) < 1e-12 ? INF : 8 / abs(d[2]);
  double ti = di == INF ? INF : ((si > 0 ? i + 1 : i) * 8 - from[0]) / d[0], tj = dj == INF ? INF : ((sj > 0 ? j + 1 : j) * 8 - from[2]) / d[2];
  for (double s = 0; s <= best;) {
    for (const BodyPtr& b : *bodiesAt(land, i * 8 + 4, j * 8 + 4)) if (asked.insert(b.get()).second) {
      Hit hit;
      if (meetsBody(*b, from, d, best, hit) && (hit.s < best || !body)) best = hit.s, body = b, n = {hit.x, hit.y, hit.z};
    }
    if (flat < 1e-9) break;
    if (ti < tj) s = ti, ti += di, i += si;
    else s = tj, tj += dj, j += sj;
  }
  if (!body) return {};
  return MetThing{.at = {from[0] + d[0] * best, from[1] + d[1] * best, from[2] + d[2] * best}, .far = best, .normal = n[0] != 0 || n[1] != 0 || n[2] != 0 ? unit(n) : P3{-d[0], -d[1], -d[2]}, .of = body->solid.of, .solid = body->solid};
}
bool sees(const Land& land, const P3& a, const P3& b, bool things) {
  const P3 way{b[0] - a[0], b[1] - a[1], b[2] - a[2]};
  const double far = len(way[0], way[1], way[2]) - 0.05;
  if (far <= 0) return true;
  // (a hill between is found soonest at its top, and costs nothing to ask about)
  for (int i = 1; i < 24; i++) if (a[1] + (way[1] * i) / 24 < land::heightAt(land, a[0] + (way[0] * i) / 24, a[2] + (way[2] * i) / 24) - 1) return false;
  return under(land, a, unit(way), far) < 0 && !(things && rayThings(land, a, way, far));
}

}  // namespace env::game
