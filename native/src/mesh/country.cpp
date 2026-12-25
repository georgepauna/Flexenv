#include "country.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../surface/ids.h"
#include "around.h"
#include "ground.h"

namespace env::mesh {
using land::LATTICE;
namespace {
/** Squares along the side of one of its tiles: half as many as of a tile of the place, for it is never near. */
constexpr int SIDE = LATTICE / 2;
struct Shares8 { Bytes share; List<Str> palette; };
/** The surfaces at each place, as shares of the eight that matter most; those past `M` have what the point they hang from has. */
Shares8 sharesOf(const Land& land, const Floats& at, double wide, int M, const List<int>& from) {
  const int n = static_cast<int>(at.size()) / 3, S = static_cast<int>(surface::SURFACE_IDS().size());
  Shares8 out;
  out.share = Bytes(n * 8);
  Doubles weight(S);
  List<land::Cover> covers;
  covers.reserve(M);
  land::CoverOptions o;
  o.wide = wide;
  for (int k = 0; k < M; k++) o.y = double(at[k * 3 + 1]), covers.push_back(land::coverAt(land, at[k * 3], at[k * 3 + 2], o));
  for (const auto& c : covers) for (std::size_t q = 0; q < c.ids.size(); q++) weight[c.ids[q]] += c.shares[q] * c.shares[q];
  List<std::pair<int, double>> all;
  for (int id = 0; id < S; id++) if (weight[id] > 0) all.push_back({id, weight[id]});
  sort(all, [](const auto& a, const auto& b) { return either(b.second - a.second, a.first - b.first); });
  const List<int> top = map(slice(all, 0, 8), [](const auto& v) { return v.first; });
  for (int k = 0; k < M; k++) {
    const auto& c = covers[k];
    double left = 255, sum = 0;
    int big = 0;
    for (std::size_t q = 0; q < c.ids.size(); q++) if (includes(top, int(c.ids[q]))) sum += c.shares[q];
    for (std::size_t q = 0; q < c.ids.size(); q++) {
      const int e = indexOf(top, int(c.ids[q]));
      if (e < 0) continue;
      const double b = min(left, round((c.shares[q] / sum) * 255));
      out.share[k * 8 + e] = toByte(b), left -= b;
      if (b > out.share[k * 8 + big]) big = e;
    }
    out.share[k * 8 + big] = toByte(out.share[k * 8 + big] + left);
  }
  for (int k = M; k < n; k++) for (int e = 0; e < 8; e++) out.share[k * 8 + e] = out.share[from[k - M] * 8 + e];
  out.palette = map(top, [](int id) { return surface::SURFACE_IDS()[id]; });
  return out;
}
}  // namespace

List<Tile> countryTiles(const Land& land, const P3& eye, double near, double far, bool past) {
  List<Tile> out;
  if (land.model->beyond == "void") return out;
  const V2 half = past ? aroundOf(land) : V2{land.model->size[0] / 2, land.model->size[1] / 2};
  const double hx = half[0], hz = half[1], side = LATTICE * land.step, up = max(land.low - eye[1], 0, eye[1] - land.high);
  int top = 0;
  while (side * (1 << top) < far) top++;
  const auto add = [&](const auto& add, int level, int i, int j) -> void {
    const double s = side * (1 << level), x0 = i * s, z0 = j * s, x1 = x0 + s, z1 = z0 + s;
    if (x0 >= -hx && z0 >= -hz && x1 <= hx && z1 <= hz) return;
    if (len(max(x0 - hx, -hx - x1, 0), max(z0 - hz, -hz - z1, 0)) >= far) return;
    const double dx = max(x0 - eye[0], 0, eye[0] - x1), dz = max(z0 - eye[2], 0, eye[2] - z1), d = near * (1 << level) * 0.5, wide = s / SIDE;
    // (and at the place's edge its squares must end where the place does)
    const bool over = x0 < hx && z0 < hz && x1 > -hx && z1 > -hz, whole = !over || (mod(hx, wide) == 0 && mod(hz, wide) == 0);
    if (level > 0 && (!whole || dx * dx + up * up + dz * dz < d * d)) for (int q = 0; q < 4; q++) add(add, level - 1, i * 2 + (q & 1), j * 2 + (q >> 1));
    else out.push_back({level, i, j});
  };
  const double s = side * (1 << top);
  const int nx = toInt(ceil((hx + far) / s)), nz = toInt(ceil((hz + far) / s));
  for (int j = -nz; j < nz; j++) for (int i = -nx; i < nx; i++) add(add, top, i, j);
  return out;
}

Opt<GroundTile> countryTile(const Land& land, const Tile& tile, bool past) {
  const Land* w = wideLand(land);
  if (!w) return {};
  const int m = SIDE + 1, rim = m + 4;
  const double s = land::stepOf(land, tile) * 2;
  const Rect rect = tileRect(land, tile);
  const double x0 = rect[0], z0 = rect[1];
  Floats h(rim * rim);
  const V2 half = past ? aroundOf(land) : V2{land.model->size[0] / 2, land.model->size[1] / 2};
  const double hx = half[0], hz = half[1];
  double top = -INF;
  for (int j = 0, k = 0; j < rim; j++) for (int i = 0; i < rim; i++, k++) h[k] = countryAt(land, x0 + (i - 2) * s, z0 + (j - 2) * s), top = max(top, h[k]);
  if (land.model->waters.sea && top < -max(12, land.model->waters.clear * 1.5)) return {};
  const int M = m * m;
  const auto at = [&](int i, int j) { return (j + 2) * rim + i + 2; };
  const auto there = [&](int i, int j) { return i >= 0 && j >= 0 && i < SIDE && j < SIDE && !(abs(x0 + (i + 0.5) * s) < hx && abs(z0 + (j + 0.5) * s) < hz); };
  List<double> pos, morph;
  Floats own(M * 3);
  List<int16_t> up(M * 2);
  List<uint32_t> index;
  List<int> from;
  const auto face = [&](int i, int j, int by) {
    const double dx = (h[at(i + by, j)] - h[at(i - by, j)]) / (2 * by * s), dz = (h[at(i, j + by)] - h[at(i, j - by)]) / (2 * by * s), l = sqrt(dx * dx + 1 + dz * dz);
    return V2{-dx / l, -dz / l};
  };
  for (int j = 0; j < m; j++) for (int i = 0; i < m; i++) append(pos, P3{x0 + i * s, h[at(i, j)], z0 + j * s});
  between(SIDE / 2 + 1, [&](int o, int p, int q) {
    const int c = SIDE / 2 + 1, a = (p % c) * 2, b = (p / c) * 2, d = (q % c) * 2, e = (q / c) * 2;
    const V2 n = face(o % m, o / m, 1), u = face(a, b, 2), v = face(d, e, 2);
    own[o * 3] = n[0], own[o * 3 + 1] = sqrt(max(0, 1 - n[0] * n[0] - n[1] * n[1])), own[o * 3 + 2] = n[1];
    up[o * 2] = static_cast<int16_t>(round(((u[0] + v[0]) / 2) * 32767)), up[o * 2 + 1] = static_cast<int16_t>(round(((u[1] + v[1]) / 2) * 32767)), morph.push_back((h[at(a, b)] + h[at(d, e)]) / 2);
  });
  // (a skirt hangs wherever a square has none beside it: at the sides of the tile and along the edge of the place)
  std::unordered_map<int, uint32_t> hung;
  const double deep = 1 + 0.3 * s;
  const auto foot = [&](int k) {
    const auto [it, fresh] = hung.try_emplace(k, static_cast<uint32_t>(pos.size() / 3));
    if (fresh) append(pos, P3{pos[k * 3], pos[k * 3 + 1] - deep, pos[k * 3 + 2]}), morph.push_back(morph[k] - deep), from.push_back(k);
    return it->second;
  };
  const auto hang = [&](int a, int b) {
    const uint32_t A = a, B = b, fa = foot(a), fb = foot(b);
    append(index, std::array<uint32_t, 6>{A, fa, B, B, fa, fb});
  };
  for (int j = 0; j < SIDE; j++) for (int i = 0; i < SIDE; i++) {
    if (!there(i, j)) continue;
    const int a = j * m + i, b = a + 1, c = a + m, d = c + 1;
    for (const int v : {a, c, b, b, c, d}) index.push_back(static_cast<uint32_t>(v));
    if (!there(i - 1, j)) hang(a, c);
    if (!there(i + 1, j)) hang(d, b);
    if (!there(i, j - 1)) hang(b, a);
    if (!there(i, j + 1)) hang(c, d);
  }
  if (index.empty()) return {};
  const int n = static_cast<int>(pos.size()) / 3;
  const double W = w->model->size[0] / 2, D = w->model->size[1] / 2;
  Floats seen(n * 3);
  GroundTile t;
  t.normal = List<int16_t>(n * 4), t.above = List<int16_t>(n * 2);
  std::copy(up.begin(), up.end(), t.above.begin());
  for (int k = 0; k < n; k++) {
    const int o = k < M ? k : from[k - M];
    for (int c = 0; c < 3; c++) t.normal[k * 4 + c] = static_cast<int16_t>(round(own[o * 3 + c] * 32767));
    if (k >= M) t.above[k * 2] = up[o * 2], t.above[k * 2 + 1] = up[o * 2 + 1];
    seen[k * 3] = mirrored(pos[k * 3], W), seen[k * 3 + 1] = pos[o * 3 + 1], seen[k * 3 + 2] = mirrored(pos[k * 3 + 2], D);
  }
  Shares8 shares = sharesOf(*w, seen, s, M, from);
  t.low = INF, t.high = -INF;
  for (int k = 0; k < n; k++) t.low = min(t.low, pos[k * 3 + 1], morph[k]), t.high = max(t.high, pos[k * 3 + 1], morph[k]);
  Lies lies = lying(*w, seen, s, true, m, from);
  t.position = Floats(pos.begin(), pos.end()), t.index = packed(std::move(index), n), t.morph = Floats(morph.begin(), morph.end());
  t.over = sharesAbove(shares.share, m), t.share = std::move(shares.share), t.palette = std::move(shares.palette), t.lies = std::move(lies.lies), t.place = std::move(lies.place), t.wood = std::move(lies.wood);
  return t;
}

Mesh rimMesh(const Land& land) {
  const double w = land.model->size[0], d = land.model->size[1], hx = w / 2, hz = d / 2, s = land.step, foot = min(land.low, land.model->waters.sea ? 0 : INF) - max(5, max(w, d) * 0.05);
  const Str stone = land.model->kinds[land.kind[0]].stone;
  Buffers b;
  b.index.emplace();
  // round it with the place to the left: what is on the right is outside
  const V2 corners[4] = {{-hx, -hz}, {-hx, hz}, {hx, hz}, {hx, -hz}}, ways[4] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};
  double u = 0;
  for (int c = 0; c < 4; c++) {
    const double ax = corners[c][0], az = corners[c][1], bx = corners[(c + 1) % 4][0], bz = corners[(c + 1) % 4][1], long_ = abs(bx - ax) + abs(bz - az);
    const int n = toInt(round(long_ / s));
    for (int i = 0; i <= n; i++) {
      const double x = lerp(ax, bx, double(i) / n), z = lerp(az, bz, double(i) / n), y = land::groundAt(land, x, z);
      const uint32_t first = static_cast<uint32_t>(b.position.size() / 3);
      // (a dark band of earth under the turf, then rock)
      for (const V2& p : {V2{y, 0.55}, V2{y - 0.5, 0.45}, V2{y - 1.1, 1}, V2{min(foot, y - 1.2), 0.8}}) append(b.position, P3{x, p[0], z}), append(b.normal, P3{ways[c][0], 0, ways[c][1]}), append(b.uv, V2{u + i * s, p[0]}), append(b.color, P3{p[1], p[1], p[1]});
      if (i < n) for (uint32_t q = first; q < first + 3; q++) append(*b.index, std::array<uint32_t, 6>{q, q + 1, q + 4, q + 4, q + 1, q + 5});
    }
    u += long_;
  }
  Mesh out;
  out.triangles = static_cast<int>(b.index->size() / 3);
  Paint p;
  p.color = "#ffffff", p.kind = "matte", p.surface = stone, out.paints["rim"] = p;
  Group g{"rim", "ground", {}, {}};
  g.parts["rim"] = std::move(b), out.groups.push_back(std::move(g));
  return out;
}

}  // namespace env::mesh
