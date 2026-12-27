#include "sample.h"
#include <list>
#include "../catalogue/biomes.h"
#include "../planning/check.h"
#include "../request.h"
#include "../sky/lying.h"
#include "beyond.h"
#include "raster.h"
#include "rivers.h"
#include "rock.h"

namespace env::land {
namespace {
constexpr double BUCKET = 32;
int64_t cellOf(double i, double j) { return static_cast<int64_t>((i + 4096) * 8192 + j + 4096); }
int64_t keyOf(double x, double z) { return cellOf(floor(x / BUCKET), floor(z / BUCKET)); }
template <class F> void buckets(const Rect& r, F&& f) {
  for (double i = floor(r[0] / BUCKET); i <= floor(r[2] / BUCKET); i++) for (double j = floor(r[1] / BUCKET); j <= floor(r[3] / BUCKET); j++) f(cellOf(i, j));
}
/** Lists found by the square a place is in. */
template <class T> struct Buckets : std::unordered_map<int64_t, List<T>> {
  const List<T>* at(double x, double z) const {
    if (this->empty()) return nullptr;
    const auto it = this->find(keyOf(x, z));
    return it == this->end() ? nullptr : &it->second;
  }
};
/** Adds a stretch of a line to those of a list, growing the last if it goes on from there. */
void stretch(List<int>& runs, int from, int to) {
  if (!runs.empty() && runs.back() == from) runs.back() = to;
  else runs.push_back(from), runs.push_back(to);
}

// ---- what the rasters and the rivers give --------------------------------------------------------------------
struct Near { int n = 0; List<int> runs; };
using Bodies = List<uint16_t>;
struct Wild {
  /** The land without its works; its heights are those this is kept beside, and do not count as its own. */
  Land land;
  /** The small unevenness of soft ground: its octaves, and how many swells of each to a metre. */
  List<Gradient2> octaves;
  Doubles fine;
  /** What the bare rock is cut into, and four numbers to each point of the raster: how high soft ground swells there, how much of it is rock, and how the ground rises along x and z, evened a little. */
  Rockwork rock;
  Floats lie;
  bool icy = false;
  Bodies body;
  /** The water each point stands over, farther up the rock beside it than `Land.body` goes. */
  Bodies over;
  /** How far down the rock by a river may be cut. */
  Floats least;
  List<Stream> streams;
  Buckets<Near> near;
  /** The least tide at which the sea comes to a point of the raster, made when a tide is first asked about. */
  mutable Opt<Floats> tides;
};

/** How uneven ground of a surface is beside turf: sand is laid smooth by wind and water, fields by the plough. */
double unevenOf(const Str& id) {
  static const Named<double> UNEVEN{{"sand", 0.15}, {"wetsand", 0.05}, {"dune", 0.15}, {"coral", 0.15}, {"blacksand", 0.2}, {"salt", 0.03}, {"cracked", 0.2}, {"mud", 0.3}, {"paddy", 0}, {"plough", 0.2}, {"wheat", 0.2}, {"pasture", 0.5}, {"snow", 0.4}, {"firn", 0.4}, {"glacier", 0.6}, {"ash", 0.6}, {"regolith", 0.8}, {"rust", 0.6}, {"seabed", 0.4}, {"gravel", 0.6}, {"lichen", 1.3}, {"heath", 1.3}, {"peat", 1.2}, {"scree", 1.6}};
  return UNEVEN.get(id, 1);
}

double levelOf(const Land& land, int body) {
  if (body == NONE) return DRY;
  if (body == SEA) return 0;
  const std::size_t n = static_cast<std::size_t>(body - LAKE);
  return n < land.lakes.size() ? land.lakes[n].level : DRY;
}

/** The height with two points more all round, of the country past the edge: how the ground lies at the edge is how it goes on over it. */
Floats rimmed(const Land& land) {
  const int nx = land.nx, nz = land.nz, w = nx + 4;
  const double cell = land.cell;
  const V2 size = land.model->size;
  Floats out(static_cast<std::size_t>(w) * (nz + 4));
  const auto at = [&](int i, int j) -> double { return land.height[j * nx + i]; };
  for (int j = -2, k = 0; j < nz + 2; j++) for (int i = -2; i < nx + 2; i++, k++) {
    const int a = clamp(i, 0, nx - 1), b = clamp(j, 0, nz - 1);
    // (where nothing is known of it, as it was going; and the rock under the ice, as here)
    out[k] = a == i && b == j ? at(i, j) : land.beyond ? beyondAt(land, i * cell - size[0] / 2, j * cell - size[1] / 2) - land.ice[b * nx + a] : 2 * at(a, b) - at(clamp(2 * a - i, 0, nx - 1), clamp(2 * b - j, 0, nz - 1));
  }
  return out;
}
Floats lieOf(const Land& land) {
  const int nx = land.nx, nz = land.nz, wide = nx + 4;
  const double cell = land.cell, kept = land.model->use ? land.model->use->share : 0;
  const Floats h = rimmed(land), even = blur(h, wide, nz + 4, 1, 1);
  Floats out(static_cast<std::size_t>(nx) * nz * 4);
  const Doubles of = map(land.model->kinds, [](const Kind& k) {
    double s = 0, t = 0;
    for (const auto& [id, share] : catalogue::biomeOf(k.biome).floor) s += unevenOf(id) * share, t += share;
    return t != 0 ? s / t : 1.0;
  });
  for (int j = 0, k = 0; j < nz; j++)
    for (int i = 0; i < nx; i++, k++) {
      const int p = (j + 2) * wide + i + 2;
      const double dx = (even[p + 1] - even[p - 1]) / (2 * cell), dz = (even[p + wide] - even[p - wide]) / (2 * cell), slope = sqrt(dx * dx + dz * dz), bald = 1 - clamp(land.soil[k] / 0.8), level = levelOf(land, land.body[k]);
      // (still where the water's edge runs, so that a shore is a line and not a string of puddles)
      const double shore = level == DRY ? 1 : smooth(0.1, 1.6, abs(h[p] - level)), tame = (land.kind[k] < of.size() ? of[land.kind[k]] : 1) * (1 - 0.7 * kept * (1 - smooth(0.06, 0.2, slope)));
      // (the brink of a wall is as level as what lies behind it: the least of the ways it goes down or up says how much of a face it is)
      const double y = h[p], a = min(abs(y - h[p - 1]), abs(y - h[p + 1])), b = min(abs(y - h[p - wide]), abs(y - h[p + wide])), face = sqrt(a * a + b * b) / cell;
      out[k * 4 + 2] = dx, out[k * 4 + 3] = dz;
      // (ice is as smooth as it lies, whatever is under it)
      if (land.ice[k] > 0) continue;
      out[k * 4] = 0.012 * tame * shore * (1 - bald);
      out[k * 4 + 1] = min(1, 0.5 + tame) * (0.2 + 0.8 * shore) * bald * max(smooth(0.02, 0.45, face), 0.5 * smooth(0.4, 0.1, slope));
    }
  return out;
}
/**
 * The raster of bodies with what is no part of them left out: `Land.body` goes on under the banks, and past a thin bank, below
 * the lip of an outlet or behind a dyke, there is ground lower than the water that the water does not come to.
 */
Bodies joined(const Land& land) {
  const int nx = land.nx, nz = land.nz, N = nx * nz;
  const double cell = land.cell;
  const auto &body = land.body.list();
  const Floats& h = land.height.list();
  Bodies out = body;
  const int far = max(2, static_cast<int>(ceil(24 / cell)));
  Bytes hang(N);
  List<int> list;
  const auto level = [&](int b) { return b == SEA ? 0.0 : land.lakes[b - LAKE].level; };
  const auto under = [&](int k) { return body[k] != NONE && h[k] < level(body[k]); };
  const auto round = [&](int k, auto&& f) {
    const int i = k % nx, j = (k - i) / nx;
    for (int b = max(0, j - 1); b <= min(nz - 1, j + 1); b++) for (int a = max(0, i - 1); a <= min(nx - 1, i + 1); a++) if (a != i || b != j) f(b * nx + a);
  };
  const auto flood = [&] {
    for (std::size_t c = 0; c < list.size(); c++) {
      const int k = list[c];
      round(k, [&](int q) { if (!hang[q] && body[q] == body[k] && under(q)) hang[q] = 1, list.push_back(q); });
    }
  };
  const auto seed = [&](int k) { if (!hang[k] && under(k)) hang[k] = 1, list.push_back(k); };
  for (int i = 0; i < nx; i++) for (const int k : {i, (nz - 1) * nx + i}) if (body[k] == SEA) seed(k);
  for (int j = 0; j < nz; j++) for (const int k : {j * nx, j * nx + nx - 1}) if (body[k] == SEA) seed(k);
  for (std::size_t n = 0; n < land.lakes.size(); n++) {
    const Lake& l = land.lakes[n];
    const int i = static_cast<int>(clamp(env::round((l.middle[0] + land.model->size[0] / 2) / cell), 0, nx - 1)), j = static_cast<int>(clamp(env::round((l.middle[1] + land.model->size[1] / 2) / cell), 0, nz - 1));
    if (body[j * nx + i] == LAKE + static_cast<int>(n)) seed(j * nx + i);
  }
  flood();
  // what lies farther from the rest than a bank goes is water of its own (a lagoon behind its reef), and stays
  Bytes steps(N, 255);
  List<int> edge = list;
  for (const int k : edge) steps[k] = 0;
  for (int d = 1; d <= far; d++) {
    List<int> next;
    for (const int k : edge) round(k, [&](int q) { if (steps[q] == 255) steps[q] = toByte(d), next.push_back(q); });
    edge = std::move(next);
  }
  list.clear();
  for (int k = 0; k < N; k++) if (steps[k] == 255) seed(k);
  flood();
  for (int k = 0; k < N; k++) if (!hang[k] && under(k)) out[k] = NONE;
  // and a rim that goes down on its other side has the water on this side only (a square with wet ground at a corner is the water's all
  // the same, and what lies between points of a rim by a cliff dips under them)
  for (int k = 0; k < N; k++) {
    if (body[k] != NONE && hang[k]) continue;
    const int i = k % nx, j = (k - i) / nx;
    for (int b = max(0, j - 2); b <= min(nz - 1, j + 2); b++) for (int a = max(0, i - 2); a <= min(nx - 1, i + 2); a++) {
      const int q = b * nx + a;
      if (out[q] != NONE && !hang[q] && h[k] < level(body[q])) out[q] = NONE;
    }
  }
  return out;
}
Bodies overOf(const Land& land) {
  const int nx = land.nx, nz = land.nz;
  const Floats& h = land.height.list();
  Bodies out = land.body.list();
  const auto level = [&](int b) { return b == SEA ? 0.0 : land.lakes[b - LAKE].level; };
  List<int> front;
  for (int k = 0; k < static_cast<int>(out.size()); k++) if (out[k] != NONE && h[k] >= level(out[k])) front.push_back(k);
  for (int pass = static_cast<int>(ceil(56 / land.cell)); pass > 0 && !front.empty(); pass--) {
    List<int> next;
    for (const int k : front) {
      const int i = k % nx, j = (k - i) / nx;
      const double y = level(out[k]);
      for (int b = max(0, j - 1); b <= min(nz - 1, j + 1); b++) for (int a = max(0, i - 1); a <= min(nx - 1, i + 1); a++) {
        const int q = b * nx + a;
        if (out[q] == NONE && h[q] >= y && h[q] < y + 60) out[q] = out[k], next.push_back(q);
      }
    }
    front = std::move(next);
  }
  return out;
}
Stream streamOf(const Land& land, const River& r) {
  const int n = static_cast<int>(r.line.size());
  const double step = land.step;
  Bed bed = bedOf(r, step);
  Stream s;
  s.river = &r;
  s.x = map(r.line, [](const V2& p) { return p[0]; }), s.z = map(r.line, [](const V2& p) { return p[1]; });
  s.at = std::move(bed.at), s.half = std::move(bed.half), s.depth = std::move(bed.depth);
  s.bank = map(r.bank.list(), [&](double b) { return max(b, step * 3.2); });
  s.leg = Bytes(n);
  s.from = Doubles(r.level.begin(), r.level.end()), s.to = Doubles(n);
  for (int i = 0; i < n; i++) s.to[i] = r.level[min(n - 1, i + 1)];
  for (const River::Fall& f : r.falls) {
    if (f.at + 1 >= n) continue;
    if (f.at) s.to[f.at - 1] = f.top;
    s.from[f.at] = s.to[f.at] = f.foot;
    for (int i = f.at; i < n; i++) s.leg[i]++;
  }
  return s;
}
/** How low the clefts of rock may go by a river: not under its water as far as ten metres off its edge, and from there down at a slope. Else it would run along a dam between two pits. */
Floats leastOf(const Land& land) {
  const int nx = land.nx, nz = land.nz;
  const double cell = land.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  Floats out(static_cast<std::size_t>(nx) * nz, -1e9), off(static_cast<std::size_t>(nx) * nz, 22);
  for (const River& v0 : land.rivers) for (std::size_t i = 0; i < v0.line.size(); i++) {
    const double u = v0.line[i][0] / cell + hx, v = v0.line[i][1] / cell + hz, half = max(0, v0.width[i] / 2 - 2), r = (22 + half) / cell;
    for (int b = static_cast<int>(max(0, ceil(v - r))); b <= min(nz - 1, v + r); b++) for (int a = static_cast<int>(max(0, ceil(u - r))); a <= min(nx - 1, u + r); a++) {
      const int k = b * nx + a;
      const double d = max(0, sqrt((a - u) * (a - u) + (b - v) * (b - v)) * cell - half);
      if (d < off[k]) off[k] = d, out[k] = v0.level[i] - max(0, d - 10);
    }
  }
  return out;
}
/** The stone most of its bare rock is of. */
Str stoneOf(const Land& land) {
  const auto& kinds = land.model->kinds;
  Doubles many(kinds.size());
  for (std::size_t k = 0; k < land.kind.size(); k += 3) if (land.soil[k] < 0.4 && land.kind[k] < many.size()) many[land.kind[k]]++;
  Named<double> all;
  for (std::size_t i = 0; i < kinds.size(); i++) all[kinds[i].stone] += many[i];
  Str best = kinds.empty() ? Str() : kinds[0].stone;
  double most = 0;
  for (const auto& [id, n] : all) if (n > most) most = n, best = id;
  return best;
}
struct WildBy { std::shared_ptr<const Wild> wild; };
bool sameBeyond(const Opt<Land::Beyond>& a, const Opt<Land::Beyond>& b) { return a.has_value() == b.has_value() && (!a || a->height.same(b->height)); }
const std::shared_ptr<const Wild>& wildOf(const Land& land) {
  // (the same rasters and rivers under another list of works give the same)
  if (const WildBy* known = land.height.side().find<WildBy>()) {
    const Land& was = known->wild->land;
    if (was.rivers.same(land.rivers) && was.lakes.same(land.lakes) && was.body.same(land.body) && was.ice.same(land.ice) && was.soil.same(land.soil) && was.kind.same(land.kind) && sameBeyond(was.beyond, land.beyond) && was.step == land.step && was.model->seed == land.model->seed) return known->wild;
  }
  const auto made = std::make_shared<Wild>();
  Wild& w = *made;
  w.land = land, w.land.height = land.height.unowned(), w.land.laid = {};
  const double cell = land.cell, step = land.step, seed = land.model->seed;
  w.rock = rockworkOf(seed, stoneOf(land), cell, step, clayOf(*land.model));
  w.lie = lieOf(w.land), w.least = leastOf(land), w.icy = some(land.ice, [](double v) { return v > 0; }), w.body = joined(land), w.over = overOf(land);
  // from the lengths the raster leaves out down to what the lattice can carry
  const uint32_t bumps = hash(seed, "bumps");
  double l = max(10, cell * 3);
  for (int k = 0; k < 5 && (k < 1 || l > step * 3.5); l /= 2.03, k++) w.octaves.push_back(noise2(bumps + static_cast<uint32_t>(k * 7919))), w.fine.push_back(1 / l);
  for (const River& r : w.land.rivers) if (r.line.size() > 1) w.streams.push_back(streamOf(land, r));
  std::unordered_map<Str, int> number;
  for (std::size_t n = 0; n < w.streams.size(); n++) number[w.streams[n].river->id] = static_cast<int>(n);
  for (int n = 0; n < static_cast<int>(w.streams.size()); n++) {
    Stream& s = w.streams[n];
    const auto into = [&](int t) { const auto it = number.find(w.streams[t].river->into); return it == number.end() ? -1 : it->second; };
    s.into = into(n);
    int t = n, c = 0;
    while (w.streams[t].river->into != "sea" && into(t) >= 0 && c++ < 64) t = into(t);
    s.tidal = w.streams[t].river->into == "sea";
    for (int i = 0; i + 1 < static_cast<int>(s.x.size()); i++) {
      const double reach = max(s.half[i], s.half[i + 1]) + max(s.half[i], s.half[i + 1], s.bank[i], s.bank[i + 1]) + step * 2;
      buckets({min(s.x[i], s.x[i + 1]) - reach, min(s.z[i], s.z[i + 1]) - reach, max(s.x[i], s.x[i + 1]) + reach, max(s.z[i], s.z[i + 1]) + reach}, [&](int64_t k) {
        auto& list = w.near[k];
        if (list.empty() || list.back().n != n) list.push_back({n, {}});
        stretch(list.back().runs, i, i + 1);
      });
    }
  }
  return land.height.side().put<WildBy>({made}).wild;
}

/** The rivers near a place, one hit to each: eight never meet. */
struct Hits {
  int n = 0;
  std::array<Hit, 8> at;
};
/** Every river near a place. A little past the banks they are told too. */
void hitsIn(const Wild& w, const List<Near>& list, double px, double pz, Hits& hits) {
  const double step = w.land.step;
  int n = 0;
  for (std::size_t q = 0; q < list.size() && n < static_cast<int>(hits.at.size()); q++) {
    const Stream& s = w.streams[list[q].n];
    const List<int>& runs = list[q].runs;
    const double *x = s.x.data(), *z = s.z.data();
    double best = INF, bt = 0;
    int bi = 0;
    for (std::size_t r = 0; r < runs.size(); r += 2)
      for (int i = runs[r]; i < runs[r + 1]; i++) {
        const double ax = x[i], az = z[i], dx = x[i + 1] - ax, dz = z[i + 1] - az, l2 = dx * dx + dz * dz, qx = px - ax, qz = pz - az;
        double t = l2 > 0 ? (qx * dx + qz * dz) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const double ex = qx - dx * t, ez = qz - dz * t, f = ex * ex + ez * ez;
        if (f < best) best = f, bi = i, bt = t;
      }
    Hit& h = hits.at[n];
    const int a = bi, b = bi + 1;
    h.half = lerp(s.half[a], s.half[b], bt);
    h.bank = lerp(s.bank[a], s.bank[b], bt);
    h.far = sqrt(best);
    h.off = h.far - h.half;
    if (h.off > max(h.half, h.bank) + step * 2) continue;
    h.n = list[q].n, h.s = &s, h.i = bi, h.t = bt, h.level = lerp(s.from[a], s.to[a], bt), h.depth = lerp(s.depth[a], s.depth[b], bt);
    n++;
  }
  // one that runs into another comes to the other's level by the time it is in it, under its last fall (`graded` has it so along its line)
  for (int a = 0; a < n && n > 1; a++)
    for (int b = 0; b < n; b++) {
      Hit& p = hits.at[a];
      const Hit& m = hits.at[b];
      if (p.s->into != m.n || p.level <= m.level || p.s->leg[p.i] != p.s->leg.back()) continue;
      // (and as far as the other is told of at all, that goes over into nothing)
      const double t = m.off / (max(m.half, m.bank) + step * 2);
      if (t < 1) p.level = min(p.level, m.level + (m.off <= 0 ? 0 : above(m.off) / (1 - t * t * t * t)));
    }
  hits.n = n;
}
Hits hitsAt(const Wild& w, double x, double z) {
  Hits hits;
  if (const auto* list = w.near.at(x, z)) hitsIn(w, *list, x, z, hits);
  return hits;
}

int bodyOf(const Wild& w, double x, double z, const Bodies& b) {
  const Land& land = w.land;
  const int nx = land.nx, nz = land.nz;
  const double u = (x + land.model->size[0] / 2) / land.cell, v = (z + land.model->size[1] / 2) / land.cell;
  if (u < 0 || v < 0 || u > nx - 1 || v > nz - 1) {
    if (!land.beyond) return land.model->waters.sea ? SEA : NONE;
    const Land::Beyond& o = *land.beyond;
    const int i = static_cast<int>(clamp(round(x / o.cell + (o.nx - 1) / 2.0), 0, o.nx - 1)), j = static_cast<int>(clamp(round(z / o.cell + (o.nz - 1) / 2.0), 0, o.nz - 1));
    return o.body[j * o.nx + i];
  }
  const int i = min(static_cast<int>(u), nx - 2), j = min(static_cast<int>(v), nz - 2), k = j * nx + i;
  const double s = u - i, t = v - j;
  const int a = b[k], c = b[k + 1], d = b[k + nx], e = b[k + nx + 1];
  // (the same at all four points, as nearly everywhere)
  if (a == c && a == d && a == e) return a;
  int best = NONE;
  double far = INF;
  for (int q = 0; q < 4; q++) {
    const int m = q == 0 ? a : q == 1 ? c : q == 2 ? d : e;
    const double p = s - (q & 1), r = t - (q >> 1), f = p * p + r * r;
    if (m != NONE && f < far) far = f, best = m;
  }
  return best;
}
int bodyOf(const Wild& w, double x, double z) { return bodyOf(w, x, z, w.body); }
/** The same for a place by a river: past the edge that is what it is at the edge, so that the bed of a river that leaves goes on as it was. */
int nearBody(const Wild& w, double x, double z) {
  const double a = w.land.model->size[0], b = w.land.model->size[1];
  return bodyOf(w, clamp(x, -a / 2, a / 2), clamp(z, -b / 2, b / 2));
}

/** How far the ground beside a river that stands higher than it is banked up over its water, and to how many steps of the lattice from its edge. */
constexpr double FREE = 0.2, CREST = 1.6;
/** How far below a lake a river that leaves it runs, before the lake is behind it. */
constexpr double LEFT = 0.1;
/** How thick the ice is at a place in points of the raster. */
double iceWithin(const Land& land, double u, double v) { return linear(land.ice, land.nx, land.nz, u, v) <= 0 ? 0 : max(0, cubic(land.ice, land.nx, land.nz, u, v)); }
/** The raster with its small unevenness, before any river. */
double bare(const Wild& w, double x, double z) {
  const Land& land = w.land;
  const int nx = land.nx, nz = land.nz;
  const double cell = land.cell, u = (x + land.model->size[0] / 2) / cell, v = (z + land.model->size[1] / 2) / cell;
  const bool off = u < 0 || v < 0 || u > nx - 1 || v > nz - 1;
  double h = off ? beyondAt(land, x, z) : cubic(land.height, nx, nz, u, v), under = 0, near = 1;
  // (past the edge the ice is in the height, and the rock is soon as smooth as so coarse a raster has it)
  if (off) under = w.icy ? iceWithin(land, clamp(u, 0, nx - 1), clamp(v, 0, nz - 1)) : 0, near = 1 - smooth(0, 90, len(u - clamp(u, 0, nx - 1), v - clamp(v, 0, nz - 1)) * cell);
  const int i = static_cast<int>(clamp(floor(u), 0, nx - 2)), j = static_cast<int>(clamp(floor(v), 0, nz - 2)), g = j * nx + i;
  const double s = clamp(u - i), t = clamp(v - j), a = (1 - s) * (1 - t), b = s * (1 - t), c = (1 - s) * t, d = s * t;
  const F32 *k = w.lie.data() + static_cast<std::size_t>(g) * 4, *q = k + nx * 4;
  const double soft = k[0] * a + k[4] * b + q[0] * c + q[4] * d, hard = (k[1] * a + k[5] * b + q[1] * c + q[5] * d) * near;
  // turf swells, and bare rock stands in steps and ribs
  const double up = hard > 0.01 ? rockAt(w.rock, h - under, x, z, k[2] * a + k[6] * b + q[2] * c + q[6] * d, k[3] * a + k[7] * b + q[3] * c + q[7] * d, hard) : 0;
  if (soft > 1e-4) for (std::size_t o = 0; o < w.octaves.size(); o++) h += (w.octaves[o](x * w.fine[o], z * w.fine[o]) * soft) / w.fine[o];
  if (up > -0.1) return h + up;
  // (no cleft of a face goes down below the water beside it: it would be a well in the rock)
  const F32* least = w.least.data() + g;
  const double low = least[0] * a + least[1] * b + least[nx] * c + least[nx + 1] * d;
  if (h + up < low) return min(h, low);
  const double still = levelOf(land, bodyOf(w, x, z, w.over));
  return h > still && still > DRY / 2 ? max(h + up, still + min(h - still, 0.4)) : h + up;
}
double iceOf(const Wild& w, double x, double z) {
  const Land& land = w.land;
  const double u = (x + land.model->size[0] / 2) / land.cell, v = (z + land.model->size[1] / 2) / land.cell;
  return u < 0 || v < 0 || u > land.nx - 1 || v > land.nz - 1 ? 0 : iceWithin(land, u, v);
}
/** Rivers come down to a lake or the sea with the shore: over its last metre of height their level goes over into that of what they come to. */
void comeDown(Hits& hits, double still, double dry) {
  if (still < DRY / 2) return;
  const double t = smooth(still, still + 1, dry);
  for (int q = 0; q < hits.n; q++) if (hits.at[q].level > still) hits.at[q].level = lerp(still, hits.at[q].level, t);
}
/** A height of rock and earth with the ice that lies on it, and how much a bank of what is built may change it: nothing in a river and to the crest of its own bank, then more and more. */
struct Ground { double y = 0, ice = 0, room = INF; double top() const { return y + ice; } };
/** A height by the rivers near a place: under them their beds, beside them their banks. */
double banked(const Hits& hits, double still, double dry, double step, double& room) {
  double h = dry;
  const auto bed = [](const Hit& at) { const double r = (at.far / at.half) * (at.far / at.half); return at.level - at.depth * (1 - r) * (1 + 0.35 * r); };
  for (int q = 0; q < hits.n; q++) {
    // a bank comes down to the water, steepest at its edge
    const double off = hits.at[q].off, bank = hits.at[q].bank, level = hits.at[q].level;
    if (off < bank) room = min(room, off <= step * CREST ? 0 : (1.2 * (off - step * CREST) * bank) / (bank - off));
    if (off < 0 || off >= bank || dry <= level) continue;
    const double r = 1 - off / bank;
    h = min(h, level + (dry - level) * (1 - r * r));
  }
  for (int q = 0; q < hits.n; q++) {
    // and holds the water in where the ground beside it is lower, unless that is a lake's or the sea's
    const double off = hits.at[q].off, bank = hits.at[q].bank, level = hits.at[q].level;
    if (off >= bank) continue;
    // (also where the bank of another that lies lower would cut into its own, or into its bed)
    if (off < 0) {
      if (h < dry) h = max(h, min(dry, bed(hits.at[q])));
      continue;
    }
    if (dry >= level + FREE) {
      const double r = 1 - off / bank, own = level + (dry - level) * (1 - r * r);
      if (h < own) h = max(h, lerp(min(own, level + FREE * smooth(0, step * 0.7, off)), h, smooth(step * CREST, bank, off)));
      continue;
    }
    const double crest = lerp(level + FREE * smooth(0, step * 0.7, off), dry, smooth(step * CREST, bank, off)), lift = still > DRY / 2 ? smooth(still, still + 0.4, dry) : 1;
    if (crest > dry) h = max(h, lerp(dry, crest, lift));
  }
  for (int q = 0; q < hits.n; q++) if (hits.at[q].off < 0) h = min(h, bed(hits.at[q]));
  return h;
}
/** The rock and earth as they were before anything was done to them: the raster, its small unevenness, and the beds of rivers. The ice on it is none in a river, which has melted its way through, and less on its banks. */
Ground wildest(const Wild& w, double x, double z) {
  const double dry = bare(w, x, z), over = w.icy ? iceOf(w, x, z) : 0;
  Ground g{dry, over, INF};
  const auto* list = w.near.at(x, z);
  if (!list) return g;
  Hits hits;
  hitsIn(w, *list, x, z, hits);
  if (hits.n == 0) return g;
  const double still = levelOf(w.land, nearBody(w, x, z)), step = w.land.step;
  comeDown(hits, still, dry + over);
  g.y = banked(hits, still, dry, step, g.room);
  if (over > 0) g.ice = max(0, banked(hits, still, dry + over, step, g.room) - g.y);
  return g;
}

// ---- with the works on it -------------------------------------------------------------------------------------
/** Dug water that lies side by side or joins, in the order it was laid, and how high each stands: the one level of a pool, a channel's at each point of its line; and what each is open to in the end, through others that are dug: `sea`, a lake, a river or nothing. */
struct Net {
  List<const Done*> all;
  std::unordered_map<const Done*, Doubles> at;
  std::unordered_map<const Done*, Opt<Str>> open;
  std::unordered_map<const Done*, double> low;
};
/** A place by dug water where it may run out: where on its line that is, how high it may stand for the ground there, and the other water there, if any, that it may stand as high as; `end`, if that is a channel joined to it, by which end (0 or 1), else -1. */
struct Breach { int i = 0; double t = 0, y = 0; Opt<Dug> by; int end = -1; };
/** Tiles that were made, the one asked for last at the end. */
struct Tiles {
  using One = std::pair<int64_t, Shared<F32>>;
  std::list<One> all;
  std::unordered_map<int64_t, std::list<One>::iterator> at;
  bool has(int64_t k) const { return at.contains(k); }
  /** Takes one out. */
  Opt<Shared<F32>> take(int64_t k) {
    const auto it = at.find(k);
    if (it == at.end()) return {};
    Shared<F32> f = it->second->second;
    all.erase(it->second), at.erase(it);
    return f;
  }
  void put(int64_t k, Shared<F32> f) { all.push_back(One(k, std::move(f))), at[k] = std::prev(all.end()); }
  void dropFirst() { at.erase(all.front().first), all.pop_front(); }
};
struct Index {
  std::shared_ptr<const Wild> wild;
  /** The works it is of, so that one kept beside a land that has got others since is not taken for its own. */
  LaidList of;
  List<std::shared_ptr<const Laid>> laid;
  /** Of each bucket: what changes heights, what cuts the ground, what holds water. */
  Buckets<const Piece*> acts;
  Buckets<const Done*> cuts;
  Buckets<const Piece*> wets;
  /** Every work in its order, and which it is. */
  List<const Done*> order;
  std::unordered_map<const Done*, int> number;
  /** All that `cuts` holds, once and in order, and the boxes of the pits among it; and what was made to shut them. */
  List<const Done*> holes;
  List<Rect> pits;
  std::deque<Done> lids;
  /** Tiles that were made, those that are walked apart from those seen from afar, each with a rim one point wide round it; and how often a tile not made yet was asked about. */
  Tiles walked, seen;
  std::unordered_map<int64_t, int> asked;
  /** Of what cuts the ground, whether water that was there before stands over it. */
  std::unordered_map<const Done*, bool> under;
  /** The pools and the wet channels, in their order, and how high those that were asked about stand. */
  List<const Done*> waters;
  std::unordered_map<const Done*, std::shared_ptr<const Net>> nets;
  /** Where each was found to run out: as long as nothing is laid near it that is so. */
  std::unordered_map<const Done*, List<Breach>> breaches;
  int64_t last = -1;
  Shared<F32> tile;
  /** While ice is asked about: how thick it is depends on what water it is on, which is asked here again. */
  bool freezing = false;
  explicit Index(std::shared_ptr<const Wild> w) : wild(std::move(w)) {}
  bool has(const Done* d) const { return number.contains(d); }
  int orderOf(const Done* d) const { return number.at(d); }
};
struct IndexBy { std::shared_ptr<Index> index; };
/** Which buckets a work reaches, and with which stretches of its line: the same in every land it is in. */
struct Reached { std::unordered_map<int64_t, Piece> at; };
/** The boxes it reaches, small enough to tell what is near a long one. */
struct Patches { List<Rect> all; };
const List<Rect>& patchesOf(const Done& d) {
  return d.laid->side.keep<Patches>([&] {
    Patches p;
    for (const Reach& q : boxesOf(d, 4)) if (std::isfinite(q.box[0])) p.all.push_back(q.box);
    return p;
  }).all;
}
const Reached& reachedOf(const Done& d) {
  return d.laid->side.keep<Reached>([&] {
    Reached r;
    for (const Reach& q : boxesOf(d, 1)) if (std::isfinite(q.box[0])) buckets(q.box, [&](int64_t k) {
      Piece& p = r.at[k];
      p.done = &d;
      if (q.to > q.from) stretch(p.runs, q.from, q.to);
    });
    return r;
  });
}
const List<int>& runsAt(const Done& d, double x, double z) {
  static const List<int> none;
  const Reached& r = reachedOf(d);
  const auto it = r.at.find(keyOf(x, z));
  return it == r.at.end() ? none : it->second.runs;
}
bool nearTo(const Done& a, const Done& b) {
  return meets(a.laid->box, b.laid->box) && some(patchesOf(a), [&](const Rect& p) { return meets(p, b.laid->box) && some(patchesOf(b), [&](const Rect& q) { return meets(p, q); }); });
}
bool tiedTo(const Done& a, const Done& b) {
  const Str& id = b.laid->work.id;
  return a.laid->tied == id || (a.laid->joins && ((*a.laid->joins)[0] == id || (*a.laid->joins)[1] == id));
}
/** Whether what is done to one may tell in how high the other stands. */
bool linked(const Done& a, const Done& b) { return nearTo(a, b) || tiedTo(a, b) || tiedTo(b, a); }
/** Whether a work does anything to the ground or to water. */
bool moves(const Done& d) { return d.shapes || d.cuts || d.wets; }
void enlist(Index& x, const std::shared_ptr<const Laid>& l) {
  const Done& d = ready(*l, x.wild->land.step);
  x.laid.push_back(l);
  x.number.emplace(&d, static_cast<int>(x.order.size())), x.order.push_back(&d);
  if (!moves(d)) return;
  List<const Done*> gone;
  std::unordered_set<const Net*> looked;
  for (const auto& [a, net] : x.nets) if (looked.insert(net.get()).second && some(net->all, [&](const Done* b) { return linked(*b, d); })) append(gone, net->all);
  for (const Done* a : gone) x.nets.erase(a);
  std::erase_if(x.breaches, [&](const auto& b) { return nearTo(*b.first, d); });
  const bool pit = l->work.as<work::Pit>();
  if (d.wets && !pit) x.waters.push_back(&d);
  if (d.cuts) x.holes.push_back(&d);
  else if (!x.pits.empty()) for (Done& made : lidsOf(d, x.pits)) {
    x.lids.push_back(std::move(made));
    const Done* lid = &x.lids.back();
    x.holes.push_back(lid), buckets(lid->laid->box, [&](int64_t k) { x.cuts[k].push_back(lid); });
  }
  if (pit) x.pits.push_back(l->box);
  for (const auto& [k, p] : reachedOf(d).at) {
    if (d.shapes) x.acts[k].push_back(&p);
    if (d.cuts) x.cuts[k].push_back(&d);
    if (d.wets) x.wets[k].push_back(&p);
  }
}
Index& indexOf(const Land& land) {
  if (const IndexBy* x = land.side.find<IndexBy>(); x && x->index->of.same(land.laid)) return *x->index;
  const auto x = std::make_shared<Index>(wildOf(land));
  x->of = land.laid;
  for (const auto& l : land.laid) enlist(*x, l);
  return *land.side.put<IndexBy>({x}).index;
}
/** The rock under ground of rock and ice that is `y` high now: ice is cut and filled as earth is, and where something goes down to the rock there is none left. */
Ground underIce(double rock, double y, double room) { rock = min(rock, y); return {rock, y - rock, room}; }
/** The rock and earth with what was done to them, but as if nothing had cut them: what goes on to the edge of a pit or of a wall. With `last`, as the works up to that one had it. */
Ground uncut(const Index& x, double px, double pz, int last = -1) {
  const Ground g = wildest(*x.wild, px, pz);
  const auto* list = x.acts.at(px, pz);
  if (!list) return g;
  const double top = g.top(), y = heighten(last >= 0 ? filter(*list, [&](const Piece* p) { return x.orderOf(p->done) <= last; }) : *list, top, px, pz, x.wild->land.step, g.room);
  return y == top ? g : g.ice > 0 ? underIce(g.y, y, g.room) : Ground{y, g.ice, g.room};
}
const List<const Done*>& cutsAt(const Index& x, double px, double pz) {
  static const List<const Done*> none;
  const auto* list = x.cuts.at(px, pz);
  return list ? *list : none;
}
const Done* cutOf(const Index& x, double px, double pz) {
  const auto* list = x.cuts.at(px, pz);
  return list ? cutAt(*list, px, pz) : nullptr;
}
bool walled(const Done* d) { return d && !d->laid->work.as<work::Pit>(); }
Ground bedIn(const Index& x, double px, double pz) {
  const Done* c = cutOf(x, px, pz);
  if (!walled(c)) return uncut(x, px, pz);
  const Ground g = wildest(*x.wild, px, pz);
  const double y = floorOf(*c);
  return g.ice > 0 ? underIce(g.y, y, g.room) : Ground{y, g.ice, g.room};
}
double heightIn(const Index& x, double px, double pz) {
  const Done* c = cutOf(x, px, pz);
  return walled(c) ? floorOf(*c) : uncut(x, px, pz).top();
}
}  // namespace

List<OnRiver> riversAt(const Land& land, double x, double z) {
  const Hits hits = hitsAt(*indexOf(land).wild, x, z);
  List<OnRiver> out;
  for (int q = 0; q < hits.n; q++) {
    const Hit& h = hits.at[q];
    const River& r = *h.s->river;
    const int i = h.i;
    const double dx = h.s->x[i + 1] - h.s->x[i], dz = h.s->z[i + 1] - h.s->z[i], l = either(len(dx, dz), 1);
    if (h.off < h.bank) out.push_back({.river = &r, .far = h.far, .at = i + h.t, .level = h.level, .width = h.half * 2, .bank = h.bank, .depth = h.depth, .way = {dx / l, dz / l}, .speed = lerp(r.speed[i], r.speed[i + 1], h.t)});
  }
  sort(out, [](const OnRiver& a, const OnRiver& b) { return a.far - a.width / 2 - (b.far - b.width / 2); });
  return out;
}
Opt<OnRiver> riverAt(const Land& land, double x, double z) {
  const auto all = riversAt(land, x, z);
  return all.empty() ? Opt<OnRiver>() : all[0];
}
int bodyAt(const Land& land, double x, double z) { return bodyOf(*indexOf(land).wild, x, z); }
double ledgeAt(const Land& land, double x, double z) {
  const Wild& w = *indexOf(land).wild;
  const int nx = land.nx, nz = land.nz;
  const double u = clamp((x + land.model->size[0] / 2) / land.cell, 0, nx - 1), v = clamp((z + land.model->size[1] / 2) / land.cell, 0, nz - 1);
  const F32* k = w.lie.data() + static_cast<std::size_t>(static_cast<int>(round(v)) * nx + static_cast<int>(round(u))) * 4;
  const double slope = len(k[2], k[3]), on = k[1] * smooth(0.3, 0.75, slope);
  return on < 0.05 ? 1 : lerp(1, treadAt(w.rock, cubic(land.height, nx, nz, u, v), x, z), on);
}
double wildAt(const Land& land, double x, double z) { return wildest(*indexOf(land).wild, x, z).y; }
double wildIceAt(const Land& land, double x, double z) { return wildest(*indexOf(land).wild, x, z).top(); }
double bedAt(const Land& land, double x, double z) { return bedIn(indexOf(land), x, z).y; }
double iceAt(const Land& land, double x, double z) { return bedIn(indexOf(land), x, z).ice; }
double heightAt(const Land& land, double x, double z) { return heightIn(indexOf(land), x, z); }

// ---- the lattice ----------------------------------------------------------------------------------------------
namespace {
bool buriedIn(const Index& x, const Stream& s, int i) { return uncut(x, s.x[i], s.z[i]).y > s.river->level[i] + 0.02; }
/** The height at a point of a lattice of squares `s` metres wide: well inside a wall it is the floor; near one, the ground outside, which the wall's own line cuts. */
double pointIn(const Index& x, double px, double pz, double s) {
  const Done* c = cutOf(x, px, pz);
  return walled(c) && offFlat(c->ring, px, pz) < -1.5 * s ? floorOf(*c) : uncut(x, px, pz).top();
}
/**
 * How the ground pressed down for a river comes up again: from so many squares off the water by so much a metre, and what is steeper has its own
 * height back so many squares past those that must lie low. Were it low as far as those and all there past them, each step of the river's way
 * would fall between two rows of points, and a steep bank would be a row of teeth.
 */
constexpr double START = 0.3, GRADE = 0.5, SLOPES = 1.5;
void press(const Index& x, double s, int i0, int j0, int mi, int mj, Floats& out) {
  const Land& land = x.wild->land;
  const double diag = s * 1.45, most = diag + s * SLOPES, sunk = 0.1 + 0.12 * s;
  const Rect r{i0 * s, j0 * s, (i0 + mi - 1) * s, (j0 + mj - 1) * s};
  Floats near, low;
  // (whether its water can be seen goes by the land as it was before anything was laid over it, as TypeScript has it: `buried` of the land the rasters are of)
  const auto shut = [&](const Stream& st, int i) { return wildest(*x.wild, st.x[i], st.z[i]).y > st.river->level[i] + 0.02; };
  for (const Stream& st : x.wild->streams) {
    const int n = min(static_cast<int>(st.x.size()), slimTo(st, s) + 1);
    for (int c = 0; c + 1 < n; c += 16) {
      const int to = min(n - 1, c + 16);
      double x0 = INF, z0 = INF, x1 = -INF, z1 = -INF, half = 0;
      for (int i = c; i <= to; i++) x0 = min(x0, st.x[i]), x1 = max(x1, st.x[i]), z0 = min(z0, st.z[i]), z1 = max(z1, st.z[i]), half = max(half, st.half[i]);
      if (x0 - half - most > r[2] || x1 + half + most < r[0] || z0 - half - most > r[3] || z1 + half + most < r[1]) continue;
      bool under = shut(st, c);
      for (int i = c, ahead = c; i < to; i++) {
        const bool was = under;
        under = shut(st, i + 1);
        if ((was && under) || st.leg[i] != (i ? st.leg[i - 1] : 0)) continue;
        if (ahead <= i) ahead = i + 1;
        while (ahead + 1 < n && st.at[ahead] < st.at[i + 1] + diag && st.leg[ahead] == st.leg[i]) ahead++;
        // (as low as the water a square farther down, so that no triangle that crosses it stands out of it)
        const double lo = st.river->level[ahead] - sunk, ax = st.x[i], az = st.z[i], bx = st.x[i + 1], bz = st.z[i + 1], h = max(st.half[i], st.half[i + 1]), d = h + most, dx = bx - ax, dz = bz - az, l2 = either(dx * dx + dz * dz, 1e-12);
        const int ia = static_cast<int>(max(0, ceil((min(ax, bx) - d) / s) - i0)), ib = static_cast<int>(min(mi - 1, floor((max(ax, bx) + d) / s) - i0)), ja = static_cast<int>(max(0, ceil((min(az, bz) - d) / s) - j0)), jb = static_cast<int>(min(mj - 1, floor((max(az, bz) + d) / s) - j0));
        for (int j = ja; j <= jb; j++)
          for (int q = ia; q <= ib; q++) {
            const int k = j * mi + q;
            const double px = (i0 + q) * s - ax, pz = (j0 + j) * s - az, t = clamp((px * dx + pz * dz) / l2), ex = px - dx * t, ez = pz - dz * t, far = sqrt(ex * ex + ez * ez) - h;
            if (far > most) continue;
            if (low.empty()) near = Floats(out.size(), most), low = Floats(out.size(), 1e9);
            // (each point goes by the stretch it is nearest to: above a fall it stays above)
            if (far <= near[k]) near[k] = max(far, 0), low[k] = far <= 0 ? min(low[k], lo) : lo;
          }
      }
    }
  }
  if (!low.empty()) for (int k = 0; k < static_cast<int>(out.size()); k++) if (out[k] > low[k]) {
    // (but by a shore not under the level of the sea, which would come up it)
    const double still = levelOf(land, bodyOf(*x.wild, (i0 + (k % mi)) * s, (j0 + k / mi) * s));
    const double down = out[k] > still ? max(low[k], still + 0.05) : double(low[k]), cap = down + GRADE * max(0, near[k] - s * START), t = smooth(diag, most, near[k]);
    if (out[k] > cap) out[k] = lerp(cap, out[k], t);
  }
}
void hold(const Index& x, double s, int i0, int j0, int mi, int mj, Floats& out) {
  const Rect r{i0 * s, j0 * s, (i0 + mi - 1) * s, (j0 + mj - 1) * s};
  Floats best;
  for (const Done* d : x.order) {
    const Rect& b = d->laid->box;
    const auto* level = d->laid->work.as<work::Level>();
    if (!level || d->cuts || !meets(b, r)) continue;
    if (best.empty()) best = Floats(out.size(), s * 1.5);
    const double margin = orElse(level->margin, 0);
    for (int j = static_cast<int>(max(0, ceil(b[1] / s) - j0)); j <= min(mj - 1, floor(b[3] / s) - j0); j++)
      for (int i = static_cast<int>(max(0, ceil(b[0] / s) - i0)); i <= min(mi - 1, floor(b[2] / s) - i0); i++) {
        const int k = j * mi + i;
        const double off = offFlat(d->ring, (i0 + i) * s, (j0 + j) * s) - margin;
        // (the nearest to a point has it: two houses side by side each keep their own height)
        if (off <= best[k]) best[k] = max(off, 0), out[k] = d->y;
      }
  }
}
Floats latticeIn(const Index& x, int level, int i0, int j0, int mi, int mj) {
  const double s = x.wild->land.step * (1 << level);
  Floats out(static_cast<std::size_t>(mi) * mj);
  for (int j = 0, k = 0; j < mj; j++) for (int i = 0; i < mi; i++, k++) out[k] = pointIn(x, (i0 + i) * s, (j0 + j) * s, s);
  if (level) press(x, s, i0, j0, mi, mj, out), hold(x, s, i0, j0, mi, mj, out);
  return out;
}
constexpr std::size_t WALKED = 700, SEEN = 300;
Shared<F32> rimmedIn(Index& x, const Tile& t) {
  const bool fine = t.level == 0;
  Tiles& kept = fine ? x.walked : x.seen;
  const int64_t k = fine ? cellOf(t.i, t.j) : cellOf(t.i, t.j) * 16 + t.level;
  // (the one asked for last goes last)
  Opt<Shared<F32>> f = kept.take(k);
  if (!f) {
    f = Shared<F32>(latticeIn(x, t.level, t.i * LATTICE - 1, t.j * LATTICE - 1, RIMMED, RIMMED));
    if (kept.all.size() >= (fine ? WALKED : SEEN)) kept.dropFirst();
    if (fine) x.asked.erase(k);
  }
  kept.put(k, *f);
  return *f;
}
/** The ground as its triangles lie, as if nothing had cut it. */
double latticeAt(Index& x, double px, double pz) {
  const double s = x.wild->land.step;
  const int i = static_cast<int>(floor(px / s)), j = static_cast<int>(floor(pz / s)), ti = static_cast<int>(floor(double(i) / LATTICE)), tj = static_cast<int>(floor(double(j) / LATTICE));
  const double u = px / s - i, v = pz / s - j;
  const int64_t k = cellOf(ti, tj);
  if (x.last != k) {
    if (!x.walked.has(k)) {
      // a tile is worth making for whoever keeps asking about it, and not for one who asks once
      int& asked = x.asked[k];
      if (asked + 1 < 256) {
        asked++;
        const auto g = [&](int a, int b) { return fround(pointIn(x, (i + a) * s, (j + b) * s, s)); };
        const double b = g(1, 0), c = g(0, 1);
        if (u + v < 1) {
          const double a = g(0, 0);
          return a + (b - a) * u + (c - a) * v;
        }
        const double d = g(1, 1);
        return d + (c - d) * (1 - u) + (b - d) * (1 - v);
      }
    }
    x.tile = rimmedIn(x, {0, ti, tj}), x.last = k;
  }
  const F32* t = x.tile.data() + (j - tj * LATTICE + 1) * RIMMED + i - ti * LATTICE + 1;
  const double b = t[1], c = t[RIMMED];
  if (u + v < 1) return t[0] + (b - t[0]) * u + (c - t[0]) * v;
  const double d = t[RIMMED + 1];
  return d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
struct Trimmed { Shared<F32> tile; };
const Ring* outlineOf(const Work& w) {
  if (const auto* k = w.as<work::Level>()) return &k->outline;
  if (const auto* k = w.as<work::Pit>()) return &k->outline;
  if (const auto* k = w.as<work::Pool>()) return &k->outline;
  return nullptr;
}
}  // namespace

Floats latticeOf(const Land& land, int level, int i0, int j0, int mi, int mj) { return latticeIn(indexOf(land), level, i0, j0, mi, mj); }
bool buried(const Land& land, const Stream& s, int i) { return buriedIn(indexOf(land), s, i); }
int slimTo(const Stream& s, double step) {
  if (const auto it = s.slim.find(step); it != s.slim.end()) return it->second;
  int i = static_cast<int>(s.x.size());
  while (i > 0 && s.half[i - 1] * 2 >= step * 3) i--;
  s.slim[step] = i;
  return i;
}
const List<Stream>& streamsOf(const Land& land) { return indexOf(land).wild->streams; }
Shared<F32> rimmedOf(const Land& land, const Tile& t) { return rimmedIn(indexOf(land), t); }
Shared<F32> tileOf(const Land& land, const Tile& t) {
  const Shared<F32> f = rimmedOf(land, t);
  return f.side().keep<Trimmed>([&] {
    constexpr int m = LATTICE + 1;
    Floats out;
    out.reserve(m * m);
    for (int j = 0; j < m; j++) out.insert(out.end(), f.begin() + (j + 1) * RIMMED + 1, f.begin() + (j + 1) * RIMMED + 1 + m);
    return Trimmed{std::move(out)};
  }).tile;
}
bool squareOpen(const Land& land, int i, int j) { return openAt(land, (i + 0.5) * land.step, (j + 0.5) * land.step); }
bool openAt(const Land& land, double x, double z) {
  const Done* c = cutOf(indexOf(land), x, z);
  return c && !walled(c);
}
List<const Done*> cutsIn(const Land& land, const Rect& r) { return filter(indexOf(land).holes, [&](const Done* d) { return meets(d->laid->box, r); }); }
double groundAt(const Land& land, double x, double z) {
  Index& ix = indexOf(land);
  const Done* c = cutOf(ix, x, z);
  return c ? floorOf(*c) : latticeAt(ix, x, z);
}
P3 normalAt(const Land& land, double x, double z, double e) {
  const Index& ix = indexOf(land);
  const double dx = (heightIn(ix, x + e, z) - heightIn(ix, x - e, z)) / (2 * e), dz = (heightIn(ix, x, z + e) - heightIn(ix, x, z - e)) / (2 * e), l = len(dx, 1, dz);
  return {-dx / l, 1 / l, -dz / l};
}
List<Wall> wallsOf(const Land& land, Call<bool(const Laid&)> wanted) {
  Index& x = indexOf(land);
  List<Wall> out;
  for (const Done* d : x.order) {
    const Work& w = d->laid->work;
    const auto* level = w.as<work::Level>();
    const auto* pool = w.as<work::Pool>();
    if (!d->cuts || (!level && !pool) || (wanted && !wanted(*d->laid))) continue;
    const Ring& outline = level ? level->outline : pool->outline;
    double area = 0;
    for (std::size_t i = 0; i < outline.size(); i++) {
      const V2 &a = outline[i], &b = outline[(i + 1) % outline.size()];
      area += a[0] * b[1] - b[0] * a[1];
    }
    Ring ring = area > 0 ? reversed(outline) : outline;
    ring.push_back(Ring::value_type(ring[0]));
    const Ring line = evenly(ring, min(2, land.step * 2));
    const double y = floorOf(*d);
    const Doubles g = map(line, [&](const V2& p) {
      // (just outside it: another level against this one has a height of its own)
      const Done* c = cutAt(filter(cutsAt(x, p[0], p[1]), [&](const Done* q) { return q != d && walled(q); }), p[0], p[1]);
      return c ? floorOf(*c) : latticeAt(x, p[0], p[1]);
    });
    Opt<Wall> run;
    for (std::size_t i = 0; i < line.size(); i++) {
      const char* holds = g[i] > y ? "land" : "work";
      const bool near = abs(g[i] - y) < 0.05;
      if (run && !near && run->holds == holds) run->line.push_back(line[i]), run->top.push_back(max(g[i], y)), run->foot.push_back(min(g[i], y));
      else {
        if (run && run->line.size() > 1) out.push_back(std::move(*run));
        run.reset();
        if (!near) run = Wall{.of = w.id, .surface = level ? *level->wall : *pool->wall, .line = {line[i]}, .closed = false, .top = {max(g[i], y)}, .foot = {min(g[i], y)}, .holds = holds};
      }
    }
    if (run && run->line.size() > 1) run->closed = run->line.size() == line.size(), out.push_back(std::move(*run));
  }
  return out;
}

// ---- water ------------------------------------------------------------------------------------------------------
namespace {
/** The least tide that brings the sea to each point of the raster by a way under water all along: 1e9 where none of 12 m does. */
const Floats& tidesOf(const Wild& w) {
  if (w.tides) return *w.tides;
  const int nx = w.land.nx, nz = w.land.nz, N = nx * nz;
  const Floats& h = w.land.height.list();
  Floats out(N, 1e9);
  List<List<int>> bins(97);
  for (int k = 0; k < N; k++) if (w.body[k] == SEA && h[k] < 0) out[k] = 0, bins[0].push_back(k);
  for (int b = 0; b < 97; b++)
    for (std::size_t c = 0; c < bins[b].size(); c++) {
      const int k = bins[b][c], i = k % nx, j = (k - i) / nx;
      if (ceil(out[k] * 8) < b) continue;
      for (int q = 0; q < 4; q++) {
        const int a = i + (q == 0 ? 1 : q == 1 ? -1 : 0), e = j + (q == 2 ? 1 : q == 3 ? -1 : 0), m = e * nx + a;
        if (a < 0 || e < 0 || a >= nx || e >= nz) continue;
        const double y = max(out[k], h[m]);
        if (y < out[m] && y < 12) out[m] = y, bins[min(96, max(b, static_cast<int>(ceil(y * 8))))].push_back(m);
      }
    }
  w.tides = std::move(out);
  return *w.tides;
}
bool floodedBy(const Wild& w, double tide, double x, double z) {
  const Land& land = w.land;
  const Floats& t = tidesOf(w);
  const int nx = land.nx, i = static_cast<int>(clamp(floor((x + land.model->size[0] / 2) / land.cell), 0, nx - 2)), j = static_cast<int>(clamp(floor((z + land.model->size[1] / 2) / land.cell), 0, land.nz - 2)), k = j * nx + i;
  return t[k] <= tide || t[k + 1] <= tide || t[k + nx] <= tide || t[k + nx + 1] <= tide;
}
V2 middleOf(const Ring& outline) {
  const double n = static_cast<double>(outline.size());
  V2 m{0, 0};
  for (const V2& p : outline) m = {m[0] + p[0] / n, m[1] + p[1] / n};
  return m;
}
bool drownedIn(Index& ix, const Done& d) {
  const Work& work = d.laid->work;
  if (!d.cuts || (!work.as<work::Pit>() && !work.as<work::Level>())) return false;
  if (const auto it = ix.under.find(&d); it != ix.under.end()) return it->second;
  const Wild& w = *ix.wild;
  const V2 m = middleOf(*outlineOf(work));
  bool is = levelOf(w.land, bodyOf(w, m[0], m[1])) > d.y;
  const Hits hits = hitsAt(w, m[0], m[1]);
  for (int q = hits.n - 1; q >= 0; q--) is = is || (hits.at[q].off < 0 && hits.at[q].level > d.y);
  ix.under[&d] = is;
  return is;
}
/** How far over water that has run out its rim is: more than waves are let come up it (`RISE` of `mesh/water.ts`), less than a bank is given. */
constexpr double LEAST_RIM = 0.12;
/** How much a channel falls, metres a metre, on its last way to a place where its bank is gone. */
constexpr double TO_BREACH = 0.35;
/** The end at which a channel's water is lower, 0 or 1. */
int lowerOf(const Done& d) { return d.laid->wet && d.laid->wet->front() <= d.laid->wet->back() ? 0 : 1; }
double laidAt(const Done& d, int i, double t) { return d.laid->wet ? lerp((*d.laid->wet)[i], (*d.laid->wet)[i + 1], t) : d.y; }

/** Where a channel comes out of the water at one of its ends (0 or 1), as far along as it lies level in that. */
On mouthOf(const Done& d, int end) {
  const Doubles& at = d.at;
  const double s = end ? at.back() - (*d.laid->mouths)[1] : (*d.laid->mouths)[0];
  int i = 0;
  while (i + 2 < static_cast<int>(at.size()) && at[i + 1] <= s) i++;
  return {i, clamp((s - at[i]) / either(at[i + 1] - at[i], 1))};
}
/** Where the rim of a pool or the bank of a channel was dug lower than its water after it was laid, and where a pool lies open to what it is joined to. */
const List<Breach>& breachesOf(Index& x, const Done& d) {
  if (const auto it = x.breaches.find(&d); it != x.breaches.end()) return it->second;
  const Land& land = x.wild->land;
  const double step = land.step;
  const Work& work = d.laid->work;
  const Opt<Str>& tied = d.laid->tied;
  const int n = x.orderOf(&d);
  const List<Rect>& own = patchesOf(d);
  List<Breach> out;
  std::unordered_set<int64_t> seen;
  On on;
  const bool line = work.as<work::Channel>();
  const double rim = line ? d.wide : d.cuts ? -1.42 * step : 0, past = d.wide + d.pad;
  const auto offAt = [&](double px, double pz) { return line ? besideOf(d, runsAt(d, px, pz), px, pz, on) : offFlat(d.ring, px, pz); };
  std::unordered_map<const Done*, bool> whole;
  /** Whether the bank stands yet where a hole with upright sides comes nearest to the water: a cellar half a metre from a pond does not empty it. */
  const auto stands = [&](const Done& e) {
    const Doubles& r = e.ring;
    const int m = static_cast<int>(r.size());
    const double lip = max(rim, 0), h = 0.02;
    bool any = false;
    for (int i = 0, j = m - 2; i < m; j = i, i += 2) for (int k = 0, to = static_cast<int>(ceil(len(r[i] - r[j], r[i + 1] - r[j + 1]) * 4)); k < to; k++) {
      const double px = lerp(r[j], r[i], double(k) / to), pz = lerp(r[j + 1], r[i + 1], double(k) / to), off = offAt(px, pz), level = laidAt(d, on.i, on.t);
      if (off > past) continue;
      if (off <= lip + 0.1) return false;
      const double xa = offAt(px + h, pz), xb = offAt(px - h, pz), za = offAt(px, pz + h), zb = offAt(px, pz - h);
      const double gx = (xa - xb) / (2 * h), gz = (za - zb) / (2 * h);
      bool held = false;
      for (double q = lip + 0.05; q < off && !held; q += 0.2) {
        const double bx = px - gx * (off - q), bz = pz - gz * (off - q);
        const Done* cut = cutOf(x, bx, bz);
        held = (cut && cut != &d && x.orderOf(cut) > n ? floorOf(*cut) : uncut(x, bx, bz).top()) - LEAST_RIM >= level - 1e-4;
      }
      if (!held) return false;
      any = true;
    }
    return any;
  };
  const auto look = [&](double px, double pz) {
    const double off = offAt(px, pz);
    if (off > past) return;
    const int i = on.i;
    const double t = on.t, level = laidAt(d, i, t);
    const Done* cut = cutOf(x, px, pz);
    const bool later = cut && cut != &d && x.orderOf(cut) > n;
    // (the side of a channel under its water is no rim; but a pit lets out what stands over it wherever it is)
    if (off < rim && !(later && !walled(cut))) return;
    if (later && off > 0) {
      auto it = whole.find(cut);
      if (it == whole.end()) it = whole.emplace(cut, stands(*cut)).first;
      if (it->second) return;
    }
    const double ground = later ? floorOf(*cut) : uncut(x, px, pz).top();
    if (ground - LEAST_RIM >= level - 1e-4) return;
    static const List<const Piece*> none;
    const auto* there = x.wets.at(px, pz);
    Dug by;
    const bool wets = wetIn(there ? *there : none, cutsAt(x, px, pz), px, pz, by, &d);
    // (as it was laid it holds, whatever the ground is)
    if (!later && ground >= uncut(x, px, pz, n).top() - 1e-6 && !(wets && !line && by.done->laid->work.id == tied)) return;
    // what is dug by a lake or the sea lets that in, and it stands level with it; what was led to here or away begins at this water's own level, however soon it falls
    const double y = max(ground - LEAST_RIM, cut && !cut->wets && !drownedIn(x, *cut) ? DRY : levelOf(land, bodyOf(*x.wild, px, pz)));
    const int end = wets && by.done->laid->joins ? env::indexOf(*by.done->laid->joins, Opt<Str>(work.id)) : -1;
    if (end >= 0) by.on = mouthOf(*by.done, end);
    if (y < level - 1e-4) out.push_back({i, t, y, wets ? Opt<Dug>(by) : Opt<Dug>(), end});
  };
  for (const Done* e : x.order) {
    const Work& other = e->laid->work;
    const Rect& b = e->laid->box;
    if (!(x.orderOf(e) > n ? e->shapes || e->cuts : !line && other.id == tied) || !nearTo(*e, d)) continue;
    for (const Rect& p : own) for (double j = ceil(max(b[1], p[1]) / step); j <= min(b[3], p[3]) / step; j++) for (double i = ceil(max(b[0], p[0]) / step); i <= min(b[2], p[2]) / step; i++) if (seen.insert(cellOf(i, j)).second) look(i * step, j * step);
    // (one may be too small for the lattice)
    if (e->cuts) for (const auto& [at, away] : works::edgeOf(*outlineOf(other), step)) {
      const double px = at[0] - away[0] * 0.01, pz = at[1] - away[1] * 0.01;
      if (cutOf(x, px, pz) == e) look(px, pz);
    }
  }
  return x.breaches[&d] = std::move(out);
}
/**
 * The water left in a channel that was laid with `w` and may stand no higher than `most` at its points. Where its bank is gone it has run
 * out, there and from there down, and comes down to that from a little way up; `low`, the level of what it comes to at its lower end,
 * stands back in it as far as its bed lets it. In `back` is how high that may stand for it, which runs off through it over the highest of its bed.
 */
Doubles channelled(const Done& d, const Floats& w, const Doubles& most, double low, std::unordered_map<const Done*, double>& back) {
  const int n = static_cast<int>(w.size());
  // (what stands level is lowest everywhere where it is lowest anywhere)
  if (w[0] == w[n - 1]) {
    double a = w[0];
    for (const double y : most) a = min(a, y);
    return Doubles(n, a);
  }
  Doubles out(n), sill(n);
  const double depth = d.laid->work.as<work::Channel>()->depth;
  const bool down = w[0] > w[n - 1];
  const auto q = [&](int k) { return down ? k : n - 1 - k; };
  for (int k = 0; k < n; k++) {
    const int i = q(k), a = k ? q(k - 1) : i;
    const double y = min(w[i], most[i]);
    out[i] = k ? min(y, out[a]) : y, sill[i] = max(k ? min(y, sill[a]) : y, w[i] - depth);
  }
  for (int k = n - 2; k >= 0; k--) out[q(k)] = min(out[q(k)], out[q(k + 1)] + TO_BREACH * abs(d.at[q(k + 1)] - d.at[q(k)]));
  back[&d] = sill[q(n - 1)];
  // (no farther than to where that runs out in its turn)
  double stand = low;
  for (int k = n - 1; k >= 0; k--) stand = min(stand, most[q(k)]), out[q(k)] = max(out[q(k)], min(sill[q(k)], stand));
  return out;
}
/**
 * How high dug water stands now: as was said, but where something was dug beside it afterwards no higher than the lowest place of
 * its rim, by which it has run out. A channel that falls along its way has run out there and from there down, and comes down to that
 * from a little way up. (What is open to the sea, a lake or a river keeps the level of that.) All that lie side by side or join are
 * told together, each lowered by the others until nothing runs any more: in the order they were laid, whichever was asked about.
 */
const std::shared_ptr<const Net>& netOf(Index& x, const Done& d) {
  if (const auto it = x.nets.find(&d); it != x.nets.end()) return it->second;
  const auto net = std::make_shared<Net>();
  List<const Done*>& all = net->all;
  auto& at = net->at;
  all.push_back(&d);
  std::unordered_set<const Done*> found{&d};
  for (std::size_t c = 0; c < all.size(); c++) {
    const Done* a = all[c];
    for (const Done* b : x.waters) if (!found.contains(b) && linked(*a, *b)) all.push_back(b), found.insert(b);
  }
  sort(all, [&](const Done* a, const Done* b) { return x.orderOf(a) - x.orderOf(b); });
  for (const Done* a : all) at[a] = a->laid->wet ? Doubles(a->laid->wet->begin(), a->laid->wet->end()) : Doubles{a->y};
  std::unordered_map<const Done*, double> back;
  const auto member = [&](const Opt<Str>& id, const Done* a) -> const Done* {
    if (!id || id->empty()) return nullptr;
    const auto* b = find(all, [&](const Done* b) { return b->laid->work.id == *id && x.orderOf(b) < x.orderOf(a); });
    return b ? *b : nullptr;
  };
  /** What it is open to for good, and the level of that, which it cannot fall under. */
  const auto last = [&](const Done* a) { while (const Done* to = member(a->laid->tied, a)) a = to; return a; };
  const auto heldAt = [&](const Done* a) {
    const Done* to = last(a);
    const auto& w = to->laid->wet;
    return !to->laid->tied ? -INF : w ? min(w->front(), w->back()) : to->y;
  };
  const auto now = [&](const Done* a, int i, double t) { const Doubles& y = at.at(a); return y.size() > 1 ? lerp(y[i], y[i + 1], t) : y[0]; };
  struct End { int k; const Done* to; int i; double t; List<int> within; };
  struct Loose { const Done* a; double held; const List<Breach>* breaches; List<End> ends; };
  List<Loose> loose;
  for (const Done* a : all) {
    const int m = static_cast<int>(a->x.size()) - 1;
    On on;
    List<End> ends;
    if (a->laid->wet && a->laid->joins) for (int e = 0; e < 2; e++) {
      const Done* to = member((*a->laid->joins)[e], a);
      const int k = e ? m : 0;
      if (!to) continue;
      if (to->laid->wet) besideOf(*to, {0, static_cast<int>(to->x.size()) - 1}, a->x[k], a->z[k], on);
      // (as far as it lies in that, and is told as that, it stands as that does)
      End end{k, to, on.i, on.t, {}};
      for (int q = 0; q < static_cast<int>(a->at.size()); q++) if (abs(a->at[q] - a->at[k]) <= (*a->laid->mouths)[e] + max(2, to->pad)) end.within.push_back(q);
      ends.push_back(std::move(end));
    }
    const List<Breach>& breaches = breachesOf(x, *a);
    if (!breaches.empty() || !ends.empty()) loose.push_back({a, heldAt(a), &breaches, std::move(ends)});
  }
  bool runs = true;
  for (int n = 2 * static_cast<int>(all.size()) + 12; runs && n > 0; n--) {
    runs = false;
    for (const Loose& one : loose) {
      const Done* a = one.a;
      const auto& w = a->laid->wet;
      Doubles most(w ? w->size() : 1, INF);
      const auto cap = [&](int i, double y) { most[i] = min(most[i], max(y, one.held)); };
      for (const Breach& b : *one.breaches) {
        const Done* done = b.by ? b.by->done : nullptr;
        const double r = !done ? b.y : max(b.y, !at.contains(done) ? b.by->level : b.end == lowerOf(*done) && back.contains(done) ? back[done] : now(done, b.by->on.i, b.by->on.t));
        if (r < laidAt(*a, b.i, b.t) - 1e-4) {
          cap(b.i, r);
          if (w) cap(b.i + 1, r);
        }
      }
      for (const End& e : one.ends) if (now(e.to, e.i, e.t) < laidAt(*e.to, e.i, e.t) - 1e-4) for (const int k : e.within) cap(k, now(e.to, e.i, e.t));
      const End* low = find(one.ends, [&](const End& e) { return !e.k == !lowerOf(*a); });
      Doubles is = w ? channelled(*a, *w, most, low ? now(low->to, low->i, low->t) : a->laid->joins ? double((*w)[lowerOf(*a) * (w->size() - 1)]) : -INF, back) : Doubles{min(a->y, most[0])};
      Doubles& stood = at.at(a);
      bool less = false;
      for (std::size_t i = 0; i < is.size() && !less; i++) less = is[i] < stood[i] - 1e-6;
      if (less) stood = std::move(is), runs = true;
    }
  }
  for (const Done* a : all) net->open[a] = last(a)->laid->tied, net->low[a] = heldAt(a);
  for (const Done* a : all) x.nets[a] = net;
  return x.nets.at(&d);
}
/** How high dug water stands now, a pool's one level or a channel's at each point of its line. */
const Doubles& levelsOf(Index& x, const Done& d) { return netOf(x, d)->at.at(&d); }
/** The level of what `wetIn` found, as it is now. */
double levelNow(Index& x, const Dug& dug) {
  if (dug.done->laid->work.as<work::Pit>()) return dug.level;
  const Doubles& y = levelsOf(x, *dug.done);
  return y.size() > 1 ? lerp(y[dug.on.i], y[dug.on.i + 1], dug.on.t) : y[0];
}
/** How much higher dug water stands at a moment: by the tide or the flood of what it is open to. */
double risen(Index& x, const Done& d, double y, const Now* now) {
  if (!now || !d.laid->tied) return 0;
  const Net& net = *netOf(x, d);
  const Opt<Str>& to = net.open.at(&d);
  if (!to) return 0;
  // (what falls to it is drowned from its lower end up, and is not lifted as it lies)
  const double tide = orElse(now->state.tide, 0), flood = orElse(now->state.flood, 0), low = net.low.at(&d);
  const double up = *to == "sea" ? tide : some(x.wild->streams, [&](const Stream& s) { return s.tidal && s.river->id == *to; }) ? max(flood, tide - low) : flood;
  return up > 0 ? max(0, low + up - y) : up;
}
double iceOver(const Land& land, double x, double z, const Now* now) {
  Index& ix = indexOf(land);
  if (!now || ix.freezing) return 0;
  struct While { bool& on; explicit While(bool& b) : on(b) { on = true; } ~While() { on = false; } } const freezing(ix.freezing);
  return sky::frozenAt(land, x, z, *now);
}
}  // namespace

bool drowned(const Land& land, const Done& d) { return drownedIn(indexOf(land), d); }
bool flooded(const Land& land, const Done& d, const Now* now) {
  const auto* w = d.laid->work.as<work::Level>();
  if (!w) return false;
  const V2 m = middleOf(w->outline);
  const Wet wet = wetAt(land, m[0], m[1], now);
  return wet.who >= DUG && wet.dug != &d && wet.level > d.y;
}
double standsAt(const Land& land, const Done& d, const Now* now) {
  Index& x = indexOf(land);
  const double y = levelsOf(x, d)[0];
  return y + risen(x, d, y, now);
}
Opt<Str> openTo(const Land& land, const Done& d) { return d.laid->tied ? netOf(indexOf(land), d)->open.at(&d) : Opt<Str>(); }
Wet wetAt(const Land& land, double x, double z, const Now* now, double squares) {
  Index& ix = indexOf(land);
  const Wild& w = *ix.wild;
  const double tide = now ? orElse(now->state.tide, 0) : 0, flood = now ? orElse(now->state.flood, 0) : 0;
  Wet wet;
  if (const auto* list = ix.wets.at(x, z)) {
    Dug dug;
    if (wetIn(*list, cutsAt(ix, x, z), x, z, dug) && !drownedIn(ix, *dug.done)) {
      const double y = levelNow(ix, dug);
      wet.dug = dug.done, wet.way = dug.way, wet.level = y + risen(ix, *dug.done, y, now);
      wet.who = DUG + ix.orderOf(dug.done);
      return wet;
    }
  }
  // (a cellar by a lake is dry, though the lake goes on under its bank as far as there)
  const Done* cut = cutOf(ix, x, z);
  if (cut && !cut->wets && !drownedIn(ix, *cut)) return wet;
  Hits hits = hitsAt(w, x, z);
  const int body = bodyOf(w, x, z);
  const double still = levelOf(land, body), dry = hits.n && still > DRY / 2 ? bare(w, x, z) : 0;
  const Hit* h = nullptr;
  if (hits.n) comeDown(hits, still, dry);
  for (int q = 0; q < hits.n; q++) {
    const Hit& c = hits.at[q];
    if (c.off >= c.bank || (squares > 0 && c.i < slimTo(*c.s, squares) - 1)) continue;
    // (where two meet the one the other runs into has the place, once in it)
    if (!h || (c.off < 0 && h->s->into == c.n) || (c.off < h->off && !(h->off < 0 && c.s->into == h->n))) h = &c;
  }
  // a river has its own bed as far as the crest of its bank, and past that, where it has left a lake and runs lower, there is neither's
  if (h && (still < DRY / 2 || (h->off < 0 && dry > still) || h->level < still - LEFT)) {
    if (h->off < land.step * CREST) {
      wet.hit = *h, wet.level = h->level + flood;
      if (h->s->tidal && tide > wet.level) wet.level = tide;
      wet.who = RIVER + h->n * 32 + min(31, static_cast<int>(h->s->leg[h->i]));
      return wet;
    }
  } else if (still > DRY / 2) {
    wet.level = still + (body == SEA ? tide : flood), wet.who = body;
    return wet;
  }
  if (tide > 0 && land.model->waters.sea && floodedBy(w, tide, x, z)) wet.level = tide, wet.who = SEA;
  return wet;
}
double levelBeside(const Land& land, int who, double x, double z) {
  const Hits hits = hitsAt(*indexOf(land).wild, x, z);
  const int s = (who - RIVER) >> 5, leg = (who - RIVER) & 31;
  for (int q = 0; q < hits.n; q++) {
    const Hit& h = hits.at[q];
    if (h.n != s) continue;
    const Bytes& legs = h.s->leg;
    if (legs[h.i] == leg) return h.level;
    // (on the other side of a fall: the level at the lip, or at the foot)
    const auto& f = h.s->river->falls;
    for (const auto& g : f) if (legs[g.at] == leg + 1 && legs[h.i] > leg) return g.top;
    for (const auto& g : f) if (legs[g.at] == leg && legs[h.i] < leg) return g.foot;
  }
  return NaN;
}
double levelAt(const Land& land, double x, double z) {
  const Wet wet = wetAt(land, x, z);
  return wet.who == NONE ? DRY : wet.level;
}
Opt<Water> waterAt(const Land& land, double x, double z, const Now* now) {
  const Wet wet = wetAt(land, x, z, now);
  if (wet.who == NONE) return {};
  double level = wet.level, depth = level - groundAt(land, x, z);
  if (depth <= 0) return {};
  const Liquid& liquid = land.model->waters.of;
  if (wet.hit) {
    const Hit& hit = *wet.hit;
    const Stream& s = *hit.s;
    const River& river = *s.river;
    const int i = hit.i;
    const double most = hit.depth * 1.5 + 0.3 + (s.tidal ? max(0, wet.level - hit.level - (now ? orElse(now->state.flood, 0) : 0)) : 0);
    // (over the edge of a fall it runs down the rock and does not stand out into the air)
    if (!river.falls.empty() && depth > most) level += most - depth, depth = most;
    const double v = river.speed[i] * clamp(1 - (hit.far / hit.half) * (hit.far / hit.half), 0.1, 1), dx = s.x[i + 1] - s.x[i], dz = s.z[i + 1] - s.z[i], l = either(len(dx, dz), 1);
    return Water{.kind = "river", .of = river.id, .liquid = liquid, .level = level, .depth = depth, .flow = {(dx / l) * v, (dz / l) * v}, .ice = iceOver(land, x, z, now)};
  }
  if (wet.dug) return Water{.kind = "pool", .of = wet.dug->laid->work.id, .liquid = liquid, .level = level, .depth = depth, .flow = wet.way ? *wet.way : V2{0, 0}, .ice = iceOver(land, x, z, now)};
  return Water{.kind = wet.who == SEA ? "sea" : "lake", .of = wet.who == SEA ? "sea" : land.lakes[wet.who - LAKE].id, .liquid = liquid, .level = level, .depth = depth, .flow = {0, 0}, .ice = iceOver(land, x, z, now)};
}

// ---- laying works and taking them up --------------------------------------------------------------------------------
namespace {
/** The land as it is with the works an index knows so far. Asked only while that stays where it is. */
Before before(Index& x) {
  return {.step = x.wild->land.step, .height = [&x](double px, double pz) { return heightIn(x, px, pz); }, .water = [&x](double px, double pz) -> Opt<Before::Wet> {
    const Wild& w = *x.wild;
    const Land& land = w.land;
    if (const auto* list = x.wets.at(px, pz)) {
      Dug dug;
      if (wetIn(*list, cutsAt(x, px, pz), px, pz, dug)) {
        const double level = levelNow(x, dug), bed = heightIn(x, px, pz);
        return bed < level ? Opt<Before::Wet>({dug.done->laid->work.id, level, bed}) : Opt<Before::Wet>();
      }
    }
    Hits hits = hitsAt(w, px, pz);
    const int body = bodyOf(w, px, pz);
    const double still = levelOf(land, body);
    if (hits.n && still > DRY / 2) comeDown(hits, still, bare(w, px, pz));
    double level = still, off = INF;
    Str of = body == SEA ? "sea" : body == NONE ? "" : land.lakes[body - LAKE].id;
    for (int q = 0; q < hits.n; q++) {
      const Hit& h = hits.at[q];
      if (h.off < h.bank && h.off < off && (still < DRY / 2 || h.off < 0 || h.level < still - LEFT)) off = h.off, level = h.level, of = h.off < land.step * CREST ? h.s->river->id : Str();
    }
    if (of.empty()) return {};
    const double bed = heightIn(x, px, pz);
    return bed < level ? Opt<Before::Wet>({of, level, bed}) : Opt<Before::Wet>();
  }};
}
/** A work with the height it was settled at said in it, if it does not say one: a model that is kept gives the same ground however the works before it have changed. */
Opt<Work> said(const Work& w, const Laid& l) {
  if (!l.y) return {};
  Work out = w;
  if (auto* k = out.is.as<work::Level>(); k && !k->y) k->y = l.y;
  else if (auto* k = out.is.as<work::Pit>(); k && !k->y) k->y = l.y;
  else if (auto* k = out.is.as<work::Pool>(); k && !k->level) k->level = l.y;
  else return {};
  return out;
}

// whether two things say the same, as their JSON would
template <class T> bool alike(const T& a, const T& b);
template <class T> struct Alike {
  const T &a, &b;
  bool& same;
  template <class F> void field(const F& x) {
    if constexpr (!std::is_same_v<F, std::string_view>) same = same && alike(x, *reinterpret_cast<const F*>(reinterpret_cast<const char*>(&b) + (reinterpret_cast<const char*>(&x) - reinterpret_cast<const char*>(&a))));
  }
  template <class F> void operator()(std::string_view, const F& x) { field(x); }
  template <class F> void operator()(Flat, const F& x) { field(x); }
};
template <class T> bool alikeList(const T& a, const T& b) {
  if (a.size() != b.size()) return false;
  for (std::size_t i = 0; i < a.size(); i++) if (!alike(a[i], b[i])) return false;
  return true;
}
template <class V, std::size_t... I> bool alikeOne(const V& a, const V& b, std::index_sequence<I...>) {
  return a.index() == b.index() && ((a.index() == I && alike(*std::get_if<I>(&a), *std::get_if<I>(&b))) || ...);
}
template <class T> struct Kind_ { static constexpr int is = 0; };
template <class T> struct Kind_<std::vector<T>> { static constexpr int is = 1; };
template <class T, std::size_t N> struct Kind_<std::array<T, N>> { static constexpr int is = 1; };
template <class T> struct Kind_<std::optional<T>> { static constexpr int is = 2; };
template <class... T> struct Kind_<std::variant<T...>> { static constexpr int is = 3; };
template <class... T> struct Kind_<OneOf<T...>> { static constexpr int is = 4; };
template <class T> bool alike(const T& a, const T& b) {
  if constexpr (std::is_same_v<T, Str> || std::is_same_v<T, bool>) return a == b;
  else if constexpr (Num<T>) { const double x = a, y = b; return x == y || (!std::isfinite(x) && !std::isfinite(y)); }
  else if constexpr (Kind_<T>::is == 1) return alikeList(a, b);
  else if constexpr (Kind_<T>::is == 2) return a.has_value() == b.has_value() && (!a || alike(*a, *b));
  else if constexpr (Kind_<T>::is == 3) return alikeOne(a, b, std::make_index_sequence<std::variant_size_v<T>>{});
  else if constexpr (Kind_<T>::is == 4) return alike(a.base(), b.base());
  else { static_assert(HasFields<T>); bool same = true; eachField(Alike<T>{a, b, same}, a); return same; }
}
/** All but the work itself. */
bool settledAlike(const Laid& a, const Laid& b) {
  return alike(a.box, b.box) && alike(a.y, b.y) && alike(a.line, b.line) && alike(a.ys, b.ys) && alike(a.crossings, b.crossings) && alike(a.reach, b.reach) && alike(a.reaches, b.reaches) && alike(a.tied, b.tied) && alike(a.joins, b.joins) && alike(a.mouth, b.mouth) && alike(a.mouths, b.mouths) && alike(a.wet, b.wet) && alike(a.gaps, b.gaps);
}
LandPtr withIndex(Land&& next, const std::shared_ptr<Index>& x) {
  x->of = next.laid;
  const auto p = std::make_shared<const Land>(std::move(next));
  p->side.put<IndexBy>({x});
  return p;
}
}  // namespace

LaidList lay(const Land& land, const List<Work>& works) {
  if (works.empty()) return List<std::shared_ptr<const Laid>>();
  Index x(wildOf(land));
  const Before b = before(x);
  for (const Work& work : works) enlist(x, std::make_shared<const Laid>(settle(work, b)));
  return x.laid;
}
Changed withWorks(const Land& land, const List<Work>& works) {
  using One = std::shared_ptr<const Laid>;
  Index& old = indexOf(land);
  const auto made = std::make_shared<Index>(old.wild);
  Index& x = *made;
  const Before b = before(x);
  const double step = land.step;
  std::unordered_map<Str, int> named;
  List<One> laid;
  List<Rect> dirty;
  Bytes stays(land.laid.size());
  for (std::size_t i = 0; i < land.laid.size(); i++) named[land.laid[i]->work.id] = static_cast<int>(i);
  List<const Done*> changed;
  const auto touch = [&](const Laid& l) {
    const Done& d = ready(l, step);
    for (const Reach& q : boxesOf(d, 24)) if (std::isfinite(q.box[0])) dirty.push_back(q.box);
    changed.push_back(&d);
  };
  const List<int> were = map(works, [&](const Work& work) {
    const auto it = named.find(work.id);
    if (it == named.end()) return -1;
    // (it may be from before it was settled)
    const int i = it->second;
    const Laid& l = *land.laid[i];
    const Opt<Work> a = said(work, l), z = said(l.work, l);
    if (stays[i] || !alike(a ? *a : work, z ? *z : l.work)) return -1;
    stays[i] = 1;
    return i;
  });
  List<Str> wrong = planning::wrongWorks(works, land.model->size, [&](int n) { return were[n] < 0; });
  if (!wrong.empty()) throw PlanError(std::move(wrong), "These works cannot be laid");
  // what is other than it was under those that come after it: the ground, and how high dug water may stand, on through all that hangs together with it
  List<Rect> ground, stood;
  std::unordered_set<const Done*> water;
  List<int> place(land.laid.size(), -1);
  for (std::size_t n = 0; n < were.size(); n++) if (were[n] >= 0) place[were[n]] = static_cast<int>(n);
  const auto other = [&](const Laid& l) {
    List<const Done*> from{&ready(l, step)};
    if (!moves(*from[0])) return;
    append(ground, patchesOf(*from[0]));
    for (std::size_t c = 0; c < from.size(); c++) {
      const Done* a = from[c];
      for (const auto* waters : {&old.waters, &x.waters}) for (const Done* q : *waters) if (!water.contains(q) && linked(*a, *q)) water.insert(q), from.push_back(q), append(stood, patchesOf(*q));
    }
  };
  /** Whether a work, settled again, might come out another. (A channel looks for the water it joins past its ends.) */
  const auto shaken = [&](const Laid& l) {
    const auto* channel = l.work.as<work::Channel>();
    const bool wet = channel || l.work.as<work::Way>() || l.work.as<work::Pool>();
    const double far = channel && channel->water && std::holds_alternative<Str>(*channel->water) ? 8 : 0;
    return some(patchesOf(ready(l, step)), [&](const Rect& p) {
      const Rect r = far != 0 ? grown(p, far) : p;
      return some(ground, [&](const Rect& q) { return meets(q, r); }) || (wet && some(stood, [&](const Rect& q) { return meets(q, r); }));
    });
  };
  int last = -1, seen = 0;
  for (int n = 0; n < static_cast<int>(works.size()); n++) {
    const int i = were[n];
    // (gone, or over it now that was under it)
    for (; seen < i; seen++) if (!stays[seen] || place[seen] > n) other(*land.laid[seen]);
    One l = i < 0 ? std::make_shared<const Laid>(settle(works[n], b)) : land.laid[i];
    bool fresh = i < 0;
    // (what stood on it is settled again, but for the heights its model says: the saved model would have it so)
    if (i >= 0 && (i < last || shaken(*l))) {
      const Opt<Work> w = said(l->work, *l);
      auto again = std::make_shared<const Laid>(settle(w ? *w : l->work, b));
      if (i < last || !settledAlike(*again, *l)) touch(*l), l = std::move(again), fresh = true;
    }
    if (Opt<Work> w = said(l->work, *l)) {
      Laid with = *l;
      with.work = std::move(*w);
      l = std::make_shared<const Laid>(std::move(with));
    }
    // (over another now that was over it)
    if (fresh) touch(*l), other(*l);
    last = max(last, i);
    enlist(x, l), laid.push_back(l);
  }
  for (std::size_t i = 0; i < land.laid.size(); i++) if (!stays[i]) touch(*land.laid[i]);
  // (water that what was dug beside it lets run out, or holds again: where nothing near it is other than it was it stands as it did)
  const List<const Done*> both = filter(x.waters, [&](const Done* d) { return old.has(d); });
  for (const Done* d : both) {
    const auto net = netOf(old, *d);
    if (!x.nets.contains(d) && !some(net->all, [&](const Done* a) { return !x.has(a) || some(changed, [&](const Done* c) { return moves(*c) && linked(*a, *c); }); })) for (const Done* a : net->all) x.nets[a] = net;
  }
  for (const Done* d : both) if (netOf(x, *d) != netOf(old, *d) && levelsOf(x, *d) != levelsOf(old, *d)) touch(*d->laid);
  Land next = land;
  Model model = *land.model;
  model.works = map(laid, [](const One& l) { return l->work; });
  next.model = std::make_shared<const Model>(std::move(model)), next.laid = std::move(laid);
  const auto keep = [&](const Tiles& from, Tiles& to, bool fine) {
    for (const auto& [k, f] : from.all) {
      const int level = fine ? 0 : static_cast<int>(k % 16);
      const int64_t q = fine ? k : (k - level) / 16;
      const double j = static_cast<double>(q % 8192) - 4096, i = floor(static_cast<double>(q) / 8192) - 4096, s = step * (1 << level);
      const Rect r{(i * LATTICE - 1) * s, (j * LATTICE - 1) * s, ((i + 1) * LATTICE + 1) * s, ((j + 1) * LATTICE + 1) * s};
      if (!some(dirty, [&](const Rect& d) { return meets(d, r); })) to.put(k, f);
    }
  };
  keep(old.walked, x.walked, true), keep(old.seen, x.seen, false);
  return {withIndex(std::move(next), made), std::move(dirty)};
}
Changed withGone(const Land& land, const List<Gone>& gone) {
  const List<Gone>& was = land.model->gone;
  // (the list before, with one more, is nearly always what comes; and it goes by how often, for one place may be told twice and fells two things there)
  std::size_t from = 0;
  const auto same = [](const Gone& a, const Gone& b) { return a.layer == b.layer && a.at == b.at; };
  while (from < was.size() && from < gone.size() && same(was[from], gone[from])) from++;
  struct Count { V2 at; int more; };
  List<Count> other;
  std::map<std::tuple<Str, double, double>, std::size_t> places;
  const auto count = [&](const List<Gone>& list, int by) {
    for (std::size_t i = from; i < list.size(); i++) {
      const auto [it, isNew] = places.try_emplace({list[i].layer, list[i].at[0], list[i].at[1]}, other.size());
      if (isNew) other.push_back({list[i].at, 0});
      other[it->second].more += by;
    }
  };
  count(was, -1), count(gone, 1);
  const IndexBy held = (indexOf(land), *land.side.find<IndexBy>());
  Land next = land;
  Model model = *land.model;
  model.gone = gone;
  next.model = std::make_shared<const Model>(std::move(model));
  List<Rect> dirty;
  for (const Count& o : other) if (o.more) dirty.push_back({o.at[0] - 1, o.at[1] - 1, o.at[0] + 1, o.at[1] + 1});
  return {withIndex(std::move(next), held.index), std::move(dirty)};
}

}  // namespace env::land
