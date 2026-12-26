#include "mesh.h"
#include "../maths.h"
#include "../surface/ids.h"
#include "body.h"
#include "cut.h"
#include "dress.h"
#include "ore.h"
#include "thin.h"

namespace env::rocks {
namespace {
Hand handOf(const Look& l) {
  const bool ink = l.surface == "ink";
  return {.fine = l.facet ? 0 : l.rough * (ink ? 0.5 : 1), .wave = l.facet ? 0 : (0.15 + 0.85 * l.rough) * (ink ? 0.5 : 1), .bold = 1 + 1.1 * l.chunk * l.chunk + (l.facet ? 0.6 : 0), .wear = l.facet ? 0.05 : ink ? 0.6 : 1, .soft = l.facet || ink ? 0 : l.chunk * (1.1 - l.rough) * 0.24};
}
/** Two faces that turn from one another by more than this keep an edge between them: its cosine. */
double creaseOf(const Look& l) { return l.surface == "ink" ? 0.88 : 0.8 - 0.35 * l.chunk; }
/** Triangles for each level at the most; the finest by how much of life the look has in it. */
const P3& budgetOf(std::string_view form) {
  static const Named<P3> all{{"boulder", {2800, 420, 54}}, {"cobble", {360, 80, 24}}, {"shard", {220, 60, 24}}, {"slab", {2400, 420, 54}}, {"iceblock", {1800, 360, 54}}, {"drift", {900, 240, 48}}, {"floe", {1800, 360, 54}}, {"hoodoo", {5000, 500, 58}}, {"tor", {5200, 520, 60}}, {"outcrop", {5200, 520, 60}}, {"crag", {5600, 540, 60}}, {"coralrock", {4200, 480, 56}}, {"column", {6000, 700, 58}}, {"crystal", {600, 400, 56}}, {"iceshard", {240, 140, 40}}, {"rubble", {1600, 180, 40}}, {"shingle", {1600, 260, 40}}, {"drystone", {1600, 260, 40}}};
  static const P3 great{6800, 560, 60};
  const P3* own = all.find(form);
  return own ? *own : great;
}
int most(std::string_view form, const Look& l, int lod) {
  const P3& b = budgetOf(form);
  const double share = l.facet ? 0.055 : 0.25 + 0.75 * l.rough;
  return static_cast<int>(lod == 0 ? round(l.facet ? 40 + b[0] * share : b[0] * share) : lod == 1 ? round(b[1] * (l.facet ? 0.4 : 1)) : b[2]);
}

/** Square metres of skin its bones have, near enough, from a lattice of a few hundred places: how often it is crossed. */
double skinArea(const Bones& b) {
  constexpr int N = 13;
  const P3 low{b.reach[0], b.low, b.reach[1]}, step{(b.reach[2] - b.reach[0]) / N, (b.size[1] - b.low) / N, (b.reach[3] - b.reach[1]) / N};
  std::array<int, N * N * N> on{};
  P3 cut{0, 0, 0};
  for (int o = 0; o < N * N * N; o++) {
    const double x = low[0] + ((o % N) + 0.5) * step[0], y = low[1] + (((o / N) % N) + 0.5) * step[1], z = low[2] + ((o / N / N) + 0.5) * step[2];
    for (const Part& p : b.parts) if (y < p.top && within(p.walls, x, y, z) < 0 && within(p.roof, x, y, z) < 0 && !some(p.faces, [&](const Face& f) { return f.d(x, y, z) > 0; })) on[o] = 1;
  }
  for (int o = 0; o < N * N * N; o++) for (const auto& [a, w, i] : {std::array{0, 1, o % N}, std::array{1, N, (o / N) % N}, std::array{2, N * N, o / N / N}}) cut[a] += (i == N - 1 ? on[o] : on[o] ^ on[o + w]) + (i == 0 ? on[o] : 0);
  // (as many as it has with its joints in, which is what counts)
  return max(1.15 * (cut[0] * step[1] * step[2] + cut[1] * step[0] * step[2] + cut[2] * step[0] * step[1]), step[0] * step[2] * N);
}
/**
 * Drawn in or out to be exactly as wide over the ground as the rock says it is, and as high: what is over its highest level
 * top, if it has one, for that one is to stay where it is. It is the rim that gives and not the middle, so that what is
 * seen stays where the bones have it, and with it what stops one and what is drawn from farther off.
 */
void sized(Skin& s, const Bones& b) {
  Doubles& at = s.at;
  const auto& tri = s.tri;
  P3 lo{INF, 0, INF}, hi{-INF, 0, -INF};
  const auto see = [&](double x, double y, double z) { lo[0] = min(lo[0], x), hi[0] = max(hi[0], x), lo[2] = min(lo[2], z), hi[2] = max(hi[2], z), hi[1] = max(hi[1], y); };
  for (std::size_t i = 0; i < tri.size(); i++) {
    const std::size_t p = std::size_t{tri[i]} * 3, q = std::size_t{tri[i % 3 == 2 ? i - 2 : i + 1]} * 3;
    const double u = at[p + 1], v = at[q + 1];
    if (u >= 0) see(at[p], u, at[p + 2]);
    if ((u < 0) != (v < 0)) see(at[p] + ((at[q] - at[p]) * u) / (u - v), 0, at[p + 2] + ((at[q + 2] - at[p + 2]) * u) / (u - v));
  }
  double base = 0;
  for (const Rock::Top& t : b.tops) base = max(base, t.y);
  const double give = 0.04 / b.size[1], k0 = clamp(b.size[1] / hi[1], 1 - give, 1 + give), over = b.size[1] - base, ky = over < 0.05 * b.size[1] ? 1 : clamp(over / (hi[1] * k0 - base), 0.4, 3);
  // (what is far from its size, a pebble cut too coarsely, is drawn in as a whole, or its rim would be folded)
  const auto to = [](double v, double out, double size) { return abs(size / out - 1) < 0.25 ? v + (size - out) * (v / out) * (v / out) * (v / out) : (v * size) / out; };
  for (std::size_t p = 0; p < at.size(); p += 3) {
    for (const int a : {0, 2}) at[p + a] = at[p + a] < 0 ? to(at[p + a], lo[a], -b.size[a] / 2) : to(at[p + a], hi[a], b.size[a] / 2);
    if (at[p + 1] <= 0) continue;
    if (base == 0) at[p + 1] = to(at[p + 1], hi[1], b.size[1]);
    else if ((at[p + 1] *= k0) > base) at[p + 1] = base + (at[p + 1] - base) * ky;
  }
}
/** What was meant to be level drawn back to its level, where a skin of few triangles had sagged into a crack beside it. */
void levelled(Skin& s, const Bones& b, double reach) {
  Doubles& at = s.at;
  for (const Rock::Top& t : b.tops) if (some(b.parts, [&](const Part& p) { return p.top == t.y; })) for (std::size_t p = 0; p < at.size(); p += 3) {
    const double off = at[p + 1] - t.y;
    if (abs(off) < min(0.45, t.y * 0.25) && offRing(t.outline, at[p], at[p + 2]) < reach) at[p + 1] = t.y + off * 0.3;
  }
}
/** Planes that take the edges off round the upper faces of a piece. */
Planes bevels(const Cut& c, const Planes& p, double by) {
  // (each by a little more or less, or four planes would meet in a point)
  struct Side { int a, b, of; };
  Planes out;
  List<Side> sides;
  std::map<std::pair<int, int>, std::size_t> where;
  for (const Cut::Face& f : c.faces) for (std::size_t i = 0; i < f.ring.size(); i++) {
    const int a = f.ring[i], b = f.ring[(i + 1) % f.ring.size()];
    if (const auto [it, fresh] = where.try_emplace({a, b}, sides.size()); fresh) sides.push_back({a, b, f.of});
    else sides[it->second].of = f.of;
  }
  for (const Side& s : sides) {
    const auto it = where.find({s.b, s.a});
    if (it == where.end()) continue;
    const int f = s.of, g = sides[it->second].of;
    if (g < f || f < 0 || p[f][1] + p[g][1] < 0.6) continue;
    const P3 n{p[f][0] + p[g][0], p[f][1] + p[g][1], p[f][2] + p[g][2]}, &q = c.at[s.a];
    const double l = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    out.push_back({n[0] / l, n[1] / l, n[2] / l, (n[0] * q[0] + n[1] * q[1] + n[2] * q[2]) / l - by * (0.8 + 0.09 * ((f * 3 + g) % 5))});
  }
  return out;
}
/** Pieces cut by planes, each shut in itself, as one skin; its field is true as far as `reach` from any of them. */
Skin pieced(const List<Planes>& pieces, double bevel, const Rect& r, double reach) {
  // (which pieces are about a place: a column has two hundred beside it, of which ten matter)
  constexpr int N = 24;
  struct One { Rect box; double top; Planes planes; };
  struct About { Rect r; List<One> all; std::array<List<int>, N * N> at; };
  const auto about = std::make_shared<About>();
  about->r = r;
  const auto cell = [](double v, double lo, double hi) { return static_cast<int>(clamp(floor(((v - lo) / (hi - lo)) * N), 0, N - 1)); };
  Skin skin;
  for (const Planes& p : pieces) {
    Cut c = cutBy(p);
    Ring plan;
    One one{{}, -INF, {}};
    for (const Cut::Face& f : c.faces) {
      for (const int i : f.ring) plan.push_back({c.at[i][0], c.at[i][2]}), one.top = max(one.top, c.at[i][1]);
      if (f.of >= 0) one.planes.push_back(p[f.of]);
    }
    one.box = boxOf(plan);
    const Rect g = grown(one.box, reach);
    for (int i = cell(g[0], r[0], r[2]); i <= cell(g[2], r[0], r[2]); i++) for (int k = cell(g[1], r[1], r[3]); k <= cell(g[3], r[1], r[3]); k++) about->at[k * N + i].push_back(static_cast<int>(about->all.size()));
    about->all.push_back(std::move(one));
    if (bevel != 0) {
      Planes more = p;
      append(more, bevels(c, p, bevel));
      c = cutBy(more);
    }
    List<int> to(c.at.size(), -1);
    const auto put = [&](int i) {
      if (to[i] < 0) to[i] = static_cast<int>(skin.at.size() / 3), append(skin.at, c.at[i]);
      skin.tri.push_back(static_cast<uint32_t>(to[i]));
    };
    for (const Cut::Face& f : c.faces) for (std::size_t i = 1; i + 1 < f.ring.size(); i++) put(f.ring[0]), put(f.ring[i]), put(f.ring[i + 1]);
  }
  skin.near = [about, cell](double x, double y, double z) {
    const Rect& r = about->r;
    double d = 1e9;
    for (const int i : about->at[cell(z, r[1], r[3]) * N + cell(x, r[0], r[2])]) {
      const One& o = about->all[i];
      const Rect& b = o.box;
      if (max(b[0] - x, x - b[2], b[1] - z, z - b[3], y - o.top) < d) d = min(d, within(o.planes, x, y, z));
    }
    return d;
  };
  return skin;
}

Paint paintOf(const RockForm& form, const Str& stone, bool loose) {
  if (form.of && *form.of == "crystal") return {.color = "#8ecfe0", .varies = "#b59be2", .turns = {}, .kind = "glass", .surface = {}, .picture = {}, .both = {}};
  const Str id = orElse(form.of, stone);
  const SurfaceInfo& s = surface::surfaceInfo(id);
  // Stone that keeps nothing of its beds and joints once it has lain about by itself. (Slate still splits, and lava has its holes.)
  const bool worn = includes<Str>({"granite", "limestone", "sandstone", "redrock", "basalt", "chalk"}, id);
  return {.color = s.color, .varies = s.varies, .turns = {}, .kind = id == "ice" || id == "glacier" ? "ice" : "matte", .surface = loose && worn ? "fieldstone" : id, .picture = {}, .both = {}};
}
}  // namespace

Mesh meshOf(const Str& id, int variant, const Str& stone, const RockOptions& o) {
  const int lod = o.lod;
  const RockForm& form = rockForm(id);
  const Str shape = orElse(form.like, id);
  const Bones& b = bonesOf(id, variant);
  const Paint paint = paintOf(form, stone, b.loose);
  const Nature& k = natureOf(orElse(form.of, stone));
  const int budget = most(shape, o.look, lod);
  const uint32_t seed = hash(variant, id + "/stone");
  const double X = b.size[0], H = b.size[1], Z = b.size[2];
  Skin skin;
  Field d, bed = [](double, double, double) { return 0.0; };
  // cells for more triangles than are to be left; its joints lie where they do near by at every level
  const double raw = max(1.25 * most(shape, o.look, 0), budgetOf(shape)[0] * 0.9, 3000), fine = sqrt((skinArea(b) * 2) / raw), cell = fine * P3{1, 1.4, 1.5}[lod];
  // a heap of pieces is drawn piece by piece near by, and farther off as one skin over them all
  const List<Planes>* list = nullptr;
  if (lod == 0) list = b.pieces ? &*b.pieces : nullptr;
  else if (b.fewer[lod - 1]) list = &*b.fewer[lod - 1];
  else if (b.pieces && static_cast<int>(b.pieces->size()) * 24 < max(budget, 120)) list = &*b.pieces;
  if (list) skin = pieced(*list, id == "column" && lod == 0 && !o.look.facet && o.look.rough > 0.5 ? b.unit * 0.05 : 0, b.reach, min(X, H, Z) * 0.45), d = skin.near;
  else {
    const Body f = bodyOf(b, k, handOf(o.look), seed, fine);
    const double flat = min(1, (H * 0.5) / cell);
    Skin all = skinOf(f.d, {b.reach[0], b.low, b.reach[1]}, {b.reach[2], H * 1.04 + 0.05, b.reach[3]}, {cell, cell * max(0.35, flat), cell}, f.slack * 0.7 + cell * 0.3);
    if (!b.pieces) all = whole(std::move(all), b.low * 0.3);
    skin = thinned(all, budget, [&](double, double y) { return y < -0.1 * H && y > b.low * 0.9 ? 0.1 : 1.0; }), d = all.near, bed = f.bed;
  }
  sized(skin, b);
  if (!list) levelled(skin, b, cell);
  Opt<Lode> lode;
  Bytes lace;
  if (o.ore) {
    lode.emplace(lodeOf(*o.ore, id, variant, b.size));
    Laced l = laced(*lode, skin, lod == 0 && !o.look.facet ? 1 : 0, lod == 2);
    skin = std::move(l.skin), lace = std::move(l.of);
  }
  const double s = min(X, H, Z), e1 = s * 0.05, e2 = s * 0.16, e3 = s * 0.42, stripes = k.stripes;
  const bool floats = form.floats && *form.floats, glow = paint.kind == "ice" || paint.kind == "glass";
  const auto own = [&](double x, double y, double z) { return min(d(x, y, z), floats ? 1e9 : y + e2 * 0.5); };
  const auto shut = [](double a, double e) { return clamp(1 - a / e); };
  const auto tint = [&](double x, double y, double z, double nx, double ny, double nz) -> P3 {
    const double dark = 0.3 * shut(own(x + nx * e1, y + ny * e1, z + nz * e1), e1) + 0.35 * shut(own(x + nx * e2, y + ny * e2, z + nz * e2), e2) + 0.3 * shut(own(x + nx * e3, y + ny * e3, z + nz * e3), e3);
    const double edge = clamp(1 + d(x - nx * e2, y - ny * e2, z - nz * e2) / e2, 0, 1), band = stripes != 0 ? 1 - stripes * (0.5 + 0.5 * bed(x, y, z)) : 1, v = clamp((0.92 - 0.72 * dark + 0.1 * edge) * band, 0.12, 1);
    // (light that has gone through ice comes out bluer: its cracks are blue, not black)
    if (glow) return {clamp(v - 0.45 * dark, 0.1, 1), clamp(v - 0.1 * dark, 0.2, 1), clamp(v + 0.12 * dark, 0.3, 1)};
    return {v, v, v};
  };
  Dressing how{.crease = list ? (id == "shingle" ? 0.2 : 0.94) : creaseOf(o.look), .facet = o.look.facet, .smooth = {}, .tint = tint};
  if (!list && o.look.surface != "ink") how.smooth.emplace(Dressing::Smooth{d, cell, clamp(1.15 - o.look.rough * 1.6)});
  Group group{.name = id, .layer = paint.kind == "ice" ? "ice" : "rock", .parts = {}, .palette = {}};
  Mesh mesh;
  if (lode) {
    Parted p = parted(dressed(skin, how), lace, *lode, paint, o.look.facet);
    group.parts = std::move(p.parts), mesh.paints = std::move(p.paints);
  } else group.parts["stone"] = dressed(skin, how), mesh.paints["stone"] = paint;
  mesh.groups.push_back(std::move(group)), mesh.triangles = static_cast<int>(skin.tri.size() / 3), mesh.lod = lod;
  return mesh;
}

}  // namespace env::rocks
