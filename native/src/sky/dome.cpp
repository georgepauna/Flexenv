#include "dome.h"
#include "../maths.h"
#include "tint.h"

namespace env::sky {
namespace {
/** The planet's radius, how fast air and haze thin with height, how high air is counted, how high ozone lies, how much haze throws light forward, steps of a ray. */
constexpr double ROUND = 6360, AIR = 8, HAZE = 1.2, TOP = 60, VEIL = 25, LEAN = 0.76;
constexpr int STEPS = 10;
/** What ozone overhead swallows; how bright light scattered many times is under a sun overhead. */
constexpr P3 OZONE{0.018, 0.027, 0.0018}, MANY{0.122, 0.138, 0.185};
/** An eye, and a camera's film, lift what is dim beside what is bright: at noon a sky as a meter finds it would look like dusk beside a sheet of paper, and paler than anybody remembers it. */
constexpr double LIFT = 1.45, BEND = -0.25, DEEPER = 1.3, PALER = 0.6;

/** `exp` by squaring eight times: good to a few ten thousandths, and four times as fast. A frame asks for hundreds. */
double quick(double x) {
  if (x < -40) return 0;
  const double y = x / 256;
  double v = 1 + y * (1 + y * (0.5 + y / 6));
  v *= v, v *= v, v *= v, v *= v, v *= v, v *= v, v *= v, v *= v;
  return v;
}
/** How much air (thinning with `scale` km) lies between a place `h` km up and a light whose height over the horizon there is `c` (a sine), as kilometres of air at the sea. After Schüler. `thin` is exp(-h / scale). */
double slant(double scale, double h, double c, double thin) {
  const double x = (ROUND + h) / scale, s = sqrt(x);
  if (c >= 0) return ((scale * s) / (s * c + 1)) * thin;
  const double low = sqrt(max(1 - c * c, 0)) * x, under = ROUND / scale - low;
  return under > 12 ? 1e9 : scale * (2 * sqrt(low) * quick(under) - (s / (1 - s * c)) * thin);
}
/** How many times the ozone overhead a light passes on its way to a place. */
double veil(double h, double c) {
  const double b = ((ROUND + h) * sqrt(max(1 - c * c, 0))) / (ROUND + VEIL), w = min(max((VEIL - h) / 15 + 0.5, 0), 1);
  // (from above it one that comes from under the horizon has been down through it and up again, but for one that never came so low)
  return (2 * (1 - w) * min(max(-30 * c, 0), 1) * min(max(500 * (1 - b), 0), 1) + w) / sqrt(max(1 - b * b, 0.004));
}
/** How bright light scattered many times is where a light stands `c` over the horizon; and how much bluer it is while that is low, for then most of it comes from high up. */
double many(double c) { return c > -0.14 ? ((c + 0.14) * (c + 0.14)) / (c + 0.23) : 0; }
double bluer(double c) { return max(0, 1 - 25 * (c - 0.07) * (c - 0.07)); }

Str n(double v) { return isInteger(v) ? text(v) + ".0" : text(v); }
Str v3(const P3& v) { return "vec3(" + join(map(v, n), ", ") + ")"; }
}  // namespace

P3 through(const Sky& sky, double c, double h) {
  const double a = slant(AIR, h, c, exp(-h / AIR)), m = slant(HAZE, h, c, exp(-h / HAZE)), o = veil(h, c) * sky.ozone;
  if (a > 1e8) return {0, 0, 0};
  const auto of = [&](int q) { return exp(-(sky.ray[q] * a + sky.lost[q] * m + OZONE[q] * o)); };
  return {of(0), of(1), of(2)};
}
P3 scattered(const Sky& sky, const P3& way) {
  const double up = max(way[1], 0), far = sqrt(ROUND * ROUND * up * up + 2 * ROUND * TOP + TOP * TOP) - ROUND * up, ozone = sky.ozone;
  const P3 &ray = sky.ray, &mie = sky.mie, &lost = sky.lost;
  P3 out{0, 0, 0};
  double t0 = 1, t1 = 1, t2 = 1;
  const auto phases = map(sky.lights, [&](const Sky::Lamp& l) {
    const P3& to = l.to;
    const double c = to[0] * way[0] + to[1] * way[1] + to[2] * way[2], q = 1 + LEAN * LEAN - 2 * LEAN * c;
    return P3{c, 0.1875 * (1 + c * c), (0.25 * (1 - LEAN * LEAN)) / (q * sqrt(q))};
  });
  for (int i = 0; i < STEPS; i++) {
    const double a = (far * i * i) / (STEPS * STEPS), dt = (far * (2 * i + 1)) / (STEPS * STEPS), t = a + dt / 2, r = sqrt(ROUND * ROUND + t * t + 2 * ROUND * t * up), h = r - ROUND, da = quick(-h / AIR), dh = quick(-h / HAZE);
    const double r0 = ray[0] * da, r1 = ray[1] * da, r2 = ray[2] * da, m0 = mie[0] * dh, m1 = mie[1] * dh, m2 = mie[2] * dh, e0 = r0 + lost[0] * dh + 1e-12, e1 = r1 + lost[1] * dh + 1e-12, e2 = r2 + lost[2] * dh + 1e-12;
    double s0 = 0, s1 = 0, s2 = 0;
    for (std::size_t k = 0; k < sky.lights.size(); k++) {
      const P3 &to = sky.lights[k].to, &light = sky.lights[k].light;
      const double cosine = phases[k][0], pr = phases[k][1], pm = phases[k][2], c = (to[1] * ROUND + t * cosine) / r, x = slant(AIR, h, c, da), e = many(c), low = bluer(c);
      if (x < 1e8) {
        const double y = slant(HAZE, h, c, dh), o = veil(h, c) * ozone;
        s0 += light[0] * quick(-(ray[0] * x + lost[0] * y + OZONE[0] * o)) * (r0 * pr + m0 * pm);
        s1 += light[1] * quick(-(ray[1] * x + lost[1] * y + OZONE[1] * o)) * (r1 * pr + m1 * pm);
        s2 += light[2] * quick(-(ray[2] * x + lost[2] * y + OZONE[2] * o)) * (r2 * pr + m2 * pm);
      }
      s0 += light[0] * MANY[0] * (1 - 0.5 * low) * e * (r0 + m0), s1 += light[1] * MANY[1] * e * (r1 + m1), s2 += light[2] * MANY[2] * (1 + 0.8 * low) * e * (r2 + m2);
    }
    const double x0 = quick(-e0 * dt), x1 = quick(-e1 * dt), x2 = quick(-e2 * dt);
    out[0] += (t0 * s0 * (1 - x0)) / e0, out[1] += (t1 * s1 * (1 - x1)) / e1, out[2] += (t2 * s2 * (1 - x2)) / e2;
    t0 *= x0, t1 *= x1, t2 *= x2;
  }
  return out;
}
P3 skyAt(const Sky& sky, const P3& way) {
  P3 c = scattered(sky, way), told;
  const double up = max(way[1], 0), bright = lumen(c) + 1e-7, k = LIFT * pow(bright, BEND) * sky.gain, e = quick(-5 * up);
  const auto dark = [&](int q) { return sky.night[q] + (sky.edge[q] - sky.night[q]) * e; };
  if (!sky.own) {
    // (counted in three colours only, yellow and blue light together come out green, which they are not to an eye)
    const double m = max(c[0], c[2]);
    c[1] = min(c[1], m + 0.3 * (c[1] - m));
    // (and where it is blue it is white towards the edge, by light that has been thrown about between land and haze)
    const double deep = DEEPER - PALER * e * min(max((3 * (c[2] - c[0])) / bright, 0), 1);
    for (int i = 0; i < 3; i++) told[i] = max(0, bright + (c[i] - bright) * deep) * k + dark(i);
    return capped(told, sky.most);
  }
  const Sky::Own& o = *sky.own;
  const P3& to = sky.lights.empty() ? way : sky.lights[0].to;
  const double near = (1 + to[0] * way[0] + to[1] * way[1] + to[2] * way[2]) / 2, q = o.low * near * near * (0.3 + 0.7 * e);
  for (int i = 0; i < 3; i++) {
    const double plain = o.day[i] + (o.edge[i] - o.day[i]) * e;
    told[i] = bright * k * (plain + (o.dusk[i] - plain) * q) + dark(i);
  }
  return capped(told, sky.most);
}
P3 capped(const P3& c, double most) {
  const double m = max(c[0], c[1], c[2]), a = 0.6 * most;
  if (m <= a) return c;
  const double k = (a + (most - a) * (1 - exp((a - m) / (most - a)))) / m;
  return {c[0] * k, c[1] * k, c[2] * k};
}
double lifted(double bright) { return LIFT * pow(bright, 1 + BEND); }

const Str& SKY_GLSL() {
  static const Str glsl = [] {
    return R"(
uniform vec3 uSkyRay, uSkyMie, uSkyLost, uSkyNight, uSkyEdge, uOwnDay, uOwnEdge, uOwnDusk; uniform vec4 uSkyMore; uniform float uSkyMost;
float airSlant(float scale, float h, float c, float thin) {
  float x = ()" + n(ROUND) + R"( + h) / scale, s = sqrt(x);
  if (c >= 0.0) return scale * s / (s * c + 1.0) * thin;
  float low = sqrt(max(1.0 - c * c, 0.0)) * x, under = )" + n(ROUND) + R"( / scale - low;
  return under > 12.0 ? 1e9 : scale * (2.0 * sqrt(low) * exp(under) - s / (1.0 - s * c) * thin);
}
float airVeil(float h, float c) {
  float b = ()" + n(ROUND) + R"( + h) * sqrt(max(1.0 - c * c, 0.0)) / )" + n(ROUND + VEIL) + R"(, w = clamp(()" + n(VEIL) + R"( - h) / 15.0 + 0.5, 0.0, 1.0);
  return (2.0 * (1.0 - w) * clamp(-30.0 * c, 0.0, 1.0) * clamp(500.0 * (1.0 - b), 0.0, 1.0) + w) / sqrt(max(1.0 - b * b, 0.004));
}
void airAlong(vec3 way, vec3 to, vec3 light, out vec3 rayed, out vec3 misted, out vec3 even) {
  rayed = misted = even = vec3(0.0);
  if (dot(light, vec3(1.0)) <= 0.0) return;
  float up = max(way.y, 0.0), far = sqrt()" + n(ROUND * ROUND) + " * up * up + " + n(2 * ROUND * TOP + TOP * TOP) + ") - " + n(ROUND) + R"( * up, cosine = dot(way, to); vec3 left = vec3(1.0);
  for (int i = 0; i < )" + std::to_string(STEPS) + R"(; i++) {
    float k = float(i), a = far * k * k / )" + n(STEPS * STEPS) + ", dt = far * (2.0 * k + 1.0) / " + n(STEPS * STEPS) + R"(, t = a + dt * 0.5;
    // (the height is found from the difference: a planet's radius leaves a phone's numbers no room for metres)
    float more = t * t + 2.0 * )" + n(ROUND) + " * t * up, r = sqrt(" + n(ROUND * ROUND) + " + more), h = more / (r + " + n(ROUND) + "), da = exp(-h / " + n(AIR) + "), dh = exp(-h / " + n(HAZE) + "), c = (to.y * " + n(ROUND) + " + t * cosine) / r, x = airSlant(" + n(AIR) + R"(, h, c, da);
    vec3 r0 = uSkyRay * da, m0 = uSkyMie * dh, lost = r0 + uSkyLost * dh + 1e-9, gone = exp(-lost * dt), here = left * (1.0 - gone) / lost;
    if (x < 1e8) { vec3 lit = here * exp(-(uSkyRay * x + uSkyLost * airSlant()" + n(HAZE) + ", h, c, dh) + " + v3(OZONE) + R"( * airVeil(h, c) * uSkyMore.x)); rayed += lit * r0; misted += lit * m0; }
    if (c > -0.14) { float low = max(0.0, 1.0 - 25.0 * (c - 0.07) * (c - 0.07)); even += here * (r0 + m0) * )" + v3(MANY) + R"( * vec3(1.0 - 0.5 * low, 1.0, 1.0 + 0.8 * low) * (c + 0.14) * (c + 0.14) / (c + 0.23); }
    left *= gone;
  }
  rayed *= light; misted *= light; even *= light;
}
vec3 airPhase(vec3 rayed, vec3 misted, vec3 even, float c) { float q = )" + n(1 + LEAN * LEAN) + " - " + n(2 * LEAN) + " * c; return rayed * 0.1875 * (1.0 + c * c) + misted * " + n(0.25 * (1 - LEAN * LEAN)) + R"( / (q * sqrt(q)) + even; }
vec3 skyTold(vec3 c, vec3 way, vec3 to) {
  float up = max(way.y, 0.0), bright = dot(c, vec3(0.2126, 0.7152, 0.0722)) + 1e-7, k = )" + n(LIFT) + " * pow(bright, " + n(BEND) + R"() * uSkyMore.y, e = exp(-5.0 * up), near = (1.0 + dot(to, way)) * 0.5;
  if (uSkyMore.w > 0.5) c = bright * mix(mix(uOwnDay, uOwnEdge, e), uOwnDusk, uSkyMore.z * near * near * (0.3 + 0.7 * e));
  else { float m = max(c.r, c.b); c = vec3(c.r, min(c.g, m + 0.3 * (c.g - m)), c.b); c = max(vec3(0.0), bright + (c - bright) * ()" + n(DEEPER) + " - " + n(PALER) + R"( * e * clamp(3.0 * (c.b - c.r) / bright, 0.0, 1.0))); }
  c = c * k + mix(uSkyNight, uSkyEdge, e);
  float m = max(max(c.r, c.g), c.b), a = 0.6 * uSkyMost;
  return m <= a ? c : c * (a + (uSkyMost - a) * (1.0 - exp((a - m) / (uSkyMost - a)))) / m;
})";
  }();
  return glsl;
}

}  // namespace env::sky
