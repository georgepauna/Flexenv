#include "tufts.h"
#include "../flora/index.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../mesh/around.h"
#include "../sky/tint.h"
#include "../surface/ids.h"
#include "ground.h"
#include "things.h"

namespace env::paint {
using sky::lightOf;

int squaresOf(const Layer& layer) { return layer == "grass" ? 8 : 4; }
namespace {
struct Sorted { List<uint32_t> order, first; };
/** What is strewn in a plot sorted by square and in that by kind: `first` says where each run begins in `order`. */
const Sorted& sortedOf(const Strewn& s) {
  return s.side.keep<Sorted>([&] {
    const int wide = squaresOf(s.layer), kinds = static_cast<int>(s.kinds.size()), slots = wide * wide * kinds;
    const double side = double(PLOT) / wide, x0 = double(s.px) * PLOT, z0 = double(s.pz) * PLOT;
    Sorted o{List<uint32_t>(s.count), List<uint32_t>(slots + 1)};
    List<uint16_t> slot(s.count);
    const auto on = [&](double v) { return static_cast<int>(min(wide - 1, max(0, floor(v / side)))); };
    for (int i = 0; i < s.count; i++) slot[i] = static_cast<uint16_t>((on(s.at[i * 3 + 2] - z0) * wide + on(s.at[i * 3] - x0)) * kinds + s.kind[i]), o.first[slot[i] + 1]++;
    for (int k = 0; k < slots; k++) o.first[k + 1] += o.first[k];
    List<uint32_t> at = o.first;
    for (int i = 0; i < s.count; i++) o.order[at[slot[i]]++] = static_cast<uint32_t>(i);
    return o;
  });
}
}  // namespace
Anchors anchorsIn(const Strewn& s, int square) {
  const Sorted& in = sortedOf(s);
  const int k = static_cast<int>(s.kinds.size());
  Anchors a{in.order, {}};
  for (int kind = 0; kind < k; kind++) {
    const int o = square * k + kind, from = static_cast<int>(in.first[o]), n = static_cast<int>(in.first[o + 1]) - from;
    if (n) a.runs.push_back({kind, from, n});
  }
  return a;
}
V2 heightsIn(const Strewn& s, int square) {
  const Anchors a = anchorsIn(s, square);
  double low = INF, high = -INF;
  for (const Run& r : a.runs) {
    const double tall = sizesOf(s.layer, s.kinds[r.kind]).size[0][1];
    for (int k = r.from; k < r.from + r.n; k++) { const double y = s.at[a.order[k] * 3 + 1]; low = min(low, y), high = max(high, y + tall); }
  }
  return {low, high};
}

namespace {
/** One of the soft noises the ground has its spots by, `u` and `v` in widths of their picture. */
double spot(double u, double v, int c) {
  static const Bytes p = noises().blots;
  const double x = (u - floor(u)) * NOISES, z = (v - floor(v)) * NOISES;
  const int i = static_cast<int>(x), j = static_cast<int>(z);
  const double fx = x - i, fz = z - j;
  const auto at = [&](int a, int b) -> double { return p[((b & (NOISES - 1)) * NOISES + (a & (NOISES - 1))) * 4 + c]; };
  return ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz) / 255;
}
}  // namespace
P3 toneAt(const Land& land, double x, double z) {
  const auto blot = [&](int c) { return min(1, max(0, ((spot(x / 41 + 0.13, z / 41 + 0.41, c) + spot((0.8 * x - 0.6 * z) / 233, (0.6 * x + 0.8 * z) / 233, c)) / 2 - 0.5) * 1.25 + 0.5)); };
  const P3 b{blot(0), blot(1), blot(2)};
  const double broad = spot(z / 610, x / 610, 0);
  P3 sum{};
  double all = 0;
  const auto& paints = land.model->look.paints;
  const land::Cover cover = land::coverAt(mesh::landAt(land, x, z), x, z, {.wide = 1.2});
  for (int q = 0; q < cover.size(); q++) {
    const int id = cover.ids[q];
    const double share = cover.shares[q];
    const SurfaceInfo& i = surface::surfaceInfo(surface::SURFACE_IDS()[id]);
    const Str* paint = paints ? paints->find(i.id) : nullptr;
    const P3 &own = lightOf(i.color), &as = lightOf(paint ? *paint : i.color), &other = lightOf(i.varies);
    const double n = min(1, max(0, (b[id & 1] * 0.45 + broad * 0.55 - 0.36) / 0.38)), over = n * n * (3 - 2 * n) * 0.85, k = share * (0.88 + 0.24 * b[(id & 1) + 1]);
    for (int c = 0; c < 3; c++) sum[c] += (as[c] + ((other[c] * as[c]) / own[c] - as[c]) * over) * k;
    all += share;
  }
  const double by = either(all, 1);
  return {sum[0] / by, sum[1] / by, sum[2] / by};
}

namespace {
/**
 * Tufts that stand about each anchor: enough that they touch, whatever their size, on a machine that can do everything, and more
 * of them where a tuft is but some thin blades. Flowers stand where they were strewn, and what was sown stands in its rows.
 */
double about(const Strewn& s, const Str& kind, double wide, bool blades) { return s.layer == "small" || flora::speciesOf(kind).form != "grass" ? 1 : min(blades ? 6 : 5, max(1.6, (blades ? 3 : 2) / (wide * wide))); }
}  // namespace
Tufts tuftsIn(const Land& land, const Strewn& s, int square, const TuftOptions& o) {
  const Anchors anchors = anchorsIn(s, square);
  const auto& order = anchors.order;
  constexpr int NET = 5;
  const int wide = squaresOf(s.layer);
  const double side = double(PLOT) / wide, x0 = double(s.px) * PLOT + (square % wide) * side, z0 = double(s.pz) * PLOT + (square / wide) * side, per = (NET - 1) / side;
  Floats net(NET * NET * 4);
  // the ground's colour on a net of points, and how it lies
  for (int j = 0; j < NET; j++) for (int i = 0; i < NET; i++) {
    const double x = x0 + i / per, z = z0 + j / per;
    const P3 c = toneAt(land, x, z);
    const int q = (j * NET + i) * 4;
    for (int k = 0; k < 3; k++) net[q + k] = sqrt(min(1, c[k]));
    net[q + 3] = land::groundAt(land, x, z);
  }
  /** What the net says at a place in the square, `u` and `v` in its steps. */
  const auto read = [&](double u, double v, int c) {
    const double x = min(NET - 1.001, max(0, u)), z = min(NET - 1.001, max(0, v));
    const int i = static_cast<int>(x), j = static_cast<int>(z), q = (j * NET + i) * 4 + c;
    const double fx = x - i, fz = z - j;
    return (net[q] * (1 - fx) + net[q + 4] * fx) * (1 - fz) + (net[q + NET * 4] * (1 - fx) + net[q + NET * 4 + 4] * fx) * fz;
  };
  List<Sizes> sizes;
  for (const Run& a : anchors.runs) sizes.push_back(sizesOf(s.layer, s.kinds[a.kind]));
  List<List<double>> keys;
  Tufts t;
  int n = 0;
  for (std::size_t r = 0; r < anchors.runs.size(); r++) {
    const auto& [kind, from, many] = anchors.runs[r];
    // one number holds the number a tuft goes by, its anchor and which about it it is, so that sorting numbers sorts tufts
    const double alone = about(s, s.kinds[kind], sizes[r].size[0][0], o.blades), much = alone > 1 ? alone * o.thick : max(0.5, o.thick);
    const int each = static_cast<int>(ceil(much));
    List<double> key;
    for (int k = from; k < from + many; k++) for (int e = 0; e < each; e++) {
      const double rank = mod(imul(s.number[order[k]] * 8u + static_cast<uint32_t>(e) + 1u, 0x9e3779b1u) / 4294967296.0 + s.turn[order[k]], 1);
      if (rank < much / each) key.push_back(floor(((rank * each) / much) * 65536) * 1048576 + double(order[k]) * 8 + e);
    }
    std::sort(key.begin(), key.end());
    t.runs.push_back({kind, n, static_cast<int>(key.size())}), n += static_cast<int>(key.size()), keys.push_back(std::move(key));
  }
  t.at.resize(n * 3), t.turn.resize(n), t.scale.resize(n), t.lean.resize(n * 2), t.size.resize(n * 2), t.variant.resize(n), t.tint.resize(n), t.ground.resize(n * 3), t.by.resize(n);
  for (std::size_t r = 0; r < keys.size(); r++) for (std::size_t w = 0; w < keys[r].size(); w++) {
    const double key = keys[r][w];
    const int low = static_cast<int>(mod(key, 1048576)), i = low / 8, e = low % 8, k = t.runs[r].from + static_cast<int>(w);
    const List<P3>& size = sizes[r].size;
    const int v = (s.variant[i] + e) % static_cast<int>(size.size());
    const P3 &own = size[v], &first = size[0];
    double x = s.at[i * 3], y = s.at[i * 3 + 1], z = s.at[i * 3 + 2];
    if (e) {
      const double a = s.turn[i] * 5 + e * 2.4, far = min(0.55, max(0.35, first[0]) * (0.4 + 0.6 * mod(e * 0.618 + s.tint[i] * 7, 1))), bx = x + cos(a) * far, bz = z + sin(a) * far;
      y += read((bx - x0) * per, (bz - z0) * per, 3) - read((x - x0) * per, (z - z0) * per, 3), x = bx, z = bz;
    }
    t.at[k * 3] = x, t.at[k * 3 + 1] = y, t.at[k * 3 + 2] = z, t.turn[k] = s.turn[i] + e * 1.9, t.scale[k] = s.scale[i] * (e ? 0.94 : 1), t.lean[k * 2] = s.lean[i * 2], t.lean[k * 2 + 1] = s.lean[i * 2 + 1];
    t.size[k * 2] = own[0] / first[0], t.size[k * 2 + 1] = own[1] / first[1], t.variant[k] = static_cast<uint8_t>(v), t.tint[k] = mod(s.tint[i] + e * 0.17, 1), t.by[k] = floor(key / 1048576) / 65536;
    for (int c = 0; c < 3; c++) t.ground[k * 3 + c] = static_cast<uint8_t>(round(255 * read((x - x0) * per, (z - z0) * per, c)));
  }
  return t;
}

}  // namespace env::paint
