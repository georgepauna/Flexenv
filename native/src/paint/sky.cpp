#include "sky.h"
#include "../maths.h"
#include "../rng.h"
#include "../sky/index.h"

namespace env::paint {

namespace {
/** The way to the pole of the milky way, in the stars' own sky. */
constexpr P3 MILKY{-0.8677, 0.456, 0.1981};
P3 even(const P3& v) { const double l = either(len(v[0], v[1], v[2]), 1); return {v[0] / l, v[1] / l, v[2] / l}; }
P3 cross(const P3& a, const P3& b) { return {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
double most(const P3& v) { return max(v[0], max(v[1], v[2])); }
}  // namespace

StarField starField() {
  Rng r = rng(20011);
  StarField f{Floats(STARS * 3), Floats(STARS * 3)};
  for (int i = 0; i < STARS; i++) {
    P3 v;
    double l;
    do v = {r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)}, l = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; while (l > 1 || l < 0.01);
    v = even(v);
    if (i % 3 == 0) {
      const double by = -(v[0] * MILKY[0] + v[1] * MILKY[1] + v[2] * MILKY[2]) * r.range(0.75, 1);
      v = even({v[0] + MILKY[0] * by, v[1] + MILKY[1] * by, v[2] + MILKY[2] * by});
    }
    for (int k = 0; k < 3; k++) f.at[i * 3 + k] = v[k];
    // (for every star of one size there are three of the next)
    f.of[i * 3] = pow(r() + 0.0012, -0.62) * 0.018;
    f.of[i * 3 + 1] = r();
    f.of[i * 3 + 2] = r();
  }
  return f;
}

SkyTold skyTold(const Model& model, const Look& look, const Now& n, double fill) {
  const Daylight& l = n.light;
  const bool bare = model.heavens && model.heavens->air == 0, drawn = look.sky != "real";
  const double cloud = n.state.weather.cloud, sight = n.state.weather.sight;
  // a picture laid out plainly shows nothing over white, and an orange that is brighter than that would come out yellow
  // (and where a look keeps shade lighter than it is, under a shut sky that is everything but the sky: it is kept so too, or snow would glow under slate)
  const double lift = 1 + 0.5 * fill * (bare ? 0 : smooth(0.42, 1, cloud));
  const auto shown = [&](const P3& c) { const P3 up{c[0] * lift, c[1] * lift, c[2] * lift}; return look.tone == "plain" ? sky::capped(up, 1.02 / l.expose) : up; };
  const auto [x, y, z, w] = sky::starsTurn(model, n.state);
  SkyTold o{.fog = shown(l.fog.color), .glow = shown(l.glow), .zenith = shown(l.zenith), .horizon = shown(l.horizon), .lit = shown(l.cloud.lit), .shade = shown(l.cloud.shade), .high = shown(l.cloud.high)};
  o.night = {l.stars * (bare ? pow(5 / l.expose, 0.8) : 1), l.aurora, model.climate.latitude < 0 ? -1.0 : 1.0, l.night ? 0 : min(1, most(l.sun) * 6)};
  o.turn = {P3{1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)}, P3{2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)}, P3{2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)}};
  o.hidden.assign(4, {0, 1, 0, 2});
  const auto lamp = std::find_if(l.bodies.begin(), l.bodies.end(), [](const Daylight::Body& b) { return b.kind == "sun"; });
  const bool lit = lamp != l.bodies.end();
  const double big = look.sky == "real" ? 1.7 : look.sky == "painted" ? 3 : 4.2;
  for (std::size_t i = 0; i < l.bodies.size(); i++) {
    const Daylight::Body& b = l.bodies[i];
    const bool sun = b.kind == "sun", fixed = model.heavens && i < model.heavens->bodies.size() && model.heavens->bodies[i].fixed;
    const double size = tan(((b.size * (b.size > 4 ? 1 : sun ? big : big * 1.3)) / 360) * PI);
    const P3 a = even(cross(fixed ? P3{0, 1, 0} : o.turn[1], b.to));
    P3 color = b.color;
    if (sun) {
      // (of the colour its light has when it is through the air; what has no light any more is behind cloud or under the hills)
      const P3& beam = &b == &*lamp || l.others.empty() ? l.sun : l.others[0].sun;
      const double top = most(beam), by = min(1, top * 4 + 0.05) / max(top, 0.02);
      color = {beam[0] * by, beam[1] * by, beam[2] * by};
    }
    if (i < 4) o.hidden[i] = {b.to[0], b.to[1], b.to[2], sun ? 2 : cos(atan(size))};
    o.bodies.push_back({.id = b.id, .kind = b.kind, .rings = b.rings.value_or(false), .to = b.to, .right = {-a[0], -a[1], -a[2]}, .up = cross(b.to, a), .size = size, .color = color, .lamp = lit ? lamp->to : P3{0, 0, 0}, .bright = sun ? (drawn ? 1.25 / l.expose : 6) : 0.16 / pow(l.expose, 0.2), .seen = b.to[1] > -0.03 - size * 2.6});
  }
  const double open = bare ? 0 : 1 - smooth(0.8, 1, cloud);
  o.veils = {open * (0.35 + 0.5 * smooth(0, 0.5, cloud)), open * 0.8 * smooth(0.05, 0.6, cloud), 1 / min(70, max(6, sight / 700))};
  return o;
}

}  // namespace env::paint
