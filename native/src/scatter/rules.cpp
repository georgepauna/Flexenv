#include "rules.h"
#include "../fields/index.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../rocks/index.h"
#include "../surface/ids.h"

namespace env::scatter {
using fields::isKept;
using flora::plantOf;
using flora::speciesOf;
using land::bodyAt;
using land::riversAt;
using land::wildAt;
using land::wildCover;
using rocks::rockForm;
using rocks::rockOf;
using rocks::ROCKS;
namespace {
bool isWhite(std::string_view surface) { return surface == "snow" || surface == "firn"; }
List<Growing> growers(const Shares& list) {
  return map(list, [](const auto& e) {
    Growing g;
    g.id = e.first, g.share = e.second, g.species = &speciesOf(g.id), g.habit = &habitOf(g.id), g.off = (hash(1, g.id) % 997) * 3.17, g.lives.fill(NaN);
    return g;
  });
}
/** How still the water is at a place, 1 in a lake or a slow river to 0 in a quick one. */
double stillAt(const Land& land, double x, double z) {
  double v = 0;
  for (const auto& r : riversAt(land, x, z)) v = max(v, r.speed);
  return smooth(1.4, 0.5, v);
}
/** A swell of noise as how much of something is there: mostly little, here and there much, 1 in the mean. */
double patchy(const Lie& l, double x, double z, double size) {
  const double u = rank(l.groves(x / size, z / size) / WIDTH);
  return 0.1 + 3.6 * u * u * u;
}
/**
 * How stones lie: in fields with clear ground between, dense in their midst; on a slope in streaks down it, as they came. As
 * how much of what there is lies here, 1 in the mean of all places.
 */
double field(const Lie& l, double x, double z, double slope) {
  const double u = smooth(0.6, 0.92, rank(l.groves(x / 72 + 210, z / 72) / WIDTH)), fine = smooth(0.25, 0.8, rank(l.b(x / 15, z / 15 - 70) / WIDTH));
  const double lies = 0.06 + 8 * u * fine;
  if (slope < 0.22) return lies;
  // (the same noise read at three places up the slope is long the way it falls)
  const Land& land = l.land;
  const double e = 6, gx = heightOf(land, x + e, z) - heightOf(land, x - e, z), gz = heightOf(land, x, z + e) - heightOf(land, x, z - e), k = 13 / sqrt(gx * gx + gz * gz + 1e-9);
  double n = 0;
  for (int q = 0; q < 3; q++) n += l.b((x + gx * k * q) / 9 + 40, (z + gz * k * q) / 9);
  return lerp(lies, 0.08 + 5 * smooth(0.62, 0.95, rank(n / (WIDTH * 1.9))), smooth(0.22, 0.4, slope));
}
/** Where rock crops out of a slope: along its beds where the stone lies in beds, else in knots. 1 in the mean. */
double crops(const Lie& l, const Country& c, double x, double z, double y) {
  if (includes({"sandstone", "limestone", "redrock", "slate", "chalk"}, c.kind.stone)) {
    const double t = y / 17 + l.a(x / 60, z / 60) * 1.6, f = abs(t - floor(t) - 0.5) * 2;
    return 3.4 * smooth(0.62, 0.86, f) * smooth(0.3, 0.6, rank(l.groves(x / 50 - 90, z / 50) / WIDTH)) + 0.1;
  }
  return 4 * smooth(0.6, 0.9, rank(l.groves(x / 46 - 90, z / 46) / WIDTH)) + 0.1;
}
/** The rise in a metre of ground so many degrees steep. */
const std::array<double, 90>& STEEP() {
  static const std::array<double, 90> all = [] {
    std::array<double, 90> out;
    for (int a = 0; a < 90; a++) {
      // (by halves from what is known exactly: the tangent of a small angle, then twice over)
      const double t = (a * PI) / 180 / 16;
      double v = t + (t * t * t) / 3;
      for (int i = 0; i < 4; i++) v = v >= 1 ? 1e9 : (2 * v) / (1 - v * v);
      out[a] = v < 0 ? 1e9 : v;
    }
    return out;
  }();
  return all;
}
/** What grows of a list at a place, by share, by how well it lives there, by its own patches: the one drawn, or none. `left` is what the height leaves of trees there, and `stand` how thickly they stand beside the rest of the country. */
const Growing* choose(const Lie& l, const Country& c, const List<Growing>& list, double x, double z, double y, double over, double shade, double roll, double left = 1, double stand = 1) {
  const Land& land = l.land;
  const auto& steep = STEEP();
  const int band = toInt(clamp(floor((y - land.low) / 64), 0, 200)), n = static_cast<int>(list.size());
  const double damp = max(c.fed, read8(land, land.damp, x, z) / 255), slope = read(land, l.slope, x, z) * (c.fed ? 0.4 : 1);
  std::array<double, 32> few;
  List<double> many;
  if (n > static_cast<int>(few.size())) many.resize(n);
  double* const weight = many.empty() ? few.data() : many.data();
  double total = 0, lost = 0, still = -1;
  for (int i = 0; i < n; i++) {
    const Growing& g = list[i];
    const Species& s = *g.species;
    const Habit& h = *g.habit;
    weight[i] = 0;
    // (what keeps to the water leaves its place empty where there is none: a marsh away from its pools is no heap of logs)
    if (h.brink && (over == INF ? damp < 0.75 : over < (*h.brink)[0] || over > (*h.brink)[1] + 0.4)) {
      lost += g.share * 0.3;
      continue;
    }
    if (!h.brink && (s.under ? -over < (*s.under)[0] || -over > (*s.under)[1] : over < 0.25)) continue;
    double& own = g.lives[band];
    if (own != own) own = fits(s.warmth, c.warmth - LAPSE * (land.low + band * 64 + 32), 5) * fits(s.rain, c.rain, 0.25);
    // (a plant of a country's own list always stands some chance, or a list of strangers would leave it bare)
    const double lives = max(0.015, own * fits(s.damp, damp, 0.4)), light = h.shade > 0 ? lerp(1, shade, h.shade) : lerp(1, 1 - shade, -h.shade);
    if (slope > steep[toInt(min(89, round(s.steep)))]) continue;
    // (what stands in the water itself keeps to where it is still)
    double quiet = 1;
    if (h.brink && (*h.brink)[0] < -0.3 && over < 0.5) quiet = still < 0 ? (still = stillAt(land, x, z)) : still, lost += g.share * (1 - quiet);
    // (reeds go no higher up a hill than trees do: in the mires over them there is sedge)
    if (h.brink && (*h.brink)[0] < -0.3) quiet *= left;
    if (h.wood) quiet *= left * stand, lost += g.share * (1 - left * stand);
    total += weight[i] = quiet * g.share * lives * lives * max(light, 0.02) * (h.drift ? patchy(l, x + g.off, z - g.off, h.drift * 1.6) : 1);
  }
  if (total <= 0) return nullptr;
  double r = roll * (total + lost);
  int i = 0;
  if (r > total) return nullptr;
  while (i < n - 1 && (r -= weight[i]) > 0) i++;
  return weight[i] > 0 ? &list[i] : nullptr;
}

/** What a thing covers of the ground at scale 1, in its own frame, and how far from its middle that goes. */
struct Print { List<Ring> rings; double wide = 0; };
const Print& printOf(const Str& kind, int variant, const List<Solid>& solids) {
  static Once<std::pair<Str, int>, Print> kept;
  return kept.of({kind, variant}, [&] {
    Print p;
    for (const Solid& s : solids) {
      // (what stands clear of the ground covers none: a trunk may stand under an arch)
      if (const auto* f = s.as<PrismSolid>()) {
        if (f->y - f->thick < 0.8) p.rings.push_back(f->outline[0][0]);
        continue;
      }
      const auto* b = s.as<BoxSolid>();
      const auto* y = s.as<CylinderSolid>();
      const P3& at = b ? b->at : y->at;
      if (!(at[1] < 0.8)) continue;
      const double a = b ? b->yaw : 0, hx = b ? b->size[0] / 2 : y->radius, hz = b ? b->size[2] / 2 : y->radius, c = cos(a), n = sin(a);
      p.rings.push_back(map(Ring{{-hx, -hz}, {hx, -hz}, {hx, hz}, {-hx, hz}}, [&](const V2& q) { return V2{at[0] + q[0] * c + q[1] * n, at[2] - q[0] * n + q[1] * c}; }));
    }
    for (const Ring& r : p.rings) for (const V2& q : r) p.wide = max(p.wide, len(q[0], q[1]));
    return p;
  });
}
const Print& printOfRock(const Str& form, int variant) { return printOf(form, variant, rockOf(form, variant).solids); }
/** How far a place `(dx, dz)` from the middle of a thing is from what it covers as it lies, metres; below 0 inside. */
double offPrint(const Print& p, double dx, double dz, double turn, double scale) {
  const double c = cos(turn) / scale, n = sin(turn) / scale, u = dx * c - dz * n, v = dx * n + dz * c;
  double m = INF;
  for (const Ring& r : p.rings) m = min(m, offRing(r, u, v));
  return m * scale;
}
/** What a tree stands on, as rounds of the ground in its own frame at scale 1, each its middle and its half width: its trunk, and whatever else of it comes down beside that, stems, stilts, buttresses, hanging roots. */
struct Feet { List<P3> rounds; double wide = 0; };
const Feet& feetOf(const Str& kind, int variant) {
  static Once<std::pair<Str, int>, Feet> kept;
  return kept.of({kind, variant}, [&] {
    const Plant& plant = plantOf(kind, variant);
    const double trunk = plant.trunk;
    Feet f;
    f.rounds.push_back({0, 0, trunk});
    for (const Solid& s : plant.solids) {
      const auto* b = s.as<BoxSolid>();
      const auto* y = s.as<CylinderSolid>();
      if (!b && !y) continue;
      const P3& at = b ? b->at : y->at;
      if (at[1] >= 0.8) continue;
      // (a buttress as many rounds as it is times as long as thick)
      const double r = y ? y->radius : min(b->size[0], b->size[2]) / 2, long_ = y ? 0 : abs(b->size[0] - b->size[2]), n = ceil(long_ / max(0.1, r * 2)), a = y ? 0 : b->size[0] > b->size[2] ? b->yaw : b->yaw - TAU / 4;
      for (int i = 0; i <= n; i++) {
        const double t = n ? (i / n - 0.5) * long_ : 0, u = at[0] + cos(a) * t, v = at[2] - sin(a) * t;
        if (len(u, v) + r > trunk * 1.05) f.rounds.push_back({u, v, r});
      }
    }
    for (const P3& q : f.rounds) f.wide = max(f.wide, len(q[0], q[1]) + q[2]);
    return f;
  });
}
/** Whether any of a tree's feet is where `f` says, of a round of the ground, that it may not be. */
template <class F> bool treads(const Str& kind, int variant, double x, double z, double turn, double scale, F&& f) {
  const double c = cos(turn) * scale, s = sin(turn) * scale;
  return some(feetOf(kind, variant).rounds, [&](const P3& q) { return f(x + q[0] * c + q[1] * s, z - q[0] * s + q[1] * c, q[2] * scale); });
}

/** The most room a tower in the sea keeps about itself, metres: the sea goes in between two of them. */
constexpr double APART = 14;
/** How large the greatest of a form is made, beside its size. */
constexpr double LARGEST = 1.2;
/** A berg is wider under the water than over it, and keeps room for the longest way across it: floes may lie close, and one a little over another. */
bool isBerg(const Bed& b) { return b.on == "afloat" && b.lone; }
/** The room a great rock keeps about itself, from half of what it is across. */
double roomFor(double half, double scale) { return half * scale * 0.9 + 0.5; }
/** The most room any of these rocks keeps about itself, and how far from its foot one goes as it lies, metres: from the numbers of their forms, and no larger than they need be, for all that is sown asks so far round it. */
struct Greatest { double room = 0, reach = 0; };
Greatest greatest(const List<const Sown*>& lists) {
  Greatest m;
  for (const Sown* l : lists) for (const Loose& r : l->great) {
    const auto& size = rockForm(r.id).size;
    const double x = size[0][1], y = size[1][1], z = size[2][1];
    m.room = max(m.room, r.bed->on == "sea" ? APART : roomFor(isBerg(*r.bed) ? max(x, z) * 0.75 : sqrt(x * z) / 2, LARGEST)), m.reach = max(m.reach, (len(x, z) / 2 + y * (r.bed->lone ? 0.06 : 0.32)) * LARGEST);
  }
  return m;
}
/** No loose stone is laid deeper in the sea than this: nobody sees it. */
constexpr double UNSEEN = -24;
/** The room a tree takes in a shut wood: narrow crowns touch, wide ones grow through one another. */
double roomIn(double crown) { return min(crown * 0.8, 1.2 + crown * 0.36); }

/** Whether snow or ice lies there the year round. */
bool snowed(const Lie& l, const Country& c, double x, double z) {
  if (l.icy && read(l.land, l.land.ice, x, z) > 0.3) return true;
  if (c.warmth - LAPSE * l.land.high > -3) return false;
  if (c.warmth - LAPSE * heightOf(l.land, x, z) > -3) return false;
  double s = 0;
  const land::Cover cover = wildCover(l.land, x, z, 1);
  for (int q = 0; q < cover.size(); q++) if (isWhite(surface::SURFACE_IDS()[cover.ids[q]])) s += cover.shares[q];
  return s > 0.6;
}
/** How much of what lies on the rock shows where so much sand or earth lies over it. */
double buried(const Lie& l, double x, double z) { return smooth(2.6, 1.1, read(l.land, l.land.soil, x, z)); }
/** The form of loose rock in a cell, by share, or none: `p` is how likely one lies there of itself and `fell` how likely one came down there. On snow no stone lies of itself, and only stone comes down. */
const Loose* pick(const List<Loose>& list, bool white, double p, double fell, double u, double roll) {
  const bool own = u < p;
  if (!own && u > p + fell) return nullptr;
  const auto may = [&](const Loose& q) { return !white || q.cold == own; };
  double total = 0;
  for (const Loose& q : list) if (may(q)) total += q.share;
  double r = roll * total;
  for (const Loose& q : list) if (may(q) && (r -= q.share) <= 0) return &q;
  return nullptr;
}
constexpr double WAYS[8][2] = {{1, 0}, {0.7071, 0.7071}, {0, 1}, {-0.7071, 0.7071}, {-1, 0}, {-0.7071, -0.7071}, {0, -1}, {0.7071, -0.7071}};
/** Whether a place is the top of a hill: lower ground a little way off on every side. */
bool isTop(const Lie& l, double x, double z) {
  const double y = heightOf(l.land, x, z);
  for (const auto& w : WAYS) if (heightOf(l.land, x + w[0] * 70, z + w[1] * 70) > y - 4) return false;
  return true;
}
/** Whether waves come in from far off: over a quarter of all that lies round a place there is nothing but sea for four hundred metres. In the arm of a fjord there is not. */
bool isOpenSea(const Lie& l, double x, double z) {
  int run = 0;
  for (int q = 0; q < 10; q++) {
    const double a = WAYS[q & 7][0], b = WAYS[q & 7][1];
    double r = 80;
    while (r <= 400 && bodyAt(l.land, x + a * r, z + b * r) == SEA && heightOf(l.land, x + a * r, z + b * r) < 0) r += 80;
    run = r > 400 ? run + 1 : 0;
    if (run == 3) return true;
  }
  return false;
}
/** Whether a face of rock that stands above a height is near: so far off, or twice that. */
bool offCliff(const Lie& l, double x, double z, double y, double far) {
  for (int q = 0; q < 16; q++) {
    const double r = q < 8 ? far : far * 2, a = WAYS[q & 7][0] * r + x, b = WAYS[q & 7][1] * r + z;
    if (read(l.land, l.slope, a, b) > 0.9 && heightOf(l.land, a, b) > y) return true;
  }
  return false;
}

/** What the rules of one land go by, and the questions they share. */
struct Sowing {
  Rules& r;
  const Lie& l;
  const Land& land;
  double hx, hz;
  Greatest most;
  uint32_t lies, falls, stood;
  /** The widest crown any tree here has, the room a tree and what grows under it take at the most. */
  double spread = 0, mostTree = 0, mostUnder = 0;

  /** Throws a thing somewhere in its cell. */
  bool thrown(uint32_t h, int i, int j, int n, Seed& s) const {
    const double c = double(PLOT) / n;
    s.x = fround((i + 0.06 + 0.88 * roll2(h, i, j)) * c), s.z = fround((j + 0.06 + 0.88 * roll2(h + 1, i, j)) * c);
    return !(s.x < -hx || s.z < -hz || s.x > hx || s.z > hz);
  }
  static double sizeOf(const Str& id, int v) { const P3& s = rockOf(id, v).size; return sqrt(s[0] * s[2]) / 2; }
  const Country& countryOf(double x, double z, double over, double roll) const { return over < -1.3 && bodyAt(land, x, z) == SEA ? l.sea : countryAt(l, x, z, roll); }
  /** The turn of what is in a cell of a layer that is set down with that seed, `n` cells along a plot. */
  static double turnIn(uint32_t set, int n, int i, int j) {
    const int px = toInt(floor(double(i) / n)), pz = toInt(floor(double(j) / n));
    return turnOf(set, px, pz, (j - pz * n) * n + i - px * n);
  }
  /** Whether a foot so wide comes into a rock, as it lies there and not as wide as it is in the mean. */
  bool inRock(double x, double z, double foot) const {
    const auto by = [&](Sower& sower, bool great) {
      return sower.some(x, z, foot + (great ? most.reach : 5), [&](int px, int pz, int q, double rx, double rz, const Str& kind, int variant, double scale) {
        const Rock& rock = rockOf(kind, variant);
        const Print& p = printOf(kind, variant, rock.solids);
        const double tall = (rock.size[1] * scale) / 2;
        if (len(rx - x, rz - z) > p.wide * scale + foot + tall) return false;
        // (what lies with a slope leans out over it, by its middle)
        const double e = max(0.6, p.wide * scale * 0.6), much = bedOf(kind).lone ? 0.12 : 0.8, lx = ((heightOf(land, rx - e, rz) - heightOf(land, rx + e, rz)) / (2 * e)) * much, lz = ((heightOf(land, rx, rz - e) - heightOf(land, rx, rz + e)) / (2 * e)) * much, s = len(lx, 1, lz);
        return offPrint(p, x - rx - (lx / s) * tall, z - rz - (lz / s) * tall, turnOf(lies, px, pz, great ? q : CELLS::great * CELLS::great + q), scale) < foot;
      });
    };
    return by(r.great, true) || by(r.blocks, false);
  }

  bool great(uint32_t sg, int i, int j, Seed& s) const {
    if (!thrown(sg, i, j, CELLS::great, s)) return false;
    const double x = s.x, z = s.z, over = overWater(l, x, z);
    const Country& c = countryOf(x, z, over, roll2(sg + 2, i, j));
    const Sown& sown = listsOf(c);
    const List<Loose>& list = sown.great;
    const double share = c.kind.stand.rocks.share;
    if (list.empty() || !share) return false;
    const double slope = read(land, l.slope, x, z), crowd = rank(l.groves(x / 75 - 50, z / 75) / WIDTH), y = heightOf(land, x, z);
    const bool water = land.model->waters.of == "water", white = sown.white;
    double all = 0, total = 0, juts = -1;
    for (const auto& [_, v] : c.kind.stand.rocks.of) all += v;
    List<double> weight(list.size());
    for (std::size_t k = 0; k < list.size(); k++) {
      const Bed& bed = *list[k].bed;
      double fit = 0;
      if (bed.on == "afloat") fit = water && over < -*bed.deep ? patchy(l, x, z, 120) * 1.4 : 0;
      else if (bed.on == "sea") fit = over < -1.5 && over > -22 && crowd > 0.68 && offCliff(l, x, z, 3, 40) && isOpenSea(l, x, z) ? 22 : 0;
      else if (over < (bed.lone ? 1.5 : 0.2)) fit = 0;
      else if (bed.on == "top") fit = slope < 0.3 && isTop(l, x, z) ? 16 : 0;
      else if (bed.lone) fit = slope < 0.7 && crowd > 0.88 ? 7 : 0;
      // (what the ice itself is made of breaks out of it anywhere on a slope; rock only where there is rock)
      else if (bed.on == "steep") fit = (smooth(0.28, 0.7, slope) * 3 + (crowd > 0.9 && !white ? 1.6 : 0)) * (juts < 0 ? (juts = crops(l, c, x, z, y)) : juts) * (white && !list[k].cold ? smooth(0.7, 1, slope) : 1);
      else fit = field(l, x, z, slope);
      total += weight[k] = list[k].share * fit;
    }
    if (roll2(sg + 3, i, j) * all > total * share * 1.3) return false;
    double left = roll2(sg + 4, i, j) * total;
    std::size_t k = 0;
    while (k + 1 < list.size() && (left -= weight[k]) > 0) k++;
    s.kind = &list[k].id, s.variant = static_cast<int>(hash2(sg + 5, i, j) % ROCK_VARIANTS), s.scale = lerp(0.7, LARGEST, roll2(sg + 6, i, j));
    s.room = roomFor(isBerg(*list[k].bed) ? printOfRock(*s.kind, s.variant).wide / 0.9 : sizeOf(*s.kind, s.variant), s.scale), s.rank = s.room;
    if (list[k].bed->on == "sea") s.room = min(APART, s.room * 1.5);
    return !isKept(land, x, z, s.room);
  }
  bool blocks(uint32_t sb, int i, int j, Seed& s) const {
    if (!thrown(sb, i, j, CELLS::blocks, s)) return false;
    const double x = s.x, z = s.z, over = overWater(l, x, z);
    const Country& c = countryOf(x, z, over, roll2(sb + 2, i, j));
    const Sown& sown = listsOf(c);
    const double share = c.kind.stand.rocks.share;
    if (sown.blocks.empty() || !share || (over < -0.9 && &c != &l.sea) || over < UNSEEN) return false;
    const double slope = read(land, l.slope, x, z), fallen = read8(land, l.fallen, x, z) / 255, u = roll2(sb + 3, i, j);
    if (u > share * 7 + 1.2 * fallen + 0.4) return false;
    // where rock came down, in the beds of quick streams, round a crag; else in fields of it here and there
    const double lie = field(l, x, z, slope), fell = smooth(0.12, 0.6, fallen) * 0.34 * (0.25 + 0.75 * lie) * smooth(1.1, 0.8, slope);
    double p = share * 0.8 * lie * smooth(1.05, 0.7, slope) * buried(l, x, z), near = 0;
    if (over < 1.2) p += share * smooth(0.05, 0.3, slope) * 1.5;
    if (!sown.great.empty() && u < p + fell + 0.38 && r.great.off(x, z, 5, 1) < 4) near = 1;
    const Loose* kind = pick(sown.blocks, sown.white, p, fell + near * 0.38, u, roll2(sb + 4, i, j));
    if (!kind || (!kind->cold && snowed(l, c, x, z) && !offCliff(l, x, z, heightOf(land, x, z) + 4, 30))) return false;
    // (the greatest roll farthest, and lie at the foot of the rest)
    const double g = roll2(sb + 6, i, j);
    s.kind = &kind->id, s.variant = static_cast<int>(hash2(sb + 5, i, j) % ROCK_VARIANTS), s.scale = (0.26 + 0.95 * g * g * g + fallen * smooth(0.75, 0.3, slope) * 0.6 * g) * (near ? 0.75 : 1);
    s.room = sizeOf(*s.kind, s.variant) * s.scale * 0.92, s.rank = s.room;
    return r.great.off(x, z, s.room, 0.9) >= s.room * 0.6 && !isKept(land, x, z, s.room);
  }
  bool trees(uint32_t st, int i, int j, Seed& s) const {
    if (!thrown(st, i, j, CELLS::trees, s)) return false;
    const double x = s.x, z = s.z;
    const Country& c = countryAt(l, x, z, roll2(st + 2, i, j));
    const List<Growing>& list = listsOf(c).trees;
    if (list.empty() || !(c.groves + c.lone > 0)) return false;
    const double shut = shutAt(c, groveAt(l, x, z)), area = (double(PLOT) / CELLS::trees) * (double(PLOT) / CELLS::trees), lone = (1 - shut) * c.lone, u = roll2(st + 3, i, j);
    // (most of open country is settled here: no crown is less than a metre and a half)
    if (u > shut + (lone * area) / 7) return false;
    const double y = heightOf(land, x, z), left = heightLeaves(l, c, x, z, y);
    if (left <= 0.02 || snowed(l, c, x, z)) return false;
    const double over = overWater(l, x, z);
    const Growing* g = choose(l, c, list, x, z, y, over, shut, roll2(st + 4, i, j));
    if (!g) return false;
    const int variant = treeVariant(hash2(st + 5, i, j), roll2(st + 9, i, j) < smooth(0.35, 0.75, shut));
    const Plant& p = g->plant(variant);
    const double soil = read(land, land.soil, x, z), a = roll2(st + 6, i, j), b = roll2(st + 7, i, j);
    // most are grown; young ones come up at the edge of a wood and in its glades, and none grows tall where earth is thin
    const bool young = a < lerp(0.3, 0.13, shut);
    const double scale = (young ? lerp(0.3, 0.68, b) : lerp(0.78, 1.16, b)) * lerp(0.84, 1.05, clamp(soil / 1.3)) * lerp(0.34, 1, left), crown = p.crown * scale;
    if (u > (shut * lerp(0.35, 1, smooth(0.05, 0.4, soil)) + (lone * area * 1.25) / (PI * crown * max(crown, 3.2))) * sqrt(left)) return false;
    s.kind = &g->id, s.variant = variant, s.scale = scale, s.room = min(mostTree, lerp(crown * 1.05, roomIn(crown), shut)), s.rank = crown + a * 0.8;
    const double foot = p.trunk * scale;
    return r.great.off(x, z, foot, 1) >= foot * 0.5 && r.blocks.off(x, z, foot + 0.2, 1) >= foot * 0.6 && !isKept(land, x, z, crown * 0.45) && !treads(g->id, variant, x, z, turnIn(stood, CELLS::trees, i, j), scale, [&](double a, double b, double by) { return inRock(a, b, by * 0.8); });
  }
  /** Whether a log as it lies would go through a trunk or a rock: they were there before it fell. */
  bool thwart(int i, int j, const Seed& s) const {
    const double x = s.x, z = s.z, scale = s.scale, turn = turnIn(falls, CELLS::under, i, j), c = cos(turn) * scale, n = sin(turn) * scale;
    const Print& p = printOf(*s.kind, s.variant, plantOf(*s.kind, s.variant).solids);
    // (no tree has a foot farther out than its boughs go)
    if (r.trees.some(x, z, p.wide * scale + spread, [&](int px, int pz, int q, double tx, double tz, const Str& of, int v, double k) {
      return len(tx - x, tz - z) < p.wide * scale + feetOf(of, v).wide * k && treads(of, v, tx, tz, turnOf(stood, px, pz, q), k, [&](double a, double b, double by) { return offPrint(p, a - x, b - z, turn, scale) < by; });
    })) return true;
    for (const Ring& ring : p.rings) for (std::size_t e = 0; e < ring.size(); e++) {
      const double u = ring[e][0], v = ring[e][1], a = ring[(e + 1) % ring.size()][0], b = ring[(e + 1) % ring.size()][1], m = max(1, ceil((len(a - u, b - v) * scale) / 0.7));
      for (int q = 0; q < m; q++) {
        const double du = u + ((a - u) * q) / m, dv = v + ((b - v) * q) / m;
        if (inRock(x + du * c + dv * n, z - du * n + dv * c, 0.05)) return true;
      }
    }
    return false;
  }
  bool under(uint32_t su, int i, int j, Seed& s) const {
    if (!thrown(su, i, j, CELLS::under, s)) return false;
    const double x = s.x, z = s.z, over = overWater(l, x, z);
    const Country& c = countryOf(x, z, over, roll2(su + 2, i, j));
    const List<Growing>& list = listsOf(c).under;
    const double thick = c.kind.stand.thick;
    if (list.empty() || !thick) return false;
    const double shut = shutAt(c, groveAt(l, x, z)), y = heightOf(land, x, z);
    const Growing* g = choose(l, c, list, x, z, y, over, max(shut, c.lone), roll2(su + 3, i, j), heightLeaves(l, c, x, z, y), clamp((shut + (1 - shut) * c.lone) / max(1e-6, c.groves + c.lone)));
    if (!g || snowed(l, c, x, z)) return false;
    const Habit& h = *g->habit;
    const bool bush = g->species->layer == "under";
    const int variant = static_cast<int>(hash2(su + 4, i, j) % VARIANTS);
    const double b = roll2(su + 5, i, j), scale = lerp(0.68, 1.25, b) * orElse(h.mat, 1) * (c.line == INF || !bush ? 1 : lerp(0.6, 1, smooth(260, -40, y - c.line))), crown = max(0.12, g->plant(variant).crown * scale), cell = double(PLOT) / CELLS::under;
    // in clumps, and the clumps in patches, unless it covers everything; thickest at the edge of a wood and in its glades; where feet are wet, a belt along the water
    const double light = h.shade > 0 ? lerp(1, shut, h.shade) : lerp(1, 1 - shut, -h.shade), edge = 1 + 1.1 * 4 * shut * (1 - shut), belt = h.brink && over != INF ? 2.6 : 1;
    const double want = thick * light * edge * belt * (h.drift ? lerp(patchy(l, x - 90, z + 40, 38) * (0.35 + 0.65 * patchy(l, x + 60, z - 130, 11)), 1, thick) : 1), soil = read(land, land.soil, x, z);
    if (roll2(su + 6, i, j) > ((want * cell * cell * 1.2) / (PI * crown * crown)) * (over < 0 || !bush ? 1 : lerp(0.3, 1, smooth(0.05, 0.35, soil)))) return false;
    s.kind = &g->id, s.variant = variant, s.scale = scale, s.room = min(mostUnder, crown * h.tight), s.rank = s.room;
    const double foot = min(0.7, crown * 0.4);
    return r.great.off(x, z, foot, 1) >= foot * 0.3 && r.blocks.off(x, z, foot, 1) >= 0 && r.trees.off(x, z, 0.45 + foot, 0) >= 0.45 + foot && !isKept(land, x, z, crown * 0.7) && (h.lies ? !thwart(i, j, s) : !inRock(x, z, min(0.12, foot * 0.3)));
  }
  bool stones(uint32_t ss, int i, int j, Seed& s) const {
    if (!thrown(ss, i, j, CELLS::stones, s)) return false;
    const double x = s.x, z = s.z, over = overWater(l, x, z);
    const Country& c = countryOf(x, z, over, roll2(ss + 2, i, j));
    const Sown& sown = listsOf(c);
    const double share = c.kind.stand.stones.share;
    if (sown.stones.empty() || !share || (over < -0.7 && &c != &l.sea) || over < UNSEEN) return false;
    const double slope = read(land, l.slope, x, z), fallen = read8(land, l.fallen, x, z) / 255, u = roll2(ss + 3, i, j);
    if (u > share * 6 + fallen * 1.6 + 0.32) return false;
    const double lie = field(l, x, z, slope);
    double p = share * 0.6 * lie * smooth(1.1, 0.8, slope) * buried(l, x, z), fell = smooth(0.1, 0.5, fallen) * 0.55 * (0.4 + 0.6 * lie) * smooth(1.15, 0.85, slope);
    if (over < 0.5) p += max(share, 0.06) * smooth(0.02, 0.2, slope) * 1.8;
    if (u < p + fell + 0.3 && r.blocks.off(x, z, 2.2, 1) < 1.6) fell += 0.3;
    const Loose* kind = pick(sown.stones, sown.white, p, fell, u, roll2(ss + 4, i, j));
    if (!kind || (!kind->cold && snowed(l, c, x, z) && !offCliff(l, x, z, heightOf(land, x, z) + 4, 30))) return false;
    const double g = roll2(ss + 6, i, j);
    s.kind = &kind->id, s.variant = static_cast<int>(hash2(ss + 5, i, j) % ROCK_VARIANTS), s.scale = 0.55 + 0.9 * g * g, s.room = sizeOf(*s.kind, s.variant) * s.scale, s.rank = s.room;
    // (a heap of rubble is longer than it is wide, and no trunk comes up through it)
    const double heap = s.room * 1.3 + 0.3;
    return r.blocks.off(x, z, s.room, 1) >= 0 && !isKept(land, x, z, 0.4) && (s.room < 0.5 || (r.trees.off(x, z, heap, 0) >= heap && !r.trees.some(x, z, heap + 3, [&](int, int, int, double tx, double tz, const Str& of, int v, double k) { return len(tx - x, tz - z) < s.room + plantOf(of, v).trunk * k; })));
  }
};
/** More than any of these has for a crown, from its numbers alone: to grow every one of them only to know that would keep the first plot waiting. */
double widest(const List<const Sown*>& lists, List<Growing> Sown::* of) {
  double w = 0.5;
  for (const Sown* l : lists) for (const Growing& g : l->*of) w = max(w, (g.species->height[1] * g.species->spread) / 2);
  return w * 1.3;
}
struct Kept { std::unique_ptr<Rules> r; };
}  // namespace

const Sown& listsOf(const Country& c) {
  if (const Sown* had = c.side.find<Sown>()) return *had;
  const Stand& s = c.kind.stand;
  const auto loose = [](const Shares& list) {
    List<Loose> out;
    for (const auto& [id, share] : list) if (some(ROCKS(), [&id = id](const RockForm& r) { return r.id == id; })) {
      const Str of = orElse(rockForm(id).of, "");
      out.push_back({id, share, &bedOf(id), of == "snow" || of == "glacier" || of == "ice"});
    }
    return out;
  };
  const auto great = [](const Loose& r) { return r.bed->lone || r.bed->on == "afloat" || rockForm(r.id).size[0][1] > 5; };
  const List<Loose> rocks = loose(s.rocks.of);
  Sown l;
  l.trees = growers(s.trees), l.under = growers(s.under), l.small = growers(s.small), l.great = filter(rocks, great), l.blocks = filter(rocks, [&](const Loose& r) { return !great(r); }), l.stones = loose(s.stones.of), l.white = isWhite(c.biome.floor[0].first);
  return c.side.put<Sown>(std::move(l));
}
double waterLevel(const Lie& l, double x, double z) {
  const Land& land = l.land;
  if (!l.near[pointOf(land, x, z)]) return -INF;
  const int b = bodyAt(land, x, z);
  double level = b == NONE ? -INF : b == SEA ? 0 : land.lakes[b - LAKE].level;
  for (const auto& r : riversAt(land, x, z)) if (r.far < r.width / 2 + r.bank) level = max(level, r.level);
  return level;
}
double overWater(const Lie& l, double x, double z) {
  const double level = waterLevel(l, x, z);
  return level == -INF ? INF : wildAt(l.land, x, z) - level;
}
Rules& rulesOf(const Land& land) {
  const Lie& lie = lieOf(land);
  return *lie.side.keep<Kept>([&] {
    Kept k{std::make_unique<Rules>(Rules{lie, {}, {}, {}, {}, {}})};
    Rules& r = *k.r;
    const Model& model = *lie.land.model;
    const double seed = model.seed;
    List<const Sown*> all = map(lie.countries, [](const Country& c) { return &listsOf(c); }), dry = all;
    all.push_back(&listsOf(lie.sea));
    const auto by = std::make_shared<Sowing>(Sowing{r, lie, lie.land, model.size[0] / 2 - 1, model.size[1] / 2 - 1, greatest(model.waters.sea ? all : dry), hash(seed, "set/rocks"), hash(seed, "set/under"), hash(seed, "set/trees")});
    by->spread = widest(all, &Sown::trees), by->mostTree = roomIn(by->spread), by->mostUnder = widest(all, &Sown::under);
    const auto rule = [&](bool (Sowing::*f)(uint32_t, int, int, Seed&) const, const char* name) { return Draw([by, f, h = hash(seed, name)](int i, int j, Seed& s) { return ((*by).*f)(h, i, j, s); }); };
    r.great = Sower(CELLS::great, by->most.room, rule(&Sowing::great, "strew/great")), r.blocks = Sower(CELLS::blocks, 3.2, rule(&Sowing::blocks, "strew/blocks"));
    r.trees = Sower(CELLS::trees, by->mostTree, rule(&Sowing::trees, "strew/trees")), r.under = Sower(CELLS::under, by->mostUnder, rule(&Sowing::under, "strew/under")), r.stones = Sower(CELLS::stones, 0.9, rule(&Sowing::stones, "strew/stones"));
    return k;
  }).r;
}

}  // namespace env::scatter
