#include "cover.h"
#include "../fields/index.h"
#include "../scatter/lie.h"
#include "../scatter/works.h"
#include "../sky/lying.h"
#include "../surface/ids.h"
#include "raster.h"
#include "sample.h"

namespace env::land {
namespace {
using fields::boundsNear, fields::fieldAt, fields::stepEdge, fields::within;
using scatter::Country, scatter::countriesAt, scatter::groveAt, scatter::heightLeaves, scatter::LAPSE, scatter::Lie, scatter::lieOf, scatter::Mix, scatter::offMPoly, scatter::Part, scatter::partsAt, scatter::pointOf, scatter::read, scatter::read8, scatter::shutAt;

/** The place of a surface by its id, or -1. */
int at(std::string_view id) { return surface::SURFACE_AT().get(id, -1); }
/** The surfaces the rules here name themselves. */
struct Ids {
  int blacksand = at("blacksand"), coral = at("coral"), cracked = at("cracked"), dirt = at("dirt"), firn = at("firn"), glacier = at("glacier"), granite = at("granite"), grass = at("grass"), lava = at("lava"), moss = at("moss"), mud = at("mud"), pasture = at("pasture"), reef = at("reef"), salt = at("salt"), sand = at("sand"), seabed = at("seabed"), snow = at("snow"), streambed = at("streambed"), track = at("track"), wetsand = at("wetsand");
};
const Ids& ids() { static const Ids S; return S; }

/** The layers are laid one over another on this. Only what is `used` says anything. */
struct Table {
  double amount[256];
  uint8_t used[256];
  int many;
  void add(int id, double share) {
    for (int i = 0; i < many; i++) if (used[i] == id) { amount[id] += share; return; }
    used[many++] = static_cast<uint8_t>(id), amount[id] = share;
  }
  /** Lays a surface over what is there, hiding so much of it. */
  void over(int id, double share) {
    if (share <= 0.004 || id < 0) return;
    const double left = share >= 0.996 ? 0 : 1 - share;
    for (int i = 0; i < many; i++) amount[used[i]] *= left;
    add(id, left != 0 ? share : 1);
  }
  Cover done() {
    Cover c;
    double total = 0;
    for (int n = 0; n < 4; n++) {
      int best = -1;
      double most = 0.02;
      for (int i = 0; i < many; i++) if (amount[used[i]] > most) most = amount[used[i]], best = used[i];
      if (best < 0) break;
      c.ids.push_back(best), c.shares.push_back(most), total += most, amount[best] = 0;
    }
    for (double& s : c.shares) s /= total;
    return c;
  }
};

/** How each surface takes its place in a floor: what it makes of damp ground, of shade and of deep earth, in widths of noise, and how softly it goes over into another. */
struct Likes { double damp = 0, shade = 0, deep = 0, soft = 0.4; };
Likes likesOf(std::string_view id) {
  static const Named<Likes> LIKES{
    {"grass", {1.2, -1.3, 0.6, 0.55}}, {"meadow", {1, -1.6, 1, 0.5}}, {"drygrass", {-1, -0.7, 0.4, 0.6}}, {"litter", {0, 1.5, 0.3, 0.5}}, {"needles", {-0.3, 1.5, 0, 0.5}}, {"moss", {1.6, 0.8, 0, 0.4}}, {"heath", {1, -0.6, 0, 0.45}}, {"lichen", {0, 0, -0.8, 0.5}}, {"jungle", {0.2, 1, 0, 0.5}}, {"dirt", {-0.3, 0.4, 0, 0.35}}, {"redearth", {-0.4, -0.2, 0, 0.45}}, {"mud", {3, 0, 0.6, 0.3}}, {"peat", {2.2, 0, 1, 0.35}},
    {"gravel", {-0.8, -0.2, -2.4, 0.3}}, {"scree", {-0.4, 0, -2, 0.25}}, {"cracked", {-0.8, 0, 0.4, 0.3}}, {"pebbles", {0.3, 0, -0.6, 0.25}}, {"sand", {0, 0, 0.6, 0.6}}, {"dune", {0, 0, 4.6, 0.3}}, {"ash", {-0.3, 0, 0, 0.6}}, {"snow", {0, 0, 0.8, 0.5}}, {"firn", {0, 0, 0, 0.5}},
  };
  const Likes* l = LIKES.find(id);
  return l ? *l : Likes{};
}
/** One surface of a floor: how far ahead its share puts it, which mixture of the three noises is its own, and what it likes. */
struct Lies { int id = 0; double ahead = 0, a = 0, b = 0, c = 0, damp = 0, shade = 0, deep = 0, soft = 0; };
constexpr double MIXTURES[5][3] = {{0.75, 0.5, 0.2}, {-0.6, 0.6, -0.28}, {0.15, -0.8, 0.34}, {0.5, 0.25, -0.5}, {-0.8, -0.35, 0.2}};
struct Floor {
  List<Lies> of;
  int stone = 0;
  /** What its rock comes apart into: of its own colour. */
  int gravel = 0, pebbles = 0, scree = 0;
  /** It is dust, sand or cinders to begin with, however little of it lies there. */
  bool loose = false;
  /** What lies under its trees, if nothing of its floor does. */
  int shade = -1;
  /** Its rock lies in beds; and there is such country only where it was asked for. */
  bool beds = false, asked = false;
};
/** A loose surface as the country has it: stones are of the rock they broke from, and so is the earth of a country too dry to make its own. */
Str ownOf(const Str& id, const Country& c) { return id == "gravel" || id == "pebbles" || id == "scree" ? surface::looseOf(id, c.kind.stone) : id == "dirt" && c.kind.stone == "redrock" && c.rain < 0.3 ? Str("redearth") : id; }
const Floor& floorOf(const Country& c) {
  return c.side.keep<Floor>([&] {
    Floor f;
    double total = 0;
    for (const auto& [id, v] : c.biome.floor) total += v;
    int i = 0;
    for (const auto& [id, v] : c.biome.floor) {
      const double* const m = MIXTURES[i++ % 5];
      const double a = m[0], b = m[1], d = m[2], l = sqrt(a * a + b * b + d * d) * scatter::WIDTH;
      const Likes k = likesOf(id);
      f.of.push_back(Lies{at(ownOf(id, c)), scatter::lead(v / total), a / l, b / l, d / l, k.damp, k.shade, k.deep, k.soft});
    }
    const int stone = at(c.kind.stone);
    f.stone = stone < 0 ? ids().granite : stone, f.gravel = at(ownOf("gravel", c)), f.pebbles = at(ownOf("pebbles", c)), f.scree = at(ownOf("scree", c));
    f.loose = includes({"regolith", "dune", "sand", "blacksand", "lava", "salt", "snow"}, c.biome.floor[0].first), f.shade = c.biome.shade && !c.biome.shade->empty() ? at(*c.biome.shade) : -1;
    f.beds = includes({"sandstone", "limestone", "redrock", "slate", "chalk"}, c.kind.stone), f.asked = c.biome.only && *c.biome.only == "asked";
    return f;
  });
}
struct Shores { int sand = 0; };
/** What the shores of a land are of. */
int sandOf(const Lie& l) {
  return l.side.keep<Shores>([&] {
    const auto any = [&](std::initializer_list<std::string_view> of) { return some(l.countries, [&](const Country& c) { return includes(of, c.biome.id); }); };
    return Shores{any({"palmshore", "reef"}) ? ids().coral : any({"volcanic"}) ? ids().blacksand : ids().sand};
  }).sand;
}
/** What the heat of lava leaves of snow: nothing at its edge, all of it some metres up. */
double cool(const Land& land, double x, double z, const Opt<double>& y0) {
  const int b = bodyAt(land, x, z);
  return b == NONE ? 1 : smooth(2, 9, (y0 ? *y0 : heightAt(land, x, z)) - (b == SEA ? 0 : land.lakes[b - LAKE].level) + lieOf(land).b(x / 9.7, z / 9.7) * 1.6);
}
/** How much of `wide` metres of ground a strip covers whose middle is `off` away: what falls inside, so that what a coarse lattice shows of a path adds up to the path. */
double covered(double off, double width, double wide) {
  const double w = max(wide, 0.1), d = abs(off);
  return clamp((min(w / 2, d + width / 2) - max(-w / 2, d - width / 2)) / w);
}

/** Bare ice low down, where summer takes the snow off it; old snow above; stones at its edge. */
void glacier(Table& t, double ice, double cold, double slope, double rough, int gravel) {
  const Ids& S = ids();
  t.over(gravel, smooth(0.02, 0.5, ice));
  t.over(S.glacier, smooth(0.3, 2.2, ice + rough * 2));
  t.over(S.firn, smooth(-2, -5.5, cold + rough * 3) * smooth(1, 3, ice) * smooth(1.1, 0.6, slope));
  t.over(S.snow, smooth(-5, -9, cold + rough * 4) * smooth(1.5, 4, ice) * smooth(0.9, 0.5, slope));
}
void sea(Table& t, int sand, const Floor& f, double up, double slope, double soft, double rough, double a, bool hot) {
  const Ids& S = ids();
  // how much of the shore is fine enough to lie: sand where it is gentle, stones where it is steeper, rock past that
  const double gentle = smooth(0.34, 0.16, slope + rough * 0.08), stones = smooth(0.62, 0.3, slope + rough * 0.12);
  if (up > 0) {
    // (where the shore is too steep for stones to lie the waves have washed it down to the rock)
    t.over(f.stone, smooth(1.5, 0.6, up + rough * 0.8) * (1 - stones));
    t.over(f.pebbles, smooth(2.4, 1.2, up + rough * 1.6) * stones * (1 - gentle));
    t.over(sand, smooth(2.9, 1.5, up + rough * 1.8) * gentle * soft);
    t.over(S.wetsand, smooth(0.75, 0.25, up + rough * 0.5) * gentle * (sand == S.sand || sand == S.coral ? 0.9 : 0.4));
    return;
  }
  // (nothing of the land's own floor goes down there: where neither sand nor stones will lie it is rock)
  t.over(f.stone, smooth(0, -0.5, up)), t.over(gentle > 0.5 ? sand : f.pebbles, smooth(0.6, 0.3, slope));
  t.over(S.wetsand, gentle * smooth(-0.6, 0, up) * 0.7);
  // (sand of coral lies far down in clear warm water, and makes a lagoon as light as it is)
  t.over(S.seabed, smooth(hot ? -16 : -1.4, hot ? -32 : -4, up + rough * 1.6) * smooth(1, 0.5, slope));
  // coral stands in clear warm shallows, in heads and ridges with sand between
  if (hot) t.over(S.reef, smooth(-0.6, -1.8, up) * smooth(-24, -12, up) * smooth(-0.02, 0.1, a * 0.5 + rough * 0.6));
}
/** What lies at the edge of water and under it. */
void water(Table& t, const Land& land, const Lie& l, double x, double z, double wide, const Opt<double>& y0, double slope, double rough, double a, const Country& main, double rock, double u, double v) {
  const Ids& S = ids();
  const int body = bodyAt(land, x, z);
  const bool hot = main.warmth > 20 && main.rain > 0.2;
  double y = y0 ? *y0 : NaN;
  if (body != NONE) {
    const double level = body == SEA ? 0 : land.lakes[body - LAKE].level, about = cubic(land.height, land.nx, land.nz, u, v) - level;
    if (about < 6) {
      if (about > -5 && !y0) y = heightAt(land, x, z);
      const double up = about > -5 ? y - level : about, soft = 1 - rock;
      if (land.model->waters.of != "water") t.over(land.model->waters.of == "lava" ? S.lava : S.cracked, smooth(1.2, 0, up + rough));
      else if (body == SEA) sea(t, sandOf(l), floorOf(main), up, slope, soft, rough, a, hot);
      else {
        const bool salt = orElse(land.lakes[body - LAKE].salt, false);
        // stones where the shore is steep enough for waves to wash it, mud where it is flat
        if (up < 1.2) {
          const double wet = smooth(salt ? 1.1 : 0.55, 0.05, up + rough * 0.5) * (0.35 + 0.65 * soft);
          t.over(salt ? S.salt : S.mud, wet);
          // (and what the waves wash off the shore comes to rest a little way out)
          if (!salt) t.over(floorOf(main).pebbles, wet * smooth(0.05, 0.16, slope + rough * 0.05) * smooth(-1.6, -0.5, up + rough));
        }
      }
    }
  }
  for (const OnRiver& r : riversAt(land, x, z)) {
    const double half = r.width / 2, off = r.far - half;
    if (off > r.bank) continue;
    if (y != y) y = heightAt(land, x, z);
    const double up = y - r.level;
    if (up > 2.5) continue;
    // on the inside of a bend a bar of stones or sand, on the outside a bare bank
    const Ring& line = r.river->line;
    const int many = static_cast<int>(line.size()), i = min(static_cast<int>(floor(r.at)), many - 2);
    const V2 &p = line[max(0, i - 2)], &q = line[i], &n = line[min(many - 1, i + 3)];
    const double turn = (q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]), side = r.way[0] * (z - q[1]) - r.way[1] * (x - q[0]);
    const bool inner = turn * side > 0, sandy = main.rain < 0.15;
    const double quick = smooth(0.35, 1.1, r.speed + slope * 2), reach = min(r.bank, 1.2 + r.width * (0.1 + 0.16 * (inner ? 1 : 0)));
    // (painted on wide squares, it goes over into what lies above it no faster than they can hold: else it is a row of teeth. What grows there and what is close goes by narrower ones)
    const double square = wide < 2 ? 0 : min(wide, 3), out = square * 0.9, rise = square * 0.7 * clamp(up / max(off, 0.5), 0, 1.5);
    if (up > 0) {
      if (inner || quick > 0.4) t.over(quick > 0.5 ? floorOf(main).pebbles : sandy ? S.sand : S.mud, smooth(max(reach, reach * 0.675 + out), min(reach * 0.35, reach * 0.675 - out), off + rough * reach * 0.8) * smooth(max(0.9, 0.6 + rise), min(0.3, 0.6 - rise), up + rough * 0.3) * 0.95);
      else t.over(S.mud, smooth(max(0.5, 0.3 + rise), min(0.1, 0.3 - rise), up + rough * 0.35) * 0.8);
      if (!inner && up > 0.25) t.over(S.dirt, smooth(0.35, 0.8, rough + 0.45) * smooth(r.bank * 0.7, 0, off) * 0.55);
    } else t.over(quick > 0.3 ? S.streambed : sandy ? S.wetsand : S.mud, smooth(0.02, -0.18, up + rough * 0.06));
  }
}

/** The surfaces of a field's crop. `under` is -1 where nothing shows through it. */
struct Sown { int surface = 0, under = -1; };
/** Lays a field's crop over so much of a place, with the ground that shows through it. */
void sown(Table& t, const Field& f, double share, double rough) {
  const Sown& s = f.side.keep<Sown>([&] {
    const Crop c = cropOf(f.crop);
    const int id = at(c.surface);
    return Sown{id < 0 ? ids().pasture : id, f.thin > 0.03 && c.thin != c.surface ? at(c.thin) : -1};
  });
  t.over(s.surface, share);
  if (s.under >= 0) t.over(s.under, share * clamp(f.thin * (1 + rough * 1.5)));
}
void kept(Table& t, const Land& land, double x, double z, double wide, double rough) {
  const Ids& S = ids();
  const bool steps = land.model->use->lay == "terrace";
  if (wide < 1.6) {
    // (ragged where the plough turned)
    if (const Field* f = fieldAt(land, x, z)) sown(t, *f, steps ? 1 : smooth(0, 0.7, within(f->outline, x, z, 2, true) - rough * 0.6), rough);
  } else {
    // a coarse lattice asks four places round each of its points, so that it neither misses the narrow banks between fields nor makes them a yard wide
    for (int q = 0; q < 4; q++) if (const Field* f = fieldAt(land, x + ((q & 1) - 0.5) * wide * 0.5, z + ((q >> 1) - 0.5) * wide * 0.5)) sown(t, *f, 1.0 / (4 - q), rough);
  }
  if (steps) {
    const double off = stepEdge(land, x, z);
    if (off >= 0) t.over(S.track, covered(off, 0.9, wide));
    return;
  }
  for (const Bound* b : boundsNear(land, x, z)) {
    const bool track = b->kind == "track", ditch = b->kind == "ditch";
    if (!track && !ditch && b->kind != "hedge") continue;
    const double reach = b->width / 2 + max(2, wide), off = within(b->line, x, z, reach);
    if (off >= reach) continue;
    if (track) t.over(S.grass, smooth(b->width / 2 + 2, b->width / 2 + 0.6, off)), t.over(S.track, covered(off + rough * 0.5, b->width, wide));
    else if (ditch) t.over(S.mud, covered(off, b->width, wide));
    else t.over(S.grass, smooth(1.4, 0.8, off) * 0.9);
  }
}

void wild(Table& t, const Land& land, double x, double z, double wide, const Opt<double>& y0 = {}) {
  const Ids& S = ids();
  const Lie& l = lieOf(land);
  const Mix here = countriesAt(l, x, z);
  const Model& model = *land.model;
  t.many = 0;
  // the three noises everything here is broken up by; what is finer than the ground asked about is evened out
  const double fine = 1 / (1 + (wide / 4) * (wide / 4)), mid = 1 / (1 + (wide / 14) * (wide / 14)), a = l.a(x / 33, z / 33), b = l.b(x / 9.7, z / 9.7) * mid, c = l.c(x / 3.1, z / 3.1) * fine, grove = groveAt(l, x, z);
  const int nx = land.nx, nz = land.nz;
  const double u = clamp((x + model.size[0] / 2) / land.cell, 0, nx - 1), v = clamp((z + model.size[1] / 2) / land.cell, 0, nz - 1), damp = read8(land, land.damp, x, z) / 255, soil = read(land, land.soil, x, z), slope = read(land, l.slope, x, z), deep = smooth(0.1, 1.1, soil) - 0.5, y = cubic(land.height, nx, nz, u, v);
  const Country* most = &l.countries[here.at[0]];
  double least = 0;
  int stone = 0;
  double score[32];
  for (int m = 0; m < here.n; m++) {
    const Country& k = l.countries[here.at[m]];
    const Floor& f = floorOf(k);
    const int n = static_cast<int>(f.of.size());
    const double share = here.share[m], shade = max(shutAt(k, grove), k.lone * 1.4) * (k.line == INF ? 1 : heightLeaves(l, k, x, z, y));
    if (share > least) least = share, most = &k, stone = f.stone;
    if (share < 0.02) continue;
    // each surface stands so high here; the highest lies on top, and those close under it show through
    double best = -1e9, soft = 0;
    for (int i = 0; i < n; i++) {
      const Lies& s = f.of[i];
      const double h = score[i] = s.ahead + s.a * a + s.b * b + s.c * c + s.damp * (damp - 0.55) + s.shade * (shade - 0.5) + s.deep * deep;
      if (h > best) best = h, soft = s.soft;
    }
    double sum = 0;
    for (int i = 0; i < n; i++) sum += score[i] = smooth((soft + f.of[i].soft) * (1.5 + wide * 0.08), 0, best - score[i]);
    for (int i = 0; i < n; i++) if (score[i] > 0) t.add(f.of[i].id, (score[i] / sum) * share);
    if (f.shade >= 0 && shade > 0.4) t.over(f.shade, smooth(0.45, 0.8, shade + b * 0.5) * 0.85 * share);
  }
  const Country& main = *most;
  const Floor& own = floorOf(main);
  const double rough = b * 0.55 + c * 0.45, cold = main.warmth - LAPSE * y, swing = model.climate.swing;
  // bare rock where earth will not lie: sooner where there is little of it, and in ledges where the rock is in beds
  // where the earth is all but gone the rock under it shows, broken small
  if (soil < 0.3 && !own.loose) t.over(own.gravel, smooth(0.3, 0.03, soil + rough * 0.3) * 0.62);
  const double thick = clamp(soil / 1.2), lo = 0.62 + 0.28 * thick;
  double rock = 0;
  if (slope > lo * 0.6) {
    rock = smooth(lo * 0.8, lo * 1.45, slope + rough * 0.42);
    if (rock > 0) {
      // (earth keeps to the ledges that the rock is cut in, and leaves the walls between them)
      if (own.beds) rock = clamp(rock + (0.8 - 1.6 * ledgeAt(land, x, z)) * 0.45 * rock * (2 - rock));
      // (stone that lies in no beds has its ledges where it cracked: here and there, and few where it is all but upright)
      else rock *= 1 - 0.75 * smooth(0.2, 0.55, b * 0.8 - a * 0.5 + c * 0.3) * smooth(2.3, 1, slope);
    }
  }
  const double fallen = read8(land, l.fallen, x, z) / 255;
  if (fallen > 0.05) t.over(own.scree, smooth(0.25, 0.62, fallen * smooth(0.1, 0.34, slope) + rough * 0.4) * (1 - rock * 0.6));
  if (slope > 0.5 && rock < 0.95) t.over(cold < -4 || main.rain < 0.2 ? own.gravel : S.dirt, smooth(0.62, 1.05, slope + rough * 0.5 - thick * 0.1) * 0.55);
  if (rock > 0) {
    t.over(stone, rock);
    // moss on the side the sun does not reach, where it is damp
    if (damp > 0.45 && cold > -6 && cold < 22) {
      const double shut = 1 - read8(land, land.open, x, z) / 255, north = (cubic(land.height, nx, nz, u, v + 0.6) - cubic(land.height, nx, nz, u, v - 0.6)) / (1.2 * land.cell) * (model.climate.latitude < 0 ? -1 : 1);
      t.over(S.moss, smooth(0.5, 1.15, damp * 0.75 + shut * 0.7 + clamp(north) * 0.3 + rough * 0.7) * 0.55);
    }
  }
  // (where works cut it, what they left)
  const double lies = read(land, land.ice, x, z), ice = lies > 0.02 && !land.laid.empty() && abs(x) < model.size[0] / 2 && abs(z) < model.size[1] / 2 ? min(lies, iceAt(land, x, z)) : lies;
  if (ice > 0.02) glacier(t, ice, cold, slope, rough, own.gravel);
  else if (cold + swing < 4.5 && !own.asked && model.waters.of != "lava") {
    // (where little falls the wind keeps the backs bare, and what lies lies in the hollows)
    const double dry = max(0, 0.6 - main.rain);
    // (it holds on ledges and on what is no steeper than a roof, and leaves the walls bare)
    t.over(rough > 0.12 ? S.firn : S.snow, smooth(4.9, 2.4, cold + swing + rough * 3 + dry * (9 + 18 * a)) * smooth(1.75, 0.95, slope + rough * 0.6 - ledgeAt(land, x, z) * 0.45));
  }
  if (ice < 1 && l.near[pointOf(land, x, z)]) water(t, land, l, x, z, wide, y0, slope, rough, a, main, rock, u, v);
  if (model.use) kept(t, land, x, z, wide, rough);
}

/** How far a place is off the middle of a stretch of a way; from where a bridge is to carry it nothing is laid, and that is infinitely far. */
double laidOff(const Part& p, double x, double z) {
  const Along a = alongLine(p.line, x, z);
  const int i = p.first + a.at;
  return p.laid->gaps && some(*p.laid->gaps, [&](const std::array<int, 2>& g) { return i >= g[0] && i < g[1]; }) ? INF : a.far;
}
/** What a work lays on the ground, -1 for nothing; and whether feet and wheels wear its edge away. */
struct Lays { int id = -1; bool worn = false; };
const Lays& laysOf(const Laid& laid) {
  return laid.side.keep<Lays>([&] {
    Opt<Str> s;
    if (const auto* w = laid.work.as<work::Way>()) s = w->surface;
    else if (const auto* w = laid.work.as<work::Channel>()) s = orElse(w->surface, "mud");
    else if (const auto* w = laid.work.as<work::Lay>()) s = w->surface;
    else if (const auto* w = laid.work.as<work::Pool>()) s = orElse(w->wall, "mud");
    return s ? Lays{at(*s), includes({"track", "dirt", "redearth", "mud", "gravel", "sand", "peat"}, *s)} : Lays{};
  });
}
void done(Table& t, const Land& land, double x, double z, double wide) {
  const List<const Part*>& list = partsAt(land, x, z);
  for (std::size_t i = 0; i < list.size(); i++) {
    const Part& p = *list[i];
    const Laid& laid = *p.laid;
    const Lays& lays = laysOf(laid);
    const Rect& b = p.box;
    const double r = wide / 2;
    const auto* way = laid.work.as<work::Way>();
    const auto* channel = laid.work.as<work::Channel>();
    if (way || channel) {
      double far = laidOff(p, x, z);
      for (; i + 1 < list.size() && list[i + 1]->laid == p.laid; i++) far = min(far, laidOff(*list[i + 1], x, z));
      if (way) {
        double rag = 0;
        if (lays.worn && far < way->width && wide < 3) { const Lie& l = lieOf(land); rag = l.c(x / 1.7, z / 1.7) * 0.5 + l.b(x / 6, z / 6) * 0.5; }
        t.over(lays.id, covered(far + rag, way->width, wide));
      } else t.over(lays.id, covered(far, channel->width + channel->sides, wide));
      continue;
    }
    if (x < b[0] - r || x > b[2] + r || z < b[1] - r || z > b[3] + r) continue;
    if (const auto* w = laid.work.as<work::Lay>()) {
      const double off = offMPoly(w->outline, x, z), edge = orElse(w->edge, 0);
      t.over(lays.id, edge != 0 ? smooth(r, -max(r, edge), off) : clamp(0.5 - off / max(wide, 0.1)));
    } else if (const auto* w = laid.work.as<work::Pool>()) t.over(lays.id, clamp(0.5 - offRing(w->outline, x, z) / max(wide, 0.1)));
  }
}
}  // namespace

Cover coverAt(const Land& land, double x, double z, const CoverOptions& o) {
  Table t;
  wild(t, land, x, z, o.wide, o.y);
  done(t, land, x, z, o.wide);
  if (o.now && o.now->lying.snow > 0) {
    // (thin snow lies in patches, and what is under it shows through)
    const double deep = sky::snowAt(land, x, z, *o.now) * (land.model->waters.of == "lava" ? cool(land, x, z, o.y) : 1);
    if (deep > 0) t.over(ids().snow, smooth(0.005, 0.1, deep * (1 + lieOf(land).b(x / 9.7, z / 9.7) * 0.9)));
  }
  return t.done();
}
Cover wildCover(const Land& land, double x, double z, double wide) {
  Table t;
  wild(t, land, x, z, wide);
  return t.done();
}

}  // namespace env::land
