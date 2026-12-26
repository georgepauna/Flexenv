#include "water.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../mesh/around.h"
#include "../mesh/ground.h"
#include "../mesh/sheets.h"
#include "../mesh/tile.h"
#include "../scatter/index.h"
#include "../surface/ids.h"
#include "ground.h"
#include "net.h"

namespace env::facet {
namespace {
uint8_t byte(double v) { return v <= 0 ? 0 : v >= 1 ? 255 : static_cast<uint8_t>(round(v * 255)); }

/** A stretch of a level's water: its net, how high it stands at each point (or `DRY`), and what each of its triangles is, where it is one. */
struct Stretch {
  Net net;
  Doubles y;
  /** `torn`: its corners have water of two levels, as at a fall. It stands up between them in no picture, but lies at the `level` of its own middle. */
  struct Face { bool wet = false; P3 mid; double depth = 0; V2 flow{}; int whose = 0; double level = DRY; bool torn = false; };
  List<Face> faces;
};
double tearsAt(double s) { return max(1, 0.7 * s); }
struct There { double level = DRY, depth = 0; V2 flow{}; int whose = 0; };
/** What water there is at a place, past the edge of the place too, where a sea goes on. */
There waterOn(const Land& land, const V2& half, bool open, double x, double z) {
  if (abs(x) > half[0] || abs(z) > half[1]) {
    const double y = open ? mesh::countryAt(land, x, z) : 1;
    return y < 0 ? There{0, -y, {}, 0} : There{};
  }
  const auto w = land::waterAt(land, x, z);
  if (!w) return {};
  return {w->level, w->depth, w->flow, w->kind == "sea" ? 0 : w->kind == "lake" ? 1 : w->kind == "river" ? 2 : 3};
}
Stretch stretchOf(const Land& land, int level, int i0, int j0, int n) {
  Stretch o{.net = netOf(land, level, i0, j0, n)};
  const Net& net = o.net;
  const V2 half = mesh::aroundOf(land);
  const bool open = mesh::opens(land);
  const int M = (n + 1) * (n + 1);
  o.y = Doubles(M, DRY), o.faces.resize(n * n * 2);
  List<There> at(M);
  for (int k = 0; k < M; k++) {
    at[k] = waterOn(land, half, open, net.x[k], net.z[k]);
    if (at[k].level != DRY) o.y[k] = at[k].level;
    else if (abs(net.x[k]) <= half[0] && abs(net.z[k]) <= half[1]) o.y[k] = land::levelAt(land, net.x[k], net.z[k]);
  }
  Doubles lent(M, DRY);
  for (int j = 0, k = 0; j < n; j++) for (int i = 0; i < n; i++) for (int t = 0; t < 2; t++, k++) {
    const auto c = net.corners(i, j, t);
    Stretch::Face& f = o.faces[k];
    f.mid = {(net.x[c[0]] + net.x[c[1]] + net.x[c[2]]) / 3, 0, (net.z[c[0]] + net.z[c[1]] + net.z[c[2]]) / 3};
    // (a brook may run through one and miss its corners and its middle: the middles of its sides are asked too)
    There one = waterOn(land, half, open, f.mid[0], f.mid[2]);
    f.depth = one.level == DRY ? 0 : one.depth;
    for (int e = 0; e < 3 && one.level == DRY; e++) one = at[c[e]];
    for (int e = 0; e < 3 && one.level == DRY; e++) one = waterOn(land, half, open, (net.x[c[e]] + net.x[c[(e + 1) % 3]]) / 2, (net.z[c[e]] + net.z[c[(e + 1) % 3]]) / 2);
    if (one.level == DRY) continue;
    f.wet = true, f.flow = one.flow, f.whose = one.whose, f.level = one.level;
    for (const int q : c) if (o.y[q] == DRY) lent[q] = max(lent[q], one.level);
  }
  // (a corner on dry land has the water's level under it, so that the triangle goes on into the bank)
  for (int k = 0; k < M; k++) if (o.y[k] == DRY) o.y[k] = lent[k];
  for (int j = 0, k = 0; j < n; j++) for (int i = 0; i < n; i++) for (int t = 0; t < 2; t++, k++) {
    const auto c = net.corners(i, j, t);
    Stretch::Face& f = o.faces[k];
    double low = INF, high = -INF;
    for (const int q : c) if (o.y[q] != DRY) low = min(low, o.y[q]), high = max(high, o.y[q]);
    f.torn = high - low > tearsAt(net.s);
    if (f.wet) f.mid[1] = f.torn ? f.level : (o.y[c[0]] + o.y[c[1]] + o.y[c[2]]) / 3;
  }
  return o;
}
}  // namespace

WaterFacets waterFacets(const Land& land, const Tile& tile) {
  WaterFacets o;
  const Stretch own = stretchOf(land, tile.level, tile.i * SIDE, tile.j * SIDE, SIDE);
  if (!some(own.faces, [](const Stretch::Face& f) { return f.wet; })) return o;
  const Stretch up = stretchOf(land, tile.level + 1, tile.i * SIDE / 2, tile.j * SIDE / 2, SIDE / 2);
  const Net &net = own.net, &over = up.net;
  const double x0 = tile.i * SIDE * net.s, z0 = tile.j * SIDE * net.s;
  const int m = SIDE + 1;
  const V2 half = mesh::aroundOf(land);
  o.low = INF, o.high = -INF;
  // points come as triangles ask for them: most tiles are not all water
  List<int> has(m * m, -1);
  Bytes taken;
  const auto put = [&](int k, const Stretch::Face* f = nullptr, const Stretch::Face* g = nullptr) {
    const auto b = net.between(over, k % m, k / m);
    const double y0 = up.y[b[0]], y1 = up.y[b[1]], y = f && f->torn ? f->level : own.y[k], to = g && g->torn ? (g->level == DRY ? y : g->level) : y0 != DRY && y1 != DRY ? (y0 + y1) / 2 : y0 != DRY ? y0 : y1 != DRY ? y1 : y;
    append(o.at, P3{net.x[k] - x0, y, net.z[k] - z0}), append(o.to, P3{(over.x[b[0]] + over.x[b[1]]) / 2 - x0, to, (over.z[b[0]] + over.z[b[1]]) / 2 - z0});
    o.grid.push_back(static_cast<uint8_t>(k % m)), o.grid.push_back(static_cast<uint8_t>(k / m)), taken.push_back(0);
    o.low = min(o.low, y, to), o.high = max(o.high, y, to);
    const std::size_t n = taken.size();
    o.mid.resize(n * 3), o.over.resize(n * 3), o.depth.resize(n * 2), o.flow.resize(n * 2), o.kind.resize(n * 4), o.around.resize(n * WAYS), o.trees.resize(n);
    return static_cast<int>(n) - 1;
  };
  const auto high = [&](double x, double z) { if (abs(x) > half[0] || abs(z) > half[1]) return V2{mesh::countryAt(land, x, z), 0}; const V2 t = scatter::treesOver(land, x, z); return V2{land::heightAt(land, x, z), t[0] > 0.2 ? t[1] : 0}; };
  const uint32_t tones = netSeed(land, "facet water", tile.level);
  static constexpr double WAY[WAYS][2] = {{1, 0}, {0.70710678, 0.70710678}, {0, 1}, {-0.70710678, 0.70710678}, {-1, 0}, {-0.70710678, -0.70710678}, {0, -1}, {0.70710678, -0.70710678}};
  const int B = SIDE / BLOCK;
  for (int z = 0; z < B * B; z++) {
    const int bi = (z & 1) | (z >> 1 & 2), bj = (z >> 1 & 1) | (z >> 2 & 2);
    o.blocks.push_back(static_cast<int>(o.index.size()));
    for (int j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (int i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (int t = 0; t < 2; t++) {
      const Stretch::Face& f = own.faces[(j * SIDE + i) * 2 + t];
      if (!f.wet) continue;
      const Stretch::Face& g = up.faces[net.over(over, i, j, t)];
      const auto c = net.corners(i, j, t);
      std::array<int, 3> v{};
      for (int e = 0; e < 3; e++) {
        if (f.torn || g.torn) { v[e] = put(c[e], &f, &g); continue; }
        if (has[c[e]] < 0) has[c[e]] = put(c[e]);
        v[e] = has[c[e]];
      }
      int e = 0;
      while (e < 3 && taken[v[e]]) e++;
      if (e == 3) e = 0, v[0] = put(c[0]);
      const int a = v[e];
      taken[a] = 1;
      const P3 to = g.wet ? g.mid : f.mid;
      for (int q = 0; q < 3; q++) o.mid[a * 3 + q] = f.mid[q] - (q == 0 ? x0 : q == 2 ? z0 : 0), o.over[a * 3 + q] = to[q] - (q == 0 ? x0 : q == 2 ? z0 : 0);
      o.depth[a * 2] = f.depth, o.depth[a * 2 + 1] = g.wet ? g.depth : f.depth, o.flow[a * 2] = f.flow[0], o.flow[a * 2 + 1] = f.flow[1];
      const uint32_t h = hash2(tones, (net.i0 + i) * 2 + t, net.j0 + j);
      land::CoverOptions how;
      how.wide = net.s;
      const auto bed = land::coverAt(mesh::landAt(land, f.mid[0], f.mid[2]), f.mid[0], f.mid[2], how);
      o.kind[a * 4] = static_cast<uint8_t>(f.whose), o.kind[a * 4 + 1] = static_cast<uint8_t>(h & 255), o.kind[a * 4 + 2] = static_cast<uint8_t>(h >> 8 & 255), o.kind[a * 4 + 3] = static_cast<uint8_t>(bed.ids[0]);
      // what stands round it, for what it mirrors
      double wood = 0, all = 0;
      for (int w = 0; w < WAYS; w++) {
        double most = 0, tree = 0;
        for (double d = max(3, net.s); d < 420; d *= 1.8) {
          const V2 y = high(f.mid[0] + WAY[w][0] * d, f.mid[2] + WAY[w][1] * d);
          const double bare = (y[0] - f.mid[1]) / d, tall = y[1] > 0 && y[0] > f.mid[1] ? (y[0] + y[1] * 0.85 - f.mid[1]) / d : bare;
          if (tall > most) most = tall, tree = tall > bare ? (tall - max(0, bare)) / tall : 0;
        }
        o.around[a * WAYS + w] = byte(most / (1 + most)), wood += tree * most, all += most;
      }
      o.trees[a] = byte(all > 0 ? wood / all : 0);
      for (const int q : {a, v[(e + 1) % 3], v[(e + 2) % 3]}) o.index.push_back(static_cast<uint16_t>(q));
    }
  }
  o.blocks.push_back(static_cast<int>(o.index.size()));
  return o;
}

}  // namespace env::facet
