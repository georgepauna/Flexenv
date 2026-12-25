#include "palms.h"
#include "../../maths.h"
#include "fronds.h"
#include "kit.h"

namespace env::flora::low {
namespace {

// ---- on a trunk ------------------------------------------------------------------------------------------
/** The head of leaves of each, as a whorl for leaves one metre long. */
const Named<Whorl>& HEADS() {
  static const Named<Whorl> heads{
    {"palm", {.rise = {1.35, -0.25}, .bend = {0.95, 1.15}, .long_ = {0.8, 1}, .late = 1.25}},
    {"datepalm", {.rise = {1.42, -0.35}, .bend = {0.45, 0.85}, .long_ = {0.85, 0.95}, .late = 1.5}},
    {"treefern", {.rise = {1.05, 0.1}, .bend = {1, 1.05}, .long_ = {0.8, 1}, .late = 1.15}},
    {"cycad", {.rise = {1.35, 0.05}, .bend = {0.5, 0.85}, .long_ = {0.85, 1}, .late = 1.4}},
    {"cycadlow", {.rise = {1.3, 0.2}, .bend = {0.75, 0.95}, .long_ = {0.9, 1}, .late = 1.2}},
  };
  return heads;
}
struct Palm {
  Plant plant;
  /** Its radius, before it swells anywhere. */
  double trunk = 0;
  /** The trunk, foot to heart. */
  List<P3> line;
  /** Metres its longest leaf is, and how far the head reaches from the heart. */
  double leaf = 0, head = 0;
};
/** How thick the trunk of a kind is along it, beside its radius, and how much stouter it is where all is chunk. */
double swellOf(const Species& s, double t) {
  if (s.id == "palm") return lerp(1.55, 1, smooth(0, 0.09, t)) * lerp(1, 0.8, t);
  if (s.id == "treefern") return lerp(1.9, 0.9, smooth(0, 0.35, t)) * lerp(1, 1.35, smooth(0.6, 1, t));
  if (s.id == "datepalm") return lerp(1.25, 1, smooth(0, 0.07, t)) * lerp(1, 1.12, smooth(0.75, 1, t));
  return lerp(1.1, 1, t);
}
constexpr double STOUT = 0.6;
P3 along(const List<P3>& line, double t) {
  const int last = static_cast<int>(line.size()) - 1;
  const double x = clamp(t) * last;
  const int i = min(last - 1, static_cast<int>(floor(x)));
  return between(line[i], line[i + 1], x - i);
}
struct Reach { double high = 0, wide = 0; };
/** How high and how wide a head is for leaves of one metre: what the trunk must be shorter by. */
Reach headOf(std::string_view form) {
  Reach to;
  for (const OfWhorl& l : whorl(1, 24, HEADS().at(form))) for (const P3& p : arc(l.straight(), 12).line) to.high = max(to.high, p[1]), to.wide = max(to.wide, sqrt(p[0] * p[0] + p[2] * p[2]));
  return to;
}
const Palm& palmOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Palm> palms;
  return palms.of({s.id, variant}, [&] {
    Rng r = stream(hash(variant, s.id), "size");
    const Reach head = headOf(s.id);
    const double height = r.range(s.height[0], s.height[1]), crown = (height * s.spread * r.range(0.93, 1.07)) / 2, leaf = crown / head.wide, top = height - leaf * head.high, trunk = (height * s.girth * r.range(0.9, 1.1)) / 2;
    // it grew towards the light and then up: a palm's lean is all in its lower half
    const double lean = top * s.p.at("lean") * r.range(0.5, 1), turn = r.range(0, TAU), wave = r.range(-0.35, 0.35);
    constexpr int n = 12;
    List<P3> line;
    for (int i = 0; i <= n; i++) { const double t = double(i) / n, o = lean * (t * (2 - t)) * (1 - 0.15 * t), w = lean * wave * sin(t * PI); line.push_back(add(add({0, top * t, 0}, way(turn), o), way(turn + TAU / 4), w)); }
    const double thick = postOf(trunk * swellOf(s, min(1, MET / top)), STOUT) + (s.p.get("stubs", 0) != 0 ? 0.03 : 0), rise = top * 0.95;
    const int pieces = static_cast<int>(min(3, ceil(lean / 0.7)));
    // (one that leans is told in lengths, the first two as high as a man: that is where he meets it)
    List<double> cuts{0};
    if (lean > 0.3) { cuts.push_back(1), cuts.push_back(2); for (int i = 0; i < pieces; i++) cuts.push_back(lerp(2, rise, double(i + 1) / pieces)); }
    else cuts.push_back(rise);
    List<Solid> solids;
    for (std::size_t i = 1; i < cuts.size(); i++) {
      const P3 on = along(line, (cuts[i - 1] + cuts[i]) / 2 / top);
      solids.push_back(CylinderSolid{.at = {on[0], cuts[i - 1], on[2]}, .radius = thick, .height = cuts[i] - cuts[i - 1]});
    }
    return Palm{.plant = {.species = s.id, .variant = variant, .height = height, .trunk = thick, .crown = crown + sqrt(line[n][0] * line[n][0] + line[n][2] * line[n][2]), .clear = top - leaf * 0.25, .solids = std::move(solids)}, .trunk = trunk, .line = line, .leaf = leaf, .head = crown};
  });
}

/** A trunk of stacked rings, each a little wider at its top, as the scars of old leaves leave it. */
void ringed(Sink& out, const List<P3>& line, int rings, int sides, Call<double(double t)> r, double step, Call<P3(double t)> moves, double dark = 0.78) {
  List<P3> at;
  List<double> radii, tone;
  for (int i = 0; i < rings; i++) for (const double k : step != 0 ? List<double>{0, 0.86} : List<double>{0}) {
    const double t = (i + k) / rings;
    at.push_back(along(line, t)), radii.push_back(r(t) * (1 - step + 2 * step * k)), tone.push_back((k != 0 ? 1.08 : dark) * lerp(0.78, 1, smooth(0, 0.12, t)));
  }
  at.push_back(along(line, 1)), radii.push_back(r(1)), tone.push_back(0.8);
  at.push_back(add(along(line, 1), UP, r(1) * 0.9)), radii.push_back(0), tone.push_back(0.5);
  out.tube(at, radii, sides, [&](int i) { return moves(double(i) / double(at.size() - 1)); }, [&](int i) { return grey(tone[i]); });
}
/** A trunk with the bases of cut leaves standing out of it like shingles turned upside down, in crossing spirals. */
void stubbed(Sink& out, const List<P3>& line, int n, int sides, Call<double(double t)> r, double size, Call<P3(double t)> moves) {
  constexpr int m = 6;
  const double tall = apart(line[0], line.back());
  List<P3> middle;
  List<double> radii;
  for (int i = 0; i <= m; i++) middle.push_back(along(line, double(i) / m)), radii.push_back(r(double(i) / m) * 0.94);
  middle.push_back(add(line.back(), UP, r(1) * 0.8)), radii.push_back(0);
  out.tube(middle, radii, sides, [&](int i) { return moves(min(1, double(i) / m)); }, [] { return grey(0.5); });
  for (int i = 0; i < n; i++) {
    const double t = (i + 0.5) / n, rad = r(t), w = rad * size, h = min((tall / n) * 7, w * 1.5), lit = lerp(0.72, 1.05, smooth(0, 0.12, t)), edge = rad * (1.1 + 0.07 * ((i * 7) % 3));
    const P3 foot = along(line, t), o = way(i * GOLD), x = way(i * GOLD + TAU / 4), base = add(foot, UP, -h * 0.5), top = add(foot, UP, h * 0.5), face = add({0, 0, 0}, o), up{o[0] * 0.3, 0.95, o[2] * 0.3};
    const auto v = [&](const P3& at, double wide, double off, const P3& n0, double tone) { out.vertex(add(add(at, o, off), x, wide), n0, {wide * 2, at[1]}, grey(tone * lit), moves(t)); };
    const int f = out.count();
    v(base, 0, rad * 0.9, face, 0.62), v(foot, w * 0.62, rad * 0.94, add(face, x, 0.7), 0.85), v(foot, -w * 0.62, rad * 0.94, add(face, x, -0.7), 0.85), v(top, w * 0.34, edge, add(face, x, 0.4), 1.12), v(top, -w * 0.34, edge, add(face, x, -0.4), 1.12);
    v(top, w * 0.34, edge, up, 1.25), v(top, -w * 0.34, edge, up, 1.25), v(top, 0, rad * 0.88, up, 0.45);
    // (way(turn + a quarter) runs anticlockwise from above, so `x` is to the right of one who looks at the trunk)
    out.tri(f, f + 1, f + 2), out.tri(f + 1, f + 3, f + 2), out.tri(f + 3, f + 4, f + 2), out.tri(f + 5, f + 7, f + 6);
  }
}

Along leafy(const Species& s, const Kit& k, const Arc& a, double wide, double roll, double age, double sway) {
  const double total = a.gone.back(), tone = lerp(1.06, 0.72, age) * (0.92 + 0.16 * roll), fold = s.p.at("fold"), hang = s.p.at("hang"), lifts = k.lod ? 0.6 : 1;
  return {
    .wide = [=](double) { return wide; }, .fold = [=](double) { return fold * (1 - age * 0.7); }, .hang = [=](double t) { return hang * (0.4 + 0.6 * age) * smooth(0, 0.35, t); },
    // (dark where the leaves crowd at the heart)
    .tint = [=](double t, double off) { return grey(tone * lerp(0.5, 1, smooth(0, 0.45, t)) * lerp(1, 0.94, off)); }, .moves = [=](double t) { return P3{sway + total * 0.06 * t * t, total * 0.03 * t * lifts, roll}; },
  };
}
/** The outline of a palm's leaf as a shape: a bare stalk, widest a little past it, and a point. */
Fn<double(double)> palmish(double wide, double stalk = 0.12) {
  return [=](double t) { return wide * smooth(stalk * 0.4, stalk + 0.22, t) * pow(max(0, 1 - pow(t, 3.2)), 0.7); };
}

void nutsOf(Kit& k, const P3& heart, double r, double sway) {
  Sink& nuts = k.part("nuts", {{.color = k.chunk > 0.5 ? "#7a4c28" : "#7f7a35", .varies = "#8c5a2e", .turns = {}, .kind = "matte"}, {}});
  const int n = k.at(k.chunk > 0.7 ? 4 : 6, 3, 0);
  const double size = k.by(0.15, 0.3);
  nuts.moves = {sway, 0, 0.3};
  for (int i = 0; i < n; i++) {
    const P3 at = add(add(heart, way(i * GOLD + 0.5), r * 0.75 + size * (0.8 + 0.5 * roll2(k.seed, i, 61))), UP, -size * (0.6 + 1.6 * roll2(k.seed, i, 62)));
    mass(nuts, at, {size, 0, 0}, {0, size * 1.2, 0}, {0, 0, size}, k.lod || k.look.facet ? 0 : 1, {.tint = [&](const P3& q) { return grey(lerp(0.55, 1.1, smooth(at[1] - size, at[1] + size, q[1]))); }});
  }
}
void datesOf(Kit& k, const P3& heart, double r, double leaf, double sway) {
  Sink& fruit = k.part("dates", {{.color = "#b06c2a", .varies = "#7d431f", .turns = {}, .kind = "matte"}, {}});
  const int n = k.at(static_cast<int>(round(k.by(8, 4))), 4, 0);
  fruit.moves = {sway, 0.02, 0.6};
  for (int i = 0; i < n; i++) {
    const double turn = i * GOLD, w = k.by(0.12, 0.25), tall = k.by(3, 1.9);
    const Arc a = arc({.at = add(heart, way(turn), r * 0.6), .turn = turn, .rise = 0.35, .bend = 1.9, .long_ = leaf * 0.34}, 2);
    const P3& end = a.line[2];
    if (!k.lod) fruit.tube(a.line, {0.03, 0.025, 0.02}, 3);
    // (a besom of strings, each hung with dates: narrow where it is tied, ragged below)
    mass(fruit, add(end, UP, -w * tall * 0.75), {w, 0, 0}, {0, w * tall, 0}, {0, 0, w}, k.lod || k.look.facet ? 0 : 1, {
      .lump = [&](const P3& v) { return (1 - 0.35 * clamp(v[1])) * (1 + k.by(0.5, 0) * (roll2(k.seed + i, round(v[0] * 9), round(v[2] * 9)) - 0.5)); },
      .tint = [&](const P3& q) { return grey(lerp(1.15, 0.6, smooth(end[1] - w * tall * 1.7, end[1], q[1])) * (1 + k.by(0.5, 0) * (roll2(k.seed, round(q[1] * 31), round((q[0] + q[2]) * 31)) - 0.5))); },
    });
  }
}
/** Young leaves, still rolled up. */
void youngOf(Kit& k, const P3& heart, double r, double leaf, double sway) {
  if (k.lod) return;
  Sink& young = k.part("croziers", {{.color = "#8c7a3c", .varies = "#6f8a3a", .turns = {}, .kind = "matte"}, {}});
  const int n = k.chunk > 0.7 ? 3 : 5;
  for (int i = 0; i < n; i++) crozier(young, add(heart, way(i * GOLD + 1), r * 0.4), i * GOLD + 1, leaf * lerp(0.24, 0.42, roll2(k.seed, i, 70)), k.by(0.035, 0.08), 6, sway);
}
/** The cone it bears instead of flowers. */
void coneOf(Kit& k, const P3& heart, double r, double leaf) {
  Sink& cone = k.part("cone", {{.color = "#b5803a", .varies = "#a35f2c", .turns = {}, .kind = "matte"}, {}});
  const double h = leaf * 0.3, w = r * 0.5;
  const int rows = k.lod ? 2 : 5, sides = k.lod ? 4 : 8;
  List<List<P3>> on;
  for (int j = 0; j <= rows; j++) on.push_back(hoop(add(heart, UP, h * (double(j) / rows)), sides, [&](int i) { return j == rows ? 0 : w * sin(0.75 + (double(j) / rows) * 2.2) * (1 + ((i + j) % 2 && !k.lod ? 0.12 : 0)); }));
  skin(cone, on, {.round = true, .tint = [&](int j, int i) { return grey(((i + j) % 2 ? 1.1 : 0.7) * lerp(0.7, 1, double(j) / rows)); }});
}

Mesh headedMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Palm& own = palmOf(s, variant);
  const Plant& p = own.plant;
  const List<P3>& line = own.line;
  const double trunk = own.trunk, leaf = own.leaf;
  Kit k(s, variant, look, lod);
  Rng r = k.dice("leaves");
  const Str& id = s.id;
  Sink& bark = k.part("bark", {{.color = id == "treefern" ? "#4a3a2b" : id == "cycad" ? "#6a553e" : id == "datepalm" ? "#7d6549" : "#8d7a60", .varies = "#6f5e49", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  Sink& leaves = k.leaves();
  const double wood = stout(trunk, STOUT, k.chunk), many0 = s.p.at("leaves"), stubs = s.p.get("stubs", 0), skirt = s.p.get("skirt", 0);
  const P3& heart = line.back();
  const auto sway = [&](double t) { return P3{p.height * 0.03 * t * t, 0, 0.3}; };
  const double top = sway(1)[0];
  const auto swell = [&](double t) { return stout(trunk * swellOf(s, t), STOUT, k.chunk); };
  const int sides = k.at(look.facet ? 6 : k.chunk > 0.7 ? 9 : 10, 5, 3), rows = static_cast<int>(max(3, round(apart(line[0], heart) / (k.by(0.34, 0.95) * (id == "cycad" ? 0.6 : 1)))));
  if (lod) {
    const int last = k.at(0, 5, 2);
    List<P3> at;
    List<double> radii;
    for (int i = 0; i <= last; i++) at.push_back(along(line, double(i) / last)), radii.push_back(swell(double(i) / last));
    bark.tube(at, radii, sides, [&](int i) { return sway(double(i) / last); }, [](int i) { return grey(lerp(0.7, 0.95, i / 3.0)); });
  } else if (stubs != 0) stubbed(bark, line, static_cast<int>(round(k.by(stubs, stubs * 0.45))), 8, swell, k.by(0.62, 0.95), sway);
  else ringed(bark, line, min(max(rows, 5), id == "treefern" ? 12 : 20), sides, swell, id == "treefern" ? k.by(0.05, 0.08) : k.by(0.035, 0.11), sway);

  // the leaves, from the one that stands to the ones that hang
  const bool tree = s.layer == "trees";
  const int many = static_cast<int>(round(k.at(k.by(many0, many0 * 0.36), k.by(many0 * 0.62, many0 * 0.34), tree ? (k.drawn ? min(15, many0 * 0.62) : min(8, many0 * 0.42)) : 5)));
  const double wide = leaf * s.p.at("wide") * k.by(1, k.drawn ? 1.35 : 1.7) * k.at(1, 1.12, 1.4);
  const int steps = k.at(look.facet ? 4 : k.drawn ? 8 : 6, k.drawn ? 4 : 3, 2);
  for (const OfWhorl& l : whorl(k.seed, many, HEADS().at(id))) {
    const Arc a = arc(l.from(add(heart, way(l.bent.turn), wood * lerp(0.25, 0.72, l.age)), leaf), steps);
    Along o = leafy(s, k, a, wide, l.roll, l.age, top);
    if (k.drawn) o.strips = k.at(many * steps * 8 < 2100 ? 2 : 1, 1, 0), leafAlong(leaves, a, o);
    else if (lod == 2) o.strips = tree ? 1 : 0, leafAlong(leaves, a, o.as([shape = palmish(wide, 0.05)](double t) { return shape(t) * 0.8 + 0.02; }));
    else combAlong(leaves, a, lod ? 3 : static_cast<int>(max(4, round(s.p.at("teeth")))), o.as(palmish(wide)), 0.55);
  }
  reach(leaves, heart, own.head);
  if (lod < 2 && skirt != 0) {
    Sink& dead = k.part("skirt", {{.color = "#8a7049", .varies = "#6d583c", .turns = {}, .kind = "leaf", .surface = {}, .picture = k.drawn ? s.leaf : Opt<Str>(), .both = true}, {}});
    const int n = static_cast<int>(round(k.at(k.by(skirt, skirt * 0.5), skirt * 0.35, 0)));
    for (int i = 0; i < n; i++) {
      const double turn = i * GOLD + r.range(-0.3, 0.3);
      const Arc a = arc({.at = add(add(heart, UP, -trunk), way(turn), wood * 0.6), .turn = turn, .rise = -0.5 - 0.3 * roll2(k.seed, i, 51), .bend = 0.95, .late = 0.6, .long_ = leaf * lerp(0.4, 0.62, roll2(k.seed, i, 50))}, k.at(4, 2, 1));
      Along o = leafy(s, k, a, wide * 0.62, roll2(k.seed, i, 52), 0.8, top);
      if (k.drawn) o.hang = [](double) { return 0.6; }, leafAlong(dead, a, o); else combAlong(dead, a, 4, o.as(palmish(wide * 0.62)), 0.5);
    }
  }
  if (lod < 2) {
    if (id == "palm") nutsOf(k, heart, wood, top);
    else if (id == "datepalm") datesOf(k, heart, wood, leaf, top);
    else if (id == "treefern") youngOf(k, heart, wood, leaf, top);
    else if (id == "cycad") coneOf(k, heart, wood, leaf);
  }
  return k.mesh(Extent{.height = p.height});
}
}  // namespace

const Grower& headed() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return palmOf(s, variant).plant; }, .mesh = headedMesh};
  return grower;
}

}  // namespace env::flora::low
