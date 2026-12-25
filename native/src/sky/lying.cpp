#include "lying.h"
#include "../land/raster.h"
#include "../land/sample.h"
#include "year.h"

namespace env::sky {
namespace {
/** How much further the snow line is told to be than any land goes, up or down. */
constexpr double FAR_ = 1e6;
/** How much of a hollow is under water that lies `low` (0 to 1) as `HOLLOWS` have it, where so much of level ground is (`Lying.pools`). */
double filled(double low, double pools) { return smooth(0, 0.14, low - 0.82 + 0.55 * pools); }
constexpr double BUCKET = 32;
int key(double x, double z) { return (static_cast<int>(floor(x / BUCKET)) + 4096) * 8192 + static_cast<int>(floor(z / BUCKET)) + 4096; }
struct Local : Noises {
  /** Works that keep the weather off, by bucket, so that a town of them costs no more than one. */
  std::unordered_map<int, List<const work::Cover*>> roofs;
};
const Local& local(const Land& land) {
  return land.side.keep<Local>([&] {
    Local l{{noise2(hash(land.model->seed, "snowline")), noise2(hash(land.model->seed, "puddles"))}, {}};
    for (const auto& w : land.laid) if (const auto* roof = w->work.as<work::Cover>()) {
      const Rect& b = w->box;
      for (double x = floor(b[0] / BUCKET); x <= floor(b[2] / BUCKET); x++) for (double z = floor(b[1] / BUCKET); z <= floor(b[3] / BUCKET); z++) l.roofs[key(x * BUCKET, z * BUCKET)].push_back(roof);
    }
    return l;
  });
}
/** How close trees stand over a place, 0 to 1. */
double treesAt(const Land& land, double x, double z) {
  const int i = static_cast<int>(clamp(round((x + land.model->size[0] / 2) / land.cell), 0, land.nx - 1)), j = static_cast<int>(clamp(round((z + land.model->size[1] / 2) / land.cell), 0, land.nz - 1));
  const std::size_t kind = land.kind[j * land.nx + i];
  return kind < land.model->kinds.size() ? land.model->kinds[kind].stand.close : 0;
}
}  // namespace

Lying lyingOf(const Model& model, const State& s) {
  const double day = s.day + s.hour / 24;
  const Weather& w = s.weather;
  const bool rains = w.falls == "rain" || w.falls == "hail", snows = w.falls == "snow";
  const double mist = smooth(1200, 200, w.sight) * (w.haze ? 0 : 0.3);
  double line = -FAR_, snow = orElse(s.snow, 0);
  if (!s.snow) {
    line = snowLine(model, day), snow = snowOn(model, day, max(0, line + 250));
    // while it snows, the white comes down the hills, whatever the season says
    if (snows && w.hard > 0) {
      const double t = smooth(0, 0.35, w.hard), low = clamp(((warmthOn(model, day) - 12) / 6.5) * 1000, -1500, 0);
      line = lerp(line, min(line, low), t), snow = max(snow * (line < 0 ? 1 : 1 - 0.5 * t), 0.14 * t);
    }
  }
  const double wet = s.wet ? *s.wet : clamp(max(rains ? w.hard * 1.7 : 0, mist, snows && warmthOn(model, day) > 0 ? 0.3 * w.hard : 0));
  return {.snow = snow, .line = line, .wet = wet, .pools = !s.wet ? (rains ? w.hard * 0.55 : 0) : 0.5 * smooth(0.5, 1, *s.wet), .frozen = s.ice ? *s.ice : iceOn(model, day, 0), .year = yearAt(model, day)};
}

const Noises& noisesOf(const Land& land) { return local(land); }
bool roofed(const Land& land, double x, double z, double y) {
  const auto& roofs = local(land).roofs;
  const auto it = roofs.find(key(x, z));
  return it != roofs.end() && some(it->second, [&](const work::Cover* w) { return y >= w->y - 0.5 && y < w->y + w->height && inside(w->outline, x, z); });
}
bool roofed(const Land& land, double x, double z) { return roofed(land, x, z, land::heightAt(land, x, z)); }
double snowLies(const Land& land, double x, double z, double y, double up, const Lying& lying) {
  const double snow = lying.snow, line = lying.line;
  if (snow <= 0 || up < 0.6) return 0;
  const Noise2& r = local(land).ragged;
  double on = 1;
  if (!(line < -FAR_ / 2)) {
    double a = y - line;
    for (const auto& [long_, by] : BAYS) a = a + r(x / long_, z / long_) * by;
    on = smooth(-45, 110, a);
  }
  if (on <= 0) return 0;
  const int nx = land.nx, nz = land.nz;
  const V2 &size = land.model->size, &wind = land.model->climate.wind.to;
  const double cell = land.cell, e = max(8, cell * 1.5), u = (x + size[0] / 2) / cell, v = (z + size[1] / 2) / cell, d = e / cell, wx = wind[0], wz = wind[1];
  const auto h = [&](double a, double b) { return land::linear(land.height, nx, nz, clamp(u + a * d, 0, nx - 1), clamp(v + b * d, 0, nz - 1)); };
  const double here = h(0, 0), from = h(-wx, -wz), to = h(wx, wz), hollow = (from + to + h(-wz, wx) + h(wz, -wx) - 4 * here) / (4 * e), lee = (from - to) / (2 * e);
  return snow * on * smooth(0.6, 0.8, up) * clamp(1 + 5 * hollow + 1.6 * lee + 0.12 * r(x / 9 + 71, z / 9), 0.25, 2.4) * (1 - 0.45 * treesAt(land, x, z));
}
double snowAt(const Land& land, double x, double z, const Now& n) {
  if (n.lying.snow <= 0) return 0;
  const double y = land::heightAt(land, x, z);
  if (roofed(land, x, z, y)) return 0;
  if (const auto w = land::waterAt(land, x, z, &n)) return frozenAt(land, x, z, n) > 0.08 ? 0.5 * snowLies(land, x, z, w->level, 1, n.lying) : 0;
  return snowLies(land, x, z, y, land::normalAt(land, x, z)[1], n.lying);
}
double frozenAt(const Land& land, double x, double z, const Now& n) {
  const double frozen = n.lying.frozen;
  const State& state = n.state;
  const Model& m = *land.model;
  const auto w = land::waterAt(land, x, z, &n);
  if (!w || w->liquid != "water") return 0;
  // (a state that says how thick the ice is says it of the sea's height; it is thicker higher up by as much as it would have been)
  const double day = state.day + state.hour / 24, still = w->level > 5 ? max(0, frozen + iceOn(m, day, w->level) - (!state.ice ? frozen : iceOn(m, day, 0))) : frozen;
  if (still <= 0) return 0;
  if (w->kind == "river") return max(0, still - 0.08 - 0.3 * (abs(w->flow[0]) + abs(w->flow[1])));
  if (w->kind == "sea") return max(0, still * 0.75 - 0.42 - 0.25 * smooth(0, 25, w->depth));
  return max(0, still - 0.13 * smooth(0.3, 14, w->depth) * (land::bodyAt(land, x, z) == SEA ? 0 : 1));
}
double wetAt(const Land& land, double x, double z, const Now& n) {
  const double y = land::heightAt(land, x, z), cell = land.cell;
  const int nx = land.nx, nz = land.nz;
  const Model& model = *land.model;
  const double u = clamp((x + model.size[0] / 2) / cell, 0, nx - 1), v = clamp((z + model.size[1] / 2) / cell, 0, nz - 1), rain = roofed(land, x, z, y) ? 0 : n.lying.wet * (1 - 0.35 * treesAt(land, x, z));
  double run = 0;
  if (model.waters.sea && y < 6 && land::bodyAt(land, x, z) == SEA) {
    double high = 0;
    for (const double h : n.swell.high) high += h * h;
    const double reach = 0.2 + 1.4 * sqrt(high), top = orElse(n.state.tide, 0) + reach;
    run = smooth(top, top - reach * 0.7, y);
  }
  return clamp(max(rain, run, smooth(150, 250, land::linear8(land.damp, nx, nz, u, v)) * 0.6));
}
double puddleAt(const Land& land, double x, double z, const Now& n) {
  const double pools = n.lying.pools;
  if (pools <= 0 || land::waterAt(land, x, z, &n)) return 0;
  const double up = land::normalAt(land, x, z)[1];
  if (up < LEVEL[0] || roofed(land, x, z)) return 0;
  const Noise2& p = local(land).puddles;
  double low = 0;
  for (const auto& [long_, by] : HOLLOWS) low = low + p(x / long_, z / long_) * by;
  return smooth(LEVEL[0], LEVEL[1], up) * filled(0.5 + 0.5 * low, pools);
}

}  // namespace env::sky
