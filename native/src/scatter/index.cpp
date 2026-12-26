#include "index.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../rocks/index.h"
#include "../rocks/ore.h"
#include "../surface/ids.h"
#include "rules.h"
#include "works.h"

namespace env::scatter {
using fields::boundsNear;
using fields::fieldAt;
using fields::isKept;
using flora::plantOf;
using flora::speciesOf;
using land::groundAt;
namespace {
/** A plot being filled. */
class Heap {
  Strewn s;
  int kindAt(const Str& id) { int k = indexOf(s.kinds, id); if (k < 0) k = static_cast<int>(s.kinds.size()), s.kinds.push_back(id); return k; }

 public:
  /** Where something would stand if nothing had been built there: whoever felled it before that felled this, and not what was put there since. */
  List<V2> missed;
  explicit Heap(std::size_t n) { s.kind.reserve(n), s.variant.reserve(n), s.at.reserve(n * 3), s.turn.reserve(n), s.scale.reserve(n), s.lean.reserve(n * 2), s.tint.reserve(n), s.number.reserve(n); }
  int count() const { return s.count; }
  /** The place of a kind in the plot's list of them, put there if it is not. */
  int kindOf(const Str& id) { return kindAt(id); }
  void add(int kind, int variant, double x, double y, double z, double turn, double scale, double lx, double lz, double tint, uint32_t number) {
    s.count++, s.kind.push_back(static_cast<uint16_t>(kind)), s.variant.push_back(static_cast<uint8_t>(variant)), s.turn.push_back(turn), s.scale.push_back(scale), s.tint.push_back(tint), s.number.push_back(number);
    s.at.push_back(x), s.at.push_back(y), s.at.push_back(z), s.lean.push_back(lx), s.lean.push_back(lz);
  }
  void take(const Strewn& o, int i) { add(kindOf(o.kinds[o.kind[i]]), o.variant[i], o.at[i * 3], o.at[i * 3 + 1], o.at[i * 3 + 2], o.turn[i], o.scale[i], o.lean[i * 2], o.lean[i * 2 + 1], o.tint[i], o.number[i]); }
  void name(int at, const Str& id) { if (!s.names) s.names.emplace(); (*s.names)[at] = id; }
  /** Takes away what was felled: for each place the nearest that stood within half a metre of it, and no more. */
  void fell(const List<V2>& gone) {
    if (gone.empty()) return;
    const int m = static_cast<int>(missed.size()), n = s.count;
    const auto xOf = [&](int q) -> double { return q < m ? missed[q][0] : double(s.at[(q - m) * 3]); };
    const auto zOf = [&](int q) -> double { return q < m ? missed[q][1] : double(s.at[(q - m) * 3 + 2]); };
    const auto at = [](double i, double j) { return (static_cast<int64_t>(i) + 65536) * 131072 + static_cast<int64_t>(j) + 65536; };
    std::unordered_map<int64_t, List<int>> near;
    Bytes out(m + n);
    for (int q = 0; q < m + n; q++) near[at(floor(xOf(q)), floor(zOf(q)))].push_back(q);
    for (const V2& g : gone) {
      const double x = g[0], z = g[1];
      int best = -1;
      double far = 0.25;
      for (int e = 0; e < 4; e++) {
        const auto by = near.find(at(floor(x - 0.5) + (e & 1), floor(z - 0.5) + (e >> 1)));
        if (by == near.end()) continue;
        for (const int q : by->second) {
          const double d = (xOf(q) - x) * (xOf(q) - x) + (zOf(q) - z) * (zOf(q) - z);
          if (!out[q] && (d < far || (d == far && (best < 0 || q < best)))) best = q, far = d;
        }
      }
      if (best >= 0) out[best] = 1;
    }
    const auto names = s.names;
    if (names) s.names.emplace();
    int to = 0;
    for (int i = 0; i < n; i++) {
      if (out[m + i]) continue;
      if (names) if (const auto had = names->find(i); had != names->end()) (*s.names)[to] = had->second;
      s.kind[to] = s.kind[i], s.variant[to] = s.variant[i], s.turn[to] = s.turn[i], s.scale[to] = s.scale[i], s.tint[to] = s.tint[i], s.number[to] = s.number[i];
      for (int c = 0; c < 3; c++) s.at[to * 3 + c] = s.at[i * 3 + c];
      for (int c = 0; c < 2; c++) s.lean[to * 2 + c] = s.lean[i * 2 + c];
      to++;
    }
    s.count = to, s.kind.resize(to), s.variant.resize(to), s.turn.resize(to), s.scale.resize(to), s.tint.resize(to), s.number.resize(to), s.at.resize(to * 3), s.lean.resize(to * 2);
  }
  StrewnPtr done(const Land& land, const Layer& layer, int px, int pz) {
    s.layer = layer, s.px = px, s.pz = pz;
    if (layer == "rocks" || layer == "stones") {
      const Lie& l = lieOf(land);
      const auto own = map(s.kinds, [](const Str& k) { return rocks::rockForm(k).of; });
      s.stones.emplace(), s.stone.emplace();
      for (int i = 0; i < s.count; i++) {
        const auto& of = own[s.kind[i]];
        const Str& id = of ? *of : countryAt(l, s.at[i * 3], s.at[i * 3 + 2], 0.5).kind.stone;
        int at = indexOf(*s.stones, id);
        if (at < 0) at = static_cast<int>(s.stones->size()), s.stones->push_back(id);
        s.stone->push_back(static_cast<uint8_t>(at));
      }
      if (layer == "rocks") {
        // (what somebody put there bears none)
        const uint32_t h = hash(land.model->seed, "ore");
        const auto has = map(s.kinds, [](const Str& k) { return rocks::bears(orElse(rocks::rockForm(k).like, k)) ? 1 : 0; });
        s.ore.emplace(s.count);
        for (int i = 0; i < s.count; i++) if (has[s.kind[i]] && s.number[i] < PUT) (*s.ore)[i] = static_cast<uint8_t>(rocks::oreAt(h, px, pz, static_cast<int>(s.number[i]), (*s.stones)[(*s.stone)[i]]));
      }
    }
    return std::make_shared<const Strewn>(std::move(s));
  }
};

/** How many plots of each layer are kept: a plot of grass holds as much as twenty of the rest. */
constexpr std::size_t KEEP[6] = {600, 400, 600, 300, 150, 60};
/** What stood in a plot before, and the works that have come or gone since (none: they stand in another order). */
struct Was { StrewnPtr s; Opt<List<LaidPtr>> other; };
constexpr double FLARE = 1.7, ROUND[8][2] = {{1, 0}, {0.7071, 0.7071}, {0, 1}, {-0.7071, 0.7071}, {-1, 0}, {-0.7071, -0.7071}, {0, -1}, {0.7071, -0.7071}};

/** Adds a thing leaned with the ground under it, read `e` metres either way. */
void lieDown(const Land& land, Heap& h, const Str& kind, int variant, double x, double y, double z, double turn, double scale, double e, double much, double tint, uint32_t number) {
  const double gx = (groundAt(land, x + e, z) - groundAt(land, x - e, z)) / (2 * e), gz = (groundAt(land, x, z + e) - groundAt(land, x, z - e)) / (2 * e), l = sqrt(gx * gx + gz * gz), k = l > 1.2 ? 1.2 / l : 1;
  h.add(h.kindOf(kind), variant, x, y, z, turn, scale, -gx * k * much, -gz * k * much, tint, number);
}
/** What the rules have standing in a plot, set on the ground as it is. */
void wild(const Land& land, const Layer& layer, int px, int pz, Heap& h, const Was& was) {
  int at = 0;
  Rules& r = rulesOf(land);
  const Lie& l = r.lie;
  const uint32_t seed = hash(land.model->seed, "set/" + layer);
  const V2 to = land.model->climate.wind.to;
  const bool tree = layer == "trees", grows = tree || layer == "under";
  const auto go = [&](Sower& sower, int first) {
    sower.each(px, pz, 0, [&](int q, double x, double z, const Str& kind, int variant, double scale, double room) {
      const int number = first + q;
      // (what stood far enough from all that was built since stands as it did: to look at the ground is what takes long)
      if (was.s && was.other) {
        const Strewn& old = *was.s;
        while (at < old.count && old.number[at] < static_cast<uint32_t>(number)) at++;
        if (at < old.count && old.number[at] == static_cast<uint32_t>(number) && !nearAny(*was.other, x, z, 3 + (grows ? plantOf(kind, variant).crown * scale : room))) return h.take(old, at);
      }
      const int i = px * 4096 + number;
      const uint32_t b = hash2(seed + 1, i, pz);
      const double turn = turnOf(seed, px, pz, number), t2 = (hash2(seed, i, pz) >> 16) / 65536.0, t3 = (b & 0xffff) / 65536.0, t4 = (b >> 16) / 65536.0;
      if (grows) {
        const Plant& p = plantOf(kind, variant);
        const double foot = p.trunk * scale, crown = p.crown * scale;
        if (barred(land, layer, x, z, foot, crown)) return h.missed.push_back({x, z});
        const double y = groundAt(land, x, z);
        const Habit& habit = habitOf(kind);
        // (at a steep shore the ground that is walked on, a step of the land from point to point, can lie under water where the land itself does not)
        if (!habit.brink && !speciesOf(kind).under && y < waterLevel(l, x, z)) return h.missed.push_back({x, z});
        if (habit.lies) return lieDown(land, h, kind, variant, x, y, z, turn, scale, crown * 0.7, 1, t2, number);
        // what grows stands up, not quite; a slope bends it a little outward, and the wind at the edge of where trees live a good deal
        const double slope = read(land, l.slope, x, z), bent = tree ? 1 - heightLeaves(l, countryAt(l, x, z, 0.5), x, z, y) : 0, e = 2, gx = slope > 0.15 ? (groundAt(land, x + e, z) - groundAt(land, x - e, z)) / (2 * e) : 0, gz = slope > 0.15 ? (groundAt(land, x, z + e) - groundAt(land, x, z - e)) / (2 * e) : 0;
        const double by = tree ? 0.07 : 0.14;
        // (and at the brink of a ledge it is rooted in what is under that, or half its foot would stand on air: a trunk is `FLARE` times as wide where it comes out of the ground)
        double down = min(slope, 1.2) * foot * 0.8;
        if (foot > 0.2) for (const auto& w : ROUND) down = max(down, y - groundAt(land, x + w[0] * foot * FLARE, z + w[1] * foot * FLARE) - max(0.1, foot * 0.3));
        // (a head of coral at the edge of a ledge would hang in the water or be out of sight in the rock)
        if (!tree && down > p.height * scale * 0.7) return h.missed.push_back({x, z});
        down = min(down, foot * 2.5);
        h.add(h.kindOf(kind), variant, x, y - down, z, turn, scale, (t3 - 0.5) * by + to[0] * bent * 0.22 - gx * 0.07, (t4 - 0.5) * by + to[1] * bent * 0.22 - gz * 0.07, clamp(t2 * 0.6 + 0.4 * rank(l.a(x / 60, z / 60 + 9) / WIDTH)), number);
        return;
      }
      if (barred(land, layer, x, z, room, room)) return h.missed.push_back({x, z});
      const RockForm& form = rocks::rockForm(kind);
      const bool floats = orElse(form.floats, false);
      const double y = groundAt(land, x, z), level = floats ? waterLevel(l, x, z) : 0;
      if (floats && y >= level) return h.missed.push_back({x, z});
      if (floats) h.add(h.kindOf(kind), variant, x, level, z, turn, scale, 0, 0, t2, number);
      else lieDown(land, h, kind, variant, x, y - scale * 0.12 * t3 * form.size[1][0], z, turn, scale, max(0.4, room * 0.8), bedOf(kind).lone ? 0.12 : 0.8, t2, number);
    });
  };
  if (tree) go(r.trees, 0);
  else if (grows) go(r.under, 0);
  else if (layer == "stones") go(r.stones, 0);
  else go(r.great, 0), go(r.blocks, CELLS::great * CELLS::great);
}

// ---- small things ----
constexpr int LOW = 64;
/** The way each kind's swells lie: noise shows the lines it is made on where only its heights count. */
constexpr double SLANT[4][2] = {{4.0 / 5, 3.0 / 5}, {5.0 / 13, 12.0 / 13}, {15.0 / 17, 8.0 / 17}, {20.0 / 29, 21.0 / 29}};
/** Ground a small plant roots in. */
const List<double>& SOFT() {
  static const List<double> all = map(surface::SURFACE_IDS(), [](const Str& id) { return TUFTS().has(id) && !includes({"gravel", "sand", "wheat", "paddy", "cracked"}, id) ? 1.0 : 0.0; });
  return all;
}
/** Flowers stand in drifts of one kind: each kind has swells of its own, and where the highest is high enough it has the ground. */
void small(const Land& land, int px, int pz, Heap& h) {
  const Lie& l = lieOf(land);
  const uint32_t seed = hash(land.model->seed, "strew/small");
  const double hx = land.model->size[0] / 2 - 1, hz = land.model->size[1] / 2 - 1;
  if (!some(l.countries, [](const Country& c) { return !listsOf(c).small.empty(); })) return;
  // (a hedge and a wheatfield have none, nor the bank between two)
  const auto sown = [&](double x, double z) {
    if (!land.model->use || !isKept(land, x, z, 0.3)) return false;
    const Field* field = fieldAt(land, x, z);
    return !field || (field->crop != "pasture" && field->crop != "meadow");
  };
  for (int q = 0; q < LOW * LOW; q++) {
    const int i = px * LOW + q % LOW, j = pz * LOW + q / LOW;
    const uint32_t a = hash2(seed, i, j);
    const double x = i + (a & 0xffff) / 65536.0, z = j + (a >> 16) / 65536.0;
    if (abs(x) > hx || abs(z) > hz) continue;
    const double u = roll2(seed + 1, i, j);
    if (u > 0.56) continue;
    const Country& c = countryAt(l, x, z, roll2(seed + 2, i, j));
    const List<Growing>& list = listsOf(c).small;
    double best = 0, over = NaN, shade = -1, total = 0;
    int at = -1;
    for (const Growing& g : list) total += g.share;
    // (a third of open grass is in flower and a tenth of a wood's floor, where the list is not a short one)
    const double full = 0.08 + 0.24 * c.kind.stand.sward;
    for (int k = 0; k < static_cast<int>(list.size()); k++) {
      const Growing& g = list[k];
      const Habit& habit = *g.habit;
      const double d = habit.drift * 1.7, has = (full * g.share) / max(total, 6), p = SLANT[k & 3][0], r = SLANT[k & 3][1], a1 = (x * p + z * r + g.off) / d, a2 = (z * p - x * r - g.off) / d, wide = l.groves(a1, a2) * 0.92;
      // (nothing finer could lift it far enough)
      if (rank((wide + 0.15) / (WIDTH * 0.95)) < 1 - has) continue;
      const double high = rank((wide + l.b(a1 * 5, a2 * 5) * 0.24) / (WIDTH * 0.95));
      if (shade < 0) shade = max(shutAt(c, groveAt(l, x, z)), c.lone);
      const double m = (high - 1) / has + (habit.shade > 0 ? lerp(1, shade, habit.shade) : lerp(1, 1 - shade, -habit.shade));
      if (m <= best) continue;
      if (over != over) over = overWater(l, x, z);
      if (habit.brink ? over < (*habit.brink)[0] || over > (*habit.brink)[1] : over < 0.25) continue;
      if (fits(g.species->warmth, c.warmth - LAPSE * heightOf(land, x, z), 5) < 0.3) continue;
      best = m, at = k;
    }
    if (at < 0 || u > 0.06 + best * 0.5) continue;
    const Growing& g = list[at];
    const bool floats = g.habit->brink.has_value();
    if (!floats) {
      if (sown(x, z)) continue;
      double soft = 0;
      const land::Cover cover = land::wildCover(land, x, z, 0.5);
      for (int e = 0; e < cover.size(); e++) soft += SOFT()[cover.ids[e]] * cover.shares[e];
      if (soft < 0.6) continue;
    }
    // (in the midst of a drift they stand head by head)
    const double many = g.habit->drift >= 12 && !floats ? 1 + floor(best * 5 * roll2(seed + 9, i, j)) : 1;
    for (int e = 0; e < many; e++) {
      const uint32_t b = hash2(seed + 3 + e * 7, i, j), d = hash2(seed + 4 + e * 7, i, j);
      const double ex = e ? x + (d & 0xffff) / 65536.0 - 0.5 : x, ez = e ? z + (d >> 16) / 65536.0 - 0.5 : z;
      if (floor(ex / PLOT) != px || floor(ez / PLOT) != pz || barred(land, "small", ex, ez, 0.1, 0) || (e && sown(ex, ez))) continue;
      h.add(h.kindOf(g.id), static_cast<int>(b % VARIANTS), ex, floats ? land::wildAt(land, ex, ez) - over : groundAt(land, ex, ez), ez, ((b >> 3) & 1023) / 1024.0 * TAU, 0.75 + (((b >> 13) & 255) / 255.0) * 0.5, 0, 0, (b >> 21) / 2048.0, static_cast<uint32_t>(q + e * LOW * LOW));
    }
  }
}

// ---- grass ----
/** The tufts of each surface, whatever colour its stones are of; null where it has none. */
const List<const Tuft*>& TUFT_AT() {
  static const List<const Tuft*> all = map(surface::SURFACE_IDS(), [](const Str& id) { return TUFTS().find(surface::uncoloured(id)); });
  return all;
}
/** What four quarters of a plot give, each thing once. */
template <class F> auto quarterly(int px, int pz, F&& f) {
  std::decay_t<decltype(f(0.0, 0.0))> out;
  for (int q = 0; q < 4; q++) for (const auto& one : f(px * double(PLOT) + 16 + (q & 1) * 32, pz * double(PLOT) + 16 + (q >> 1) * 32)) if (!includes(out, one)) out.push_back(one);
  return out;
}
constexpr int BLADES = 128, NODES = 33;
/**
 * Anchors of tufts, half a metre apart and thrown about. What the ground is covered with is asked for every two metres and
 * each tuft goes by one of the four places round it, drawn by how near it is: borders come out as ragged as they are.
 */
void grass(const Land& land, int px, int pz, Heap& h) {
  const Lie& l = lieOf(land);
  const double x0 = px * double(PLOT), z0 = pz * double(PLOT), hx = land.model->size[0] / 2, hz = land.model->size[1] / 2;
  const uint32_t seed = hash(land.model->seed, "strew/grass");
  if (x0 >= hx || z0 >= hz || x0 + PLOT <= -hx || z0 + PLOT <= -hz) return;
  bool quarters[4], laid = false;
  for (int q = 0; q < 4; q++) quarters[q] = !partsAt(land, x0 + 16 + (q & 1) * 32, z0 + 16 + (q >> 1) * 32).empty(), laid = laid || quarters[q];
  List<const Bound*> tracks;
  if (land.model->use) tracks = filter(quarterly(px, pz, [&](double x, double z) -> const List<const Bound*>& { return boundsNear(land, x, z); }), [](const Bound* b) { return b->kind == "track" || b->kind == "hedge" || b->kind == "wall"; });
  double any = 0;
  List<uint16_t> tuftKinds(NODES * NODES * 3);
  Floats tuftShares(NODES * NODES * 3), level(NODES * NODES), tall(NODES * NODES);
  const int pasture = surface::SURFACE_AT().at("pasture");
  land::CoverOptions wide;
  wide.wide = 1.2;
  for (int k = 0; k < NODES * NODES; k++) {
    const double x = clamp(x0 + (k % NODES) * 2, -hx, hx), z = clamp(z0 + (k / NODES) * 2, -hz, hz);
    const Stand& stand = l.countries[countriesAt(l, x, z).at[0]].kind.stand;
    const land::Cover cover = laid ? land::coverAt(land, x, z, wide) : land::wildCover(land, x, z, 1.2);
    const double over = overWater(l, x, z);
    level[k] = over < 1.2 ? groundAt(land, x, z) - over : -1e9, tall[k] = 0.82 + 0.42 * rank(l.b(x / 13 + 5, z / 13) / WIDTH);
    int n = 0;
    for (int q = 0; q < cover.size(); q++) {
      const int id = cover.ids[q];
      const double share = cover.shares[q];
      const Tuft* t = TUFT_AT()[id];
      if (!t || n == 3) continue;
      const bool sown = t->of[0] == "wheat" || t->of[0] == "rice" || id == pasture;
      const Str* of = sown ? &t->of[0] : find(t->of, [&](const Str& s) { return some(stand.grass, [&](const auto& g) { return g.first == s; }); });
      if (!of && !stand.grass.empty()) of = &stand.grass[0].first;
      const double much = share * t->much * (sown ? 0.95 : stand.sward);
      if (!of || much <= 0.004) continue;
      tuftKinds[k * 3 + n] = static_cast<uint16_t>(h.kindOf(*of)), tuftShares[k * 3 + n] = much, any += much, n++;
    }
  }
  if (!any) return;
  // no blade grows through a trunk or a stone
  Rules& r = rulesOf(land);
  Bytes hidden(BLADES * BLADES);
  const auto from = [](double v) { return toInt(max(0, floor(v * 2))); };
  const auto to = [](double v) { return toInt(min(BLADES - 1, floor(v * 2))); };
  const auto stamp = [&](double x, double z, double by) {
    for (int j = from(z - by - z0); j <= to(z + by - z0); j++) for (int i = from(x - by - x0); i <= to(x + by - x0); i++) {
      const double dx = x0 + (i + 0.5) / 2 - x, dz = z0 + (j + 0.5) / 2 - z;
      if (dx * dx + dz * dz < by * by) hidden[j * BLADES + i] = 1;
    }
  };
  r.great.each(px, pz, 1, [&](int, double x, double z, const Str& kind, int, double, double room) { if (bedOf(kind).on != "afloat") stamp(x, z, room * 0.85); });
  r.blocks.each(px, pz, 1, [&](int, double x, double z, const Str&, int, double, double room) { stamp(x, z, room * 0.85); });
  r.trees.each(px, pz, 0, [&](int, double x, double z, const Str& kind, int v, double s) { stamp(x, z, plantOf(kind, v).trunk * s + 0.1); });
  // (and it is short beside a path and under a hedge or a wall, and gone on them)
  Floats trodden(BLADES * BLADES, F32(1));
  for (const Bound* t : tracks) for (std::size_t k = 0; k + 1 < t->line.size(); k++) {
    const double ax = t->line[k][0], az = t->line[k][1], bx = t->line[k + 1][0], bz = t->line[k + 1][1], half = t->kind == "track" ? t->width / 2 : 0.35, by = half + 0.8, dx = bx - ax, dz = bz - az, long_ = either(dx * dx + dz * dz, 1);
    for (int j = from(min(az, bz) - by - z0); j <= to(max(az, bz) + by - z0); j++) for (int i = from(min(ax, bx) - by - x0); i <= to(max(ax, bx) + by - x0); i++) {
      const double x = x0 + (i + 0.5) / 2 - ax, z = z0 + (j + 0.5) / 2 - az, u = clamp((x * dx + z * dz) / long_), ex = x - dx * u, ez = z - dz * u, off = sqrt(ex * ex + ez * ez) - half;
      if (off < 0.8) trodden[j * BLADES + i] = min(trodden[j * BLADES + i], off);
    }
  }
  for (int q = 0; q < BLADES * BLADES; q++) {
    if (hidden[q] || trodden[q] < 0.05) continue;
    const int ci = q % BLADES, cj = q / BLADES, i = px * BLADES + ci, j = pz * BLADES + cj;
    const uint32_t a = hash2(seed, i, j), b = hash2(seed + 1, i, j);
    const double fx = (ci + (a & 0xffff) / 65536.0) / 4, fz = (cj + (a >> 16) / 65536.0) / 4;
    const int k = toInt(floor(fz + ((b >> 8) & 255) / 256.0) * NODES + floor(fx + (b & 255) / 256.0)), k3 = k * 3;
    double u = (b >> 16) / 65536.0;
    int n = 0;
    while (n < 3 && (u -= tuftShares[k3 + n]) >= 0) n++;
    if (n == 3) continue;
    const double x = x0 + fx * 2, z = z0 + fz * 2;
    if (x > hx || x < -hx || z > hz || z < -hz) continue;
    if (quarters[(ci >> 6) + (cj >> 6) * 2] && barred(land, "grass", x, z, 0.05, 0)) continue;
    const double y = groundAt(land, x, z);
    if (y < level[k] + 0.03) continue;
    const double near = trodden[q];
    const uint32_t c = hash2(seed + 2, i, j);
    h.add(tuftKinds[k3 + n], static_cast<int>((c & 0xff) % VARIANTS), x, y, z, (((c >> 8) & 1023) / 1024.0) * TAU, tall[k] * (0.72 + (((c >> 18) & 127) / 127.0) * 0.5) * lerp(0.6, 1, near), 0, 0, clamp((c >> 25) / 127.0 * 0.6 + (tall[k] - 0.82)), static_cast<uint32_t>(q));
  }
}

// ---- fields ----
/** What is planted in rows: each field has a lattice of its own, laid along its furrows from the origin of the land. */
void rows(const Land& land, const Layer& layer, int px, int pz, Heap& h) {
  if (!land.model->use) return;
  const double x0 = px * double(PLOT), z0 = pz * double(PLOT);
  const uint32_t seed = hash(land.model->seed, "rows/" + layer);
  const bool tree = layer == "trees";
  uint32_t number = ROWS;
  for (const Field* f : quarterly(px, pz, [&](double x, double z) -> const List<const Field*>& { return fields::fieldsNear(land, x, z); })) {
    const Opt<Crop::Rows> crop = cropOf(f->crop).rows;
    if (!crop || crop->layer != layer) continue;
    const double s = sin(f->turn), c = cos(f->turn), keep = tree ? 2.6 : 0.5;
    const int kind = h.kindOf(crop->of);
    double u0 = INF, u1 = -INF, v0 = INF, v1 = -INF;
    for (int q = 0; q < 4; q++) {
      const double x = x0 + (q & 1) * PLOT, z = z0 + (q >> 1) * PLOT, u = x * s + z * c, v = x * c - z * s;
      u0 = min(u0, u), u1 = max(u1, u), v0 = min(v0, v), v1 = max(v1, v);
    }
    for (int v = toInt(ceil(v0 / crop->across)); v * crop->across < v1; v++)
      for (int u = toInt(ceil(u0 / crop->along)); u * crop->along < u1; u++) {
        const double e = crop->along * 0.16, a = u * crop->along + (roll2(seed, u, v) - 0.5) * e, b = v * crop->across + (roll2(seed + 1, u, v) - 0.5) * e * 0.6, x = fround(a * s + b * c), z = fround(a * c - b * s);
        if (x < x0 || z < z0 || x >= x0 + PLOT || z >= z0 + PLOT) continue;
        number++;
        const uint32_t r = hash2(seed + 2, u, v);
        const int variant = tree ? treeVariant(r & 0xff, false) : static_cast<int>((r & 0xff) % VARIANTS);
        // (one in thirty died and was not planted again)
        if (r >> 24 < 8 || fieldAt(land, x, z) != f || (!f->level && alongLine(f->outline, x, z, true).far < keep) || overWater(lieOf(land), x, z) < 0.3) continue;
        const Plant& p = plantOf(crop->of, variant);
        const double scale = crop->scale * (0.86 + (((r >> 8) & 255) / 255.0) * 0.28);
        if (barred(land, layer, x, z, p.trunk * scale, p.crown * scale)) {
          h.missed.push_back({x, z});
          continue;
        }
        h.add(kind, variant, x, groundAt(land, x, z), z, layer == "under" ? f->turn : (((r >> 16) & 255) / 255.0) * TAU, scale, 0, 0, ((r >> 12) & 255) / 255.0, number);
      }
  }
}
/** What stands along the edge of fields in this weather: single trees in a hedge, or a row of one kind. */
const Shares& STANDARDS() {
  static const Shares all{{"oak", 3}, {"ash", 2}, {"maple", 1}, {"birch", 1}, {"rowan", 1}, {"cherry", 0.6}, {"acacia", 1}, {"fig", 0.6}};
  return all;
}
const Shares& AVENUES() {
  static const Shares all{{"poplar", 4}, {"linden", 1.4}, {"willow", 1}, {"cypress", 3}, {"plane", 1}, {"datepalm", 2}, {"palm", 2}, {"teak", 1}, {"birch", 0.6}};
  return all;
}
const Str& liked(const Country& c, const Shares& list, double roll) {
  double total = 0;
  const List<double> w = map(list, [&](const auto& e) {
    const Species& p = speciesOf(e.first);
    const double f = fits(p.warmth, c.warmth, 5) * fits(p.rain, c.rain, 0.2);
    total += e.second * f * f + 1e-4;
    return e.second * f * f + 1e-4;
  });
  double r = roll * total;
  std::size_t i = 0;
  while (i + 1 < w.size() && (r -= w[i]) > 0) i++;
  return list[i].first;
}
/** The turn that lays the width of a thing (its x) along a way in plan. */
double turnAlong(double dx, double dz) { return atan2(-dz, dx); }
void hedges(const Land& land, const Layer& layer, int px, int pz, Heap& h) {
  if (!land.model->use) return;
  const double x0 = px * double(PLOT), z0 = pz * double(PLOT);
  const Lie& l = lieOf(land);
  const uint32_t seed = hash(land.model->seed, "hedges/" + layer);
  const double row = roll2(seed + 9, 0, 0);
  const bool rock = layer == "stones", tree = layer == "trees";
  for (const Bound* bound : quarterly(px, pz, [&](double x, double z) -> const List<const Bound*>& { return boundsNear(land, x, z); })) {
    const Bound& b = *bound;
    const bool hedge = b.kind == "hedge", ditch = b.kind == "ditch", avenue = b.kind == "trees";
    if (b.kind == "track" || rock != (b.kind == "wall") || (ditch && layer != "under") || (avenue && !tree)) continue;
    const double long_ = alongLine(b.line, b.line.back()[0], b.line.back()[1]).along, n = max(1, round(long_ / (hedge ? 1.35 : ditch ? 2.6 : avenue ? 1.5 : 1.15)));
    std::size_t i = 0;
    double gone = 0;
    for (int u = 0; u < n; u++) {
      const double t = ((u + 0.5) / n) * long_;
      double step = 0;
      for (;;) {
        const V2 &a = b.line[i], &e = b.line[i + 1];
        step = sqrt((e[0] - a[0]) * (e[0] - a[0]) + (e[1] - a[1]) * (e[1] - a[1]));
        if (gone + step >= t || i + 2 >= b.line.size()) break;
        gone += step, i++;
      }
      const double ax = b.line[i][0], az = b.line[i][1], bx = b.line[i + 1][0], bz = b.line[i + 1][1], k = clamp((t - gone) / either(step, 1)), x = fround(lerp(ax, bx, k)), z = fround(lerp(az, bz, k));
      const int at = b.number + u;
      const uint32_t r = hash2(seed, at, 0);
      if (x < x0 || z < z0 || x >= x0 + PLOT || z >= z0 + PLOT) continue;
      const Country& c = l.countries[countriesAt(l, x, z).at[0]];
      const double roll = (r >> 8) / 16777216.0;
      if (tree ? hedge && roll > 0.045 : ditch && roll > 0.3) continue;
      if (tree && avenue && at % 5) continue;
      if (overWater(l, x, z) < 0.35 || (!ditch && fields::isGate(land, x, z)) || read(land, l.slope, x, z) > 0.8) continue;
      const Str kind = rock ? "drystone" : ditch ? "sedgeclump" : layer == "under" ? "hedgebush" : avenue ? liked(c, AVENUES(), row) : liked(c, STANDARDS(), roll2(seed + 1, at, 0));
      const int variant = tree ? treeVariant(r, false) : static_cast<int>(r % (rock ? ROCK_VARIANTS : VARIANTS));
      const double scale = rock ? 0.95 + 0.1 * roll2(seed + 2, at, 0) : (tree ? 0.72 : 0.88) + 0.26 * roll2(seed + 2, at, 0);
      const Plant* p = rock ? nullptr : &plantOf(kind, variant);
      if (barred(land, layer, x, z, p ? p->trunk * scale : 0.4, p ? p->crown * scale : 0.4)) {
        h.missed.push_back({x, z});
        continue;
      }
      // (a length of hedge lies along the line, by its width: the half turn makes two of one look like two)
      const double turn = tree ? roll2(seed + 3, at, 0) * TAU : turnAlong(bx - ax, bz - az) + (r & 64 ? TAU / 2 : 0);
      // (a wall goes up and down with the ground it runs over, and stands upright across a slope)
      const double ex = rock ? (bx - ax) / either(step, 1) : 0, ez = rock ? (bz - az) / either(step, 1) : 0, rise = rock ? clamp((groundAt(land, x + ex * 0.6, z + ez * 0.6) - groundAt(land, x - ex * 0.6, z - ez * 0.6)) / 1.2, -1, 1) : 0;
      h.add(h.kindOf(kind), variant, x, groundAt(land, x, z), z, turn, scale, -ex * rise, -ez * rise, roll2(seed + 4, at, 0), EDGES + static_cast<uint32_t>(at));
    }
  }
}

// ---- what somebody put there ----
void puts(const Land& land, const Layer& layer, int px, int pz, Heap& h) {
  for (const Put* put : putsIn(land, px, pz)) {
    if (put->layer != layer) continue;
    const Thing& t = *put->thing;
    const double x = t.at[0], z = t.at[1];
    const RockForm* form = find(rocks::ROCKS(), [&](const RockForm& f) { return f.id == t.kind; });
    const bool floats = form ? orElse(form->floats, false) : speciesOf(t.kind).p.get("floats", 0) == 1;
    const double ground = groundAt(land, x, z), scale = orElse(t.scale, 1), y = t.y ? *t.y : floats ? max(ground, waterLevel(lieOf(land), x, z)) : ground, tint = roll2(hash(land.model->seed, t.id), 0, 0);
    const int variant = orElse(t.variant, 0), at = h.count();
    const bool lies = !t.y && (form ? !floats && !bedOf(t.kind).lone : habitOf(t.kind).lies);
    if (lies) lieDown(land, h, t.kind, variant, x, y, z, orElse(t.turn, 0), scale, 0.8, form ? 0.8 : 1, tint, PUT + static_cast<uint32_t>(at));
    else h.add(h.kindOf(t.kind), variant, x, y, z, orElse(t.turn, 0), scale, 0, 0, tint, PUT + static_cast<uint32_t>(at));
    h.name(at, t.id);
  }
}
StrewnPtr made(const Land& land, const Layer& layer, int px, int pz, const Was& was) {
  Heap h(layer == "grass" ? 8192 : 128);
  if (layer == "grass") grass(land, px, pz, h);
  else if (layer == "small") small(land, px, pz, h);
  else wild(land, layer, px, pz, h, was);
  rows(land, layer, px, pz, h);
  if (layer == "under" || layer == "trees" || layer == "stones") hedges(land, layer, px, pz, h);
  puts(land, layer, px, pz, h);
  h.fell(goneIn(land, layer, px, pz));
  return h.done(land, layer, px, pz);
}
Standing taken(const Strewn& s, int i) {
  Standing t{idOf(s, i), s.layer, s.kinds[s.kind[i]], s.variant[i], {s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2]}, s.turn[i], s.scale[i], {s.lean[i * 2], s.lean[i * 2 + 1]}, s.tint[i], {}, {}};
  if (s.stone) t.stone = (*s.stones)[(*s.stone)[i]];
  if (s.ore && (*s.ore)[i]) t.ore = rocks::ORES()[(*s.ore)[i] - 1].id;
  return t;
}
/** How high the trees of a country stand in the mean. */
struct Tall { double high; };
}  // namespace

StrewnPtr strew(const Land& land, const Layer& layer, int px, int pz) {
  const int l = indexOf(LAYERS(), layer);
  if (l < 0) throw Refused("there is no layer \"" + layer + "\": there are " + join(LAYERS(), ", "));
  const Lists lists = listsIn(land);
  auto& all = lists.all.of[l];
  auto& old = lists.old.of[l];
  const int64_t k = plotKey(px, pz);
  // (the one asked for last goes last)
  if (const StrewnPtr* had = all.find(k)) return all.again(k), *had;
  // a land that has other works on it than this one had, but none near by, has the same standing here
  const List<LaidPtr> laid = builtBy(land, px, pz);
  const List<V2>& gone = goneIn(land, layer, px, pz);
  const Held* o = old.find(k);
  StrewnPtr s;
  if (o && isSame(*o, land, laid, gone)) s = o->s;
  else {
    Was was;
    if (o && o->use == land.model->use) was = {o->s, otherThan(o->laid, laid)};
    s = made(land, layer, px, pz, was);
  }
  all.put(k, s, KEEP[l]), old.put(k, Held{laid, gone, land.model->use, s}, KEEP[l]);
  return s;
}
List<Standing> thingsNear(const Land& land, const Layer& layer, double x, double z, double r) {
  struct Near { double far; Standing t; };
  List<Near> out;
  for (int pz = toInt(floor((z - r) / PLOT)); pz <= floor((z + r) / PLOT); pz++)
    for (int px = toInt(floor((x - r) / PLOT)); px <= floor((x + r) / PLOT); px++) {
      const StrewnPtr s = strew(land, layer, px, pz);
      for (int i = 0; i < s->count; i++) {
        const double dx = s->at[i * 3] - x, dz = s->at[i * 3 + 2] - z, far = dx * dx + dz * dz;
        if (far <= r * r) out.push_back({far, taken(*s, i)});
      }
    }
  sort(out, [](const Near& a, const Near& b) { return a.far - b.far; });
  return map(out, [](const Near& o) { return o.t; });
}
Opt<Standing> thingOf(const Land& land, const Str& id) {
  const Put* put = putBy(land, id);
  if (put) {
    const StrewnPtr s = strew(land, put->layer, toInt(floor(put->thing->at[0] / PLOT)), toInt(floor(put->thing->at[1] / PLOT)));
    if (s->names) for (const auto& [i, name] : *s->names) if (name == id) return taken(*s, i);
    return {};
  }
  // (`trees.3.-2.17`: a layer, a plot, a number)
  const List<Str> m = split(id, ".");
  const auto digits = [](std::string_view s) { return !s.empty() && s.size() < 16 && every(s, [](char c) { return c >= '0' && c <= '9'; }); };
  const auto whole = [&](std::string_view s) { return digits(startsWith(s, "-") ? s.substr(1) : s); };
  if (m.size() != 4 || !includes(LAYERS(), m[0]) || !whole(m[1]) || !whole(m[2]) || !digits(m[3])) return {};
  // (no land is so wide that it has plots farther out: such a number would stand for a plot that has another)
  const long long px = std::stoll(m[1]), pz = std::stoll(m[2]);
  if (max(std::abs(px), std::abs(pz)) >= 32768) return {};
  const StrewnPtr s = strew(land, m[0], static_cast<int>(px), static_cast<int>(pz));
  const long long number = std::stoll(m[3]);
  for (int i = 0; i < s->count; i++) if (s->number[i] == number && !(s->names && s->names->count(i))) return taken(*s, i);
  return {};
}
V2 treesOver(const Land& land, double x, double z) {
  const Lie& l = lieOf(land);
  const Mix here = countriesAt(l, x, z);
  const double grove = groveAt(l, x, z);
  double shut = 0, high = 0;
  for (int m = 0; m < here.n; m++) {
    const Country& c = l.countries[here.at[m]];
    const Shares& list = c.kind.stand.trees;
    const double much = here.share[m] * (shutAt(c, grove) * 0.92 + c.lone);
    if (list.empty() || much <= 0) continue;
    const double tall = c.side.keep<Tall>([&] {
      double s = 0, t = 0;
      for (const auto& [id, share] : list) { const V2& h = speciesOf(id).height; s += ((h[0] + h[1]) / 2) * share, t += share; }
      return Tall{(s / t) * 0.95};
    }).high;
    const double left = heightLeaves(l, c, x, z, heightOf(land, x, z));
    shut += much * left, high += much * left * tall * lerp(0.35, 1, left);
  }
  if (shut < 0.004) return {0, 0};
  const double over = overWater(l, x, z);
  // (no tree stands in water but those that live there; over a brook the crowns of both banks meet)
  if (over < 0.3 && (land::bodyAt(land, x, z) != NONE || some(land::riversAt(land, x, z), [](const auto& r) { return r.width / 2 - r.far > 3.5; })) && !some(l.countries[here.at[0]].kind.stand.trees, [&](const auto& t) { const auto& b = habitOf(t.first).brink; return (b ? (*b)[0] : 1) < over; })) return {0, 0};
  if ((land.model->use && isKept(land, x, z, 1)) || barred(land, "trees", x, z, 0.3, 3)) return {0, 0};
  return {clamp(shut * smooth(1.3, 0.8, read(land, l.slope, x, z))), high / shut};
}

}  // namespace env::scatter
