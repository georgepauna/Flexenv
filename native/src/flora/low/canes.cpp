#include "canes.h"
#include "../../maths.h"
#include "../../noise.h"
#include "kit.h"

namespace env::flora::low {
namespace {

// ---- bamboo ----------------------------------------------------------------------------------------------
struct Culm { List<P3> line; double r = 0; };
struct Stand { Plant plant; List<Culm> culms; };
const Stand& standOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Stand> stands;
  return stands.of({s.id, variant}, [&] {
    const uint32_t seed = hash(variant, s.id);
    Rng r = stream(seed, "size");
    const double height = r.range(s.height[0], s.height[1]), crown = (height * s.spread * r.range(0.92, 1.08)) / 2, ring = height * 0.055;
    constexpr int n = 17;
    List<Culm> culms;
    // the outer ones lean out and hang over at the tip; the middle one is the tallest
    for (int i = 0; i < n; i++) {
      const double u = sqrt(double(i) / n), turn = i * GOLD + (roll2(seed, i, 1) - 0.5) * 0.6, tall = lerp(1, 0.78, u) * lerp(0.86, 1, i ? roll2(seed, i, 2) : 0.6);
      const Arc a = arc({.at = add({0, -0.05, 0}, way(turn), ring * u), .turn = turn + (roll2(seed, i, 3) - 0.5), .rise = lerp(1.52, 1.4, u), .bend = lerp(0.55, 1.25, u) * (0.75 + 0.5 * roll2(seed, i, 4)), .late = 2.6, .long_ = 1}, 12);
      culms.push_back({.line = map(a.line, [&](const P3& q) { return P3{q[0], q[1] * tall, q[2]}; }), .r = height * 0.0052 * lerp(0.75, 1.1, roll2(seed, i, 5))});
    }
    double top = 0, wide = 0;
    for (const Culm& c : culms) for (const P3& q : c.line) top = max(top, q[1]), wide = max(wide, sqrt(q[0] * q[0] + q[2] * q[2]));
    for (Culm& c : culms) for (int i = 0; i < static_cast<int>(c.line.size()); i++) {
      P3& q = c.line[i];
      const double l = either(sqrt(q[0] * q[0] + q[2] * q[2]), 1), k = (l + (crown * 0.9 - ring) * pow(i / 12.0, 1.45) * (l / wide)) / l;
      q = {q[0] * k, i ? (q[1] / top) * height * 0.985 : -0.05, q[2] * k};
    }
    return Stand{.plant = {.species = s.id, .variant = variant, .height = height, .trunk = ring, .crown = crown, .clear = height * s.clear, .solids = {CylinderSolid{.at = {0, 0, 0}, .radius = ring * 0.8, .height = height * 0.6}}}, .culms = std::move(culms)};
  });
}
P3 on(const List<P3>& line, double t) {
  const int last = static_cast<int>(line.size()) - 1;
  const double x = clamp(t) * last;
  const int i = min(last - 1, static_cast<int>(floor(x)));
  return between(line[i], line[i + 1], x - i);
}
Mesh bambooMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const auto& [p, culms] = standOf(s, variant);
  Kit k(s, variant, look, lod);
  const bool few = k.chunk > 0.7;
  const double height = p.height, fat = k.by(1, 2.6);
  const int many = k.at(few ? 7 : static_cast<int>(round(k.by(15, 10))), k.drawn ? 8 : 6, k.drawn ? 8 : 6);
  const List<Culm> show(culms.begin(), culms.begin() + many);
  Sink& cane = k.part("bark", {{.color = "#8a9c48", .varies = "#b0a550", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  Sink& leaves = k.leaves();
  const auto sway = [height](double t) { return height * 0.075 * t * t; };
  for (int q = 0; q < many; q++) {
    // a joint every so often: a pale ring under a dark one
    const Culm& c = show[q];
    const int joints = k.at(few ? 7 : 8, 3, 1);
    List<P3> line;
    List<double> radii, tone;
    const auto taper = [&](double t) { return c.r * fat * k.at(1, 1.3, 2.2) * lerp(1, 0.28, pow(t, 1.4)); };
    if (lod) for (int i = 0; i <= joints; i++) { const double t = double(i) / joints; line.push_back(on(c.line, t)), radii.push_back(taper(t)), tone.push_back(lerp(0.6, 1, t)); }
    else for (int i = 0; i <= joints; i++) {
      const double t = pow(double(i) / joints, 0.92) * (few ? 0.92 : 1), dark = lerp(0.62, 1, smooth(0, 0.25, t));
      if (i) line.push_back(on(c.line, t - 0.006)), radii.push_back(taper(t) * (few ? 0.92 : 1)), tone.push_back(0.95 * dark);
      if (i < joints) line.push_back(on(c.line, t + 0.002)), radii.push_back(taper(t) * (few ? 1.32 : 1.3)), tone.push_back(1.3 * dark);
    }
    if (lod == 2) { sliver(cane, line[0], line[1], taper(0) * 0.8, {0.6, 1}, {sway(1), 0, roll2(k.seed, q, 6)}); continue; }
    cane.tube(line, radii, k.at(few ? 6 : q < 9 ? 5 : 4, 3, 3), [&](int i) { return P3{sway(double(i) / double(line.size() - 1)), 0, roll2(k.seed, q, 6)}; }, [&](int i) { return grey(tone[i]); });
  }
  if (k.drawn) {
    const int total = static_cast<int>(round(k.at(k.by(400, 440), 185, 36))), all = static_cast<int>(culms.size());
    const double size = height * 0.105 * k.by(1, 1.2) * k.at(1, 1.7, 2.8);
    for (int i = 0; i < total; i++) {
      const Culm& c = culms[i % all];
      const double u = roll2(k.seed, i, 10), t = lerp(0.42, 1, 1 - pow(u, 1.25) * 0.98), turn = i * GOLD + roll2(k.seed, i, 11), reach = size * k.at(0.42, 0.42, 0.25) * roll2(k.seed, i, 13);
      const P3 at = on(c.line, t), o = way(turn), away = at[0] * at[0] + at[2] * at[2] > 0.01 ? unit({at[0], 0, at[2]}) : o, d = unit(add(add(o, away, 0.35), UP, lerp(0.35, -0.75, roll2(k.seed, i, 12)))), foot = add(add(at, o, reach), d, lod ? -size * 0.35 : 0), out = unit(add(add(away, o, 0.5), UP, 0.35)), c1 = cross(d, out);
      const double v = lerp(0.5, 1.08, smooth(0.3, 1, foot[1] / height)) * (0.88 + 0.24 * roll2(k.seed, i, 14)), phase = roll2(k.seed, i % all, 6);
      spray(leaves, foot, d, about(dot(c1, c1) > 0.02 ? unit(c1) : square(d), d, (roll2(k.seed, i, 15) - 0.5) * 1.5), size, size * 0.8, out, grey(v * 0.7), grey(v), {sway(t), 0, phase}, {sway(t) + 0.03, 0.05, phase});
    }
    return k.mesh(p);
  }
  // sprays of a few long leaves at the upper joints; far off they run together into a plume
  const auto tuft = [&](int q, int j, double t, int i, double roll, double longest) { return Bent{.at = on(show[q].line, t * (few ? 0.92 : 1)), .turn = i * GOLD + q + j, .rise = lerp(0.75, 0.1, roll), .bend = 1.35, .long_ = longest}; };
  if (lod == 2) for (int q = 0; q < many; q++) for (int j = 0; j < 2; j++) for (int i = 0; i < 3; i++) {
    const double t = j ? 0.74 : 0.97, roll = roll2(k.seed + q, j, i + 20), longest = height * 0.21 * lerp(0.8, 1.1, roll) * (j ? 1 : 0.85), v = lerp(0.72, 1.08, t) * (0.9 + 0.2 * roll);
    const Arc a = arc(tuft(q, j, t, i, roll, longest), 2);
    const int first = leaves.count();
    struct Corner { int n; double b, l; };
    for (const auto& [n, b, l] : {Corner{0, 0, 0.6}, Corner{1, 1, 0.95}, Corner{2, 0, 1.05}, Corner{1, -1, 0.95}}) leaves.vertex(add(a.line[n], a.side[n], b * longest * 0.17), a.up[n], {0.5 + b / 2, l}, grey(v * l), P3{sway(t), 0.02, roll2(k.seed, q, 6)});
    leaves.tri(first, first + 1, first + 2), leaves.tri(first, first + 2, first + 3);
  }
  else for (int q = 0; q < many; q++) {
    const List<double> tiers = lod ? List<double>{0.98, 0.74} : List<double>{1, 0.88, 0.75, 0.6};
    for (int j = 0; j < static_cast<int>(tiers.size()); j++) for (int i = 0; i < k.at(j ? 4 : 5, 4, 0); i++) {
      const double t = tiers[j], roll = roll2(k.seed + q, j, i + 20), longest = height * k.at(0.17, 0.21, 0) * lerp(0.8, 1.1, roll) * (j ? 1 : 0.85), tone = lerp(0.72, 1.08, t) * (0.9 + 0.2 * roll);
      const Arc a = arc(tuft(q, j, t, i, roll, longest), k.at(3, 2, 1));
      leafAlong(leaves, a, {
        .wide = [&](double u) { return longest * 0.27 * k.at(1, 1.75, 1) * (u < 0.35 ? lerp(0.15, 1, u / 0.35) : pow(1 - (u - 0.35) / 0.65, 0.8)); }, .fold = [](double) { return 0.3; }, .strips = k.at(1, 0, 0),
        .tint = [&](double u, double) { return grey(tone * lerp(0.6, 1.05, u)); }, .moves = [&](double u) { return P3{sway(t) + 0.03 * u, 0.04 * u, roll2(k.seed, q, 6)}; },
      });
    }
  }
  return k.mesh(p);
}

// ---- horsetail -------------------------------------------------------------------------------------------
/** How thick a mast is a part of the way up it. */
double mast(const Species& s, double height, double t) { return ((height * s.girth) / 2) * lerp(1, 0.18, pow(t, 1.15)) * lerp(1.25, 1, smooth(0, 0.08, t)); }
Plant tailOf(const Species& s, int variant) {
  Rng r = stream(hash(variant, s.id), "size");
  const double height = r.range(s.height[0], s.height[1]), trunk = postOf(mast(s, height, MET / height), 0.4);
  return {.species = s.id, .variant = variant, .height = height, .trunk = trunk, .crown = (height * s.spread * r.range(0.93, 1.07)) / 2, .clear = height * s.clear, .solids = {CylinderSolid{.at = {0, 0, 0}, .radius = trunk, .height = height * 0.8}}};
}
Mesh tailMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = tailOf(s, variant);
  Kit k(s, variant, look, lod);
  const bool few = k.chunk > 0.7;
  Sink& stem = k.part("bark", {{.color = "#6f7d4a", .varies = "#8a8050", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  Sink& leaves = k.leaves();
  constexpr int joints = 15;
  const auto sway = [&](double t) { return p.height * 0.035 * t * t; };
  const P3 bow = way(roll2(k.seed, 1, 1) * TAU);
  const auto at = [&](double t) { return add({0, p.height * 0.93 * t, 0}, bow, p.height * 0.04 * t * t); };
  // joints stand closer the higher up they are
  const auto y = [](int i) { return 1 - pow(1 - double(i) / joints, 1.25); };
  const auto wide = [&](double t) { return stout(mast(s, p.height, t), 0.4, k.chunk); };
  List<P3> line;
  List<double> radii, tone;
  if (lod) for (int i = 0; i <= k.at(0, 5, 2); i++) { const double t = double(i) / k.at(1, 5, 2); line.push_back(at(t)), radii.push_back(wide(t) * k.at(1, 1, 1.4)), tone.push_back(lerp(0.65, 1, t)); }
  else for (int i = 0; i < joints; i++) {
    const double a = y(i), b = y(i + 1), dark = lerp(0.65, 1, smooth(0, 0.2, a));
    line.push_back(at(a)), radii.push_back(wide(a) * (i ? 1.16 : 1)), tone.push_back(0.42 * dark);
    line.push_back(at(lerp(a, b, 0.14))), radii.push_back(wide(a) * 0.93), tone.push_back(1.12 * dark);
    if (i == joints - 1) line.push_back(at(b)), radii.push_back(wide(b)), tone.push_back(1);
  }
  stem.tube(line, radii, k.at(few || look.facet ? 7 : 9, 5, 3), [&](int i) { return P3{sway(line[i][1] / p.height), 0, 0.2}; }, [&](int i) { return grey(tone[i]); });
  // a whorl of thin branches at every joint of the upper stem, longest in the middle, each itself in joints with whorls of needles
  constexpr int from = 5;
  const int n = static_cast<int>(round(k.at(k.by(14, 9), 7, 0)));
  if (lod == 2) for (int i = from; i < joints; i++) {
    // far off each whorl is an open umbrella
    const double t = y(i), u = double(i - from) / (joints - from), r = p.crown * pow(sin(lerp(0.75, 2.75, u)), 0.8), rim = p.height * (k.drawn ? lerp(0.01, 0.05, u) : lerp(0.05, 0.1, u));
    const P3 foot = at(t);
    const int f = leaves.count();
    for (int j = 0; j < 5; j++) for (const auto& [q, w] : {std::pair{0, 0}, std::pair{1, 0}, std::pair{1, 1}}) {
      const P3 o = way((double(j + w) / 5) * TAU + i * 0.6);
      leaves.vertex(q ? add(add(foot, o, r), UP, rim) : foot, unit(add(UP, o, 0.7)), {q ? double(w) : 0.5, double(q)}, grey(lerp(0.75, 1.05, u) * (q ? 1 : 0.6)), P3{sway(t), 0, 0.3});
    }
    for (int j = 0; j < 5; j++) leaves.tri(f + j * 3, f + j * 3 + 1, f + j * 3 + 2);
  }
  else for (int i = from; i < joints; i++) {
    const double t = y(i), u = double(i - from) / (joints - from), longest = p.crown * 0.92 * pow(sin(lerp(0.75, 2.75, u)), 0.8) * k.at(1, 1.02, 1.06), r = wide(t);
    const P3 foot = at(t);
    for (int j = 0; j < n; j++) {
      const double roll = roll2(k.seed, i, j + 30), turn = (double(j) / n) * TAU + i * 0.4 + (roll - 0.5) * 0.14, v = lerp(0.72, 1.08, u) * (0.9 + 0.2 * roll), w = longest * k.by(0.24, k.drawn ? 0.34 : 0.2) * k.at(1, 1.35, 2);
      const Arc a = arc({.at = add(foot, way(turn), r * 0.6), .turn = turn, .rise = lerp(0.35, 1.05, u), .bend = lerp(1, 0.15, u), .late = 1.1, .long_ = longest * lerp(0.92, 1.05, roll)}, k.at(few ? 3 : 4, 2, 1));
      const auto moves = [&](double q) { return P3{sway(t) + longest * 0.06 * q * q, 0.02 * q, roll}; };
      if (k.drawn) leafAlong(leaves, a, {.wide = [&](double) { return w; }, .fold = [](double) { return 0.35; }, .strips = k.at(1, 0, 0), .tint = [&](double q, double) { return grey(v * lerp(0.5, 1, smooth(0, 0.4, q))); }, .moves = moves});
      else {
        // (a string of beads, thinner and thinner)
        const int m = static_cast<int>(a.line.size()) - 1;
        List<double> beads;
        for (int q = 0; q <= m; q++) beads.push_back(q == m ? 0 : w * 0.42 * lerp(0.75, 0.5, double(q) / m) * (q % 2 ? 1.15 : 1));
        leaves.tube(a.line, beads, 3, [&](int q) { return moves(double(q) / m); }, [&](int q) { return grey(v * lerp(0.6, 1.05, double(q) / m)); });
      }
    }
  }
  // the cone it seeds from
  if (lod < 2) {
    Sink& cone = k.part("cone", {{.color = "#a88a4c", .varies = {}, .turns = {}, .kind = "matte"}, {}});
    const P3 e = at(1);
    const double h = p.height * 0.075;
    cone.moves = {sway(1), 0, 0.2};
    mass(cone, add(e, UP, h * 0.42), {h * 0.3 * k.by(1, 1.3), 0, 0}, {0, h * 0.58, 0}, {0, 0, h * 0.3 * k.by(1, 1.3)}, lod || look.facet ? 0 : 1, {.tint = [&](const P3& q) { return grey(lerp(0.7, 1.1, smooth(e[1], e[1] + h, q[1]))); }});
  } else {
    const int f = leaves.count();
    const P3 e = at(0.93);
    leaves.vertex(add(e, {0.35, 0, 0}), UP), leaves.vertex(add(e, {-0.18, 0, 0.3}), UP), leaves.vertex(add(e, {-0.18, 0, -0.3}), UP), leaves.vertex({e[0], p.height, e[2]}, UP);
    for (const auto& [a, b] : {std::pair{0, 2}, std::pair{2, 1}, std::pair{1, 0}}) leaves.tri(f + a, f + b, f + 3);
  }
  return k.mesh(p);
}

// ---- tumbleweed ------------------------------------------------------------------------------------------
Plant weedOf(const Species& s, int variant) {
  const double height = stream(hash(variant, s.id), "size").range(s.height[0], s.height[1]);
  return {.species = s.id, .variant = variant, .height = height, .trunk = height * 0.02, .crown = (height * s.spread) / 2, .clear = 0, .solids = {}};
}
Str blendTo(const Species& s) { return s.leaves[2] ? *s.leaves[2] : *s.leaves[1]; }
Mesh weedMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = weedOf(s, variant);
  Kit k(s, variant, look, lod);
  const bool few = k.chunk > 0.7;
  Sink& twigs = k.part(k.drawn ? "twigs" : "leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte"}, {}});
  const P3 mid{0, p.height * 0.5, 0};
  const double rx = p.crown, ry = p.height * 0.5;
  const auto wob = noise3(hash(k.seed, "weave"));
  const auto put = [&](const P3& d, double r) { return P3{d[0] * rx * r, mid[1] + d[1] * ry * r, d[2] * rx * r}; };
  // hoops of twig thrown round a ball, each a little out of true, and a woven heart that shuts out the light
  const int hoops = k.at(few ? 11 : static_cast<int>(round(k.by(14, 12))), k.drawn ? 5 : 6, 0), steps = k.at(look.facet ? 8 : few ? 11 : 10, 6, 0);
  const double thick = p.height * (k.drawn ? k.by(0.004, 0.008) : 0.022) * k.at(1, 1.6, 1);
  for (int q = 0; q < hoops; q++) {
    const double u = 1 - (2 * (q + 0.5)) / hoops, a0 = q * GOLD, r = lerp(0.93, few ? 0.8 : 0.66, roll2(k.seed, q, 1)), part = few ? 1 : lerp(0.35, 0.75, roll2(k.seed, q, 3));
    const P3 axis{cos(a0) * sqrt(1 - u * u), u, sin(a0) * sqrt(1 - u * u)}, x = square(axis), y = cross(axis, x);
    List<P3> line;
    List<double> radii;
    for (int i = 0; i <= steps; i++) {
      const double a = (double(i) / steps) * TAU * part + q;
      const P3 d = unit(add(add(add({0, 0, 0}, x, cos(a)), y, sin(a)), axis, (few ? 0.6 : 0.9) * wob(cos(a) * 1.3 + q * 5.1, sin(a) * 1.3, q)));
      line.push_back(put(d, r * (1 - 0.12 * abs(wob(q * 3.3, cos(a), sin(a)))))), radii.push_back(thick * (0.8 + 0.4 * roll2(k.seed, q, i % steps + 9)));
    }
    if (part == 1) line[steps] = line[0];
    twigs.tube(line, radii, 3, nullptr, [&](int i) { return grey(lerp(0.5, 1.1, smooth(0, p.height, line[i][1])) * lerp(0.8, 1.1, roll2(k.seed, q, 2))); });
  }
  if (k.drawn) {
    Sink& card = k.part("leaves", {{.color = blendTo(s), .varies = {}, .turns = {}, .kind = "leaf", .surface = {}, .picture = "bare", .both = true}, {}});
    const int n = k.at(static_cast<int>(round(k.by(300, 230))), 80, 18);
    const double z = p.height * k.at(0.36, 0.44, 0.74);
    for (int i = 0; i < n; i++) {
      const double u = 1 - (2 * (i + 0.5)) / n;
      const P3 d{cos(i * GOLD) * sqrt(1 - u * u), u, sin(i * GOLD) * sqrt(1 - u * u)}, lay = about(square(d), d, roll2(k.seed, i, 5) * TAU), up = unit(add(lay, d, lerp(0.15, 1.1, roll2(k.seed, i, 6)))), at = add(put(d, k.at(lerp(0.45, 0.9, roll2(k.seed, i, 7)), 0.8, 0.72)), up, -z * 0.5), c = cross(up, d);
      const double v = lerp(0.5, 1.1, smooth(0, p.height, at[1] + up[1] * z * 0.5));
      spray(card, {at[0], max(at[1], max(0, -up[1] * z)), at[2]}, up, unit(c), z, z, d, grey(v * 0.8), grey(v), {0, 0, 0}, {0.01, 0.01, roll2(k.seed, i, 8)});
    }
  } else {
    // (its ends stick out all round, or it would be a ball of string)
    for (int i = 0; i < k.at(34, 12, 0); i++) {
      const double u = 1 - (2 * (i + 0.5)) / k.at(34, 12, 1), w = sqrt(1 - u * u);
      const P3 d{cos(i * GOLD) * w, u, sin(i * GOLD) * w}, lay = about(square(d), d, roll2(k.seed, i, 5) * TAU), a = put(d, 0.6), b = put(unit(add(d, lay, 0.32)), lerp(0.92, 1, roll2(k.seed, i, 6)));
      twigs.tube({a, b}, {thick * 1.1, 0}, 3, nullptr, [&](int q) { return grey((q ? 1.2 : 0.7) * lerp(0.75, 1, smooth(0, p.height, b[1]))); });
    }
    const double heart = k.at(0.68, 0.76, 1);
    mass(twigs, mid, {rx * heart, 0, 0}, {0, ry * heart, 0}, {0, 0, rx * heart}, lod == 2 || look.facet ? k.at(1, 0, 0) : 1, {.tint = [&](const P3&, const P3& n) { return dyed({0.6, 0.52, 0.42}, k.at(0.85, 1, 1.6) * lerp(0.6, 1.1, n[1] * 0.5 + 0.5)); }});
  }
  return k.mesh(p);
}
}  // namespace

const Grower& bamboo() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return standOf(s, variant).plant; }, .mesh = bambooMesh};
  return grower;
}
const Grower& horsetail() {
  static const Grower grower{.plant = tailOf, .mesh = tailMesh};
  return grower;
}
const Grower& tumbleweed() {
  static const Grower grower{.plant = weedOf, .mesh = weedMesh};
  return grower;
}

}  // namespace env::flora::low
