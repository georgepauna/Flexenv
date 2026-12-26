#include "wind.h"
#include "../maths.h"

namespace env::sky {
namespace {
/** Waves that make a front: how many to the loop along the wind, radians a metre across it, where each begins, how much of the whole it is. */
struct Front { double along, across, from, share; };
constexpr Front FRONTS[] = {{13, 0.004, 0.7, 0.3}, {31, -0.017, 2.9, 0.28}, {59, 0.031, 4.4, 0.22}, {103, -0.052, 1.6, 0.2}};
constexpr double BENT = 17, BENDS = 0.023, SPAN = 1.3, SWAY = 1.1;
Str n(double v) { return isInteger(v) ? text(v) + ".0" : text(v); }
}  // namespace

Wind windOf(const Model& model, const State& s) {
  // (a storm is a storm in a calm country too: what is over the usual counts partly by itself)
  const Blows& c = model.climate.wind;
  const double k = s.weather.wind, own = c.speed * k + max(0, k - 1) * (4 - c.speed * 0.5), speed = s.wind ? s.wind->speed : model.heavens && model.heavens->air == 0 ? 0 : max(0, own);
  const V2 to = s.wind ? s.wind->to : c.to;
  const double run = orElse(s.run, speed * s.time);
  return {.to = to, .speed = speed, .gusts = s.weather.gusts, .run = run, .drift = s.drift ? *s.drift : V2{to[0] * run, to[1] * run}};
}
double gustAt(const Wind& wind, double x, double z) {
  const V2& to = wind.to;
  const double run = wind.run, across = z * to[0] - x * to[1], along = x * to[0] + z * to[1] - (run - floor(run / GUST_LOOP) * GUST_LOOP) + BENT * sin(across * BENDS);
  double g = 0;
  for (const Front& f : FRONTS) g += f.share * sin((along * f.along * TAU) / GUST_LOOP + across * f.across + f.from);
  g = clamp(0.5 + g * 0.8);
  return 1 + wind.gusts * SPAN * (g * g * (3 - 2 * g) - 0.5);
}
std::array<double, 2> sweptBy(const Wind& wind) {
  const double gone = wind.run - floor(wind.run / GUST_LOOP) * GUST_LOOP;
  double far = 0, hard = 0;
  for (const Front& f : FRONTS) {
    const double k = (f.along * TAU) / GUST_LOOP;
    far += (f.share * cos(f.from - k * gone)) / k, hard += f.share * sin(f.from - k * gone);
  }
  return {wind.gusts * SWAY * far, 1 + wind.gusts * SWAY * hard};
}
const Str& GUST_GLSL() {
  static const Str glsl = [] {
    Str s = "\nfloat gustAt(float x, float z, float toX, float toZ, float run, float gusts) {\n"
      "  float across = z * toX - x * toZ, along = x * toX + z * toZ - run + " + n(BENT) + " * sin(across * " + n(BENDS) + "), g = 0.0;\n";
    for (const Front& f : FRONTS) s += "  g += " + n(f.share) + " * sin(along * " + n((f.along * TAU) / GUST_LOOP) + " + across * " + n(f.across) + " + " + n(f.from) + ");\n";
    return s + "  g = clamp(0.5 + g * 0.8, 0.0, 1.0);\n"
      "  return 1.0 + gusts * " + n(SPAN) + " * (g * g * (3.0 - 2.0 * g) - 0.5);\n}";
  }();
  return glsl;
}

}  // namespace env::sky
