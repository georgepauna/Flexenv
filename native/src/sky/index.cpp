#include "index.h"

namespace env::sky {
namespace {
/** `/^#[0-9a-f]{6}$/i`. */
bool isColour(const Str& s) { return s.size() == 7 && s[0] == '#' && std::all_of(s.begin() + 1, s.end(), [](char c) { return (c >= '0' && c <= '9') || ((c | 32) >= 'a' && (c | 32) <= 'f'); }); }
}  // namespace

State stateOf(const Model& model, const StateLike& from) {
  State s{.time = orElse(from.time, 0), .day = orElse(from.day, model.state.day), .hour = orElse(from.hour, model.state.hour), .weather = {}, .wind = from.wind, .run = from.run, .drift = from.drift, .tide = from.tide, .flood = from.flood, .snow = from.snow, .wet = from.wet, .ice = from.ice, .frost = from.frost};
  if (from.weather && std::holds_alternative<Weather>(*from.weather)) s.weather = std::get<Weather>(*from.weather);
  else {
    const Str& name = from.weather ? std::get<Str>(*from.weather) : model.state.weather;
    const Weather* named = WEATHERS().find(name);
    if (!named) throw Refused("no weather \"" + name + "\": there are " + join(map(WEATHERS(), [](const auto& w) { return w.first; }), ", "));
    s.weather = *named;
  }
  // (one number that is none and all light is none: the picture would be black, and nothing would say why)
  for (const auto& [k, v] : {std::pair{"time", s.time}, {"day", s.day}, {"hour", s.hour}}) if (!std::isfinite(v)) throw Refused(Str("the ") + k + " of a state is a number, not " + text(v));
  const Weather& w = s.weather;
  for (const auto& [k, v] : {std::pair{"cloud", w.cloud}, {"dark", w.dark}, {"hard", w.hard}, {"sight", w.sight}, {"lies", w.lies}, {"wind", w.wind}, {"gusts", w.gusts}, {"thunder", w.thunder}})
    if (std::isnan(v)) throw Refused(Str("a weather's `") + k + "` is a number, not " + text(v) + ": begin with one of WEATHERS and change what you like");
  if (w.haze && !isColour(*w.haze)) throw Refused("a weather's haze is a colour as #rrggbb, not \"" + *w.haze + "\"");
  return s;
}
Now now(const Model& model, const State& s) {
  const Wind wind = windOf(model, s);
  return {.state = s, .light = daylight(model, s), .wind = wind, .lying = lyingOf(model, s), .swell = swellOf(model, wind)};
}
V2 blown(const Wind& w, double seconds) { return {w.drift[0] + w.to[0] * w.speed * seconds, w.drift[1] + w.to[1] * w.speed * seconds}; }
State advance(const Model& model, const State& s, double seconds, const AdvanceOptions& o) {
  const double hours = s.hour + seconds * (o.hoursPerSecond ? *o.hoursPerSecond : 24 / ((model.heavens ? *model.heavens : EARTH()).hours * 3600)), days = floor(hours / 24), hour = hours - days * 24, day = s.day + days;
  const Wind wind = windOf(model, s);
  State next = s;
  next.time = s.time + seconds, next.hour = hour, next.day = day, next.run = wind.run + wind.speed * seconds, next.drift = blown(wind, seconds);
  if (o.wander) next.weather = weatherAt(model, day, hour);
  return next;
}

}  // namespace env::sky
