#include "tile.h"
#include "../land/sample.h"
#include "../scatter/index.h"
#include "../scatter/lie.h"
#include "../sky/lying.h"
#include "around.h"
#include "ground.h"

namespace env::mesh {
using land::LATTICE;
using land::RIMMED;
namespace {
uint8_t byte(double v) { return v <= 0 ? 0 : v >= 1 ? 255 : static_cast<uint8_t>(round(v * 255)); }
int16_t short_(double v) { return static_cast<int16_t>(round(clamp(v, -1, 1) * 32767)); }
/** The way the ground faces at the points of a tile on the triangles of the next level up, x and z. */
List<int16_t> facing(const Land& land, const Tile& t) {
  const Shared<F32> f = land::rimmedOf(land, {t.level + 1, t.i >> 1, t.j >> 1});
  const int m = LATTICE + 1, half = LATTICE / 2 + 1, a = (t.i & 1) * (LATTICE / 2) + 1, b = (t.j & 1) * (LATTICE / 2) + 1;
  const double s = 4 * land.step * (1 << t.level);
  Floats nx(half * half), nz(half * half);
  List<int16_t> out(m * m * 2);
  for (int j = 0, k = 0; j < half; j++) for (int i = 0; i < half; i++, k++) {
    const int q = (b + j) * RIMMED + a + i;
    const double dx = (f[q + 1] - f[q - 1]) / s, dz = (f[q + RIMMED] - f[q - RIMMED]) / s, l = sqrt(dx * dx + 1 + dz * dz);
    nx[k] = -dx / l, nz[k] = -dz / l;
  }
  between(half, [&](int o, int p, int q) { out[o * 2] = short_((nx[p] + nx[q]) / 2), out[o * 2 + 1] = short_((nz[p] + nz[q]) / 2); });
  return out;
}
}  // namespace

Lies lying(const Land& land, const Floats& at, double step, bool wood, int m, const List<int>& from, bool past) {
  static const Lying CLEAR = [] { Lying l; l.snow = 1, l.line = -1e9; return l; }();
  const int n = static_cast<int>(at.size()) / 3, M = m * m;
  const auto& noises = sky::noisesOf(land);
  const Noise2 &r = noises.ragged, &p = noises.puddles;
  Lies out{Bytes(n * 4), Bytes(n * 4), {}};
  Bytes &lies = out.lies, &place = out.place;
  if (wood) out.wood = Bytes(n * 4);
  Bytes* woods = out.wood ? &*out.wood : nullptr;
  const auto seen = [&](double long_) { return 1 - smooth(0.45, 1.3, step / long_); };
  const double A = sky::BAYS[0][0], B = sky::BAYS[1][0], C = sky::BAYS[2][0], a = sky::BAYS[0][1] * seen(A), b = sky::BAYS[1][1] * seen(B), c = sky::BAYS[2][1] * seen(C), D = sky::HOLLOWS[0][0], E = sky::HOLLOWS[1][0], d = sky::HOLLOWS[0][1] * seen(D), e = sky::HOLLOWS[1][1] * seen(E);
  const bool covers = some(land.laid, [](const auto& w) { return w->work.is.template is<work::Cover>(); }), fine = step <= land.cell;
  const Land* on = &land;
  const scatter::Lie* l = &scatter::lieOf(*on);
  // (how snow is blown about goes by the land's raster, and changes from one of its points to the next)
  const auto gathers = [&](int k, double x, double y, double z) { lies[k * 4 + 1] = max(uint8_t(1), byte(sky::snowLies(*on, x, z, y, 1, CLEAR) / FOLD)); };
  const auto slow = [&](int k, double x, double y, double z) {
    const int q = k * 4;
    if (!fine) gathers(k, x, y, z);
    lies[q + 3] = byte(smooth(150, 250, scatter::read8(*on, on->damp, x, z)) * 0.6), place[q] = byte(scatter::read8(*on, on->open, x, z) / 255);
    if (!woods) return;
    const V2 trees = scatter::treesOver(*on, x, z);
    const auto here = scatter::countriesAt(*l, x, z);
    int best = 0;
    for (int i = 1; i < here.n; i++) if (here.share[i] > here.share[best]) best = i;
    place[q + 3] = byte(trees[0]), (*woods)[q] = static_cast<uint8_t>(here.at[best]), (*woods)[q + 1] = byte(trees[1] / 40);
  };
  for (int k = 0; k < n; k++) {
    if (k >= M && from[k - M] >= 0) continue;
    const int q = k * 4;
    const double x = at[k * 3], y = at[k * 3 + 1], z = at[k * 3 + 2];
    if (past) if (const Land* g = &landAt(land, x, z); g != on) on = g, l = &scatter::lieOf(*g);
    if (k >= M || (!((k % m) & 1) && !((k / m) & 1))) slow(k, x, y, z);
    if (fine) gathers(k, x, y, z);
    lies[q] = byte(0.5 + (r(x / A, z / A) * a + r(x / B, z / B) * b + (c > 0.3 ? r(x / C, z / C) * c : 0)) / (2 * RAGGED));
    if (d > 0) lies[q + 2] = byte(0.5 + 0.5 * (p(x / D, z / D) * d + (e > 0 ? p(x / E, z / E) * e : 0)));
    if (!l->near[scatter::pointOf(*on, x, z)]) continue;
    const auto wet = land::wetAt(*on, x, z);
    if (wet.who == SEA) place[q + 1] = 255;
    else if (wet.who != NONE) place[q + 2] = byte(1 - (y - wet.level) / 0.5);
  }
  const int half = (m + 1) / 2;
  const auto whole = [&](int c) { return ((c / half) * 2 * m + (c % half) * 2) * 4; };
  between(half, [&](int o, int p, int q) {
    if (p == q) return;
    const int u = whole(p), v = whole(q), w = o * 4;
    const auto mean = [&](Bytes& l, int i) { l[w + i] = static_cast<uint8_t>((l[u + i] + l[v + i]) >> 1); };
    if (!fine) mean(lies, 1);
    mean(lies, 3), mean(place, 0), mean(place, 3);
    if (woods) (*woods)[w] = (*woods)[u], mean(*woods, 1);
  });
  // (a skirt hangs from the tops of a wood to the ground: a level beside it has them at other heights)
  for (int k = M; k < n; k++) if (from[k - M] >= 0) for (int i = 0, q = k * 4, f = from[k - M] * 4; i < 4; i++) {
    lies[q + i] = lies[f + i], place[q + i] = place[f + i];
    if (woods) (*woods)[q + i] = i == 1 ? 0 : (*woods)[f + i];
  }
  if (covers) for (int k = 0; k < n; k++) if (sky::roofed(land, at[k * 3], at[k * 3 + 2], at[k * 3 + 1])) lies[k * 4 + 1] = lies[k * 4 + 2] = 0;
  return out;
}
Bytes sharesAbove(const Bytes& share, int m) {
  Bytes out = share;
  const int half = (m + 1) / 2;
  const auto at = [&](int c) { return ((c / half) * 2 * m + (c % half) * 2) * 8; };
  between(half, [&](int o, int p, int q) {
    if (p == q) return;
    const int a = at(p), b = at(q);
    for (int e = 0; e < 8; e++) out[o * 8 + e] = static_cast<uint8_t>((share[a + e] + share[b + e]) >> 1);
  });
  return out;
}
Packed packed(List<uint32_t> index, int points) {
  if (points < 65536) return List<uint16_t>(index.begin(), index.end());
  return index;
}
List<int16_t> shorts(const Floats& normal) {
  const int n = static_cast<int>(normal.size()) / 3;
  List<int16_t> out(n * 4);
  for (int k = 0; k < n; k++) for (int c = 0; c < 3; c++) out[k * 4 + c] = short_(normal[k * 3 + c]);
  return out;
}

GroundTile groundTile(const Land& land, const Tile& tile, const TileOptions& o) {
  GroundOptions how;
  how.past = o.past;
  GroundLaid laid = groundLaid(land, tile, how);
  Mesh& mesh = laid.mesh;
  Group& g = mesh.groups[0];
  Buffers& b = g.parts["ground"];
  const int n = static_cast<int>(b.position.size()) / 3, M = (LATTICE + 1) * (LATTICE + 1), triangles = static_cast<int>(b.index->size() / 3);
  GroundTile t;
  t.normal = shorts(b.normal), t.above = List<int16_t>(n * 2), t.morph = std::move(*b.morph);
  for (int k = 0; k < n; k++) t.above[k * 2] = t.normal[k * 4], t.above[k * 2 + 1] = t.normal[k * 4 + 2];
  if (tile.level < topLevel(land, o.past)) { const auto up = facing(land, tile); std::copy(up.begin(), up.end(), t.above.begin()); }
  t.low = INF, t.high = -INF;
  for (int k = 0; k < M; k++) t.low = min(t.low, b.position[k * 3 + 1], t.morph[k]), t.high = max(t.high, b.position[k * 3 + 1], t.morph[k]);
  for (int k = M; k < n; k++) t.low = min(t.low, b.position[k * 3 + 1]);
  Lies lies = lying(land, b.position, land.step * (1 << tile.level), o.wood, LATTICE + 1, laid.from, o.past);
  t.over = sharesAbove(*b.share, LATTICE + 1), t.share = std::move(*b.share), t.palette = std::move(*g.palette), t.index = packed(std::move(*b.index), n), t.position = std::move(b.position);
  t.lies = std::move(lies.lies), t.place = std::move(lies.place), t.wood = std::move(lies.wood);
  if (mesh.groups.size() > 1) {
    Mesh walls;
    for (const auto& [part, _] : mesh.groups[1].parts) walls.paints[part] = mesh.paints.at(part);
    walls.triangles = mesh.triangles - triangles, walls.lod = tile.level, walls.groups.push_back(std::move(mesh.groups[1]));
    t.walls = std::move(walls);
  }
  return t;
}

}  // namespace env::mesh
