#include "crops.h"
#include "../../surface/index.h"

namespace env::flora::ground::crops {
namespace {
constexpr P3 UP{0, 1, 0};
constexpr auto straw = [](double t) { return tone(lerp(0.42, 1.08, t)); };

/** How dark a stand of it is, beside its picture. */
double corny(std::string_view leaf) { return leaf == "wheat" ? 0.76 : leaf == "rice" ? 0.8 : 1; }

/**
 * Corn: a stand of stalks with an ear to each. `nod` is how far an ear bows, `awn` how long its bristles are beside it, `loose`
 * an ear that is a spray of grains and not a spike.
 */
void corn(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.leaves(true);
  const P3 c = over(linear(p.ear), linear(*b.s.leaves[1]));
  const double ear = h * p.long_, fat = lerp(1, 2, b.c), foot = b.size.crown * 0.52;
  const int n = b.lod == 2 ? 3 : b.lod ? 8 : few(p.stems, 7, b.c);
  const bool loose = p.loose != 0;
  b.whole = "first";
  if (b.lod == 2 && b.pictured) {
    // (one card: a field has half as many of them from here on. Its ears are ripe before its leaves are)
    const Printed light = printed(b.s.leaf, b.look.surface == "ink");
    const double w = b.size.crown * p.sheaf, dark = corny(b.s.leaf);
    const P3 ripe = loose ? mix(tone(1), c, 0.6) : tone(1);
    const auto tint = [&](double t) {
      const P3 l = dim(light(t), dark);
      return t > 0.9 ? P3{l[0] * ripe[0], l[1] * ripe[1], l[2] * ripe[2]} : l;
    };
    return ribbon(b.card(), {{0, 0, 0}, {0, h * 0.5, 0}, {0, h, 0}}, sideOf(b.variant * 0.7), {.wide = {w, w, w}, .tint = tint, .give = give(p.bend * h, h, 0.3), .up = 0.85});
  }
  for (const Stalk& s : stalks(b, n, foot, 0.8)) {
    const Bending g = give(p.bend * h, h, s.phase);
    const double to = p.stoop * (0.6 + 0.8 * s.own[0]), end = to + p.nod * (0.6 + 0.8 * s.own[1]), k1 = 0.9 + 0.2 * s.own[2], neck = s.high - ear * max(0.12, cos((to + end) / 2));
    const int segs = p.stoop > 0.3 ? 2 : 1;
    const List<P3> line = arc(s.at, s.yaw, {.high = neck}, 0.02 + 0.08 * s.out, to, segs, 2.5);
    const double w = p.stem * fat, wide = ear * p.wide * fat * (b.lod ? 1.35 : 1);
    const P3 side = sideOf(s.yaw + s.own[1] - 0.5);
    ribbon(k, b.lod ? List<P3>{line[0], line[segs]} : line, side, {.wide = b.lod ? List<double>{w * (b.lod == 2 ? 14 : 3.2), 0} : segs == 1 ? List<double>{w * 1.3, w * 0.8} : List<double>{w * 1.4, w * 1.1, w * 0.8}, .tint = [&](double t) { return dim(straw(t * 0.9), k1); }, .give = g, .up = 0.6});
    const List<P3> spike = arc(line[segs], s.yaw, {.long_ = ear}, to, end, b.lod ? 2 : 3);
    const auto grain = [&](double t) { return dim(c, k1 * lerp(0.84, 1.12, t)); };
    if (b.lod) ribbon(k, spike, side, {.wide = {0, wide * (b.lod == 2 ? 3 : 1.5), 0}, .tint = grain, .give = g, .up = 0.55});
    else if (loose) for (int j = 0; j < 5; j++) {
      const P3 q = along(spike, j * 0.19).at;
      const double a = s.yaw + (j % 2 ? 0.8 : -0.8) * (1 - 0.15 * j);
      ribbon(k, arc(q, a, {.long_ = ear * (0.62 - 0.06 * j)}, end * 0.75, end + 0.5, 2), sideOf(a), {.wide = {0, wide, 0}, .tint = grain, .give = g, .flutter = 0.012, .up = 0.5});
    } else {
      for (const double turn : {0.0, 1.57}) ribbon(k, spike, sideOf(s.yaw + turn + s.own[1]), {.wide = {0, wide, wide * 0.82, 0}, .tint = [&](double t) { return dim(grain(t), turn != 0 ? 0.9 : 1.04); }, .give = g, .up = 0.45});
      // bristles stand out in a brush past the end of the ear
      if (p.awn != 0 && b.c < 0.7) for (int j = 0; j < 3; j++) {
        const Spot q = along(spike, 0.3 + 0.3 * j);
        const P3 out = unit(add(q.to, way(s.yaw + j * 2.1), 0.22));
        ribbon(k, {q.at, add(q.at, out, ear * p.awn)}, sideOf(s.yaw + j), {.wide = {wide * 0.4, 0}, .tint = [&](double) { return dim(c, 1.1); }, .give = g, .up = 0.6});
      }
    }
  }
  Rng r = b.dice("leaves");
  const int m = b.lod == 2 ? 1 : b.lod ? 5 : few(p.leaves, 7, b.c);
  for (int i = 0; i < m; i++) {
    const double a = i * 2.4 + r(), d = foot * sqrt(r()), w = h * p.leafwide * fat * std::array{1.0, 2.0, 3.4}[b.lod], k1 = 0.85 + 0.3 * r();
    const P3 at{cos(a) * d, h * p.sprout * r(), sin(a) * d};
    const double yaw = a + r(), l = h * p.leaf * lerp(0.75, 1.1, r()), to = p.arch * lerp(0.8, 1.15, r());
    ribbon(k, arc(at, yaw, {.long_ = l}, 0.12, to, 2), sideOf(a), {.wide = {0, w, 0}, .tint = [&](double t) { return dim(straw(0.25 + 0.7 * t), k1); }, .give = give(p.bend * h, h, r()), .flutter = 0.01, .up = 0.6});
  }
}

void maize(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.leaves();
  const P3 c = linear(*b.s.leaves[1]), tassel = over(linear(p.tassel), c), husk = over(linear(p.husk), c), silk = over(linear(p.silk), c);
  Rng r = b.dice("leaves");
  const Bending g = give(p.bend * h, h, r());
  const double turn = r() * TAU, w = p.stem * lerp(1, 1.7, b.c), top = h * 0.88;
  const List<P3> line{{0, 0, 0}, {0.01 * h, top * 0.5, 0}, {0, top, 0.01 * h}};
  b.whole = "first";
  if (b.lod) ribbon(k, {line[0], line[2]}, {1, 0, 0}, {.wide = {w * 3.4, w * 1.4}, .tint = [](double t) { return straw(0.3 + 0.6 * t); }, .give = g, .up = 0.4});
  else stem(k, line, {w, w * 0.85, w * 0.5}, 4, {.give = g, .tint = [](double t) { return straw(0.35 + 0.55 * t); }});
  // leaves stand in two ranks, up one side and up the other, and arch over
  const int n = b.lod == 2 ? 6 : b.lod ? 8 : few(p.leaves, 7, b.c), segs = b.lod == 2 ? 1 : b.lod ? 2 : 4;
  for (int i = 0; i < n; i++) {
    const double t = (i + 0.4) / n, a = turn + (i % 2) * (TAU / 2) + (r() - 0.5) * 0.8, l = h * p.leaf * (1 - 0.9 * (t - 0.45) * (t - 0.45)) * lerp(0.88, 1.06, r()), wide = h * p.leafwide * lerp(1, 1.45, b.c) * std::array{1.0, 1.35, 2.6}[b.lod], k1 = 0.86 + 0.26 * r();
    const P3 at = along(line, lerp(0.12, 0.93, t)).at;
    const double stand = lerp(0.42, 0.22, t);
    const List<P3> lie = b.lod == 2 ? List<P3>{at, add(add(at, way(a), l * 0.8), UP, l * 0.1)} : arc(at, a, {.long_ = l}, stand, lerp(2.7, 1.9, t) * lerp(0.9, 1.1, r()), segs, 0.9);
    ribbon(k, lie, sideOf(a), {.wide = b.lod == 2 ? List<double>{wide, 0} : b.lod ? List<double>{0, wide, 0} : List<double>{wide * 0.6, wide, wide * 0.95, wide * 0.6, 0}, .tint = [&](double v) { return dim(straw(0.45 + 0.55 * v), k1); }, .give = g, .flutter = 0.04, .fold = b.lod ? 0 : 0.3, .up = 0.35, .rib = 1.3});
  }
  if (b.lod < 2) for (int i = 0; i < (b.lod ? 1 : 2); i++) {
    const double a = turn + (i ? 0.4 : 3.5), l = h * 0.1 * lerp(1, 1.25, b.c), R = l * 0.24 * lerp(1, 1.3, b.c);
    const P3 at = add({0, h * (0.42 + 0.1 * i), 0}, way(a), w * 0.8), axis = way(a, 1.12);
    lathe(k, at, axis, b.lod ? List<V2>{{0, 0}, {R, l * 0.4}, {0, l}} : List<V2>{{R * 0.5, 0}, {R, l * 0.35}, {R * 0.7, l * 0.8}, {0, l}}, b.lod ? 3 : 5, {.give = g, .tint = [&](double t) { return dim(husk, 0.8 + 0.3 * t); }});
    if (!b.lod) petals(k, add(at, axis, l * 0.92), axis, 3, {.far = l * 0.4, .wide = l * 0.14, .cup = 0.8, .droop = 1.6, .tint = [&](double) { return silk; }, .give = g});
  }
  const int m = b.lod == 2 ? 2 : b.lod ? 3 : b.c > 0.5 ? 5 : 7;
  for (int i = 0; i < m; i++) {
    const double a = turn + i * 2.4, up = i ? 0.45 + 0.25 * r() : 0, l = i ? h * 0.13 : h - top;
    ribbon(k, arc(add(line[2], UP, i ? -0.01 * h * i : 0), a, {.long_ = l}, up * 0.6, up * 1.7, 2), sideOf(a), {.wide = {0, h * 0.011 * lerp(1, 2.2, b.c) * std::array{1.0, 2.0, 4.0}[b.lod], 0}, .tint = [&](double) { return tassel; }, .give = g, .flutter = 0.02, .up = 0.5});
  }
}

/** A head shut tight in the middle, and round it broad blue-green leaves that cup it, paler along their ribs. */
void cabbage(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown;
  Put& k = b.leaves();
  Rng r = b.dice("leaves");
  const P3 heart = over(linear(p.heart), linear(*b.s.leaves[1]));
  const Bending g = give(0, h, 0);
  const int n = b.lod == 2 ? 0 : b.lod ? 5 : few(p.leaves, 6, b.c);
  const double turn = r() * TAU, H = h * 0.94, w = R * 0.52;
  b.whole = "first";
  if (b.lod == 2) return lathe(k, {0, 0, 0}, UP, {{R * 0.8, h * 0.04}, {0, h * 0.98}}, 6, {.give = g, .tint = [&](double t) { return mix(tone(0.8), heart, t); }, .up = 0.3});
  lathe(k, {0, h * 0.08, 0}, UP, b.lod ? List<V2>{{w * 0.7, 0}, {w, H * 0.5}, {0, H * 0.98}} : List<V2>{{w * 0.55, 0}, {w, H * 0.35}, {w * 0.92, H * 0.66}, {w * 0.5, H * 0.92}, {0, H * 0.98}}, b.lod ? 5 : 8, {.give = g, .tint = [&](double t, double u) { return dim(heart, lerp(0.6, 1.1, t) * (b.lod ? 1 : toInt(round(u * 8)) % 2 ? 0.92 : 1.05)); }}, turn);
  for (int i = 0; i < n; i++) {
    const bool outer = i < n * 0.55 || b.lod > 0;
    const double a = turn + i * 2.4, l = R * (outer ? 1.02 : 0.8) * lerp(0.9, 1.05, r()), wide = l * (outer ? 1.05 : 1.15) * (b.lod ? 1.1 : 1), k1 = 0.88 + 0.24 * r();
    const P3 foot = add({0, h * 0.03, 0}, way(a), R * 0.1);
    if (b.lod) {
      ribbon(k, arc(foot, a, {.long_ = l}, 1.15, 0.75, 2), sideOf(a), {.wide = {0, wide, 0}, .tint = [&](double t) { return dim(tone(lerp(0.7, 1.1, t)), k1); }, .give = g, .up = 0.4});
      continue;
    }
    // three across and four along: a spoon with a wavy lip
    constexpr double across[] = {0.12, 0.42, 0.5, 0.3}, cups[] = {0, 0.1, 0.16, 0.05};
    const List<P3> line = arc(foot, a, {.long_ = l}, outer ? 1.25 : 0.75, outer ? 0.95 : 0.05, 3);
    const P3 side = sideOf(a);
    List<List<P3>> rows;
    for (int j = 0; j < 4; j++) {
      List<P3> row;
      for (const int s : {-1, 0, 1}) row.push_back(add(add(line[j], side, -s * wide * across[j]), UP, abs(s) * cups[j] * wide + (s && j > 1 ? (r() - 0.5) * 0.09 * wide : 0)));
      rows.push_back(row);
    }
    skin(k, rows, {.give = g, .tint = [&](double t, double u) { return dim(mix(tone(lerp(0.62, 1.08, t)), heart, u == 0.5 ? 0.75 - 0.4 * t : 0), k1); }, .open = true, .up = 0.25});
  }
}

/** A vine on its stake and two wires, trained out to both sides along x, so that one meets the next in its row. */
void vine(Bunch& b) {
  constexpr const char* WOOD = "#6a5644";
  const Numbers& p = b.p;
  const double h = b.size.height, W = b.size.crown;
  const Bending g = give(p.bend * h, h, 0.4), still = give(0, h, 0);
  Put& leaf = b.leaves();
  Rng r = b.dice("shoots");
  const double wire = h * 0.44, fat = lerp(1, 1.7, b.c);
  const P3 bark = linear(p.wood), stake = linear(p.stake);
  b.whole = "first", b.bare = WOOD;
  Put& far = b.lod == 2 && b.pictured ? b.card() : leaf;
  Put& wood = b.lod == 2 ? far : b.part("wood", {.color = WOOD, .kind = "matte", .surface = "bark"});
  const P3 under = linear(b.lod == 2 ? *b.s.leaves[1] : Str(WOOD));
  const auto own = [&](const P3& x) { return over(x, under); };
  const List<P3> trunk{{0.03 * h, 0, 0.02 * h}, {-0.02 * h, wire * 0.35, 0.05 * h}, {0.045 * h, wire * 0.7, 0.02 * h}, {0, wire, 0.03 * h}};
  const double w = p.stem * fat;
  if (b.lod) ribbon(wood, {trunk[0], {0, h * (b.lod == 2 ? 0.44 : 0.85), 0}}, {1, 0, 0}, {.wide = {w * 2.6, w * 2}, .tint = [&](double) { return own(bark); }, .give = still});
  else {
    stem(wood, trunk, {w * 1.4, w, w * 1.1, w * 0.8}, 5, {.give = still, .tint = [&](double t) { return dim(own(bark), lerp(0.7, 1.1, t)); }});
    stem(wood, {{0, 0, -0.03 * h}, {0, h * 0.97, -0.03 * h}}, {h * 0.017 * fat, h * 0.015 * fat}, 4, {.give = still, .tint = [&](double t) { return dim(own(stake), lerp(0.6, 1.05, t)); }});
    for (const int s : {-1, 1}) stem(wood, {trunk[3], {s * W * 0.32, wire * 1.06, 0.02 * h}, {s * W * 0.82, wire * 1.02, 0}}, {w * 0.75, w * 0.6, w * 0.3}, 4, {.give = still, .tint = [&](double) { return own(bark); }});
    if (b.c < 0.7) for (const double y : {wire, h * 0.78}) ribbon(wood, {{-W, y, -0.03 * h}, {W, y, -0.03 * h}}, UP, {.wide = {0.005, 0.005}, .tint = [&](double) { return own({0.12, 0.12, 0.12}); }, .give = still});
  }
  const auto mass = [&](double x) { return h * (1 - 0.1 * (x / W) * (x / W)); };
  if (b.lod == 2 && b.pictured) {
    // (its trunk lies at the plain spot of the leaves' picture)
    for (std::size_t i = 0; i < far.uv.size(); i++) far.uv[i] = surface::PLAIN[i % 2];
    // two shoots along the wires to either side, each as large as all that hangs there, leaning in over them like a roof
    for (const int x : {-1, 1}) for (const int z : {-1, 1}) ribbon(far, {{-x * W * 0.12, h * 0.68, z * 0.07 * h}, {x * W * 1.02, h * 0.7, z * 0.07 * h}}, unit({0, 1, -z * 0.35}), {.wide = {h * 0.62, h * 0.62}, .tint = [&](double t) { return tone(lerp(0.9, 1.2, t) * (x * z < 0 ? 0.92 : 1.04)); }, .give = g, .flutter = 0.03, .up = 0.35});
    return;
  }
  if (b.lod == 2) {
    // a low wall of leaves, ragged on top
    for (const int z : {-1, 1}) {
      List<P3> low, high;
      for (const int x : {-1, 0, 1}) low.push_back({x * z * W * 0.96, wire * 0.85, z * 0.11 * h}), high.push_back({x * z * W * 0.92, h * (x ? 0.9 : 1), z * 0.03 * h});
      skin(leaf, {low, high}, {.give = g, .tint = [](double t) { return tone(lerp(0.6, 1.15, t)); }, .open = true, .up = 0.3});
    }
    return;
  }
  if (!b.pictured) {
    // one loaf of leaves, lumpy, that joins the next along the row
    const double A = W * 1.02, B = h * 0.27, C = h * 0.2, y = h * 0.735;
    leaf.blob({0, y, 0}, b.look.facet || b.lod ? 1 : 2, [&](const P3& q) {
      const double x = abs(q[0]) / A, u = abs(q[1]) / B, v = abs(q[2]) / C;
      return min(1.04, 0.96 + 0.1 * sin(q[0] * 7.5 + 1 + b.variant) * cos(q[1] * 3 + q[2] * 2)) / pow(pow(x, 2.8) + pow(u, 2.8) + pow(v, 2.8), 1 / 2.8);
    }, [](const P3& q) { return tone(lerp(0.62, 1.14, clamp(0.5 + 0.5 * q[1] + 0.15 * q[2]))); }, [&](const P3& q) { return g(y + q[1] * B); });
  } else {
    const int n = b.lod ? 20 : few(p.leaves, 36, b.c);
    const double size = h * p.leaf * lerp(1, 1.4, b.c) * (b.lod ? 1.7 : 1.1);
    Put& sprays = b.card();
    for (int i = 0; i < n; i++) {
      const double x = lerp(-1, 1, (i + r()) / n) * (W - size * 0.45), up = sqrt(r()), y = lerp(wire * 0.92, mass(x) - size * 0.4, up);
      const int out = i % 2 ? 1 : -1;
      const double z = out * h * lerp(0.13, 0.035, up) * (0.5 + 0.7 * r()), a = out * (TAU / 4) + (r() - 0.5) * 1.9;
      const bool shoot = i % 3 == 0;
      const double tilt = shoot ? 0.1 + 0.4 * r() : 1.75 + 0.6 * r(), k1 = lerp(0.62, 1.12, up) * (0.85 + 0.3 * r()), s = size * lerp(0.8, 1.15, r());
      // most hang from the wires over one another like tiles, their faces to the light; every third is a shoot that stands
      const List<P3> line = arc({x, shoot ? min(y, h - s * 0.85) : min(h, y + s * 0.7), z}, a, {.long_ = s}, tilt, tilt + (shoot ? 0.5 : 0.95), 2);
      ribbon(sprays, line, sideOf(a), {.wide = {s, s, s}, .tint = [&](double t) { return dim(tone(lerp(1.05, 1.3, t)), k1); }, .give = g, .flutter = 0.03, .up = 0.35});
    }
  }
  if (!b.lod) {
    Put& grape = b.part("grapes", {.color = "#5b3a62", .turns = std::array<Opt<Str>, 4>{"#7f9a48", "#5b3a62", "#41224a", std::nullopt}, .kind = "matte"});
    const int m = few(p.bunches, 5, b.c);
    for (int i = 0; i < m; i++) {
      const double x = lerp(-0.78, 0.78, (i + 0.3 + 0.4 * r()) / m) * W, l = h * 0.105 * fat * lerp(0.85, 1.1, r()), R = l * 0.36;
      const int out = i % 2 ? 1 : -1;
      lathe(grape, {x, wire * 1.02 - l * 0.7, out * h * 0.1}, UP, {{0, 0}, {R * 0.62, l * 0.3}, {R, l * 0.68}, {0, l}}, 5, {.give = g, .tint = [](double t, double u) { return tone(lerp(0.75, 1.15, t) * (toInt(round(u * 5)) % 2 ? 0.88 : 1.08)); }}, i);
    }
  }
}
}  // namespace

const List<Form>& FORMS() {
  static const List<Form> all{form("corn", corn), form("maize", maize), form("cabbage", cabbage), form("vine", vine)};
  return all;
}

}  // namespace env::flora::ground::crops
