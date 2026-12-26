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

/** How high the land is at a place, whatever is drawn there. */
double trueAt(const Land& land, double x, double z) {
  const V2 h = mesh::aroundOf(land);
  return abs(x) > h[0] || abs(z) > h[1] ? mesh::countryAt(land, x, z) : land::heightAt(land, x, z);
}
/** What is told of a point: which way the land faces there, what lies there, how far that goes towards its other colour, and how things lie. */
struct Spot { P3 way{0, 1, 0}; int id = 0; double other = 0; std::array<double, 4> lies{}, place{}; };
/** A stretch of a level's ground: its net, how high its points are, and what is told of each. */
struct Stretch {
  const Land* land;
  Net net;
  Doubles y;
  List<Spot> spots;
  P3 at(int k) const { return {net.x[k], y[k], net.z[k]}; }
  /**
   * Where an edge falls so far that its triangles would be drawn out into streaks, a point in its middle, a little beside it: nothing where it does not. It goes by the edge alone, so that both its triangles
   * have the same, and the tiles on either side of it. On a cliff that is a chance; on a hillside far off it is what the land has there beside its ends.
   */
  std::optional<P3> fold(int a, int b) const {
    const P3 p = at(a), q = at(b);
    const double falls = abs(p[1] - q[1]), m = net.n + 1;
    if (falls <= steepOf(net.s) * net.s) return std::nullopt;
    const uint32_t h = hash2(folds, net.i0 * 2 + a % toInt(m) + b % toInt(m), net.j0 * 2 + a / toInt(m) + b / toInt(m));
    const double by = 0.26 * net.s / 255;
    const double x = onGrid((p[0] + q[0]) / 2 + ((h & 255) - 127.5) * by), z = onGrid((p[2] + q[2]) / 2 + ((h >> 16 & 255) - 127.5) * by), up = falls > STEEP * net.s ? 0.3 * falls : 0.14 * falls;
    return P3{x, (p[1] + q[1]) / 2 + ((h >> 8 & 255) - 127.5) / 255 * up + (falls > STEEP * net.s ? 0 : trueAt(*land, x, z) - (trueAt(*land, p[0], p[2]) + trueAt(*land, q[0], q[2])) / 2), z};
  }
  uint32_t folds = 0;
};
/** The pieces that folds cut a triangle into, by which of its edges have one: their corners (0 to 2 its own, 3 to 5 the folds of its edges, each after the corner of that number less three). */
const List<std::array<int, 3>>& piecesOf(int folds) {
  static const List<List<std::array<int, 3>>> all = [] {
    List<List<std::array<int, 3>>> out;
    for (int m = 0; m < 8; m++) {
      const int many = (m & 1) + (m >> 1 & 1) + (m >> 2);
      // (turned so that the folds come first)
      int r = 0;
      if (many == 1) while (!(m >> r & 1)) r++;
      if (many == 2) while (m >> ((r + 2) % 3) & 1) r++;
      const int a = r, b = (r + 1) % 3, c = (r + 2) % 3, ab = a + 3, bc = b + 3;
      if (many == 0) out.push_back({{0, 1, 2}});
      if (many == 1) out.push_back({{a, ab, c}, {ab, b, c}});
      if (many == 2) out.push_back({{ab, b, bc}, {a, ab, bc}, {a, bc, c}});
      if (many == 3) out.push_back({{0, 3, 5}, {3, 1, 4}, {5, 4, 2}, {3, 4, 5}});
    }
    return out;
  }();
  return all[folds];
}
/** What is half the one and half the other; of two surfaces it has the first. */
Spot between(const Spot& a, const Spot& b) {
  Spot o = a;
  double l = 0;
  for (int e = 0; e < 3; e++) o.way[e] = a.way[e] + b.way[e], l += o.way[e] * o.way[e];
  l = sqrt(l), o.other = (a.other + b.other) / 2;
  for (int e = 0; e < 3; e++) o.way[e] /= l;
  for (int e = 0; e < 4; e++) o.lies[e] = (a.lies[e] + b.lies[e]) / 2, o.place[e] = (a.place[e] + b.place[e]) / 2;
  return o;
}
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
  Stretch o{.land = &land, .net = netOf(land, level, i0, j0, n)};
  const Net& net = o.net;
  const High high(land, net);
  const int M = (n + 1) * (n + 1);
  const uint32_t rough = netSeed(land, "facet bumps", level), pick = netSeed(land, "facet kinds", level);
  o.folds = netSeed(land, "facet folds", level);
  land::CoverOptions how;
  how.wide = net.s;
  o.y = Doubles(M), o.spots.resize(M);
  Floats at(M * 3);
  // (patches of the other colour: some a field wide, some a few steps)
  const auto wide = noise2(hash(land.model->seed, "facet fields")), near = noise2(hash(land.model->seed, "facet patches"));
  const double fades = 1 - smooth(4, 16, net.s), e = net.s * 0.7;
  for (int k = 0; k < M; k++) {
    const int i = i0 + k % (n + 1), j = j0 + k / (n + 1);
    const double x = net.x[k], z = net.z[k], y = high(x, z);
    if (level <= 0) how.y = y;
    const auto c = land::coverAt(mesh::landAt(land, x, z), x, z, how);
    double by = 1, all = 0, left = roll2(pick, i, j);
    for (int q = 0; q < c.size(); q++) by = min(by, bumpsOf(c.ids[q]) + (1 - c.shares[q]) * 0.12), all += c.shares[q] * c.shares[q] * c.shares[q];
    // (one of what lies there, the likelier the more of it there is: a border between two is toothed)
    Spot& s = o.spots[k];
    s.id = c.ids[0];
    for (int q = 0; q < c.size(); q++) { left -= c.shares[q] * c.shares[q] * c.shares[q] / all; if (left <= 0) { s.id = c.ids[q]; break; } }
    o.y[k] = y + (roll2(rough, i, j) - 0.5) * by * min(net.s, 8);
    const double dx = (high(x - e, z) - high(x + e, z)) / (2 * e), dz = (high(x, z - e) - high(x, z + e)) / (2 * e), l = sqrt(dx * dx + 1 + dz * dz);
    s.way = {dx / l, 1 / l, dz / l}, s.other = clamp(0.5 + 0.55 * wide(x / 61, z / 61) + 0.45 * near(x / 13, z / 13) * fades, 0, 1);
    at[k * 3] = x, at[k * 3 + 1] = o.y[k], at[k * 3 + 2] = z;
  }
  const mesh::Lies lies = mesh::lying(land, at, net.s, true, 0, List<int>(M, -1), true);
  for (int k = 0; k < M; k++) for (int q = 0; q < 4; q++) o.spots[k].lies[q] = lies.lies[k * 4 + q] / 255.0, o.spots[k].place[q] = lies.place[k * 4 + q] / 255.0;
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
  /** What a vertex is now, and the two that it becomes half of each. */
  struct Then { Spot now, a, b; };
  const auto put = [&](const P3& at, const P3& to, int gi, int gj, const Then& s, int blade = 0) {
    append(o.at, P3{at[0] - x0, at[1], at[2] - z0}), append(o.to, P3{to[0] - x0, to[1], to[2] - z0});
    o.grid.push_back(static_cast<uint8_t>(gi)), o.grid.push_back(static_cast<uint8_t>(gj));
    o.low = min(o.low, at[1], to[1]), o.high = max(o.high, at[1], to[1]);
    const Spot next = facet::between(s.a, s.b);
    for (const double v : {s.now.way[0], s.now.way[2], next.way[0], next.way[2]}) o.normal.push_back(short_(v));
    for (const int id : {s.now.id, s.a.id, s.b.id, blade}) o.kind.push_back(static_cast<uint8_t>(id));
    o.other.push_back(byte(s.now.other)), o.other.push_back(byte(next.other));
    for (const Spot* p : {&s.now, &next}) for (int e = 0; e < 4; e++) o.lies.push_back(byte(p->lies[e])), o.place.push_back(byte(p->place[e]));
    return static_cast<int>(o.at.size() / 3) - 1;
  };
  const auto pointAt = [&](int k) { return own.at(k); };
  const auto goesTo = [&](int k) {
    const auto b = net.between(over, k % m, k / m);
    if (b[0] != b[1]) if (const auto f = up.fold(b[0], b[1])) return *f;
    return P3{(over.x[b[0]] + over.x[b[1]]) / 2, (up.y[b[0]] + up.y[b[1]]) / 2 + (b[0] == b[1] ? 0 : LIFT * net.s), (over.z[b[0]] + over.z[b[1]]) / 2};
  };
  const auto thenOf = [&](int k) { const auto b = net.between(over, k % m, k / m); return Then{own.spots[k], up.spots[b[0]], up.spots[b[1]]}; };
  const auto both = [&](const Then& p, const Then& q) { return Then{facet::between(p.now, q.now), facet::between(p.a, p.b), facet::between(q.a, q.b)}; };
  for (int k = 0; k < m * m; k++) put(pointAt(k), goesTo(k), k % m, k / m, thenOf(k));
  // (`foldAt` has the vertex of each edge that has a fold: it goes to the middle of what its edge goes to, at the time of that end of it that comes first)
  List<int> foldAt(m * m * 4, -1);
  const auto tri = [&](int i, int j, int t) {
    const auto c = net.corners(i, j, t);
    std::array<int, 6> at{c[0], c[1], c[2], -1, -1, -1};
    int folds = 0;
    for (int e = 0; e < 3; e++) if (const int a = c[e], b = c[(e + 1) % 3]; const auto p = own.fold(a, b)) {
      int& had = foldAt[min(a, b) * 4 + (abs(a - b) == 1 ? 0 : abs(a - b) == m - 1 ? 1 : abs(a - b) == m ? 2 : 3)];
      if (const int first = min(a, b), last = max(a, b); had < 0) {
        const P3 u = goesTo(first), v = goesTo(last);
        had = put(*p, {(u[0] + v[0]) / 2, (u[1] + v[1]) / 2 + LIFT * net.s, (u[2] + v[2]) / 2}, first % m, first / m, both(thenOf(first), thenOf(last)));
      }
      at[e + 3] = had, folds |= 1 << e;
    }
    for (const auto& p : piecesOf(folds)) for (const int v : p) o.index.push_back(static_cast<uint16_t>(at[v]));
  };
  const bool finest = tile.level == finestOf(land);
  const uint32_t blades = netSeed(land, "facet grass", tile.level);
  // a few blades of grass that stand up, each one triangle: where the squares are no longer the finest they have sunk into the ground
  const auto grass = [&](int i, int j, int t) {
    const auto c = net.corners(i, j, t);
    const Then s = thenOf(c[0]);
    const double tall = grassOf(s.now.id);
    if (tall <= 0 || s.now.way[1] < 0.75) return;
    const double thick = net.s * net.s * 1.3 * smooth(0.35, 0.8, s.now.other) + 0.05;
    Rng r = rng(hash2(blades, (net.i0 + i) * 2 + t, net.j0 + j));
    if (r() > thick) return;
    const double cx = r(), cz = r(), turn = r() * TAU, u = min(cx, 1 - cx), v = min(cz, 1 - cz);
    const P3 a = pointAt(c[0]), b = pointAt(c[1]), d = pointAt(c[2]);
    const P3 foot{a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v - 0.03, a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v};
    const int many = 2 + toInt(r() * 3);
    for (int e = 0; e < many; e++) {
      const double w = turn + e * 2.2 + r() * 0.8, high = tall * lerp(0.16, 0.42, r()), half = lerp(0.045, 0.1, r()), out = high * lerp(0.15, 0.6, r()), sx = cos(w), sz = sin(w), off = 0.07 * r();
      const P3 mid{foot[0] + sx * off, foot[1], foot[2] + sz * off};
      Then n = s;
      const double lx = sx * 0.3 + s.now.way[0], ly = s.now.way[1], lz = sz * 0.3 + s.now.way[2], l = sqrt(lx * lx + ly * ly + lz * lz);
      n.now.way = {lx / l, ly / l, lz / l}, n.now.other = r();
      const int p = put({mid[0] - sz * half, mid[1], mid[2] + sx * half}, foot, i, j, n, 1), q = put({mid[0] + sz * half, mid[1], mid[2] - sx * half}, foot, i, j, n, 1), top = put({mid[0] + sx * out, mid[1] + high, mid[2] + sz * out}, foot, i, j, n, 1);
      for (const int v : {p, q, top}) o.index.push_back(static_cast<uint16_t>(v));
    }
  };
  const int B = SIDE / BLOCK;
  for (int z = 0; z < B * B; z++) {
    const int bi = (z & 1) | (z >> 1 & 2), bj = (z >> 1 & 1) | (z >> 2 & 2);
    o.blocks.push_back(static_cast<int>(o.index.size()));
    for (int j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (int i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (int t = 0; t < 2; t++) {
      tri(i, j, t);
      if (finest) grass(i, j, t);
    }
  }
  o.blocks.push_back(static_cast<int>(o.index.size()));
  return o;
}

}  // namespace env::facet
