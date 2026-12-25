#include "index.h"
#include "../clip.h"
#include "../land/raster.h"
#include "../land/sample.h"
#include "../rng.h"
#include "../scatter/lie.h"
#include "plots.h"
#include "trace.h"

namespace env::fields {
namespace {
using scatter::Lie, scatter::lieOf, scatter::pointOf, scatter::Then;

constexpr double BUCKET = 32;
/** Half of the low bank between two steps, metres. */
constexpr double BUND = 0.45;
/** A gate stands no farther than this from the outline of a field it opens, metres. */
constexpr double EDGE = 2.4;
constexpr int64_t key(int i, int j) { return (static_cast<int64_t>(i) + 32768) * 65536 + j + 32768; }
int bucket(double v) { return toInt(floor(v / BUCKET)); }
int64_t bucketOf(double x, double z) { return key(bucket(x), bucket(z)); }

/** Things by the buckets of ground they come near, the buckets in the order they were first come to. */
template <class T> struct Buckets {
  std::unordered_map<int64_t, int> at;
  std::deque<List<T>> lists;
  void put(const Rect& box, const T& t) {
    const int i1 = bucket(box[2]), j0 = bucket(box[1]), j1 = bucket(box[3]);
    for (int i = bucket(box[0]); i <= i1; i++) for (int j = j0; j <= j1; j++) {
      const auto [it, fresh] = at.try_emplace(key(i, j), static_cast<int>(lists.size()));
      if (fresh) lists.emplace_back();
      lists[it->second].push_back(t);
    }
  }
  const List<T>* find(int64_t k) const { const auto it = at.find(k); return it == at.end() ? nullptr : &lists[it->second]; }
  const List<T>& of(int64_t k) const { static const List<T> nothing; const List<T>* l = find(k); return l ? *l : nothing; }
};

/** A piece of a step, by the number of the step and of the two cuts across it. */
struct Step {
  int b = 0, p = 0, q = 0;
  bool operator==(const Step&) const = default;
  int64_t key() const { return ((static_cast<int64_t>(b) + 32768) << 48) ^ ((static_cast<int64_t>(p) + 0x800000) << 24) ^ (static_cast<int64_t>(q) + 0x800000); }
};
Str named(const Step& s) { return std::to_string(s.b) + "." + std::to_string(s.p) + "." + std::to_string(s.q); }
struct Steps {
  double rise = 0;
  Floats smooth;
  /** The pieces that are kept, in their order, and by what they are. */
  List<std::pair<Step, Field*>> kept;
  std::unordered_map<int64_t, Field*> by;
  uint32_t seed = 0;
  double long_ = 0;
  Field* find(const Step& s) const { const auto it = by.find(s.key()); return it == by.end() ? nullptr : it->second; }
};
struct Kept {
  Use use;
  std::deque<Field> fields;
  std::deque<Bound> lines;
  Opt<Steps> steps;
  /** Which fields, and which hedges and tracks, come near a bucket of ground. */
  Buckets<const Field*> near;
  Buckets<const Bound*> bounds;
  /** The gates, and beside each its number: two may stand at one place. */
  Buckets<V2> gates;
  Buckets<int> gateIds;
  int gateCount = 0;
  /** The field that was found last. */
  mutable const Field* last = nullptr;
};

bool isTilled(const Land& land) { return land.model->use && land.model->use->share > 0; }
/** Fields are cut in so many goes: one for each four hectares there may be of them. */
int goes(const Land& land) { const V2& size = land.model->size; return max(1, static_cast<int>(ceil((size[0] * size[1] * clamp(land.model->use->share)) / 40000))); }
scatter::Making<Kept> share(const Land& land);
const scatter::Slow<Kept> kept{[](const Land& land) { return goes(land) + 7; }, share, [](const Kept& k, const Land& land) { return k.use == *land.model->use; }};
/** What a land was given, so that it is not asked each time whether it is what it wants. */
struct Mine { std::shared_ptr<Kept> k; };
Kept* keptOf(const Land& land) {
  if (const Mine* m = land.side.find<Mine>()) return m->k.get();
  if (!isTilled(land)) return nullptr;
  kept.of(land);
  return land.side.put<Mine>(Mine{kept.has(land)}).k.get();
}

/** How good each point of the land is for a field, 0 to 255. */
Bytes goodness(const Lie& l, const Use& use) {
  static constexpr std::string_view NOBODY[] = {"icecap", "snowfield", "highrock", "tundra", "beach", "palmshore", "mangrove", "swampwood", "saltflat", "seafloor", "reef", "volcanic", "burnt", "gloomwood", "elderwood", "deadland", "barren", "redwaste", "crystalwaste", "otherworld"};
  const Land& land = l.land;
  const int nx = land.nx, nz = land.nz;
  Bytes out(static_cast<std::size_t>(nx) * static_cast<std::size_t>(nz));
  const double steep = use.lay == "terrace" ? 0.5 : maxOf(map(use.crops, [](const auto& c) { return steepest(cropOf(c.first)); }));
  const bool paddies = some(use.crops, [](const auto& c) { return c.first == "paddy"; });
  const List<char> nobody = map(l.countries, [](const scatter::Country& c) { return static_cast<char>(includes(NOBODY, std::string_view(c.biome.id))); });
  // (a raster may run on past the edge of the place: what lies there is nobody's, and no part of what there is to share)
  const Bytes& main = mainland(land);
  const int ni = min(nx, static_cast<int>(floor(land.model->size[0] / land.cell)) + 1), nj = min(nz, static_cast<int>(floor(land.model->size[1] / land.cell)) + 1);
  for (int k = 0; k < static_cast<int>(out.size()); k++) {
    if (k % nx >= ni || k >= nj * nx || !main[k]) continue;
    const scatter::Country& c = l.countries[l.kind[k]];
    const int b = land.body[k];
    const double y = land.height[k], wet = land.damp[k] / 255.0, slope = l.slope[k];
    if (nobody[l.kind[k]] || (b != NONE && y < (b == SEA ? 1.6 : land.lakes[b - LAKE].level + 0.7)) || land.ice[k] > 0 || slope > steep) continue;
    const double warm = c.line == INF ? 1 : smooth(60, 240, c.line - y);
    out[k] = toByte(255 * smooth(steep, steep * 0.45, slope) * smooth(0.14, 0.27, wet) * (paddies ? 1 : smooth(0.98, 0.86, wet)) * smooth(0.15, 0.5, land.soil[k]) * warm);
  }
  return out;
}
/** The crop of a field, by share, by how it lies, and by what its neighbours have. */
Str cropFor(const Use& use, uint32_t seed, uint32_t a, uint32_t b, double slope, double wet) {
  double total = 0;
  const Doubles w = map(use.crops, [&](const auto& one) {
    const Crop c = cropOf(one.first);
    const double v = one.second * clamp(1 + c.steep * (clamp(slope / 0.12) * 2 - 1), 0.1, 2) * clamp(1 + c.wet * (wet * 2 - 1), 0.1, 2) * (use.lay == "terrace" ? 1 : smooth(steepest(c) * 1.1, steepest(c) * 0.75, slope) + 0.01);
    total += v;
    return v;
  });
  double r = roll2(seed, a, b) * total;
  int i = 0;
  while (i < static_cast<int>(w.size()) - 1 && (r -= w[i]) > 0) i++;
  return i < static_cast<int>(use.crops.size()) ? use.crops[i].first : "pasture";
}
/** Mostly a little, now and then a good deal. */
double thinOf(uint32_t seed, uint32_t a, uint32_t b) {
  const double r = roll2(seed + 7, a, b);
  return 0.62 * r * r;
}
/** The point of the land's rasters in the middle of a box. */
int middleOf(const Land& land, const Rect& box) {
  const V2& h = land.model->size;
  const int i = static_cast<int>(clamp(round(((box[0] + box[2]) / 2 + h[0] / 2) / land.cell), 0, land.nx - 1)), j = static_cast<int>(clamp(round(((box[1] + box[3]) / 2 + h[1] / 2) / land.cell), 0, land.nz - 1));
  return j * land.nx + i;
}

// ---- what is cut out of a field ----
/** A line made as wide as twice `half` for each of its points: boxes along it and a six-sided joint at every bend. */
void ribbon(const Ring& points, Call<double(int i)> half, List<Poly>& out) {
  const int n = static_cast<int>(points.size());
  for (int i = 0; i < n; i++) {
    const double ax = points[i][0], az = points[i][1], r = half(i);
    out.push_back({{{ax + r, az}, {ax + r / 2, az + r * 0.866}, {ax - r / 2, az + r * 0.866}, {ax - r, az}, {ax - r / 2, az - r * 0.866}, {ax + r / 2, az - r * 0.866}}});
    if (i + 1 == n) break;
    const double bx = points[i + 1][0], bz = points[i + 1][1], q = half(i + 1), l = either(len(bx - ax, bz - az), 1), x = -(bz - az) / l, z = (bx - ax) / l;
    out.push_back({{{ax + x * r, az + z * r}, {bx + x * q, bz + z * q}, {bx - x * q, bz - z * q}, {ax - x * r, az - z * r}}});
  }
}
double areaOf(const Ring& r) { return abs(turnOf(r)) / 2; }
/**
 * What clipping leaves of a ring: pieces worth the name, the greatest first; nothing said where nothing was cut and the ring is as it was. A hole
 * in the middle of a field is no edge of it and is left out. The clipper loses its way among edges that all but fall
 * together, as those of a river's many short stretches do: so everything is put on a grid, on a coarser one if it
 * still does, and a field that cannot be cut is no field, rather than a place that cannot be made.
 */
Opt<List<Ring>> without(const Ring& ring, const List<Poly>& cuts) {
  if (cuts.empty()) return std::nullopt;
  for (const double g : {32.0, 8.0, 2.0}) {
    const auto on = [g](const Ring& r) { return map(r, [g](const V2& p) { return V2{round(p[0] * g) / g, round(p[1] * g) / g}; }); };
    const Ring from = on(ring);
    const double whole = areaOf(from);
    try {
      List<Ring> left;
      for (const Poly& p : clip::difference(MPoly{Poly{from}}, map(cuts, [&](const Poly& c) { return MPoly{map(c, on)}; }))) {
        Ring r = slice(p[0], 0, -1);
        if (areaOf(r) > min(whole * 0.12, 400)) left.push_back(std::move(r));
      }
      sort(left, [](const Ring& a, const Ring& b) { return areaOf(b) - areaOf(a); });
      if (left.size() == 1 && abs(areaOf(left[0]) - whole) < 1e-6) return std::nullopt;
      return left;
    } catch (const std::runtime_error&) {
      continue;
    }
  }
  return List<Ring>();
}
/** A field without the rivers that run through it and their banks. */
List<Ring> dry(const Land& land, const Ring& ring, const Rect& box) {
  List<Poly> cuts;
  List<int> run;
  for (const River& r : land.rivers) {
    const int n = static_cast<int>(r.line.size());
    const auto done = [&] {
      if (run.size() > 1) ribbon(map(run, [&](int i) { return r.line[i]; }), [&](int i) { return r.width[run[i]] / 2 + r.bank[run[i]] * 0.6 + 2.5; }, cuts);
      run.clear();
    };
    int last = -1;
    for (int i = 0; i < n; i++) {
      const double x = r.line[i][0], z = r.line[i][1], reach = r.width[i] / 2 + r.bank[i] + 24;
      if (x < box[0] - reach || x > box[2] + reach || z < box[1] - reach || z > box[3] + reach) done(), last = -1;
      else if (last < 0 || len(x - r.line[last][0], z - r.line[last][1]) > 7 || i == n - 1) run.push_back(i), last = i;
    }
    done();
  }
  const Opt<List<Ring>> left = without(ring, filter(cuts, [&](const Poly& c) { return meets(boxOf(c[0]), box); }));
  return left ? *left : List<Ring>{ring};
}

// ---- fields between tracks ----
/** Whether a hedge or a track goes over a place: not through water, nor up what is steep. */
using Fit = Call<bool(double x, double z)>;
void gated(Kept& k, const V2& at) {
  const Rect box = grown({at[0], at[1], at[0], at[1]}, GATE);
  k.gates.put(box, at), k.gateIds.put(box, k.gateCount++);
}
/** The outline of a rectangle of the plane on the ground, with a point every 14 m or less. */
Ring around(const Layout& lay, const Rect& r) {
  Ring out;
  const auto go = [&](const V2& a, const V2& b) {
    const int n = max(1, static_cast<int>(ceil((abs(b[0] - a[0]) + abs(b[1] - a[1])) / 14)));
    for (int i = 0; i < n; i++) out.push_back(lay.to(lerp(a[0], b[0], static_cast<double>(i) / n), lerp(a[1], b[1], static_cast<double>(i) / n)));
  };
  go({r[0], r[1]}, {r[2], r[1]}), go({r[2], r[1]}, {r[2], r[3]}), go({r[2], r[3]}, {r[0], r[3]}), go({r[0], r[3]}, {r[0], r[1]});
  return out;
}
/** Settles a line of the plane on the ground, cut into lengths of a bucket or so. Gives the number the next one begins at. */
int line(const Layout& lay, Kept& k, Fit fit, const Str& kind, const V2& a, const V2& b, double width, int number) {
  const double long_ = abs(b[0] - a[0]) + abs(b[1] - a[1]);
  const int n = max(1, static_cast<int>(ceil(long_ / 42)));
  for (int i = 0; i < n; i++) {
    Ring l;
    for (int q = 0; q <= 6; q++) { const double t = q / 6.0; l.push_back(lay.to(lerp(a[0], b[0], (i + t) / n), lerp(a[1], b[1], (i + t) / n))); }
    if (!fit(l[0][0], l[0][1]) || !fit(l[2][0], l[2][1]) || !fit(l[4][0], l[4][1]) || !fit(l[6][0], l[6][1])) continue;
    k.lines.push_back(Bound{kind, std::move(l), width, number});
    const Bound& w = k.lines.back();
    k.bounds.put(grown(boxOf(w.line), width / 2 + 1.5), &w), number += 64;
  }
  return number;
}
using Blocks = std::unordered_map<int64_t, List<int>>;
/** What stands on the sides of a field: on one it shares with an earlier field, that one's hedge. */
int edges(const Layout& lay, Kept& k, Fit fit, const Blocks& mine, int at, const Str& kind, bool strip, int number) {
  const Plot& p = lay.plots[at];
  for (const int s : {1, 2, 4, 8}) {
    if (strip && !(p.edge & s)) continue;
    const bool down = s < 4;
    const double on = s == 1 ? p.u0 : s == 2 ? p.u1 : s == 4 ? p.v0 : p.v1;
    List<V2> runs{down ? V2{p.v0, p.v1} : V2{p.u0, p.u1}};
    const int di = down ? (s == 1 ? -1 : 1) : 0, dj = down ? 0 : s == 4 ? -1 : 1;
    for (int side = 0; side < 2; side++) {
      const auto block = mine.find(side ? key(p.bi + di, p.bj + dj) : key(p.bi, p.bj));
      if (block == mine.end()) continue;
      for (const int other : block->second) {
        const Plot& q = lay.plots[other];
        if (other >= at || (down ? (s == 1 ? q.u1 : q.u0) : s == 4 ? q.v1 : q.v0) != on) continue;
        const double a = down ? q.v0 : q.u0, b = down ? q.v1 : q.u1;
        List<V2> left;
        for (const V2& r : runs) {
          if (b <= r[0] || a >= r[1]) { left.push_back(r); continue; }
          if (a - r[0] > 1) left.push_back({r[0], a});
          if (r[1] - b > 1) left.push_back({b, r[1]});
        }
        runs = std::move(left);
      }
    }
    for (const V2& r : runs) number = line(lay, k, fit, kind, down ? V2{on, r[0]} : V2{r[0], on}, down ? V2{on, r[1]} : V2{r[1], on}, kind == "ditch" ? 1.4 : 1, number);
  }
  return number;
}
bool holds(const Field& f, double x, double z) {
  if (!(x > f.box[0] && x < f.box[2] && z > f.box[1] && z < f.box[3])) return false;
  bool is = false;
  const V2* a = &f.outline.back();
  for (const V2& b : f.outline) {
    if (((*a)[1] > z) != (b[1] > z) && x < ((b[0] - (*a)[0]) * (z - (*a)[1])) / (b[1] - (*a)[1]) + (*a)[0]) is = !is;
    a = &b;
  }
  return is;
}

// ---- steps along the hill ----
/** How far off any water and its banks a place is, metres or thereabouts; below 0 in it. */
double offWater(const Land& land, double x, double z, double y) {
  const int b = land::bodyAt(land, x, z);
  double off = b == NONE ? INF : (y - (b == SEA ? 1 : land.lakes[b - LAKE].level) - 0.6) * 3;
  for (const land::OnRiver& r : land::riversAt(land, x, z)) off = min(off, r.far - r.width / 2 - r.bank * 0.6 - 1.5);
  return off;
}
/** Which piece of which step a place is on, and how far it is to the piece's edge, metres. */
double stepAt(const Lie& l, const Steps& s, double x, double z, Step& out) {
  const Land& land = l.land;
  const int nx = land.nx, nz = land.nz;
  const double wx = land.model->size[0], wz = land.model->size[1], cell = land.cell, u = (x + wx / 2) / cell, v = (z + wz / 2) / cell, h = land::cubic(s.smooth, nx, nz, u, v) / s.rise, b = floor(h), e = 1.5 / cell;
  const double gx = land::cubic(s.smooth, nx, nz, u + e, v) - land::cubic(s.smooth, nx, nz, u - e, v), gz = land::cubic(s.smooth, nx, nz, u, v + e) - land::cubic(s.smooth, nx, nz, u, v - e), fall = max(0.012, sqrt(gx * gx + gz * gz) / 3);
  // each step is cut across at places of its own, so that no cut runs on down the hill
  const int step = toInt(b);
  const double c = 0.86, d = 0.51, pu = (x * c + z * d) / s.long_ + roll2(s.seed, step, 1), pv = (z * c - x * d) / s.long_ + roll2(s.seed, step, 2), p = floor(pu), q = floor(pv);
  out.b = step, out.p = toInt(p), out.q = toInt(q);
  // (a step ends where the ground itself leaves the evened-out hill the steps are drawn on, as it does into a gully, at the edge of the place, and short of any water)
  const double y = land::cubic(land.height, nx, nz, u, v), off = min((2 - abs(y - h * s.rise)) * 2, wx / 2 - abs(x) - 1, wz / 2 - abs(z) - 1, ((h - b) * s.rise) / fall, ((b + 1 - h) * s.rise) / fall, (pu - p) * s.long_, (p + 1 - pu) * s.long_, (pv - q) * s.long_, (q + 1 - pv) * s.long_);
  // (by a river the ground falls away to its bed in less than the raster shows)
  return off > 0 && l.near[pointOf(land, x, z)] ? min(off, offWater(land, x, z, y), (1.1 - abs(land::wildAt(land, x, z) - h * s.rise)) * 1.4) : off;
}
/** The turn that goes along the hill a step is cut from. */
double along(const Land& land, const Steps& s, double x, double z) {
  const int nx = land.nx, nz = land.nz;
  const double u = (x + land.model->size[0] / 2) / land.cell, v = (z + land.model->size[1] / 2) / land.cell, e = 3 / land.cell;
  return atan2(land::cubic(s.smooth, nx, nz, u + e, v) - land::cubic(s.smooth, nx, nz, u - e, v), land::cubic(s.smooth, nx, nz, u, v + e) - land::cubic(s.smooth, nx, nz, u, v - e)) + PI / 2;
}
/** The outline of a piece of a step, where it is asked for: what `stepAt` says, walked round. */
List<Ring> traced(const Lie& l, const Steps& s, const Field& f, const Step& want) {
  List<Ring> out;
  for (const Ring& r : rings([&](double x, double z) {
    Step at;
    const double off = stepAt(l, s, x, z, at);
    return (at == want ? off : -abs(off)) - BUND;
  }, f.box, 2.5)) if (turnOf(r) > 120) out.push_back(thinned(r, 0.25));
  sort(out, [](const Ring& a, const Ring& b) { return areaOf(b) - areaOf(a); });
  return out;
}

// ---- how they are cut ----
/** What is held from one step of the work to the next. It is kept beside the raster of heights and so holds no land but the lie's own. */
struct Work {
  const Lie* l = nullptr;
  std::shared_ptr<Kept> k = std::make_shared<Kept>();
  int goes = 1;
  Bytes good;
  double want = 0;
  uint32_t cropSeed = 0;
  // fields between tracks
  Layout lay;
  Blocks mine;
  List<int> order;
  int at = 0, number = 0;
  bool rested = false;
  std::unique_ptr<Wanting> wanting;
  // steps
  double near = 0, z = 0;
  int row = 1;
  struct Piece { Step step; int n = 0; double g = 0, x = 0, y = 0, z = 0, low = 0, high = 0; Rect box{}; };
  List<Piece> pieces;
  std::unordered_map<int64_t, int> known;

  const Land& land() const { return l->land; }
  double rate(double x, double z, double wide) const {
    const Land& land = l->land;
    const V2& size = land.model->size;
    const double u = (x + size[0] / 2) / land.cell, v = (z + size[1] / 2) / land.cell;
    if (u < wide || v < wide || u > size[0] / land.cell - wide || v > size[1] / land.cell - wide) return 0;
    return good[static_cast<std::size_t>(round(v) * land.nx + round(u))] / 255.0;
  }
  // (people settle together: what is kept lies in a few great patches, and what is left over is as whole)
  double settled(double x, double z, double r) const { return l->wide(x / 620 + 71, z / 620) * 1.1 + r * 0.12; }
  void total() {
    double all = 0;
    for (const uint8_t g : good) all += g / 255.0;
    want = clamp(k->use.share) * all * land().cell * land().cell;
    cropSeed = hash(land().model->seed, "fields/crops");
  }
  bool fit(double x, double z) const {
    const Land& land = l->land;
    const double i = round((x + land.model->size[0] / 2) / land.cell), j = round((z + land.model->size[1] / 2) / land.cell);
    if (!(i >= 0 && j >= 0 && i < land.nx && j < land.nz)) return false;
    const int at = static_cast<int>(j) * land.nx + static_cast<int>(i), b = land.body[at];
    return l->slope[at] < 0.4 && (b == NONE || land.height[at] > (b == SEA ? 0 : land.lakes[b - LAKE].level) + 0.5);
  }
  bool bare() const { return k->use.bounds == "none"; }
  bool shutIn() const { return k->use.bounds == "hedge" || k->use.bounds == "wall"; }

  void laidOut();
  Then cut();
  void one(int at);
  void opened();
  Then rows();
  void kept();
};
void Work::laidOut() {
  const Use& use = k->use;
  const V2& size = land().model->size;
  lay = layout(land().model->seed, use, hang(land().height, good, land().nx, land().nz), {size[0] / 2, size[1] / 2});
  // the best ground first, until there is enough of it
  struct Rated { int at; double rank; };
  List<Rated> rated;
  for (int at = 0; at < static_cast<int>(lay.plots.size()); at++) {
    const Plot& p = lay.plots[at];
    double s = 0, least = 1;
    for (int q = 0; q < 16; q++) {
      const V2 o = lay.to(lerp(p.u0, p.u1, ((q & 3) + 0.5) / 4), lerp(p.v0, p.v1, ((q >> 2) + 0.5) / 4));
      const double g = rate(o[0], o[1], 1);
      s += g / 16, least = min(least, g);
    }
    if (!(s > 0.5 && (least > 0.12 || s > 0.78))) continue;
    const V2 o = lay.to((p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2);
    rated.push_back(Rated{at, s * 0.5 + settled(o[0], o[1], roll2(cropSeed + 5, p.bi * 64 + p.n, p.bj))});
  }
  sort(rated, [](const Rated& a, const Rated& b) { return either(b.rank - a.rank, a.at - b.at); });
  double has = 0;
  for (const Rated& r : rated) {
    if (has >= want) break;
    const Plot& p = lay.plots[r.at];
    has += (p.u1 - p.u0) * (p.v1 - p.v0);
    order.push_back(r.at), mine[key(p.bi, p.bj)].push_back(r.at);
  }
  std::sort(order.begin(), order.end());
}
Then Work::cut() {
  const int n = static_cast<int>(order.size()), each = static_cast<int>(ceil(static_cast<double>(n) / goes));
  for (; at < n; at++) {
    if (at && at % each == 0 && !rested) { rested = true; return Then::MORE; }
    rested = false, one(order[at]);
  }
  const auto fits = [&](double x, double z) { return fit(x, z); };
  const auto by = [&](int bi, int bj) { return mine.count(key(bi, bj)) > 0; };
  for (const Layout::Track& t : lay.tracks) {
    if (!by(t.bi, t.bj) && !(t.down ? by(t.bi - 1, t.bj) : by(t.bi, t.bj - 1))) continue;
    number = line(lay, *k, fits, "track", t.a, t.b, TRACK, number);
  }
  return bare() ? Then::ON : Then::NEXT;
}
void Work::one(int which) {
  const Land& land = l->land;
  const Use& use = k->use;
  const Plot& p = lay.plots[which];
  const bool strip = use.lay == "strip";
  const double inset = bare() ? 0.25 : use.bounds == "trees" ? 1.4 : 0.9;
  const uint32_t gateSeed = hash(land.model->seed, "fields/gates");
  const int own = p.bi * 64 + p.n;
  const auto side = [&](int b) { return strip && !(p.edge & b) ? 0.2 : inset; };
  const Ring outline = around(lay, {p.u0 + side(1), p.v0 + side(4), p.u1 - side(2), p.v1 - side(8)});
  const Rect box = boxOf(outline);
  const Str id = "field." + std::to_string(p.bi) + "." + std::to_string(p.bj) + "." + std::to_string(p.n);
  const int m = middleOf(land, box);
  const double slope = l->slope[m], wet = land.damp[m] / 255.0;
  const Str crop = strip && roll2(cropSeed + 1, own, p.bj) < 0.72 ? cropFor(use, cropSeed + 2, word(p.bi), word(p.bj), slope, wet) : cropFor(use, cropSeed, word(own), word(p.bj), slope, wet);
  const V2 a = lay.to((p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2), b = lay.to((p.u0 + p.u1) / 2 + (p.down ? 0 : 6), (p.v0 + p.v1) / 2 + (p.down ? 6 : 0));
  const double turn = atan2(b[0] - a[0], b[1] - a[1]);
  // a gate, onto a track where there is one
  List<int> sides;
  for (const int s : {1, 2, 4, 8}) if ((p.track ? p.track : p.edge) & s) sides.push_back(s);
  const int s = sides.empty() ? 1 : sides[static_cast<std::size_t>(floor(roll2(gateSeed, own, p.bj) * static_cast<double>(sides.size())))];
  const double t = lerp(0.2, 0.8, roll2(gateSeed + 1, own, p.bj));
  if (!bare()) gated(*k, lay.to(s == 1 ? p.u0 : s == 2 ? p.u1 : lerp(p.u0, p.u1, t), s == 4 ? p.v0 : s == 8 ? p.v1 : lerp(p.v0, p.v1, t)));
  const Bytes& main = mainland(land);
  const auto lies = [&](const Ring& ring, const Rect& r) {
    // (what a river cuts off can be a strip between it and a cliff)
    int on = 0, all = 0;
    for (int q = 0; q < 64; q++) {
      const double x = lerp(r[0], r[2], ((q & 7) + 0.5) / 8), z = lerp(r[1], r[3], ((q >> 3) + 0.5) / 8);
      if (inside(ring, x, z)) all++, on += main[pointOf(land, x, z)];
    }
    return on * 2 > all;
  };
  int n = 0;
  for (Ring& ring : dry(land, outline, box)) {
    const int nth = n++;
    const Rect r = boxOf(ring);
    if (!lies(ring, r)) continue;
    Field f;
    f.id = nth ? id + "." + std::to_string(nth) : id, f.outline = std::move(ring), f.crop = crop, f.bounds = use.bounds, f.turn = turn, f.thin = thinOf(cropSeed, word(own), word(p.bj)), f.box = r;
    k->fields.push_back(std::move(f)), k->near.put(r, &k->fields.back());
  }
  if (!bare()) number = edges(lay, *k, [&](double x, double z) { return fit(x, z); }, mine, which, use.bounds, strip, number);
}
/** Each field is told of all the gates that are open in what is round it, a neighbour's too, and of none that a river has cut off from it. */
void Work::opened() {
  List<int> had;
  for (Field& f : k->fields) {
    had.clear();
    for (int i = bucket(f.box[0]); i <= bucket(f.box[2]); i++) for (int j = bucket(f.box[1]); j <= bucket(f.box[3]); j++) {
      const List<V2>& gates = k->gates.of(key(i, j));
      const List<int>& ids = k->gateIds.of(key(i, j));
      for (std::size_t n = 0; n < gates.size(); n++) {
        if (includes(had, ids[n])) continue;
        had.push_back(ids[n]);
        if (within(f.outline, gates[n][0], gates[n][1], EDGE, true) < EDGE) f.gates.push_back(Gate{gates[n], GATE});
      }
    }
  }
}
Then Work::rows() {
  const Land& land = l->land;
  const V2& size = land.model->size;
  const Steps& s = *k->steps;
  const int each = static_cast<int>(ceil(size[1] / near / goes));
  for (; z < size[1] / 2; z += near, row++) {
    if (row % each == 0 && !rested) { rested = true; return Then::MORE; }
    rested = false;
    for (double x = -size[0] / 2 + near; x < size[0] / 2; x += near) {
      const double g = rate(x, z, 1);
      if (g < 0.1) continue;
      Step on;
      if (stepAt(*l, s, x, z, on) <= 0) continue;
      const double y = land::cubic(land.height, land.nx, land.nz, (x + size[0] / 2) / land.cell, (z + size[1] / 2) / land.cell);
      const auto [it, fresh] = known.try_emplace(on.key(), static_cast<int>(pieces.size()));
      if (fresh) { pieces.push_back(Piece{on, 1, g, x, y, z, y, y, {x, z, x, z}}); continue; }
      Piece& e = pieces[it->second];
      e.n++, e.g += g, e.x += x, e.y += y, e.z += z, e.low = min(e.low, y), e.high = max(e.high, y), e.box = {min(e.box[0], x), min(e.box[1], z), max(e.box[2], x), max(e.box[3], z)};
    }
  }
  return Then::ON;
}
void Work::kept() {
  const Land& land = l->land;
  const Use& use = k->use;
  Steps& s = *k->steps;
  // (over broken ground no step is level)
  struct Rated { Str id; const Piece* e; double rank; };
  List<Rated> rated;
  for (const Piece& e : pieces) if (e.g / e.n > 0.3 && e.n > 2 && e.high - e.low < s.rise * 2.5) rated.push_back(Rated{named(e.step), &e, settled(e.x / e.n, e.z / e.n, 0) + (e.g / e.n) * 0.3});
  sort(rated, [](const Rated& a, const Rated& b) { return either(b.rank - a.rank, a.id < b.id ? -1 : 1); });
  double has = 0;
  for (const Rated& one : rated) {
    if (has >= want) break;
    const Piece& e = *one.e;
    has += e.n * near * near;
    const Rect box = grown(e.box, near * 1.5);
    const int m = middleOf(land, box);
    const double slope = l->slope[m], wet = land.damp[m] / 255.0;
    const uint32_t c = hash2(s.seed, e.step.b * 911 + e.step.p, e.step.q);
    Field f;
    f.id = "field." + one.id, f.crop = cropFor(use, cropSeed, c, 0, slope, wet), f.bounds = use.bounds, f.turn = along(land, s, e.x / e.n, e.z / e.n), f.level = e.y / e.n, f.thin = thinOf(cropSeed, c, 1), f.box = box;
    k->fields.push_back(std::move(f));
    Field* const at = &k->fields.back();
    s.kept.emplace_back(e.step, at), s.by[e.step.key()] = at, k->near.put(box, at);
  }
}
scatter::Making<Kept> share(const Land& land) {
  const auto w = std::make_shared<Work>();
  w->k->use = *land.model->use, w->goes = goes(land);
  scatter::Making<Kept> m;
  m.made = w->k;
  // (the first asks the land itself, whose lie is made with it; the others have the lie's own, which lies as long as the raster this is kept beside)
  const Land* const first = &land;
  m.pieces.push_back([w, first] { w->l = &lieOf(*first), game::wildGoing(w->land()); return Then::NEXT; });
  m.pieces.push_back([w] { mainland(w->land()); return Then::NEXT; });
  m.pieces.push_back([w] { w->good = goodness(*w->l, w->k->use); return Then::NEXT; });
  if (w->k->use.lay == "terrace") {
    m.pieces.push_back([w] {
      const Land& land = w->land();
      const double parcel = w->k->use.parcel;
      w->total();
      Steps s;
      s.rise = clamp(parcel * 0.06, 0.8, 2.5), s.smooth = land::blur(land.height, land.nx, land.nz, max(1, static_cast<int>(round(9 / land.cell)))), s.seed = hash(land.model->seed, "fields/steps"), s.long_ = parcel * 1.8;
      w->k->steps = std::move(s);
      w->near = max(3, parcel / 6), w->z = -land.model->size[1] / 2 + w->near;
      return Then::ON;
    });
    m.pieces.push_back([w] { return w->rows(); });
    m.pieces.push_back([w] { w->kept(); return Then::ON; });
    return m;
  }
  m.pieces.push_back([w] { w->total(), w->laidOut(); return Then::NEXT; });
  m.pieces.push_back([w] { return w->cut(); });
  m.pieces.push_back([w] {
    if (!w->shutIn()) return Then::ON;
    // (every line once, in the order of the buckets it comes near)
    List<const Bound*> all;
    std::unordered_set<const Bound*> had;
    for (const auto& l : w->k->bounds.lists) for (const Bound* b : l) if (had.insert(b).second) all.push_back(b);
    w->wanting = std::make_unique<Wanting>(w->land());
    if (w->wanting->shut(all, [&](double x, double z) -> const List<V2>& { return w->k->gates.of(bucketOf(x, z)); })) return Then::NEXT;
    w->wanting.reset();
    return Then::ON;
  });
  m.pieces.push_back([w] {
    if (!w->wanting) return Then::ON;
    w->wanting->part();
    return Then::NEXT;
  });
  m.pieces.push_back([w] {
    if (w->bare()) return Then::ON;
    if (w->wanting) {
      w->wanting->open([&](double x, double z) -> const List<const Bound*>& { return w->k->bounds.of(bucketOf(x, z)); }, [&](double x, double z) { return some(w->k->near.of(bucketOf(x, z)), [&](const Field* f) { return holds(*f, x, z); }); });
      for (const V2& at : w->wanting->out) gated(*w->k, at);
      w->wanting.reset();
    }
    w->opened();
    return Then::ON;
  });
  return m;
}

// ---- without the works ----
/** A piece of what a work takes out of the fields it lies on; and what was left of a field when it was last asked about, by the pieces that were near it. */
struct Cut { Poly poly; Rect box{}; };
using CutPtr = std::shared_ptr<const Cut>;
using FieldPtr = std::shared_ptr<const Field>;
struct Taken { List<CutPtr> list; };
struct Left { List<CutPtr> by; List<FieldPtr> of; };
/** What a list of works leaves of the fields. It holds what it points to. */
struct Told { std::shared_ptr<Kept> k; List<FieldPtr> held; List<const Field*> list; };
const List<CutPtr>& cutsOf(const Laid& l) {
  return l.side.keep<Taken>([&] {
    List<Poly> polys;
    if (const auto* w = l.work.as<work::Level>()) polys.push_back({w->outline});
    else if (const auto* w = l.work.as<work::Pool>()) polys.push_back({w->outline});
    else if (const auto* w = l.work.as<work::Pit>()) polys.push_back({w->outline});
    else {
      const auto* way = l.work.as<work::Way>();
      const auto* channel = l.work.as<work::Channel>();
      if (way || channel) {
        const Ring& all = l.line ? *l.line : way ? way->line : channel->line;
        const double half = (way ? way->width : channel->width) / 2 + 0.5;
        Ring few;
        for (std::size_t i = 0; i < all.size(); i++) if (i % 3 == 0 || i + 1 == all.size()) few.push_back(all[i]);
        ribbon(few, [&](int) { return half; }, polys);
      }
    }
    Taken t;
    for (Poly& p : polys) { const Rect box = boxOf(p[0]); t.list.push_back(std::make_shared<const Cut>(Cut{std::move(p), box})); }
    return t;
  }).list;
}
}  // namespace

int fieldsLeft(const Land& land) { return isTilled(land) ? kept.left(land) : 0; }
void fieldsStep(const Land& land) { kept.step(land); }

const Field* fieldAt(const Land& land, double x, double z) {
  const Kept* k = keptOf(land);
  if (!k) return nullptr;
  if (k->steps) {
    Step here;
    return stepAt(lieOf(land), *k->steps, x, z, here) < BUND ? nullptr : k->steps->find(here);
  }
  // (who asks for one place asks next for the one beside it, and no two fields lie over one another: so the last one found is tried first)
  if (k->last && holds(*k->last, x, z)) return k->last;
  for (const Field* f : k->near.of(bucketOf(x, z))) if (f != k->last && holds(*f, x, z)) return k->last = f;
  return nullptr;
}
double stepEdge(const Land& land, double x, double z) {
  const Kept* k = keptOf(land);
  if (!k || !k->steps) return -1;
  Step here;
  const double off = stepAt(lieOf(land), *k->steps, x, z, here);
  return k->steps->find(here) ? off : -1;
}
double within(const Ring& line, double x, double z, double by, bool closed) {
  double best = by * by, ax = line[closed ? line.size() - 1 : 0][0], az = line[closed ? line.size() - 1 : 0][1];
  for (std::size_t i = closed ? 0 : 1; i < line.size(); i++) {
    const double bx = line[i][0], bz = line[i][1], x0 = ax, z0 = az;
    ax = bx, az = bz;
    if ((x0 < bx ? x < x0 - by || x > bx + by : x < bx - by || x > x0 + by) || (z0 < bz ? z < z0 - by || z > bz + by : z < bz - by || z > z0 + by)) continue;
    const double dx = bx - x0, dz = bz - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / either(dx * dx + dz * dz, 1)), ex = x0 + dx * t - x, ez = z0 + dz * t - z;
    best = min(best, ex * ex + ez * ez);
  }
  return sqrt(best);
}
bool isKept(const Land& land, double x, double z, double by) {
  const Kept* k = keptOf(land);
  if (!k) return false;
  if (k->steps) {
    const Lie& l = lieOf(land);
    for (int q = 0; q < 5; q++) {
      Step here;
      const double off = stepAt(l, *k->steps, x + (q == 1 ? by : q == 2 ? -by : 0), z + (q == 3 ? by : q == 4 ? -by : 0), here);
      if (off > -1 && k->steps->find(here)) return true;
      if (by <= 0) return false;
    }
    return false;
  }
  const int64_t at = bucketOf(x, z);
  for (const Field* f : k->near.of(at)) {
    if (x < f->box[0] - by || x > f->box[2] + by || z < f->box[1] - by || z > f->box[3] + by) continue;
    if (inside(f->outline, x, z) || (by > 0 && within(f->outline, x, z, by, true) < by)) return true;
  }
  for (const Bound* b : k->bounds.of(at)) if (within(b->line, x, z, b->width / 2 + by * 0.5) < b->width / 2 + by * 0.5) return true;
  return false;
}
const List<const Field*>& fieldsNear(const Land& land, double x, double z) {
  static const List<const Field*> nothing;
  const Kept* k = keptOf(land);
  return k ? k->near.of(bucketOf(x, z)) : nothing;
}
const List<const Bound*>& boundsNear(const Land& land, double x, double z) {
  static const List<const Bound*> nothing;
  const Kept* k = keptOf(land);
  return k ? k->bounds.of(bucketOf(x, z)) : nothing;
}
const List<V2>& gatesNear(const Land& land, double x, double z) {
  static const List<V2> nothing;
  const Kept* k = keptOf(land);
  return k ? k->gates.of(bucketOf(x, z)) : nothing;
}
bool isGate(const Land& land, double x, double z) {
  return some(gatesNear(land, x, z), [&](const V2& g) { return (g[0] - x) * (g[0] - x) + (g[1] - z) * (g[1] - z) < (GATE / 2) * (GATE / 2); });
}
Opt<double> furrowAt(const Land& land, double x, double z) {
  const Field* f = fieldAt(land, x, z);
  if (!f) return std::nullopt;
  const Kept* k = keptOf(land);
  return k->steps ? along(land, *k->steps, x, z) : f->turn;
}
const List<const Field*>& parcelsOf(const Land& land) {
  static const List<const Field*> nothing;
  Kept* const k = keptOf(land);
  if (!k) return nothing;
  // (a land without works has a list of them that may be nobody's)
  const Side& side = land.laid.empty() ? land.side : land.laid.side();
  if (const Told* t = side.find<Told>(); t && t->k.get() == k) return t->list;
  if (k->steps) {
    const Lie& l = lieOf(land);
    for (const auto& [step, f] : k->steps->kept) {
      if (!f->outline.empty()) continue;
      List<Ring> all = traced(l, *k->steps, *f, step);
      if (all.empty()) continue;
      f->outline = std::move(all[0]), f->box = boxOf(f->outline);
      // (a step that comes round a hill twice is two fields to a game)
      for (std::size_t n = 1; n < all.size(); n++) {
        Field g = *f;
        g.id = f->id + "." + std::to_string(n), g.box = boxOf(all[n]), g.outline = std::move(all[n]);
        k->fields.push_back(std::move(g));
      }
    }
  }
  Buckets<CutPtr> cuts;
  for (const auto& l : land.laid) for (const CutPtr& c : cutsOf(*l)) cuts.put(c->box, c);
  Told out;
  out.k = land.side.find<Mine>()->k;
  for (const Field& f : k->fields) {
    if (f.outline.empty()) continue;
    List<CutPtr> near;
    if (!cuts.lists.empty()) for (int i = bucket(f.box[0]); i <= bucket(f.box[2]); i++) for (int j = bucket(f.box[1]); j <= bucket(f.box[3]); j++) for (const CutPtr& c : cuts.of(key(i, j))) if (meets(c->box, f.box) && !includes(near, c)) near.push_back(c);
    if (near.empty()) {
      out.list.push_back(&f);
      continue;
    }
    // (to clip is dear, and one more house in a town is by few of its fields)
    const Left* had = f.side.find<Left>();
    if (!had || had->by != near) {
      Left left;
      // (`f` itself is nobody's to let go of here: it lies in what `Told` holds)
      if (const Opt<List<Ring>> cut = without(f.outline, map(near, [](const CutPtr& c) { return c->poly; })); !cut) left.of.push_back(FieldPtr(FieldPtr(), &f));
      else for (std::size_t n = 0; n < cut->size(); n++) {
        const Ring& r = (*cut)[n];
        auto g = std::make_shared<Field>(f);
        if (n) g->id = f.id + "/" + std::to_string(n);
        g->outline = r, g->box = boxOf(r), g->gates = filter(f.gates, [&](const Gate& gate) { return within(r, gate.at[0], gate.at[1], EDGE, true) < EDGE; });
        left.of.push_back(std::move(g));
      }
      left.by = std::move(near), had = &f.side.put<Left>(std::move(left));
    }
    for (const FieldPtr& g : had->of) out.held.push_back(g), out.list.push_back(g.get());
  }
  return side.put<Told>(std::move(out)).list;
}

}  // namespace env::fields
