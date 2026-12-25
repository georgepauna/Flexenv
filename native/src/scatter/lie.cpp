#include "lie.h"

namespace env::scatter {
namespace {
using catalogue::Biome;
using catalogue::biomeOf;

/** Metres of height that have the same banks. */
constexpr double BAND = 25;
/** A river's banks are of the country that weather would make there without it: rushes and a rowan on a moor, figs on a savanna. */
Bytes banked(const Land& land) {
  const Model& model = *land.model;
  const Bytes& kind = land.kind.list();
  const Floats& height = land.height.list();
  const int nx = land.nx, N = static_cast<int>(kind.size());
  const double cell = land.cell;
  const auto at = [&](std::string_view id) { return findIndex(model.kinds, [&](const Kind& k) { return k.biome == id && (!k.zone || k.zone->empty()); }); };
  const int any = at("riparian");
  if (any < 0) return kind;
  List<const Biome*> wild;
  for (const Kind& k : model.kinds) if (!k.zone || k.zone->empty()) if (const Biome& b = biomeOf(k.biome); b.only != "made") wild.push_back(&b);
  std::unordered_map<int, int> bands;
  Bytes out = kind;
  for (int i = 0; i < N; i++) {
    if (kind[i] != any) continue;
    const int band = max(0, static_cast<int>(round(height[i] / BAND)));
    auto own = bands.find(band);
    if (own == bands.end()) {
      const int its = at(catalogue::bankOf(wild, model.climate.warmth, model.climate.rain, band * BAND));
      own = bands.emplace(band, its < 0 ? any : its).first;
    }
    out[i] = static_cast<uint8_t>(own->second);
  }
  // The roots of its trees find the river's water a good way out from it where the country is dry, less far where the ground climbs: from bank to
  // bank of the raster and back, each point with the nearest that is one.
  Ints from(N, -1);
  Floats far(N, 1e9);
  const auto n = noise2(hash(model.seed, "lie/banks"));
  const Bytes over = map(model.kinds, [](const Kind& k) -> uint8_t { return (!k.zone || k.zone->empty()) && biomeOf(k.biome).only != "made"; });
  for (int k = 0; k < N; k++) if (kind[k] == any) from[k] = k, far[k] = 0;
  const auto ask = [&](int k, int q, double step) {
    if (from[q] < 0) return;
    const double d = far[q] + step * cell;
    if (d < far[k]) far[k] = d, from[k] = from[q];
  };
  for (int k = 0; k < N; k++) {
    const int i = k % nx;
    if (i > 0) ask(k, k - 1, 1);
    if (k >= nx) {
      ask(k, k - nx, 1);
      if (i > 0) ask(k, k - nx - 1, 1.414);
      if (i < nx - 1) ask(k, k - nx + 1, 1.414);
    }
  }
  for (int k = N - 1; k >= 0; k--) {
    const int i = k % nx;
    if (i < nx - 1) ask(k, k + 1, 1);
    if (k + nx < N) {
      ask(k, k + nx, 1);
      if (i > 0) ask(k, k + nx - 1, 1.414);
      if (i < nx - 1) ask(k, k + nx + 1, 1.414);
    }
    if (far[k] < 26 && over[kind[k]] && far[k] + 1.2 * max(0, height[k] - height[from[k]]) < (out[from[k]] == any ? 8 : 17) + 14 * n((i * cell) / 60, ((k / nx) * cell) / 60)) out[k] = out[from[k]];
  }
  return out;
}
bool isBank(const Str& id) {
  static const List<Str> BANKS = [] { List<Str> all{"riparian"}; for (const Biome& b : catalogue::BIOMES()) if (b.bank) all.push_back(*b.bank); return all; }();
  return includes(BANKS, id);
}
Country country(const Land& land, const Kind& kind, int at) {
  const Climate& c = land.model->climate;
  const Zone* zone = kind.zone ? find(land.model->zones, [&](const Zone& z) { return z.id == *kind.zone; }) : nullptr;
  const Biome& biome = biomeOf(kind.biome);
  const double warmth = c.warmth + (zone ? orElse(zone->warmth, 0) : 0), close = clamp(kind.stand.close), gather = orElse(biome.gather, 0.9);
  // trees stop where the middle of summer is too cool for them; where that is so at the foot of the place, somebody asked for them all the same
  const double line = ((warmth + c.swing - 7 - 0.25 * min(12, c.swing)) / 6.5) * 1000;
  const bool made = biome.only == "made";
  // (what stands by water drinks from the ground, however little rain falls)
  const double fed = made && isBank(biome.id) ? 0.45 : 0;
  return {.at = at, .kind = kind, .biome = biome, .warmth = warmth, .rain = max(clamp(c.rain + (zone ? orElse(zone->rain, 0) : 0)), made ? biome.damp : 0), .fed = fed, .line = line < max(0, land.low) + 40 ? INF : line, .groves = close * gather, .lone = close * (1 - gather), .side = {}};
}

struct Scratch { Ints up; Bytes lo, hi; };
Making<Lie> work(const Land& of) {
  Making<Lie> m;
  m.made = std::make_shared<Lie>();
  Lie& l = *m.made;
  l.land = of, l.land.height = of.height.unowned(), l.land.laid = {};
  const auto s = std::make_shared<Scratch>();
  m.pieces.push_back([&l, s] {
    const Land& land = l.land;
    const int nx = land.nx, nz = land.nz, N = nx * nz;
    const double cell = land.cell;
    const Floats& h = land.height.list();
    l.slope.resize(N), s->up.resize(N);
    for (int k = 0; k < N; k++) {
      const int i = k % nx, j = (k - i) / nx, w = i > 0 ? k - 1 : k, e = i < nx - 1 ? k + 1 : k, n = j > 0 ? k - nx : k, t = j < nz - 1 ? k + nx : k;
      const double dx = (h[e] - h[w]) / ((e - w) * cell), dz = (h[t] - h[n]) / (((t - n) / nx) * cell);
      l.slope[k] = sqrt(dx * dx + dz * dz);
      // (the way up: along the steeper axis, or across where both rise alike)
      const int x = abs(dx) * 2 > abs(dz) ? (dx > 0 ? e : w) - k : 0, z = abs(dz) * 2 > abs(dx) ? (dz > 0 ? t : n) - k : 0;
      s->up[k] = k + x + z;
    }
    return Then::NEXT;
  });
  m.pieces.push_back([&l, s] {
    // what stands steeper than loose rock can lie sheds on what is under it, less and less as far as sixty metres down
    const Ints& up = s->up;
    const Floats& slope = l.slope;
    const int N = l.land.nx * l.land.nz, steps = static_cast<int>(clamp(round(64 / l.land.cell), 2, 14));
    const double coarse = 1 - 0.3 * smooth(3, 16, l.land.cell);
    l.fallen.resize(N);
    for (int k = 0; k < N; k++) {
      if (slope[k] < 0.12 || slope[k] > 1.1) continue;
      double most = 0;
      int at = k;
      for (int q = 1; q <= steps && up[at] != at; q++) {
        at = up[at];
        if (slope[at] > 0.8 * coarse) most = max(most, smooth(0.8 * coarse, 1.25 * coarse, slope[at]) * (1.1 - double(q) / steps));
      }
      l.fallen[k] = toByte(clamp(most) * 255);
    }
    return Then::NEXT;
  });
  m.pieces.push_back([&l] { l.kind = banked(l.land); return Then::NEXT; });
  m.pieces.push_back([&l, s] {
    const int nx = l.land.nx, N = nx * l.land.nz;
    s->lo.resize(N), s->hi.resize(N);
    for (int k = 0; k < N; k++) {
      const int i = k % nx;
      int a = 255, b = 0;
      for (int q = max(0, i - 2); q <= min(nx - 1, i + 2); q++) a = min(a, int(l.kind[k - i + q])), b = max(b, int(l.kind[k - i + q]));
      s->lo[k] = static_cast<uint8_t>(a), s->hi[k] = static_cast<uint8_t>(b);
    }
    return Then::NEXT;
  });
  m.pieces.push_back([&l, s] {
    const int nx = l.land.nx, nz = l.land.nz, N = nx * nz;
    l.edge.resize(N), l.near.resize(N);
    for (int k = 0; k < N; k++) {
      const int i = k % nx, j = (k - i) / nx;
      int a = 255, b = 0;
      for (int q = max(0, j - 2); q <= min(nz - 1, j + 2); q++) a = min(a, int(s->lo[q * nx + i])), b = max(b, int(s->hi[q * nx + i]));
      l.edge[k] = a == b ? 0 : 1;
      // (and a square on: the ground between the points goes under the water of points that far off)
      if (l.land.body[k] != NONE) for (int q = max(-2, -j); q <= 1 && j + q < nz; q++) for (int p = max(-2, -i); p <= 1 && i + p < nx; p++) l.near[k + q * nx + p] = 1;
    }
    return Then::NEXT;
  });
  m.pieces.push_back([&l] {
    const Land& land = l.land;
    const int nx = land.nx, nz = land.nz;
    const double cell = land.cell, hx = land.model->size[0] / 2, hz = land.model->size[1] / 2;
    for (const River& r : land.rivers) for (std::size_t q = 0; q < r.line.size(); q++) {
      const double reach = r.width[q] / 2 + r.bank[q] + cell * 2, x = r.line[q][0], z = r.line[q][1];
      const int from = static_cast<int>(clamp(floor((x + hx - reach) / cell), 0, nx - 1)), to = static_cast<int>(clamp(floor((x + hx + reach) / cell) + 1, 0, nx));
      for (int j = static_cast<int>(max(0, floor((z + hz - reach) / cell))); j <= min(nz - 1, (z + hz + reach) / cell); j++) for (int i = from; i < to; i++) l.near[j * nx + i] = 1;
    }
    Countries all = countriesOf(land);
    l.countries = std::move(all.countries), l.sea = std::move(all.sea);
    l.icy = some(land.ice, [](double v) { return v > 0.3; });
    const auto seed = [&](const char* name) { return noise2(hash(land.model->seed, Str("lie/") + name)); };
    l.wide = seed("woods"), l.groves = seed("groves"), l.a = seed("a"), l.b = seed("b"), l.c = seed("c"), l.du = seed("du"), l.dv = seed("dv");
    return Then::ON;
  });
  return m;
}
}  // namespace

const Slow<Lie> lying{[](const Land&) { return 5; }, work, [](const Lie&, const Land&) { return true; }};
const Lie& lieOf(const Land& land) { return lying.of(land); }

double rank(double z) {
  static const Doubles BELL = [] { Doubles b(257); for (int i = 0; i < 257; i++) b[i] = 1 / (1 + exp(-1.702 * (i / 32.0 - 4))); return b; }();
  const double t = clamp((z + 4) * 32, 0, 255.999);
  const int i = static_cast<int>(t);
  return BELL[i] + (BELL[i + 1] - BELL[i]) * (t - i);
}
Countries countriesOf(const Land& land) {
  const Model& model = *land.model;
  Countries all;
  for (std::size_t i = 0; i < model.kinds.size(); i++) all.countries.push_back(country(land, model.kinds[i], static_cast<int>(i)));
  const double warmth = model.climate.warmth;
  const Str bed = warmth > 20 ? "reef" : warmth < -5 ? "icesea" : "seafloor";
  // (a model that says what its sea has is taken at its word)
  const Country* sea = find(all.countries, [&](const Country& c) { return c.biome.id == bed; });
  all.sea = sea ? *sea : country(land, {.biome = bed, .stand = biomeOf(bed).stand, .stone = model.kinds.empty() ? "granite" : model.kinds[0].stone, .zone = {}}, -1);
  return all;
}

Mix countriesAt(const Lie& l, double x, double z) {
  const Land& land = l.land;
  const int nx = land.nx, nz = land.nz;
  const double cell = land.cell;
  double u = (x + land.model->size[0] / 2) / cell, v = (z + land.model->size[1] / 2) / cell;
  const int at = static_cast<int>(clamp(round(v), 0, nz - 1)) * nx + static_cast<int>(clamp(round(u), 0, nx - 1));
  Mix mix;
  if (!l.edge[at]) {
    mix.n = 1, mix.at[0] = l.kind[at], mix.share[0] = 1;
    return mix;
  }
  const double s = max(cell * 2.2, 9);
  u += l.du(x / s, z / s) * 1.5 + l.du(x / 3.7, z / 3.7) * (1.6 / cell), v += l.dv(x / s, z / s) * 1.5 + l.dv(x / 3.7, z / 3.7) * (1.6 / cell);
  const int i = static_cast<int>(clamp(floor(u), 0, nx - 2)), j = static_cast<int>(clamp(floor(v), 0, nz - 2));
  const double p = clamp(u - i), q = clamp(v - j);
  double total = 0;
  for (int c = 0; c < 4; c++) {
    const int k = l.kind[(j + (c >> 1)) * nx + i + (c & 1)];
    const double w = (c & 1 ? p : 1 - p) * (c >> 1 ? q : 1 - q);
    int m = 0;
    while (m < mix.n && mix.at[m] != k) m++;
    if (m == mix.n) mix.at[m] = k, mix.share[m] = 0, mix.n++;
    mix.share[m] += w;
  }
  for (int m = 0; m < mix.n; m++) mix.share[m] = mix.share[m] * mix.share[m] * mix.share[m], total += mix.share[m];
  for (int m = 0; m < mix.n; m++) mix.share[m] /= total;
  return mix;
}
const Country& countryAt(const Lie& l, double x, double z, double roll) {
  const Mix m = countriesAt(l, x, z);
  int i = 0;
  double r = roll;
  while (i < m.n - 1 && (r -= m.share[i]) > 0) i++;
  return l.countries[m.at[i]];
}
double groveAt(const Lie& l, double x, double z) { return rank((l.wide(x / 170, z / 170) * 0.8 + l.groves(x / 46, z / 46) * 0.5) / (WIDTH * 0.943)); }
double heightLeaves(const Lie& l, const Country& c, double x, double z, double y) {
  if (c.line == INF) return 1;
  return smooth(45, -70, y - c.line - l.groves(x / 90 + 40, z / 90) * 110);
}

}  // namespace env::scatter
