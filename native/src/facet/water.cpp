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

struct There { double level = DRY, depth = 0; V2 flow{}; int whose = 0; };
/** A stretch of a level's water: its net, how high it stands at each point (or `DRY`) and what is there, and which of its triangles are of it. */
struct Stretch {
  Net net;
  Doubles y;
  List<There> points;
  /** `torn`: its corners have water of two levels, as at a fall. It stands up between them in no picture, but lies at the `level` of its own middle. */
  struct Face { bool wet = false, torn = false; double level = DRY; };
  List<Face> faces;
};
double tearsAt(double s) { return max(1, 0.7 * s); }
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
  o.y = Doubles(M, DRY), o.faces.resize(n * n * 2), o.points.resize(M);
  for (int k = 0; k < M; k++) {
    o.points[k] = waterOn(land, half, open, net.x[k], net.z[k]);
    if (o.points[k].level != DRY) o.y[k] = o.points[k].level;
    else if (abs(net.x[k]) <= half[0] && abs(net.z[k]) <= half[1]) o.y[k] = land::levelAt(land, net.x[k], net.z[k]);
  }
  List<There> lent(M);
  for (int j = 0, k = 0; j < n; j++) for (int i = 0; i < n; i++) for (int t = 0; t < 2; t++, k++) {
    const auto c = net.corners(i, j, t);
    // (a brook may run through one and miss its corners and its middle: the middles of its sides are asked too)
    There one = waterOn(land, half, open, (net.x[c[0]] + net.x[c[1]] + net.x[c[2]]) / 3, (net.z[c[0]] + net.z[c[1]] + net.z[c[2]]) / 3);
    for (int e = 0; e < 3 && one.level == DRY; e++) one = o.points[c[e]];
    for (int e = 0; e < 3 && one.level == DRY; e++) one = waterOn(land, half, open, (net.x[c[e]] + net.x[c[(e + 1) % 3]]) / 2, (net.z[c[e]] + net.z[c[(e + 1) % 3]]) / 2);
    if (one.level == DRY) continue;
    o.faces[k].wet = true, o.faces[k].level = one.level;
    for (const int q : c) if (o.points[q].level == DRY && one.level > lent[q].level) lent[q] = one;
  }
  // (a corner on dry land has the water's level under it, so that the triangle goes on into the bank)
  for (int k = 0; k < M; k++) if (o.points[k].level == DRY) o.points[k] = lent[k], o.points[k].depth *= lent[k].whose == 0 ? 0 : 0.4, o.y[k] = o.y[k] == DRY ? lent[k].level : o.y[k];
  for (int j = 0, k = 0; j < n; j++) for (int i = 0; i < n; i++) for (int t = 0; t < 2; t++, k++) {
    double low = INF, high = -INF;
    for (const int q : net.corners(i, j, t)) if (o.y[q] != DRY) low = min(low, o.y[q]), high = max(high, o.y[q]);
    o.faces[k].torn = high - low > tearsAt(net.s);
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
  const auto high = [&](double x, double z) { if (abs(x) > half[0] || abs(z) > half[1]) return V2{mesh::countryAt(land, x, z), 0}; const V2 t = scatter::treesOver(land, x, z); return V2{land::heightAt(land, x, z), t[0] > 0.2 ? t[1] : 0}; };
  const uint32_t tones = netSeed(land, "facet water", tile.level);
  static constexpr double WAY[WAYS][2] = {{1, 0}, {0.70710678, 0.70710678}, {0, 1}, {-0.70710678, 0.70710678}, {-1, 0}, {-0.70710678, -0.70710678}, {0, -1}, {0.70710678, -0.70710678}};
  // points come as triangles ask for them: most tiles are not all water
  List<int> has(m * m, -1);
  const auto put = [&](int k, const Stretch::Face* f = nullptr, const Stretch::Face* g = nullptr) {
    const auto b = net.between(over, k % m, k / m);
    const There &here = own.points[k], &t0 = up.points[b[0]], &t1 = up.points[b[1]];
    const double x = net.x[k], z = net.z[k], y0 = up.y[b[0]], y1 = up.y[b[1]], y = f && f->torn ? f->level : own.y[k], to = g && g->torn ? (g->level == DRY ? y : g->level) : y0 != DRY && y1 != DRY ? (y0 + y1) / 2 + (b[0] == b[1] ? 0 : LIFT * net.s) : y0 != DRY ? y0 : y1 != DRY ? y1 : y;
    append(o.at, P3{x - x0, y, z - z0}), append(o.to, P3{(over.x[b[0]] + over.x[b[1]]) / 2 - x0, to, (over.z[b[0]] + over.z[b[1]]) / 2 - z0});
    o.grid.push_back(static_cast<uint8_t>(k % m)), o.grid.push_back(static_cast<uint8_t>(k / m));
    o.low = min(o.low, y, to), o.high = max(o.high, y, to);
    o.depth.push_back(here.depth), o.depth.push_back((t0.depth + t1.depth) / 2), o.flow.push_back(here.flow[0]), o.flow.push_back(here.flow[1]);
    const uint32_t h = hash2(tones, net.i0 + k % m, net.j0 + k / m);
    land::CoverOptions how;
    how.wide = net.s;
    const auto bed = land::coverAt(mesh::landAt(land, x, z), x, z, how);
    for (const int v : {here.whose, bed.ids[0], static_cast<int>(h & 255), static_cast<int>(h >> 8 & 255)}) o.kind.push_back(static_cast<uint8_t>(v));
    // what stands round it, for what it mirrors
    double wood = 0, all = 0;
    for (int w = 0; w < WAYS; w++) {
      double most = 0, tree = 0;
      for (double d = max(3, net.s); d < 420; d *= 1.8) {
        const V2 there = high(x + WAY[w][0] * d, z + WAY[w][1] * d);
        const double bare = (there[0] - y) / d, tall = there[1] > 0 && there[0] > y ? (there[0] + there[1] * 0.85 - y) / d : bare;
        if (tall > most) most = tall, tree = tall > bare ? (tall - max(0, bare)) / tall : 0;
      }
      o.around.push_back(byte(most / (1 + most))), wood += tree * most, all += most;
    }
    o.trees.push_back(byte(all > 0 ? wood / all : 0));
    return static_cast<int>(o.trees.size()) - 1;
  };
  const int B = SIDE / BLOCK;
  for (int z = 0; z < B * B; z++) {
    const int bi = (z & 1) | (z >> 1 & 2), bj = (z >> 1 & 1) | (z >> 2 & 2);
    o.blocks.push_back(static_cast<int>(o.index.size()));
    for (int j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (int i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (int t = 0; t < 2; t++) {
      const Stretch::Face& f = own.faces[(j * SIDE + i) * 2 + t];
      if (!f.wet) continue;
      const Stretch::Face& g = up.faces[net.over(over, i, j, t)];
      for (const int k : net.corners(i, j, t)) {
        if (!f.torn && !g.torn && has[k] < 0) has[k] = put(k);
        o.index.push_back(static_cast<uint16_t>(f.torn || g.torn ? put(k, &f, &g) : has[k]));
      }
    }
  }
  o.blocks.push_back(static_cast<int>(o.index.size()));
  return o;
}

}  // namespace env::facet
