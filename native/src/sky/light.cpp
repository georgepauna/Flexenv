#include "light.h"
#include "../catalogue/biomes.h"
#include "../maths.h"
#include "../rng.h"
#include "../surface/ids.h"
#include "dome.h"
#include "heavens.h"
#include "tint.h"
#include "year.h"

namespace env::sky {
namespace {
/** What the sun gives above the air, so that a white sheet facing it well up in a clear sky is 1. */
constexpr P3 SUN{1.09, 1.11, 1.15};
/** By starlight alone (many times what a meter finds); what an eye makes of moonlight, and of the sky it lights; what the highest air still catches when the sun is well under; a shut sky's grey. */
constexpr P3 STARLIT{0.0064, 0.0092, 0.0166}, MOONLIT{1.12, 1.32, 1.6}, BY_MOON{0.56, 0.88, 1.36}, DUSK{0.0062, 0.0115, 0.031}, GREY{0.96, 1, 1.07}, DARK{0, 0, 0}, WHITE{1, 1, 1};

/**
 * How light the land is at the least, as the eye that has opened to it sees it: a midnight without a moon, under a storm, is still to be played in, and was black but for the sky. What is lacking comes from all round, more from above than from below, and
 * only to what stands on the land: the sky over it is as dark as it is, or it would be no night. A storm at noon is nearly twice as light. (Not all of the lack is made up, so that a storm is still darker than a clear night.)
 * In mist so thick that nothing stands clear of it less is given, and the mist has its part: what stands in it goes into something as light as itself.
 */
constexpr double LEAST = 0.15, FROM_BELOW = 0.6;
/** What stands for the sun in a sky that has none, as that of a hollow world: it never comes up. */
Body sunless() { return {.id = "", .kind = "sun", .to = {0, -1, 0}, .color = {1, 1, 1}, .size = 0.5, .full = 1, .light = 0}; }
/** How far under the sun has gone (a sine) when the lamp becomes the moon's: seven degrees, when neither gives any light. */
constexpr double LATE = -0.12;
/** And how far when nothing of it is left in the sky. */
constexpr double OUT_ = -0.21;

struct Place {
  struct Own { P3 day, edge, dusk; };
  /** The colour of its ground on the whole, for the light it throws back. */
  P3 ground{0, 0, 0};
  /** What the air here scatters: Earth's, or as much of it as this world has. */
  double air = 0;
  Opt<Own> own;
  P3 tint{}, fades{};
};
Sky airOf(double air, double sight, List<Sky::Lamp> lights, const P3& t = WHITE) {
  // (haze that hides a hill at so many metres reaches up with the air it hangs in; what lies lower is `fog`)
  const double m = air > 0 ? clamp(260 / sight, 0.0045, 0.16) * sqrt(air) : 0;
  const auto lost = [&](double v) { return m * (0.08 + lerp(1, 1.35 - 0.35 * v, 0.7)); };
  return {.lights = std::move(lights), .ray = times(RAY, air), .mie = times(t, m), .lost = {lost(t[0]), lost(t[1]), lost(t[2])}, .ozone = min(air, 1), .gain = 1, .most = 1e6, .night = DARK, .edge = DARK};
}
const Place& placeOf(const Model& m) {
  return m.side.keep<Place>([&] {
    Place p;
    const Opt<Heavens>& h = m.heavens;
    p.air = clamp(h ? h->air : 1, 0, 3), p.tint = lightOf(m.waters.tint);
    const double most = max(p.tint[0], p.tint[1], p.tint[2], 1e-3);
    P3 ground{0, 0, 0};
    double all = 0;
    for (const Kind& k : m.kinds) {
      // (most of a country is of the kind its own weather makes)
      const catalogue::Biome& b = catalogue::biomeOf(k.biome);
      const double warm = (b.warmth - m.climate.warmth) / 6, damp = (b.damp - m.climate.rain) / 0.25, near = 1 / (0.2 + warm * warm + damp * damp);
      for (const auto& [id, share] : b.floor) {
        const P3& c = lightOf(surface::surfaceInfo(id).color);
        const double s = share * near * near;
        for (int q = 0; q < 3; q++) ground[q] += c[q] * s;
        all += s;
      }
    }
    p.ground = all != 0 ? times(ground, 1 / all) : P3{0.2, 0.2, 0.14};
    // (light that has gone down through water has kept what the water shows: a blue lake takes the red first)
    for (int q = 0; q < 3; q++) p.fades[q] = (0.25 - 0.55 * log(clamp(p.tint[q] / most, 0.03, 1))) / max(m.waters.clear, 0.5);
    const Heavens& earth = EARTH();
    if (h && p.air > 0 && !(h->day == earth.day && h->edge == earth.edge && h->dusk == earth.dusk)) {
      const Sky noon = airOf(p.air, 20000, {{.to = {0.5, 0.8660254, 0}, .light = SUN}});
      const auto of = [&](const Str& hex, const P3& way) { return times(lightOf(hex), 1 / lifted(lumen(scattered(noon, way)) + 1e-7)); };
      const P3& dusk = lightOf(h->dusk);
      p.own = Place::Own{of(h->day, {0, 1, 0}), of(h->edge, {-0.0499, 0.0249, 0.9984}), times(dusk, 1 / max(lumen(dusk), 0.05))};
    }
    return p;
  });
}
/** Northern lights: on dark clear nights, some more than others, in a ring round the poles; how strong, 0 to 1. */
double auroraAt(const Model& m, const State& s, double dark) {
  const double band = smooth(54, 64, abs(m.climate.latitude)) * smooth(84, 74, abs(m.climate.latitude));
  if (band * dark <= 0 || (m.heavens && m.heavens->air <= 0)) return 0;
  const uint32_t seed = hash(m.seed, "aurora");
  const double t = (s.day + s.hour / 24) * 8, i = floor(t), night = floor(s.day + s.hour / 24 + 0.5), wave = lerp(roll2(seed, i, 1), roll2(seed, i + 1, 1), smooth(0, 1, t - i));
  return band * dark * clamp(roll2(seed, night, 0) * 1.5 - 0.3) * (0.45 + 0.55 * wave);
}
struct Beam { Body b; P3 light; };
/** The sky's edge on the side of a body and away from it, and the light of the whole of it. */
struct Round { P3 glow, horizon, above; };
}  // namespace

Daylight daylight(const Model& model, const State& s) {
  const Place& p = placeOf(model);
  const bool airy = p.air > 0;
  const Weather& w = s.weather;
  const double cover = airy ? clamp(w.cloud) : 0;
  const List<Body> bodies = bodiesAt(model, s), suns = filter(bodies, [](const Body& b) { return b.kind == "sun"; }), pale = filter(bodies, [](const Body& b) { return b.kind != "sun"; });
  const auto highestOf = [](const List<Body>& of) { const Body* a = &of[0]; for (const Body& b : of) if (b.to[1] > a->to[1]) a = &b; return *a; };
  const Body highest = suns.empty() ? sunless() : highestOf(suns);
  const double night = highest.to[1], tints = w.haze ? orElse(w.tints, 1) : 0;
  const P3 hazy = w.haze ? lightOf(*w.haze) : DARK, tone = w.haze ? mix(WHITE, times(hazy, 1 / max(hazy[0], hazy[1], hazy[2], 1e-3)), tints) : WHITE;
  const auto whole = [](const P3& color) { return times(color, 1 / max(color[0], color[1], color[2])); };
  // by day the suns; as they go under, what shines by their light. The one is gone before the other comes, so a lamp can go from one to the other unseen
  const double dark = smooth(-0.06, -0.19, night), moonlit = smooth(LATE, -0.2, night);
  Opt<Sky::Own> own;
  if (p.own) own = Sky::Own{.day = p.own->day, .edge = p.own->edge, .dusk = p.own->dusk, .low = (1 - smooth(0.02, 0.4, night)) * smooth(-0.29, -0.16, night)};
  Sky air = airOf(p.air, w.sight, {}, w.haze ? tone : WHITE);
  // (an eye opens as light goes, but not so far that dusk is day: some of that is told in the light, `gain`, and the rest is for the picture, `expose`)
  const double gain = airy ? 1 + 9 * pow(smooth(0.16, -0.16, night), 3.3) : 1;
  const auto beam = [&](const Body& b) -> P3 {
    const double c = b.to[1], up = smooth(-0.012, 0.014, c);
    if (up <= 0) return DARK;
    if (b.kind != "sun") return times(MOONLIT, (b.light * b.full * moonlit * smooth(0, 0.16, c)) / gain);
    if (!airy) return times(b.color, b.light * up);
    const P3 t = through(air, max(c, 0)), light = both(both(t, SUN), whole(b.color));
    // (another world's low sun is of the colour it says dusk has there)
    return times(own ? mix(light, times(own->dusk, lumen(light)), 0.75 * (1 - smooth(0, 0.3, c))) : light, b.light * up);
  };
  List<Beam> beams = map(bodies, [&](const Body& b) { return Beam{b, beam(b)}; });
  sort(beams, [](const Beam& x, const Beam& y) { return lumen(y.light) - lumen(x.light); });
  const bool byDay = night > LATE;
  const Beam* lamp = find(beams, [&](const Beam& x) { return (x.b.kind == "sun") == byDay && lumen(x.light) > 0; });
  const Beam main = lamp ? *lamp : Beam{byDay || pale.empty() ? highest : highestOf(pale), DARK};
  const bool sunny = main.b.kind == "sun";
  // (where two suns or two moons shine alike the lamp goes from the one to the other: they are dim for as long, as if a thin cloud went over both, and what they lose comes from everywhere)
  const Beam* rival = find(beams, [&](const Beam& x) { return &x != lamp && (x.b.kind == "sun") == sunny && lumen(x.light) > 0; });
  const double sure = rival ? smooth(0, 0.35, 1 - lumen(rival->light) / max(lumen(main.light), 1e-9)) : 1;

  // the clear sky, by whatever two lights shine through it most: suns, till they are so far under that even the highest air has none of it, and only then the moons
  const auto shining = [](const List<Body>& from, Call<P3(const Body&)> of) {
    List<Sky::Lamp> l = filter(map(from, [&](const Body& b) { return Sky::Lamp{b.to, of(b)}; }), [](const Sky::Lamp& x) { return lumen(x.light) > 0; });
    sort(l, [](const Sky::Lamp& x, const Sky::Lamp& y) { return lumen(y.light) * (y.to[1] + 0.3) - lumen(x.light) * (x.to[1] + 0.3); });
    return slice(l, 0, 2);
  };
  air.lights = night > OUT_ ? shining(suns, [&](const Body& b) { return times(both(SUN, whole(b.color)), b.light * smooth(OUT_, -0.15, b.to[1])); })
                            : shining(pale, [&](const Body& b) { return times(BY_MOON, (0.13 * b.light * b.full * smooth(OUT_, -0.27, night) * smooth(-0.2, -0.06, b.to[1])) / gain); });
  if (own) air.own = own;
  const P3 to = main.b.to;
  constexpr double low = 0.035, l = 0.99939;
  const auto see = [&](double x, double y, double z) { return airy ? skyAt(air, {x, y, z}) : DARK; };
  P3 zenith = see(0, 1, 0);
  const auto round = [&](const Body& b) -> Round {
    const double x = b.to[0], y = b.to[1], z = b.to[2], flat = sqrt(max(1 - y * y, 1e-6)), ax = x / flat, az = z / flat;
    const P3 glow = see(ax * l, low, az * l), horizon = mix(see(-ax * l, low, -az * l), see(-az * l, low, ax * l), 0.5);
    return {glow, horizon, plus(plus(times(zenith, 0.4), see(-az * 0.8, 0.6, ax * 0.8), 0.44), mix(horizon, glow, 0.25), 0.16)};
  };
  // (for long after the lamp is the moon's the sky is still the sun's, so the one goes over into the other)
  const double late = smooth(-0.16, -0.24, night);
  Opt<Round> bySun, byMoon, other;
  if (late < 1) bySun = round(sunny ? main.b : highest);
  if (!sunny) byMoon = round(main.b);
  if (rival && sure < 1) other = round(rival->b);
  const auto between = [&](P3 Round::*k) {
    const P3 one = bySun && byMoon ? mix((*bySun).*k, (*byMoon).*k, late) : bySun ? (*bySun).*k : byMoon ? (*byMoon).*k : round(main.b).*k;
    return other ? mix(one, (*other).*k, 0.5 * (1 - sure)) : one;
  };
  P3 horizon = between(&Round::horizon), above = between(&Round::above), direct = times(main.light, sure);
  if (rival) above = plus(above, plus(times(main.light, clamp(to[1])), rival->light, clamp(rival->b.to[1])), 0.6 * (1 - sure));
  P3 glow = byMoon ? mix(horizon, byMoon->glow, moonlit) : mix(horizon, (bySun ? *bySun : round(main.b)).glow, smooth(LATE, -0.06, night));
  glow = mix(horizon, glow, sure);
  const double up = clamp(to[1]);
  List<Beam> others;
  for (const Beam& x : beams) if (&x != lamp && x.b.kind == "sun" && lumen(x.light) > 0) others.push_back({x.b, times(x.light, sure)});

  // clouds: through a shut sky comes an even grey light, less of it the thicker they are; through a broken one the sun comes whole, now and then
  // (the ground throws back what falls on it, and snow nearly all; a shut sky throws that down again, which is why a snowy day is light)
  const double snowy = smooth(0.01, 0.12, s.snow ? *s.snow : max(snowOn(model, s.day + s.hour / 24, 0), w.falls == "snow" ? 0.14 * smooth(0, 0.35, w.hard) : 0));
  const double shut = smooth(0.42, 1, cover);
  const P3 all = plus(times(direct, up), above), under = both(times(WHITE, lumen(all) * lerp(0.62, 0.065, pow(clamp(w.dark), 0.7)) * (1 + 0.6 * snowy * shut)), GREY);
  const double past = 1 - shut * (1 - 0.12 * (1 - w.dark) * (1 - w.dark));
  // (the higher a cloud, the longer it has the sun: ice eight kilometres up burns red when the land has been in the shade for a quarter of an hour)
  const auto upThere = [&](double h, double sinks) {
    return times(sunny ? both(both(through(air, h > 4 ? to[1] : max(to[1] + 0.02, 0), h), SUN), whole(main.b.color)) : MOONLIT, sure * (sunny ? main.b.light * smooth(sinks, 0.03, to[1]) : (main.b.light * main.b.full * moonlit * smooth(0, 0.16, to[1])) / gain));
  };
  const P3 topLight = airy ? plus(times(upThere(2, -0.035), 1.05), above, 0.5) : DARK, high = airy ? plus(upThere(8.5, -0.09), above, 0.3) : DARK;
  Daylight::Cloud cloud{.lit = mix(topLight, times(under, 1.45), shut), .shade = mix(plus(plus(times(zenith, 0.5), horizon, 0.25), topLight, 0.3 * sqrt(up) * (1 - w.dark)), times(under, 0.82), shut), .high = mix(high, times(under, 1.2), shut)};
  direct = times(direct, past), above = mix(above, plus(under, above, 0.06), shut), above = plus(above, cloud.lit, 0.16 * cover * (1 - shut));
  const double veiled = shut * 0.96;
  zenith = mix(zenith, times(under, 0.94), veiled), horizon = mix(horizon, mix(cloud.shade, under, 0.4), 0.96 * smooth(0.3, 0.9, cover)), glow = mix(glow, plus(times(under, 1.06), direct, 0.2), veiled);

  // haze, mist and dust: nearer than some kilometres it is what one sees instead of the sky, lit by all there is (and pales a little by what goes from grain to grain)
  const double dense = airy ? 3 / max(w.sight, 1) : 0, thins = lerp(0.0004, 0.02, w.lies), thick = 1 - exp(-max(0, 4500 / w.sight - 0.12)), deep = dense / thins;
  const P3 lit = plus(times(above, 0.95), direct, 0.34 * sqrt(up)), white = both(mix(lit, {lumen(lit), lumen(lit), lumen(lit)}, tints), mix(WHITE, tone, 0.85));
  // (how much of a night's own light the sky has: less than falls from all of it on the land, or no tree would stand out dark against it; but mist is as light as what it hangs over)
  double over = 0;
  if (airy) {
    over = 1 - exp(-0.55 * max(0, deep - 0.05));
    const double left = exp((-0.32 * max(0, deep - 0.05)) / max(to[1], 0.12));
    horizon = mix(horizon, white, thick), glow = mix(glow, plus(times(white, 1.12), both(direct, tone), 0.3), thick), zenith = mix(zenith, white, over);
    above = mix(above, plus(white, direct, 0.1 * up), over * 0.8), direct = both(times(direct, left), mix(WHITE, tone, clamp(deep)));
  }

  // under a dark ceiling the edge of the sky, where the clouds end, is what is light, and yellowish beside the slate of what hangs overhead (but not where nobody sees so far)
  const double brood = shut * w.dark * w.dark * (1 - thick);
  const P3 slate = mix(WHITE, {0.6, 0.67, 0.78}, brood), rim = mix(WHITE, {1.45, 1.42, 1.26}, brood);
  zenith = both(zenith, slate), horizon = both(horizon, rim), glow = both(glow, rim), cloud.lit = both(cloud.lit, slate), cloud.shade = both(cloud.shade, slate);

  const P3 starry = times(plus(times(STARLIT, dark), DUSK, airy ? smooth(0.03, -0.1, night) * smooth(-0.3, -0.11, night) : 0), 1 - 0.12 * cover * (0.4 + w.dark));

  // (of what takes light from a clean day's view a good part is the air itself, which takes blue six times as fast as red; in mist there is nothing but mist)
  P3 hue = WHITE;
  if (dense > 0) for (int q = 0; q < 3; q++) hue[q] = 1 + (min(1, (RAY[1] * p.air) / 1000 / dense) * (RAY[q] - RAY[1])) / RAY[1];
  const auto told = [&](const P3& c) { return times(c, gain); };
  double beside = 0;
  for (const Beam& x : others) beside = beside + lumen(x.light) * past * (0.35 + 0.65 * clamp(x.b.to[1]));
  const double bright = lumen(above) + lumen(direct) * (0.35 + 0.65 * up) + beside, opens = max(1, pow(1.2 / (bright * gain + lumen(starry) + 1e-4), 0.54 - 0.1 * w.dark * shut)), expose = (7 * opens) / (opens + 6), most = 2.2 / expose, dim = airy ? lerp(0.25, 0.8, over) : 0, rims = airy ? lerp(0.45, 0.85, thick) : 0;
  const double seen = lumen(told(above)) + lumen(starry) + lumen(told(direct)) * up, murk = airy ? 1 - smooth(200, 1200, w.sight) : 0;
  const P3 lack = times(STARLIT, (0.9 * max(0, (LEAST * (1 - 0.4 * murk)) / expose - seen)) / lumen(STARLIT)), misty = times(lack, 0.75 * murk);
  double face = 0;
  for (const Body& b : pale) face = max(face, b.full * smooth(0, 0.3, b.to[1]));

  Daylight d;
  d.to = to, d.sun = told(direct), d.night = night <= LATE;
  d.bodies = map(bodies, [](const Body& b) { return Daylight::Body{.id = b.id, .kind = b.kind, .to = b.to, .color = b.color, .size = b.size, .full = b.full, .rings = b.rings}; });
  d.others = map(others, [&](const Beam& x) { return Daylight::Other{.to = x.b.to, .sun = told(times(x.light, past))}; });
  d.above = plus(plus(told(above), starry), lack), d.below = plus(both(plus(told(plus(times(direct, up), above)), starry), mix(p.ground, {0.8, 0.83, 0.88}, snowy)), lack, FROM_BELOW);
  d.zenith = plus(told(zenith), starry, dim), d.horizon = capped(plus(plus(told(horizon), starry, rims), misty), most), d.glow = capped(plus(plus(told(glow), starry, rims), misty), most);
  d.sky = std::move(air), d.sky.gain = gain, d.sky.most = most, d.sky.night = times(starry, dim), d.sky.edge = plus(times(starry, rims), misty);
  d.cloud = {.lit = capped(plus(told(cloud.lit), starry, 0.35), most), .shade = plus(told(cloud.shade), starry, 0.15), .high = capped(plus(told(cloud.high), starry, 0.25), most)};
  d.fog = {.color = d.horizon, .dense = dense, .hue = hue, .thins = thins};
  d.under = {.color = both(told(plus(times(direct, up * 0.9), above)), times(p.tint, 0.9)), .dense = 3 / max(1, model.waters.clear), .fades = p.fades};
  d.stars = airy ? dark * (1 - smooth(0.1, 0.95, cover)) * smooth(1500, 9000, w.sight) * (1 - 0.45 * moonlit * face) : lerp(0.55, 1, dark);
  d.aurora = auroraAt(model, s, dark * (1 - smooth(0.2, 0.9, cover)) * smooth(1500, 9000, w.sight)), d.expose = expose;
  return d;
}

}  // namespace env::sky
