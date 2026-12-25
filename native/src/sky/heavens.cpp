#include "heavens.h"
#include "tint.h"

namespace env::sky {
namespace {
using Of = Heavens::Body;
Heavens other(const SomeHeavens& h) {
  Heavens o = EARTH();
  const auto lay = [](const auto& from, auto& to) { if (from) to = *from; };
  lay(h.air, o.air), lay(h.day, o.day), lay(h.edge, o.edge), lay(h.dusk, o.dusk), lay(h.tilt, o.tilt), lay(h.hours, o.hours), lay(h.days, o.days), lay(h.gravity, o.gravity), lay(h.bodies, o.bodies);
  return o;
}
/** Days from one new moon to the next, how far the moon's way leans from the sun's, and days its nodes take to go round. */
constexpr double MONTH = 29.530588, LEAN = 0.0898, NODES = 6798.4;
/** Kept between a body's place among the stars and its place over the land: the turn of the day, and the lean of axis and latitude. */
struct Turn { double c, s, up, flat, ce, se; };
Turn turnOf(double latitude, double tilt, double sun, double hour) {
  const double e = (tilt * PI) / 180, f = (latitude * PI) / 180, ce = cos(e), se = sin(e), a = ((hour - 12) / 24) * TAU + atan2(sin(sun) * ce, cos(sun));
  return {cos(a), sin(a), sin(f), cos(f), ce, se};
}
/** From the frame of the equator (x to the first of spring, z to the north pole) to the land's: east, up, south. */
P3 over(const Turn& t, double x, double y, double z) {
  const double south = x * t.c + y * t.s;
  return {y * t.c - x * t.s, south * t.flat + z * t.up, south * t.up - z * t.flat};
}
/** What stands `along` the year's path and `off` it to the north, radians. */
P3 onPath(const Turn& t, double along, double off = 0) {
  const double x = cos(off) * cos(along), y = cos(off) * sin(along), z = sin(off);
  return over(t, x, y * t.ce - z * t.se, y * t.se + z * t.ce);
}
const Heavens& heavensIn(const Model& m) { return m.heavens ? *m.heavens : EARTH(); }
}  // namespace

const Heavens& EARTH() {
  static const Heavens earth{
    .air = 1, .day = "#3f74c4", .edge = "#b9d3ea", .dusk = "#f2a565", .tilt = 23.44, .hours = 24, .days = 365.25, .gravity = 9.81,
    .bodies = {{.id = "sun", .kind = "sun", .size = 0.53, .color = "#fff6ea", .light = 1, .lag = 0}, {.id = "moon", .kind = "moon", .size = 0.52, .color = "#e8e6df", .light = 0.026, .lag = 12}},
  };
  return earth;
}
const Named<Heavens>& HEAVENS() {
  static const Named<Heavens> all{
    {"earth", EARTH()},
    // a small dry planet: thin dusty air, tan by day and blue round a low sun
    {"rust", other({.air = 0.6, .day = "#9c7350", .edge = "#d9b48c", .dusk = "#8fb2d8", .tilt = 25.2, .hours = 24.6, .days = 668.6, .gravity = 3.71, .bodies = List<Of>{{.id = "sun", .kind = "sun", .size = 0.35, .color = "#fff4e4", .light = 0.6, .lag = 0}, {.id = "near", .kind = "moon", .size = 0.24, .color = "#a89a8c", .light = 0.004, .lag = 7}, {.id = "far", .kind = "moon", .size = 0.09, .color = "#b5a898", .light = 0.002, .lag = 15}}})},
    // two suns, a white and a small orange one an hour and a half behind
    {"twins", other({.day = "#4d86c0", .edge = "#e6cfae", .dusk = "#f08350", .tilt = 12, .hours = 30, .days = 410, .bodies = List<Of>{{.id = "sun", .kind = "sun", .size = 0.6, .color = "#fff3df", .light = 0.8, .lag = 0}, {.id = "ember", .kind = "sun", .size = 0.42, .color = "#ff9a52", .light = 0.32, .lag = 1.6}, {.id = "moon", .kind = "moon", .size = 0.8, .color = "#d9cfc4", .light = 0.03, .lag = 13}}})},
    // a moon of a great ringed planet, which hangs still in its sky
    {"ringed", other({.day = "#2f8f9c", .edge = "#c4e4d2", .dusk = "#f0a08c", .tilt = 6, .hours = 60, .days = 180, .gravity = 7.4, .bodies = List<Of>{{.id = "sun", .kind = "sun", .size = 0.4, .color = "#fff7ec", .light = 0.95, .lag = 0}, {.id = "giant", .kind = "planet", .size = 17, .color = "#d9b083", .light = 0.06, .lag = 0, .rings = true, .fixed = P3{0.5, 0.42, -0.757}}, {.id = "sister", .kind = "moon", .size = 1.1, .color = "#b8c4cc", .light = 0.012, .lag = 9}}})},
    // no air: black by day, hard light, the stars always out, and a blue planet over the hills
    {"airless", other({.air = 0, .day = "#000000", .edge = "#000000", .dusk = "#000000", .tilt = 1.5, .hours = 708, .gravity = 1.62, .bodies = List<Of>{{.id = "sun", .kind = "sun", .size = 0.53, .color = "#ffffff", .light = 1.08, .lag = 0}, {.id = "planet", .kind = "planet", .size = 1.9, .color = "#7fa6cf", .light = 0.03, .lag = 0, .fixed = P3{-0.45, 0.5, -0.74}}}})},
    // a dim red sun that never moves, low over the edge of night
    {"locked", other({.air = 1.2, .day = "#6a4a5c", .edge = "#d98a68", .dusk = "#f0603c", .tilt = 0, .days = 12, .gravity = 11, .bodies = List<Of>{{.id = "sun", .kind = "sun", .size = 2.4, .color = "#ff8a5a", .light = 0.7, .lag = 0, .fixed = P3{0.32, 0.26, -0.911}}, {.id = "inner", .kind = "planet", .size = 0.9, .color = "#b98f7c", .light = 0.004, .lag = 0, .fixed = P3{-0.62, 0.55, -0.56}}}})},
    // violet air, a pale green edge, two moons
    {"violet", other({.day = "#5b45a8", .edge = "#cfc0e6", .dusk = "#f28fb0", .tilt = 18, .hours = 20, .days = 290, .bodies = List<Of>{{.id = "sun", .kind = "sun", .size = 0.7, .color = "#fff1f4", .light = 0.95, .lag = 0}, {.id = "pale", .kind = "moon", .size = 1.6, .color = "#d8e6dc", .light = 0.03, .lag = 11}, {.id = "red", .kind = "moon", .size = 0.6, .color = "#d99a86", .light = 0.01, .lag = 15.5}}})},
  };
  return all;
}
Heavens heavensOf(std::string_view name) {
  if (const Heavens* h = HEAVENS().find(name)) return *h;
  throw Refused("no heavens \"" + Str(name) + "\": there are " + join(map(HEAVENS(), [](const auto& h) { return h.first; }), ", "));
}
Heavens heavensOf(const SomeHeavens& from) { return other(from); }

double season(const Heavens& h, double at) {
  if (h.days != EARTH().days) return (at / h.days - 0.2168) * TAU;
  // (Earth goes faster in January, so its spring and autumn are not half a year apart)
  const double far = (at / h.days) * TAU, late = far - 0.05;
  return far - 1.3911 + 0.0334 * sin(late) + 0.0003 * sin(2 * late);
}
P3 sunAt(double latitude, double day, double hour, const Heavens& h) {
  const double sun = season(h, day + hour / 24);
  return onPath(turnOf(latitude, h.tilt, sun, hour), sun);
}
double moonAge(double day, double hour) {
  const double m = (day + hour / 24 + 17.7) / MONTH;
  return m - floor(m);
}
List<Body> bodiesAt(const Model& model, const State& s) {
  const Heavens& h = heavensIn(model);
  const double sun = season(h, s.day + s.hour / 24);
  const Turn t = turnOf(model.climate.latitude, h.tilt, sun, s.hour);
  List<Body> out;
  Opt<P3> first;
  for (const Of& b : h.bodies) {
    P3 to;
    if (b.fixed) to = *b.fixed;
    else if (!model.heavens && b.kind == "moon") {
      const double along = sun + moonAge(s.day, s.hour) * TAU;
      to = onPath(t, along, LEAN * sin(along - 2.18 + (s.day / NODES) * TAU));
    } else {
      // (a moon falls behind a little more every day, or it would always show the same face lit)
      const double lag = b.lag + (b.kind == "moon" ? ((s.day + s.hour / 24) * 24) / (MONTH * clamp(b.size, 0.4, 2)) : 0);
      to = onPath(t, sun + (lag / 24) * TAU);
    }
    if (b.kind == "sun" && !first) first = to;
    const double lit = first ? (1 - (to[0] * (*first)[0] + to[1] * (*first)[1] + to[2] * (*first)[2])) / 2 : 1;
    out.push_back({.id = b.id, .kind = b.kind, .to = to, .color = lightOf(b.color), .size = b.size, .full = b.kind == "sun" ? 1 : lit, .light = b.light, .rings = b.rings && *b.rings ? Opt<bool>(true) : std::nullopt});
  }
  return out;
}
std::array<double, 4> starsTurn(const Model& model, const State& s) {
  const Heavens& h = heavensIn(model);
  const Turn t = turnOf(model.climate.latitude, h.tilt, season(h, s.day + s.hour / 24), s.hour);
  const P3 a = over(t, 1, 0, 0), b = over(t, 0, 0, 1), c = over(t, 0, -1, 0);
  const double sum = a[0] + b[1] + c[2];
  if (sum > 0) {
    const double q = sqrt(sum + 1) * 2;
    return {(b[2] - c[1]) / q, (c[0] - a[2]) / q, (a[1] - b[0]) / q, q / 4};
  }
  if (a[0] > b[1] && a[0] > c[2]) {
    const double q = sqrt(1 + a[0] - b[1] - c[2]) * 2;
    return {q / 4, (b[0] + a[1]) / q, (c[0] + a[2]) / q, (b[2] - c[1]) / q};
  }
  if (b[1] > c[2]) {
    const double q = sqrt(1 + b[1] - a[0] - c[2]) * 2;
    return {(b[0] + a[1]) / q, q / 4, (c[1] + b[2]) / q, (c[0] - a[2]) / q};
  }
  const double q = sqrt(1 + c[2] - a[0] - b[1]) * 2;
  return {(c[0] + a[2]) / q, (c[1] + b[2]) / q, q / 4, (a[1] - b[0]) / q};
}

}  // namespace env::sky
