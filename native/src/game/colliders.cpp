#include "colliders.h"
#include "../land/sample.h"
#include "../rocks/index.h"
#include "../scatter/index.h"
#include "bodies.h"
#include "footing.h"

namespace env::game {

List<Collider> collidersIn(const Land& land, const Rect& where) { return map(bodiesIn(land, where), [](const BodyPtr& b) { return b->solid; }); }
List<Collider> collidersIn(const Land& land, const Plot& where) {
  List<Collider> out = map(*bodiesOf(land, where.px, where.pz), [](const BodyPtr& b) { return b->solid; });
  for (const BodyPtr& b : worksIn(land)) if (floor((b->box[0] + b->box[2]) / 2 / PLOT) == where.px && floor((b->box[1] + b->box[3]) / 2 / PLOT) == where.pz) out.push_back(b->solid);
  return out;
}
OneOf<BoxSolid, CylinderSolid> boxed(const Collider& c) {
  if (const auto* b = c.solid.as<BoxSolid>()) return *b;
  if (const auto* r = c.solid.as<CylinderSolid>()) return *r;
  const auto& p = *c.solid.as<PrismSolid>();
  const Ring& ring = p.outline[0][0];
  double best = INF;
  BoxSolid out{.at = {ring[0][0], p.y - p.thick, ring[0][1]}, .size = {0, p.thick, 0}, .yaw = 0};
  for (std::size_t i = 0; i < ring.size(); i++) {
    const double ax = ring[i][0], az = ring[i][1], bx = ring[(i + 1) % ring.size()][0], bz = ring[(i + 1) % ring.size()][1], l = len(bx - ax, bz - az);
    if (l < 1e-6) continue;
    const double ux = (bx - ax) / l, uz = (bz - az) / l;
    double a0 = INF, a1 = -INF, b0 = INF, b1 = -INF;
    for (const V2& v : ring) {
      const double x = v[0], z = v[1];
      a0 = min(a0, x * ux + z * uz), a1 = max(a1, x * ux + z * uz), b0 = min(b0, z * ux - x * uz), b1 = max(b1, z * ux - x * uz);
    }
    if ((a1 - a0) * (b1 - b0) >= best) continue;
    const double a = (a0 + a1) / 2, b = (b0 + b1) / 2;
    best = (a1 - a0) * (b1 - b0), out = {.at = {a * ux - b * uz, p.y - p.thick, a * uz + b * ux}, .size = {a1 - a0, p.thick, b1 - b0}, .yaw = atan2(-uz, ux)};
  }
  return out;
}

namespace {
/** Heights over the ground before it, metres, at which an edge is something to get up onto and not a step or a cliff; and the shortest worth a hand. */
constexpr double LOW = 0.4, HIGH = 3.4, SHORT = 0.45;
/** How far in from an edge there is floor, by the way in from its middle: to the end of a ring, or of the `free` of it. */
double deepIn(const Ring& ring, double x, double z, const V2& way, double most, Call<bool(double x, double z)> free = nullptr) {
  double d = 0;
  while (d < most && inside(ring, x + way[0] * (d + 0.1), z + way[1] * (d + 0.1)) && (!free || free(x + way[0] * (d + 0.1), z + way[1] * (d + 0.1)))) d += 0.1;
  return d;
}
}  // namespace
List<Ledge> ledgesIn(const Land& land, const Rect& r) {
  List<Ledge> out;
  const double by = reachIn(land);
  const auto add = [&](const P3& a, const P3& b, const V2& inward, double depth, const Str& of, double before) {
    const double mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, y = (a[1] + b[1]) / 2;
    if (mx < r[0] || mx > r[2] || mz < r[1] || mz > r[3] || depth < 0.25) return;
    const double over = y - floorAt(land, mx - inward[0] * before, mz - inward[1] * before, y - LOW - 0.35);
    if (over >= LOW && over <= HIGH) out.push_back({.a = a, .b = b, .inward = inward, .depth = depth, .of = of});
  };
  for (int pz = static_cast<int>(floor((r[1] - by) / PLOT)); pz <= floor((r[3] + by) / PLOT); pz++) for (int px = static_cast<int>(floor((r[0] - by) / PLOT)); px <= floor((r[2] + by) / PLOT); px++) {
    for (const StrewnPtr& p : {scatter::strew(land, "rocks", px, pz), scatter::strew(land, "stones", px, pz)}) for (int i = 0; i < p->count; i++) {
      const Strewn& s = *p;
      // (a top that leans more than a hand's breadth in a metre is a slope to scramble up and no ledge)
      if (len(s.lean[i * 2], s.lean[i * 2 + 1]) > 0.27) continue;
      const Pose pose = poseOf(s, i);
      for (const Rock::Top& top : rocks::rockOf(s.kinds[s.kind[i]], s.variant[i]).tops) {
        const List<P3> ring = map(top.outline, [&](const V2& v) { return pose(v[0], top.y, v[1]); });
        const Ring plan = map(ring, [](const P3& v) { return V2{v[0], v[2]}; });
        for (std::size_t k = 0; k < ring.size(); k++) {
          const P3 &a = ring[k], &b = ring[(k + 1) % ring.size()];
          const double l = len(b[0] - a[0], b[2] - a[2]);
          if (l < SHORT) continue;
          const double mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
          const V2 side{-(b[2] - a[2]) / l, (b[0] - a[0]) / l}, way = inside(plan, mx + side[0] * 0.02, mz + side[1] * 0.02) ? side : V2{-side[0], -side[1]};
          add(a, b, way, deepIn(plan, mx, mz, way, 6), idOf(s, i), 0.7);
        }
      }
    }
  }
  for (const land::Wall& w : land::wallsOf(land)) {
    const Ring* outline = floorRing((*find(land.laid, [&](const auto& l) { return l->work.id == w.of; }))->work);
    const Ring ring = outline ? *outline : Ring();
    for (std::size_t i = 0; i + 1 < w.line.size();) {
      // (as far as it goes on straight and level, and no farther than two people stand side by side on)
      const double ax = w.line[i][0], az = w.line[i][1], ux = w.line[i + 1][0] - ax, uz = w.line[i + 1][1] - az, l = either(len(ux, uz), 1);
      std::size_t j = i + 1;
      while (j + 1 < w.line.size() && len(w.line[j + 1][0] - ax, w.line[j + 1][1] - az) < 4.1 && abs(ux * (w.line[j + 1][1] - w.line[j][1]) - uz * (w.line[j + 1][0] - w.line[j][0])) < 1e-3 * l && abs(w.top[j + 1] - w.top[i]) < 0.3) j++;
      // (the work is to the left: one gets up into it where it is the higher, and out of it where the land is)
      const int k = w.holds == "work" ? 1 : -1;
      const V2 way{(uz / l) * k, (-ux / l) * k};
      const double bx = w.line[j][0], bz = w.line[j][1];
      add({ax, w.top[i], az}, {bx, w.top[j], bz}, way, k > 0 ? deepIn(ring, (ax + bx) / 2, (az + bz) / 2, way, 6, [&](double x, double z) { return !land::openAt(land, x, z); }) : 2, w.of, 0.5);
      i = j;
    }
  }
  for (const Brim& e : brims(land)) add({e.a[0], e.top, e.a[1]}, {e.b[0], e.top, e.b[1]}, e.out, 2, e.of, 0.5);
  return out;
}

}  // namespace env::game
