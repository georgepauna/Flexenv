#include "things.h"
#include "../flora/index.h"
#include "../mesh/around.h"
#include "../rocks/index.h"
#include "../scatter/index.h"

namespace env::paint {
namespace {
bool isRock(const Layer& layer) { return layer == "rocks" || layer == "stones"; }
/** Metres off at which a metre is about seven pixels of a screen of 1080 lines, and is let go: less of a machine that is spared. */
double lets(const Fineness& q) { return 40 + q.far / 14; }
}  // namespace

Ranges rangesOf(const Layer& layer, double high, const Fineness& q) {
  if (layer == "grass" || layer == "small") {
    // (these are drawn round the eye alone; ears of corn and heads of flowers change late, for theirs is a change one sees)
    const double k = min(1.3, max(0.75, sqrt(high / 0.4))), most = q.grass;
    return {{min(q.plants[0] * 0.36 * k, most * 0.3), min((6 + q.plants[1] * (layer == "small" ? 0.4 : 0.26)) * k, most * 0.75), most}, most, false};
  }
  // (reeds are denser and bushes simpler at level 2, which is to be seen from afar alone)
  const double k = min(1.7, max(0.3, sqrt(high / 12))), far = layer == "trees" ? q.far : min(q.far * (layer == "rocks" ? 0.75 : 0.32), lets(q) * high);
  P3 near{};
  for (int i = 0; i < 3; i++) near[i] = min(q.plants[i] * (i == 1 && layer == "under" ? max(k, 0.55) : k), far);
  const bool pictured = (layer == "trees" || layer == "under") && far > near[2] * 1.2;
  if (!pictured) near[2] = far;
  return {near, far, pictured};
}
std::array<int, 3> variantsOf(const Layer& layer, const Fineness& q) {
  const int* at = isRock(layer) ? ROCK_VARIANTS_AT : VARIANTS_AT;
  const bool small = layer == "grass" || layer == "small" || layer == "stones";
  const int most = q.calls < 400 ? 1 : q.calls < 1000 ? 2 : small ? 3 : layer == "under" && q.calls < 1600 ? 3 : 9;
  return {std::min(at[0], most), small || most < 3 ? 1 : std::min(at[1], most), 1};
}
Sizes sizesOf(const Layer& layer, const Str& kind) {
  const bool rock = isRock(layer);
  Sizes o;
  for (int v = 0; v < (rock ? ROCK_VARIANTS_AT[0] : VARIANTS); v++) {
    if (rock) { o.size.push_back(rocks::rockOf(kind, v).size); continue; }
    const Plant& p = flora::plantOf(kind, v);
    o.size.push_back({max(p.crown * 2, 0.02), max(p.height, 0.02), max(p.crown * 2, 0.02)});
  }
  double sum = 0;
  for (const P3& x : o.size) sum += rock ? max(x[1], (x[0] + x[2]) / 2) : max(x[1], x[0] * 0.6);
  o.high = sum / static_cast<double>(o.size.size());
  return o;
}
List<Str> kindsIn(const Model& model, const Layer& layer) {
  List<Str> ids;
  const auto put = [&](const Str& id) { if (!includes(ids, id)) ids.push_back(id); };
  for (const Kind& k : model.kinds) {
    const Stand& s = k.stand;
    for (const auto& [id, share] : layer == "trees" ? s.trees : layer == "under" ? s.under : layer == "rocks" ? s.rocks.of : layer == "stones" ? s.stones.of : layer == "small" ? s.small : s.grass) put(id);
  }
  // (a hedge or a wall is no country's own, nor what somebody puts there)
  if (layer == "under") put("hedgebush"), put("reeds");
  if (layer == "stones") put("drystone");
  const auto there = [&](const auto& all, const Str& id) { return std::any_of(all.begin(), all.end(), [&](const auto& x) { return x.id == id; }); };
  std::erase_if(ids, [&](const Str& id) { return !(isRock(layer) ? there(rocks::ROCKS(), id) : there(SPECIES(), id)); });
  return ids;
}
P3 boleOf(const Str& kind) {
  double clear = INF, thick = -INF;
  for (int v = 0; v < VARIANTS; v++) { const Plant& p = flora::plantOf(kind, v); clear = min(clear, p.clear / p.height), thick = max(thick, p.trunk); }
  // (it goes on for some way behind the lowest leaves)
  return {clear + 0.25 * (1 - clear), thick * 2.2 + 0.05, flora::speciesOf(kind).leaves[3] ? 0.0 : 1.0};
}

namespace {
/** How damp the ground is at a place, 0 to 1. */
double dampOf(const Land& from, double x, double z) {
  const Land& land = mesh::landAt(from, x, z);
  const int i = static_cast<int>(min(land.nx - 1, max(0, round((x + land.model->size[0] / 2) / land.cell)))), j = static_cast<int>(min(land.nz - 1, max(0, round((z + land.model->size[1] / 2) / land.cell))));
  return land.damp[j * land.nx + i] / 255.0;
}
double over(const Land& land, double x, double z) { return scatter::treesOver(mesh::landAt(land, x, z), x, z)[0]; }
/** Writes how much of the sky the trees over each bush of a plot shut out, as it is in the middle of its eight metres. */
void shadeOver(const Land& land, const Strewn& s, Floats& to) {
  constexpr int n = 8;
  const double side = double(PLOT) / n, x0 = double(s.px) * PLOT, z0 = double(s.pz) * PLOT;
  Floats shut(n * n, -1);
  const auto at = [&](double v) { return static_cast<int>(min(n - 1, max(0, floor(v / side)))); };
  for (int k = 0; k < s.count; k++) {
    const int i = at(s.at[k * 3] - x0), j = at(s.at[k * 3 + 2] - z0), o = j * n + i;
    if (shut[o] < 0) shut[o] = over(land, x0 + (i + 0.5) * side, z0 + (j + 0.5) * side);
    to[k] = shut[o];
  }
}
/** Writes how closely trees stand round each of a plot, 0 to 1: how much of the ground there their crowns cover. What is over the edge of the plot is reckoned from how the woods are laid out, by as much as that comes to in the plot itself. */
void crowds(const Land& land, const Strewn& s, Floats& to) {
  constexpr int n = 8, m = n + 2;
  const double side = double(PLOT) / n;
  Floats cover(m * m);
  const auto at = [&](double v, double from) { return static_cast<int>(min(n, max(1, floor((v - from) / side) + 1))); };
  const auto cell = [&](int i) { return at(s.at[i * 3 + 2], double(s.pz) * PLOT) * m + at(s.at[i * 3], double(s.px) * PLOT); };
  const auto laid = [&](int i, int j) { return over(land, s.px * double(PLOT) + (i - 0.5) * side, s.pz * double(PLOT) + (j - 0.5) * side); };
  List<Sizes> sizes;
  for (const Str& k : s.kinds) sizes.push_back(sizesOf(s.layer, k));
  for (int i = 0; i < s.count; i++) {
    const List<P3>& size = sizes[s.kind[i]].size;
    const double r = size[s.variant[i] < size.size() ? s.variant[i] : 0][0] * 0.5 * s.scale[i];
    cover[cell(i)] += (PI * r * r) / (side * side);
  }
  double is = 0, ought = 0;
  for (int j = 1; j <= n; j++) for (int i = 1; i <= n; i++) {
    is += min(1.5, cover[j * m + i]);
    if ((i + j) % 4 == 0) ought += laid(i, j) * 4;
  }
  const double by = ought > 0 ? min(2, is / ought) : 0;
  if (by != 0) for (int k = 0; k < m; k++) for (const auto& [i, j] : std::array<std::array<int, 2>, 4>{{{k, 0}, {k, m - 1}, {0, k}, {m - 1, k}}}) cover[j * m + i] = laid(i, j) * by;
  for (int i = 0; i < s.count; i++) {
    const int o = cell(i);
    double sum = 0;
    for (int j = -m; j <= m; j += m) for (int k = -1; k <= 1; k++) sum += min(1.5, cover[o + j + k]);
    const double u = min(1, max(0, (sum / 9 - 0.15) / 0.75));
    to[i] = u * u * (3 - 2 * u);
  }
}
}  // namespace
double mossOn(const Land& land, double x, double z, double tint) { return max(0, min(1, (land.model->climate.rain - 0.35) * 1.5 + (dampOf(land, x, z) - 0.45) * 0.8 + (tint - 0.5) * 0.5)); }
Floats ownOf(const Land& land, const Strewn& s) {
  Floats to(s.count);
  if (isRock(s.layer)) for (int i = 0; i < s.count; i++) to[i] = mossOn(land, s.at[i * 3], s.at[i * 3 + 2], s.tint[i]);
  if (s.layer == "under") shadeOver(land, s, to);
  if (s.layer == "trees") crowds(land, s, to);
  return to;
}
double thickAt(double far, double most) {
  const double u = far / most;
  return u >= 1 ? 0 : (u < FULL ? 1 : 1 - (1 - THIN) * pow((u - FULL) / (1 - FULL), 0.8)) * min(1, (1 - u) * 8);
}

}  // namespace env::paint
