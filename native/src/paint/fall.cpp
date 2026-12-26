#include "fall.h"
#include "../land/index.h"
#include "../rng.h"
#include "../scatter/index.h"
#include "../sky/index.h"
#include "../sky/tint.h"

namespace env::paint {
namespace {
/** `down` m/s; `size` metres across; `long` seconds of its way that are seen as one streak; `sway` metres to and fro; `blown` how much of the wind takes it; `box` metres a side that it fills near by; `much` of all there are; `form` 0 a streak, 1 a flake, 2 a soft mote, 3 a spark. */
struct Way { std::string_view what; double down, size, long_, sway, blown, box, much, form, hides; };
constexpr Way WAYS[] = {
  {.what = "rain", .down = 8.2, .size = 0.0042, .long_ = 0.05, .sway = 0, .blown = 0.85, .box = 12, .much = 0.5, .form = 0, .hides = 0.62},
  {.what = "hail", .down = 13, .size = 0.011, .long_ = 0.006, .sway = 0, .blown = 0.5, .box = 12, .much = 0.16, .form = 1, .hides = 0.95},
  {.what = "snow", .down = 1.15, .size = 0.027, .long_ = 0.013, .sway = 0.22, .blown = 0.9, .box = 9, .much = 1, .form = 1, .hides = 0.95},
  {.what = "dust", .down = 0.12, .size = 0.006, .long_ = 0.035, .sway = 0.1, .blown = 1, .box = 9, .much = 0.4, .form = 0, .hides = 0.4},
  {.what = "ash", .down = 0.5, .size = 0.03, .long_ = 0, .sway = 0.35, .blown = 0.8, .box = 10, .much = 0.45, .form = 1, .hides = 0.95},
  {.what = "spores", .down = 0.03, .size = 0.045, .long_ = 0, .sway = 0.7, .blown = 0.35, .box = 11, .much = 0.26, .form = 2, .hides = 0.8},
  {.what = "embers", .down = -0.8, .size = 0.026, .long_ = 0.012, .sway = 0.5, .blown = 0.8, .box = 12, .much = 0.33, .form = 3, .hides = 1},
  {.what = "motes", .down = 0.02, .size = 0.006, .long_ = 0, .sway = 0.12, .blown = 0, .box = 6, .much = 0.16, .form = 2, .hides = 0.5},
};
const Way& wayOf(const Str& what) {
  for (const Way& w : WAYS) if (w.what == what) return w;
  throw Refused("nothing falls that is called \"" + what + "\"");
}
/** Every second one fills a box so many times as wide, for what falls farther off. */
constexpr double WIDER = 3.1;
constexpr double SPLASHES = 1100, SHEETS = 48, SPLASH_BOX = 22, SHEET_BOX = 70;
double part(double v) { return v - floor(v); }
}  // namespace

Opt<Falling> fallOf(const State& s, const Wind& wind, const FallAsk& o) {
  const Weather& w = s.weather;
  const double time = s.time;
  const Look& look = o.look;
  if (!o.under && (w.falls == "none" || !(w.hard > 0.01))) return {};
  const Str what = o.under ? Str("motes") : w.falls;
  const Way& g = wayOf(what);
  const bool crisp = look.water == "toon", painted = look.water == "painted", pen = look.surface == "ink" && look.line > 0, snow = what == "snow", hail = what == "hail", dust = what == "dust";
  const double hard = o.under ? 0.7 : w.hard;
  // (snow that is driven is seen as streaks, and goes by in sheets)
  const double driven = smooth(7, 16, wind.speed);
  const auto [swept, gust] = sky::sweptBy(wind);
  const double blows = wind.speed * gust * g.blown, toX = wind.to[0], toZ = wind.to[1];
  const P3 gone{(wind.drift[0] + toX * swept) * g.blown, -g.down * time, (wind.drift[1] + toZ * swept) * g.blown}, goes{toX * blows, -g.down, toZ * blows};
  const double strong = min(1, o.calls / 2600 + 0.06), size = crisp ? (dust ? 1.6 : 2.6) : painted ? 1.9 : 1, few = crisp ? 0.34 : painted ? 0.6 : 1, large = o.flat ? o.flat->large : 1;
  const double box = o.flat ? o.flat->box : g.box * (0.75 + 0.25 * strong), wider = o.flat ? 1 : WIDER;
  const P3 at = o.flat ? o.flat->at : o.at;
  const auto come = [&](double side) { return P3{part((gone[0] - at[0]) / side), part((gone[1] - at[1]) / side), part((gone[2] - at[2]) / side)}; };
  const P3 haze = w.haze ? sky::lightOf(*w.haze) : P3{1, 1, 1};
  Falling f{
    .what = what, .many = max(1, round(FALLING * strong * g.much * few * (0.12 + 0.88 * hard))), .near = come(box), .far = come(box * wider), .box = box, .wider = wider, .goes = goes,
    .size = g.size * size * large * (snow ? 0.75 + 0.5 * hard : 1), .long_ = g.long_ * large * (snow ? driven : 1) * (crisp ? 1.7 : 1), .sway = g.sway, .form = g.form, .drawn = pen && !dust ? 2.0 : crisp ? 1.0 : 0.0, .hides = crisp && !dust ? 0.9 : g.hides, .open = !o.under, .turns = time - floor(time / 4096) * 4096, .clock = time - floor(time / 1024) * 1024,
    .hue = dust ? haze : what == "ash" ? P3{0.5, 0.48, 0.46} : what == "spores" ? P3{0.55 + haze[0], 0.85 + haze[1], 0.4 + haze[2]} : o.under ? P3{(*o.under)[0] * 2.2 + 0.05, (*o.under)[1] * 2.2 + 0.05, (*o.under)[2] * 2.2 + 0.05} : snow ? P3{1.5, 1.54, 1.6} : P3{0.95, 0.98, 1},
  };
  if (what == "rain" || hail) {
    const double wide = o.flat ? box : SPLASH_BOX;
    f.splash = Falling::Splash{.many = max(1, round(SPLASHES * strong * few * hard)), .wide = wide, .size = (hail ? 0.26 : crisp ? 0.16 : 0.075) * large, .hail = hail, .at = {part(o.at[0] / wide), part(o.at[2] / wide)}, .hides = crisp ? 0.9 : 0.6};
  }
  const double thick = dust ? hard : snow ? hard * driven * 1.4 : 0;
  if (thick > 0.02) {
    // (they go by more slowly than the wind, as what rolls does)
    const double wide = max(o.flat ? box : 0, SHEET_BOX);
    f.sheets = Falling::Sheets{.many = max(1, round(SHEETS * (0.25 + 0.75 * strong) * (crisp ? 0.4 : 1))), .wide = wide, .far = {part((gone[0] * 0.55 - o.at[0]) / wide), part((gone[2] * 0.55 - o.at[2]) / wide)}, .hides = (crisp ? 0.5 : 0.42) * thick, .hue = dust ? P3{0.84, 0.78, 0.7} : P3{1.12, 1.13, 1.15}};
  }
  return f;
}
Floats fallSeeds(double seed, int many) {
  Rng r = stream(hash(seed, "weather"), "fall");
  Floats out(static_cast<std::size_t>(many) * 4);
  for (auto& v : out) v = r();
  return out;
}

V2 patchFrom(double x, double z, double cell) { return {round(x / cell / 4) * 4 * cell - (PATCH * cell) / 2, round(z / cell / 4) * 4 * cell - (PATCH * cell) / 2}; }
void patchOf(const Land& land, const V2& start, double cell, int from, int to, Floats& out) {
  const auto [x0, z0] = start;
  const double side = PATCH * cell;
  List<const work::Cover*> roofs;
  for (const auto& l : land.laid) if (const auto* c = l->work.as<work::Cover>(); c && l->box[0] < x0 + side && l->box[2] > x0 && l->box[1] < z0 + side && l->box[3] > z0) roofs.push_back(c);
  std::array<double, PATCH / 4> woods{};
  for (int j = from; j < to; j++) {
    const double z = z0 + (j + 0.5) * cell;
    if (j == from || !(j & 3)) for (int i = 0; i < PATCH / 4; i++) {
      const auto [shut, high] = scatter::treesOver(land, x0 + (i * 4 + 2) * cell, z0 + ((j & ~3) + 2) * cell);
      woods[i] = shut > 0.05 ? floor(high) + clamp(shut, 0, 0.99) : 0;
    }
    for (int i = 0; i < PATCH; i++) {
      const double x = x0 + (i + 0.5) * cell;
      const auto water = land::waterAt(land, x, z);
      const double y = max(land::groundAt(land, x, z), water ? water->level : -1e4);
      const int k = (j * PATCH + i) * 4;
      double roof = -1e4;
      for (const auto* r : roofs) if (r->y + r->height > max(y, roof) && inside(r->outline, x, z)) roof = r->y + r->height;
      out[k] = y, out[k + 1] = roof, out[k + 2] = water ? 1 : 0, out[k + 3] = woods[i >> 2];
    }
  }
}

}  // namespace env::paint
