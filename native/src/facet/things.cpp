#include "things.h"
#include "../flora/trees/crown.h"
#include "../flora/trees/index.h"
#include "../flora/trees/wood.h"
#include "../mesh/around.h"
#include "../mesh/build.h"
#include "../rng.h"
#include "../scatter/index.h"

namespace env::facet {
namespace {
uint8_t byte(double v) { return v <= 0 ? 0 : v >= 1 ? 255 : static_cast<uint8_t>(round(v * 255)); }
int16_t short_(double v) { return static_cast<int16_t>(round(clamp(v, -1, 1) * 32767)); }

/** Numbers to a paint; and what a corner of wood has among leaves, as it is kept. */
constexpr int MANY = 20;
constexpr float AT_STALK[2] = {static_cast<float>(flora::trees::STALK[0]), static_cast<float>(flora::trees::STALK[1])};
void paintInto(Doubles& to, const Paint& p) {
  for (int s = 0; s < 4; s++) {
    // (a season without leaves is given the colour they had last or will have next, so that none turns black as it goes)
    Str c = p.color;
    double there = 1;
    if (p.turns) {
      const auto& t = *p.turns;
      // (a haze of twigs is half of it air)
      there = !t[s] ? 0 : *t[s] == flora::trees::HAZE ? 0.5 : 1;
      for (const int k : {0, 3, 1, 2}) if (t[(s + k) % 4]) { c = *t[(s + k) % 4]; break; }
    }
    append(to, flora::trees::linearOf(c)), to.push_back(there);
  }
  const P3 own = flora::trees::linearOf(p.color), other = p.varies ? flora::trees::linearOf(*p.varies) : own;
  // (how much lighter another one is goes for every season; how much greener only so far, or heather, that is told by its flowers, would be green in spring as nothing is)
  const auto light = [](const P3& c) { return max(c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, 1e-3); };
  const double by = light(other) / light(own);
  for (int e = 0; e < 3; e++) to.push_back(clamp(other[e] / max(own[e], 1e-3), by * 0.78, by * 1.28));
  to.push_back(p.kind == "leaf" ? 1 : p.kind == "glow" ? 2 : p.kind == "ice" || p.kind == "glass" ? 3 : 0);
}
/** Corners as they come: where they are, how they sway, the sum of how their triangles face and are tinted, and by which of the paints. */
struct Heap {
  Floats at, sway;
  List<P3> way, tint, first;
  List<int> times, paint, index;
};
ThingFacets told(const Heap& h, Doubles paints) {
  ThingFacets o;
  o.paints = std::move(paints), o.at = h.at;
  for (std::size_t v = 0; v < h.paint.size(); v++) {
    const P3 way = mesh::unit(h.way[v]);
    o.sway.push_back(byte(h.sway[v * 3] / SWAYS)), o.sway.push_back(byte(h.sway[v * 3 + 1] * 4)), o.sway.push_back(byte(h.sway[v * 3 + 2]));
    for (int e = 0; e < 3; e++) o.normal.push_back(short_(way[e])), o.tint.push_back(byte(h.tint[v][e] / h.times[v] * 128 / 255));
    o.tint.push_back(static_cast<uint8_t>(h.paint[v]));
    o.wide = max(o.wide, sqrt(h.at[v * 3] * h.at[v * 3] + h.at[v * 3 + 2] * h.at[v * 3 + 2])), o.high = max(o.high, h.at[v * 3 + 1]);
  }
  // (the cloth of a triangle is laid by its first corner: the one that looks most as the triangle itself does, or it is drawn out into stripes)
  for (std::size_t t = 0; t < h.index.size(); t += 3) {
    const std::array<int, 3> v{h.index[t], h.index[t + 1], h.index[t + 2]};
    const auto spot = [&](int e, int q) { return static_cast<double>(o.at[v[e] * 3 + q]); };
    const P3 g = mesh::cross({spot(1, 0) - spot(0, 0), spot(1, 1) - spot(0, 1), spot(1, 2) - spot(0, 2)}, {spot(2, 0) - spot(0, 0), spot(2, 1) - spot(0, 1), spot(2, 2) - spot(0, 2)});
    const auto by = [&](int e) { return abs(o.normal[v[e] * 3] * g[0] + o.normal[v[e] * 3 + 1] * g[1] + o.normal[v[e] * 3 + 2] * g[2]); };
    const double a = by(0), b = by(1), c = by(2);
    const int e = b > a && b >= c ? 1 : c > a ? 2 : 0;
    for (int q = 0; q < 3; q++) o.index.push_back(static_cast<uint16_t>(v[(e + q) % 3]));
  }
  return o;
}
/** How much a stone's tone may be another than that of the next it lies on. */
constexpr double STONES = 0.62;
/** Of what is laid of many stones, a dry wall or a cairn, each has a tone of its own: they are told apart by having no corner in common. */
void stoned(Heap& h) {
  std::map<P3, int> spots;
  List<int> spot, of;
  for (std::size_t v = 0; v < h.paint.size(); v++) spot.push_back(spots.try_emplace(P3{h.at[v * 3], h.at[v * 3 + 1], h.at[v * 3 + 2]}, static_cast<int>(spots.size())).first->second);
  for (std::size_t i = 0; i < spots.size(); i++) of.push_back(static_cast<int>(i));
  const auto root = [&](int i) { while (of[i] != i) i = of[i] = of[of[i]]; return i; };
  for (std::size_t t = 0; t < h.index.size(); t += 3) for (const int e : {1, 2}) { const int a = root(spot[h.index[t]]), b = root(spot[h.index[t + e]]); of[max(a, b)] = min(a, b); }
  std::map<int, int> nth;
  for (const int s : spot) nth.try_emplace(root(s), static_cast<int>(nth.size()));
  const int all = static_cast<int>(nth.size());
  if (all < 3) return;
  for (std::size_t v = 0; v < h.paint.size(); v++) {
    const int n = nth.at(root(spot[v]));
    const double tone = 1 + (roll2(all, n, 1) - 0.5) * STONES, warm = (roll2(all, n, 2) - 0.5) * 0.16;
    h.tint[v][0] *= tone * (1 + warm), h.tint[v][1] *= tone, h.tint[v][2] *= tone * (1 - warm);
  }
}
/** How far a stem that is seen from afar goes into the ground, for there that is laid out more coarsely than what stands on it; and how much thicker it is than it is. Of its height. */
constexpr double ROOTED = 0.03, STOUT = 0.006;
}  // namespace

ThingFacets thingFacets(const Mesh& mesh, bool stone) {
  Heap h;
  Doubles paints;
  std::map<std::array<double, 8>, int> had;
  for (const auto& [name, p] : mesh.paints) {
    const int own = static_cast<int>(paints.size()) / MANY;
    const bool hard = p.kind != "leaf" && !p.turns;
    int bole = -1;
    paintInto(paints, p);
    for (const Group& g : mesh.groups) {
      const Buffers* b = g.parts.find(name);
      if (!b) continue;
      const int many = static_cast<int>(b->index ? b->index->size() : b->position.size() / 3);
      for (int t = 0; t < many; t += 3) {
        bool stalk = p.turns.has_value();
        std::array<int, 3> from{}, c{};
        for (int e = 0; e < 3; e++) from[e] = b->index ? static_cast<int>((*b->index)[t + e]) : t + e, stalk = stalk && b->uv[from[e] * 2] == AT_STALK[0] && b->uv[from[e] * 2 + 1] == AT_STALK[1];
        // (from afar the wood is laid in with the leaves, and does not turn with them)
        if (stalk && bole < 0) { Paint wood; wood.color = p.color, wood.kind = "matte", bole = static_cast<int>(paints.size()) / MANY, paintInto(paints, wood); }
        const auto place = [&](int v) { return P3{b->position[v * 3], b->position[v * 3 + 1], b->position[v * 3 + 2]}; };
        if (place(from[0]) == place(from[1]) || place(from[1]) == place(from[2]) || place(from[2]) == place(from[0])) continue;
        for (int e = 0; e < 3; e++) {
          const int v = from[e];
          const P3 way{b->normal[v * 3], b->normal[v * 3 + 1], b->normal[v * 3 + 2]};
          std::array<double, 8> k{0, 0, 0, 0, 0, 0, double(stalk ? bole : own), 0};
          for (int q = 0; q < 3; q++) k[q] = b->position[v * 3 + q], k[q + 3] = b->sway ? double((*b->sway)[v * 3 + q]) : 0;
          // (the two sides of a leaf are two corners in one place; and so are the sides of what has edges, or its light and the cloth on it would go round them)
          const auto add = [&] {
            const auto [it, fresh] = had.try_emplace(k, static_cast<int>(h.paint.size()));
            if (fresh) { for (int q = 0; q < 3; q++) h.at.push_back(k[q]), h.sway.push_back(k[q + 3]); h.way.push_back({}), h.tint.push_back({}), h.times.push_back(0), h.paint.push_back(stalk ? bole : own), h.first.push_back(way); }
            return it->second;
          };
          int at = add();
          const auto along = [&](const P3& w) { return w[0] * way[0] + w[1] * way[1] + w[2] * way[2]; };
          if (hard) for (int side = 1; side < 6 && along(h.first[at]) < 0.6; side++) k[7] = side, at = add();
          else if (along(h.way[at]) < 0) k[7] = 1, at = add();
          for (int q = 0; q < 3; q++) h.way[at][q] += way[q], h.tint[at][q] += b->color[v * 3 + q];
          h.times[at]++, c[e] = at;
        }
        append(h.index, c);
      }
    }
  }
  if (stone) stoned(h);
  return told(h, std::move(paints));
}

ThingFacets farFacets(const Mesh& mesh, uint32_t seed) {
  // (what it is of: the paint that covers the most, seen from the side)
  const Paint* most = nullptr;
  const Buffers* shape = nullptr;
  double best = 0;
  P3 tint{};
  for (const auto& [name, p] : mesh.paints) for (const Group& g : mesh.groups) if (const Buffers* b = g.parts.find(name)) {
    const int many = static_cast<int>(b->index ? b->index->size() : b->position.size() / 3);
    double all = 0;
    P3 sum{};
    for (int t = 0; t < many; t += 3) {
      std::array<P3, 3> c{};
      P3 own{};
      for (int e = 0; e < 3; e++) { const int v = b->index ? static_cast<int>((*b->index)[t + e]) : t + e; for (int q = 0; q < 3; q++) c[e][q] = b->position[v * 3 + q], own[q] += b->color[v * 3 + q] / 3; }
      const P3 n = mesh::cross({c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]}, {c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]});
      const double area = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
      all += area;
      for (int q = 0; q < 3; q++) sum[q] += own[q] * area;
    }
    if (all > best) best = all, most = &p, shape = b, tint = {sum[0] / all, sum[1] / all, sum[2] / all};
  }
  Heap h;
  Doubles paints;
  if (!shape) return {};
  paintInto(paints, *most);
  // (a dozen triangles with half of them gone are no haze of twigs)
  for (int s = 0; s < 4; s++) if (paints[s * 4 + 3] > 0) paints[s * 4 + 3] = 1;
  // (the wood of a tree is laid in with its leaves: what is not of that is its crown)
  const auto& at = shape->position;
  const bool turns = most->turns.has_value();
  const auto wood = [&](std::size_t v) { return turns && shape->uv[v / 3 * 2] == AT_STALK[0] && shape->uv[v / 3 * 2 + 1] == AT_STALK[1]; };
  double low = INF, high = -INF, bends = 0, crown = INF;
  for (std::size_t v = 0; v < at.size(); v += 3) if (!wood(v)) crown = min(crown, at[v + 1]);
  for (std::size_t v = 0; v < shape->position.size(); v += 3) low = min(low, shape->position[v + 1]), high = max(high, shape->position[v + 1]), bends = max(bends, shape->sway ? double((*shape->sway)[v]) : 0);
  low = max(low, 0);
  // (one whose leaves begin near the ground is a bush, and that lies on it)
  const bool clad = crown > low + 0.04 * high && crown < high, tree = clad && crown > 0.15 * high;
  if (tree) low = crown;
  constexpr double AT[2] = {0.22, 0.6}, FROM[4] = {0, 0.42, 0, 0.88}, TO[4] = {0.5, 0.8, 0.12, 1};
  // as wide as it is there for the most part, and its middle where that has it; and so at its foot and at its top
  std::array<P3, 4> ring{};
  std::array<double, 4> wide{};
  for (int r = 0; r < 4; r++) {
    double n = 0;
    P3 mid{};
    const auto in = [&](std::size_t v) { if (clad && wood(v)) return false; const double k = max(0, shape->position[v + 1] - low) / max(high - low, 1e-6); return k >= FROM[r] && k <= TO[r]; };
    for (std::size_t v = 0; v < shape->position.size(); v += 3) if (in(v)) mid[0] += shape->position[v], mid[2] += shape->position[v + 2], n++;
    if (n > 0) mid[0] /= n, mid[2] /= n;
    double sum = 0;
    for (std::size_t v = 0; v < shape->position.size(); v += 3) if (in(v)) { const double x = shape->position[v] - mid[0], z = shape->position[v + 2] - mid[2]; sum += x * x + z * z; }
    ring[r] = mid, wide[r] = n > 0 ? 1.25 * sqrt(sum / n) : 0;
  }
  // (what sits wide on the ground has a flat foot, as a clump of box does, and no point to stand on, and nor has a clump of sedge or a fern; and what is wide at the top is flatter there)
  const bool stem = !clad && (low > 0.05 * high || (high > 2 && wide[2] < 0.5 * wide[1])), flat = clad || stem || wide[2] > 0.6 * wide[0] || (most->kind == "leaf" && high > 0.6 && wide[1] > 0.35 * high);
  const int SIDES = tree || stem ? 4 : 5;
  ring[0][1] = stem ? 0 : tree ? low : flat ? low - ROOTED * high : lerp(low, high, AT[0]), ring[1][1] = lerp(low, high, lerp(AT[1], 0.86, clamp((wide[3] / max(wide[1], 1e-6) - 0.3) / 0.4)));
  // (the higher its crown begins the narrower its foot)
  if (stem) wide[0] = 0.62 * wide[1], wide[1] *= 1.12, ring[1][1] = 0.48 * high, ring[0] = {ring[1][0], 0, ring[1][2]};
  if (flat && !stem && !tree && most->kind == "leaf") wide[0] = max(wide[0], 0.85 * wide[1]);
  if (tree) ring[1][1] = lerp(low, high, 0.52), wide[0] *= 0.86, wide[1] *= 1.06;
  const auto put = [&](double x, double y, double z, int paint = 0) { append(h.at, P3{x, y, z}), append(h.sway, P3{bends * (y / high) * (y / high), 0, 0.5}), h.way.push_back({}), h.tint.push_back({}), h.times.push_back(0), h.paint.push_back(paint); };
  const auto tri = [&](int a, int b, int c, double light, const P3& of) {
    P3 p{}, q{};
    for (int e = 0; e < 3; e++) p[e] = h.at[b * 3 + e] - h.at[a * 3 + e], q[e] = h.at[c * 3 + e] - h.at[a * 3 + e];
    const P3 way = mesh::unit(mesh::cross(p, q));
    for (const int v : {a, b, c}) { for (int e = 0; e < 3; e++) h.way[v][e] += way[e], h.tint[v][e] += of[e] * light; h.times[v]++, h.index.push_back(v); }
  };
  /** Three sides that end in a point. */
  const auto spike = [&](const P3& from, const P3& to, double thick, int paint, const P3& of) {
    const int first = static_cast<int>(h.paint.size());
    const double turn = roll2(seed, first, 7);
    for (int i = 0; i < 3; i++) { const double a = (i + turn) / 3 * TAU; put(from[0] + cos(a) * thick, from[1], from[2] + sin(a) * thick, paint); }
    put(to[0], to[1], to[2], paint);
    for (int i = 0; i < 3; i++) tri(first + i, first + 3, first + (i + 1) % 3, 1, of);
  };
  if (stem && !turns && shape == mesh.groups[0].parts.find("bark")) {
    const P3 foot{ring[2][0], -ROOTED * high, ring[2][2]};
    const double thick = 0.7 * wide[2] + STOUT * high;
    spike(foot, {ring[1][0], high, ring[1][2]}, thick, 0, tint);
    for (int i = 0; i < 2; i++) {
      const double a = (i * 0.5 + 0.3 * roll2(seed, i, 8)) * TAU, from = high * (0.42 + 0.16 * i), k = 1.3 * wide[1];
      spike({lerp(foot[0], ring[1][0], from / high), from, lerp(foot[2], ring[1][2], from / high)}, {ring[1][0] + cos(a) * k, from + 0.32 * high, ring[1][2] + sin(a) * k}, 0.5 * thick, 0, tint);
    }
    return told(h, std::move(paints));
  }
  for (int r = 0; r < 2; r++) for (int i = 0; i < SIDES; i++) {
    const double a = (i + r * 0.5 + (roll2(seed, i, r) - 0.5) * 0.6) / SIDES * TAU, k = wide[r] * (0.78 + 0.44 * roll2(seed, i, r + 2));
    put(ring[r][0] + cos(a) * k, ring[r][1] + (flat && !tree && !r ? 0 : (roll2(seed, i, r + 4) - 0.5) * (stem ? 0.34 : tree && !r ? 0.12 : 0.2) * (high - low)), ring[r][2] + sin(a) * k);
  }
  // (its top stands over one side of it: a row of points is a fence)
  { const double a = roll2(seed, 0, 6) * TAU, k = stem ? 0.42 * wide[1] : tree ? 0.25 * wide[1] : 0; put(ring[1][0] + cos(a) * k, high, ring[1][2] + sin(a) * k); }
  // (its foot, that nothing shows under it)
  put(ring[0][0], low, ring[0][2]);
  for (int i = 0; i < SIDES; i++) {
    const int n = (i + 1) % SIDES;
    if (!flat) tri(2 * SIDES + 1, i, n, 0.72, tint);
    tri(i, SIDES + i, n, stem ? 0.3 : 0.92, tint), tri(n, SIDES + i, SIDES + n, stem ? 0.5 : 1, tint), tri(SIDES + i, 2 * SIDES, SIDES + n, stem ? 0.75 : 1.1, tint);
  }
  if (tree) {
    tri(0, 1, 2, 0.6, tint), tri(0, 2, 3, 0.6, tint);
    // its stem: as thick as it is over its foot, and it ends within the crown
    P3 foot{}, own{};
    double n = 0, thick = 0;
    const auto over = [&](std::size_t v) { return wood(v) && at[v + 1] < 0.4 * low; };
    for (std::size_t v = 0; v < at.size(); v += 3) if (over(v)) { foot[0] += at[v], foot[2] += at[v + 2], n++; for (int e = 0; e < 3; e++) own[e] += shape->color[v + e]; }
    if (n > 0) for (int e = 0; e < 3; e++) foot[e] /= n, own[e] /= n;
    for (std::size_t v = 0; v < at.size(); v += 3) if (over(v)) { const double x = at[v] - foot[0], z = at[v + 2] - foot[2]; thick += sqrt(x * x + z * z) / n; }
    Paint bole;
    bole.color = most->color, bole.kind = "matte", paintInto(paints, bole), foot[1] = -ROOTED * high;
    spike(foot, {ring[1][0], lerp(low, ring[1][1], 0.8), ring[1][2]}, thick + STOUT * high, 1, own);
  }
  return told(h, std::move(paints));
}

Floats aboutOf(const Land& land, const Strewn& s) {
  Floats o(static_cast<std::size_t>(s.count) * 2);
  const bool rock = s.layer == "rocks" || s.layer == "stones";
  // (as it is in the middle of its eight metres)
  constexpr int N = 8;
  constexpr double SQUARE = double(PLOT) / N;
  std::array<double, N * N> shut;
  shut.fill(-1);
  const auto at = [](double v) { return static_cast<int>(clamp(floor(v / SQUARE), 0, N - 1)); };
  for (int k = 0; k < s.count; k++) {
    const double x = s.at[k * 3], z = s.at[k * 3 + 2];
    const int i = at(x - s.px * PLOT), j = at(z - s.pz * PLOT);
    double& has = shut[j * N + i];
    if (has < 0) { const double u = (s.px * N + i + 0.5) * SQUARE, v = (s.pz * N + j + 0.5) * SQUARE; has = scatter::treesOver(mesh::landAt(land, u, v), u, v)[0]; }
    o[k * 2] = has;
    if (rock) {
      const Land& own = mesh::landAt(land, x, z);
      const int a = static_cast<int>(clamp(round((x + own.model->size[0] / 2) / own.cell), 0, own.nx - 1)), b = static_cast<int>(clamp(round((z + own.model->size[1] / 2) / own.cell), 0, own.nz - 1));
      o[k * 2 + 1] = clamp((land.model->climate.rain - 0.35) * 1.5 + (own.damp[b * own.nx + a] / 255.0 - 0.45) * 0.8 + (s.tint[k] - 0.5) * 0.5, 0, 1);
    }
  }
  return o;
}

}  // namespace env::facet
