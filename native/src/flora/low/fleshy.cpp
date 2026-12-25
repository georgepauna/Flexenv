#include "fleshy.h"
#include "../../maths.h"
#include "kit.h"

namespace env::flora::low {
namespace {

// ---- ribbed columns --------------------------------------------------------------------------------------
/** A ribbed column along a line with a round end: two points to a rib, the crest light with its spines and the groove dark. */
void ribbed(Sink& out, const List<P3>& line, Call<double(double t)> r, int ribs, int rows, double deep, const P3& tint, Call<P3(const P3&)> moves) {
  const int n = static_cast<int>(line.size()) - 1;
  const auto on = [&](double t) { const double x = clamp(t) * n; const int i = min(n - 1, static_cast<int>(floor(x))); return between(line[i], line[i + 1], x - i); };
  // stations crowd towards the end, where it rounds off
  double all = 0;
  for (int i = 0; i <= n; i++) all += i ? apart(line[i], line[i - 1]) : 0;
  const double dome = clamp((r(1) * 1.25) / all, 0, 0.5);
  List<double> at;
  for (int i = 0; i <= rows; i++) at.push_back(i <= rows - 3 ? ((1 - dome) * i) / max(1, rows - 3) : 1 - dome * std::array{1.0, 0.62, 0.22, 0.0}[i - rows + 3]);
  P3 x{1, 0, 0};
  const int cols = deep != 0 ? ribs * 2 : ribs;
  const List<List<P3>> round = map(at, [&](double t) {
    const P3 d = unit(add(on(min(1, t + 0.02)), on(max(0, t - 0.02)), -1));
    x = unit(add(x, d, -(x[0] * d[0] + x[1] * d[1] + x[2] * d[2])));
    const double cap = t > 1 - dome ? sqrt(max(0, 1 - pow((t - 1 + dome) / dome, 2))) : 1;
    return hoop(on(t), cols, [&](int i) { return r(t) * cap * (deep != 0 ? (i % 2 ? 1 - deep : 1) : 1); }, x, cross(d, x));
  });
  skin(out, round, {.round = true, .uv = [&](int j, int i) { return V2{(double(i) / cols) * TAU * r(0.5), at[j] * all}; }, .tint = [&](int j, int i) { return dyed(tint, (deep != 0 ? (i % 2 ? 0.55 : 1.18) : 0.95) * lerp(0.72, 1, smooth(0, 0.2, at[j]))); }, .moves = [&](int j) { return moves(on(at[j])); }});
}

struct Arm { List<P3> line; double r = 0; };
struct Saguaro { Plant plant; List<P3> trunk; List<Arm> arms; };
/** How thick a great cactus is a part of the way up it: it stands on a narrower foot. */
double column(double t) { return lerp(0.8, 1, smooth(0, 0.3, t)) * lerp(1, 0.86, smooth(0.55, 1, t)); }
const Saguaro& saguaroOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Saguaro> saguaros;
  return saguaros.of({s.id, variant}, [&] {
    Rng r = stream(hash(variant, s.id), "size");
    const double height = r.range(s.height[0], s.height[1]), trunk = (height * s.girth * r.range(0.9, 1.1)) / 2;
    const int n = std::array{3, 2, 4, 1, 3}[variant % 5];
    const double turn0 = r.range(0, TAU);
    List<Arm> arms;
    // an arm goes out level from the ribs, turns up like a candlestick's and then races the trunk
    for (int i = 0; i < n; i++) {
      const P3 o = way(turn0 + (double(i) / n) * TAU + r.range(-0.5, 0.5));
      const double y = height * r.range(0.34, 0.56), out = trunk * r.range(2.9, 3.8), top = y + (height - y) * r.range(0.42, 0.86), a = trunk * r.range(0.6, 0.76), low = y + trunk * 0.5, end = out * r.range(0.98, 1.06);
      arms.push_back({.line = {add({0, y, 0}, o, trunk * 0.5), add({0, y - trunk * 0.12, 0}, o, out * 0.62), add({0, low - trunk * 0.12, 0}, o, out * 0.93), add({0, low + trunk * 1.1, 0}, o, out * 1.02), add({0, (low + top) / 2, 0}, o, out * 1.04), add({0, top, 0}, o, end)}, .r = a});
    }
    double crown = trunk * 1.2;
    for (const Arm& a : arms) crown = max(crown, a.r + maxOf(map(a.line, [](const P3& p) { return sqrt(p[0] * p[0] + p[2] * p[2]); })));
    return Saguaro{
      .plant = {.species = s.id, .variant = variant, .height = height, .trunk = trunk, .crown = crown, .clear = height * s.clear, .solids = {CylinderSolid{.at = {0, 0, 0}, .radius = postOf(trunk * column(MET / height), 0.16), .height = height}}},
      .trunk = {{0, -0.05, 0}, {0, height * 0.5, 0}, {0, height, 0}}, .arms = std::move(arms),
    };
  });
}
Mesh saguaroMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Saguaro& own = saguaroOf(s, variant);
  const Plant& p = own.plant;
  Kit k(s, variant, look, lod);
  Sink& body = k.part("leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const bool few = k.chunk > 0.7;
  const double fat = k.by(1, 1.16);
  const auto moves = [&](const P3& q) { return P3{p.height * 0.008 * pow(clamp(q[1] / p.height), 2), 0, 0}; };
  ribbed(body, own.trunk, [&](double t) { return p.trunk * fat * column(t); }, k.at(few ? 8 : 12, 6, 4), k.at(few ? 7 : 8, 5, 3), k.at(k.by(0.17, 0.2), 0, 0), {1, 1, 1}, moves);
  for (const Arm& a : own.arms)
    if (lod == 2) body.tube({a.line[0], a.line[2], add(a.line[5], UP, -a.r), a.line[5]}, {a.r, a.r * 1.15, a.r * 1.1, 0}, 3, [&] { return P3{p.height * 0.004, 0, 0}; }, [] { return grey(0.92); });
    else ribbed(body, a.line, [&](double t) { return a.r * fat * lerp(0.72, 1, smooth(0, 0.35, t)); }, k.at(few ? 6 : 7, 4, 3), k.at(6, 5, 3), k.at(k.by(0.16, 0.18), 0, 0), {1, 1, 1}, moves);
  if (!lod) {
    // a crown of white flowers on the ends
    Sink& flowers = k.part("flowers", {{.color = "#f3eedd", .varies = {}, .turns = {}, .kind = "matte"}, {}});
    for (int j = 0; j <= static_cast<int>(own.arms.size()); j++) for (int i = 0; i < (few ? 3 : 5); i++) {
      const P3 &end = j ? own.arms[j - 1].line[5] : own.trunk[2], o = way(i * 1.257 + j, 0.5);
      button(flowers, add(add(end, UP, -p.trunk * 0.34), o, (j ? own.arms[j - 1].r : p.trunk) * 0.62 * fat), unit(add(o, UP, 0.8)), p.trunk * k.by(0.3, 0.52), 5, 0.35, P3{0.9, 0.86, 0.62});
    }
  }
  return k.mesh(p);
}
Plant plain(const Species& s, int variant, bool solid = false) {
  Rng r = stream(hash(variant, s.id), "size");
  const double height = r.range(s.height[0], s.height[1]), crown = (height * s.spread * r.range(0.92, 1.08)) / 2;
  Plant p{.species = s.id, .variant = variant, .height = height, .trunk = (height * s.girth) / 2, .crown = crown, .clear = height * s.clear, .solids = {}};
  if (solid) p.solids.push_back(CylinderSolid{.at = {0, 0, 0}, .radius = crown * 0.74, .height = height * 0.92});
  return p;
}
Mesh barrelMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = plain(s, variant, true);
  Kit k(s, variant, look, lod);
  Sink& body = k.part("leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const bool few = k.chunk > 0.7;
  const int ribs = k.at(few ? 10 : 19, 8, 5), rows = k.at(few ? 6 : 8, 5, 3);
  const double deep = k.at(k.by(0.15, 0.2), 0, 0), r0 = p.crown / k.at(1.22, 1.22, 1.03), lean = roll2(k.seed, 1, 1) * 0.1;
  const int cols = deep != 0 ? ribs * 2 : ribs;
  // round as a cask, sunk a little at the crown, and it leans towards the sun
  const auto prof = [&](double t) { const double a = lerp(-0.85, TAU / 4 + 0.12, t); return V2{r0 * max(0, cos(a)) * (t > 0.97 ? 0.35 : 1), p.height * (0.5 + 0.5 * sin(a)) * (t > 0.97 ? 0.965 : 1)}; };
  const double from = prof(0)[1];
  const auto at = [&](int j, int i) {
    const V2 on = prof(double(j) / rows);
    const double y = ((on[1] - from) / (p.height - from)) * p.height - 0.01;
    return add({y * lean, y, 0}, way((double(i) / cols) * TAU), on[0] * (deep != 0 && i % 2 ? 1 - deep : 1));
  };
  List<List<P3>> round;
  for (int j = 0; j <= rows; j++) {
    List<P3> row;
    for (int i = 0; i <= cols; i++) row.push_back(at(j, i % cols));
    round.push_back(std::move(row));
  }
  skin(body, round, {.round = true, .tint = [&](int j, int i) { return grey((deep != 0 ? (i % 2 ? 0.5 : 1.15) : 0.95) * lerp(0.6, 1.05, double(j) / rows)); }});
  if (lod < 2) {
    Sink& spines = k.part("spines", {{.color = "#d9a05a", .varies = "#c4563c", .turns = {}, .kind = "matte", .surface = {}, .picture = {}, .both = true}, {}});
    const double l = p.crown * k.by(0.3, 0.36), wide = l * k.by(0.1, 0.3);
    for (int i = 0; i < cols; i += deep != 0 ? 2 : 1) for (int j = 1; j < rows; j++) {
      if (lod && (i + j) % 2) continue;
      const P3 q = at(j, i), o = unit(add(add(q, {q[1] * lean, 0, 0}, -1), {0, p.height * 0.42, 0}, -1)), x = way((double(i) / cols) * TAU + TAU / 4), v = unit(cross(o, x));
      for (const int m : few || lod ? List<int>{0} : List<int>{-1, 1}) {
        const P3 tip = add(add(add(q, o, l * 0.75), v, (m ? m : 0.4) * l * 0.7), x, m * l * 0.2);
        const int f = spines.count();
        spines.vertex(add(q, x, wide), o, {0, 0}, grey(0.75)), spines.vertex(add(q, x, -wide), o, {0, 0}, grey(0.75)), spines.vertex(tip, o, {0, 0}, grey(1.25));
        if (dot(cross(x, add(tip, q, -1)), o) > 0) spines.tri(f + 1, f, f + 2); else spines.tri(f, f + 1, f + 2);
      }
    }
    Sink& flowers = k.part("flowers", {{.color = "#e8b52c", .varies = "#d8642c", .turns = {}, .kind = "matte"}, {}});
    const int many = k.at(few ? 5 : 9, 4, 0);
    const V2 top = prof(double(rows - 1) / rows);
    for (int i = 0; i < many; i++) { const double turn = (double(i) / many) * TAU; button(flowers, add({p.height * lean, p.height * 0.97, 0}, way(turn), top[0] * 0.75), way(turn, 0.9), p.crown * k.by(0.15, 0.24), 5, 0.4, P3{1.1, 0.8, 0.5}); }
  }
  return k.mesh(p);
}

// ---- pads ------------------------------------------------------------------------------------------------
struct Pad { P3 at{}, up{}, face{}; double size = 0; int gen = 0; };
struct Pads { Plant plant; List<Pad> list; };
const Pads& padsOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Pads> pads;
  return pads.of({s.id, variant}, [&] {
    struct Kin { int of; double a, z, spin; int gen; };
    struct Foot { double turn, lean, spin; };
    const Plant plant = plain(s, variant);
    Rng r = stream(hash(variant, s.id), "pads");
    List<Kin> kin;
    List<Foot> foot;
    for (int i = 0; i < 4; i++) foot.push_back({.turn = (i / 4.0) * TAU + r.range(-0.4, 0.4), .lean = i ? r.range(0.5, 1) : 0.1, .spin = r.range(-0.9, 0.9)});
    // who bears whom is settled first: each pad has one to three more on its upper rim, turned a little about the way it grew
    for (int i = 0; i < 4; i++) kin.push_back({.of = -1, .a = double(i), .z = 1, .spin = 0, .gen = 0});
    for (int q = 0; q < static_cast<int>(kin.size()) && kin.size() < 19; q++) {
      const int gen = kin[q].gen, n = gen > 3 ? 0 : gen < 1 ? 2 : r.weighted<int>({{1, 3}, {2, 3}, {0, 1}});
      for (int i = 0; i < n && kin.size() < 19; i++) kin.push_back({.of = q, .a = (n > 1 ? lerp(-0.75, 0.75, double(i) / (n - 1)) : 0) + r.range(-0.3, 0.3), .z = r.range(0.76, 0.94), .spin = r.range(-0.9, 0.9), .gen = gen + 1});
    }
    const auto build = [&](double size, double open) {
      List<Pad> list;
      const auto spread = [&](const P3& v) { return unit({v[0] * open, v[1], v[2] * open}); };
      const auto level = [](const P3& f, const P3& up) { return unit(add(f, up, -dot(f, up))); };
      for (const Kin& c : kin) {
        if (c.of < 0) {
          const Foot& f = foot[static_cast<std::size_t>(c.a)];
          const P3 w = way(f.turn), up = spread(unit(add(UP, w, f.lean)));
          list.push_back({.at = add({0, -0.03, 0}, w, size * 0.3 * (c.a != 0 ? 1 : 0.2)), .up = up, .face = level(cross(way(f.turn + f.spin), UP), up), .size = size, .gen = 0});
          continue;
        }
        const Pad b = list[c.of];
        const P3 x = cross(b.up, b.face), up = spread(unit(add(add(add({0, 0, 0}, b.up, cos(c.a)), x, sin(c.a)), UP, 0.45)));
        list.push_back({.at = add(add(add(b.at, b.up, b.size * 0.5), x, sin(c.a) * b.size * 0.36), b.up, cos(c.a) * b.size * 0.43), .up = up, .face = level(about(b.face, up, c.spin), up), .size = b.size * c.z, .gen = c.gen});
      }
      return list;
    };
    // grown until it is as high and as wide as it is said to be
    double size = plant.height * 0.3, open = 1;
    List<Pad> list;
    for (int turn = 0; turn < 7; turn++) {
      list = build(size, open);
      double top = 0, wide = 0;
      for (const Pad& b : list) { const P3 e = add(b.at, b.up, b.size * 0.98); top = max(top, e[1]), wide = max(wide, sqrt(e[0] * e[0] + e[2] * e[2]) + b.size * 0.2); }
      if (turn < 6) size *= plant.height / top, open = clamp((open * plant.crown) / wide / (plant.height / top), 0.5, 2.4);
    }
    return Pads{plant, std::move(list)};
  });
}
/** A pad: an egg in outline, narrow at its foot, thick as a hand, its two faces a fan each. */
void pad(Sink& out, const Pad& b, int sides, double thick, double tone, const P3& moves, double wide = 0.4) {
  const P3 x = cross(b.up, b.face), mid = add(b.at, b.up, b.size * 0.5);
  List<P3> edge;
  for (int i = 0; i < sides; i++) { const double a = (double(i) / sides) * TAU, c = cos(a), y = sin(a); edge.push_back(add(add(mid, x, c * b.size * wide * (1 + 0.16 * y)), b.up, y * b.size * 0.5)); }
  out.moves = moves;
  for (const int f : {1, -1}) {
    const P3 n{b.face[0] * f, b.face[1] * f, b.face[2] * f};
    const int first = out.count();
    const auto put = [&](const P3& p, double off, const P3& m, double v) { out.vertex(add(p, n, off * thick), m, {p[0] + p[2], p[1]}, grey(tone * v * lerp(0.8, 1.05, smooth(b.at[1], b.at[1] + b.size, p[1])))); };
    put(mid, 1, n, 1);
    for (const P3& p : edge) put(p, 0, unit(add(unit(add(p, mid, -1)), n, 1.2)), 1.16);
    for (int i = 0; i < sides; i++) {
      const int a = 1 + i, c = 1 + ((i + 1) % sides);
      if (f > 0) out.tri(first, first + a, first + c); else out.tri(first, first + c, first + a);
    }
  }
}
Mesh padsMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const auto& [p, list] = padsOf(s, variant);
  const double height = p.height;
  Kit k(s, variant, look, lod);
  Sink& body = k.part("leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = s.bark, .picture = {}, .both = lod == 2 ? Opt<bool>(true) : std::nullopt}, {}});
  const bool few = k.chunk > 0.7;
  const double fat = k.by(0.075, 0.13);
  const auto tone = [&](const Pad& b, int i) { return lerp(0.72, 1.1, smooth(0, 1, (b.at[1] + b.size * 0.5) / height)) * (0.92 + 0.16 * roll2(k.seed, i, 3)); };
  const int all = static_cast<int>(list.size());
  if (lod == 2) {
    // from far off the same pads as leaves of five corners, seen from both sides
    List<const Pad*> show;
    for (int i = 0; i < all; i++) if (i < 3 || (i * 10) / all != ((i - 1) * 10) / all) show.push_back(&list[i]);
    show = slice(show, -13);
    for (int i = 0; i < static_cast<int>(show.size()); i++) {
      const Pad& b = *show[i];
      const P3 x = cross(b.up, b.face);
      const int first = body.count();
      body.moves = {height * 0.015 * clamp(b.at[1] / height), 0, 0.5};
      for (const auto& [u, v] : {V2{-0.17, 0.02}, V2{0.17, 0.02}, V2{0.4, 0.62}, V2{0, 1}, V2{-0.4, 0.62}}) body.vertex(add(add(b.at, x, u * b.size), b.up, v * b.size), unit(add(b.face, UP, 0.4)), {u, v}, grey(tone(b, i) * lerp(0.8, 1.05, v)));
      for (const int q : {1, 2, 3}) body.tri(first, first + q, first + q + 1);
    }
    return k.mesh(p);
  }
  for (int i = 0; i < all; i++) { const Pad& b = list[i]; pad(body, b, k.at(few ? 9 : 10, 5, 4), b.size * fat, tone(b, i), {height * 0.015 * clamp(b.at[1] / height), 0, roll2(k.seed, i, 4)}); }
  // red fruit and yellow flowers along the rims of the last pads
  Sink& fruit = k.part("fruit", {{.color = "#b0304a", .varies = "#c9572e", .turns = {}, .kind = "matte"}, {}});
  const P3 gold = ratio("#e8b830", "#b0304a");
  int n = 0;
  for (const Pad& b : list) {
    if (b.gen <= 1) continue;
    const P3 rim = add(b.at, b.up, b.size);
    if (some(list, [&](const Pad& c) { return &c != &b && apart(c.at, rim) < b.size * 0.3; })) continue;
    for (const double a : {-0.55, 0.05, 0.6}) {
      if (n >= k.at(few ? 9 : 15, 5, 0) || roll2(k.seed, n + 40, round(a * 9)) < 0.25) continue;
      n++;
      const P3 x = cross(b.up, b.face), d = unit(add(add({0, 0, 0}, b.up, cos(a)), x, sin(a))), at = add(add(add(b.at, b.up, b.size * 0.5), x, sin(a) * b.size * 0.42), b.up, cos(a) * b.size * 0.5);
      const double z = b.size * k.by(0.085, 0.13);
      fruit.moves = {height * 0.015, 0, 0}, fruit.tint = {1, 1, 1};
      if (lod) fruit.tube({at, add(at, d, z * 2.2)}, {z, 0}, k.at(5, 3, 3));
      else {
        fruit.tube({at, add(at, d, z * 1.2), add(at, d, z * 2)}, {z * 0.55, z, z * 0.6}, k.at(5, 3, 3));
        fruit.tint = n % 3 ? P3{0.8, 0.8, 0.8} : gold, button(fruit, add(at, d, z * 1.95), d, z * (n % 3 ? 0.65 : 1.3), 5, 0.3);
      }
    }
  }
  return k.mesh(p);
}

// ---- rosettes of thick leaves ----------------------------------------------------------------------------
/** A fleshy leaf along an arc: hollow above, a keel below, and a dark spine for a tip. */
void fleshy(Sink& out, const Arc& a, Call<double(double t)> wide, double thick, Call<P3(double t)> tint, Call<P3(double t)> moves, bool solid) {
  const int n = static_cast<int>(a.line.size()) - 1;
  const auto at = [&](int i, double off, double up) { const double w = wide(double(i) / n); return add(add(a.line[i], a.side[i], (off * w) / 2), a.up[i], up * thick * w); };
  const auto going = [&](int j) { return moves(double(j) / n); };
  const auto rows = [&](int from, double keel) {
    List<List<P3>> on;
    for (int i = 0; i <= n; i++) on.push_back({at(i, from, 0.35), at(i, 0, keel), at(i, -from, 0.35)});
    return on;
  };
  skin(out, rows(-1, 0), {.tint = [&](int j, int i) { return dyed(tint(double(j) / n), i == 1 ? 0.86 : 1.08); }, .moves = going});
  if (solid) skin(out, rows(1, -1), {.tint = [&](int j) { return dyed(tint(double(j) / n), 0.72); }, .moves = going});
}
struct Rose { Whorl w; double at, point, thick; };
const Rose& roseOf(const Species& s) {
  static const Named<Rose> ROSES{
    {"agave", {.w = {.rise = {1.45, 0.12}, .bend = {0.05, -0.35}, .long_ = {0.78, 1}, .late = 1}, .at = 0.42, .point = 1, .thick = 0.3}},
    {"aloe", {.w = {.rise = {1.3, 0.1}, .bend = {0.5, 0.75}, .long_ = {0.8, 1}, .late = 0.8}, .at = 0.12, .point = 1.1, .thick = 0.4}},
  };
  return ROSES.at(s.id);
}
/** A candelabra of red spikes over a rosette. */
void torches(Kit& k, const Plant& p, double stem) {
  Sink& flowers = k.part("flowers", {{.color = "#dd5a2a", .varies = "#e08a2e", .turns = {}, .kind = "matte"}, {}});
  const P3 stalk = ratio("#7c7a4a", "#dd5a2a");
  const int n = k.at(k.chunk > 0.7 ? 3 : 5, 3, 0);
  const double h = p.height * 0.2;
  constexpr P3 tones[] = {{1.05, 1.7, 1.2}, {1, 1.25, 1}, {0.95, 0.85, 0.9}, {0.8, 0.5, 0.7}};
  for (int i = 0; i < n; i++) {
    const double side = i ? p.crown * lerp(0.2, 0.34, roll2(k.seed, i, 80)) : 0, top = p.height * (i ? lerp(0.84, 0.95, roll2(k.seed, i, 81)) : 1), w = h * k.by(0.17, 0.27);
    const P3 o = way(i * GOLD + 0.4), foot{0, stem, 0}, elbow = add({0, (stem + top - h) * 0.55, 0}, o, side * 0.7), base = add({0, top - h, 0}, o, side);
    flowers.moves = {p.height * 0.04, 0, roll2(k.seed, i, 82)}, flowers.tint = stalk, flowers.tube({foot, elbow, base}, {w * 0.4, w * 0.3, w * 0.25}, 3);
    // (buds at the tip are red, the open flowers below them yellow)
    flowers.tube({add(base, UP, -h * 0.05), add(base, UP, h * 0.18), add(base, UP, h * 0.6), add(base, UP, h)}, {w * 0.55, w, w * 0.72, 0}, k.at(7, 4, 3), nullptr, [&](int q) { return tones[q]; });
  }
}
Mesh rosetteMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = plain(s, variant);
  Kit k(s, variant, look, lod);
  const Rose& rose = roseOf(s);
  Sink& leaves = k.part("leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = s.bark, .picture = {}, .both = true}, {}});
  const double many = s.p.at("leaves"), stem = p.height * s.p.at("stem"), flowering = s.p.at("flowers");
  const int n = static_cast<int>(round(k.at(k.by(many, many * 0.5), k.by(many * 0.62, many * 0.45), 8)));
  // the head fills what the stem and the flowers leave of its height
  double high = 0, wide = 0;
  for (const OfWhorl& l : whorl(1, 24, rose.w)) for (const P3& q : arc(l.straight(), 10).line) high = max(high, q[1]), wide = max(wide, sqrt(q[0] * q[0] + q[2] * q[2]));
  const double kx = p.crown / wide, ky = (p.height * (1 - s.p.at("stem") - flowering)) / high, broad = kx * s.p.at("wide") * k.by(1, 1.4) * k.at(1, 1.15, 1.5);
  const auto shape = [&](double t) { return broad * (t < rose.at ? lerp(0.72, 1, t / rose.at) : max(0, pow(1 - (t - rose.at) / (1 - rose.at), 0.8 * rose.point))); };
  const auto point = [&](double t) { return broad * (1 - t); };
  const P3 dark = ratio("#5a3a2c", *s.leaves[1]);
  if (stem > 0.05) {
    Sink& bark = k.part("bark", {{.color = "#8a7a62", .varies = {}, .turns = {}, .kind = "matte", .surface = "palmbark"}, {}});
    const List<P3> line = lod == 2 ? List<P3>{{0, -0.02, 0}, {0, stem * 1.2, 0}} : List<P3>{{0, -0.02, 0}, {0, stem * 0.5, 0}, {0, stem * 1.15, 0}};
    bark.tube(line, map(lod == 2 ? List<double>{1, 1} : List<double>{1.15, 0.95, 1.1}, [&](double v) { return v * p.trunk * k.by(1, 1.4); }), k.at(7, 5, 3), nullptr, [](int i) { return grey(0.6 + 0.2 * i); });
  }
  for (const OfWhorl& l : whorl(k.seed, n, rose.w)) {
    Arc a = arc(l.bent, k.at(look.facet ? 3 : 4, 2, 1));
    for (P3& q : a.line) q = {q[0] * kx + cos(l.bent.turn) * p.trunk * 0.3, stem + q[1] * ky, q[2] * kx - sin(l.bent.turn) * p.trunk * 0.3};
    const double tone = lerp(1.08, 0.78, l.age) * (0.93 + 0.14 * l.roll);
    fleshy(leaves, a, [&](double t) { return lod == 2 ? point(t) : shape(t); }, rose.thick * k.by(1, 1.35), [&](double t) { return t > 0.96 && lod < 2 ? between(dark, grey(tone), 0.5) : grey(tone * lerp(0.42, 1.04, smooth(0, 0.55, t))); }, [&](double t) { return P3{0.01 * t, 0, l.roll}; }, lod < 1);
  }
  if (flowering != 0 && lod < 2) torches(k, p, stem);
  else if (flowering != 0) k.part("flowers", {{.color = "#d9542c", .varies = {}, .turns = {}, .kind = "matte"}, {}}).tube({{0, stem, 0}, {0, p.height * 0.8, 0}, {0, p.height, 0}}, {0.01 * p.height, 0.045 * p.height, 0}, 3);
  return k.mesh(p);
}

// ---- heads of swords -------------------------------------------------------------------------------------
/** A head of stiff narrow leaves all round a middle, `low` the least they look up (-1 a whole ball). A sword has a keel, so that it catches light on one side. */
void swords(Sink& out, const P3& at, const P3& up, double r, int n, double wide, double low, uint32_t seed, double tone, double sway, const P3& dead) {
  const P3 x = square(up), y = cross(up, x);
  for (int i = 0; i < n; i++) {
    const double u = lerp(1, low, (i + 0.5) / n), a = i * GOLD, s = sqrt(max(0, 1 - u * u)), old = smooth(0.1, -0.7, u), l = r * (0.86 + 0.14 * roll2(seed, i, 1)) * lerp(1, 0.86, old), w = (wide * r) / 2;
    const P3 d = unit(add(add(add({0, 0, 0}, up, u), x, cos(a) * s), y, sin(a) * s)), c = cross(d, UP), side = c[0] * c[0] + c[1] * c[1] + c[2] * c[2] > 0.01 ? unit(c) : x, over = cross(side, d);
    const P3 own = between({1, 1, 1}, dead, old), t0 = dyed(own, tone * lerp(0.42, 0.6, u * 0.5 + 0.5)), t1 = dyed(own, tone * lerp(0.8, 1.12, u * 0.5 + 0.5)), foot = add(at, d, r * 0.08), m1{sway + 0.02, 0.01, roll2(seed, i, 2)}, m0{sway, 0, m1[2]}, face = unit(add(over, d, 0.3));
    const int f = out.count();
    out.vertex(add(foot, side, -w), unit(add(face, side, -0.5)), {0, 0}, t0, m0), out.vertex(add(foot, side, w), unit(add(face, side, 0.5)), {1, 0}, t0, m0), out.vertex(add(add(foot, d, l * 0.45), over, -w * 0.7), face, {0.5, 0.4}, t1, m0), out.vertex(add(add(foot, d, l), UP, -l * 0.06 * (1 - u)), face, {0.5, 1}, t1, m1);
    out.tri(f, f + 2, f + 3), out.tri(f + 2, f + 1, f + 3), out.tri(f, f + 1, f + 2);
  }
}
/** The same from afar, a triangle to a sword. */
void daggers(Sink& out, const P3& at, double r, int n, uint32_t seed, double tone, double sway) {
  for (int i = 0; i < n; i++) {
    const double u = lerp(0.95, -0.75, (i + 0.5) / n), a = i * GOLD + roll2(seed, i, 1), s = sqrt(1 - u * u);
    const P3 d{cos(a) * s, u, sin(a) * s}, side = unit(cross(d, UP)), n0 = unit(add(d, UP, 0.5));
    const int first = out.count();
    out.moves = {sway, 0, 0.5};
    for (const auto& [k, l, t] : {P3{-2.2 / n, 0, 0.55}, P3{2.2 / n, 0, 0.55}, P3{0, 1, 1.05}}) out.vertex(add(add(at, side, k * r), d, l * r), n0, {k, l}, grey(tone * t * lerp(0.8, 1.05, u * 0.5 + 0.5)));
    out.tri(first, first + 1, first + 2);
  }
}
/** The same as a cartoonist's burr: a ball whose faces are drawn out into points, but for those that look down farther than `low`, and turned by `turn` about the upright. */
void burr(Sink& out, const P3& at, double r, double tone, double sway, int cuts, double low, double turn, const Opt<P3>& dead = {}) {
  const mesh::Ball& b = ball(cuts);
  const auto way = [&](int i) { return turn ? about(b.ways[i], UP, turn) : b.ways[i]; };
  out.moves = {sway, 0, 0.5};
  for (const auto& face : b.faces) {
    const P3 m = unit(add(add(way(face[0]), way(face[1])), way(face[2])));
    if (m[1] < low) continue;
    const auto p = [&](int i) { return add(at, way(face[i % 3]), r * 0.42); };
    const P3 tip = add(at, m, r), t = dyed(dead && m[1] < -0.2 ? *dead : P3{1, 1, 1}, tone * lerp(0.75, 1.1, m[1] * 0.5 + 0.5));
    for (int i = 0; i < 3; i++) {
      const P3 from = p(i), to = p(i + 1), n = unit(cross(add(to, from, -1), add(tip, from, -1)));
      const int f = out.count();
      out.vertex(from, n, {0, 0}, dyed(t, 0.6)), out.vertex(to, n, {1, 0}, dyed(t, 0.6)), out.vertex(tip, n, {0.5, 1}, t), out.tri(f, f + 1, f + 2);
    }
  }
}
/** (Without its flowers it is but the ball of leaves.) */
Plant yuccaOf(const Species& s, int variant) {
  Plant p = plain(s, variant);
  if (variant % 2) p.height = p.crown * 1.42;
  return p;
}
Mesh yuccaMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = yuccaOf(s, variant);
  Kit k(s, variant, look, lod);
  Sink& leaves = k.part("leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = {}, .picture = {}, .both = true}, {}});
  const bool blooms = variant % 2 == 0, solid = !k.drawn;
  const double r = p.crown;
  const P3 dead = ratio("#a58d5c", *s.leaves[1]), at{0, r * 0.4, 0};
  if (solid && lod == 2) mass(leaves, at, {r * 0.8, 0, 0}, {0, r * 0.8, 0}, {0, 0, r * 0.8}, 0, {.tint = [](const P3&, const P3& n) { return grey(lerp(0.7, 1.05, n[1] * 0.5 + 0.5)); }});
  else if (solid) burr(leaves, at, r, 1, 0, k.at(1, 0, 0), -0.45, 0, dead);
  else swords(leaves, at, UP, r, k.at(static_cast<int>(round(k.by(110, 60))), 26, 8), k.at(k.by(0.055, 0.085), 0.12, 0.24), -0.36, k.seed, 1, 0, dead);
  if (blooms) {
    Sink& flowers = k.part("flowers", {{.color = "#f0e9d0", .varies = "#e8dcc0", .turns = {}, .kind = "matte"}, {}});
    const P3 stalk = ratio("#8a8a50", "#f0e9d0");
    const double w = p.height * k.by(0.012, 0.022), from = p.height * 0.52;
    const auto sway = [&](double t) { return P3{p.height * 0.05 * t * t, 0, 0.4}; };
    const int n = k.at(k.chunk > 0.7 ? 12 : 34, 8, 0);
    flowers.tint = stalk;
    if (lod < 2) flowers.tube({{0, at[1], 0}, {0, from, 0}, {0, p.height * 0.97, 0}}, {w, w * 0.9, w * 0.3}, k.at(5, 3, 3), [&](int i) { return sway(i / 2.0); });
    if (lod == 2) flowers.tint = {1, 1, 1}, flowers.tube({{0, at[1], 0}, {0, from, 0}, {0, from + p.height * 0.1, 0}, {0, p.height, 0}}, {w, w, p.height * 0.034, 0}, 3, nullptr, [&](int i) { return i < 2 ? stalk : P3{1, 1, 1}; });
    for (int i = 0; i < n; i++) {
      const double t = (i + 0.5) / n, reach = p.height * 0.062 * sin(lerp(0.9, 2.9, t)) * k.by(1, 1.1), z = p.height * k.by(0.021, 0.042) * k.at(1, 1.7, 1) * lerp(1.1, 0.7, t);
      const P3 o = way(i * GOLD), q = add({0, lerp(from, p.height * 0.98, t), 0}, o, reach);
      flowers.tint = grey(1.05), flowers.moves = sway(t), button(flowers, add(q, UP, -z * 0.4), unit(add(o, UP, -0.7)), z, 5, -0.5, grey(0.8)), button(flowers, q, unit(add(o, UP, 0.9)), z * 0.95, 5, 0.9, grey(0.92));
    }
  }
  return k.mesh(p);
}

struct Bough { List<P3> line; V2 r{}; };
struct Head { P3 at{}, up{}; double r = 1; };
struct Joshua { Plant plant; List<Bough> limbs; List<Head> heads; };
/** It forks each time it has flowered, and each fork turns up again. */
void fork(Joshua& j, Rng& grown, const P3& at, const P3& d, double longest, double rad, int gen) {
  const P3 bent = unit(add(d, UP, 0.55)), mid = add(at, d, longest * 0.5), end = add(mid, bent, longest * 0.5);
  const bool last = gen >= 4 || (gen >= 2 && grown.chance(gen == 2 ? 0.22 : 0.72));
  j.limbs.push_back({.line = {at, mid, end}, .r = {rad, rad * 0.82}});
  if (last) { j.heads.push_back({.at = end, .up = bent, .r = 1}); return; }
  const int n = gen == 0 ? 3 : grown.chance(0.3) ? 3 : 2;
  const P3 x = square(bent), y = cross(bent, x);
  const double a0 = grown.range(0, TAU);
  for (int i = 0; i < n; i++) {
    const double a = a0 + (double(i) / n) * TAU + grown.range(-0.35, 0.35), open = grown.range(0.55, 0.95), next = longest * grown.range(0.62, 0.86);
    fork(j, grown, end, unit(add(add(add({0, 0, 0}, bent, cos(open)), x, sin(open) * cos(a)), y, sin(open) * sin(a))), next, rad * 0.74, gen + 1);
  }
}
const Joshua& joshuaOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Joshua> joshuas;
  return joshuas.of({s.id, variant}, [&] {
    const uint32_t seed = hash(variant, s.id);
    Rng r = stream(seed, "size"), grown = stream(seed, "forks");
    const double height = r.range(s.height[0], s.height[1]), trunk = (height * s.girth) / 2, crown0 = (height * s.spread * r.range(0.92, 1.08)) / 2;
    Joshua j;
    const double sx = grown.range(-0.08, 0.08), sz = grown.range(-0.08, 0.08);
    fork(j, grown, {0, 0, 0}, unit({sx, 1, sz}), 1, 1, 0);
    double top = 0, wide = 0;
    for (const Head& h : j.heads) top = max(top, h.at[1]), wide = max(wide, sqrt(h.at[0] * h.at[0] + h.at[2] * h.at[2]));
    const double head = min(0.7, height * 0.115), ky = (height - head * 0.9) / top, kx = (crown0 - head) / wide;
    const auto to = [&](const P3& p) { return P3{p[0] * kx, p[1] * ky, p[2] * kx}; };
    for (Bough& l : j.limbs) l.line = map(l.line, to), l.r = {l.r[0] * trunk, l.r[1] * trunk};
    for (Head& h : j.heads) h.at = to(h.at), h.r = head * grown.range(0.9, 1.1);
    const Bough& bole = j.limbs[0];
    const double thick = postOf(lerp(bole.r[0] * 1.35, (bole.r[0] + bole.r[1]) / 2, clamp(MET / bole.line[1][1])), 0.55);
    j.plant = {.species = s.id, .variant = variant, .height = height, .trunk = thick, .crown = crown0, .clear = height * s.clear, .solids = {CylinderSolid{.at = {0, 0, 0}, .radius = thick, .height = bole.line[2][1]}}};
    return j;
  });
}
Mesh joshuaMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Joshua& own = joshuaOf(s, variant);
  const Plant& p = own.plant;
  const List<Bough>& limbs = own.limbs;
  const List<Head>& heads = own.heads;
  Kit k(s, variant, look, lod);
  Sink& bark = k.part("bark", {{.color = "#7d6b58", .varies = "#6b5a48", .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  Sink& leaves = k.part("leaves", {{.color = *s.leaves[1], .varies = s.leaves[0], .turns = {}, .kind = "matte", .surface = {}, .picture = {}, .both = true}, {}});
  const P3 dead = ratio("#9a8462", *s.leaves[1]);
  const auto fat = [&](double r) { return stout(r, 0.55, k.chunk); };
  const auto sway = [&](double y) { return 0.012 * p.height * pow(clamp(y / p.height), 2); };
  const int many = static_cast<int>(limbs.size()), crowns = static_cast<int>(heads.size());
  for (int q = 0; q < (lod == 2 ? 1 : many); q++) {
    const Bough& l = limbs[q];
    const List<P3> line = lod ? List<P3>{l.line[0], l.line[2]} : l.line;
    List<double> radii = lod ? List<double>{l.r[0], l.r[1]} : List<double>{l.r[0], (l.r[0] + l.r[1]) / 2, l.r[1]};
    for (std::size_t i = 0; i < radii.size(); i++) radii[i] = fat(radii[i] * (!q && !i ? 1.35 : 1));
    bark.tube(line, radii, k.at(!q ? 9 : look.facet || k.chunk > 0.7 ? 5 : 6, !q ? 5 : 3, 3), [&](int i) { return P3{sway(line[i][1]), 0, 0.5}; }, [](int i) { return grey(lerp(0.65, 1, i / 2.0)); });
  }
  if (!lod && k.drawn) {
    // last year's daggers hang down its limbs like a coat
    Sink& coat = k.part("coat", {{.color = "#9a835f", .varies = "#857052", .turns = {}, .kind = "matte", .surface = {}, .picture = {}, .both = true}, {}});
    for (int q = 0; q < many; q++) {
      const bool bole = q == many - 1;
      const Bough& l = limbs[bole ? 0 : q + 1];
      const int m = bole ? 26 : 9;
      for (int i = 0; i < m; i++) {
        const double t = (i + 0.5) / m, x = t * 2, turn = i * GOLD, rad = fat(lerp(l.r[0], l.r[1], t)), z = p.height * 0.042 * (0.8 + 0.5 * roll2(k.seed + q, i, 9));
        const int j = min(1, static_cast<int>(floor(x)));
        const P3 &a = l.line[j], &b = l.line[j + 1], d = unit(add(b, a, -1)), u = square(d), w = cross(d, u), o = add(add({0, 0, 0}, u, cos(turn)), w, sin(turn)), at = add(between(a, b, x - j), o, rad * 0.9), side = cross(d, o), tip = add(add(add(at, d, -z * 0.8), o, z * 0.42), UP, -z * 0.25);
        const int f = coat.count();
        coat.vertex(add(at, side, z * 0.16), unit(add(o, side, 0.4)), {0, 0}, grey(0.62)), coat.vertex(add(at, side, -z * 0.16), unit(add(o, side, -0.4)), {1, 0}, grey(0.62)), coat.vertex(tip, o, {0.5, 1}, grey(1.12)), coat.tri(f, f + 1, f + 2);
      }
    }
  }
  if (lod == 2) {
    const P3& forks = limbs[0].line[2];
    const int n = static_cast<int>(clamp(floor(double(80 - k.spent()) / crowns) - 1, 2, 7));
    // (a limb to each head, a flat one, or it would hang in the air)
    for (const Head& h : heads) sliver(bark, forks, h.at, limbs[0].r[1], {0.8, 0.9}, {sway(h.at[1]), 0, 0.5});
    for (int i = 0; i < crowns; i++) { const Head& h = heads[i]; daggers(leaves, h.at, h.r * 1.12, n, k.seed + i, lerp(0.85, 1.08, smooth(0.4, 1, h.at[1] / p.height)), sway(h.at[1])); }
    return k.mesh(p);
  }
  const int each = static_cast<int>(floor((k.at(2900, 690, 0) - k.spent()) / 3.0 / crowns));
  for (int i = 0; i < crowns; i++) {
    const Head& h = heads[i];
    const P3 at = add(h.at, h.up, h.r * 0.05);
    const double tone = lerp(0.85, 1.08, smooth(0.4, 1, h.at[1] / p.height));
    // (the living ones twice, the lesser with their points in the gaps of the others)
    if (!k.drawn && !lod) burr(leaves, at, h.r * 1.05, tone, sway(h.at[1]), 0, -0.8, 0, dead), burr(leaves, at, h.r * 0.92, tone * 0.92, sway(h.at[1]), 0, -0.2, 1.12);
    else swords(leaves, at, h.up, h.r, min(k.at(static_cast<int>(round(k.by(64, 38))), 14, 5), max(5, each)), k.at(k.by(0.085, 0.12), k.by(0.2, 0.42), 0.4), -0.92, k.seed + i, tone, sway(h.at[1]), dead);
  }
  return k.mesh(p);
}
}  // namespace

const Grower& saguaro() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return saguaroOf(s, variant).plant; }, .mesh = saguaroMesh};
  return grower;
}
const Grower& barrel() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return plain(s, variant, true); }, .mesh = barrelMesh};
  return grower;
}
const Grower& pricklypear() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return padsOf(s, variant).plant; }, .mesh = padsMesh};
  return grower;
}
const Grower& rosette() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return plain(s, variant); }, .mesh = rosetteMesh};
  return grower;
}
const Grower& yucca() {
  static const Grower grower{.plant = yuccaOf, .mesh = yuccaMesh};
  return grower;
}
const Grower& joshua() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return joshuaOf(s, variant).plant; }, .mesh = joshuaMesh};
  return grower;
}

}  // namespace env::flora::low
