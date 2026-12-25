#include "climate.h"
#include "../catalogue/biomes.h"
#include "line.h"
#include "raster.h"
#include "rock.h"

namespace env::land {
namespace {

/** Metres to the nearest point where `is` holds, along the eight ways, up to `far`. */
template <class Is> Floats awayFrom(Is is, const Frame& frame, double far) {
  const int nx = frame.nx, nz = frame.nz, N = nx * nz;
  const double cell = frame.cell, d2 = cell * ROOT2;
  Floats f(N);
  for (int k = 0; k < N; k++) f[k] = is(k) ? 0 : far;
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    double v = f[k];
    if (i > 0) v = min(v, f[k - 1] + cell);
    if (j > 0) {
      v = min(v, f[k - nx] + cell);
      if (i > 0) v = min(v, f[k - nx - 1] + d2);
      if (i < nx - 1) v = min(v, f[k - nx + 1] + d2);
    }
    f[k] = v;
  }
  for (int j = nz - 1, k = N - 1; j >= 0; j--) for (int i = nx - 1; i >= 0; i--, k--) {
    double v = f[k];
    if (i < nx - 1) v = min(v, f[k + 1] + cell);
    if (j < nz - 1) {
      v = min(v, f[k + nx] + cell);
      if (i > 0) v = min(v, f[k + nx - 1] + d2);
      if (i < nx - 1) v = min(v, f[k + nx + 1] + d2);
    }
    f[k] = v;
  }
  return f;
}

/** How much of the sky each point sees, 0 to 1: how high the land stands round it, looked for eight ways, near by and far off. */
Floats skyOf(const Floats& h, const Frame& frame) {
  const auto scan = [](const Floats& f, const Frame& at, std::initializer_list<int> steps) {
    const int nx = at.nx, nz = at.nz;
    Floats out(static_cast<std::size_t>(nx) * nz);
    for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
      double s = 0;
      for (int d = 0; d < 8; d++) {
        const double l = d & 1 ? at.cell * ROOT2 : at.cell;
        double up = 0;
        for (const int n : steps) {
          const int a = i + DI[d] * n, b = j + DJ[d] * n;
          if (a < 0 || b < 0 || a >= nx || b >= nz) break;
          const double t = (f[b * nx + a] - f[k]) / (l * n);
          if (t > up) up = t;
        }
        // (a place at the foot of a slope of 45 degrees one way misses half of the light from there)
        s += (up * up) / (1 + up * up);
      }
      out[k] = 1 - s / 8;
    }
    return out;
  };
  const int r = static_cast<int>(max(1, round(max(frame.nx, frame.nz) / 170.0)));
  const Frame low{(frame.nx - 1) / r + 1, (frame.nz - 1) / r + 1, frame.cell * r};
  Floats sky = scan(h, frame, {1, 2, 4}), coarse(static_cast<std::size_t>(low.nx) * low.nz);
  for (int j = 0; j < low.nz; j++) for (int i = 0; i < low.nx; i++) coarse[j * low.nx + i] = h[j * r * frame.nx + i * r];
  const Floats far = scan(coarse, low, {2, 3, 5, 7, 10, 14, 20, 28, 40});
  for (int j = 0, k = 0; j < frame.nz; j++) for (int i = 0; i < frame.nx; i++, k++) sky[k] = min(sky[k], linear(far, low.nx, low.nz, static_cast<double>(i) / r, static_cast<double>(j) / r));
  return sky;
}

/** Which kind of country weather makes: the one whose own is nearest, with a zone's kinds before the others in it. A zone is told by its place in the model, -1 for none. */
class Chooser {
  struct Own { int at; double warm, wet; };
  List<List<Own>> zoned;
 public:
  explicit Chooser(const Model& model) {
    struct One { int at; const Opt<Str>& zone; const catalogue::Biome& b; };
    List<One> all;
    for (std::size_t at = 0; at < model.kinds.size(); at++) all.push_back({static_cast<int>(at), model.kinds[at].zone, catalogue::biomeOf(model.kinds[at].biome)});
    // (a zone may name country that water makes elsewhere: a marsh, a beach)
    const auto take = [&](const Opt<Str>& zone, bool made) {
      List<Own> own;
      for (const One& k : all) if (k.zone == zone && (made || k.b.only != "made")) own.push_back({k.at, k.b.warmth, k.b.damp});
      return own;
    };
    zoned.push_back(take({}, false));
    for (const Zone& z : model.zones) {
      List<Own> own = take(z.id, true);
      zoned.push_back(own.empty() ? zoned[0] : std::move(own));
    }
  }
  int operator()(double warm, double wet, int zone) const {
    int best = 0;
    double far = INF;
    for (const Own& k : zoned[zone + 1]) {
      const double a = (k.warm - warm) / 12, c = (k.wet - wet) / 0.35, f = a * a + c * c;
      if (f < far) far = f, best = k.at;
    }
    return best;
  }
};
/** The zone a place is in, the last that has it, its edge frayed over the metres it says; and what the zones add to the weather there. */
class Zones {
  struct One { double fade, warmth, rain; Line line; Fbm2 fray; };
  List<One> all;
 public:
  struct Here { int zone = -1; double warm = 0, rain = 0; };
  explicit Zones(const Model& model) {
    for (std::size_t n = 0; n < model.zones.size(); n++) {
      const Zone& q = model.zones[n];
      all.push_back({q.fade, orElse(q.warmth, 0), orElse(q.rain, 0), Line(q.outline, true), fbm2(hash(model.seed, "zone/" + std::to_string(n)), {.octaves = 5, .gain = 0.62})});
    }
  }
  Here operator()(double x, double z) {
    Here out;
    for (std::size_t n = 0; n < all.size(); n++) {
      One& q = all[n];
      const double off = q.line.off(x, z), wide = max(1, q.fade);
      if (off > wide * 1.5) continue;
      const double d = off + q.fray(x / (wide * 3), z / (wide * 3)) * wide * 1.1, share = 1 - smooth(-wide * 0.5, wide * 0.5, d);
      if (d < 0) out.zone = static_cast<int>(n);
      out.warm += q.warmth * share, out.rain += q.rain * share;
    }
    return out;
  }
};
/** What the hills do to the rain: more where the wind comes up against them, less behind. Points of a coarse raster, about 1. */
Floats rainOver(const Model& model, const Frame& frame, const Floats& h) {
  const int nx = frame.nx, nz = frame.nz;
  const double wx = model.climate.wind.to[0], wz = model.climate.wind.to[1];
  Floats out(static_cast<std::size_t>(nx) * nz);
  const Floats even = blur(h, nx, nz, 1);
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double y = max(0, even[k]);
    double wall = 0;
    for (const int s : {2, 4, 6, 9, 13, 18, 25}) wall = max(wall, (cubic(even, nx, nz, i - wx * s, j - wz * s) - y) * (1 - s / 34.0));
    const double ahead = max(0, cubic(even, nx, nz, i + wx * 3, j + wz * 3)) - max(0, cubic(even, nx, nz, i - wx * 3, j - wz * 3));
    out[k] = 1 + 0.35 * clamp(ahead / (6 * frame.cell) / 0.35, -0.5, 1) + 0.25 * smooth(200, 1400, y) - 0.5 * smooth(120, 1100, wall);
  }
  return blur(out, nx, nz, 1);
}
/** How far each point is from the nearest river's edge, how high over its water, and how wide that river is. */
struct Banks { Floats far, over, wide; };
Banks banks(const Ground& g, const List<River>& found) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  Banks out{Floats(N, 1e9), Floats(N, 0.0), Floats(N, 0.0)};
  for (const River& r : found) for (std::size_t s = 0; s + 1 < r.line.size(); s++) {
    const double ax = r.line[s][0], az = r.line[s][1], bx = r.line[s + 1][0], bz = r.line[s + 1][1], dx = bx - ax, dz = bz - az, l2 = either(dx * dx + dz * dz, 1e-9), w = r.width[s], reach = min(150, 26 + w * 2.2);
    const int i0 = static_cast<int>(max(0, floor((min(ax, bx) - reach) / cell + hx))), j0 = static_cast<int>(max(0, floor((min(az, bz) - reach) / cell + hz)));
    const double i1 = min(nx - 1, (max(ax, bx) + reach) / cell + hx), j1 = min(nz - 1, (max(az, bz) + reach) / cell + hz);
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
      const double x = (i - hx) * cell, z = (j - hz) * cell, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), px = x - ax - dx * t, pz = z - az - dz * t, d = max(0, sqrt(px * px + pz * pz) - w / 2);
      const int k = j * nx + i;
      if (d < out.far[k] && d < reach) out.far[k] = d, out.over[k] = g.h[k] - lerp(r.level[s], r.level[s + 1], t), out.wide[k] = w;
    }
  }
  return out;
}
/** The country round the place: which kinds, and the sea (`round` in TypeScript, which here is the number's own). */
Land::Beyond roundIt(const Model& model, const Ground& wide, const Ground& place, const Floats& rains, const Chooser& choose) {
  const int nx = wide.nx, nz = wide.nz, N = nx * nz;
  const double cell = wide.cell;
  const Climate& climate = model.climate;
  const Floats& h = wide.h;
  List<int> own;
  // (an arm of the sea that has its end just past the edge is the place's sea, though no water of the country round comes to it)
  for (int j = 0; j < place.nz; j++) for (int i = 0; i < place.nx; i++) if (place.sea[j * place.nx + i]) {
    const double u = ((i - (place.nx - 1) / 2.0) * place.cell) / cell + (nx - 1) / 2.0, v = ((j - (place.nz - 1) / 2.0) * place.cell) / cell + (nz - 1) / 2.0;
    if (isInteger(u) && isInteger(v)) own.push_back(static_cast<int>(v) * nx + static_cast<int>(u));
  }
  const Bytes sea = seaOf(h, wide, model.waters.sea, own);
  Bytes kind(N);
  List<uint16_t> body(N);
  const Floats ragged = grain(hash(model.seed, "kinds"), wide, 230, 0.66);
  for (int k = 0; k < N; k++) {
    body[k] = sea[k] ? SEA : NONE;
    kind[k] = static_cast<uint8_t>(choose(climate.warmth - max(0, h[k]) * 0.0065 + ragged[k] * 3.2, clamp(climate.rain * rains[k] * 0.95), -1));
  }
  // (it goes on under its shore as `Land.body` does: between a point in the sea and one on land the ground says where the water ends)
  for (int pass = 0; pass < 2; pass++) {
    const List<uint16_t> was = body;
    for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) if (was[k] == NONE && h[k] >= 0) for (int d = 0; d < 8 && body[k] == NONE; d++) body[k] = was[k + DI[d] + DJ[d] * nx];
  }
  return {.nx = nx, .nz = nz, .cell = cell, .height = h, .body = std::move(body), .kind = std::move(kind)};
}

}  // namespace

Fields fields(const Model& model, const Ground& g, const Floats& ice, const Lying& w, const List<River>& found, const Ground* wide) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2;
  const Climate& climate = model.climate;
  Fields out{Floats(N), Bytes(N), Bytes(N), Bytes(N), {}};
  Floats top = g.h, slopes(N), wetness(N);
  for (int k = 0; k < N; k++) top[k] = g.h[k] + ice[k];
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double dx = (top[k + (i < nx - 1 ? 1 : 0)] - top[k - (i > 0 ? 1 : 0)]) / ((i > 0 && i < nx - 1 ? 2 : 1) * cell), dz = (top[k + (j < nz - 1 ? nx : 0)] - top[k - (j > 0 ? nx : 0)]) / ((j > 0 && j < nz - 1 ? 2 : 1) * cell);
    slopes[k] = sqrt(dx * dx + dz * dz);
    // how much water comes to a point for how little it goes on: about 2 on a ridge, 6 on a hillside, 12 on a valley's floor
    wetness[k] = log(w.area[k] / cell / (slopes[k] + 0.012));
  }
  const Floats sodden = blur(wetness, nx, nz, static_cast<int>(max(1, round(5 / cell))), 2), bend = blur(top, nx, nz, static_cast<int>(max(1, round(14 / cell))), 2), sky = skyOf(top, g);
  const bool hasSea = model.waters.sea, hasLakes = !w.lakes.empty();
  const Floats toSea = hasSea ? awayFrom([&](int k) { return g.sea[k] == 1; }, g, 400) : Floats(), toLake = hasLakes ? awayFrom([&](int k) { return w.lakeOf[k] >= 0 && !w.lakes[w.lakeOf[k]].salt; }, g, 400) : Floats();
  const Banks bank = banks(g, found);
  const Frame rf = wide ? static_cast<const Frame&>(*wide) : g;
  const Floats rains = wide ? rainOver(model, *wide, wide->h) : rainOver(model, g, top);
  const uint32_t seed = hash(model.seed, "kinds");
  const Floats ragged = grain(seed, g, 230, 0.66), ragged2 = grain(seed + 1, g, 230, 0.58);
  const auto patch = noise2(seed + 2);
  const Chooser choose(model);
  Zones zoneAt(model);
  const int south = climate.latitude >= 0 ? 1 : -1;
  const double clay = clayOf(model), dry = smooth(0.3, 0.1, climate.rain);
  const auto at = [&](std::string_view id) { return findIndex(model.kinds, [&](const Kind& k) { return k.biome == id && !k.zone; }); };
  const int beach = at("beach"), palm = at("palmshore"), shore = palm >= 0 && (beach < 0 || climate.warmth > 21) ? palm : beach, riparian = at("riparian"), marsh = at("marsh"), mangrove = at("mangrove"), oasis = at("oasis");
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double x = i * cell - hx, z = j * cell - hz, y = top[k], s = slopes[k], dz = (top[k + (j < nz - 1 ? nx : 0)] - top[k - (j > 0 ? nx : 0)]) / (2 * cell), r1 = ragged[k], r2 = ragged2[k];
    const Zones::Here here = zoneAt(x, z);
    const double toWater = min(bank.far[k], hasLakes ? toLake[k].v : 1e9), over = max(0, bank.over[k]), sog = clamp((sodden[k] - 6.5) / 7, -0.6, 1);
    const double falls = clamp((climate.rain + here.rain) * linear(rains, rf.nx, rf.nz, x / rf.cell + (rf.nx - 1) / 2.0, z / rf.cell + (rf.nz - 1) / 2.0)), near = smooth(60, 4, toWater + over * 6), rainy = falls * 0.9 + sog * (0.12 + 0.22 * falls) - 0.12 * smooth(0.4, 1.1, s), wet = clamp(rainy + near * lerp(0.18, 0.55, dry));
    out.damp[k] = toByte(round(wet * 255));
    out.open[k] = toByte(round(clamp(sky[k]) * 255));
    // earth gathers where the ground is hollow and lies level, and a steep place keeps none
    const double hollow = clamp((bend[k] - top[k]) / 2.5, -1, 1), stays = 1 - smooth(0.42, 0.95, s + 0.12 * r1), deep = (0.95 + 0.75 * hollow + 1.5 * smooth(0.2, 1, sog) * smooth(0.2, 0.04, s)) * lerp(0.45, 1, clamp(climate.rain * 1.6)) * (0.5 + 0.5 * model.age.loose);
    out.soil[k] = ice[k] > 0.5 ? 0 : max(0, stays * deep * (1 - g.rock[k]) * (1 - clay * smooth(0.04, 0.2, s)));
    const double warm = climate.warmth + here.warm - max(0, y) * 0.0065 + clamp((-dz * south) / 0.6, -1, 1) * 0.9 + r1 * 3.2;
    // (a river wets its banks and brings no other rain to the country it runs through: what stands on them is told apart below)
    int best = choose(warm, clamp(clamp(rainy) + r2 * 0.2), here.zone);
    if (here.zone < 0) {
      const double bog = smooth(0.78, 0.9, falls);
      // what water makes, from the widest to the narrowest
      if (oasis >= 0 && dry > 0.3 && toWater + over * 9 < 75 + 70 * r1) best = oasis;
      if (riparian >= 0 && bank.far[k] < 5 + bank.wide[k] * 1.1 + 9 * (r2 + 0.4) && over < 2.2 + 1.5 * r1) best = riparian;
      // (where rain hardly stops the whole of a level country is bog, and not its hollows alone)
      if (marsh >= 0 && s < 0.07 && wet + 0.25 * r2 > lerp(0.86, 0.78, smooth(0.03, 0, s)) - 0.12 * bog && sog > 0.25 - 0.85 * bog && patch(x / 90, z / 90) + r1 * 0.6 > -0.25 - 0.3 * bog) best = marsh;
      if (hasSea) {
        const double sands = 5 * smooth(0.5, 0.05, s) + 1.4 * r1;
        if (mangrove >= 0 && climate.warmth > 20 && toSea[k] < 90 && y > -1.6 && y < 1.5 && s < 0.08 && patch(x / 260 + 7, z / 260) + r1 * 0.5 + (bank.far[k] < 120 ? 0.5 : 0) > 0.12) best = mangrove;
        else if (shore >= 0 && toSea[k] < 70 && y < min(4.2, sands) && s < 0.42 && y > -40) best = shore;
      }
    }
    out.kind[k] = static_cast<uint8_t>(best);
  }
  if (wide) out.beyond = roundIt(model, *wide, g, rains, choose);
  return out;
}

}  // namespace env::land
