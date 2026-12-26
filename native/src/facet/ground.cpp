#include "ground.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../mesh/around.h"
#include "../mesh/ground.h"
#include "../mesh/tile.h"
#include "../noise.h"
#include "../surface/ids.h"
#include "net.h"

namespace env::facet {
namespace {
uint8_t byte(double v) { return v <= 0 ? 0 : v >= 1 ? 255 : static_cast<uint8_t>(round(v * 255)); }
int16_t short_(double v) { return static_cast<int16_t>(round(clamp(v, -1, 1) * 32767)); }

/** How uneven a surface is made beside what the land says, in parts of a square: a road is trodden flat, stones lie as they fell. */
double bumpsOf(int id) {
  static const List<double> all = map(surface::SURFACE_INFO(), [](const SurfaceInfo& s) {
    if (!s.ground) return 0.0;
    const Str& on = s.ground->sound;
    return on == "paving" || on == "ice" || on == "water" ? 0.0 : s.steep ? 0.11 : on == "gravel" ? 0.07 : s.id == "track" ? 0.02 : on == "sand" || on == "snow" || on == "mud" ? 0.03 : 0.05;
  });
  return all[id];
}
/** Whether grass stands on it, and how high beside long grass. */
double grassOf(int id) {
  static const List<double> all = map(surface::SURFACE_INFO(), [](const SurfaceInfo& s) { return !s.ground ? 0.0 : s.ground->sound == "crop" ? 1.4 : s.ground->sound == "grass" ? (s.id == "grass" || s.id == "pasture" ? 0.6 : 1.0) : 0.0; });
  return all[id];
}

/** A stretch of a level's ground: its net, how high its points are, and what each of its triangles is. */
struct Stretch {
  Net net;
  Doubles y;
  struct Face { P3 mid, way; std::array<uint8_t, 4> kind, lies, place; double trees = 0; };
  List<Face> faces;
};
/** How high the ground is at any place of a stretch: on the triangles that are walked, or on those as wide as this level's, which keep level what was built and do not bury a brook. */
struct High {
  const Land& land;
  int level = 0, i0 = 0, j0 = 0, m = 0;
  double s = 1;
  V2 half{};
  Floats own;
  High(const Land& l, const Net& n) : land(l), level(n.level), i0(n.i0 - 1), j0(n.j0 - 1), m(n.n + 3), s(n.s), half(mesh::aroundOf(l)) {
    if (level >= 0 && level <= mesh::topLevel(l, true) + 1 && (i0 + m) * s > -half[0] && i0 * s < half[0] && (j0 + m) * s > -half[1] && j0 * s < half[1]) own = land::latticeOf(l, level, i0, j0, m, m);
  }
  double operator()(double x, double z) const {
    if (abs(x) > half[0] || abs(z) > half[1]) return mesh::countryAt(land, x, z);
    if (own.empty()) return level < 0 ? land::groundAt(land, x, z) : land::heightAt(land, x, z);
    const double u = min(m - 1.001, max(0, x / s - i0)), v = min(m - 1.001, max(0, z / s - j0));
    const int i = toInt(u), j = toInt(v), q = j * m + i;
    const double a = u - i, b = v - j, h0 = own[q + 1], h1 = own[q + m];
    if (a + b < 1) { const double h = own[q]; return h + (h0 - h) * a + (h1 - h) * b; }
    const double h = own[q + m + 1];
    return h + (h1 - h) * (1 - a) + (h0 - h) * (1 - b);
  }
};
Stretch stretchOf(const Land& land, int level, int i0, int j0, int n) {
  Stretch o{.net = netOf(land, level, i0, j0, n)};
  const Net& net = o.net;
  const High high(land, net);
  const int M = (n + 1) * (n + 1), F = n * n * 2;
  const uint32_t rough = netSeed(land, "facet bumps", level), pick = netSeed(land, "facet kinds", level), tones = netSeed(land, "facet tones", level);
  land::CoverOptions how;
  how.wide = net.s;
  o.y = Doubles(M);
  for (int k = 0; k < M; k++) {
    const double x = net.x[k], z = net.z[k], y = high(x, z);
    const auto c = land::coverAt(mesh::landAt(land, x, z), x, z, how);
    double by = 1;
    for (int q = 0; q < c.size(); q++) by = min(by, bumpsOf(c.ids[q]) + (1 - c.shares[q]) * 0.12);
    o.y[k] = y + (roll2(rough, i0 + k % (n + 1), j0 + k / (n + 1)) - 0.5) * by * min(net.s, 8);
  }
  o.faces.resize(F);
  Floats at(F * 3);
  // (patches of the other colour: some a field wide, some a few steps)
  const auto wide = noise2(hash(land.model->seed, "facet fields")), near = noise2(hash(land.model->seed, "facet patches"));
  const double fades = 1 - smooth(4, 16, net.s);
  for (int j = 0, k = 0; j < n; j++) for (int i = 0; i < n; i++) for (int t = 0; t < 2; t++, k++) {
    const auto c = net.corners(i, j, t);
    const P3 a{net.x[c[0]], o.y[c[0]], net.z[c[0]]}, p{net.x[c[1]] - a[0], o.y[c[1]] - a[1], net.z[c[1]] - a[2]}, q{net.x[c[2]] - a[0], o.y[c[2]] - a[1], net.z[c[2]] - a[2]};
    const double nx = p[1] * q[2] - p[2] * q[1], ny = p[2] * q[0] - p[0] * q[2], nz = p[0] * q[1] - p[1] * q[0], l = sqrt(nx * nx + ny * ny + nz * nz);
    Stretch::Face& f = o.faces[k];
    f.mid = {a[0] + (p[0] + q[0]) / 3, a[1] + (p[1] + q[1]) / 3, a[2] + (p[2] + q[2]) / 3}, f.way = {nx / l, ny / l, nz / l};
    const double x = f.mid[0], z = f.mid[2];
    if (level <= 0) how.y = f.mid[1];
    const auto cover = land::coverAt(mesh::landAt(land, x, z), x, z, how);
    // (one of what lies there, the likelier the more of it there is: a border between two is toothed)
    double all = 0, left = roll2(pick, (i0 + i) * 2 + t, j0 + j);
    for (const double v : cover.shares) all += v * v * v;
    int id = cover.ids[0];
    for (int e = 0; e < cover.size(); e++) { left -= cover.shares[e] * cover.shares[e] * cover.shares[e] / all; if (left <= 0) { id = cover.ids[e]; break; } }
    const uint32_t h = hash2(tones, (i0 + i) * 2 + t, j0 + j);
    f.kind = {static_cast<uint8_t>(id), static_cast<uint8_t>(h & 255), static_cast<uint8_t>(h >> 8 & 255), byte(0.5 + 0.55 * wide(x / 61, z / 61) + 0.45 * near(x / 13, z / 13) * fades + ((h >> 16 & 255) / 255.0 - 0.5) * 0.3)};
    for (int e = 0; e < 3; e++) at[k * 3 + e] = f.mid[e];
  }
  const mesh::Lies lies = mesh::lying(land, at, net.s, true, 0, List<int>(F, -1), true);
  for (int k = 0; k < F; k++) for (int e = 0; e < 4; e++) o.faces[k].lies[e] = lies.lies[k * 4 + e], o.faces[k].place[e] = lies.place[k * 4 + e];
  return o;
}
}  // namespace

GroundFacets groundFacets(const Land& land, const Tile& tile) {
  const Stretch own = stretchOf(land, tile.level, tile.i * SIDE, tile.j * SIDE, SIDE), up = stretchOf(land, tile.level + 1, tile.i * SIDE / 2, tile.j * SIDE / 2, SIDE / 2);
  const Net &net = own.net, &over = up.net;
  const double x0 = tile.i * SIDE * net.s, z0 = tile.j * SIDE * net.s;
  const int m = SIDE + 1;
  GroundFacets o;
  o.low = INF, o.high = -INF;
  const auto put = [&](const P3& at, const P3& to, int gi, int gj) {
    append(o.at, P3{at[0] - x0, at[1], at[2] - z0}), append(o.to, P3{to[0] - x0, to[1], to[2] - z0});
    o.grid.push_back(static_cast<uint8_t>(gi)), o.grid.push_back(static_cast<uint8_t>(gj));
    o.low = min(o.low, at[1], to[1]), o.high = max(o.high, at[1], to[1]);
    const std::size_t n = o.at.size() / 3;
    o.mid.resize(n * 3), o.over.resize(n * 3), o.normal.resize(n * 4), o.kind.resize(n * 8), o.lies.resize(n * 8), o.place.resize(n * 8);
    return static_cast<int>(n) - 1;
  };
  const auto say = [&](int v, const Stretch::Face& f, const Stretch::Face& g) {
    for (int e = 0; e < 3; e++) o.mid[v * 3 + e] = f.mid[e] - (e == 0 ? x0 : e == 2 ? z0 : 0), o.over[v * 3 + e] = g.mid[e] - (e == 0 ? x0 : e == 2 ? z0 : 0);
    o.normal[v * 4] = short_(f.way[0]), o.normal[v * 4 + 1] = short_(f.way[2]), o.normal[v * 4 + 2] = short_(g.way[0]), o.normal[v * 4 + 3] = short_(g.way[2]);
    for (int e = 0; e < 4; e++) o.kind[v * 8 + e] = f.kind[e], o.kind[v * 8 + 4 + e] = g.kind[e], o.lies[v * 8 + e] = f.lies[e], o.lies[v * 8 + 4 + e] = g.lies[e], o.place[v * 8 + e] = f.place[e], o.place[v * 8 + 4 + e] = g.place[e];
  };
  const auto pointAt = [&](int k) { return P3{net.x[k], own.y[k], net.z[k]}; };
  const auto goesTo = [&](int k) {
    const auto b = net.between(over, k % m, k / m);
    return P3{(over.x[b[0]] + over.x[b[1]]) / 2, (up.y[b[0]] + up.y[b[1]]) / 2, (over.z[b[0]] + over.z[b[1]]) / 2};
  };
  for (int k = 0; k < m * m; k++) put(pointAt(k), goesTo(k), k % m, k / m);
  // each triangle takes for its first corner one that is no other's, or a new one in the same place
  Bytes taken(m * m);
  const auto tri = [&](std::array<int, 3> c, const Stretch::Face& f, const Stretch::Face& g) {
    int e = 0;
    while (e < 3 && taken[c[e]]) e++;
    int first;
    if (e < 3) first = c[e], taken[first] = 1;
    else e = 0, first = put(pointAt(c[0]), goesTo(c[0]), c[0] % m, c[0] / m);
    say(first, f, g);
    for (const int v : {first, c[(e + 1) % 3], c[(e + 2) % 3]}) o.index.push_back(static_cast<uint16_t>(v));
  };
  const bool finest = tile.level == finestOf(land);
  const uint32_t blades = netSeed(land, "facet grass", tile.level);
  // a few blades of grass that stand up, each one triangle: where the squares are no longer the finest they have sunk into the ground
  const auto grass = [&](int i, int j, int t, int k) {
    const Stretch::Face &f = own.faces[k], &g = up.faces[net.over(over, i, j, t)];
    const double tall = grassOf(f.kind[0]);
    if (tall <= 0 || f.way[1] < 0.75) return;
    const int gi = (net.i0 + i) * 2 + t, gj = net.j0 + j;
    const double thick = net.s * net.s * 1.3 * smooth(0.35, 0.8, f.kind[3] / 255.0) + 0.05;
    Rng r = rng(hash2(blades, gi, gj));
    if (r() > thick) return;
    const auto c = net.corners(i, j, t);
    const double cx = r(), cz = r(), turn = r() * TAU, u = min(cx, 1 - cx), v = min(cz, 1 - cz);
    const P3 a = pointAt(c[0]), b = pointAt(c[1]), d = pointAt(c[2]);
    const P3 foot{a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v - 0.03, a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v};
    const int many = 2 + toInt(r() * 3);
    for (int e = 0; e < many; e++) {
      const double w = turn + e * 2.2 + r() * 0.8, high = tall * lerp(0.16, 0.42, r()), half = lerp(0.045, 0.1, r()), out = high * lerp(0.15, 0.6, r()), sx = cos(w), sz = sin(w), off = 0.07 * r();
      Stretch::Face s = f, z = g;
      const P3 mid{foot[0] + sx * off, foot[1], foot[2] + sz * off};
      const double lx = sx * 0.45 + f.way[0], ly = f.way[1], lz = sz * 0.45 + f.way[2], l = sqrt(lx * lx + ly * ly + lz * lz);
      s.mid = {mid[0], mid[1] + high * 0.4, mid[2]}, s.way = {lx / l, ly / l, lz / l}, s.kind[1] = static_cast<uint8_t>(40 + r() * 215), s.kind[2] = static_cast<uint8_t>(r() * 255);
      const int p = put({mid[0] - sz * half, mid[1], mid[2] + sx * half}, foot, i, j), q = put({mid[0] + sz * half, mid[1], mid[2] - sx * half}, foot, i, j), top = put({mid[0] + sx * out, mid[1] + high, mid[2] + sz * out}, foot, i, j);
      say(p, s, z);
      for (const int v : {p, q, top}) o.index.push_back(static_cast<uint16_t>(v));
    }
  };
  const int B = SIDE / BLOCK;
  for (int z = 0; z < B * B; z++) {
    const int bi = (z & 1) | (z >> 1 & 2), bj = (z >> 1 & 1) | (z >> 2 & 2);
    o.blocks.push_back(static_cast<int>(o.index.size()));
    for (int j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (int i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (int t = 0; t < 2; t++) {
      const int k = (j * SIDE + i) * 2 + t;
      tri(net.corners(i, j, t), own.faces[k], up.faces[net.over(over, i, j, t)]);
      if (finest) grass(i, j, t, k);
    }
  }
  o.blocks.push_back(static_cast<int>(o.index.size()));
  return o;
}

}  // namespace env::facet
