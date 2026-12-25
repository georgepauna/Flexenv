#include "year.h"
#include "../maths.h"
#include "heavens.h"

namespace env::sky {
namespace {
const Heavens& heavens(const Model& m) { return m.heavens ? *m.heavens : EARTH(); }
/** North 1, south -1, and nothing between where there is no summer to speak of. */
double side(const Model& m) { return heavens(m).tilt < 4 ? 0 : clamp(m.climate.latitude / 10, -1, 1); }

constexpr int STAIR = 300, LOW = -1500, STEPS = 25, PARTS = 73;
struct Winter { Floats snow, ice; };
/** Metres of settled snow, and of ice on still water, at each height of the stair and each seventy-third of the year. */
const Winter& winterOf(const Model& m) {
  return m.side.keep<Winter>([&] {
    Winter w{Floats(STEPS * PARTS), Floats(STEPS * PARTS)};
    Doubles warm(PARTS * 5);
    for (int d = 0; d < PARTS * 5; d++) warm[d] = warmthOn(m, (double(d) / (PARTS * 5)) * heavens(m).days);
    const double falls = 4.5 * m.climate.rain;
    for (int j = 0; j < STEPS; j++) {
      // (begun in the warmest of the year; what still lies after a year of it is there to stay)
      double water = 0, ice = 0;
      const int from = m.climate.latitude < 0 ? 20 : 200;
      for (int q = 0; q < PARTS * 10; q++) {
        const int d = (from + q) % (PARTS * 5);
        const double t = warm[d] - (double(LOW + j * STAIR) / 1000) * 6.5;
        water = clamp(water + falls * clamp(1 + t / 40, 0.4, 1) * smooth(2.5, -1.5, t) - 3 * max(0, t + 1), 0, 1400);
        // (ice grows by the root of the frost there has been, and thaws by the warmth)
        ice = max(0, t < -0.5 ? sqrt(ice * ice - 0.0007 * (t + 0.5)) : ice - 0.007 * (t + 0.5));
        if (d % 5 == 0) w.snow[(d / 5) * STEPS + j] = water * 0.0024, w.ice[(d / 5) * STEPS + j] = min(ice, 2.5);
      }
    }
    return w;
  });
}
double look(const Model& m, const Floats& table, double day, double height) {
  const double y = day / heavens(m).days, a = (y - floor(y)) * PARTS;
  const int i = static_cast<int>(min(floor(a), PARTS - 1));
  const double h = clamp((height - LOW) / STAIR, 0, STEPS - 1.001);
  const int j = static_cast<int>(floor(h));
  const auto row = [&](int r) { return lerp(table[r * STEPS + j], table[r * STEPS + j + 1], h - j); };
  return lerp(row(i), row((i + 1) % PARTS), a - i);
}
}  // namespace

double warmthOn(const Model& m, double day) { return m.climate.warmth + m.climate.swing * side(m) * cos((day / heavens(m).days - 0.553) * TAU); }
double yearAt(const Model& m, double day) {
  const double s = side(m);
  if (abs(s) < 1) return 1.5;
  const double turn = (season(heavens(m), day) / TAU) * 4 + (s < 0 ? 2 : 0), y = turn - 0.28 * clamp((10 - m.climate.warmth) / 10, -0.5, 1) * cos((turn / 4) * TAU);
  const double at = y - floor(y / 4) * 4;
  // (leaves come with the spring but are down a month before midwinter)
  return at + 0.3 * smooth(2, 2.72, at) * smooth(4, 2.9, at);
}
double snowOn(const Model& m, double day, double height) { return look(m, winterOf(m).snow, day, height); }
double iceOn(const Model& m, double day, double height) { return look(m, winterOf(m).ice, day, height); }
double snowLine(const Model& m, double day) {
  constexpr double thin = 0.06;
  const Floats& snow = winterOf(m).snow;
  double below = look(m, snow, day, LOW);
  if (below >= thin) return LOW;
  for (int j = 1; j < STEPS; j++) {
    const double v = look(m, snow, day, LOW + j * STAIR);
    if (v >= thin) return LOW + (j - 1 + (thin - below) / (v - below)) * STAIR;
    below = v;
  }
  return LOW + STEPS * STAIR;
}

}  // namespace env::sky
