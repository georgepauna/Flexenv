#include "fronds.h"
#include "../../maths.h"

namespace env::flora::low {
namespace {

Plant sized(const Species& s, int variant) {
  Rng r = stream(hash(variant, s.id), "size");
  const double height = r.range(s.height[0], s.height[1]);
  return {.species = s.id, .variant = variant, .height = height, .trunk = (height * s.girth) / 2, .crown = (height * s.spread * r.range(0.92, 1.08)) / 2, .clear = height * s.clear, .solids = {}};
}
struct Reach { double high = 0, wide = 0; };
/** Arcs drawn out to stand as high and reach as wide as is said, whatever they are made of. This is taken from arcs that do not change with the look: so many of a whorl. */
Reach reachOf(int n, const Whorl& w) {
  Reach to;
  for (const OfWhorl& l : whorl(1, n, w)) for (const P3& p : arc(l.straight(), 12).line) to.high = max(to.high, p[1]), to.wide = max(to.wide, sqrt(p[0] * p[0] + p[2] * p[2]));
  return to;
}
Arc drawnOut(Arc a, double kx, double ky) {
  const double k = sqrt(kx * ky);
  for (P3& p : a.line) p = {p[0] * kx, p[1] * ky, p[2] * kx};
  for (P3& u : a.up) u = unit({u[0] / kx, u[1] / ky, u[2] / kx});
  for (double& g : a.gone) g *= k;
  return a;
}
/** A leaf's outline as a shape: a stalk, then a blade widest at `at` that runs out to a point. */
Fn<double(double)> bladed(double wide, double stalk, double at, double point = 1) {
  return [=](double t) { return t <= stalk ? wide * 0.03 : wide * (t < at ? pow((t - stalk) / (at - stalk), 0.55) : pow(max(0, 1 - pow((t - at) / (1 - at), 1.7)), 0.8 * point)); };
}

/** A pen draws round every leaflet, and small as those of a fern are, half of it is line: what lies between is the lighter for it. */
double inked(const Look& look) { return look.surface == "ink" ? 1.9 : 1; }
/** Far off so many of all the leaves it has, one in a few from the youngest to the oldest: where they stood. */
bool kept(int lod, int n, int few, int i) { return lod < 2 || floor(double(i * few) / n) != floor(double((i - 1) * few) / n); }
constexpr Whorl FERN{.rise = {1.42, 0.75}, .bend = {1, 1.55}, .long_ = {0.92, 1}, .late = 1.35};
Mesh fernMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = sized(s, variant);
  Kit k(s, variant, look, lod);
  Sink& leaves = k.leaves();
  const Reach to = reachOf(24, FERN);
  const int n = static_cast<int>(round(k.by(k.at(14, 11, 11), k.at(6.6, 6, 6))));
  const double wide = p.crown * k.by(0.42, k.drawn ? 0.55 : 0.68) * k.at(1, 1.12, 1.5);
  const List<OfWhorl> all = whorl(k.seed, n, FERN);
  for (int i = 0; i < n; i++) if (kept(lod, n, 4, i)) {
    const OfWhorl& l = all[i];
    const Arc a = drawnOut(arc(l.from(add({0, 0, 0}, way(l.bent.turn), 0.02)), k.at(look.facet ? 4 : 5, 3, 2)), p.crown / to.wide, p.height / to.high);
    const double tone = lerp(1.08, 0.75, l.age) * (0.9 + 0.2 * l.roll) * inked(look);
    const Along o{.wide = [&](double) { return wide; }, .fold = [](double) { return 0.25; }, .hang = [](double t) { return 0.25 * t; }, .strips = k.at(1, 0, 0), .tint = [&](double t, double) { return grey(tone * lerp(0.4, 1, smooth(0, 0.5, t))); }, .moves = [&](double t) { return P3{p.height * 0.09 * t * t, 0.02 * t, l.roll}; }};
    if (k.drawn || lod == 2) leafAlong(leaves, a, k.drawn ? o : o.as(bladed(wide, 0, 0.4))); else combAlong(leaves, a, lod ? 3 : 6, o.as(bladed(wide, 0.02, 0.38)), 0.5);
  }
  if (!lod) {
    // the young ones, still rolled up
    Sink& young = k.part("croziers", {{.color = "#a3a34e", .varies = "#8c7a3c", .turns = {}, .kind = "matte"}, {}});
    const int many = k.chunk > 0.7 ? 2 : 3;
    for (int i = 0; i < many; i++) crozier(young, add({0, 0, 0}, way(i * GOLD + 0.7), p.crown * 0.05), i * GOLD + 0.7, p.height * lerp(0.35, 0.6, roll2(k.seed, i, 70)), k.by(0.007, 0.03) * p.height, 4, 0, 3);
  }
  return k.mesh(p);
}

/** So many points of an arc. */
Arc few(const Arc& a, const List<int>& at) {
  Arc out;
  for (const int q : at) out.line.push_back(a.line[q]), out.side.push_back(a.side[q]), out.up.push_back(a.up[q]), out.gone.push_back(a.gone[q]);
  return out;
}
Mesh brackenMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = sized(s, variant);
  Kit k(s, variant, look, lod);
  Sink& leaves = k.leaves();
  Sink& stalks = k.part("bark", {{.color = "#7d8a45", .varies = {}, .turns = {}, .kind = "matte"}, {}});
  const int n = static_cast<int>(round(k.by(k.at(6, 5, 5), 4)));
  const double longest = p.crown * 0.92;
  for (int i = 0; i < n; i++) {
    const auto r = [&](int q) { return roll2(k.seed, i, q); };
    const double turn = (i * TAU) / n + r(1) * 0.8, high = p.height * (i ? lerp(0.6, 0.92, r(2)) : 1);
    const P3 foot = add({0, 0, 0}, way(turn + 0.4), p.crown * 0.12);
    Arc b = arc({.at = foot, .turn = turn, .rise = 1.5, .bend = 1.55, .late = 1.9, .long_ = 1}, 10);
    double top = 0, out = -INF;
    for (const P3& q : b.line) top = max(top, q[1]), out = max(out, sqrt((q[0] - foot[0]) * (q[0] - foot[0]) + (q[2] - foot[2]) * (q[2] - foot[2])));
    for (P3& q : b.line) q = {foot[0] + ((q[0] - foot[0]) / out) * longest * 0.88, (q[1] / top) * high, foot[2] + ((q[2] - foot[2]) / out) * longest * 0.88};
    const double tone = lerp(0.88, 1.1, r(3)) * lerp(0.8, 1.05, high / p.height) * inked(look), sway = p.height * 0.06;
    const auto moves = [&](double t) { return P3{sway * t, 0.02 * t, r(4)}; };
    // the stalk stands bare, then opens into a leaf of three: one on, and pairs to its sides, each a small bracken itself
    constexpr int from = 4;
    Arc main = few(b, {4, 5, 6, 7, 8, 9, 10});
    for (double& g : main.gone) g -= b.gone[from];
    if (lod < 2) {
      const List<P3> line = lod ? List<P3>{b.line[0], b.line[5]} : List<P3>{b.line[0], b.line[3], b.line[7]};
      stalks.tube(line, map(lod ? List<double>{1, 0.7} : List<double>{1.1, 0.95, 0.4}, [&](double v) { return v * p.height * k.by(0.007, 0.017); }), 3, [&](int q) { return moves(q / 3.0); }, [](int q) { return grey(0.6 + 0.16 * q); });
    }
    const auto put = [&](const Arc& c, double wide, double v, int teeth) {
      const Along o{.wide = [&](double) { return wide; }, .fold = [](double) { return 0.12; }, .hang = [](double t) { return 0.25 * t; }, .strips = k.at(1, 0, 0), .tint = [&](double t, double) { return grey(v * lerp(0.62, 1, t)); }, .moves = [&](double t) { return moves(0.5 + 0.5 * t); }};
      if (k.drawn || lod) leafAlong(leaves, c, k.drawn ? o : o.as(bladed(wide, 0, 0.12))); else combAlong(leaves, c, teeth, o.as(bladed(wide, 0, 0.12)), 0.5);
    };
    put(lod ? few(main, lod == 1 ? List<int>{0, 2, 4, 6} : k.drawn ? List<int>{0, 5} : List<int>{0, 3, 6}) : main, longest * (lod == 2 ? (k.drawn ? 1.28 : 1) : 0.62), tone, 4);
    if (lod == 2) {
      const int f = leaves.count();
      const P3 w = dyed(b.side[4], p.height * 0.012);
      leaves.vertex(add(foot, w, 1), UP, STALK, grey(0.6)), leaves.vertex(add(foot, w, -1), UP, STALK, grey(0.6)), leaves.vertex(b.line[4], UP, STALK, grey(0.8));
      leaves.tri(f, f + 1, f + 2);
      continue;
    }
    for (int j = 1; j <= (lod ? 1 : 2); j++) for (const int side : {-1, 1}) {
      const P3 &at = b.line[from + j], ahead = unit(add(b.line[from + j + 1], b.line[from + j], -1)), d = unit(add(add({0, 0, 0}, b.side[from + j], side), ahead, 0.55)), across = unit(add(ahead, d, -(ahead[0] * d[0] + ahead[1] * d[1] + ahead[2] * d[2])));
      const double l = longest * 0.55 * (j == 1 ? 1 : 0.74);
      const int steps = !lod && k.drawn && j == 1 ? 2 : 1;
      Arc c;
      for (int q = 0; q <= steps; q++) {
        const double t = double(q) / steps;
        c.line.push_back(add(add(at, d, l * t), UP, l * (0.06 * t - 0.3 * t * t))), c.side.push_back(dyed(across, side > 0 ? -1 : 1)), c.up.push_back(UP), c.gone.push_back((l * q) / steps);
      }
      put(c, l * 0.62, tone * 0.92, 3);
    }
  }
  return k.mesh(p);
}

constexpr Whorl EAR{.rise = {1.42, 0.95}, .bend = {0.5, 1.1}, .long_ = {1, 0.72}, .late = 1.6};
Mesh earMesh(const Species& s, int variant, const PlantOptions& of) {
  const int lod = of.lod;
  const Plant p = sized(s, variant);
  Kit k(s, variant, of.look, lod);
  Sink& leaves = k.leaves();
  Sink& stalks = k.part("bark", {{.color = "#7f9a4c", .varies = "#6d5a5c", .turns = {}, .kind = "matte"}, {}});
  const int n = static_cast<int>(round(k.by(k.at(9, 7, 7), k.at(6, 5, 5))));
  const double blade = min(p.crown * 0.95, p.height * 0.62), sway = p.height * 0.05;
  const Reach to = reachOf(9, EAR);
  for (const OfWhorl& l : whorl(k.seed, n, EAR)) {
    const Arc a = drawnOut(arc(l.from(add({0, 0, 0}, way(l.bent.turn), 0.03)), 4), (p.crown - blade * 0.7) / to.wide, (p.height * 0.92) / to.high);
    const P3& end = a.line[4];
    const double tone = lerp(1.05, 0.78, l.age) * (0.92 + 0.16 * l.roll), size = blade * lerp(0.82, 1, l.roll) * k.by(1, 1.12) * k.at(1, 1.04, 1.12);
    if (lod < 2) {
      const double last = lod ? 2 : 4;
      stalks.tube(lod ? List<P3>{a.line[0], a.line[2], end} : a.line, map(lod ? List<double>{1, 0.8, 0.5} : List<double>{1.3, 1, 0.85, 0.7, 0.5}, [&](double v) { return v * p.height * k.by(0.013, 0.03); }), k.at(4, 3, 3), [&](int q) { return P3{sway * (q / last), 0, l.roll}; }, [&](int q) { return grey(lerp(0.55, 1, q / last)); });
    } else {
      const int f = leaves.count();
      const P3 w = dyed(way(l.bent.turn + 1.57), p.height * 0.016), still{0, 0, 0};
      leaves.vertex(add({0, 0, 0}, w, 1), UP, STALK, grey(0.6), still), leaves.vertex(add({0, 0, 0}, w, -1), UP, STALK, grey(0.6), still), leaves.vertex(end, UP, STALK, grey(0.8), still);
      leaves.tri(f, f + 1, f + 2);
    }
    // the blade hangs from its stalk's end by a third of the way along it, its tip outward and down
    const double turn = l.bent.turn + (l.roll - 0.5) * 0.7, rise = 0.25 - 0.35 * l.age;
    const Arc c = arc({.at = add(add(end, way(turn, rise), -size * 0.26), UP, size * 0.02), .turn = turn, .rise = rise, .bend = 0.95, .late = 1.2, .long_ = size}, k.at(5, 3, 2));
    leafAlong(leaves, c, {
      .wide = [&](double t) { return k.drawn ? size * 0.92 : size * 0.86 * (t < 0.24 ? lerp(0.5, 1, sqrt(t / 0.24)) : pow(max(0, 1 - pow((t - 0.24) / 0.76, 1.6)), 0.85)); }, .fold = [](double t) { return 0.32 - 0.3 * t; }, .strips = k.at(1, 1, 0),
      .tint = [&](double t, double off) { return grey(tone * lerp(0.82, 1, off) * lerp(0.85, 1.04, t)); }, .moves = [&](double t) { return P3{sway, 0.03 * t, l.roll}; },
    });
  }
  return k.mesh(p);
}

/** A stalk that bends over with hands of fruit round it, and the great dark bud at its end. */
void bunch(Kit& k, const P3& heart, double turn, double leaf, double r, double sway) {
  Sink& fruit = k.part("fruit", {{.color = "#a9b03c", .varies = "#d9b83a", .turns = {}, .kind = "matte"}, {}});
  const Arc a = arc({.at = heart, .turn = turn, .rise = 0.75, .bend = 2.3, .late = 0.9, .long_ = leaf * 0.42}, 8);
  const double size = leaf * k.by(0.075, 0.095);
  const P3 on = ratio("#6d2f4a", "#a9b03c");
  fruit.moves = {sway, 0.02, 0.3};
  fruit.tint = ratio("#7d8f3e", "#a9b03c"), fruit.tube({a.line[0], a.line[3], a.line[6], a.line[8]}, {r * 0.24, r * 0.2, r * 0.16, r * 0.12}, 4);
  const int hands = k.at(k.chunk > 0.7 ? 3 : 4, 2, 0), each = k.at(k.chunk > 0.7 ? 5 : 7, 4, 0);
  for (int h = 0; h < hands; h++) {
    const P3& at = a.line[8 - static_cast<int>(round(h * (4.0 / hands))) - 1];
    for (int i = 0; i < each; i++) {
      const P3 o = way((double(i) / each) * TAU + h * 0.5), p0 = add(at, o, r * 0.1), p1 = add(add(at, o, size * 0.62), UP, size * 0.12), p2 = add(add(at, o, size * 0.85), UP, size * 0.85);
      fruit.tint = grey(lerp(0.75, 1.1, double(h + 1) / hands)), fruit.tube({p0, p1, p2}, {size * 0.16, size * 0.24, 0}, 3);
    }
  }
  mass(fruit, add(a.line[8], UP, -size * 0.7), {size * 0.42, 0, 0}, {0, size * 0.85, 0}, {0, 0, size * 0.42}, k.lod || k.look.facet ? 0 : 1, {.lump = [](const P3& w) { return 1 - 0.25 * clamp(-w[1]); }, .tint = [&] { return on; }});
}
constexpr Whorl BANANA{.rise = {1.42, 0.45}, .bend = {0.75, 1.75}, .long_ = {0.9, 1}, .late = 1.5};
Mesh bananaMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = sized(s, variant);
  Kit k(s, variant, look, lod);
  Sink& leaves = k.leaves();
  Sink& bark = k.part("bark", {{.color = "#8d8f55", .varies = "#7a6a48", .turns = {}, .kind = "matte"}, {}});
  const Reach to = reachOf(16, BANANA);
  // the plant, and its children round its foot
  const int kids = k.at(2, 1, 0);
  for (int q = 0; q <= kids; q++) {
    const double own = q ? lerp(0.42, 0.66, roll2(k.seed, q, 1)) : 1, turn0 = q * 2.5 + roll2(k.seed, 0, 2) * TAU, leaf = (p.crown * (q ? 0.66 : 1)) / to.wide, top = p.height * own - leaf * to.high * 1.02;
    const P3 foot = q ? add({0, 0, 0}, way(turn0), p.crown * 0.3) : P3{0, 0, 0}, heart = add(add(foot, UP, max(top, p.height * own * 0.3)), way(turn0), q ? p.crown * 0.05 : 0);
    const double r = p.trunk * (q ? 0.65 : 1) * k.by(1, 1.5), sway = p.height * 0.03, tall = (p.height * own - heart[1]) / (leaf * to.high), wide = leaf * s.p.at("wide") * k.by(1, k.drawn ? 1.1 : 1.05) * k.at(1, 1.05, 1.15);
    const int n = static_cast<int>(round(q ? k.at(k.by(5, 3), 3, 0) : k.at(k.by(10, 7), k.by(8, 6), 7)));
    constexpr P3 tones[] = {{0.6, 0.55, 0.45}, {0.85, 0.8, 0.7}, {1, 1, 0.95}, {0.95, 1.05, 0.8}, {0.8, 1, 0.6}};
    bark.tube(lod ? List<P3>{foot, heart} : List<P3>{foot, between(foot, heart, 0.15), between(foot, heart, 0.6), heart, add(heart, UP, leaf * 0.12)},
      map(lod ? List<double>{1.2, 0.75} : List<double>{1.35, 1.1, 0.95, 0.8, 0.3}, [&](double v) { return v * r; }), k.at(look.facet ? 6 : 8, 4, 3), [&](int i) { return P3{sway * (i / 4.0), 0, 0.2}; }, [&](int i) { return lod ? grey(0.8) : tones[i]; });
    for (const OfWhorl& l : whorl(k.seed + q * 77, n, BANANA)) {
      Arc a = arc(l.from({0, 0, 0}, leaf), k.at(look.facet ? 5 : 7, 4, 2));
      for (P3& v : a.line) v = add({v[0], v[1] > 0 ? v[1] * tall : v[1], v[2]}, heart);
      const double tone = lerp(1.1, 0.74, l.age) * (0.92 + 0.16 * l.roll);
      const Along o{
        .wide = [&](double) { return wide; }, .fold = [&](double t) { return lerp(0.55, -0.1, t) * (1 - 0.6 * l.age); }, .hang = [&](double t) { return 0.55 * l.age * t; }, .strips = k.at(k.drawn && !q ? 2 : 1, 1, 0),
        .tint = [&](double t, double off) { return grey(tone * lerp(0.55, 1, smooth(0, 0.4, t)) * lerp(0.95, 1.02, off)); }, .moves = [&](double t) { return P3{sway + leaf * 0.09 * t * t, leaf * 0.02 * t, l.roll}; },
      };
      if (k.drawn) leafAlong(leaves, a, o);
      else if (lod == 2) leafAlong(leaves, a, o.as(bladed(wide, 0, 0.45)));
      else combAlong(leaves, a, lod ? 3 : 5, o.as(bladed(wide, 0.1, 0.45, 0.8)), 0.24);
    }
    if (q || lod == 2) continue;
    if (!lod) {
      Sink& dead = k.part("skirt", {{.color = "#94744a", .varies = "#7a5c38", .turns = {}, .kind = "leaf", .surface = {}, .picture = k.drawn ? s.leaf : Opt<Str>(), .both = true}, {}});
      for (int i = 0; i < k.by(3, 1.6); i++) {
        const Arc a = arc({.at = add(add(heart, UP, -leaf * 0.03), way(i * GOLD + 2), r * 0.6), .turn = i * GOLD + 2, .rise = -0.35, .bend = 1.05, .late = 0.4, .long_ = min(leaf * 0.7, heart[1] * 0.85)}, 4);
        const Along o{.wide = [&](double) { return wide * 0.6; }, .fold = {}, .hang = [](double) { return 0.75; }, .tint = [](double t, double) { return grey(lerp(0.7, 1, t)); }, .moves = [&](double t) { return P3{sway, 0.03 * t, 0.7}; }};
        if (k.drawn) leafAlong(dead, a, o); else combAlong(dead, a, 4, o.as(bladed(wide * 0.6, 0.05, 0.5)), 0.35);
      }
    }
    if (variant % 2 == 0) bunch(k, heart, turn0 + 1.2, leaf, r, sway);
  }
  return k.mesh(p);
}
}  // namespace

void crozier(Sink& out, const P3& foot, double turn, double high, double r, int turns, double sway, int sides) {
  const P3 o = way(turn);
  List<P3> line{foot, add(add(foot, UP, high * 0.6), o, high * 0.05)};
  for (int q = 0; q <= turns; q++) {
    const P3 d = way(0, 2.4 - q * 1.05);
    const double l = high * 0.17 * (1 - q * 0.13);
    line.push_back(add(add(foot, UP, high * 0.86 + d[1] * l), o, high * 0.2 + d[0] * l));
  }
  List<double> radii;
  for (std::size_t q = 0; q < line.size(); q++) radii.push_back(r * lerp(1.1, 0.55, double(q) / double(line.size() - 1)));
  out.tube(line, radii, sides, [&](int q) { return P3{sway + 0.01 * q, 0, 0.4}; });
}

const Grower& fern() {
  static const Grower grower{.plant = sized, .mesh = fernMesh};
  return grower;
}
const Grower& bracken() {
  static const Grower grower{.plant = sized, .mesh = brackenMesh};
  return grower;
}
const Grower& ear() {
  static const Grower grower{.plant = sized, .mesh = earMesh};
  return grower;
}
const Grower& banana() {
  static const Grower grower{.plant = sized, .mesh = bananaMesh};
  return grower;
}

}  // namespace env::flora::low
