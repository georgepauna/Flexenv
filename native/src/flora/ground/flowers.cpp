#include "flowers.h"

namespace env::flora::ground::flowers {
namespace {
constexpr P3 UP{0, 1, 0};
/** How many of its stalks a clump is drawn with, and how much fatter each is for it. */
int count(const Bunch& b, double many, double least) { return b.lod == 2 ? static_cast<int>(min(3, many)) : b.lod == 1 ? min(6, few(many, least, b.c)) : few(many, least, b.c); }
double fat(const Bunch& b, double most = 1.9) { return lerp(1, most, b.c) * (b.lod == 2 ? 1.35 : 1); }
constexpr auto green = [](double t) { return tone(lerp(0.5, 1.12, t)); };
Bending windOf(const Bunch& b, double phase) { return give(b.p.bend * b.size.height, b.size.height, phase); }

/** A stalk, and what a flower on it needs to know: where its top is and which way that points. Too thin to be seen from far off. */
struct Top {
  List<P3> line;
  P3 at, to;
  Bending g;
};
/** `high`: how high it stands, which is less than its flower does. */
Top stalk(Bunch& b, const Stalk& s, double high, double r, double from, double to, int segs = 2, double ease = 1.5) {
  const Bending g = windOf(b, s.phase);
  const List<P3> line = arc(s.at, s.yaw, {.high = high}, from, to, segs, ease);
  Put& k = b.leaves();
  const double w = r * lerp(1, 2.6, b.c);
  const auto tint = [](double t) { return green(0.3 + 0.6 * t); };
  // (where there are many of them each is a gutter, seen from all sides like a pipe and half the triangles)
  if (!b.lod && b.p.stems > 2) {
    List<double> wide(line.size(), w * 2);
    wide[segs] = 0;
    ribbon(k, line, sideOf(s.yaw + s.own[0] * 3), {.wide = wide, .tint = tint, .give = g, .fold = 0.8, .up = 0.35});
  } else if (!b.lod) {
    List<double> radii;
    for (int i = 0; i < static_cast<int>(line.size()); i++) radii.push_back(w * (1 - 0.35 * (double(i) / segs)));
    stem(k, line, radii, 3, {.give = g, .tint = tint});
  } else if (b.lod == 1) ribbon(k, {line[0], line[segs]}, sideOf(s.yaw), {.wide = {w * 3, 0}, .tint = green, .give = g, .up = 0.5});
  return {line, line[segs], along(line, 1).to, g};
}
/** Leaves that rise from its foot: `long_` and `wide` in metres. */
void basal(Bunch& b, double many, double least, double long_, double wide, double from, double to, double foot, int segs = 2) {
  Put& k = b.leaves();
  const int n = b.lod == 2 ? 2 : b.lod ? min(5, few(many, least, b.c)) : few(many, least, b.c);
  Rng r = b.dice("basal");
  const double turn = r() * TAU;
  for (int i = 0; i < n; i++) {
    const double a = turn + i * 2.4 + (r() - 0.5) * 0.7, l = long_ * lerp(0.7, 1.08, r()), w = wide * std::array{1.0, 1.6, 2.4}[b.lod] * lerp(1, 1.5, b.c), d = foot * r();
    const int n1 = b.lod == 2 ? 1 : b.lod ? 2 : segs;
    const double sets = from * lerp(0.8, 1.2, r()), ends = to * lerp(0.85, 1.15, r());
    const List<P3> line = arc({cos(a) * d, 0, sin(a) * d}, a, {.long_ = l}, sets, ends, n1);
    const double k1 = 0.86 + 0.28 * r();
    List<double> wides;
    for (int j = 0; j < static_cast<int>(line.size()); j++) wides.push_back(j == n1 ? 0 : n1 == 1 ? w : w * std::array{b.lod ? 0 : 0.45, 1.0, 0.8}[j]);
    ribbon(k, line, sideOf(a), {.wide = wides, .tint = [&](double t) { return dim(green(0.15 + 0.85 * t), k1); }, .give = windOf(b, r()), .up = 0.6});
  }
}
/** A flower from farther off: a star of a few triangles, then a fleck that shows its face to who looks from the side. */
void star(Bunch& b, Put& k, const P3& at, const P3& axis, double r, const P3& inner, const P3& outer, const Bending& g, double cup = 0.3) {
  if (b.lod < 2) return petals(k, at, axis, 5, {.far = r, .wide = r * 1.18, .cup = cup, .end = "wedge", .tint = [&](double t) { return t != 0 ? outer : inner; }, .give = g});
  const P3 u = across(axis)[0], up = unit(add({0, 0.8, 0}, axis, 0.6)), low = add(at, up, -r * 1.4 * k.fat);
  ribbon(k, {{low[0], max(0, low[1]), low[2]}, add(at, up, -r * 0.6 * k.fat), add(at, up, r * 0.2 * k.fat)}, u, {.wide = {0, r * 2, 0}, .tint = [&](double) { return mix(inner, outer, 0.75); }, .give = g, .up = 0.5});
}
P3 facing(const Stalk& s, const P3& to, double nod) { return unit(add(to, way(s.yaw + (s.own[0] - 0.5) * 1.6), nod * (0.55 + 0.9 * s.own[1]))); }

/** Petals round a disc. */
void daisy(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 c = linear(p.head), disc = over(linear(p.disc), c);
  const double r = p.r * h * fat(b, p.fat);
  const int rays = max(5, few(p.petals, round(p.petals * 0.55), b.c));
  Rng roll = b.dice("petals");
  for (const Stalk& s : stalks(b, count(b, p.stems, p.least), b.size.crown * p.foot, 0.5)) {
    const Top t = stalk(b, s, s.high - r * (b.lod == 1 ? 0.55 : 0.12), p.stem, 0.03 + 0.15 * s.out, 0.1 + 0.5 * s.own[1]);
    const P3 axis = facing(s, t.to, p.nod), at = add(t.at, axis, -0.1 * r);
    const double k1 = 0.94 + 0.1 * s.own[2], size = r * (0.85 + 0.3 * s.own[0]), eye = size * p.eye;
    if (b.lod) {
      star(b, k, at, axis, size, disc, tone(k1), t.g, p.cup);
      continue;
    }
    petals(k, at, axis, rays, {.far = b.c > 0.5 ? size : size - eye * 0.6, .wide = ((TAU * size) / rays) * p.broad, .cup = p.cup + 0.25 * (s.own[2] - 0.5), .droop = p.droop, .from = b.c > 0.5 ? 0 : eye * 0.6, .turn = s.own[0] * 6, .broadest = p.broadest, .tint = [&](double u) { return tone(k1 * lerp(0.82, 1.04, u)); }, .give = t.g, .loose = p.loose != 0 ? &roll : nullptr});
    dome(k, add(at, axis, size * 0.02), axis, eye, eye * 0.55, b.c > 0.5 ? 5 : 6, 1, {.give = t.g, .tint = [&](double u) { return dim(disc, 0.72 + 0.4 * u); }});
  }
  basal(b, p.leaves, 4, h * p.leaf, h * p.leafwide, 0.5, 1.5, b.size.crown * 0.5);
}

/** A bowl of broad petals that overlap: its rim goes up and down between them. */
void cup(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 c = linear(p.head), eye = over(linear(p.eye), c), seed = over(linear(p.seed), c);
  const double r = p.r * h * fat(b, p.fat);
  const int sides = toInt(p.lobes) * (b.c < 0.7 && p.stems > 7 ? 1 : 2);
  for (const Stalk& s : stalks(b, count(b, p.stems, p.least), b.size.crown * p.foot, 0.5)) {
    const double size = r * (0.82 + 0.34 * s.own[0]);
    const Top t = stalk(b, s, s.high - size * (b.lod ? 0.6 : 0.95) * p.deep, p.stem, 0.03 + 0.12 * s.out, 0.1 + 0.55 * s.own[1]);
    const P3 axis = facing(s, t.to, p.nod);
    const double k1 = 0.9 + 0.18 * s.own[2], open = lerp(0.8, 1.15, s.own[1]);
    if (b.lod) star(b, k, add(t.at, axis, -0.1 * r), axis, size * 1.05, mix(eye, tone(1), 0.35), tone(k1), t.g, 0.62);
    // one in a few is a bud yet
    else if (p.bud != 0 && s.out > 0 && s.own[2] > 0.8) dome(b.leaves(), add(t.at, axis, -size * 0.3), axis, size * 0.36, size * 0.95, 4, 2, {.give = t.g, .tint = [](double) { return tone(0.95); }});
    else {
      const double turn = s.own[0] * 6;
      List<P3> rim = ring(add(t.at, axis, size * 0.85 * p.deep), axis, [&](double a) { return size * open * lerp(1 - p.cut, 1.06, 0.5 + 0.5 * cos((a - turn) * p.lobes)); }, sides, turn);
      if (sides > p.lobes) for (int j = 0; j < sides; j++) rim[j] = add(rim[j], axis, (j % 2 ? -0.2 : 0.06) * size * p.deep);
      skin(k, {ring(t.at, axis, 0, sides), ring(add(t.at, axis, size * 0.28 * p.deep), axis, size * 0.68 * open, sides, turn), rim}, {.give = t.g, .tint = [&](double u, double v) { return u < 0.1 ? eye : dim(tone(k1), lerp(0.66, 1.08, u) * (0.94 + 0.1 * cos(v * TAU * p.lobes))); }, .up = 0.45});
      dome(k, t.at, axis, size * p.knob, size * 0.42 * p.deep, 4, 1, {.give = t.g, .tint = [&](double) { return seed; }});
    }
  }
  basal(b, p.leaves, 4, h * p.leaf, h * p.leafwide, 0.35, 1.35, b.size.crown * p.foot);
}

/**
 * Spires. `kind`: 1 long bells hanging open, 2 open flowers of four petals, 3 pea flowers in whorls, 4 little bells that hang from
 * one side of a bowed stalk. They open from the foot up: what is at the top is smaller, closed and of the colour `tip`.
 */
void spire(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 c = linear(p.head), tip = over(linear(p.tip), c), inside = over(linear(p.inside), c);
  const int n = count(b, p.stems, p.least), kind = toInt(p.kind);
  const bool hung = kind == 4;
  int i = -1;
  for (const Stalk& s : stalks(b, n, b.size.crown * p.foot, p.low)) {
    i++;
    const Top t = stalk(b, s, s.high, p.stem, 0.02 + 0.1 * s.out, p.bow + 0.14 * s.own[1], hung ? 4 : 2, hung ? 2.4 : 1.4);
    const Bending& g = t.g;
    const double size = p.r * h * fat(b, p.fat) * (0.75 + 0.25 * (s.high / h));
    if (b.lod) {
      const Spot mid = along(t.line, lerp(p.from, 1, 0.3)), high = along(t.line, lerp(p.from, 1, 0.75));
      const P3 low = along(t.line, p.from).at;
      // (leaves all the way up it are a plume)
      if (b.lod == 2 && p.blades != 0 && i < 2) ribbon(b.leaves(), {t.line[0], low}, sideOf(s.yaw + i), {.wide = {h * p.leaf, 0}, .tint = [](double) { return green(0.6); }, .give = g, .up = 0.5});
      if (b.lod == 2 || hung) ribbon(k, {low, mid.at, t.at}, sideOf(s.yaw + s.own[0]), {.wide = {0, size * 2.2, 0}, .tint = [&](double u) { return mix(tone(1), tip, u * 0.6); }, .give = g, .up = 0.5});
      else skin(k, {ring(low, mid.to, 0, 3), ring(mid.at, mid.to, size * 1.25 * k.fat, 3), ring(high.at, high.to, size * 0.75 * k.fat, 3), ring(t.at, high.to, 0, 3)}, {.give = g, .tint = [&](double u) { return mix(tone(0.85 + 0.2 * u), tip, u * u * 0.7); }, .up = 0.35});
      continue;
    }
    const int many = static_cast<int>(round((few(p.bells, round(p.bells * p.keep), b.c) * s.high) / h));
    for (int j = 0; j < many; j++) {
      const double f = double(j) / many, young = clamp((f - 0.45) / 0.55), one = size * lerp(1.08, kind == 3 ? 0.36 : 0.5, f);
      const Spot q = along(t.line, lerp(p.from, 0.985, (j + 0.3) / many));
      const P3 tint = mix(tone(0.92 + 0.16 * mod(j * 0.37, 1)), tip, young);
      if (kind == 1) {
        const double a = s.yaw + (mod(j * 0.618, 1) - 0.5) * TAU * 0.8;
        const P3 axis = way(a, lerp(-0.62, 0.35, young)), root = add(q.at, axis, one * 0.1);
        if (f > 0.45) dome(k, root, axis, one * lerp(0.6, 0.42, young), one * 1.2, 4, 1, {.give = g, .tint = [&](double) { return tint; }});
        else lathe(k, root, axis, {{0, 0}, {one * 0.45, one * 0.5}, {one * 0.66, one * 1.65}}, 4, {.give = g, .tint = [&](double v) { return mix(dim(tint, 0.82), mix(tint, inside, 0.45), v); }});
      } else if (kind == 2) {
        const double a = j * 2.4 + s.phase * 6;
        const P3 axis = way(a, lerp(0.1, 0.8, young));
        if (young > 0.5) petals(k, q.at, axis, 2, {.far = one * 1.5, .wide = one * 0.6, .cup = 1.1, .end = "wedge", .tint = [&](double) { return tip; }, .give = g});
        else petals(k, add(q.at, axis, one * 0.8), axis, 4, {.far = one, .wide = one * 1.05, .cup = 0.35, .turn = 0.4 + j, .end = "wedge", .tint = [&](double v) { return v != 0 ? tint : inside; }, .give = g});
      } else if (kind == 3) petals(k, add(q.at, q.to, -0.3 * one), q.to, 6, {.far = one * 1.2, .wide = one * 0.95, .cup = lerp(0.75, 1.2, young), .turn = j * 0.5, .end = "wedge", .tint = [&](double v) { return mix(dim(tint, 0.72), mix(tint, inside, 0.4 * (1 - young)), v); }, .give = g});
      else {
        const double a = s.yaw + (j % 2 ? 0.8 : -0.8) * lerp(1, 0.4, f);
        const P3 hook = add(add(q.at, way(a), one * 0.55), UP, -0.1 * one);
        lathe(k, hook, way(a, -1.2), j < 2 || b.c > 0.7 ? List<V2>{{0, 0}, {one * 0.4, one * 0.4}, {one * 0.62, one * 1.5}} : List<V2>{{0, 0}, {one * 0.62, one * 1.5}}, 4, {.give = g, .tint = [&](double v) { return mix(dim(tint, 0.85), mix(tint, inside, 0.5), v); }});
      }
    }
    if (p.blades != 0) for (int j = 0, m = b.lod ? 4 : few(p.blades, round(p.blades * 0.55), b.c); j < m; j++) {
      const P3 q = along(t.line, lerp(0.1, p.from + 0.05, (j + 0.5) / m)).at;
      const double a = j * 2.4 + s.phase * 6, l = h * p.leaf * lerp(1.05, 0.6, double(j) / m);
      ribbon(b.leaves(), arc(q, a, {.long_ = l}, 0.7, 1.7, 2), sideOf(a), {.wide = {0, h * p.leafwide * lerp(1, 1.6, b.c), 0}, .tint = [](double v) { return green(0.4 + 0.6 * v); }, .give = g, .flutter = 0.01, .up = 0.5});
    }
  }
  if (p.palm != 0 && b.lod < 2) {
    // leaves like a hand, each on a stalk of its own
    Rng r = b.dice("palms");
    constexpr int m = 3;
    for (int i = 0; i < m; i++) {
      const double a = r() * 0.8 + (double(i) / m) * TAU, l = h * lerp(0.24, 0.42, r());
      const List<P3> line = arc({0, 0, 0}, a, {.long_ = l}, 0.35, 0.95, b.lod ? 1 : 2);
      const Bending g = windOf(b, r());
      const double k1 = 0.9 + 0.2 * r();
      List<double> wide;
      for (std::size_t j = 0; j < line.size(); j++) wide.push_back((j ? 0.4 : 1) * p.stem * 1.6);
      ribbon(b.leaves(), line, sideOf(a), {.wide = wide, .tint = [](double) { return tone(0.7); }, .give = g});
      petals(b.leaves(), line.back(), unit(add(UP, way(a), 0.35)), b.lod ? 4 : b.c > 0.5 ? 5 : 6, {.far = h * p.leaf, .wide = h * p.leafwide * lerp(1, 1.4, b.c) * (b.lod ? 2 : 1), .cup = 0.3, .droop = 0.5, .end = b.lod ? "wedge" : "point", .tint = [&](double v) { return dim(green(0.35 + 0.65 * v), k1); }, .give = g});
    }
  } else if (p.blades == 0) basal(b, p.leaves, 4, h * p.leaf, h * p.leafwide, kind == 1 ? 0.8 : 0.3, kind == 1 ? 1.75 : 1.5, b.size.crown * p.foot * 0.8);
}

/** Flat heads of a hundred little flowers, each held up by ribs like an umbrella's. */
void umbel(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 eye = over(linear(p.eye), linear(p.head));
  const double r = p.r * h * fat(b, p.fat);
  for (const Stalk& s : stalks(b, count(b, p.stems, p.least), b.size.crown * 0.5, 0.62)) {
    const Top t = stalk(b, s, s.high * (b.lod ? 0.98 : 0.86), p.stem, 0.03 + 0.12 * s.out, 0.08 + 0.25 * s.own[1]);
    const P3 axis = unit(add(t.to, UP, 2));
    const double size = r * lerp(0.7, 1.05, s.own[0]), rise = h * 0.12, k1 = 0.93 + 0.12 * s.own[2];
    if (b.lod == 2) star(b, k, t.at, axis, size, eye, tone(k1), t.g);
    else if (b.lod) dome(k, add(t.at, axis, -0.16 * size), axis, size, size * 0.3, 5, 1, {.give = t.g, .tint = [&](double u) { return mix(tone(k1 * 0.85), eye, u * 0.25); }, .up = 0.5});
    else for (int j = 0; j < 6; j++) {
      const double a = (j * TAU) / 5 + s.phase * 6, d = j ? size * 0.68 : 0, part = size * (j ? 0.43 : 0.46) * lerp(1, 1.12, b.c);
      const P3 top = add(add(t.at, axis, rise * (s.high / h) * (j ? 0.93 : 1) - 0.1 * d), way(a), d);
      ribbon(b.leaves(), {t.at, top}, sideOf(a), {.wide = {p.stem * 1.2, p.stem * 0.8}, .tint = [](double) { return tone(0.95); }, .give = t.g, .up = 0.4});
      dome(k, add(top, axis, -0.1 * part), axis, part, part * 0.42, 5, 1, {.give = t.g, .tint = [&](double u) { return mix(tone(k1 * (0.78 + 0.05 * (j % 3))), eye, u * 0.3); }, .up = 0.4});
    }
    if (!b.lod) for (int j = 0; j < 4; j++) {
      const P3 q = along(t.line, 0.2 + 0.18 * j).at;
      const double a = j * 2.4 + s.phase * 9;
      ribbon(b.leaves(), arc(q, a, {.long_ = h * p.leaf * (1 - 0.15 * j)}, 0.6, 1.6, 2), sideOf(a), {.wide = {0, h * p.leafwide * lerp(1, 1.5, b.c), 0}, .tint = [](double v) { return green(0.4 + 0.5 * v); }, .give = t.g, .up = 0.5});
    }
  }
  basal(b, p.leaves, 3, h * p.leaf * 1.5, h * p.leafwide * 1.2, 0.5, 1.4, b.size.crown * 0.3);
}

void clover(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 pale = over(linear(p.eye), linear(p.head));
  const double r = p.r * h * fat(b, 1.6), leaf = h * p.leaf * lerp(1, 1.5, b.c) * std::array{1.0, 1.25, 2.0}[b.lod];
  const int n = b.lod == 2 ? 2 : b.lod ? 6 : few(p.leaves, 7, b.c);
  for (const Stalk& s : stalks(b, n, b.size.crown * 0.8, 0.55, "leaves")) {
    const Bending g = windOf(b, s.phase);
    const List<P3> line = arc(s.at, s.yaw, {.high = s.high * 0.72}, 0.1, 0.5, 1);
    const P3 axis = unit(add(UP, way(s.yaw), 0.3 + 0.3 * s.own[0]));
    const double k1 = 0.85 + 0.3 * s.own[1];
    if (b.lod == 2) {
      ribbon(b.leaves(), arc(s.at, s.yaw, {.high = s.high * 0.8}, 0.1, 0.8, 2), sideOf(s.yaw), {.wide = {0, leaf * 1.7, 0}, .tint = green, .give = g, .up = 0.6});
      continue;
    }
    if (!b.lod) ribbon(b.leaves(), line, sideOf(s.yaw), {.wide = {0.003 * lerp(1, 2, b.c), 0}, .tint = [](double) { return tone(0.7); }, .give = g});
    // three round leaflets with a pale mark across each
    petals(b.leaves(), line[1], axis, 3, {.far = leaf, .wide = leaf * 1.02, .cup = 0.12, .turn = s.phase * 6, .end = b.lod ? "wedge" : "blunt", .tint = [&](double t) { return dim({1, 1.02, 0.95}, k1 * (t == 0 ? 0.7 : t < 1 ? 1.22 : 0.92)); }, .give = g});
  }
  for (const Stalk& s : stalks(b, b.lod == 2 ? 2 : few(p.stems, p.least, b.c), b.size.crown * 0.65, 0.75)) {
    const Top t = stalk(b, s, s.high, p.stem, 0.05, 0.3, 1);
    const double size = r * (0.85 + 0.3 * s.own[0]);
    const P3 at = add(t.at, UP, b.lod == 2 ? -0.2 * size : -0.9 * size);
    if (b.lod == 2) star(b, k, at, t.to, size * 1.1, tone(1), pale, t.g);
    else lathe(k, add(at, t.to, -size * 0.8), t.to, b.lod ? List<V2>{{size * 0.9, size * 0.7}, {0, size * 1.75}} : List<V2>{{0, 0}, {size * 0.95, size * 0.45}, {size * 0.8, size * 1.25}, {0, size * 1.75}}, b.lod ? 4 : 5, {.give = t.g, .tint = [&](double u) { return mix(dim(pale, 0.85), tone(1.02), u); }, .up = 0.2});
  }
}

/** A low cushion of fat little leaves, all but hidden for a week or two after rain. */
void cushion(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 c = linear(p.head), disc = over(linear(p.disc), c), other = over(linear(p.other), c);
  const double r = p.r * h * fat(b, 1.5), R = b.size.crown;
  for (const Stalk& s : stalks(b, b.lod == 2 ? 3 : b.lod ? 7 : few(p.stems, p.least, b.c), R * 0.86, 0.5)) {
    const double d = sqrt(s.at[0] * s.at[0] + s.at[2] * s.at[2]) / R, size = r * lerp(0.8, 1.15, s.own[2]);
    const P3 at{s.at[0], h * (0.95 - 0.62 * d * d) * (0.9 + 0.1 * s.own[1]), s.at[2]}, axis = unit(add(UP, way(s.yaw), 0.75 * d)), tint = mix(tone(1), other, s.own[0] > 0.7 ? 1 : 0.25 * s.own[0]);
    const Bending g = windOf(b, s.phase);
    if (b.lod) { star(b, k, at, axis, size, mix(tint, disc, 0.45), tint, g); continue; }
    petals(k, at, axis, b.c > 0.5 ? 5 : 7, {.far = size, .wide = size * (b.c > 0.5 ? 0.85 : 0.62), .cup = 0.42, .droop = 0.3, .turn = s.own[1] * 6, .tint = [&](double t) { return dim(tint, lerp(0.62, 1.05, t)); }, .give = g});
    dome(k, add(at, axis, size * 0.08), axis, size * lerp(0.26, 0.36, b.c), size * 0.16, b.c > 0.5 ? 5 : 4, 1, {.give = g, .tint = [&](double) { return disc; }});
  }
  basal(b, p.leaves, 10, h * p.leaf, h * p.leafwide, 0.25, 1, R * 0.85);
}

void sunflower(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 c = linear(p.head), disc = over(linear(p.disc), c);
  const double r = p.r * h * fat(b, 1.35);
  const Stalk s = stalks(b, 1, 0, 1)[0];
  const Bending g = windOf(b, s.phase);
  Rng roll = b.dice("leaves");
  // it stands as high as the top of its flower, whose face hangs a little and looks south
  constexpr double nod = 0.12;
  const P3 axis = way(TAU / 4 + (s.own[0] - 0.5) * 0.7, nod), at{0, h - r * 0.98, 0}, neck = add(at, axis, -0.16 * r);
  const List<P3> line{{0, 0, -0.02 * h}, {0, h * 0.4, -0.03 * h}, {0, h * 0.75, -0.045 * h}, {neck[0] * 0.6, neck[1] - 0.02 * h, neck[2] - 0.12 * r}, neck};
  const double w = p.stem * lerp(1, 1.7, b.c);
  if (!b.lod) stem(b.leaves(), line, {w, w * 0.9, w * 0.75, w * 0.7, w * 0.8}, 4, {.give = g, .tint = [](double t) { return green(0.25 + 0.6 * t); }});
  else ribbon(b.leaves(), {line[0], neck}, {1, 0, 0}, {.wide = {w * 3, b.lod == 2 ? 0 : w * 1.6}, .tint = green, .give = g, .up = 0.3});
  const int many = b.lod == 2 ? 2 : b.lod ? 6 : few(p.leaves, 6, b.c);
  for (int i = 0; i < many; i++) {
    const double t = lerp(0.14, 0.74, (i + 0.5) / many), a = i * 2.4 + roll() * 0.5, l = h * p.leaf * lerp(1.1, 0.75, t) * lerp(0.9, 1.1, roll());
    const List<P3> lie = arc(add(along(line, t).at, way(a), w), a, {.long_ = l}, 0.7, 2.6, b.lod ? 2 : 3);
    const double k1 = 0.85 + 0.3 * roll();
    ribbon(b.leaves(), b.lod == 2 ? List<P3>{lie[0], lie[2]} : lie, sideOf(a), {.wide = b.lod == 2 ? List<double>{l * 0.7, 0} : b.lod ? List<double>{0, l * 0.72, 0} : List<double>{l * 0.16, l * 0.95, l * 0.66, 0}, .tint = [&](double v) { return dim(green(0.45 + 0.5 * v), k1); }, .give = g, .flutter = 0.03, .fold = b.lod ? 0 : 0.2, .up = 0.35, .rib = 1.25});
  }
  const double eye = r * p.eye;
  const int rays = few(p.petals, 11, b.c);
  if (b.lod == 2) return petals(k, at, axis, 4, {.far = r * 1.15, .wide = r * 1.63, .cup = 0.1, .turn = 0.4, .end = "wedge", .tint = [&](double t) { return t != 0 ? tone(1) : disc; }, .give = g});
  if (!b.lod) petals(b.leaves(), add(at, axis, -0.06 * r), axis, 7, {.far = r * 0.72, .wide = r * 0.62, .cup = -0.15, .end = "wedge", .tint = [](double) { return tone(0.8); }, .give = g});
  petals(k, at, axis, b.lod ? 8 : rays, {.far = r - eye * 0.7, .wide = b.lod ? r * 0.8 : ((TAU * r) / rays) * 0.95, .cup = 0.22, .droop = 0.2, .from = b.lod ? 0 : eye * 0.7, .end = b.lod ? "wedge" : "point", .tint = [](double t, int i) { return tone(lerp(0.72, 1.02, t) * (i % 2 ? 1 : 0.9)); }, .give = g});
  if (!b.lod) petals(k, add(at, axis, 0.03 * r), axis, static_cast<int>(round(rays * 0.7)), {.far = r * 0.86 - eye * 0.7, .wide = ((TAU * r) / rays) * 1.05, .cup = 0.42, .droop = 0.2, .from = eye * 0.7, .turn = 0.2, .tint = [](double t) { return tone(lerp(0.7, 1.06, t)); }, .give = g});
  dome(k, add(at, axis, 0.03 * r), axis, eye, eye * 0.25, b.lod ? 6 : 9, b.lod ? 1 : 2, {.give = g, .tint = [&](double t) { return dim(disc, t < 0.2 ? 1.5 : t < 0.8 ? 0.85 : 1.2); }});
}

/** White wool on a wire. */
void cotton(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.heads(p.head);
  const P3 shade = over(linear(p.eye), linear(p.head));
  const double r = p.r * h * fat(b, 1.6);
  for (const Stalk& s : stalks(b, count(b, p.stems, p.least), b.size.crown * 0.6, 0.6)) {
    const Top t = stalk(b, s, s.high, p.stem, 0.03 + 0.1 * s.out, 0.5 + 0.5 * s.own[1], 2, 2.4);
    const double size = r * (0.8 + 0.4 * s.own[0]);
    // a tuft hangs from the tip and is blown out to one side
    const P3 down = unit(add({0, -1, 0}, way(s.yaw), 0.35 + 0.3 * s.own[2])), top = add(t.at, down, -0.2 * size);
    if (b.lod == 2) star(b, k, add(top, down, size * 0.8), UP, size, tone(1), tone(1), t.g);
    else {
      lathe(k, add(top, down, size * 1.6), dim(down, -1), b.lod ? List<V2>{{size * 0.7, size * 0.4}, {0, size * 1.6}} : List<V2>{{0, 0}, {size * 0.62, size * 0.65}, {0, size * 1.6}}, b.lod ? 3 : 4, {.give = t.g, .flutter = 0.015, .tint = [&](double u) { return mix(tone(1.03), shade, u * u * 0.8); }, .up = 0.55});
      if (!b.lod && b.c < 0.7) {
        Rng wool = b.dice("wool" + text(s.phase));
        petals(k, top, down, 8, {.far = size * 2.2, .wide = size * 0.55, .cup = 1.02, .droop = -0.15, .turn = s.phase * 6, .tint = [&](double u) { return mix(shade, tone(1.08), u); }, .give = t.g, .up = 0.7, .loose = &wool});
      }
    }
  }
  basal(b, p.leaves, 5, h * p.leaf, h * p.leafwide, 0.1, 0.9, b.size.crown * 0.5);
}

/** Caps on stalks: all its colours are its own and none is the leaves'. */
void mushroom(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Paint body{.color = "#ffffff", .kind = "matte"};
  if (p.blooms != 0) body.turns = {"#ffffff", "#ffffff", "#ffffff", std::nullopt};
  Put& k = b.part("body", body);
  const P3 cap = linear(p.cap), gill = linear(p.gill), stipe = linear(p.stipe), brim = linear(p.brim), wart = linear(p.wart);
  const bool warts = p.warts != 0, round_ = b.c > 0.5;
  int i = -1;
  for (const Stalk& s : stalks(b, b.lod == 2 ? static_cast<int>(min(2, p.stems)) : b.lod ? static_cast<int>(min(3, p.stems)) : few(p.stems, p.least, b.c), b.size.crown * p.foot, p.low)) {
    i++;
    const bool near = !b.lod && i == 0 && p.warts > 0;
    const int sides = b.lod == 2 ? 3 : near ? 10 : b.lod && !warts ? 4 : warts || i < 2 ? (round_ && !b.lod ? 7 : 6) : 5;
    const double tall = s.high, R = p.r * h * (tall / h) * lerp(1, p.fat, b.c) * lerp(0.85, 1.12, s.own[0]), H = R * p.round * lerp(0.9, 1.15, s.own[1]), lean = i ? 0.22 * s.own[2] : 0.05;
    const Bending g = windOf(b, s.phase);
    const List<P3> line = arc(s.at, s.yaw, {.high = tall - H * 0.85}, lean, 0, b.lod ? 1 : 2);
    const P3 &top = line.back(), axis = unit(add(UP, way(s.yaw), 0.05 + 0.25 * lean));
    const double w = p.stem * h * (tall / h) * lerp(1, 1.7, b.c), k1 = 0.88 + 0.24 * s.own[0];
    if (b.lod == 2) {
      if (!i) ribbon(k, {line[0], top}, {1, 0, 0}, {.wide = {w * 2.4, w * 2}, .tint = [&](double) { return stipe; }, .give = g, .up = 0.4});
      lathe(k, top, axis, {{R, 0}, {0, H * 0.85}}, sides, {.give = g, .tint = [&](double) { return mix(cap, wart, warts ? 0.12 : 0); }});
      continue;
    }
    stem(k, line, b.lod ? List<double>{w * 1.2, w} : List<double>{w * (warts ? 1.5 : 1.15), w, w * 0.85}, near ? 5 : round_ && !b.lod ? 4 : 3, {.give = g, .tint = [&](double t) { return dim(stipe, lerp(0.55, 1, t)); }});
    // from the gills out to the brim and over it to the crown
    List<V2> profile;
    List<P3> colors;
    const auto row = [&](double r, double y, const P3& color) { profile.push_back({r, y}), colors.push_back(color); };
    if (!b.lod) row(w * 0.8, H * 0.1, dim(gill, 0.6));
    row(R * 0.97, -H * 0.05, gill);
    if (!b.lod) row(R, H * 0.05, brim);
    if (near) row(R * 0.82, H * 0.5, cap);
    row(R * (near ? 0.48 : 0.7), H * (near ? 0.76 : 0.6), cap);
    row(0, H * 0.85, cap);
    lathe(k, top, axis, profile, sides, {.give = g, .tint = [&](double t) { return dim(b.lod && t == 0 ? brim : colors[static_cast<std::size_t>(round(t * double(profile.size() - 1)))], k1); }});
    if (p.skirt != 0 && near) lathe(k, line[1], axis, {{w * 2.1, -0.05 * h}, {w * 0.95, 0.06 * h}}, 6, {.give = g, .tint = [&](double t) { return dim(wart, 0.72 + 0.25 * t); }});
    if (warts) for (int j = 0, m = near ? few(11, 7, b.c) : b.lod ? 2 : 5; j < m; j++) {
      const double f = 0.2 + 1.05 * sqrt((j + 0.4) / m), a = j * 2.4 + s.phase * 6, size = R * lerp(0.2, 0.12, double(j) / m) * lerp(1, 1.25, b.c);
      const P3 n = unit(add(dim(axis, cos(f) * R), way(a), sin(f) * H)), at = add(add(top, axis, H * 0.85 * cos(f) - 0.02 * R), way(a), R * sin(f));
      dome(k, at, n, size, size * 0.4, near ? 5 : 3, 1, {.give = g, .tint = [&](double t) { return dim(wart, 0.85 + 0.15 * t); }});
    }
  }
}

/** Little upright shoots shingled with scales: what woods were made of before there were woods, small now. */
void clubmoss(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height;
  Put& k = b.leaves();
  const P3 cone = over(linear(p.head), linear(*b.s.leaves[1]));
  b.whole = "first";
  for (const Stalk& s : stalks(b, b.lod == 2 ? 3 : b.lod ? 6 : few(p.stems, p.least, b.c), b.size.crown * 0.72, 0.5)) {
    const Bending g = windOf(b, s.phase);
    const List<P3> line = arc(s.at, s.yaw, {.high = s.high}, 0.5 * s.out + 0.05, 0.1, 3, 0.7);
    const double w = h * p.r * lerp(1, 1.7, b.c);
    const bool club = s.own[0] > 0.35;
    const auto tint = [&](double t) { return club && t > 0.72 ? cone : green(0.2 + 0.7 * t); };
    if (b.lod) {
      ribbon(k, {line[0], line[1], line[3]}, sideOf(s.yaw), {.wide = {0, w * 2.6, 0}, .tint = tint, .give = g, .up = 0.5});
      continue;
    }
    stem(k, {line[0], line[2], line[3]}, {w * 0.4, w * 0.45, 0}, 3, {.give = g, .tint = tint});
    for (int j = 0, m = b.c > 0.5 ? 3 : 4; j < m; j++) {
      const double t = (j + 0.6) / m;
      const Spot q = along(line, t * 0.96);
      petals(k, q.at, q.to, b.c > 0.5 ? 4 : 5, {.far = w * lerp(1.9, club && t > 0.7 ? 0.9 : 1.4, t), .wide = w * 1.1, .cup = 0.8, .turn = j * 0.7, .end = "spike", .tint = [&](double v) { return dim(tint(t), 0.65 + 0.5 * v); }, .give = g});
    }
  }
}

/** It floats: y = 0 is the face of the water (`p.floats`). */
void lilypad(Bunch& b) {
  const Numbers& p = b.p;
  const double h = b.size.height, R = b.size.crown;
  Put& k = b.leaves();
  const P3 c = linear(p.head), disc = over(linear(p.disc), c), eye = over(linear(p.eye), c), warm = over(linear(p.under), linear(*b.s.leaves[1]));
  const int n = b.lod == 2 ? 2 : b.lod ? 4 : few(p.pads, 4, b.c);
  Rng r = b.dice("pads");
  const double turn = r() * TAU;
  for (int i = 0; i < n; i++) {
    const double a = turn + i * 2.4 + 0.3 * r(), size = R * lerp(0.46, 0.27, i / p.pads) * lerp(0.9, 1.1, r()) * lerp(1, 1.12, b.c), d = i ? min(R - size, R * (0.42 + 0.3 * sqrt(i / p.pads))) : R * 0.25;
    const P3 at{cos(a) * d, 0.004 + 0.003 * i, sin(a) * d};
    const double open = a + r() * TAU, k1 = 0.86 + 0.28 * r(), old = r();
    const Bending g = windOf(b, r());
    if (b.lod == 2) {
      ribbon(k, {add(at, way(open), -size), at, add(at, way(open), size)}, sideOf(open), {.wide = {0, size * 2, 0}, .tint = [&](double) { return tone(k1); }, .give = g});
      continue;
    }
    // a disc with a wedge cut out of it up to its stalk, its rim turned up a little
    const int m = b.lod ? 6 : 9;
    constexpr double cut = 0.22;
    const auto rowAt = [&](double f, double y) {
      List<P3> row;
      for (int j = m; j >= 0; j--) {
        const double e = open + cut + (double(j) / m) * (TAU - 2 * cut);
        row.push_back(add(add(at, way(e), size * f * (1 + 0.03 * cos(e * 5 + old * 6))), UP, y));
      }
      return row;
    };
    List<List<P3>> rows{List<P3>(static_cast<std::size_t>(m) + 1, at)};
    if (b.lod) rows.push_back(rowAt(1, 0));
    else rows.push_back(rowAt(0.86, 0)), rows.push_back(rowAt(1, size * p.rim));
    skin(k, rows, {.give = g, .tint = [&](double t, double u) { return mix(dim({1, 1.02, 0.96}, k1 * (t < 0.1 ? 1.25 : toInt(round(u * m)) % 2 ? 0.92 : 1.06)), warm, t > 0.9 ? 0.45 * old + 0.1 : 0); }, .open = true, .up = 0.6});
  }
  Put& head = b.heads(p.head);
  for (int i = 0, m = b.lod == 2 ? 1 : static_cast<int>(min(2, p.stems)); i < m; i++) {
    const double a = turn + 1.1 + i * 2.6, size = min(R * p.r * fat(b, 1.35), h / 0.75) * (i ? 0.72 : 1);
    const P3 at{cos(a) * R * 0.5, max(0.01, h * (i ? 0.8 : 1) - size * 0.72), sin(a) * R * 0.5};
    const Bending g = windOf(b, 0.4);
    if (b.lod == 2) petals(head, at, UP, 2, {.far = size, .wide = size * 1.8, .cup = 0.8, .end = "wedge", .tint = [](double) { return tone(1); }, .give = g});
    else if (b.lod) star(b, head, at, UP, size, disc, tone(1), g, 0.8);
    else {
      stem(k, {{at[0], 0, at[2]}, at}, {size * 0.09, size * 0.12}, 3, {.give = g, .tint = [](double) { return tone(0.7); }});
      petals(head, at, UP, few(9, 7, b.c), {.far = size, .wide = size * 0.52, .cup = 0.5, .tint = [&](double t) { return mix(eye, tone(1), t); }, .give = g});
      petals(head, at, UP, few(7, 5, b.c), {.far = size * 0.86, .wide = size * 0.46, .cup = 1, .turn = 0.35, .tint = [&](double t) { return mix(eye, tone(1.02), t); }, .give = g});
      dome(head, add(at, UP, size * 0.06), UP, size * 0.2, size * 0.22, 5, 1, {.give = g, .tint = [&](double) { return disc; }});
    }
  }
}
}  // namespace

const List<Form>& FORMS() {
  static const List<Form> all{form("daisy", daisy), form("cup", cup), form("spire", spire), form("umbel", umbel), form("clover", clover), form("cushion", cushion), form("sunflower", sunflower), form("cotton", cotton), form("mushroom", mushroom), form("clubmoss", clubmoss), form("lilypad", lilypad)};
  return all;
}

}  // namespace env::flora::ground::flowers
