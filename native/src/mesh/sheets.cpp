#include "sheets.h"
#include "../land/sample.h"
#include "../sky/waves.h"
#include "ground.h"
#include "water.h"

namespace env::mesh {
using land::bodyAt, land::heightAt, land::LATTICE, land::waterAt;

namespace {
/** Metres to the horizon of a sea, near enough, and how far over its level the ground may be where waves still find it. */
constexpr double HORIZON = 24000, RISE = 1.2;
constexpr int M = LATTICE + 1;

/** Two to a whole power, which may be under nothing. */
double two(int level) { return level < 0 ? 1.0 / (1 << -level) : 1 << level; }
/** Metres between two points of a tile, and where it lies: also of those under the land's own lattice. */
double stepOf(const Land& land, const Tile& t) { return land.step * two(t.level); }
}  // namespace
Rect rectOf(const Land& land, const Tile& t) {
  const double s = LATTICE * stepOf(land, t);
  return {t.i * s, t.j * s, (t.i + 1) * s, (t.j + 1) * s};
}
bool opens(const Land& land) { return land.model->waters.sea && land.model->beyond != "void"; }
List<Tile> waterTiles(const Land& land, const P3& eye, double near, int least) {
  if (!opens(land)) return tilesFor(land, eye, near);
  const double hx = land.model->size[0] / 2, hz = land.model->size[1] / 2, side = LATTICE * land.step, up = max(0, eye[1] - land.high);
  TileSet put;
  int top = 0, most = topLevel(land);
  while (side * two(top) < HORIZON / 2) top++;
  while (most > 0 && (mod(hx, land.step * two(most)) != 0 || mod(hz, land.step * two(most)) != 0)) most--;
  const auto cut = [](const Tile& t) {
    std::array<Tile, 4> of;
    for (int q = 0; q < 4; q++) of[q] = {.level = t.level - 1, .i = t.i * 2 + (q & 1), .j = t.j * 2 + (q >> 1)};
    return of;
  };
  const auto add = [&](const auto& self, const Tile& t) -> void {
    const double s = side * two(t.level), x = t.i * s, z = t.j * s, dx = max(x - eye[0], 0, eye[0] - x - s), dz = max(z - eye[2], 0, eye[2] - z - s), far = near * two(t.level) * 0.5;
    const bool inside = x < hx && x + s > -hx && z < hz && z + s > -hz;
    if ((inside && t.level > most) || (t.level > least && dx * dx + up * up + dz * dz < far * far)) for (const Tile& c : cut(t)) self(self, c);
    else put.put(t);
  };
  const int n = static_cast<int>(ceil(HORIZON / (side * two(top))));
  for (int j = -n; j < n; j++) for (int i = -n; i < n; i++) add(add, {.level = top, .i = i, .j = j});
  List<Tile> work = put.list();
  while (!work.empty()) {
    const Tile t = work.back();
    work.pop_back();
    if (!put.has(t)) continue;
    for (int q = 0; q < 4; q++) {
      const int i = t.i + (q == 0 ? 1 : q == 1 ? -1 : 0), j = t.j + (q == 2 ? 1 : q == 3 ? -1 : 0);
      for (int l = t.level + 2; l <= top; l++) {
        const Tile wide{.level = l, .i = i >> (l - t.level), .j = j >> (l - t.level)};
        if (!put.drop(wide)) continue;
        for (const Tile& c : cut(wide)) put.put(c), work.push_back(c);
        work.push_back(t);
        break;
      }
    }
  }
  return put.list();
}
List<int> seams(const List<Tile>& tiles) {
  TileSet there;
  for (const Tile& t : tiles) there.put(t);
  return map(tiles, [&](const Tile& t) {
    int s = 0, q = 0;
    for (const auto& way : {std::array{-1, 0}, std::array{1, 0}, std::array{0, -1}, std::array{0, 1}}) s |= there.has({.level = t.level + 1, .i = (t.i + way[0]) >> 1, .j = (t.j + way[1]) >> 1}) ? 1 << q : 0, q++;
    return s;
  });
}
Lying lies(const Land& land, const Tile& t) {
  const Rect r = rectOf(land, t);
  const double hx = land.model->size[0] / 2, hz = land.model->size[1] / 2;
  return {.inside = r[0] < hx && r[2] > -hx && r[1] < hz && r[3] > -hz, .outside = r[0] < -hx || r[2] > hx || r[1] < -hz || r[3] > hz};
}

namespace {
/** How much of the waves what lies there has: lava and tar are too thick for more than a slow swell. */
double thinOf(const Land& land) { return land.model->waters.of == "lava" || land.model->waters.of == "tar" ? 0.06 : 1; }
/** Finds the points of a tile's edges that lie between two of the lattice of twice its step, and which of the two each goes to. */
Sheet rimmed(Sheet w, double x0, double z0, double s) {
  const Floats& p = w.position;
  const double span = LATTICE * s;
  const int n = static_cast<int>(p.size() / 3);
  std::array<std::unordered_map<int, List<int>>, 4> on;
  for (int k = 0; k < n; k++) {
    const double x = p[k * 3] - x0, z = p[k * 3 + 2] - z0;
    if (x != 0 && x != span && z != 0 && z != span) continue;
    for (int q = 0; q < 4; q++) {
      const double along = (q < 2 ? z : x) / s;
      if ((q < 2 ? x : z) != (q & 1 ? span : 0) || along != round(along)) continue;
      on[q][static_cast<int>(along)].push_back(k);
    }
  }
  for (const auto& side : on) {
    std::unordered_map<int, int> goes;
    List<uint32_t> out;
    for (const auto& [along, list] : side) if (along % 2) for (const int k : list) {
      const auto to = [&](int at) {
        if (const auto there = side.find(at); there != side.end()) for (const int q : there->second) if (abs(p[q * 3 + 1] - p[k * 3 + 1]) < 0.3 && w.of[q * 3] == w.of[k * 3]) return q;
        return -1;
      };
      int q = to(along - 1);
      if (q < 0) q = to(along + 1);
      if (q >= 0) goes[k] = q;
    }
    if (!goes.empty()) for (std::size_t i = 0; i < w.index.size(); i++)
      if (const auto to = goes.find(static_cast<int>(w.index[i])); to != goes.end()) out.push_back(static_cast<uint32_t>(i)), out.push_back(w.index[i]), out.push_back(static_cast<uint32_t>(to->second));
    w.rims.push_back(std::move(out));
  }
  return w;
}
}  // namespace
Opt<Sheet> openSheet(const Land& land, const Tile& t) {
  constexpr int few = 9, by = LATTICE / (few - 1);
  const double s = stepOf(land, t), x0 = t.i * LATTICE * s, z0 = t.j * LATTICE * s, hx = land.model->size[0] / 2, hz = land.model->size[1] / 2;
  Sheet w{.position = Floats(M * M * 3), .depth = Floats(M * M), .flow = Floats(M * M * 2), .of = Floats(M * M * 3)};
  Floats &depth = w.depth, rough(few * few);
  double least = INF;
  int seas = 0;
  for (int k = 0; k < few * few; k++) {
    const double x = x0 + (k % few) * by * s, z = z0 + (k / few) * by * s;
    const bool here = bodyAt(land, x, z) == SEA;
    rough[k] = here ? -heightAt(land, x, z) : -9, least = min(least, rough[k]), seas += here;
  }
  if (least > 14) {
    // (where it is deep all over nobody can tell how deep)
    for (int j = 0, k = 0; j < M; j++) for (int i = 0; i < M; i++, k++) {
      const int a = min(few - 2, i / by), b = min(few - 2, j / by), q = b * few + a;
      const double u = double(i) / by - a, v = double(j) / by - b;
      depth[k] = (rough[q] * (1 - u) + rough[q + 1] * u) * (1 - v) + (rough[q + few] * (1 - u) + rough[q + few + 1] * u) * v;
    }
  } else {
    const Floats high = land::latticeOf(land, t.level, t.i * LATTICE, t.j * LATTICE, M, M);
    for (int k = 0; k < M * M; k++) {
      depth[k] = -high[k];
      if (seas < few * few && depth[k] > 0 && bodyAt(land, x0 + (k % M) * s, z0 + (k / M) * s) != SEA) depth[k] = -9;
    }
  }
  const double thin = thinOf(land);
  for (int k = 0; k < M * M; k++) w.position[k * 3] = x0 + (k % M) * s, w.position[k * 3 + 2] = z0 + (k / M) * s, w.of[k * 3 + 1] = thin;
  for (int j = 0; j < LATTICE; j++) for (int i = 0; i < LATTICE; i++) {
    const int a = j * M + i;
    const double x = x0 + (i + 0.5) * s, z = z0 + (j + 0.5) * s;
    if ((abs(x) < hx && abs(z) < hz) || max(max(depth[a], depth[a + 1]), max(depth[a + M], depth[a + M + 1])) < -RISE) continue;
    for (const int k : {a, a + M, a + 1, a + 1, a + M, a + M + 1}) w.index.push_back(static_cast<uint32_t>(k));
  }
  if (w.index.empty()) return {};
  return rimmed(std::move(w), x0, z0, s);
}

namespace {
struct Feet { List<Foot> list; };
/** How open each lake is to the wind, as `calmOver` has it, by its number. */
struct Openness { List<double> by; };
const List<double>& opensOf(const Land& land) {
  return land.side.keep<Openness>([&] {
    return Openness{map(land.lakes, [&](const Lake& l) {
      const Opt<Water> w = waterAt(land, l.middle[0], l.middle[1]);
      const double full = 1 - sky::calmAt(w ? w->depth : 0);
      return w && full > 1e-3 ? (1 - sky::calmOver(land, l.middle[0], l.middle[1])) / full : 0.02;
    })};
  }).by;
}
}  // namespace
const List<Foot>& footsOf(const Land& land) {
  return land.rivers.side().keep<Feet>([&] {
    Feet out;
    for (const River& r : land.rivers) for (std::size_t n = 0; n < r.falls.size(); n++) {
      const River::Fall& q = r.falls[n];
      const V2 &a = r.line[q.at], &b = r.line[q.at + 1];
      const double l = either(len(b[0] - a[0], b[1] - a[1]), 1), top = q.top, foot = r.falls[lastOf(r, static_cast<int>(n))].foot, far = reachOf(r, q, foot);
      const V2 way{(b[0] - a[0]) / l, (b[1] - a[1]) / l};
      out.list.push_back({.x = a[0] + way[0] * far, .z = a[1] + way[1] * far, .y = foot, .wide = 1 + r.width[q.at] * 0.45 + min(6, (top - foot) * 0.12), .way = way, .lip = a, .top = top, .half = r.width[q.at] / 2});
    }
    return out;
  }).list;
}
Sheet sheetOf(const Land& land, const Tile& t, Buffers b) {
  const Rect r = rectOf(land, t);
  const int n = static_cast<int>(b.position.size() / 3);
  const List<Foot> near = filter(footsOf(land), [&](const Foot& f) { return f.x + f.wide * 3 > r[0] && f.x - f.wide * 3 < r[2] && f.z + f.wide * 3 > r[1] && f.z - f.wide * 3 < r[3]; });
  const List<double>& open = opensOf(land);
  const double thin = thinOf(land);
  Floats of(n * 3);
  for (int k = 0; k < n; k++) {
    const double x = b.position[k * 3], y = b.position[k * 3 + 1], z = b.position[k * 3 + 2];
    const int body = (*b.whose)[k];
    double whose = body, wind = (body == 0 ? 1 : body == 2 ? 0.03 : 0.015) * thin, beaten = 0;
    if (body == 1) {
      int l = bodyAt(land, x, z) - LAKE;
      if (l < 0 || l >= static_cast<int>(open.size())) l = findIndex(land.lakes, [&](const Lake& q) { return abs(q.level - y) < 0.01; });
      wind = l >= 0 ? open[l] : 0.02 * thin;
    } else if (body == 3) {
      // (a harbour goes with the tide, and a moat by a river with its flood)
      const land::Wet wet = land::wetAt(land, x, z);
      if (wet.who != NONE && wet.dug) if (const Opt<Str> tied = land::openTo(land, *wet.dug)) whose = *tied == "sea" ? 0.3 : 1;
    }
    for (const Foot& f : near) {
      const double dx = x - f.x, dz = z - f.z, on = dx * f.way[0] + dz * f.way[1];
      // (from its foot the stream runs on down)
      if (y - f.y > 1.5 || f.y - y > 1.5 + 0.5 * max(on, 0)) continue;
      const double off = dz * f.way[0] - dx * f.way[1], d = len(on > 0 ? on / 2.4 : on, off) / f.wide;
      beaten = max(beaten, pow(1 - min(1, d), 0.8));
    }
    of[k * 3] = whose, of[k * 3 + 1] = wind, of[k * 3 + 2] = beaten;
  }
  return rimmed({.position = std::move(b.position), .depth = std::move(*b.depth), .flow = std::move(*b.flow), .of = std::move(of), .index = std::move(*b.index)}, r[0], r[1], stepOf(land, t));
}
Opt<Sheet> finer(const Land& land, const Tile& t, const Sheet& whole) {
  const Rect r = rectOf(land, t);
  const Floats& p = whole.position;
  const List<uint32_t>& index = whole.index;
  const int64_t n = static_cast<int64_t>(whole.depth.size());
  Sheet s;
  List<uint32_t> one, two;
  // (points by the two they lie between, in a table of their own)
  std::size_t slots = 1;
  while (slots <= index.size()) slots *= 2;
  List<int64_t> keys(slots, -1);
  List<uint32_t> at(slots);
  const auto point = [&](uint32_t a, uint32_t b) {
    const uint32_t lo = min(a, b), hi = max(a, b);
    const int64_t key = lo * n + hi;
    uint32_t k = (lo * 0x9e3779b1u) ^ (hi * 0x85ebca6bu);
    for (k ^= k >> 15; keys[k &= static_cast<uint32_t>(slots - 1)] != key; k++) if (keys[k] < 0) {
      keys[k] = key, at[k] = static_cast<uint32_t>(one.size()), one.push_back(a), two.push_back(b);
      break;
    }
    return at[k];
  };
  for (std::size_t i = 0; i < index.size(); i += 3) {
    const uint32_t a = index[i], b = index[i + 1], c = index[i + 2];
    const double x = (p[a * 3] + p[b * 3] + p[c * 3]) / 3, z = (p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3;
    if (x < r[0] || x >= r[2] || z < r[1] || z >= r[3]) continue;
    const uint32_t u = point(a, a), v = point(b, b), w = point(c, c), uv = point(a, b), vw = point(b, c), wu = point(c, a);
    for (const uint32_t k : {u, uv, wu, uv, v, vw, wu, vw, w, uv, vw, wu}) s.index.push_back(k);
  }
  if (s.index.empty()) return {};
  const auto mid = [&](const Floats& list, int wide) {
    Floats m(one.size() * wide);
    std::size_t o = 0;
    for (std::size_t k = 0; k < one.size(); k++) for (int q = 0; q < wide; q++) m[o++] = (list[one[k] * wide + q] + list[two[k] * wide + q]) / 2;
    return m;
  };
  s.position = mid(p, 3), s.depth = mid(whole.depth, 1), s.flow = mid(whole.flow, 2), s.of = mid(whole.of, 3);
  // (nothing is half the sea's and half a river's)
  for (std::size_t k = 0; k < one.size(); k++) s.of[k * 3] = whole.of[one[k] * 3];
  return rimmed(std::move(s), r[0], r[1], stepOf(land, t));
}
void stitch(List<uint32_t>& index, const List<List<uint32_t>>& rims, int was, int is) {
  for (int q = 0; q < 4; q++) if (((was ^ is) >> q) & 1) {
    const List<uint32_t>& r = rims[q];
    for (std::size_t i = 0; i < r.size(); i += 3) index[r[i]] = (is >> q) & 1 ? r[i + 2] : r[i + 1];
  }
}

namespace {
/** Tiles that finer ones are cut from, the last few of a land, the one asked for last at the end: those round the eye are asked for one after the other. */
struct Parents { List<std::pair<Tile, std::shared_ptr<const Sheets>>> list; };
constexpr std::size_t KEEP = 12;
std::shared_ptr<const Sheets> parentOf(const Land& land, const Tile& t) {
  auto& list = land.side.keep<Parents>([] { return Parents{}; }).list;
  std::shared_ptr<const Sheets> had;
  for (std::size_t q = 0; q < list.size() && !had; q++) if (list[q].first.level == t.level && list[q].first.i == t.i && list[q].first.j == t.j) had = list[q].second, list.erase(list.begin() + static_cast<std::ptrdiff_t>(q));
  if (!had) had = std::make_shared<const Sheets>(sheetsOf(land, t));
  list.push_back({t, had});
  if (list.size() > KEEP) list.erase(list.begin());
  return had;
}
}  // namespace
Sheets sheetsOf(const Land& land, const Tile& tile) {
  Sheets out;
  if (tile.level >= 0) {
    const Lying l = lies(land, tile);
    if (l.inside) if (Opt<Mesh> m = waterMesh(land, tile)) {
      Named<Buffers>& parts = m->groups[0].parts;
      if (Buffers* water = parts.find("water"); water && water->index && !water->index->empty()) out.here = sheetOf(land, tile, std::move(*water));
      if (Buffers* fall = parts.find("fall")) out.fall = std::move(*fall);
    }
    if (l.outside && opens(land)) if (Opt<Sheet> sea = openSheet(land, tile)) out.open = std::move(*sea);
    return out;
  }
  const auto whole = parentOf(land, {.level = tile.level + 1, .i = tile.i >> 1, .j = tile.j >> 1});
  if (whole->here) if (Opt<Sheet> s = finer(land, tile, *whole->here)) out.here = std::move(*s);
  if (whole->open) if (Opt<Sheet> s = finer(land, tile, *whole->open)) out.open = std::move(*s);
  if (whole->fall && !(tile.i & 1) && !(tile.j & 1)) out.fall = whole->fall;
  return out;
}

}  // namespace env::mesh
