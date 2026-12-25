#include "waves.h"
#include "../land/sample.h"
#include "../maths.h"
#include "../rng.h"
#include "lying.h"

namespace env::sky {
namespace {
/** The slowest and the fastest train, radians a second: waves of 240 m to 3 m. */
constexpr double SLOW = 0.506, FAST = 4.5;
struct Sea {
  Floats way, k, w;
  /** What each train has of the sea's force whatever the wind; and of swell from far away, which is there in a calm too. */
  Doubles force, far;
  /** The sea it was last asked for, and in how strong a wind. */
  Opt<double> speed;
  Swell swell;
};
double gravityOf(const Model& model) { return model.heavens ? model.heavens->gravity : 9.81; }
Sea& seaOf(const Model& model) {
  return model.side.keep<Sea>([&] {
    constexpr int n = TRAINS;
    Rng r = stream(model.seed, "swell");
    const double wx = model.climate.wind.to[0], wz = model.climate.wind.to[1], g = gravityOf(model), slow = sqrt(g / 9.81), side = r.chance(0.5) ? 1 : -1;
    Sea s{Floats(n * 2), Floats(n), Floats(n), Doubles(n), Doubles(n), {}, {}};
    const double step = pow(FAST / SLOW, 1.0 / (n - 1));
    for (int i = 0; i < n; i++) {
      // (long waves keep nearer to the wind than short ones, and two neighbours go to either side of it)
      const double w = SLOW * slow * pow(step, i + (i ? r.range(-0.3, 0.3) : 0)), wide = 0.3 + (0.85 * i) / n, a = (i & 1 ? 1 : -1) * r.range(0.1, 1) * wide + (i == 3 || i == 5 ? side * 0.5 : 0), c = cos(a), q = sin(a);
      s.way[i * 2] = wx * c - wz * q, s.way[i * 2 + 1] = wx * q + wz * c;
      s.w[i] = (round((w * WAVE_LOOP) / TAU) * TAU) / WAVE_LOOP;
      s.k[i] = (s.w[i] * s.w[i]) / g;
      s.force[i] = (w * (sqrt(step) - 1 / sqrt(step))) / (w * w * w * w * w);
    }
    s.far[3] = 0.055 * 0.055, s.far[5] = 0.04 * 0.04;
    return s;
  });
}
struct Wide { Named<double> lakes; };
/** How open a lake is beside the sea: waves grow with the root of the way they have come, so one of a kilometre has a tenth of the sea's. */
double openOf(const Land& land, const Str& id) {
  const Wide& m = land.side.keep<Wide>([&] {
    Wide w;
    for (const Lake& l : land.lakes) w.lakes[l.id] = clamp(sqrt(sqrt(l.area) / 90000), 0.02, 1);
    return w;
  });
  return m.lakes.get(id, 0.02);
}
/** How much of a wave a thick liquid lets rise: it heaves, and that is all. */
double thick(const Liquid& of) { return of == "lava" || of == "tar" ? 0.06 : 1; }
double stillAt(const Land& land, double x, double z, const Now& n) { return n.lying.frozen > 0 && frozenAt(land, x, z, n) > 0.02 ? 1 : calmOver(land, x, z); }
}  // namespace

double waveHeight(double speed) { return speed <= 0 ? 0 : 1.5 * pow(speed / 10, 1.74); }
Swell swellOf(const Model& model, const Wind& wind) {
  Sea& s = seaOf(model);
  if (s.speed && *s.speed == wind.speed) return s.swell;
  Floats high(TRAINS);
  const double speed = max(wind.speed, 0), peak = (TAU / (6.4 * pow(max(speed, 0.5) / 10, 0.7))) * sqrt(gravityOf(model) / 9.81);
  double all = 0;
  for (int i = 0; i < TRAINS; i++) {
    // (Pierson and Moskowitz' sea, its peak drawn up as Hasselmann's young seas have it)
    const double q = peak / s.w[i], d = (1 / q - 1) / (q > 1 ? 0.07 : 0.09) / 1.4;
    high[i] = s.force[i] * exp(-1.25 * q * q * q * q + 1.19 * exp(-0.5 * d * d));
    all += high[i];
  }
  const double want = waveHeight(speed) / 4, scale = all > 0 ? (2 * want * want) / all : 0;
  for (int i = 0; i < TRAINS; i++) high[i] = sqrt(high[i] * scale + s.far[i]);
  s.swell = {.way = s.way, .k = s.k, .w = s.w, .high = std::move(high), .loop = WAVE_LOOP};
  s.speed = wind.speed;
  return s.swell;
}
double waveTime(const Now& n) { return n.state.time - floor(n.state.time / n.swell.loop) * n.swell.loop; }
double waveAt(const Now& n, double x, double z, double calm) {
  if (calm >= 1) return 0;
  const auto& [way, k, w, high, loop] = n.swell;
  const double t = waveTime(n);
  double y = 0;
  for (std::size_t i = 0; i < k.size(); i++) y += high[i] * sin(k[i] * (way[i * 2] * x + way[i * 2 + 1] * z) - w[i] * t);
  return y * (1 - calm);
}
P3 waveNormal(const Now& n, double x, double z, double calm) {
  const auto& [way, k, w, high, loop] = n.swell;
  const double t = waveTime(n);
  double dx = 0, dz = 0;
  for (std::size_t i = 0; i < k.size(); i++) {
    const double s = high[i] * k[i] * cos(k[i] * (way[i * 2] * x + way[i * 2 + 1] * z) - w[i] * t) * (1 - calm);
    dx += s * way[i * 2], dz += s * way[i * 2 + 1];
  }
  const double l = len(dx, 1, dz);
  return {-dx / l, 1 / l, -dz / l};
}
double calmAt(double depth, double open) { return 1 - (1 - exp(-max(0, depth) * 0.6)) * open; }
double calmOver(const Land& land, double x, double z) {
  const auto w = land::waterAt(land, x, z);
  if (!w) return 1;
  return calmAt(w->depth, (w->kind == "sea" ? 1 : w->kind == "lake" ? openOf(land, w->of) : w->kind == "river" ? 0.03 : 0.015) * thick(w->liquid));
}
double waveOver(const Land& land, double x, double z, const Now& n) { return waveAt(n, x, z, stillAt(land, x, z, n)); }
P3 waveNormalOver(const Land& land, double x, double z, const Now& n) { return waveNormal(n, x, z, stillAt(land, x, z, n)); }
Floats waveTable(const Swell& s) {
  Floats out(TRAINS * 4);
  for (int i = 0; i < TRAINS; i++) out[i * 4] = s.k[i] * s.way[i * 2], out[i * 4 + 1] = s.k[i] * s.way[i * 2 + 1], out[i * 4 + 2] = s.w[i], out[i * 4 + 3] = s.high[i];
  return out;
}
const Str& WAVE_GLSL() {
  static const Str glsl = [] {
    const Str trains = std::to_string(TRAINS);
    return "\nuniform vec4 uWaves[" + trains + R"(]; uniform float uWaveTime; uniform int uWaveCount;
float calmAt(float depth, float open) { return 1.0 - (1.0 - exp(-max(0.0, depth) * 0.6)) * open; }
vec3 waveAt(float x, float z, float calm) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < )" + trains + R"(; i++) {
    if (i >= uWaveCount) break;
    vec4 w = uWaves[i]; float a = w.x * x + w.y * z - w.z * uWaveTime, c = w.w * cos(a);
    sum += vec3(w.w * sin(a), c * w.x, c * w.y);
  }
  return sum * (1.0 - calm);
})";
  }();
  return glsl;
}

}  // namespace env::sky
