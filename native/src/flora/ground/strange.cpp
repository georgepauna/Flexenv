#include "strange.h"

namespace env::flora::ground::strange {
namespace {
constexpr P3 UP{0, 1, 0};
constexpr int RIBS = 5;
constexpr double GOLD = 2.39996323;
constexpr auto still = [](double) { return P3{0, 0, 0}; };
/** Its paints: the hard stalk, the thin flesh, and what shines. */
Put& stalkOf(Bunch& b) { return b.part("stalk", {.color = hex(b.p.stalk), .varies = "#51506a", .kind = "matte", .surface = "chitin"}); }
Put& fleshOf(Bunch& b) { return b.part("flesh", {.color = *b.s.leaves[1], .varies = b.s.leaves[0], .kind = "leaf", .both = true}); }
Put& glowOf(Bunch& b) { return b.part("glow", {.color = hex(b.p.glow), .varies = hex(b.p.glow2), .kind = "glow", .both = true}); }
/** How much stouter a stalk is where all is chunk. */
constexpr double STOUT = 0.18;
/** A stalk's thickness in a look. */
double stemOf(const Bunch& b) { return b.stem * (1 + STOUT * b.c); }
P3 own(const Bunch& b, double color) { return over(linear(color), linear(*b.s.leaves[1])); }
/** So many at each level; a chunky look has fewer near by. */
int at(const Bunch& b, int near, int mid, int far) { return b.lod == 2 ? far : b.lod == 1 ? mid : few(near, max(mid, round(near * 0.5)), b.c); }
/** Sides of a ribbed thing: a whole number of times round its ribs near by. */
int sides(const Bunch& b, int near, int mid, int far) { return b.lod == 2 ? far : b.lod ? mid : RIBS * (b.c > 0.6 || b.look.facet ? std::max(2, near - 2) : near); }
List<P3> bow(const P3& from, const P3& to, double high, int n, const P3& bend) {
  List<P3> out;
  for (int i = 0; i <= n; i++) {
    const double t = double(i) / n;
    out.push_back(add(add(between(from, to, t), bend, sin(t * TAU / 2)), UP, high * t * (1 - t)));
  }
  return out;
}
/** A bough by way of a place it bends towards. */
List<P3> arc3(const P3& a, const P3& by, const P3& c, int n) {
  List<P3> out;
  for (int i = 0; i <= n; i++) out.push_back(between(between(a, by, double(i) / n), between(by, c, double(i) / n), double(i) / n));
  return out;
}
using Radius = Call<double(double t)>;
struct Ribbed { double toes = 0, wind = 1.5, deep = 0.14, from = 0.05; };
/** A stalk with ribs that wind round it and spread at its foot like toes. */
void trunk(Bunch& b, const List<P3>& line, Radius radius, int round_, Give g, const Ribbed& o = {}) {
  Put& k = stalkOf(b);
  const int n = static_cast<int>(line.size()) - 1;
  const double deep = o.deep * lerp(0.6, 1, b.look.rough) * (b.lod == 2 ? 0 : 1);
  // (its foot has rings of its own, or toes would be a cone as high as the first piece of the line, and the wider the fewer pieces a look has)
  List<double> at{0};
  if (o.toes != 0 && b.lod < 2) for (const double t : {0.03, 0.07}) if (t < 0.8 / n) at.push_back(t);
  for (int i = 0; i < n; i++) at.push_back((i + 1.0) / n);
  List<P3> through;
  for (const double t : at) through.push_back(along(line, t).at);
  skin(k, rows(through, [&](int i, double a) {
    const double t = at[i], crest = b.lod ? 0 : cos(a * RIBS);
    return radius(t) * k.fat * (1 + deep * crest) * (1 + o.toes * exp(-t * 16) * (1 + 0.55 * crest));
  }, round_, [&](int i) { return b.lod == 2 ? 0 : o.wind * at[i]; }), {.give = g, .tint = [&](double t, double u) { return dim(mix({1, 1, 1}, {1.25, 1.05, 1.2}, t), lerp(0.55, 1.12, clamp(t * 1.6 + o.from)) * (b.lod ? 1 : lerp(0.72, 1.22, 0.5 + 0.5 * cos(u * TAU * RIBS)))); }});
}
/** A line of light in the crease between two ribs of such a stalk. */
void seams(Bunch& b, const List<P3>& line, Radius radius, double wide, double from, double to, Give g, double wind = 1.5) {
  if (b.lod) return;
  Put& k = glowOf(b);
  const int n = static_cast<int>(line.size()) - 1, first = static_cast<int>(round(from * n)), last = static_cast<int>(round(to * n)), m = last - first;
  const double deep = 0.14 * lerp(0.6, 1, b.look.rough);
  const List<List<P3>> lines = rows(line, [&](int i) { return radius(double(i) / n) * (1 - deep * 0.8); }, RIBS, [&](int i) { return wind * (double(i) / n) + TAU / 2 / RIBS; });
  const auto w = [&](double t) { return wide * sin(clamp(t, 0.04, 0.96) * (TAU / 2)); };
  for (int j = 0; j < RIBS; j++) for (int i = 0; i < m; i++) {
    const P3 &q = lines[first + i][j], &e = lines[first + i + 1][j], n1 = unit(add(q, line[first + i], -1)), side = unit(cross(unit(add(e, q, -1)), n1));
    ribbon(k, {add(q, n1, wide * 0.3), add(e, n1, wide * 0.3)}, side, {.wide = {w(double(i) / m), w((i + 1.0) / m)}, .tint = [](double) { return tone(1); }, .give = g});
  }
}
/** A cap: a thin dome with a wavy rim, gills under it, and a line of light where the two meet. `size` its radius, `high` from rim to crown. */
void cap(Bunch& b, const P3& top, const P3& axis, double size, double high, double neck, int round_, Give g, double seed, bool great) {
  Put& k = fleshOf(b);
  const P3 rim = own(b, b.p.rim), gill = own(b, b.p.gill);
  const auto wave = [&](double a) { return b.lod == 2 ? 0 : cos(a * RIBS + seed) * 0.6 + 0.4 * cos(a * 3 + seed * 2.7); };
  // how far out, how high and how wavy it is there
  const List<P3> profile = b.lod == 2 ? great ? List<P3>{{neck * 0.7, 0.16, 0}, {1, -0.02, 0}, {0.62, 0.72, 0}, {0, 1, 0}} : List<P3>{{neck * 0.7, 0.16, 0}, {1, -0.02, 0}, {0, 1, 0}}
    : great ? List<P3>{{neck, 0.3, 0}, {0.55, 0.14, 0.3}, {0.95, -0.1, 1}, {1, -0.03, 1}, {0.93, 0.26, 0.7}, {0.74, 0.62, 0.35}, {0.42, 0.9, 0.1}, {0, 1, 0}} : List<P3>{{neck, 0.25, 0}, {0.97, -0.08, 1}, {1, 0, 1}, {0.76, 0.6, 0.4}, {0, 1, 0}};
  const int many = static_cast<int>(profile.size()), under = b.lod == 2 ? 1 : great ? 3 : 2;
  const auto uv = across(axis);
  const auto turned = [&](double f, double y, double w) {
    List<P3> row;
    for (int j = 0; j < round_; j++) {
      const double a = (double(j) / round_) * TAU;
      row.push_back(add(add(add(top, axis, high * (y + 0.12 * w * wave(a))), uv[0], cos(a) * size * f * (1 + 0.05 * w * wave(a + 1))), uv[1], sin(a) * size * f * (1 + 0.05 * w * wave(a + 1))));
    }
    return row;
  };
  List<List<P3>> shape;
  for (const P3& at : profile) shape.push_back(turned(at[0], at[1], at[2]));
  skin(k, shape, {.give = g, .flutter = 0.02, .tint = [&](double t, double w) {
    const int i = static_cast<int>(round(t * (many - 1)));
    const bool odd = toInt(round(w * round_)) % 2 != 0;
    return i < under ? dim(gill, lerp(0.42, 0.95, double(i) / under) * (b.lod || !odd ? 1 : 0.62)) : dim(mix(rim, tone(1), smooth(0.98, 0.45, profile[i][0])), lerp(0.88, 1.1, double(i - under) / std::max(1, many - under)) * (b.lod || !odd ? 1.05 : 0.93));
  }, .up = b.lod == 2 ? 0.35 : 0});
  if (b.lod == 2 && !great) return;
  // (seen from far off the line is broader, or it would be lost)
  const double wide = std::array{0.05, 0.09, 0.16}[b.lod];
  if (!b.lod || great) skin(glowOf(b), {turned(1.006, -0.045 + -wide, 1), turned(1.006, -0.045 + 0.01, 1)}, {.give = g, .tint = [](double) { return tone(1); }});
}
/** The height at which a body meets a stalk, metres: what spreads does so towards the ground. */
constexpr double MET = 0.6;
/** The way a stalk bends: the second thing its shape is asked (the first is how the wind finds it). */
double bentTo(const Grown& g) {
  Rng r = g.dice("shape");
  r();
  return r() * TAU;
}
/** The stalk of a form: its line in so many pieces, how thick it is along it and how far its toes spread, both beside its own thickness, and how it winds. */
struct Stem {
  List<P3> (*line)(const Grown& g, int n);
  double (*thick)(double t);
  double toes;
  double wind = 1.5;
};
constexpr Stem CAP{
  .line = [](const Grown& g, int n) {
    const double h = g.size.height, R = g.size.crown, a = bentTo(g);
    return bow({0, 0, 0}, {cos(a) * R * 0.12, h - R * g.p.round, sin(a) * R * 0.12}, 0, n, {cos(a + 2) * h * 0.035, 0, sin(a + 2) * h * 0.035});
  },
  .thick = [](double t) { return 1.12 - 0.45 * t + 0.35 * smooth(0.82, 1, t); }, .toes = 1.1,
};
constexpr Stem BULB{
  .line = [](const Grown& g, int n) {
    const double h = g.size.height, a = bentTo(g);
    return bow({0, 0, 0}, {cos(a) * h * 0.05, h * 0.6, sin(a) * h * 0.05}, 0, n, {cos(a + 1.8) * h * 0.04, 0, sin(a + 1.8) * h * 0.04});
  },
  .thick = [](double t) { return 1.1 - 0.55 * t; }, .toes = 1.2,
};
constexpr Stem SPIRE{
  .line = [](const Grown& g, int n) {
    const double h = g.size.height, a = bentTo(g);
    return bow({0, 0, 0}, {cos(a) * h * 0.02, h, sin(a) * h * 0.02}, 0, n, {cos(a + 2) * h * 0.012, 0, sin(a + 2) * h * 0.012});
  },
  .thick = [](double t) { return t > 0.999 ? 0 : 1.1 * pow(1 - t, 0.8) + 0.08; }, .toes = 1.3, .wind = 4,
};
constexpr Stem CRYSTAL{
  .line = [](const Grown& g, int n) {
    const double a = bentTo(g), w = g.stem * 0.4;
    return bow({0, 0, 0}, {0, g.size.height * 0.27, 0}, 0, n, {cos(a) * w, 0, sin(a) * w});
  },
  .thick = [](double t) { return 1.05 - 0.3 * t; }, .toes = 1.2,
};
/** What stops a body: a post as thick as the stalk is a little below a man's chest, midway between the looks and where the stalk is as it bends, and a low wall along each toe. `tall`: how much of the stalk's height the post has. */
Fn<List<Solid>(const Grown&)> post(const Stem& o, double tall) {
  return [o, tall](const Grown& g) {
    const List<P3> line = o.line(g, 12);
    const double top = line[12][1], t = MET / top;
    const P3 at = along(line, 0.75 / top).at;
    const double r = g.stem * (1 + STOUT / 2) * o.thick(t), spread = o.toes * exp(-t * 16);
    const auto out = [&](double crest) { return r * (1 + 0.12 * crest) * (1 + spread * (1 + 0.55 * crest)); };
    const double far = out(1);
    List<Solid> all{CylinderSolid{.at = {at[0], 0, at[2]}, .radius = out(-0.4), .height = top * tall}};
    for (int i = 0; i < RIBS; i++) {
      const double a = (double(i) / RIBS) * TAU + o.wind * t;
      all.push_back(BoxSolid{.at = {at[0] + (cos(a) * far) / 2, 0, at[2] - (sin(a) * far) / 2}, .size = {far, 2, far * 0.36}, .yaw = a});
    }
    return all;
  };
}

void capstalk(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown, H = R * p.round;
  Rng r = b.dice("shape");
  const Bending g = give(p.bend * h, h, r());
  const double a0 = r() * TAU, w = stemOf(b);
  const P3 top{cos(a0) * R * 0.12, h - H, sin(a0) * R * 0.12};
  const List<P3> line = CAP.line(b, at(b, 14, 7, 2));
  const auto thick = [&](double t) { return w * CAP.thick(t); };
  trunk(b, line, thick, sides(b, 4, 8, 4), g, {.toes = CAP.toes});
  seams(b, line, thick, w * 0.12, 0.08, 0.62, g);
  const P3 axis = unit({-cos(a0) * 0.1, 1, -sin(a0) * 0.1});
  cap(b, top, axis, R * 0.96, H, (w * 0.95) / R, at(b, 40, 20, 9), g, r() * 6, true);
  // young ones stand out from the stalk, higher as they are younger
  const int young = at(b, 4, 3, 2);
  for (int i = 0; i < young; i++) {
    const double t = 0.3 + 0.13 * i + 0.05 * r(), a = a0 + 1.5 + i * GOLD, size = R * lerp(0.36, 0.2, i / 4.0) * lerp(0.85, 1.15, r()) * lerp(1, 1.15, b.c);
    const P3 from = along(line, t).at, out = add(add(from, way(a), size * 0.95 + w), UP, size * 0.75), lean = unit(add(UP, way(a), 0.35));
    const List<P3> twig = bow(from, out, -size * 0.8, at(b, 5, 2, 1), {0, 0, 0});
    if (b.lod < 2) trunk(b, twig, [&](double q) { return size * lerp(0.17, 0.1, q); }, b.lod ? 4 : 10, g, {.deep = 0.08, .from = t});
    cap(b, out, lean, size, size * 0.62, 0.14, at(b, 20, 10, 4), g, r() * 6, false);
  }
  if (b.lod == 2) return;
  // pores in a winding row over the crown of it, and threads that hang from the rim to feel the wind
  const int pores = at(b, 26, 11, 0);
  const auto uv = across(axis);
  Put& light = glowOf(b);
  for (int i = 0; i < pores; i++) {
    const double f = sqrt((i + 0.6) / pores) * 0.8, a = i * GOLD, y = lerp(1, 0.52, pow(f / 0.8, 2.2));
    const P3 n = unit(add(add(axis, uv[0], cos(a) * f * 0.7), uv[1], sin(a) * f * 0.7));
    const double size = R * lerp(0.032, 0.013, f) * lerp(1, 1.5, b.c) * (b.lod ? 1.4 : 1);
    dome(light, add(add(add(add(top, axis, H * y), uv[0], cos(a) * R * 0.96 * f), uv[1], sin(a) * R * 0.96 * f), n, -size * 0.1), n, size, size * 0.5, b.lod ? 3 : 5, 1, {.give = g, .tint = [](double t) { return tone(0.7 + 0.35 * t); }});
  }
  Put& flesh = fleshOf(b);
  const P3 pale = own(b, p.rim);
  const int threads = at(b, 22, 9, 0);
  for (int i = 0; i < threads; i++) {
    const double a = (double(i) / threads) * TAU + r() * 0.2, r1 = r(), r2 = r(), l = h * lerp(0.06, 0.2, r1 * r2) * (i % 3 ? 0.7 : 1.2);
    const P3 q = add(add(top, way(a), R * 0.93), UP, -0.08 * H);
    List<P3> path;
    for (const double t : {0.0, 0.35, 0.7, 1.0}) path.push_back({q[0] - cos(a) * l * 0.12 * t * t, q[1] - l * t, q[2] - sin(a) * l * 0.12 * t * t});
    const auto hang = [&](double y) { return add(g(top[1]), {h * 0.03 * clamp((q[1] - y) / l), 0.03 * clamp((q[1] - y) / l), 0}); };
    ribbon(flesh, b.lod ? List<P3>{path[0], path[3]} : path, sideOf(a), {.wide = b.lod ? List<double>{R * 0.035, 0} : List<double>{R * 0.03, R * 0.016, R * 0.01, R * 0.006}, .tint = [&](double t) { return dim(pale, lerp(0.7, 1.15, t)); }, .give = hang});
    if (!b.lod && i % 2 == 0) dome(light, add(path[3], UP, R * 0.012), {0, -1, 0}, R * 0.013 * lerp(1, 1.5, b.c), R * 0.035, 4, 1, {.give = hang, .tint = [](double) { return tone(1); }});
  }
}

/** A bladder full of light gas, ribbed as the stalk is, with its seams alight. */
void bulb(Bunch& b, const P3& foot, const P3& axis, double l, double r, Give g, bool big) {
  Put& k = fleshOf(b);
  const P3 tip = own(b, b.p.rim);
  const List<V2> profile = b.lod == 2 ? List<V2>{{0, 0}, {1, 0.45}, {0, 1}} : b.lod ? List<V2>{{0.1, 0}, {0.86, 0.24}, {1, 0.48}, {0.5, 0.8}, {0, 1}} : List<V2>{{0.12, 0}, {0.55, 0.08}, {0.9, 0.24}, {1, 0.44}, {0.86, 0.63}, {0.52, 0.81}, {0.17, 0.92}, {0, 1}};
  const int round_ = b.lod == 2 ? (big ? 5 : 4) : b.lod ? 8 : sides(b, big ? 4 : 3, 8, 4);
  constexpr double wind = 0.5;
  List<P3> line;
  for (const V2& at : profile) line.push_back(add(foot, axis, l * at[1]));
  skin(k, rows(line, [&](int i, double a) { return profile[i][0] * r * (b.lod ? 1 : 1 + 0.07 * cos(a * RIBS)); }, round_, [&](int i) { return wind * profile[i][1]; }),
    {.give = g, .flutter = 0.03, .tint = [&](double t, double u) { return dim(mix(tone(0.78), tip, smooth(0.25, 1, t)), (b.lod ? 1 : lerp(0.84, 1.12, 0.5 + 0.5 * cos(u * TAU * RIBS))) * lerp(0.75, 1.1, t)); }});
  // seams from its foot nearly to its tip; far off they are one bright band round its foot
  if (b.lod) {
    if (big || b.lod < 2) lathe(glowOf(b), foot, axis, b.lod == 2 ? List<V2>{{r * 0.35, l * 0.08}, {r * 0.85, l * 0.32}} : List<V2>{{r * 0.5, l * 0.1}, {r * 0.93, l * 0.26}}, b.lod == 2 ? 4 : 6, {.give = g, .tint = [](double) { return tone(0.9); }});
    return;
  }
  Put& light = glowOf(b);
  const List<List<P3>> path = rows(line, [&](int i) { return profile[i][0] * r * 0.965; }, RIBS, [&](int i) { return wind * profile[i][1] + TAU / 2 / RIBS; });
  const auto wide = [&](double f) { return r * 0.085 * lerp(1, 1.5, b.c) * sin(clamp((f - 0.6) / 5.8, 0.02, 1) * (TAU / 2)); };
  for (int j = 0; j < RIBS; j++) for (int i = 1; i < 6; i++) {
    const P3 &q = path[i][j], &e = path[i + 1][j], n = unit(add(add(q, e), line[i], -2)), side = unit(cross(unit(add(e, q, -1)), n));
    ribbon(light, {add(q, n, r * 0.012), add(e, n, r * 0.012)}, side, {.wide = {wide(i), wide(i + 1)}, .tint = [](double) { return tone(1); }, .give = g});
  }
  petals(stalkOf(b), add(foot, axis, -l * 0.01), axis, RIBS, {.far = r * 0.95, .wide = r * 0.62, .cup = 0.75, .droop = -0.5, .tint = [](double t) { return tone(lerp(0.8, 1.25, t)); }, .give = g});
}
void bulbtree(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown;
  Rng r = b.dice("shape");
  const Bending g = give(p.bend * h, h, r());
  const double a0 = r() * TAU, w = stemOf(b);
  const P3 knee{cos(a0) * h * 0.05, h * 0.6, sin(a0) * h * 0.05};
  const List<P3> line = BULB.line(b, at(b, 12, 6, 2));
  const auto thick = [&](double t) { return w * BULB.thick(t); };
  trunk(b, line, thick, sides(b, 4, 7, 4), g, {.toes = BULB.toes});
  seams(b, line, thick, w * 0.12, 0.08, 0.7, g);
  // the first goes straight up and is the greatest; each later one starts lower and reaches farther out
  const int seen = b.lod == 2 ? 5 : b.lod ? 7 : few(9, 7, b.c);
  for (int i = 0; i < seen; i++) {
    const double f = i / 9.0, a = a0 + i * GOLD, l = h * lerp(0.33, 0.17, f) * lerp(0.88, 1.08, r()), fat = l * p.fat * lerp(1, 1.15, b.c);
    const P3 start = along(line, i ? lerp(0.98, 0.52, f) : 1).at;
    const double reach = i ? max(0, R * lerp(0.62, 1, r()) - fat) : 0, y = i ? lerp(h * 0.7, h * 0.36, f) + h * 0.06 * r() : h - l * 0.995;
    const P3 end = i ? P3{start[0] * 0.5 + cos(a) * reach, y, start[2] * 0.5 + sin(a) * reach} : P3{knee[0] * 1.2, y, knee[2] * 1.2}, axis = unit(add(UP, way(a), i ? 0.22 : 0.03));
    trunk(b, bow(start, end, i ? -h * 0.22 : 0, at(b, i ? 8 : 5, 3, 1), {0, 0, 0}), [&](double t) { return w * lerp(i ? 0.42 : 0.5, 0.2, t); }, b.lod == 2 ? 3 : b.lod ? 4 : 5 * (b.c > 0.6 ? 1 : 2), g, {.deep = 0.1, .from = 0.5});
    bulb(b, end, axis, l, fat, g, i < (b.lod == 2 ? 2 : 5));
  }
}

struct Coil { List<P3> line, inward; };
/** The line of a growing tip: straight at first, then winding in on itself faster and faster, the more so the greater `late` is. As high as it is asked to be, `curl` radians in all; with the way to the inside of the curl at each point. */
Coil coil(const P3& foot, double yaw, double high, double lean, double curl, double late, int n) {
  List<double> out{0}, up{0}, turn{lean};
  constexpr int N = 60;
  for (int k = 0; k < N; k++) {
    const double s = (k + 0.5) / N, t = 1 - pow(1 - s, 1.7), ds = 1 - pow(1 - (k + 1.0) / N, 1.7) - (1 - pow(1 - double(k) / N, 1.7)), a = lean * (1 - t) + curl * pow(t, late);
    out.push_back(out[k] + sin(a) * ds), up.push_back(up[k] + cos(a) * ds), turn.push_back(a);
  }
  const double l = high / maxOf(up);
  Coil c;
  for (int i = 0; i <= n; i++) {
    const int k = static_cast<int>(round((double(i) / n) * N));
    c.line.push_back({foot[0] + cos(yaw) * out[k] * l, foot[1] + up[k] * l, foot[2] + sin(yaw) * out[k] * l});
    c.inward.push_back({cos(yaw) * cos(turn[k]), -sin(turn[k]), sin(yaw) * cos(turn[k])});
  }
  return c;
}
double dist2(const P3& a, const P3& b) { return (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]); }
struct Arm : Coil { double thin, yaw; };
/** An arm of a coil tree on a knuckle `w` thick: how thick it is, which way it winds, and its line. */
Arm armOf(const Grown& g, const Stalk& s, int i, double w, int n) {
  const double thin = w * lerp(1, 0.62, i / 5.0) * 0.62, yaw = i ? s.yaw : g.variant * 1.3;
  return {coil(s.at, yaw, s.high - thin * 0.85, i ? 0.15 + 0.35 * s.out : 0.05, g.p.curl * (0.85 + 0.3 * s.own[0]), 5.5, n), thin, yaw};
}
void tendril(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, w = stemOf(b);
  Put &flesh = fleshOf(b), &light = glowOf(b);
  const P3 rim = own(b, p.rim);
  const int segs = at(b, 30, 16, 20);
  // a knuckle in the ground that they all come out of
  lathe(stalkOf(b), {0, -0.01 * h, 0}, UP, b.lod == 2 ? List<V2>{{w * 1.5, 0}, {0, w * 0.9}} : List<V2>{{w * 2, 0}, {w * 1.75, w * 0.35}, {w * 1.1, w * 0.85}, {0, w * 1.1}}, sides(b, 3, 7, 4), {.give = still, .tint = [&](double t, double u) { return tone(lerp(0.5, 0.95, t) * (b.lod ? 1 : lerp(0.75, 1.2, 0.5 + 0.5 * cos(u * TAU * RIBS)))); }});
  const List<Stalk> arms = stalks(b, 5, b.stem * 0.75, 0.42);
  for (int i = 0; i < static_cast<int>(arms.size()); i++) {
    const Bending g = give(p.bend * h, h, arms[i].phase);
    const Arm arm = armOf(b, arms[i], i, w, segs);
    const List<P3>& line = arm.line;
    const auto size = [&](double t) { return arm.thin * (1.25 * pow(1 - t, 0.85) + 0.1); };
    if (b.lod == 2) {
      // far off the coil is a disc on the end of its arm
      const List<P3> path{line[0], line[4], line[8], line[11], line[13]};
      const P3 &eye = line[segs], side = sideOf(arm.yaw);
      const double r0 = sqrt(dist2(eye, line[13])) * 1.15 * flesh.fat;
      const int first = flesh.vertex(eye, side, {0, 0}, tone(0.55), g(eye[1]));
      std::array<int, 6> rim6;
      for (int j = 0; j < 6; j++) {
        const P3 q = add(add(eye, way(arm.yaw), cos((j / 6.0) * TAU) * r0), UP, sin((j / 6.0) * TAU) * r0);
        rim6[j] = flesh.vertex(q, side, {0, 0}, rim, g(q[1]));
      }
      for (int j = 0; j < 6; j++) flesh.tri(first, rim6[j], rim6[(j + 1) % 6]);
      if (i < 2) trunk(b, path, [&](double t) { return size(t * 0.65); }, 3, g, {.from = 0.1});
      else ribbon(stalkOf(b), path, side, {.wide = {2.6 * size(0), 2.6 * size(0.16), 2.6 * size(2 * 0.16), 2.6 * size(3 * 0.16), 2.6 * size(4 * 0.16)}, .tint = [](double t) { return tone(0.6 + 0.4 * t); }, .give = g});
      continue;
    }
    trunk(b, line, [&](double t) { return t > 0.995 ? 0 : size(t); }, b.lod ? 5 : 10, g, {.toes = 0.5, .wind = 0, .deep = 0.08, .from = 0.1});
    // a crest of thin flesh down its back, and lamps along the inside of the curl
    const int from = static_cast<int>(round(segs * 0.18));
    List<List<P3>> crest;
    for (int j = from; j < segs; j++) {
      const P3 o = dim(arm.inward[j], -1);
      const double thick = size(double(j) / segs), r0 = thick * 0.85, wide = thick * (1.1 + 0.5 * ((j - from) % 2)) * lerp(1, 1.2, b.c) * flesh.fat;
      crest.push_back({add(line[j], o, r0), add(line[j], o, r0 + (j > from ? wide : 0))});
    }
    skin(flesh, crest, {.give = g, .flutter = 0.03, .tint = [&](double t, double u) { return dim(mix(tone(0.8), rim, u), 0.9 + 0.2 * t); }, .open = true});
    for (int j = 0, m = at(b, 13, 5, 0); j < m; j++) {
      const double t = lerp(0.3, 0.97, (j + 0.5) / m), f = t * segs;
      const int whole = static_cast<int>(floor(f));
      const P3 q = along(line, t).at, n1 = unit(between(arm.inward[whole], arm.inward[std::min(segs, whole + 1)], mod(f, 1)));
      const double r = size(t) * 0.52 * lerp(1, 1.25, b.c) * (b.lod ? 1.3 : 1);
      dome(light, add(q, n1, size(t) * 0.86), n1, r, r * 0.9, b.lod ? 3 : 6, b.lod ? 1 : 2, {.give = g, .tint = [](double v) { return tone(0.75 + 0.3 * v); }});
    }
  }
}
/** The knuckle, and each arm where it is at the height of a chest. */
List<Solid> armed(const Grown& g) {
  const double w = g.stem * (1 + STOUT / 2);
  List<Solid> all{CylinderSolid{.at = {0, 0, 0}, .radius = w * 1.5, .height = w * 0.9}};
  const List<Stalk> arms = stalks(g, 5, g.stem * 0.75, 0.42);
  for (int i = 0; i < static_cast<int>(arms.size()); i++) {
    const Arm arm = armOf(g, arms[i], i, w, 30);
    std::size_t k = 0;
    while (k < arm.line.size() && !(arm.line[k][1] > 1)) k++;
    const P3& at = arm.line[k < arm.line.size() ? k : 0];
    all.push_back(CylinderSolid{.at = {at[0], 0, at[2]}, .radius = arm.thin * 1.3, .height = g.size.height * 0.3});
  }
  return all;
}

void spiretree(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown;
  Rng r = b.dice("shape");
  const Bending g = give(p.bend * h, h, r());
  const double w = stemOf(b);
  r();
  const double a0 = r() * TAU;
  const List<P3> line = SPIRE.line(b, at(b, 18, 8, 2));
  const auto thick = [&](double t) { return w * SPIRE.thick(t); };
  trunk(b, line, thick, sides(b, 3, 6, 3), g, {.toes = SPIRE.toes, .wind = SPIRE.wind});
  // one leaf that never stopped growing: it winds round from the foot to the tip, and its rim sags between its veins
  const double turns = p.turns * lerp(1, 0.8, b.c);
  const int each = at(b, 20, 10, 4), n = static_cast<int>(round(turns * each));
  Put& flesh = fleshOf(b);
  const P3 rim = own(b, p.rim);
  List<List<P3>> shelf, lip;
  for (int i = 0; i <= n; i++) {
    const double t = double(i) / n, u = lerp(0.13, 0.955, pow(t, 0.92));
    const P3 q = along(line, u).at;
    const double a = a0 - t * turns * TAU, grow1 = smooth(0, 0.07, t), far = thick(u) + (R - w) * pow(1 - t, 0.72) * (0.9 + 0.1 * cos(t * 40)) * grow1 + R * 0.05, sag = b.lod == 2 ? 0 : 0.5 + 0.5 * cos((double(i) / each) * TAU * RIBS), drop = far * 0.2 + far * 0.07 * sag;
    const P3 out = way(a), inner = add(q, out, thick(u) * 0.7), mid = add(add(q, out, far * 0.6), UP, far * 0.05), edge = add(add(q, out, far * (1 - 0.05 * sag)), UP, -drop * 0.55), low = add(add(q, out, far * (0.97 - 0.05 * sag)), UP, -drop * 1.25);
    shelf.push_back(b.lod == 2 ? List<P3>{inner, edge} : List<P3>{inner, mid, edge, low});
    lip.push_back({low, add(low, UP, -far * std::array{0.045, 0.06, 0.12}[b.lod] * lerp(1, 1.4, b.c))});
  }
  skin(flesh, shelf, {.give = g, .flutter = 0.02, .tint = [&](double t, double u) { return dim(mix(tone(0.72), rim, smooth(0.25, 1, u)), lerp(0.82, 1.12, t)); }, .open = true, .up = 0.2});
  skin(glowOf(b), lip, {.give = g, .flutter = 0.02, .tint = [](double) { return tone(1); }, .open = true});
}

/** A crystal: flat faces that meet in a point off its middle. */
void crystal(Sink& k, const P3& foot, const P3& axis, double l, double r, int faces, double turn, const P3& low, const P3& high) {
  const List<P3> base = ring(foot, axis, r * 0.72, faces, turn), neck = ring(add(foot, axis, l * 0.74), axis, r, faces, turn);
  const P3 tip = add(add(foot, axis, l), across(axis)[0], r * 0.25);
  for (int j = 0; j < faces; j++) {
    const int n = (j + 1) % faces;
    const double k1 = 0.8 + 0.4 * mod(j * 0.37 + turn, 1);
    const auto face = [&](const List<P3>& q) {
      const P3 f = unit(cross(add(q[1], q[0], -1), add(q[2], q[0], -1)));
      List<int> i;
      for (const P3& x : q) i.push_back(k.vertex(x, f, {0, 0}, dim(mix(low, high, clamp(((x[0] - foot[0]) * axis[0] + (x[1] - foot[1]) * axis[1] + (x[2] - foot[2]) * axis[2]) / l)), k1), P3{0, 0, 0}));
      k.tri(i[0], i[1], i[2]);
      if (i.size() > 3) k.tri(i[0], i[2], i[3]);
    };
    face({base[j], base[n], neck[n], neck[j]}), face({neck[j], neck[n], tip});
  }
}
void crystaltree(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown, w = stemOf(b);
  Rng r = b.dice("shape");
  const double a0 = r() * TAU;
  const P3 knee{0, h * 0.27, 0};
  const List<P3> line = CRYSTAL.line(b, at(b, 10, 4, 1));
  const auto thick = [&](double t) { return w * CRYSTAL.thick(t); };
  trunk(b, line, thick, sides(b, 4, 6, 4), still, {.toes = CRYSTAL.toes});
  seams(b, line, thick, w * 0.16, 0.06, 0.95, still);
  // the ribs come apart at the top and close like a hand on what has grown there
  const int ribs = b.lod == 2 ? 3 : RIBS;
  for (int i = 0; i < ribs; i++) {
    const double a = a0 + (double(i) / ribs) * TAU;
    const P3 tip{cos(a) * R * 0.5, h * lerp(0.5, 0.62, r()), sin(a) * R * 0.5};
    trunk(b, arc3(add(knee, way(a), w * 0.35), add(tip, way(a), R * 0.12), tip, at(b, 8, 3, 1)), [&](double t) { return t > 0.99 ? 0 : w * 0.42 * (1 - t) + w * 0.06; }, b.lod == 2 ? 3 : b.lod ? 4 : 5, still, {.wind = 0, .deep = 0.05, .from = 0.35});
  }
  Put& ice = b.lod == 2 ? fleshOf(b) : b.part("ice", {.color = *b.s.leaves[1], .varies = b.s.leaves[0], .kind = "ice"});
  Put& glow = glowOf(b);
  const P3 low = own(b, p.root), root{0, h * 0.24, 0};
  const double fat = lerp(1, 1.3, b.c);
  const int n = b.lod == 2 ? 5 : b.lod ? 9 : few(15, 8, b.c), faces = b.lod == 2 ? 3 : b.lod ? 5 : 6;
  crystal(ice, root, unit({cos(a0) * 0.05, 1, sin(a0) * 0.05}), (h - root[1]) / 0.9988, h * 0.075 * fat, faces, r(), low, tone(1.1));
  for (int i = 1; i < n; i++) {
    const double f = i / 15.0, a = a0 + i * GOLD, up = lerp(1.25, 0.32, sqrt(f)) + 0.15 * (r() - 0.5), l = min((R * 0.98) / cos(up), h * lerp(0.6, 0.26, f)) * lerp(0.85, 1, r()), turn = r() * 3;
    const P3 axis = way(a, up), high = mix(tone(1), own(b, p.rim), r());
    crystal(ice, add(root, axis, w * 0.2), axis, l, h * lerp(0.055, 0.026, f) * fat, faces, turn, low, high);
  }
  // small bright ones at the wrist, and some that have come up by its foot
  for (int i = 0, m = at(b, 8, 5, 3); i < m; i++) {
    const double a = a0 + 1 + i * GOLD;
    const P3 axis = way(a, 0.55 + 0.4 * r());
    const double l = h * lerp(0.075, 0.13, r()), turn = r();
    crystal(glow, add(root, axis, w * 0.7), axis, l, h * 0.014 * fat * std::array{1.0, 1.3, 2.0}[b.lod], b.lod ? 3 : 5, turn, tone(0.8), tone(1.05));
  }
  for (int i = 0, m = at(b, 6, 3, 0); i < m; i++) {
    const double a = a0 + i * GOLD, d = R * lerp(0.3, 0.62, r()), l = h * lerp(0.05, 0.12, r()), turn = r();
    crystal(i % 3 ? ice : glow, {cos(a) * d, -0.004 * h, sin(a) * d}, way(a, 1.2), l, h * 0.017 * fat, b.lod ? 3 : 5, turn, low, tone(1));
  }
}

/** Eggs in a clutch: the ribs of a ripe one have come open, and what is in it shines. */
void pods(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Rng r = b.dice("shape");
  Put &flesh = fleshOf(b), &light = glowOf(b);
  const P3 rim = own(b, p.rim), dark = own(b, p.stalk);
  int i = -1;
  for (const Stalk& s : stalks(b, b.lod == 2 ? 3 : few(5, 3, b.c), b.size.crown * 0.62, 0.42)) {
    i++;
    const Bending g = give(p.bend * h, h, s.phase);
    const double tall = s.high, R = tall * p.fat * lerp(0.9, 1.1, s.own[0]) * lerp(1, 1.12, b.c) * flesh.fat;
    const P3 axis = unit(add(UP, way(s.yaw), 0.32 * s.out));
    const bool open = i % 3 != 2;
    const int round_ = b.lod == 2 ? 4 : b.lod ? 7 : sides(b, 4, 7, 4);
    const double body = open ? (b.lod == 2 ? 0.92 : 0.82) : 1;
    List<V2> profile = b.lod == 2 ? List<V2>{{0.62, -0.02}, {1, 0.4}, {open ? 0.6 : 0, body}} : b.lod ? List<V2>{{0.6, -0.02}, {1, 0.32}, {0.84, 0.64}, {open ? 0.6 : 0, body}} : List<V2>{{0.55, -0.02}, {0.86, 0.12}, {1, 0.32}, {0.93, 0.54}, {0.74, 0.72}};
    if (!b.lod && open) profile.push_back({0.6, 0.82});
    else if (!b.lod) profile.push_back({0.4, 0.9}), profile.push_back({0, 1});
    List<P3> line;
    for (const V2& at : profile) line.push_back(add(s.at, axis, tall * at[1] * (open ? 0.98 : 1)));
    skin(flesh, rows(line, [&](int j, double a) { return profile[j][0] * R * (b.lod ? 1 : 1 + 0.1 * cos(a * RIBS)); }, round_, [&](int j) { return 0.5 * profile[j][1]; }),
      {.give = g, .tint = [&](double t, double u) { return dim(mix(dark, tone(1), smooth(0.05, 0.75, t)), (b.lod ? 1 : lerp(0.76, 1.18, 0.5 + 0.5 * cos(u * TAU * RIBS))) * lerp(0.62, 1.1, t)); }});
    if (open) {
      const P3& mouth = line.back();
      dome(light, add(mouth, axis, -tall * 0.05), axis, R * 0.56, tall * 0.11, b.lod == 2 ? 3 : b.lod ? 5 : 10, b.lod ? 1 : 2, {.give = g, .tint = [](double t) { return tone(0.85 + 0.2 * t); }});
      if (b.lod < 2) petals(flesh, add(mouth, axis, -tall * 0.01), axis, RIBS, {.far = tall * 0.3, .wide = R * 0.86, .cup = 1.35, .droop = 0.75, .from = R * 0.56, .turn = s.own[1] * 6, .end = b.lod ? "point" : "blunt", .tint = [&](double t) { return mix(tone(0.95), rim, t); }, .give = g});
    } else if (!b.lod) for (int j = 0; j < 9; j++) {
      const double y = 0.45 + 0.05 * j, a = j * GOLD, d = R * 0.98 * sqrt(1 - pow(clamp((y - 0.32) / 0.7), 2));
      const P3 q = add(add(s.at, axis, tall * y), way(a), d), n = unit(add(way(a), axis, (y - 0.3) * 1.2));
      dome(light, add(q, n, -R * 0.03), n, R * 0.075, R * 0.05, 5, 1, {.give = g, .tint = [](double) { return tone(1); }});
    }
    if (!b.lod && b.c < 0.7) for (int j = 0; j < 4; j++) ribbon(flesh, arc(s.at, s.yaw + j * 1.6 + r(), {.long_ = R * 1.5}, 1.1, 2, 3), sideOf(s.yaw + j * 1.6), {.wide = {R * 0.3, R * 0.2, R * 0.1, 0}, .tint = [&](double) { return dim(dark, 0.9); }, .give = g, .up = 0.3});
  }
}

/** A fern that never quite unrolls: pairs of leaflets up to where the coil is still shut. */
void coilfern(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put &flesh = fleshOf(b), &light = glowOf(b);
  const P3 rim = own(b, p.rim), rib = own(b, p.stalk);
  const int segs = at(b, 20, 9, 5);
  int i = -1;
  for (const Stalk& s : stalks(b, b.lod == 2 ? 4 : few(8, 5, b.c), b.size.crown * 0.12, 0.6)) {
    i++;
    const Bending g = give(p.bend * h, h, s.phase);
    const double w = h * p.stem * lerp(1, 1.9, b.c), long_ = h * p.leaf * lerp(1, 1.12, b.c);
    const Coil c = coil(s.at, s.yaw, s.high * 0.985, i ? 0.25 + 0.4 * s.out : 0.05, 7 + 2 * s.own[0], 3.6, segs);
    const List<P3>& line = c.line;
    const P3 side = sideOf(s.yaw);
    if (b.lod == 2) {
      List<double> wide;
      for (int j = 0; j <= segs; j++) wide.push_back(j == segs ? 0 : j ? long_ * 1.5 * (1 - double(j) / segs) + w : w * 2);
      ribbon(flesh, line, side, {.wide = wide, .tint = [&](double t) { return mix(tone(0.65), rim, t); }, .give = g, .up = 0.35});
      continue;
    }
    skin(flesh, rows(line, [&](int j) { return j == segs ? 0 : w * flesh.fat * (1.1 - 0.75 * (double(j) / segs)); }, b.lod ? 3 : 4), {.give = g, .tint = [&](double t) { return mix(dim(rib, 0.9), rim, t * t); }});
    // leaflets, longest a third of the way up; their edges curl under
    const int m = b.lod ? 5 : few(10, 8, b.c);
    for (int j = 0; j < m; j++) {
      const double part = double(j) / (m - 1), t = lerp(0.14, 0.66, part), f = t * segs;
      const Spot q = along(line, t);
      const P3 n = unit(dim(c.inward[static_cast<std::size_t>(round(f))], -1));
      const double l = long_ * sin(clamp(0.22 + 0.95 * part, 0, 1) * (TAU / 2) * 0.94 + 0.05), k1 = 0.9 + 0.2 * mod(j * 0.37 + s.own[1], 1);
      for (const int d : {-1, 1}) {
        const P3 out = unit(add(add(dim(side, d), q.to, 0.35), n, -0.25)), mid = add(q.at, out, l * 0.5), end = add(add(q.at, out, l), n, -l * 0.22);
        ribbon(flesh, {q.at, mid, end}, dim(q.to, d), {.wide = {0, l * p.wide * (b.lod ? 1.7 : 1), 0}, .tint = [&](double v) { return dim(mix(tone(0.8), rim, v * v), k1); }, .give = g, .flutter = 0.015, .up = 0.4});
      }
    }
    const P3& heart = line[segs];
    constexpr auto lit = [](double) { return tone(1); };
    if (b.lod) dome(light, add(heart, UP, -h * 0.012), UP, h * 0.03, h * 0.04, 3, 1, {.give = g, .tint = lit});
    else {
      const double fat = lerp(1, 1.5, b.c);
      lathe(light, add(heart, UP, -h * 0.02 * fat), UP, {{0, 0}, {h * 0.02 * fat, h * 0.02 * fat}, {0, h * 0.04 * fat}}, 5, {.give = g, .tint = lit});
      for (int j = 0; j < 5; j++) {
        const double t = lerp(0.68, 0.9, j / 4.0);
        const auto f = static_cast<std::size_t>(round(t * segs));
        const P3 n = dim(c.inward[f], -1);
        dome(light, add(line[f], n, w * (1.0 - 0.75 * t)), n, w * 0.6, w * 0.5, 4, 1, {.give = g, .tint = lit});
      }
    }
  }
}

void glowcap(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& light = glowOf(b);
  int i = -1;
  for (const Stalk& s : stalks(b, b.lod == 2 ? 3 : b.lod ? 5 : few(8, 5, b.c), b.size.crown * 0.66, 0.35)) {
    i++;
    const Bending g = give(p.bend * h, h, s.phase);
    const double R = s.high * p.r * lerp(0.85, 1.15, s.own[0]) * lerp(1, 1.15, b.c) * fleshOf(b).fat, H = R * p.round * lerp(0.9, 1.3, s.own[1]), w = s.high * p.stem * lerp(1, 1.4, b.c);
    const List<P3> line = arc(s.at, s.yaw, {.high = s.high - H}, 0.1 + 0.4 * s.out, 0.05, at(b, 5, 2, 1));
    const P3 &top = line.back(), axis = unit(add(UP, way(s.yaw), 0.18));
    trunk(b, line, [&](double t) { return w * lerp(1.15, 0.7, t); }, b.lod == 2 ? 3 : b.lod ? 4 : 5, g, {.toes = 0.5, .deep = 0, .from = 0.1});
    cap(b, top, axis, R, H, 0.2, b.lod == 2 ? 5 : b.lod ? 7 : i < 3 ? 15 : 10, g, s.phase * 6, false);
    // its gills shine: light falls in a pool round the clump
    lathe(light, add(top, axis, H * (b.lod ? 0.02 : 0.12)), dim(axis, -1), b.lod == 2 ? List<V2>{{R * 0.86, 0}, {0, H * 0.22}} : List<V2>{{R * 0.8, 0}, {R * 0.4, H * 0.12}, {w * 0.8, H * 0.2}}, b.lod == 2 ? 3 : b.lod ? 5 : 10, {.give = g, .tint = [](double t) { return tone(lerp(0.95, 0.5, t)); }});
  }
}

void glowbuds(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put &light = glowOf(b), &flesh = fleshOf(b);
  const P3 rim = own(b, p.rim), wire = own(b, p.stalk);
  for (const Stalk& s : stalks(b, b.lod == 2 ? 3 : b.lod ? 6 : few(7, 5, b.c), b.size.crown * 0.7, 0.45)) {
    const Bending g = give(p.bend * h, h, s.phase);
    const double l = h * p.long_ * lerp(0.8, 1.15, s.own[0]) * lerp(1, 1.4, b.c), R = l * 0.3, w = h * 0.018 * lerp(1, 1.8, b.c);
    const List<P3> line = arc(s.at, s.yaw, {.high = s.high - l * 0.9}, 0.05 + 0.2 * s.out, 0.25 + 0.6 * s.own[1] * s.out, b.lod ? 1 : 3, 1.8);
    const Spot end = along(line, 1);
    const P3 &top = end.at, axis = unit(add(end.to, UP, 0.5));
    if (b.lod == 2) {
      ribbon(light, {s.at, add(top, axis, l * 0.45), add(top, UP, l * 0.98)}, sideOf(s.yaw), {.wide = {0, R * 2.6, 0}, .tint = [](double t) { return tone(t != 0 ? 1 : 0.1); }, .give = g});
      continue;
    }
    List<double> wide;
    for (std::size_t j = 0; j < line.size(); j++) wide.push_back(w * (b.lod ? 2 : 1.6) * (1 - 0.4 * (double(j) / double(line.size()))));
    ribbon(flesh, line, sideOf(s.yaw), {.wide = wide, .tint = [&](double t) { return dim(wire, 0.8 + 0.6 * t); }, .give = g, .up = 0.4});
    lathe(light, top, axis, {{0, 0}, {R, l * (b.lod ? 0.36 : 0.34)}, {0, l}}, b.lod ? 3 : 5, {.give = g, .tint = [](double t) { return tone(lerp(0.7, 1.08, t)); }});
    if (!b.lod) petals(flesh, top, axis, 3, {.far = l * 0.62, .wide = R * 1.5, .cup = 0.95, .droop = -0.4, .turn = s.own[1] * 6, .tint = [](double t) { return tone(lerp(0.7, 1.1, t)); }, .give = g});
  }
  // little coiled leaves at the foot
  if (b.lod < 2) for (const Stalk& s : stalks(b, b.lod ? 4 : 6, b.size.crown * 0.55, 0.3, "leaves")) {
    List<P3> line = arc(s.at, s.yaw, {.long_ = h * 0.5}, 0.5, b.lod ? 1.7 : 3.4, b.lod ? 2 : 4);
    for (P3& q : line) q[1] = max(0, q[1]);
    List<double> wide = b.lod ? List<double>{0, h * 0.13, 0} : List<double>{h * 0.05, h * 0.11, h * 0.09, h * 0.05, 0};
    if (!b.lod) for (double& x : wide) x *= lerp(1, 1.4, b.c);
    ribbon(flesh, line, sideOf(s.yaw), {.wide = wide, .tint = [&](double t) { return mix(tone(0.6), rim, t); }, .give = give(p.bend * h, h, s.phase), .up = 0.4});
  }
}
}  // namespace

const List<Form>& FORMS() {
  static const List<Form> all{form("capstalk", capstalk, post(CAP, 0.9)), form("bulbtree", bulbtree, post(BULB, 0.92)), form("tendril", tendril, armed), form("spiretree", spiretree, post(SPIRE, 0.8)), form("crystaltree", crystaltree, post(CRYSTAL, 1)), form("pods", pods), form("coilfern", coilfern), form("glowcap", glowcap), form("glowbuds", glowbuds)};
  return all;
}

}  // namespace env::flora::ground::strange
