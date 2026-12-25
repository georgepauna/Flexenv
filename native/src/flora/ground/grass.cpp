#include "grass.h"

namespace env::flora::ground {
namespace {
/** Tint up a blade, by its own number: in shade at the foot, light and a little yellow at the tip; now and then a dry one. */
auto blade(double own, double foot = 0.62, double tip = 1.25) {
  return [=, k = 0.84 + 0.32 * own, dry = own > 0.86 ? 1 : 0](double t) {
    const double v = lerp(foot, tip, 1 - (1 - t) * (1 - t)) * k, y = 0.02 + t * (0.07 + 0.4 * dry);
    return P3{v * (1 + y), v * (1 + y * 0.6), v * (1 - y * 0.6)};
  };
}
/** An ear's own colour, over that of the leaves, as it is multiplied by theirs: half-way between their summer and their autumn, so that it is straw in both and turns red in neither. */
P3 eared(const Bunch& b) {
  const auto& leaves = b.s.leaves;
  const P3 c = linear(b.p.ear), s = linear(*leaves[1]), a = linear(leaves[2] ? *leaves[2] : *leaves[1]);
  return over(c, {sqrt(s[0] * a[0]), sqrt(s[1] * a[1]), sqrt(s[2] * a[2])});
}
/** What stands on a stalk of grass in seed: 1 a loose plume, 2 a tight spike, 3 a haze of single seeds, 4 brown knots that hang to one side. */
void ear(Bunch& b, const Stalk& s, const List<P3>& line, int kind, double bend) {
  Put& k = b.leaves();
  const P3 c = eared(b);
  const Bending g = give(bend, b.size.height, s.phase);
  const double h = b.size.height, long_ = h * b.p.long_, fat = lerp(1, 1.9, b.c);
  Rng r = b.dice("ear" + text(s.own[0]));
  const P3 &tip = line.back(), to = along(line, 1).to;
  if (kind == 2) {
    const double w = long_ * 0.085 * fat;
    const P3 foot = add(tip, to, -long_);
    ribbon(k, {foot, add(foot, to, long_ * 0.4), tip}, sideOf(s.yaw), {.wide = {0, w * 2, 0}, .tint = [&](double t) { return dim(c, 0.75 + 0.4 * t); }, .give = g, .up = 0.45});
    ribbon(k, {foot, add(foot, to, long_ * 0.4), tip}, sideOf(s.yaw + 1.57), {.wide = {0, w * 2, 0}, .tint = [&](double t) { return dim(c, 0.7 + 0.35 * t); }, .give = g, .up = 0.45});
    return;
  }
  const int n = kind == 4 || b.c > 0.5 ? 4 : kind == 3 ? 7 : 6;
  for (int i = 0; i < n; i++) {
    const double t = kind == 4 ? 0.62 + 0.13 * i : 1 - (long_ / h) * (1 - double(i) / n), a = s.yaw + (kind == 4 ? (i % 2 ? 0.7 : -0.7) : i * 2.4 + r()), spread = (kind == 3 ? 0.75 : kind == 4 ? 0.5 : 0.42) * (1 - (0.55 * i) / n);
    const P3 foot = along(line, t).at, out = way(a, kind == 4 ? -0.5 : 0.9 - 0.25 * r());
    const P3 far = add(foot, out, long_ * spread), mid = add(add(foot, out, long_ * spread * 0.55), {0, long_ * 0.05, 0});
    const double wide = long_ * (kind == 3 ? 0.035 : kind == 4 ? 0.12 : 0.075) * fat;
    ribbon(k, {foot, mid, far}, sideOf(a), {.wide = {0, wide, 0}, .tint = [&](double u) { return dim(c, 0.8 + 0.35 * u); }, .give = g, .flutter = 0.01, .up = 0.5});
  }
}
}  // namespace

void sward(Bunch& b, std::string_view style) {
  const Numbers& p = b.p;
  const double h = b.size.height, bend = p.bend * h, foot = b.size.crown * p.foot;
  const bool big = p.blades > 30, spikes = style == "spikes";
  Put& k = b.leaves(true);
  b.whole = "first";
  if (style == "none") return;
  const auto seeds = [&](int n, int segs) {
    if (p.ear != 0) for (const Stalk& s : stalks(b, n, foot * 0.7, 0.84, "seeds")) {
      const List<P3> line = arc(s.at, s.yaw, {.high = s.high}, 0.04 + 0.1 * s.own[0], 0.2 + p.nod * (0.6 + 0.6 * s.own[1]), segs, 2);
      const P3 c = eared(b);
      const Bending g = give(bend, h, s.phase);
      List<double> wide(line.size(), p.wide * 0.35 * lerp(1, 2.4, b.c));
      wide.back() = 0;
      ribbon(k, line, sideOf(s.yaw), {.wide = wide, .tint = [&](double t) { return mix({0.5, 0.55, 0.4}, dim(c, 0.85), clamp(t * 1.3)); }, .give = g, .up = 0.5});
      if (segs > 1) ear(b, s, line, toInt(p.kind), bend);
      else ribbon(k, {along(line, 1 - p.long_).at, along(line, 1 - p.long_ * 0.55).at, line[1]}, sideOf(s.yaw + 0.8), {.wide = {0, h * p.long_ * 0.26, 0}, .tint = [&](double t) { return dim(c, 0.85 + 0.2 * t); }, .give = g, .up = 0.5});
    }
  };
  // blades stand lower than the seed heads above them
  const double under = p.ear != 0 && !(b.lod == 2 && spikes) ? p.sward : 1;
  if (b.lod == 2 && !spikes) {
    // (there are half as many of them from here on: each stands for two. A picture is denser than a tuft of blades)
    if (style == "blades" && p.foot < 0.7) cards(b, 1, 1.25);
    else cards(b, 2);
  } else if (style == "blades") {
    const bool near = b.lod == 0;
    const int n = near ? toInt(p.blades) : big ? 16 : 8 - (p.ear != 0 ? 2 : 0);
    for (const Stalk& s : stalks(b, n, foot, p.least)) {
      const double from = p.from + p.lean * s.out * (0.6 + 0.6 * s.own[1]), to = lerp(p.from, p.to, 0.35 + 0.65 * s.own[2]) + p.lean * s.out;
      const int segs = near ? (s.high * under > 0.22 ? 3 : 2) : 2;
      const double w = p.wide * (near ? 1 : 2.1) * lerp(0.8, 1.2, s.own[1]);
      const List<P3> line = arc(s.at, s.yaw, to > 1.4 && s.out != 0 ? Size{.long_ = s.high * under * 1.25} : Size{.high = s.high * under}, from, to, segs, p.ease);
      ribbon(k, line, sideOf(s.yaw + (s.own[0] - 0.5) * 1.4), {.wide = !near ? List<double>{0, w, 0} : segs == 3 ? List<double>{w * 0.75, w, w * 0.72, 0} : List<double>{w * 0.85, w * 0.9, 0}, .tint = blade(s.own[0]), .give = give(bend, h, s.phase), .flutter = h * 0.05, .up = 0.72});
    }
    seeds(toInt(near ? p.seeds : min(big ? 3 : 1, p.seeds)), near ? 2 : 1);
  } else if (style == "tufts") {
    // (the picture is of one tight tuft: grass that makes a sward is spread at the foot)
    Put& pic = b.card();
    const int n = b.lod ? 2 : 4;
    const double tight = 1 - 0.55 * p.foot;
    const Printed light = printed(b.s.leaf, b.look.surface == "ink");
    Rng r = b.dice("cards");
    const double turn = r() * TAU;
    for (int i = 0; i < n; i++) {
      // each card stands off the middle and leans outward, so that no two share a line and the tuft is round from above too
      const double a = turn + (double(i) / n) * TAU * (b.lod ? 0.5 : 1) + (r() - 0.5) * 0.5, off = b.lod ? 0 : foot * 0.45, high = h * (i ? lerp(0.82, 1, r()) : 1), wide = b.size.crown * (b.lod ? 1.9 : 1.55), k1 = 0.9 + 0.22 * r();
      const List<P3> line = arc({cos(a) * off, 0, sin(a) * off}, a, {.high = high}, b.lod ? 0 : 0.02, b.lod ? 0 : 0.25 + p.to * 0.42, b.lod ? 1 : 2, 1.4);
      List<double> shows{tight};
      for (int j = 1; j < static_cast<int>(line.size()); j++) shows.push_back(lerp(tight, 1, 0.75 + 0.25 * j));
      ribbon(pic, line, sideOf(a), {.wide = List<double>(line.size(), wide), .shows = shows, .tint = [&](double t) { return dim(light(t), k1); }, .give = give(bend, h, r()), .flutter = h * 0.04, .up = 0.75});
    }
    if (!b.lod && b.s.leaf != "drygrass") seeds(toInt(min(2, p.seeds)), 2);
  } else {
    // chunky leaves with a keel, broadest a third of the way up: few, fat and bent well apart
    const int n = b.lod == 0 ? few(big ? 22 : p.ear != 0 ? 5 : 8, big ? 10 : p.ear != 0 ? 4 : 6, b.c) : b.lod == 1 ? (big ? 8 : 3) : big ? 5 : 2;
    const double width = sqrt(b.size.crown * h) * lerp(0.13, 0.22, b.c) * (big ? 0.72 : 1) * (b.lod == 2 ? 1.5 : b.lod ? 1.25 : 1);
    bool first = true;
    for (const Stalk& s : stalks(b, n, foot * 0.8, p.least * 0.9, "spikes")) {
      const double lean = first ? 0.04 : 0.15 + 0.65 * s.out + 0.15 * s.own[1], tall = s.high * under * (first ? 1 : 0.95), yaw = first ? 0 : s.yaw;
      const List<P3> line = arc(s.at, yaw, first ? Size{.high = tall} : Size{.long_ = tall * 1.12}, lean * 0.5, lean + 0.3 + 0.45 * p.to, b.lod ? 2 : 3, 1.3);
      const P3 side = sideOf(yaw), back = way(yaw);
      const Bending g = give(bend, h, s.phase);
      const double k1 = 0.94 + 0.14 * s.own[0], w = width * lerp(0.85, 1.1, s.own[2]);
      const auto tint = [&](double t) { return dim(mix({0.86, 0.88, 0.84}, {1.24, 1.2, 0.96}, t), k1); };
      first = false;
      if (b.lod) { ribbon(k, line, side, {.wide = {0, w, 0}, .tint = tint, .give = g, .up = 0.5}); continue; }
      // three sides: flat towards the middle of the tuft, a keel on its back
      constexpr double half[] = {0.3, 0.5, 0.38}, keel[] = {0.2, 0.26, 0.18};
      List<List<P3>> rows;
      for (int j = 0; j < 3; j++) rows.push_back({add(line[j], side, half[j] * w), add(line[j], back, keel[j] * w), add(line[j], side, -half[j] * w)});
      rows.push_back({line[3], line[3], line[3]});
      skin(k, rows, {.give = g, .tint = tint, .up = 0.35});
    }
    if (b.lod < 2 && p.ear != 0) seeds(b.lod ? 1 : toInt(min(big ? 3 : 2, p.seeds)), b.lod ? 1 : 2);
  }
}

namespace grass {
const List<Form>& FORMS() {
  static const List<Form> all{form("grass", [](Bunch& b) { sward(b, b.look.grass); })};
  return all;
}
}  // namespace grass

}  // namespace env::flora::ground
