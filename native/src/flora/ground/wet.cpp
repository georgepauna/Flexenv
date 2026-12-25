#include "wet.h"
#include "../../noise.h"
#include "grass.h"

namespace env::flora::ground::wet {
namespace {
constexpr P3 UP{0, 1, 0};
constexpr auto shade = [](double t) { return tone(lerp(0.42, 1.12, t)); };
constexpr auto still = [](double) { return P3{0, 0, 0}; };

/** A great clump of grass: the same blades as grass of a tuft's size, and more of them. */
void clump(Bunch& b) { sward(b, b.c > 0.5 || b.lod == 2 ? "spikes" : "blades"); }

/** Canes with leaves in two ranks, all blown to one side, and a plume that hangs the same way. */
void reed(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, bend = p.bend * h;
  Put& k = b.leaves(true);
  const P3 c = over(linear(p.plume), linear(*b.s.leaves[1]));
  const double fat = lerp(1, 2.2, b.c), lee = b.dice("lee")() * TAU;
  const int n = b.lod == 2 ? 6 : b.lod ? 7 : few(p.stems, 6, b.c);
  b.whole = "first";
  for (const Stalk& s : stalks(b, n, b.size.crown * 0.5, 0.68)) {
    const Bending g = give(bend, h, s.phase);
    const double plume = h * p.long_ * (0.8 + 0.4 * s.own[0]), neck = s.high - plume * 0.55;
    const List<P3> line = arc(s.at, s.yaw, {.high = neck}, 0.02 + 0.06 * s.out, 0.1 + 0.16 * s.own[1], 2, 1.6);
    const double w = p.stem * fat, k1 = 0.88 + 0.24 * s.own[2], a0 = lee + (s.own[0] - 0.5) * 0.9;
    ribbon(k, b.lod ? List<P3>{line[0], line[2]} : line, sideOf(s.yaw), {.wide = b.lod ? List<double>{w * (b.lod == 2 ? 9 : 4), 0} : List<double>{w * 1.4, w * 1.2, w * 0.7}, .tint = [&](double t) { return dim(shade(0.1 + 0.8 * t), k1); }, .give = g, .up = 0.45});
    if (b.lod < 2) for (int j = 0, m = b.lod ? 3 : b.c > 0.5 ? 4 : 5; j < m; j++) {
      const double t = lerp(0.24, 0.92, (j + 0.3) / m), a = a0 + (j % 2 ? 0.75 : -0.75), l = h * p.leaf * lerp(1.1, 0.75, t) * (0.85 + 0.3 * mod(s.own[1] * 7 + j * 0.37, 1));
      ribbon(k, arc(along(line, t).at, a, {.long_ = l}, 0.35, 1.75, b.lod ? 1 : 2), sideOf(a), {.wide = b.lod ? List<double>{h * p.leafwide * fat * 1.7, 0} : List<double>{h * p.leafwide * fat * 0.7, h * p.leafwide * fat, 0}, .tint = [&](double v) { return dim(shade(0.45 + 0.55 * v), k1); }, .give = g, .flutter = 0.05, .up = 0.4});
    }
    const P3& top = line[2];
    const int m = b.lod ? 1 : 4;
    if (b.lod == 2) {
      ribbon(k, arc(add(top, UP, -0.1 * plume), a0, {.high = s.high - neck + 0.1 * plume}, 0.4, 0.9, 1), sideOf(a0), {.wide = {plume * 0.5, 0}, .tint = [&](double) { return dim(c, k1); }, .give = g, .up = 0.45});
      continue;
    }
    for (int j = 0; j < m; j++) {
      const double a = a0 + (j - 1.5) * 0.5 * (m > 1 ? 1 : 0), from = m > 1 ? 0.12 + 0.2 * j : 0.25;
      ribbon(k, arc(add(top, UP, m > 1 ? -0.04 * plume * j : 0), a, m > 1 ? Size{.long_ = plume * (1 - 0.1 * j)} : Size{.high = s.high - neck}, from, from + 1.3, 2), sideOf(a), {.wide = {0, plume * (b.lod ? 0.42 : 0.2) * lerp(1, 1.6, b.c), 0}, .tint = [&](double t) { return dim(c, k1 * lerp(0.85, 1.15, t)); }, .give = g, .flutter = 0.03, .up = 0.45});
    }
  }
}

/** Straps that stand straight up, and brown clubs among them. */
void cattail(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, bend = p.bend * h;
  Put& k = b.leaves(true);
  Put& club = b.part("clubs", {.color = "#ffffff", .kind = "matte"});
  const P3 brown = linear(p.club), pale = linear(p.tip);
  const double fat = lerp(1, 1.8, b.c);
  b.whole = "first";
  const int n = b.lod == 2 ? 4 : b.lod ? 9 : few(p.leaves, 9, b.c), m = b.lod == 2 ? 2 : b.lod ? 3 : few(p.stems, 4, b.c), segs = b.lod == 2 ? 1 : b.lod ? 2 : 3;
  for (const Stalk& s : stalks(b, n, b.size.crown * 0.62, 0.62, "straps")) {
    const bool over1 = s.own[2] > 0.8 && !b.lod;
    const double w = p.wide * fat * std::array{1.0, 1.8, 5.0}[b.lod];
    ribbon(k, arc(s.at, s.yaw, over1 ? Size{.long_ = s.high * 0.72} : Size{.high = s.high * 0.93}, 0.02 + 0.1 * s.out, over1 ? 1.65 : 0.2 + 0.25 * s.own[1], segs, 2.2), sideOf(s.yaw + s.own[0]), {.wide = segs == 1 ? List<double>{w, 0} : segs == 2 ? List<double>{w * 0.6, w, 0} : List<double>{w * 0.8, w, w * 0.8, 0}, .tint = [&](double t) { return dim(shade(t), 0.88 + 0.24 * s.own[0]); }, .give = give(bend, h, s.phase), .flutter = 0.02, .up = 0.45});
  }
  for (const Stalk& s : stalks(b, m, b.size.crown * 0.5, 0.82, "clubs")) {
    const Bending g = give(bend * 0.8, h, s.phase);
    const double l = h * p.long_ * (0.85 + 0.3 * s.own[0]), tip = h * 0.055, neck = s.high - l - tip;
    const List<P3> line = arc(s.at, s.yaw, {.high = neck}, 0.02, 0.1 + 0.08 * s.own[1], 1);
    const P3 to = along(line, 1).to, &top = line[1];
    const double r = p.fat * lerp(1, 1.55, b.c) * (b.lod == 2 ? 1.6 : 1), high = (s.high - top[1]) / max(0.5, to[1]), broad = std::array{1.0, 1.5, 3.0}[b.lod];
    ribbon(k, line, sideOf(s.yaw), {.wide = {p.stem * fat * 2 * broad, p.stem * fat * 1.6 * broad}, .tint = [](double t) { return shade(0.2 + 0.6 * t); }, .give = g, .up = 0.45});
    if (b.lod == 2) ribbon(club, {top, add(top, to, high * 0.5), add(top, to, high)}, sideOf(s.yaw), {.wide = {0, r * 3, 0}, .tint = [&](double) { return brown; }, .give = g, .up = 0.35});
    else lathe(club, top, to, b.lod ? List<V2>{{r * 0.9, 0}, {r, high * 0.72}, {0, high}} : List<V2>{{r * 0.5, 0}, {r, high * 0.06}, {r, high * 0.72}, {r * 0.18, high * 0.79}, {0, high}}, b.lod ? 3 : 5, {.give = g, .tint = [&](double t) { return t < 0.8 ? dim(brown, 0.85 + 0.3 * t) : pale; }});
  }
}

/** Three-sided stems with a mop of threads on each. */
void papyrus(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, bend = p.bend * h;
  Put& k = b.leaves(true);
  const double fat = lerp(1, 1.9, b.c);
  const int n = b.lod == 2 ? 4 : b.lod ? 5 : few(p.stems, 5, b.c);
  b.whole = "first";
  for (const Stalk& s : stalks(b, n, b.size.crown * 0.45, 0.62)) {
    const Bending g = give(bend, h, s.phase);
    const double r = h * p.r * (0.85 + 0.3 * s.own[0]);
    const List<P3> line = arc(s.at, s.yaw, {.high = s.high - r * 0.62}, 0.03 + 0.12 * s.out, 0.14 + 0.25 * s.out + 0.1 * s.own[1], 2, 1.6);
    const double w = p.stem * fat, k1 = 0.9 + 0.2 * s.own[2];
    const Spot end = along(line, 1);
    const P3 &at = end.at, &to = end.to;
    const auto stalky = [&](double t) { return dim(shade(0.1 + 0.8 * t), k1); };
    if (b.lod) ribbon(k, {line[0], at}, sideOf(s.yaw), {.wide = {w * (b.lod == 2 ? 5 : 3.4), b.lod == 2 ? 0 : w * 1.5}, .tint = stalky, .give = g, .up = 0.45});
    else stem(k, {line[0], at}, {w, w * 0.6}, 3, {.give = g, .tint = stalky});
    // threads go out all round, the lower ones hanging; far off they are a mop
    const auto thread = [&](double t) { return dim({1.02, 1.05, 0.9}, k1 * lerp(0.72, 1.2, t)); };
    if (b.lod == 2) {
      for (const double turn : {0.0, 1.57}) ribbon(k, {at, add(at, to, r * 0.6)}, sideOf(s.yaw + turn), {.wide = {0, r * 1.7}, .tint = thread, .give = g, .up = 0.5});
      continue;
    }
    const int m = b.lod ? 7 : b.c > 0.5 ? 11 : 10;
    const auto uv = across(to);
    for (int j = 0; j < m; j++) {
      const double f = (j + 0.5) / m, a = j * 2.4 + s.phase * 6, up = lerp(1.35, -0.25, pow(f, 0.8));
      const P3 out = unit(add(add(dim(uv[0], cos(a) * cos(up)), uv[1], sin(a) * cos(up)), to, sin(up))), mid = add(at, out, r * 0.62), far = add(add(at, out, r * 1.02), UP, -0.3 * r * f);
      const double wide = r * (b.lod ? 0.3 : 0.075) * lerp(1, 2.2, b.c);
      ribbon(k, b.lod ? List<P3>{at, far} : List<P3>{at, mid, far}, unit({-out[2], 0.001, out[0]}), {.wide = b.lod ? List<double>{0, wide} : List<double>{wide * 0.5, wide, 0}, .tint = thread, .give = g, .flutter = 0.05, .up = 0.5});
    }
  }
}

/** Long stalks from a holdfast up towards the light, with blades that stream from them. Water moves it far and slowly. */
void kelp(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, bend = p.bend * h, R = b.size.crown;
  Put& k = b.leaves(true);
  const double fat = lerp(1, 1.5, b.c);
  const int n = b.lod == 2 ? 2 : few(p.stems, 2, b.c), segs = b.lod == 2 ? 2 : b.lod ? 3 : 6;
  Rng r = b.dice("blades");
  const double lee = r() * TAU;
  b.whole = "first";
  for (const Stalk& s : stalks(b, n, R * 0.3, 0.66)) {
    const Bending g = give(bend, h, s.phase);
    const double w = p.stem * fat;
    List<P3> line;
    List<double> widths;
    for (int i = 0; i <= segs; i++) {
      const double t = double(i) / segs, wave = R * 0.22 * t;
      line.push_back({s.at[0] + sin(t * 5 + s.phase * 6) * wave + cos(s.yaw) * t * R * 0.25, s.high * (b.lod == 2 ? 0.92 : 0.88) * t, s.at[2] + cos(t * 4 + s.phase * 6) * wave + sin(s.yaw) * t * R * 0.25});
      widths.push_back(i == segs ? 0 : b.lod ? w * (b.lod == 2 ? 9 : 4) : w * (1.4 - 0.7 * (double(i) / segs)));
    }
    if (b.lod) ribbon(k, line, sideOf(s.yaw), {.wide = widths, .tint = [](double t) { return shade(0.1 + 0.8 * t); }, .give = g, .up = 0.4});
    else stem(k, line, widths, 3, {.give = g, .tint = [](double t) { return shade(0.1 + 0.8 * t); }});
    const int m = b.lod == 2 ? 3 : b.lod ? 7 : few(p.blades, 11, b.c);
    for (int j = 0; j < m; j++) {
      const double t = lerp(0.1, 1, (j + 0.6) / m);
      const P3 at = along(line, t).at;
      const double a = lee + (j % 2 ? 1 : -1) * 0.6 + (r() - 0.5) * 1.2, l = h * p.leaf * lerp(0.75, 1.15, t) * lerp(0.8, 1.15, r()), wide = l * p.leafwide * lerp(1, 1.5, b.c) * std::array{1.0, 1.3, 1.7}[b.lod], k1 = 0.8 + 0.4 * r(), wavy = r() * 6;
      if (b.lod) {
        ribbon(k, arc(at, a, {.long_ = l}, 0.7, 1.95, b.lod == 2 ? 1 : 2), sideOf(a), {.wide = b.lod == 2 ? List<double>{wide, 0} : List<double>{0, wide, 0}, .tint = [&](double v) { return dim(shade(0.3 + 0.35 * t + 0.35 * v), k1); }, .give = g, .flutter = 0.08, .up = 0.45});
        continue;
      }
      // a blade is puckered along its edges, and hangs by a float full of air
      List<P3> leafline = arc(at, a, {.long_ = l}, 0.85, 2.05, 3, 0.9);
      for (int i = 0; i < static_cast<int>(leafline.size()); i++) leafline[i] = add(leafline[i], sideOf(a), sin(i * 2.1 + wavy) * wide * 0.8);
      ribbon(k, leafline, sideOf(a), {.wide = {wide * 0.35, wide, wide * 0.8, 0}, .tint = [&](double v) { return dim(shade(0.3 + 0.35 * t + 0.4 * v), k1); }, .give = g, .flutter = 0.09, .up = 0.4});
      if (j % 2 == 0) dome(k, add(at, way(a, 0.6), wide * 0.1), way(a, 0.6), wide * 0.2, wide * 0.5, 4, 1, {.give = g, .tint = [](double) { return P3{1.5, 1.3, 0.9}; }});
    }
  }
}

/** A bough of coral; what grows from it is of the next `age`. */
struct Branch {
  List<P3> line;
  double from, to;
  int age;
};
struct Forking { int ages; double fork, spread, shrink, rise; };
void branching(Rng& r, const P3& at, const P3& way0, double long_, double thick, const Forking& o, int age, List<Branch>& out) {
  const P3 mid = add(at, way0, long_ * 0.5), to = unit(add(way0, UP, o.rise)), end = add(mid, to, long_ * 0.5);
  const double thin = thick * (age == o.ages ? 0.62 : 0.78);
  out.push_back({{at, mid, end}, thick, thin, age});
  if (age == o.ages) return;
  const int n = 2 + (r() < o.fork ? 1 : 0);
  const auto uv = across(to);
  const double turn = r() * TAU;
  for (int i = 0; i < n; i++) {
    const double a = turn + (double(i) / n) * TAU;
    const P3 next = unit(add(add(to, uv[0], cos(a) * o.spread), uv[1], sin(a) * o.spread)), start = i % 2 ? between(mid, end, 0.45 + 0.5 * r()) : end;
    const double length = long_ * o.shrink * lerp(0.8, 1.15, r());
    branching(r, start, next, length, thin, o, age + 1, out);
  }
}
/** Moves and grows a set of boughs so that it stands as high as the plant and as wide. */
List<Branch> fitted(const Bunch& b, List<Branch> all, double wide) {
  double top = 1e-6, out = 1e-6;
  for (const Branch& x : all) for (const P3& q : x.line) top = max(top, q[1] + x.to), out = max(out, sqrt(q[0] * q[0] + q[2] * q[2]));
  const double sy = b.size.height / top, sx = wide / out;
  for (Branch& x : all) for (P3& q : x.line) q = {q[0] * sx, q[1] * sy, q[2] * sx};
  return all;
}

/** Antlers: boughs that fork in space, pale at the tips where they grow. */
void coralbranch(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.part("coral", {.color = *b.s.leaves[1], .varies = b.s.leaves[0], .kind = "matte"});
  const P3 tip = over(linear(p.tip), linear(*b.s.leaves[1]));
  Rng r = b.dice("boughs");
  const Bending g = give(0, h, 0);
  List<Branch> all;
  b.whole = "first";
  for (int i = 0; i < p.stems; i++) {
    const double a = (i / p.stems) * TAU + r() * 0.8, lean = i ? lerp(0.35, 0.95, r()) : 0.1;
    branching(r, {cos(a) * 0.08, 0, sin(a) * 0.08}, {cos(a) * sin(lean), cos(lean), sin(a) * sin(lean)}, 0.42, 0.075, {.ages = 2, .fork = 0.35, .spread = 0.75, .shrink = 0.72, .rise = 0.4}, 0, all);
  }
  if (b.lod == 2) {
    for (const Stalk& s : stalks(b, 6, 0.05, 0.75)) {
      const double out = b.size.crown * 0.92 * s.out;
      const P3 end{cos(s.yaw) * out, s.high, sin(s.yaw) * out};
      ribbon(k, {{0, 0, 0}, between({0, 0, 0}, end, 0.65), end}, sideOf(s.yaw), {.wide = {0, h * 0.45, 0}, .tint = [&](double t) { return mix(tone(0.55 + 0.5 * t), tip, t * 0.55); }, .give = g});
    }
    return;
  }
  const double thick = lerp(1, 1.75, b.c) * h * p.thick;
  const auto lit = [&](double y) { return lerp(0.45, 1.08, clamp(y / h + 0.1)); };
  for (const Branch& x : fitted(b, std::move(all), b.size.crown * 0.96)) {
    if (!(b.lod ? x.age < 2 || x.line[2][1] > h * 0.55 : b.c < 0.6 || x.age < 2 || x.line[2][1] > h * 0.62)) continue;
    const double wide = thick * (x.from / 0.075), end = thick * (x.to / 0.075);
    const bool last = x.age == 2;
    const int sides = b.lod ? 3 : last ? 4 : 5;
    const List<P3> line = b.lod ? List<P3>{x.line[0], x.line[2]} : last ? List<P3>{x.line[0], x.line[2], add(x.line[2], unit(add(x.line[2], x.line[1], -1)), end * 0.9)} : x.line;
    const List<double> radii = b.lod ? List<double>{wide, last ? 0 : end} : last ? List<double>{wide, end * 1.05, 0} : List<double>{wide, (wide + end) / 2, end};
    stem(k, line, radii, sides, {.give = g, .tint = [&](double t) {
      const P3 by = tone(lit(lerp(line[0][1], line.back()[1], t)));
      return last ? mix(by, tip, clamp(t * 1.6 - 0.5)) : by;
    }});
  }
}

/** A lattice in one plane, set across the current like a sail: ribs that fork outward, and bars from each to the next. */
void coralfan(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.part("coral", {.color = *b.s.leaves[1], .varies = b.s.leaves[0], .kind = "leaf", .both = true});
  const P3 pale = over(linear(p.tip), linear(*b.s.leaves[1]));
  const Bending g = give(p.bend * h, h, b.dice("phase")());
  const double fat = lerp(1, 1.7, b.c) * std::array{1.0, 1.7, 1.0}[b.lod];
  constexpr double far = 1.12;
  b.whole = "first";
  const auto fan = [&](std::string_view name, double turn, double size, double x0, int rows) {
    Rng r = b.dice(name);
    const double R = (h * size) / 0.92;
    const P3 n = unit({sin(turn), 0.3, cos(turn)});
    const double skew = r() - 0.5;
    const auto put = [&](double a, double f) {
      const double d = R * f * (1 - 0.13 * (0.5 + 0.5 * cos(a * 5 + skew * 9)) * f), x = sin(a) * d, z = (0.22 * x * x) / R;
      return P3{x0 + x * cos(turn) + z * sin(turn), cos(a) * d, -x * sin(turn) + z * cos(turn)};
    };
    const auto bar = [&](const P3& q, const P3& e, double w0, double w1, double t) {
      const P3 d = unit(add(e, q, -1)), side = unit({d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]});
      ribbon(k, {q, e}, side, {.wide = {w0, w1}, .tint = [&](double u) { return mix(tone(lerp(0.5, 1.05, t + u / rows)), pale, max(0, t + u / rows - 0.7) * 1.6); }, .give = g, .up = 0.1});
    };
    if (b.lod == 2) {
      // (ribs that broaden to the rim, and the water between them)
      for (int i = 0; i < 11; i++) bar(put(0, 0), put(lerp(-far, far, i / 10.0), i % 2 ? 0.8 : 1), 0, R * 0.16, 0.55);
      return;
    }
    struct Knot { double a; P3 q; };
    List<Knot> last{{0, put(0, 0)}};
    for (int j = 1; j <= rows; j++) {
      const double f = double(j) / rows, open = far * lerp(0.62, 1, f), w0 = R * p.thick * fat * lerp(1, 0.32, (j - 1.0) / rows), w1 = R * p.thick * fat * lerp(1, 0.32, f);
      const int m = static_cast<int>(round(lerp(3, b.lod ? 6 : b.c > 0.5 ? 10 : 14, (j - 1.0) / max(1, rows - 1))));
      List<Knot> now;
      for (int i = 0; i < m; i++) {
        const double a = (((i + 0.5 + (r() - 0.5) * 0.55) / m) * 2 - 1) * open;
        now.push_back({a, put(a, f - (j == rows ? 0.1 : 0.45 / rows) * r())});
      }
      for (int i = 0; i < m; i++) {
        const Knot& x = now[i];
        const Knot* from = &last[0];
        for (const Knot& y : last) if (abs(y.a - x.a) < abs(from->a - x.a)) from = &y;
        bar(from->q, x.q, w0, w1, (j - 1.0) / rows);
        if (j > 1 && i + 1 < m && r() < (b.lod ? 0 : 0.72)) bar(x.q, now[i + 1].q, w1 * 0.62, w1 * 0.62, f - 0.5 / rows);
      }
      last = std::move(now);
    }
  };
  fan("great", 0.1, 1, 0, b.lod ? 4 : b.c > 0.5 ? 5 : 7);
  if (b.lod < 2) fan("small", 0.9, 0.6, b.size.crown * 0.22, b.lod ? 2 : 4);
}

/** A boulder that grew: a dome whose skin is one long winding ridge and the groove beside it. */
void coralhead(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown;
  const bool drawnOn = b.look.grain > 0 && b.look.surface != "ink" && b.look.surface != "flat";
  Paint paint{.color = *b.s.leaves[1], .varies = b.s.leaves[0], .kind = "matte"};
  if (drawnOn) paint.surface = "braincoral";
  Put& k = b.part("coral", paint);
  const P3 groove = over(linear(p.groove), linear(*b.s.leaves[1]));
  const Fbm3 lump = fbm3(hash(b.variant, "coralhead"), {.octaves = 2}), warp = fbm3(hash(b.variant, "coralmaze"), {.octaves = 1});
  b.whole = "first";
  const auto lit = [&](double y) { return lerp(0.5, 1.06, clamp(y / h)); };
  const P3 plain = drawnOn ? tone(1) : mix(groove, tone(1), 0.72);
  if (b.lod == 2) return lathe(k, {0, 0, 0}, UP, {{R * 0.94, 0}, {R * 0.82, h * 0.62}, {0, h}}, 5, {.give = still, .tint = [&](double t) { return dim(plain, lit(t * h)); }});
  // what is under its middle goes straight down into the ground
  constexpr double top = 0.3 + 0.7 * 1.01;
  const auto on = [&](const P3& w) {
    const double flat = w[1] < 0 ? 1 / max(0.35, sqrt(w[0] * w[0] + w[2] * w[2])) : 1, r = 0.95 + 0.1 * lump(w[0] * 1.5, w[1] * 1.5, w[2] * 1.5) * (1 - max(0, w[1]));
    return P3{w[0] * R * r * flat, max(-0.02 * h, ((0.3 + w[1] * 0.7) * h * (0.96 + 0.04 * max(0, w[1]))) / top), w[2] * R * r * flat};
  };
  {
    const mesh::Ball& ball = mesh::ball(b.lod ? 1 : 2);
    List<P3> at, nor(ball.ways.size(), P3{0, 0, 0});
    for (const P3& w : ball.ways) at.push_back(on(w));
    List<std::array<int, 3>> seen;
    for (const auto& f : ball.faces) if (at[f[0]][1] > 0 || at[f[1]][1] > 0 || at[f[2]][1] > 0) seen.push_back(f);
    for (const auto& f : seen) {
      const P3 n = cross(add(at[f[1]], at[f[0]], -1), add(at[f[2]], at[f[0]], -1));
      for (const int i : f) nor[i] = add(nor[i], n);
    }
    // (what is under the ground belongs to no face, and is left out)
    List<int> made(ball.ways.size(), -1);
    const auto put = [&](int i) {
      const P3 &q = at[i], &w = ball.ways[i];
      const double far = sqrt(w[0] * w[0] + w[2] * w[2]), round = far > 1e-6 ? (R * (1.57 - w[1] * (1 + 0.57 * w[1] * w[1]))) / far : 0;
      // (its skin is laid over it from the top down)
      if (made[i] < 0) made[i] = k.vertex(q, unit(nor[i]), {w[0] * round, w[2] * round}, dim(b.lod ? plain : tone(1.05), lit(q[1])), P3{0, 0, 0});
      return made[i];
    };
    for (const auto& f : seen) {
      const int x = put(f[0]), y = put(f[1]), z = put(f[2]);
      k.tri(x, y, z);
    }
  }
  // (a look that draws no grain has the maze as shape)
  if (b.lod || drawnOn) return;
  // the groove winds where a wandering field is nothing: a line to each small face it goes over
  constexpr double size = 6.5;
  const auto field = [&](const P3& w) {
    const double d = 0.5 * warp(w[0] * 1.8 + 5, w[1] * 1.8, w[2] * 1.8), e = 0.5 * warp(w[2] * 1.8, w[0] * 1.8 + 9, w[1] * 1.8);
    return sin((w[0] + d) * size) + sin((w[1] + e) * size) + sin((w[2] + d - e) * size);
  };
  const mesh::Ball& ball = mesh::ball(2);
  List<double> m;
  for (const P3& w : ball.ways) m.push_back(field(w));
  const double wide = R * 0.085;
  for (const auto& f : ball.faces) {
    int x = -1;
    for (int i = 0; i < 3 && x < 0; i++) if ((m[f[i]] > 0) != (m[f[(i + 1) % 3]] > 0) && (m[f[i]] > 0) != (m[f[(i + 2) % 3]] > 0)) x = i;
    if (x < 0) continue;
    const auto edge = [&](int i) {
      const int from = f[x], to = f[(x + i) % 3];
      return unit(between(ball.ways[from], ball.ways[to], clamp(m[from] / (m[from] - m[to]), 0.05, 0.95)));
    };
    const P3 a = edge(1), c = edge(2), q = dim(on(a), 1.012), e = dim(on(c), 1.012), to = add(e, q, -1), n = unit({a[0] / R, a[1] / h, a[2] / R});
    if (min(q[1], e[1]) > 0) ribbon(k, {add(q, to, -0.08), add(e, to, 0.08)}, unit(cross(to, n)), {.wide = {wide, wide}, .tint = [&](double) { return dim(groove, lit(q[1])); }, .give = still});
  }
}
List<Solid> boulder(const Grown& g) { return {CylinderSolid{.at = {0, 0, 0}, .radius = g.size.crown * 0.82, .height = g.size.height * 0.86}}; }
}  // namespace

const List<Form>& FORMS() {
  static const List<Form> all{form("clump", clump), form("reed", reed), form("cattail", cattail), form("papyrus", papyrus), form("kelp", kelp), form("coralbranch", coralbranch), form("coralfan", coralfan), form("coralhead", coralhead, boulder)};
  return all;
}

}  // namespace env::flora::ground::wet
