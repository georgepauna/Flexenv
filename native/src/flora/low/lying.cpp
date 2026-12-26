#include "lying.h"
#include "../../maths.h"
#include "../../noise.h"
#include "kit.h"

namespace env::flora::low {
namespace {

constexpr const char *BARK = "#5e4a38", *WOOD = "#b08a5a", *MOSS = "#5f7a30";
/** A sawn or broken face: rings of the year, dark at the pith and the bark. `off` puts each point of it out along the grain: splinters, or a rotten hollow. */
void face(Sink& out, const List<P3>& rim, const P3& mid, const P3& n, int rings, Call<double(double k, int i)> off, Call<double(double k)> tone, bool flip) {
  const int w = static_cast<int>(rim.size());
  List<List<P3>> rows;
  for (int j = 0; j <= rings; j++) {
    List<P3> row;
    for (int i = 0; i < w; i++) row.push_back(add(between(rim[i], mid, double(j) / rings), n, off(double(j) / rings, i % (w - 1))));
    rows.push_back(std::move(row));
  }
  skin(out, flip ? map(rows, [](const List<P3>& r) { return reversed(r); }) : rows, {.round = true, .uv = [&](int j, int i) { return V2{rows[j][i][0] + rows[j][i][2], rows[j][i][1]}; }, .tint = [&](int j) { return grey(tone(double(j) / rings)); }});
}

// ---- a log -----------------------------------------------------------------------------------------------
struct Stub { double t, turn, long_, r; };
struct Log {
  Plant plant;
  double long_ = 0;
  /** Its middle line and how thick it is along it. */
  List<P3> line;
  List<double> r;
  List<Stub> stubs;
};
const Log& logOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Log> logs;
  return logs.of({s.id, variant}, [&] {
    Rng r = stream(hash(variant, s.id), "size");
    const double height = r.range(s.height[0], s.height[1]), longest = height * s.spread * r.range(0.85, 1.1), r0 = height * 0.45, bow = r.range(-0.05, 0.05) * longest;
    constexpr int n = 7;
    List<P3> line;
    List<double> radii;
    // it lies along x, its foot at the left, sunk a little where it has lain
    for (int i = 0; i <= n; i++) { const double t = double(i) / n, rad = r0 * lerp(1, 0.78, t) * (1 + 0.05 * (r() - 0.5)); radii.push_back(rad), line.push_back({(t - 0.5) * longest, rad - r0 * 0.06, bow * sin(t * PI)}); }
    List<Stub> stubs;
    for (int i = 0; i < 3; i++) stubs.push_back({.t = 0.32 + 0.22 * i + r.range(-0.06, 0.06), .turn = std::array{0.9, -0.75, 0.2}[i] + r.range(-0.35, 0.35), .long_ = r0 * r.range(0.25, 0.75), .r = r0 * r.range(0.18, 0.28)});
    List<Solid> solids;
    const int boxes = static_cast<int>(max(2, round(longest / 1.2)));
    for (int i = 0; i < boxes; i++) {
      const double t = (i + 0.5) / boxes, x = t * n;
      const int q = min(n - 1, static_cast<int>(floor(x)));
      const P3 c = between(line[q], line[q + 1], x - q);
      const double rad = lerp(radii[q], radii[q + 1], x - q);
      solids.push_back(BoxSolid{.at = {c[0], 0, c[2]}, .size = {longest / boxes, c[1] + rad * 0.97, rad * 1.7}, .yaw = 0});
    }
    return Log{.plant = {.species = s.id, .variant = variant, .height = height, .trunk = r0, .crown = longest / 2, .clear = 0, .solids = std::move(solids)}, .long_ = longest, .line = std::move(line), .r = std::move(radii), .stubs = std::move(stubs)};
  });
}
Mesh logMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Log& own = logOf(s, variant);
  const Plant& p = own.plant;
  Kit k(s, variant, look, lod);
  const bool few = k.chunk > 0.7, hollow = variant % 3 == 1, facets = look.leaves == "facets" || look.leaves == "shards";
  Sink& bark = k.part("bark", {{.color = BARK, .varies = "#6f5b47", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const int sides = k.at(few || look.facet ? 9 : 14, 7, 5), n = k.at(few ? 5 : 7, 4, 1);
  const auto knots = noise3(hash(k.seed, "bark"));
  const P3 moss = ratio(MOSS, BARK);
  const double rough = look.rough * (lod ? 0.3 : 1);
  const auto green = [&](double y, double x, double z, double up) { return smooth(0.25, 0.7, up * 0.75 + 0.95 * knots(x * 1.4 + 4, y * 2, z * 2.2)) * 0.92; };
  struct Place { P3 c; double r; };
  const auto at = [&](double i) {
    const double x = (i / n) * 7;
    const int q = min(6, static_cast<int>(floor(x)));
    return Place{between(own.line[q], own.line[q + 1], x - q), lerp(own.r[q], own.r[q + 1], x - q)};
  };
  List<List<P3>> rows;
  for (int i = 0; i <= n; i++) {
    const Place on = at(i);
    rows.push_back(hoop(on.c, sides, [&](int j, double a) { return on.r * (1 + rough * (0.045 * (j % 2 ? 1 : -1) + 0.2 * knots(on.c[0] * 1.1, cos(a) * 1.5, sin(a) * 1.5))) * (i == 0 ? 1.08 : 1); }, {0, 1, 0}, {0, 0, 1}));
  }
  // the ends: one sawn or snapped in splinters, the other rotted hollow
  skin(bark, rows, {.round = true, .tint = [&](int i, int j) {
    const P3& q = rows[i][j];
    const double u = cos((double(j) / sides) * TAU);
    return between(grey(lerp(0.5, 1, smooth(-0.9, 0.5, u))), dyed(moss, lerp(0.85, 1.1, roll2(k.seed, i, j % sides))), green(q[1], q[0], q[2], u) * (facets && u < 0.4 ? 0 : 1));
  }});
  Sink& wood = k.part("wood", {{.color = WOOD, .varies = "#a5804f", .turns = {}, .kind = "matte", .surface = "deadwood"}, {}});
  const int ends = lod ? 1 : few ? 3 : 4;
  constexpr double years[] = {0.62, 1.12, 0.84, 1.08, 0.7};
  for (const int i : {0, n}) {
    const double dir = i ? 1 : -1;
    const Place on = at(i);
    const double rad = on.r;
    const bool snapped = i == n && !few, pit = hollow && i == 0 && !lod;
    face(wood, rows[i], on.c, {dir, 0, 0}, ends, [&](double q, int j) { return pit ? -rad * 1.3 * smooth(0.18, 0.6, q) : snapped && !lod ? rad * 0.5 * (roll2(k.seed, round(q * 9), j) - 0.3) * smooth(0, 0.3, q) * (1 - 0.5 * q) : 0; },
      [&](double q) { return pit ? lerp(0.95, 0.12, smooth(0.15, 0.7, q)) : lod ? 0.9 : years[static_cast<int>(round(q * ends))]; }, dir < 0);
  }
  if (lod == 2) return k.mesh(p);
  for (const Stub& b : slice(own.stubs, 0, k.at(3, 1, 0))) {
    const Place on = at(b.t * n);
    const P3 d = unit({0.35, cos(b.turn), sin(b.turn) * 1.1}), foot = add(on.c, d, on.r * 0.7), tip = add(foot, d, b.long_ + on.r * 0.3);
    bark.tube({foot, add(foot, d, on.r * 0.4), tip}, map(List<double>{b.r * 1.35, b.r, b.r * 0.82}, [&](double v) { return v * k.by(1, 1.25); }), k.at(6, 4, 3), nullptr, [](int q) { return dyed(q ? P3{1, 1, 1} : P3{0.6, 0.6, 0.6}, 0.9); });
    if (!lod) button(wood, tip, d, b.r * 0.84 * k.by(1, 1.25), 6, look.leaves == "cards" ? 0.7 : 0.08, grey(0.7));
  }
  if (!lod) {
    // brackets of fungus up one side, and cushions of moss
    Sink& fungus = k.part("fungus", {{.color = "#c98a4c", .varies = "#d9b07a", .turns = {}, .kind = "matte", .surface = "fungus"}, {}});
    const int many = few ? 3 : 7;
    for (int i = 0; i < many; i++) {
      const double t = 0.12 + 0.05 * i + 0.1 * roll2(k.seed, i, 61) + (variant % 2) * 0.35, a = 0.95 + 0.55 * roll2(k.seed, i, 62), z = p.height * k.by(0.13, 0.2) * (0.65 + 0.6 * roll2(k.seed, i, 63));
      const Place on = at(t * n);
      const P3 q = add(on.c, {0, cos(a), sin(a)}, on.r * 0.96);
      const int f = fungus.count(), m = few ? 5 : 6;
      fungus.vertex(add(q, {0, z * 0.12, 0}), UP, {0, 0}, grey(0.6)), fungus.vertex(add(q, {0, -z * 0.24, 0}), {0, -1, 0}, {0, 0}, grey(0.45));
      for (int j = 0; j <= m; j++) { const double w = (double(j) / m) * PI; const P3 e = add(q, {cos(w) * z, 0, sin(w) * z * 0.8}); fungus.vertex(e, unit({cos(w) * 0.4, 0.9, sin(w) * 0.4}), {0, 0}, grey(1.15)), fungus.vertex(e, unit({cos(w) * 0.4, -0.7, sin(w) * 0.4}), {0, 0}, grey(0.8)); }
      for (int j = 0; j < m; j++) fungus.tri(f, f + 4 + j * 2, f + 2 + j * 2), fungus.tri(f + 1, f + 3 + j * 2, f + 5 + j * 2);
    }
    Sink& cushions = k.part("moss", {{.color = MOSS, .varies = "#75883c", .turns = {}, .kind = "matte", .surface = "moss"}, {}});
    for (int i = 0; i < (few ? 3 : 6); i++) {
      const Place on = at((0.15 + 0.7 * roll2(k.seed, i, 65)) * n);
      const double a = (roll2(k.seed, i, 66) - 0.5) * 1.5, z = on.r * lerp(0.35, 0.75, roll2(k.seed, i, 67));
      const P3 u{0, cos(a), sin(a)};
      mass(cushions, add(on.c, u, on.r * 0.93), {z * 1.5, 0, 0}, dyed(u, on.r * k.by(0.13, 0.2)), dyed(cross({1, 0, 0}, u), z), look.facet ? 0 : 1, {.lump = [&](const P3& w) { return 1 + 0.25 * knots(w[0] * 2 + i * 7, w[1], w[2] * 2); }, .tint = [](const P3&, const P3& m) { return grey(lerp(0.6, 1.1, m[1] * 0.5 + 0.5)); }});
    }
    if (k.drawn && look.leaves == "cards") {
      // a fern or two has seeded on it
      Sink& fern = k.part("fern", {{.color = "#5f8f38", .varies = {}, .turns = std::array<Opt<Str>, 4>{"#8fb548", "#5f8f38", "#7d8c3a", "#6a7a3c"}, .kind = "leaf", .surface = {}, .picture = "fern", .both = true}, {}});
      const Place on = at((0.35 + 0.3 * roll2(k.seed, 9, 70)) * n);
      const P3 at0 = add(on.c, UP, on.r * 0.95);
      for (int i = 0; i < 7; i++) leafAlong(fern, arc({.at = at0, .turn = i * GOLD, .rise = 1.15 - 0.07 * i, .bend = 1.5, .long_ = p.height * 0.62}, 3),
        {.wide = [&](double) { return p.height * 0.24; }, .fold = {}, .hang = {}, .strips = 0, .tint = [](double t, double) { return grey(lerp(0.55, 1, t)); }, .moves = [&](double t) { return P3{0.02 * t, 0.01 * t, roll2(k.seed, i, 71)}; }});
    }
  }
  return k.mesh(p);
}

// ---- a stump ---------------------------------------------------------------------------------------------
Plant stumpOf(const Species& s, int variant) {
  Rng r = stream(hash(variant, s.id), "size");
  const double height = r.range(s.height[0], s.height[1]), trunk = (height * s.girth * r.range(0.85, 1.15)) / 2;
  return {.species = s.id, .variant = variant, .height = height, .trunk = trunk, .crown = (height * s.spread * r.range(0.95, 1.05)) / 2, .clear = 0, .solids = {CylinderSolid{.at = {0, 0, 0}, .radius = trunk * 1.05, .height = height * 0.86}}};
}
Mesh stumpMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = stumpOf(s, variant);
  Kit k(s, variant, look, lod);
  const bool few = k.chunk > 0.7;
  const int roots = 5 + (variant % 3), sides = k.at(few || look.facet ? roots * 2 : roots * 4, roots * 2, 6);
  Sink& bark = k.part("bark", {{.color = BARK, .varies = "#6f5b47", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  Sink& wood = k.part("wood", {{.color = WOOD, .varies = "#a5804f", .turns = {}, .kind = "matte", .surface = "deadwood"}, {}});
  const P3 moss = ratio(MOSS, BARK);
  const auto knots = noise3(hash(k.seed, "bark"));
  // the roots run out from it as ridges; the wood was cut from one side and tore away at the other
  const double turn0 = roll2(k.seed, 0, 1) * TAU, cutY = p.height * 0.86;
  const auto ridge = [&](double a) { return pow(0.5 + 0.5 * cos((a - turn0) * roots), 1.6); };
  const auto step = [&](double a) { return cos(a - turn0 - 1) > 0.35 ? 0.13 : 0; };
  const List<double> hs = k.at(List<double>{-0.06, 0.03, 0.12, 0.3, 0.62, 1}, List<double>{-0.06, 0.1, 0.35, 1}, List<double>{-0.04, 0.3, 1}), flare = k.at(List<double>{1, 0.86, 0.5, 0.2, 0.05, 0}, List<double>{1, 0.55, 0.15, 0}, List<double>{0.9, 0.2, 0});
  List<List<P3>> rows;
  for (std::size_t j = 0; j < hs.size(); j++) {
    const double h = hs[j];
    rows.push_back(hoop({0, max(h, 0) * cutY + min(0, h) * p.height, 0}, sides, [&](int, double a) { return (p.trunk + (p.crown - p.trunk) * flare[j] * lerp(0.3, 1, ridge(a))) * (1 + (lod ? 0 : look.rough) * 0.09 * knots(cos(a) * 3, h * 2, sin(a) * 3)) * (j == hs.size() - 1 ? 0.97 : 1); }));
  }
  List<P3>& top = rows.back();
  for (int i = 0; i < static_cast<int>(top.size()); i++) top[i] = add(top[i], UP, -cutY * step((double(i) / sides) * TAU));
  skin(bark, rows, {.round = true, .tint = [&](int j, int i) {
    const double a = (double(i) / sides) * TAU, u = smooth(-0.4, 0.9, cos(a - turn0 + 2)) * (1 - 0.45 * hs[j]) * smooth(-0.15, 0.3, knots(cos(a) * 2.4, hs[j] * 3, sin(a) * 2.4));
    return between(grey(lerp(0.55, 1, smooth(0, 0.6, hs[j])) * lerp(0.72, 1.08, ridge(a))), dyed(moss, 0.95), u * 0.95);
  }});
  const int rings = lod ? 1 : few ? 3 : 5;
  face(wood, top, {0, cutY, 0}, UP, rings, [] { return 0.0; }, [&](double q) { return lod ? 0.95 : q == 0 ? 0.55 : q > 0.99 ? 0.62 : static_cast<int>(round(q * rings)) % 2 ? 1.12 : 0.86; }, false);
  if (!lod) {
    // the strip that tore instead of being cut: a row of splinters
    const int m = few ? 4 : 13;
    const P3 across = way(turn0 + 1 + TAU / 4), back = way(turn0 + 1);
    for (int i = 0; i < m; i++) {
      const double u = double(i) / (m - 1), mid = 1 - abs(u - 0.5) * 1.5, high = cutY * 0.06 + (p.height - cutY) * (i == m >> 1 ? 1 : clamp(mid * lerp(0.35, 1.1, roll2(k.seed, i, 5)), 0.15, 1)), w = (p.trunk / m) * k.by(1.15, 1.3), lean = p.trunk * 0.09 * (roll2(k.seed, i, 6) - 0.5);
      const P3 foot = add(add({0, cutY * 0.94, 0}, back, p.trunk * lerp(0.3, 0.42, roll2(k.seed, i, 4))), across, lerp(-0.72, 0.72, u) * p.trunk), tip = add(add(foot, UP, high), across, lean), wide = add({0, 0, 0}, across, w), deep = add({0, 0, 0}, back, w * k.by(0.35, 0.7));
      const int f = wood.count();
      // a splinter: broad and thin, and it ends askew
      for (const auto& [x, z, n] : {P3{-1, -1, -1}, P3{1, -1, -1}, P3{1, 1, 1}, P3{-1, 1, 1}}) wood.vertex(add(add(foot, wide, x), deep, z), unit(add(dyed(back, n), across, x * 0.4)), {0, 0}, grey(0.72));
      for (const int n : {-1, 1}) wood.vertex(add(tip, wide, -0.55), dyed(back, n), {0, 1}, grey(1.2)), wood.vertex(add(add(tip, wide, 0.5), UP, -high * 0.3), dyed(back, n), {1, 1}, grey(1.12));
      wood.tri(f, f + 4, f + 1), wood.tri(f + 1, f + 4, f + 5), wood.tri(f + 2, f + 7, f + 3), wood.tri(f + 3, f + 7, f + 6), wood.tri(f + 1, f + 5, f + 2), wood.tri(f, f + 3, f + 6);
    }
  }
  return k.mesh(p);
}

// ---- driftwood -------------------------------------------------------------------------------------------
Plant driftOf(const Species& s, int variant) {
  Rng r = stream(hash(variant, s.id), "size");
  const double height = r.range(s.height[0], s.height[1]), crown = (height * s.spread * r.range(0.88, 1.1)) / 2, thick = crown * 0.075;
  return {.species = s.id, .variant = variant, .height = height, .trunk = thick, .crown = crown, .clear = 0, .solids = {BoxSolid{.at = {-crown * 0.05, 0, 0}, .size = {crown * 1.4, height * 0.4, crown * 0.24}, .yaw = 0}}};
}
Mesh driftMesh(const Species& s, int variant, const PlantOptions& of) {
  const int lod = of.lod;
  const Plant p = driftOf(s, variant);
  Kit k(s, variant, of.look, lod);
  const bool few = k.chunk > 0.7;
  Sink& wood = k.part("bark", {{.color = "#b3a894", .varies = "#9c8f7d", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const auto r = [&](int i, double j) { return roll2(k.seed, i, j); };
  const auto wave = noise3(hash(k.seed, "grain"));
  const double T = p.trunk * k.by(1, 1.4), flip = variant % 2 ? -1 : 1;
  // the trunk lies along x and lifts at one end, where a fork or two of it reach up; at the other its roots stand like a hand
  constexpr int n = 6;
  List<P3> spine;
  for (int i = 0; i <= n; i++) { const double t = double(i) / n; spine.push_back({lerp(-0.78, 0.7, t) * p.crown, T * lerp(1.1, 0.75, t) + p.height * 0.12 * smooth(0.45, 1, t), flip * p.crown * 0.1 * sin(t * 4.4 + r(0, 1))}); }
  const auto tone = [&](const P3& q) { return grey(1 * lerp(0.6, 1.08, smooth(0, p.height * 0.7, q[1])) * (0.92 + 0.12 * wave(q[0] * 5, q[1] * 5, q[2] * 5))); };
  const auto put = [&](const List<P3>& line, double from, double to, int sides) {
    const int all = static_cast<int>(line.size());
    List<P3> l;
    if (!lod) l = line;
    else if (lod == 1) { for (int i = 0; i < all; i++) if (i % 2 == 0 || i == all - 1) l.push_back(line[i]); }
    else l = {line[0], line[all >> 1], line[all - 1]};
    const int last = static_cast<int>(l.size()) - 1;
    List<double> radii;
    for (int i = 0; i <= last; i++) radii.push_back(i == last ? to * 0.25 : lerp(from, to, double(i) / last) * (lod || few ? 1 : 0.9 + 0.22 * r(i, round(from * 999))));
    wood.tube(l, radii, k.at(sides, 4, 3), nullptr, [&](int i) { return tone(l[i]); });
  };
  put(spine, T * 1.15, T * 0.5, few ? 7 : 8);
  if (!lod) button(wood, spine[0], {-1, 0, 0}, T * 1.1, 7, 0.5, grey(0.7));
  const int limbs = k.at(few ? 3 : 5, 3, 1);
  for (int i = 0; i < limbs; i++) {
    const P3& at = spine[min(n - 1, 3 + (i % 3))];
    const double turn = flip * (i % 2 ? -1 : 1) * lerp(0.35, 1.1, r(i, 11)), out = p.crown * lerp(0.34, 0.6, r(i, 12)), top = i ? p.height * lerp(0.35, 0.85, r(i, 13)) : p.height - T * 0.1;
    List<P3> line;
    double over = -INF;
    for (int j = 0; j < 5; j++) {
      const double t = j / 4.0;
      const P3 o = way(turn + 0.7 * wave(i * 3.1, t * 1.6, 0.5)), q{at[0] + o[0] * out * t, at[1] + (top - at[1]) * pow(t, i ? 0.8 : 1.1) + (j && j < 4 ? 0.05 * p.height * wave(t * 4, i, 1.5) : 0), at[2] + o[2] * out * t};
      line.push_back(q), over = max(over, sqrt(q[0] * q[0] + q[2] * q[2]));
    }
    over /= p.crown * 0.99;
    if (over > 1) for (P3& q : line) q = {at[0] + (q[0] - at[0]) / over, q[1], at[2] + (q[2] - at[2]) / over};
    put(line, T * lerp(0.7, 0.45, i / 5.0), T * 0.18, few ? 5 : 6);
  }
  const int roots = k.at(few ? 5 : 8, 4, 1);
  for (int i = 0; i < roots; i++) {
    const double a = (double(i) / roots) * TAU + r(i, 21), l = p.crown * lerp(0.14, 0.22, r(i, 23));
    const P3 d = unit({-0.35 - 0.4 * r(i, 22), cos(a), sin(a)}), &at = spine[0], end = add(at, d, l);
    put(map(List<P3>{add(at, {T * 0.8, 0, 0}), add(add(at, d, l * 0.5), {T * 0.25, 0, 0}), add(end, UP, 0.12 * l)}, [&](const P3& q) { return P3{max(q[0], -p.crown), clamp(q[1], T * 0.18, p.height * 0.93), q[2]}; }), T * 0.6, T * 0.2, 5);
  }
  return k.mesh(p);
}

// ---- termites --------------------------------------------------------------------------------------------
struct Spire { double x, z, high, r; };
struct Mound { Plant plant; List<Spire> spires; };
const Mound& moundOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Mound> mounds;
  return mounds.of({s.id, variant}, [&] {
    Rng r = stream(hash(variant, s.id), "size");
    const double height = r.range(s.height[0], s.height[1]), crown = (height * s.spread * r.range(0.9, 1.1)) / 2;
    const int n = 7 + (variant % 3);
    List<Spire> spires{{.x = 0, .z = 0, .high = height, .r = crown * 0.6}};
    for (int i = 0; i < n; i++) {
      const double t = i * GOLD + r.range(-0.3, 0.3), u = double(i) / (n - 1), high = height * lerp(0.86, 0.24, u) * r.range(0.9, 1.08), w = crown * lerp(0.36, 0.27, u) * r.range(0.9, 1.15), out = (crown - w) * lerp(0.42, 1, pow(u, 0.7));
      const P3 o = way(t);
      spires.push_back({.x = o[0] * out, .z = o[2] * out, .high = high, .r = w});
    }
    return Mound{.plant = {.species = s.id, .variant = variant, .height = height, .trunk = crown * 0.6, .crown = crown, .clear = 0,
      .solids = {CylinderSolid{.at = {0, 0, 0}, .radius = crown * 0.66, .height = height * 0.45}, CylinderSolid{.at = {0, height * 0.45, 0}, .radius = crown * 0.42, .height = height * 0.45}}}, .spires = std::move(spires)};
  });
}
Mesh moundMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Mound& own = moundOf(s, variant);
  const Plant& p = own.plant;
  const List<Spire>& spires = own.spires;
  Kit k(s, variant, look, lod);
  const bool few = k.chunk > 0.7;
  Sink& earth = k.part("earth", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const auto lump = noise3(hash(k.seed, "lumps"));
  const double H = p.height;
  List<Spire> show;
  if (!lod) show = few ? slice(spires, 0, 6) : spires;
  else if (lod == 1) { for (int i = 0; i < static_cast<int>(spires.size()) && show.size() < 5; i++) if (i < 2 || i % 2 == 0) show.push_back(spires[i]); }
  else show = {spires[0], spires[4], spires[5]};
  for (int q = 0; q < static_cast<int>(show.size()); q++) {
    const Spire& c = show[q];
    const int sides = k.at(few || look.facet ? 8 : q > 3 ? 9 : 12, 6, 4), rows = k.at(few || look.facet ? 5 : q ? 6 : 9, 4, 2);
    const double lean = q ? 0.2 : 0.03;
    const auto prof = [](double t) { return t > 0.995 ? 0 : pow(1 - pow(t, 2.6), 0.55) * lerp(1, 0.62, smooth(0, 0.8, t)) + 0.14 * (1 - smooth(0, 0.25, t)); };
    List<List<P3>> rings;
    for (int j = 0; j <= rows; j++) {
      const double t = 1 - pow(1 - double(j) / rows, 1.35), y = t * c.high;
      rings.push_back(hoop({c.x * (1 - lean * t), y - (j ? 0 : 0.04), c.z * (1 - lean * t)}, sides, [&](int i, double a) { return c.r * prof(t) * (1 + (lod ? 0.4 : 1) * lerp(0.13, 0.26, look.rough) * (1.7 * lump((cos(a) * c.r) / H * 6 + q * 9, (y / H) * 3.4, (sin(a) * c.r) / H * 6) + 0.3 * (i % 2 ? 1 : -1) * smooth(0, 0.3, t))); }));
    }
    skin(earth, rings, {.round = true, .tint = [&](int j, int i) {
      const P3& a = rings[j][i];
      const double y = a[1] / H;
      double near = 1;
      for (const Spire& o : show) if (&o != &c && a[1] < o.high) near = min(near, apart({a[0], 0, a[2]}, {o.x, 0, o.z}) / (o.r * (1 - 0.6 * (a[1] / o.high))));
      return grey(lerp(0.55, 1.08, smooth(0, 0.7, y)) * lerp(0.5, 1, clamp(near)) * (0.94 + 0.12 * roll2(k.seed + q, j, i % sides)));
    }});
  }
  return k.mesh(p);
}
}  // namespace

const Grower& log_() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return logOf(s, variant).plant; }, .mesh = logMesh};
  return grower;
}
const Grower& stump() {
  static const Grower grower{.plant = stumpOf, .mesh = stumpMesh};
  return grower;
}
const Grower& driftwood() {
  static const Grower grower{.plant = driftOf, .mesh = driftMesh};
  return grower;
}
const Grower& termites() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return moundOf(s, variant).plant; }, .mesh = moundMesh};
  return grower;
}

}  // namespace env::flora::low
