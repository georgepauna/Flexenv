#include "weather.h"
#include "../catalogue/worlds.h"
#include "../maths.h"
#include "../rng.h"
#include "tint.h"
#include "year.h"

namespace env::sky {
namespace {
/** What of a weather is other than most have it. */
struct More { Opt<Str> falls; double hard = 0, lies = 0.2; Opt<Str> haze; double gusts = 0.3, thunder = 0; };
Weather w(double cloud, double dark, double sight, double wind, const More& more = {}) {
  return {.cloud = cloud, .dark = dark, .falls = orElse(more.falls, "none"), .hard = more.hard, .sight = sight, .lies = more.lies, .haze = more.haze, .wind = wind, .gusts = more.gusts, .thunder = more.thunder};
}

/** Spells to a day: each is one weather, and goes over into the next in its last third. */
constexpr int SPELLS = 4;
/** What weather makes of any country; whatever else a world names (smog, spores, ash) comes over it by its share. */
bool plain(const Str& id) { return includes<Str>({"clear", "fair", "cloudy", "overcast", "rain", "storm", "snow"}, id); }
/** A number that wanders from 0 to 1 with the spells, about even over the range: `long` spells from one swing to the next. */
double wander(uint32_t seed, double i, double long_) {
  const double a = floor(i / long_), slow = lerp(roll2(seed, a, 0), roll2(seed, a + 1, 0), smooth(0, 1, i / long_ - a));
  return smooth(0.14, 0.86, slow * 0.68 + roll2(seed, i, 1) * 0.32);
}
Str spell(const Model& m, uint32_t seed, double i) {
  const double rain = m.climate.rain, warmth = m.climate.warmth, day = (i + 0.5) / SPELLS, warm = warmthOn(m, day), hour = mod(mod(i, SPELLS) + SPELLS, SPELLS), wet = wander(hash(seed, "wet"), i, 9), blows = wander(hash(seed, "blows"), i, 7);
  const catalogue::World* world = catalogue::worldOf(m.world ? *m.world : "");
  if (world) {
    double all = 0;
    for (const auto& [id, v] : world->weather) all += v;
    double at = wander(hash(seed, "own"), i, 5);
    for (const auto& [id, v] : world->weather) if (!plain(id) && (at -= v / all) < 0) return id;
  }
  // from the wettest down
  const double falls = 0.4 * rain * (0.6 + 0.4 * rain), dull = 0.05 + 0.32 * rain, broken = 0.12 + 0.2 * rain, blue = 0.3;
  double u = 1 - wet;
  if (u < falls) {
    u /= falls;
    if (warm < 0.5) return u < 0.12 && blows > 0.6 ? "blizzard" : u < 0.6 ? "snow" : "flurries";
    // (heat makes thunder, and most of it after noon)
    if (u < (warm > 14 ? (hour == 2 ? 0.4 : 0.2) : 0.1)) return warm > 23 && blows < 0.6 ? "downpour" : "storm";
    return u < 0.65 ? "rain" : "drizzle";
  }
  if (rain < 0.14 && warmth > 5 && blows > 0.93) return blows > 0.985 ? "sandstorm" : "dust";
  if (rain > 0.35 && hour < 2 && blows < 0.16 * rain) return blows < 0.04 * rain ? "fog" : "mist";
  if (blows > 0.965 && rain > 0.3) return "gale";
  if ((u -= falls) < dull) return "overcast";
  if ((u -= dull) < broken) return "cloudy";
  if ((u -= broken) < blue) return "fair";
  return rain < 0.3 && warm > 22 && blows < 0.12 ? "haze" : "clear";
}
}  // namespace

const Named<Weather>& WEATHERS() {
  static const Named<Weather> all{
    {"clear", w(0.04, 0.05, 70000, 0.8, {.lies = 0.03, .gusts = 0.2})},
    {"fair", w(0.34, 0.12, 45000, 1, {.lies = 0.04})},
    {"cloudy", w(0.66, 0.3, 32000, 1.1, {.lies = 0.05, .gusts = 0.4})},
    {"overcast", w(1, 0.4, 20000, 1, {.lies = 0.07})},
    {"drizzle", w(1, 0.45, 7000, 0.9, {.falls = "rain", .hard = 0.25, .lies = 0.12})},
    {"rain", w(1, 0.62, 4500, 1.4, {.falls = "rain", .hard = 0.6, .lies = 0.15, .gusts = 0.45})},
    {"downpour", w(1, 0.8, 1300, 1.3, {.falls = "rain", .hard = 1, .gusts = 0.5, .thunder = 0.1})},
    {"storm", w(1, 0.95, 4000, 3, {.falls = "rain", .hard = 0.9, .lies = 0.4, .gusts = 0.85, .thunder = 0.6})},
    {"gale", w(0.72, 0.5, 20000, 3.4, {.lies = 0.06, .gusts = 0.8})},
    {"hail", w(0.95, 0.85, 4000, 2, {.falls = "hail", .hard = 0.7, .lies = 0.2, .gusts = 0.7, .thunder = 0.25})},
    {"flurries", w(0.8, 0.3, 7000, 0.9, {.falls = "snow", .hard = 0.2, .lies = 0.1})},
    {"snow", w(1, 0.38, 1500, 0.8, {.falls = "snow", .hard = 0.55})},
    {"blizzard", w(1, 0.42, 130, 3.4, {.falls = "snow", .hard = 1, .lies = 0.1, .gusts = 0.7})},
    {"mist", w(0.55, 0.2, 1000, 0.3, {.lies = 0.7, .gusts = 0.1})},
    {"fog", w(0.9, 0.3, 100, 0.2, {.lies = 0.35, .gusts = 0.05})},
    {"haze", w(0.12, 0.1, 10000, 0.7, {.lies = 0.08, .haze = "#d6c3a0"})},
    {"dust", w(0.25, 0.2, 2200, 2, {.falls = "dust", .hard = 0.4, .haze = "#c69c6d", .gusts = 0.5})},
    {"sandstorm", w(0.5, 0.4, 170, 4, {.falls = "dust", .hard = 1, .lies = 0.12, .haze = "#c18a52", .gusts = 0.7})},
    {"smog", w(0.75, 0.35, 1600, 0.4, {.lies = 0.3, .haze = "#968a6e", .gusts = 0.1})},
    {"ashfall", w(1, 0.75, 1500, 0.8, {.falls = "ash", .hard = 0.5, .haze = "#7d746c"})},
    {"embers", w(0.8, 0.6, 2000, 1.8, {.falls = "embers", .hard = 0.5, .haze = "#8f6a50", .gusts = 0.6})},
    {"spores", w(0.3, 0.15, 4000, 0.5, {.falls = "spores", .hard = 0.5, .haze = "#9cc0b0", .gusts = 0.15})},
  };
  return all;
}

Weather blend(const Weather& a, const Weather& b, double t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const bool same = a.falls == b.falls;
  const Weather& near = t < 0.5 ? a : b;
  Weather out{
    .cloud = lerp(a.cloud, b.cloud, t), .dark = lerp(a.dark, b.dark, t), .falls = near.falls, .hard = same ? lerp(a.hard, b.hard, t) : near.hard * abs(1 - 2 * t),
    .sight = a.sight == b.sight ? a.sight : exp(lerp(log(max(a.sight, 1)), log(max(b.sight, 1)), t)), .lies = lerp(a.lies, b.lies, t),
    .wind = lerp(a.wind, b.wind, t), .gusts = lerp(a.gusts, b.gusts, t), .thunder = lerp(a.thunder, b.thunder, t),
  };
  if (a.haze || b.haze) {
    out.haze = a.haze && b.haze ? mixHex(*a.haze, *b.haze, t) : a.haze ? *a.haze : *b.haze;
    out.tints = lerp(a.haze ? orElse(a.tints, 1) : 0, b.haze ? orElse(b.tints, 1) : 0, t);
  }
  return out;
}
Weather weatherAt(const Model& m, double day, double hour) {
  const double at = (day + hour / 24) * SPELLS, i = floor(at);
  const uint32_t seed = hash(m.seed, "weather");
  if (m.heavens && m.heavens->air == 0) {
    Weather w = WEATHERS().at("clear");
    w.cloud = 0, w.wind = 0;
    return w;
  }
  Weather now = blend(WEATHERS().at(spell(m, seed, i)), WEATHERS().at(spell(m, seed, i + 1)), smooth(0.64, 1, at - i));
  // no two fair days have the same clouds
  const double more = lerp(roll2(seed, i, 7), roll2(seed, i + 1, 7), smooth(0, 1, at - i)) - 0.5;
  now.cloud = clamp(now.cloud + more * 1.6 * now.cloud * (1 - now.cloud));
  return now;
}

}  // namespace env::sky
