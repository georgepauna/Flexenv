#include "around.h"
#include "../land/sample.h"
#include "../scatter/index.h"
#include "../scatter/lie.h"

namespace env::mesh {
namespace {
/** The country round without what was built, kept by its raster; and with that, by the land. */
struct Wild { Land land; };
struct Worked { Land land; };
Land wildLand(const Land& land, const Land::Beyond& b) {
  const int N = b.nx * b.nz;
  const Model& model = *land.model;
  const double hx = model.size[0] / 2, hz = model.size[1] / 2, over = max(hx, hz) * 0.7;
  Floats soil(N);
  Bytes damp(N), open(N), kind = b.kind.list();
  const Shared<F32>& h = b.height;
  double low = INF, high = -INF;
  for (int j = 0, k = 0; j < b.nz; j++) for (int i = 0; i < b.nx; i++, k++) {
    const double x = (i - (b.nx - 1) / 2.0) * b.cell, z = (j - (b.nz - 1) / 2.0) * b.cell, ex = clamp(x, -hx, hx), ez = clamp(z, -hz, hz), far = len(x - ex, z - ez), own = 1 - smooth(0, over, far);
    const double dx = (h[k + (i < b.nx - 1 ? 1 : 0)] - h[k - (i > 0 ? 1 : 0)]) / (2 * b.cell), dz = (h[k + (j < b.nz - 1 ? b.nx : 0)] - h[k - (j > 0 ? b.nx : 0)]) / (2 * b.cell);
    // (at the edge what the place has there, and farther off what weather and slope alone would make)
    soil[k] = lerp((1 - smooth(0.42, 0.95, sqrt(dx * dx + dz * dz))) * 0.95, scatter::read(land, land.soil, ex, ez), own);
    damp[k] = toByte(lerp(clamp(model.climate.rain * 0.92) * 255, scatter::read8(land, land.damp, ex, ez), own));
    open[k] = toByte(lerp(245, scatter::read8(land, land.open, ex, ez), own));
    if (far == 0) kind[k] = land.kind[toInt(clamp(round((z + hz) / land.cell), 0, land.nz - 1) * land.nx + clamp(round((x + hx) / land.cell), 0, land.nx - 1))];
    low = min(low, h[k]), high = max(high, h[k]);
  }
  Model wild = model;
  wild.use.reset(), wild.size = {(b.nx - 1) * b.cell, (b.nz - 1) * b.cell}, wild.works.clear(), wild.gone.clear();
  Land out = land;
  out.model = std::make_shared<const Model>(std::move(wild)), out.nx = b.nx, out.nz = b.nz, out.cell = b.cell, out.step = max(land.step, b.cell / 4);
  // (it is kept beside this very raster)
  out.height = b.height.unowned(), out.ice = Floats(N), out.body = b.body, out.drain = Floats(N), out.soil = std::move(soil), out.damp = std::move(damp), out.open = std::move(open), out.kind = std::move(kind);
  out.rivers = List<River>(), out.lakes = List<Lake>(), out.low = low, out.high = high, out.laid = List<std::shared_ptr<const Laid>>(), out.beyond.reset();
  return out;
}
bool within(const Land& land, double x, double z) { return abs(x) <= land.model->size[0] / 2 && abs(z) <= land.model->size[1] / 2; }
}  // namespace

const Land* wideLand(const Land& land) {
  if (!land.beyond) return nullptr;
  if (const Worked* mine = land.side.find<Worked>()) return &mine->land;
  const Land& wild = land.beyond->height.side().keep<Wild>([&] { return Wild{wildLand(land, *land.beyond)}; }).land;
  if (land.laid.empty() && land.model->gone.empty()) return &wild;
  Worked mine{wild};
  Model model = *wild.model;
  model.gone = land.model->gone, mine.land.laid = land.laid, mine.land.model = std::make_shared<const Model>(std::move(model));
  return &land.side.put<Worked>(std::move(mine)).land;
}
const Land& landAt(const Land& land, double x, double z) {
  if (within(land, x, z)) return land;
  const Land* wide = wideLand(land);
  return wide ? *wide : land;
}
StrewnPtr strewAround(const Land& land, const Layer& layer, int px, int pz) {
  const double hx = land.model->size[0] / 2, hz = land.model->size[1] / 2, x0 = px * PLOT, z0 = pz * PLOT;
  const Land* w = wideLand(land);
  if (!w || (x0 >= -hx && z0 >= -hz && x0 + PLOT <= hx && z0 + PLOT <= hz)) return scatter::strew(land, layer, px, pz);
  const StrewnPtr out = scatter::strew(*w, layer, px, pz), own = x0 < hx && z0 < hz && x0 + PLOT > -hx && z0 + PLOT > -hz ? scatter::strew(land, layer, px, pz) : nullptr;
  List<int> keep;
  for (int i = 0; i < out->count; i++) if (!within(land, out->at[i * 3], out->at[i * 3 + 2])) keep.push_back(i);
  // (each half has lists of names of its own, which become one)
  const auto joined = [](List<Str>& all, const List<Str>& theirs) {
    return map(theirs, [&](const Str& k) { int i = indexOf(all, k); if (i < 0) i = static_cast<int>(all.size()), all.push_back(k); return i; });
  };
  const int n = own ? own->count : 0, all = n + static_cast<int>(keep.size());
  auto s = std::make_shared<Strewn>();
  if (own) s->kinds = own->kinds;
  const List<int> name = joined(s->kinds, out->kinds);
  List<Str> stones;
  if (own && own->stones) stones = *own->stones;
  const List<int> of = joined(stones, out->stones ? *out->stones : List<Str>());
  const auto list = [&](const auto& mine, const auto& from, int per) {
    auto to = mine;
    to.reserve(all * per);
    for (const int i : keep) for (int c = 0; c < per; c++) to.push_back(from[i * per + c]);
    return to;
  };
  static const Strewn nothing{};
  const Strewn &a = own ? *own : nothing, &b = *out;
  s->layer = layer, s->px = px, s->pz = pz, s->count = all;
  s->kind = list(a.kind, b.kind, 1), s->variant = list(a.variant, b.variant, 1), s->at = list(a.at, b.at, 3), s->turn = list(a.turn, b.turn, 1), s->scale = list(a.scale, b.scale, 1), s->lean = list(a.lean, b.lean, 2), s->tint = list(a.tint, b.tint, 1), s->number = list(a.number, b.number, 1);
  if (b.stone) s->stones = std::move(stones), s->stone = list(a.stone ? *a.stone : Bytes(), *b.stone, 1);
  if (b.ore) s->ore = list(a.ore ? *a.ore : Bytes(), *b.ore, 1);
  s->names = a.names;
  for (int k = n; k < all; k++) {
    // (the wide raster does not know the ground's small unevenness as the place has it: each is set down on what is walked)
    const double x = s->at[k * 3], z = s->at[k * 3 + 2], on = land::groundAt(*w, x, z);
    s->kind[k] = static_cast<uint16_t>(name[s->kind[k]]);
    if (s->stone) (*s->stone)[k] = static_cast<uint8_t>(of[(*s->stone)[k]]);
    // (but for what floats)
    if (s->at[k * 3 + 1] < on + 0.3) s->at[k * 3 + 1] += land::groundAt(land, x, z) - on;
  }
  return s;
}
double countryAt(const Land& land, double x, double z) {
  if (!land.beyond) return land::heightAt(land, x, z);
  const Land::Beyond& b = *land.beyond;
  const double hx = ((b.nx - 1) * b.cell) / 2, hz = ((b.nz - 1) * b.cell) / 2;
  if (abs(x) <= hx && abs(z) <= hz) return land::heightAt(land, x, z);
  return land::wildIceAt(land, mirrored(x, hx), mirrored(z, hz));
}

}  // namespace env::mesh
