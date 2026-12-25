#include "marks.h"
#include "../fields/index.h"
#include "../flora/index.h"
#include "../land/raster.h"
#include "../land/sample.h"
#include "../rocks/index.h"
#include "../scatter/index.h"
#include "../scatter/lie.h"
#include "../scatter/works.h"
#include "bodies.h"
#include "going.h"
#include "reach.h"

namespace env::game {
using land::groundAt, land::linear, land::waterAt;

namespace {
/** A mark before it stands on the ground. `y`: its height, where that is not the ground's. */
struct Found { Str kind; V2 at{}; Opt<double> y; Opt<V2> facing; double size = 0; Opt<Str> of; Str id; };
V2 unit(double x, double z) {
  const double l = len(x, z);
  return l > 1e-9 ? V2{x / l, z / l} : V2{0, 1};
}
double longOf(const Land& land) { return maxOf(land.model->size); }
/** Those of a list that no better one lies near, the best first. */
template <class T, class W, class B> List<T> apart(const List<T>& list, W worth, B by, double most) {
  struct Weighed { const T* t; double w; };
  List<Weighed> all = map(list, [&](const T& t) { return Weighed{&t, worth(t)}; });
  sort(all, [](const Weighed& a, const Weighed& b) { return either(b.w - a.w, either(a.t->at[0] - b.t->at[0], a.t->at[1] - b.t->at[1])); });
  List<T> out;
  for (const Weighed& w : all) {
    if (double(out.size()) >= most) break;
    if (every(out, [&](const T& q) { return len(q.at[0] - w.t->at[0], q.at[1] - w.t->at[1]) >= by(*w.t); })) out.push_back(*w.t);
  }
  return out;
}

// ---- tops, and the ways between them ----
/** The land on a raster of some 256 points a side, with the water standing in it: what is seen from afar. */
struct Coarse {
  int nx = 0, nz = 0;
  double cell = 0;
  Floats h;
  /** 1 where there is a sea or a lake. */
  Bytes wet;
  const Going& g;
};
/** The same as `Going`, a quarter or less of its points: water is not lost between two, so a river is still in the way. What is not asked of it here is left out. */
Going fewer(const Going& g, const Coarse& c) {
  const int by = static_cast<int>(round(c.cell / g.cell));
  Going out{.nx = g.nx, .nz = g.nz, .cell = g.cell, .x0 = g.x0, .z0 = g.z0};
  if (by < 2) return g;
  out.nx = c.nx, out.nz = c.nz, out.cell = c.cell, out.high = c.h, out.deep = Floats(c.h.size()), out.built = Bytes(c.h.size());
  for (int j = 0, k = 0; j < g.nz; j++) for (int i = 0; i < g.nx; i++, k++) {
    const int q = min(c.nz - 1, j / by) * c.nx + min(c.nx - 1, i / by);
    if (g.deep[k] > out.deep[q]) out.deep[q] = g.deep[k];
  }
  return out;
}
Coarse coarseOf(const Land& land, const Going& g) {
  const int by = static_cast<int>(max(1, round((max(g.nx, g.nz) - 1) / 256.0)));
  Coarse c{.nx = (g.nx - 1) / by + 1, .nz = (g.nz - 1) / by + 1, .cell = g.cell * by, .g = g};
  c.h.resize(static_cast<std::size_t>(c.nx) * c.nz), c.wet.resize(c.h.size());
  for (int j = 0, k = 0; j < c.nz; j++) for (int i = 0; i < c.nx; i++, k++) {
    const int q = j * by * g.nx + i * by;
    c.h[k] = g.high[q] + (g.wide[q] != 0 ? 0.0 : double(g.deep[q])), c.wet[k] = land.body[q] && g.deep[q] > DAMP ? 1 : 0;
  }
  return c;
}
V2 spot(const Coarse& c, int k) { return {c.g.x0 + (k % c.nx) * c.cell, c.g.z0 + (k / c.nx) * c.cell}; }
bool dry(const Coarse& c, int k) { const V2 p = spot(c, k); return c.g.deep[pointAt(c.g, p[0], p[1])] == 0; }
/**
 * Summits by how far one must come down from them to go up to anything higher, and passes, which are the places where one does:
 * the raster is let rise out of the water point by point from the highest, and wherever two pieces of land meet the lower
 * summit has found its height and the two have found their pass.
 */
struct Tops { List<Found> summits, passes; };
Tops tops(const Coarse& c, const Land& land) {
  const int nx = c.nx, nz = c.nz, N = nx * nz;
  const Floats& h = c.h;
  const double low = max(land.low, land.model->waters.sea ? 0 : -INF), relief = max(1, land.high - low), least = max(5, relief * 0.07);
  Doubles keys(N);
  for (int k = 0; k < N; k++) keys[k] = floor(((h[k] - land.low + 200) / (relief + 400)) * 4e6) * N + (N - 1 - k);
  std::sort(keys.begin(), keys.end());
  Ints up(N, -1), peak(N);
  const auto root = [&](int k) {
    while (up[k] != k) k = up[k] = up[up[k]];
    return k;
  };
  struct High { int k; double high; };
  struct Saddle { int k, a, b; double high; };
  List<High> found;
  List<Saddle> saddles;
  const auto rim = [&](int k) { return k % nx < 3 || k % nx > nx - 4 || k < 3 * nx || k >= N - 3 * nx; };
  for (int q = N - 1; q >= 0; q--) {
    const int k = static_cast<int>(N - 1 - mod(keys[q], N)), i = k % nx, j = (k - i) / nx;
    up[k] = k, peak[k] = k;
    for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
      const int e = i + a, f = j + b, n = f * nx + e;
      if ((!a && !b) || e < 0 || f < 0 || e >= nx || f >= nz || up[n] < 0) continue;
      int r = root(n), s = root(k);
      if (r == s) continue;
      if (h[peak[r]] < h[peak[s]] || (h[peak[r]] == h[peak[s]] && peak[r] > peak[s])) std::swap(r, s);
      const int p = peak[s];
      const double over = h[p] - h[k];
      if (over >= least) found.push_back({p, over}), saddles.push_back({k, peak[r], p, over});
      up[s] = r;
    }
    if (q == 0) found.push_back({peak[root(k)], h[peak[root(k)]] - low});
  }
  List<Found> summits, passes;
  for (const High& f : found) if (!rim(f.k) && f.high >= least && dry(c, f.k)) summits.push_back({.kind = "summit", .at = spot(c, f.k), .size = f.high});
  // (a pass is worth the name where it goes between two that stand well over it, on dry ground, and not at the edge of what is known)
  for (const Saddle& s : saddles) {
    const double size = min(s.high, h[s.a] - h[s.k]);
    if (rim(s.k) || rim(s.a) || rim(s.b) || size < least * 1.4 || !dry(c, s.k)) continue;
    const V2 at = spot(c, s.k), a = spot(c, s.a), b = spot(c, s.b);
    const int i = s.k % nx, j = (s.k - i) / nx;
    // through it lies the way that falls to both sides
    double most = -INF;
    V2 way = unit(-(b[1] - a[1]), b[0] - a[0]);
    for (int q = 0; q < 8; q++) {
      const double turn = (q * TAU) / 16, dx = cos(turn), dz = sin(turn), r = clamp(round(40 / c.cell), 2, 6);
      const auto high = [&](double m) -> double { return h[static_cast<int>(clamp(round(j + dz * m), 0, nz - 1)) * nx + static_cast<int>(clamp(round(i + dx * m), 0, nx - 1))]; };
      const double down = min(h[s.k] - high(r), h[s.k] - high(-r));
      if (down > most) most = down, way = {dx, dz};
    }
    passes.push_back({.kind = "pass", .at = at, .facing = way, .size = size});
  }
  const double long_ = longOf(land);
  const auto size = [](const Found& s) { return s.size; };
  return {apart(summits, size, [&](const Found&) { return long_ * 0.05; }, 9), apart(passes, size, [&](const Found&) { return long_ * 0.08; }, 6)};
}

// ---- along rivers ----
V2 wayOf(const River& r, int i) {
  const V2 &a = r.line[max(0, i - 1)], &b = r.line[min(static_cast<int>(r.line.size()) - 1, i + 1)];
  return unit(b[0] - a[0], b[1] - a[1]);
}
/** Farther up from its lip than this no fall is looked for, metres. */
constexpr double BACK = 12;
/** Where the water last stands as high as it goes over a fall, and how high: at the lip itself the ground is already on its way down to the foot. Between two falls that follow close it may stand so high nowhere, and it is where it stands highest. */
struct Brink { V2 at{}; double y = 0; };
Brink brinkOf(const Land& land, const River& r, int n) {
  const River::Fall& fall = r.falls[n];
  const int first = n ? r.falls[n - 1].at + 1 : 0;
  double gone = 0;
  Opt<Brink> best;
  for (int i = fall.at; i > first && gone < BACK; i--) {
    const double ax = r.line[i][0], az = r.line[i][1], bx = r.line[i - 1][0], bz = r.line[i - 1][1], l = len(bx - ax, bz - az);
    const int m = static_cast<int>(max(1, ceil(l / 0.25)));
    for (int k = 0; k < m; k++) {
      const V2 p{lerp(ax, bx, double(k) / m), lerp(az, bz, double(k) / m)};
      const Opt<Water> w = waterAt(land, p[0], p[1]);
      const double y = w ? w->level : -INF;
      if (y > (best ? best->y : -INF)) best = Brink{p, y};
      if (y > fall.top - 0.1) return *best;
    }
    gone += l;
  }
  return best ? *best : Brink{r.line[fall.at], fall.top};
}
/** Where a river is best gone through: shallow and slow beside the rest of it, its banks low, and wide enough to be worth telling of. */
List<Found> fords(const Land& land, const Going& g, const River& r) {
  struct Ford { V2 at{}; double y = 0; V2 facing{}; double size = 0, ease = 0; };
  List<Ford> list;
  const int n = static_cast<int>(r.line.size());
  double gone = 0;
  for (int i = 4; i < n - 4; i++) {
    gone += len(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]);
    if (gone < 12) continue;
    gone = 0;
    const double w = r.width[i], x = r.line[i][0], z = r.line[i][1];
    const V2 way = wayOf(r, i), across{-way[1], way[0]};
    if (w < 3 || r.depth[i] > 0.75 || r.speed[i] > 1.5 || some(r.falls, [&](const River::Fall& f) { return abs(f.at - i) < 8; })) continue;
    double steep = 0;
    for (const int s : {1, -1}) {
      const double a = w / 2 + 1.5, b = a + max(g.cell, r.bank[i] + 8);
      const auto h = [&](double d) { return linear(land.height, land.nx, land.nz, (x + across[0] * d * s - g.x0) / g.cell, (z + across[1] * d * s - g.z0) / g.cell); };
      steep = max(steep, abs(h(b) - r.level[i]) / (b - w / 2), abs(h(b + 12) - h(b)) / 12);
    }
    const double ease = 0.5 * smooth(0.75, 0.25, r.depth[i]) + 0.2 * smooth(1.5, 0.4, r.speed[i]) + 0.3 * smooth(0.35, 0.06, steep);
    if (steep < 0.3 && ease > 0.35) list.push_back({{x, z}, r.level[i], across, w, ease});
  }
  const double long_ = longOf(land);
  return map(apart(list, [](const Ford& f) { return f.ease; }, [&](const Ford&) { return max(160, long_ * 0.16); }, 4), [&](const Ford& f) { return Found{.kind = "ford", .at = f.at, .y = f.y, .facing = f.facing, .size = f.size, .of = r.id}; });
}
List<Found> rivers(const Land& land, const Going& g) {
  List<Found> out;
  const double hx = land.model->size[0] / 2 - 2, hz = land.model->size[1] / 2 - 2;
  const auto within = [&](const V2& p) { return abs(p[0]) < hx && abs(p[1]) < hz; };
  for (const River& r : land.rivers) {
    const int n = static_cast<int>(r.line.size());
    if (n < 3) continue;
    if (r.from == "spring" && within(r.line[0])) out.push_back({.kind = "spring", .at = r.line[0], .facing = wayOf(r, 0), .size = r.width[0], .of = r.id, .id = "spring/" + r.id});
    const V2 end = r.line[n - 1];
    const auto last = [&](const char* kind) { out.push_back({.kind = kind, .at = end, .y = double(r.level[n - 1]), .facing = wayOf(r, n - 1), .size = r.width[n - 1], .of = r.id, .id = Str(kind) + "/" + r.id}); };
    // (a brook that runs into another is a meeting to nobody)
    if (some(land.rivers, [&](const River& q) { return q.id == r.into; })) {
      if (within(end) && r.width[n - 1] >= 2) last("meeting");
    } else if (r.into != "out" && r.into != "ice" && within(end)) last("mouth");
    for (std::size_t q = 0; q < r.falls.size(); q++) {
      const River::Fall& f = r.falls[q];
      if (!(f.top - f.foot >= 1.5 && within(r.line[f.at]))) continue;
      const Brink b = brinkOf(land, r, static_cast<int>(q));
      out.push_back({.kind = "fall", .at = b.at, .y = b.y, .facing = wayOf(r, f.at), .size = f.top - f.foot, .of = r.id, .id = "fall/" + r.id + "." + std::to_string(q + 1)});
    }
    int q = 0;
    for (Found& f : fords(land, g, r)) f.id = "ford/" + r.id + "." + std::to_string(++q), out.push_back(std::move(f));
  }
  return out;
}

// ---- along shores ----
List<Found> shores(const Land& land, const Going& g) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, long_ = longOf(land);
  const Floats &deep = g.deep, &wide = g.wide;
  Bytes sea(N);
  List<Found> out;
  // open water: the sea, and lakes too wide to throw a stone over
  bool any = false;
  std::unordered_set<int> great;
  for (std::size_t i = 0; i < land.lakes.size(); i++) if (land.lakes[i].area > 40000) great.insert(static_cast<int>(i) + 2);
  for (int k = 0; k < N; k++) if (deep[k] > DAMP && wide[k] == 0 && (land.body[k] == 1 || great.count(land.body[k]))) sea[k] = 1, any = true;
  if (!any) return out;
  List<int> edge;
  for (int j = 3; j < nz - 3; j++) for (int i = 3; i < nx - 3; i++) {
    const int k = j * nx + i;
    if (!sea[k] && deep[k] <= DAMP && (sea[k - 1] || sea[k + 1] || sea[k - nx] || sea[k + nx])) edge.push_back(k);
  }
  const auto outTo = [&](int k, int r) {
    const int i = k % nx, j = (k - i) / nx;
    int x = 0, z = 0;
    for (int b = max(-j, -r); b <= min(nz - 1 - j, r); b++) for (int a = max(-i, -r); a <= min(nx - 1 - i, r); a++) if (sea[k + b * nx + a]) x += a, z += b;
    return unit(x, z);
  };
  // beaches: gentle shore that goes on for a while, both sides of the water's edge
  Bytes flat(N);
  const int span = static_cast<int>(max(1, round(6 / cell)));
  for (const int k : edge) {
    const V2 way = outTo(k, span + 1);
    const int i = k % nx, j = (k - i) / nx;
    const auto at = [&](int d) -> double { return g.high[static_cast<int>(clamp(round(j + way[1] * d), 0, nz - 1)) * nx + static_cast<int>(clamp(round(i + way[0] * d), 0, nx - 1))]; };
    const double rise = (at(-span) - at(span)) / (2 * span * cell);
    if (rise > 0.005 && rise < 0.16 && slopeAt(g, k) < 0.2) flat[k] = 1;
  }
  Bytes seen(N);
  const int r = static_cast<int>(max(1, round(9 / cell))) + 1;
  List<Found> beaches;
  for (const int first : edge) {
    if (!flat[first] || seen[first]) continue;
    List<int> list{first};
    seen[first] = 1;
    double sx = 0, sz = 0;
    for (std::size_t c = 0; c < list.size(); c++) {
      const int k = list[c], i = k % nx, j = (k - i) / nx;
      sx += i, sz += j;
      for (int b = max(0, j - r); b <= min(nz - 1, j + r); b++) for (int a = max(0, i - r); a <= min(nx - 1, i + r); a++) if (flat[b * nx + a] && !seen[b * nx + a]) seen[b * nx + a] = 1, list.push_back(b * nx + a);
    }
    const double far = double(list.size()) * cell;
    if (far < max(40, long_ * 0.02)) continue;
    // a long shore is several beaches, each told where the middle of it is
    const double pieces = max(1, min(6, round(far / max(260, long_ * 0.18))));
    if (pieces == 1) {
      const double mx = sx / double(list.size()), mz = sz / double(list.size());
      int best = first;
      double least = INF;
      for (const int k : list) {
        const double d = ((k % nx) - mx) * ((k % nx) - mx) + ((k / nx) - mz) * ((k / nx) - mz);
        if (d < least) least = d, best = k;
      }
      beaches.push_back({.kind = "beach", .at = spotOf(g, best), .facing = outTo(best, r + 2), .size = far / 2});
    } else {
      struct Place { V2 at; int k; };
      for (const Place& q : apart(map(list, [&](int k) { return Place{spotOf(g, k), k}; }), [&](const Place& p) { return -slopeAt(g, p.k); }, [&](const Place&) { return far / pieces / 1.6; }, pieces)) beaches.push_back({.kind = "beach", .at = q.at, .facing = outTo(q.k, r + 2), .size = far / pieces / 2});
    }
  }
  append(out, apart(beaches, [](const Found& b) { return b.size; }, [&](const Found&) { return long_ * 0.1; }, 8));
  // coves and headlands: how much of what lies round a place on the shore is land, looked at close by and from farther off, for a bay may be of any size
  struct Bend { int k; V2 at; double much, R; };
  const int by = static_cast<int>(max(1, round((max(nx, nz) - 1) / 256.0))), cx = (nx - 1) / by + 1, cz = (nz - 1) / by + 1;
  Floats land_(static_cast<std::size_t>(cx) * cz);
  List<Bend> bends;
  for (int j = 0, q = 0; j < cz; j++) for (int i = 0; i < cx; i++, q++) land_[q] = sea[j * by * nx + i * by] ? 0 : 1;
  for (const double R : {clamp(long_ * 0.04, 36, 160), clamp(long_ * 0.1, 80, 420)}) {
    const Floats share = land::blur(land_, cx, cz, static_cast<int>(max(1, round((R * 0.6) / (cell * by)))), 2);
    const int away = static_cast<int>(ceil((R * 0.8) / cell));
    for (const int k : edge) {
      const int i = k % nx, j = (k - i) / nx;
      const double s = share[static_cast<int>(min(cz - 1, round(double(j) / by))) * cx + static_cast<int>(min(cx - 1, round(double(i) / by)))];
      if (i > away && i < nx - away && j > away && j < nz - away && (s > 0.62 || (s < 0.38 && s > 0.05))) bends.push_back({k, spotOf(g, k), s - 0.5, R});
    }
  }
  const double most = clamp(round(long_ / 500), 2, 7);
  for (const bool cove : {true, false})
    for (const Bend& f : apart(filter(bends, [&](const Bend& b) { return cove ? b.much > 0 && land.body[b.k] != 0 : b.much < 0; }), [](const Bend& b) { return abs(b.much); }, [](const Bend& b) { return b.R * 2.6; }, most))
      out.push_back({.kind = cove ? "cove" : "headland", .at = f.at, .facing = outTo(f.k, static_cast<int>(max(2, round((f.R * 0.7) / cell)))), .size = f.R});
  return out;
}

// ---- in and out of the woods ----
Woods woodsIn(const Land& land, const Going& g) {
  const double cell = max(g.cell, longOf(land) / 104);
  Woods w{.nx = static_cast<int>(floor(land.model->size[0] / cell)) + 1, .nz = static_cast<int>(floor(land.model->size[1] / cell)) + 1, .cell = cell};
  w.shut.resize(static_cast<std::size_t>(w.nx) * w.nz), w.high.resize(w.shut.size());
  const scatter::Lie& l = scatter::lieOf(land);
  const List<double> tall = map(l.countries, [](const scatter::Country& c) {
    double all = 0, s = 0;
    for (const auto& [id, share] : c.kind.stand.trees) all += share;
    for (const auto& [id, share] : c.kind.stand.trees) { const V2& height = flora::speciesOf(id).height; s += ((height[0] + height[1]) / 2) * (share / all); }
    return s;
  });
  if (!some(l.countries, [](const scatter::Country& c) { return !c.kind.stand.trees.empty() && c.kind.stand.close > 0.15; })) return w;
  for (int j = 0, k = 0; j < w.nz; j++) for (int i = 0; i < w.nx; i++, k++) {
    const double x = g.x0 + i * cell, z = g.z0 + j * cell;
    const int q = pointAt(g, x, z);
    if (g.deep[q] > DAMP) continue;
    const scatter::Country& c = l.countries[land.kind[q]];
    if (c.kind.stand.trees.empty()) continue;
    const double s = scatter::shutAt(c, scatter::groveAt(l, x, z)) * smooth(1.2, 0.7, slopeAt(g, q)) * scatter::heightLeaves(l, c, x, z, g.high[q]);
    if (s > 0.02 && !(land.model->use && fields::isKept(land, x, z, 1))) w.shut[k] = s, w.high[k] = tall[land.kind[q]] * smooth(0.12, 0.45, s);
  }
  return w;
}
/** Open ground with a wood all round it. */
List<Found> clearings(const Land& land, const Going& g, const Woods& w) {
  const int nx = w.nx, nz = w.nz;
  const double cell = w.cell, long_ = longOf(land);
  Floats far(w.shut.size());
  for (std::size_t k = 0; k < far.size(); k++) far[k] = w.shut[k] > 0.4 ? 0 : 1;
  distances(far, nx, nz, cell);
  struct Glade { V2 at; double size, ring; };
  List<Glade> list;
  for (int j = 1; j < nz - 1; j++) for (int i = 1; i < nx - 1; i++) {
    const int k = j * nx + i;
    const double d = far[k];
    if (d < max(12, cell * 1.4) || d > 110 || far[k - 1] > d || far[k + 1] > d || far[k - nx] > d || far[k + nx] > d) continue;
    const double x = g.x0 + i * cell, z = g.z0 + j * cell;
    const int q = pointAt(g, x, z);
    if (g.shore[q] < 6 || slopeAt(g, q) > 0.25) continue;
    int ring = 0;
    for (int a = 0; a < 16; a++) {
      const double r = d * 1.25 + cell * 1.2;
      if (shutBy(w, g, x + cos((a * TAU) / 16) * r, z + sin((a * TAU) / 16) * r) > 0.3) ring++;
    }
    if (ring >= 11) list.push_back({{x, z}, d, ring / 16.0});
  }
  // the raster is coarse, so each is gone over again from its middle out to the trees, and its middle put where that is
  List<Found> out;
  for (const Glade& f : apart(list, [](const Glade& q) { return q.ring * min(q.size, 60); }, [&](const Glade&) { return long_ * 0.08; }, 10)) {
    V2 at = f.at;
    double size = 0;
    for (int pass = 0; pass < 2; pass++) {
      double x = 0, z = 0;
      List<double> r;
      for (int a = 0; a < 12; a++) {
        const double c = cos((a * TAU) / 12), n = sin((a * TAU) / 12);
        double d = 3;
        while (d < 120 && (pass ? scatter::treesOver(land, at[0] + c * d, at[1] + n * d)[0] : shutBy(w, g, at[0] + c * d, at[1] + n * d)) < 0.35) d += max(3, d * 0.15);
        r.push_back(d), x += (c * d) / 6, z += (n * d) / 6;
      }
      std::sort(r.begin(), r.end());
      size = r[3];
      if (!pass) at = {at[0] + x * 0.8, at[1] + z * 0.8};
    }
    if (size >= 10 && scatter::treesOver(land, at[0], at[1])[0] < 0.2 && g.deep[pointAt(g, at[0], at[1])] <= DAMP) out.push_back({.kind = "clearing", .at = at, .size = size});
  }
  return slice(out, 0, 8);
}

// ---- what is seen ----
constexpr int WAYS = 40, SECTOR = 5;
/** How much there is to see from a place out to `far` metres: ground, km², and more of it what lies deep under the eye or high over it, and water; the way most of it lies; and how far off that is in the mean, metres. A wood hides what is behind it. */
struct Seen { double much = 0; V2 way{}; double reach = 0; };
Seen seenFrom(const Land& land, const Coarse& c, const Woods& w, double x, double z, double y, double far, int ways = WAYS) {
  const auto& b = land.beyond;
  const double depth = max(30, (land.high - land.low) * 0.4), woody = c.cell / w.cell, u0 = (x - c.g.x0) / c.cell, v0 = (z - c.g.z0) / c.cell;
  Doubles by(ways), long_(ways);
  double much = 0;
  for (int q = 0; q < ways; q++) {
    const double dx = cos((double(q) / ways) * TAU), dz = sin((double(q) / ways) * TAU);
    double top = -INF;
    for (double r = c.cell * 1.5, step = c.cell; r < far; r += step, step = max(c.cell, r * 0.045)) {
      const double u = u0 + (dx * r) / c.cell, v = v0 + (dz * r) / c.cell;
      double h, wood = 0;
      bool wet = false;
      if (u >= 0 && v >= 0 && u <= c.nx - 1 && v <= c.nz - 1) {
        const int k = static_cast<int>(round(v)) * c.nx + static_cast<int>(round(u));
        h = c.h[k], wet = c.wet[k], wood = w.high[static_cast<int>(min(w.nz - 1, round(v * woody))) * w.nx + static_cast<int>(min(w.nx - 1, round(u * woody)))];
      } else if (b) {
        h = linear(b->height, b->nx, b->nz, clamp((x + dx * r) / b->cell + (b->nx - 1) / 2.0, 0, b->nx - 1), clamp((z + dz * r) / b->cell + (b->nz - 1) / 2.0, 0, b->nz - 1));
        if (land.model->waters.sea && h < 0) h = 0, wet = true;
      } else break;
      const double t = (h + wood - y) / r;
      if (t < top) continue;
      top = t;
      // (what lies far off fills less of the eye than what is near, and a plain is soon seen)
      const double e = r * step * smooth(far * 1.3, far * 0.2, r) * (wet ? 0.8 : 0.3 + 0.7 * smooth(0, depth, abs(h - y)));
      by[q] += e, long_[q] += e * r, much += e;
    }
  }
  double best = -1, reach = 0;
  V2 way{0, -1};
  for (int q = 0; q < ways; q++) {
    double s = 0, l = 0;
    for (int e = -SECTOR; e <= SECTOR; e++) s += by[(q + e + ways) % ways], l += long_[(q + e + ways) % ways];
    if (s > best) best = s, way = {cos((double(q) / ways) * TAU), sin((double(q) / ways) * TAU)}, reach = l / either(s, 1);
  }
  return {(much * TAU) / ways / 1e6, way, reach};
}
List<Found> views(const Land& land, const Coarse& c, const Woods& w, const List<Found>& marks) {
  const int nx = c.nx, nz = c.nz;
  const Floats& h = c.h;
  const Going& g = c.g;
  const double long_ = longOf(land);
  const Floats mean = land::blur(h, nx, nz, static_cast<int>(max(2, round((long_ * 0.05) / c.cell))), 1);
  struct View { V2 at, facing; double size, much; };
  List<View> list;
  List<V2> at;
  for (const Found& m : marks) if (includes({"summit", "headland", "pass"}, m.kind)) at.push_back(m.at);
  // places that stand over what is round them, the spur of a hill as well as its top
  struct Spur { V2 at; double over; };
  List<Spur> spurs;
  for (int j = 4; j < nz - 4; j += 2) for (int i = 4; i < nx - 4; i += 2) {
    const int k = j * nx + i;
    const auto stood = [&](int q) { return h[q] - mean[q]; };
    const double over = stood(k);
    if (over > 2 && over >= stood(k - 2) && over >= stood(k + 2) && over >= stood(k - 2 * nx) && over >= stood(k + 2 * nx)) spurs.push_back({spot(c, k), over});
  }
  for (const Spur& s : apart(spurs, [](const Spur& q) { return q.over; }, [&](const Spur&) { return long_ * 0.04; }, 60)) at.push_back(s.at);
  double mid = 0;
  for (const V2& p : at) {
    const int k = pointAt(g, p[0], p[1]);
    // (nor is a rock that the next tide is over, however far one sees from it)
    if (g.deep[k] > DAMP || slopeAt(g, k) > 0.7 || (land.model->waters.sea && g.high[k] < min(4, land.high * 0.4)) || waterAt(land, p[0], p[1])) continue;
    const Seen s = seenFrom(land, c, w, p[0], p[1], g.high[k] + 2.5, min(3500, long_ * 1.4));
    const double open = s.much * (1 - 0.6 * shutBy(w, g, p[0], p[1]));
    mid += open, list.push_back({p, s.way, s.reach, open});
  }
  mid /= list.empty() ? 1.0 : double(list.size());
  double most = 0;
  for (const View& f : list) most = max(most, f.much);
  // (the best there is, however flat the land, and others that are better than most)
  return map(apart(filter(list, [&](const View& f) { return f.much == most || f.much > mid * 1.05; }), [](const View& f) { return f.much; }, [&](const View&) { return long_ * 0.16; }, 10), [](const View& f) { return Found{.kind = "view", .at = f.at, .facing = f.facing, .size = f.size}; });
}

// ---- where one begins ----
/** Places to begin, the best first: dry, level and open, water within a walk, something to look at, on the largest piece of ground that hangs together; among mountains down where the rivers are. */
List<Found> begins(const Land& land, const Coarse& c, const Woods& w, const List<Found>& marks) {
  const Going &g = c.g, whole = fewer(g, c);
  const Parts part = parts(whole, legsOf({.climb = 35, .wade = 0.6}));
  const int main = part.sizes.empty() ? 0 : part.sizes[0][0];
  const double hx = land.model->size[0] / 2, hz = land.model->size[1] / 2, long_ = max(hx, hz) * 2, step = max(g.cell, long_ / 128), floor = land.model->waters.sea ? max(0, land.low) : land.low, relief = max(1, land.high - floor), deep = smooth(40, 260, relief);
  struct Place { V2 at; double worth; };
  List<Place> list;
  // (asked for less and less until there is somewhere, and more of it than a shelf at the edge of the ice: a rock in the sea has no meadow by a stream)
  struct Less { double steep, edge; bool only; };
  for (const auto& [steep, edge, only] : {Less{0.12 + 0.12 * deep, 0.1, true}, Less{0.3, 0.05, true}, Less{1.2, 0, true}, Less{9, 0, false}}) {
    for (double z = -hz * (1 - edge * 2) + step / 2; z < hz * (1 - edge * 2); z += step) for (double x = -hx * (1 - edge * 2) + step / 2; x < hx * (1 - edge * 2); x += step) {
      const int k = pointAt(g, x, z);
      const double s = slopeAt(g, k), shut = shutBy(w, g, x, z);
      if (g.deep[k] > DAMP || (only && part.of[pointAt(whole, x, z)] != main) || s > steep || (steep < 0.25 && (shut > 0.12 || g.shore[k] < 8 || land.damp[k] > 215 || land.ice[k] > 0))) continue;
      const double near = g.shore[k], wide = smooth(0, 60, near);
      list.push_back({{x, z}, 0.3 * (1 - s / steep) + 0.3 * smooth(700, 90, near) * smooth(6, 30, near) * wide + 0.12 * (1 - len(x / hx, z / hz) / 1.42) + 0.15 * (land.open[k] / 255.0) - 0.3 * shut - 0.45 * deep * smooth(0.1, 0.6, (g.high[k] - floor) / relief)});
    }
    if (list.size() > 12) break;
  }
  if (list.empty()) return {};
  list = apart(list, [](const Place& s) { return s.worth; }, [&](const Place&) { return long_ * 0.03; }, 48);
  const List<Seen> seen = map(list, [&](const Place& s) { return seenFrom(land, c, w, s.at[0], s.at[1], g.high[pointAt(g, s.at[0], s.at[1])] + 2, min(2500, long_), 24); });
  double most = 1e-9;
  for (const Seen& s : seen) most = max(most, s.much);
  // something with a name within a walk makes a beginning
  const auto named = [&](const V2& at) {
    int n = 0;
    for (const Found& m : marks) if (len(m.at[0] - at[0], m.at[1] - at[1]) < max(200, long_ * 0.15)) n++;
    return n;
  };
  struct Tried { V2 at; double worth; V2 way; };
  List<Tried> tried;
  for (std::size_t i = 0; i < list.size(); i++) tried.push_back({list[i].at, list[i].worth + 0.35 * sqrt(seen[i].much / most) + 0.04 * min(4, named(list[i].at)), seen[i].way});
  return map(apart(tried, [](const Tried& t) { return t.worth; }, [&](const Tried&) { return long_ * 0.05; }, 16), [](const Tried& t) { return Found{.kind = "spawn", .at = t.at, .facing = t.way, .size = 6}; });
}

// ---- room to stand ----
/** What stands near a place and is higher than a step: how high, and how wide about its middle at the height of an eye. */
struct Near { double x = 0, z = 0, h = 0, r = 0; };
/** How far one is to see past what stands near, metres. */
constexpr double OPEN = 16;
/** A place to stand and the way to look from it: how far one sees that way, OPEN at the most, and what the place is worth by that and by how level it is. */
struct Room { V2 at{}, facing{}; double clear = 0, worth = 0; };
/** What of these layers matters to whoever stands up to `by` metres from a place. Only what is round it is asked for: to grow every plant of a land takes longer than all the rest of this. */
List<Near> about(const Land& land, const V2& at, double by, std::initializer_list<const char*> layers) {
  List<Near> out;
  for (const Str layer : layers) for (const Standing& t : scatter::thingsNear(land, layer, at[0], at[1], by + (layer == "rocks" || layer == "trees" ? 14 : 4))) {
    const Rock* r = some(rocks::ROCKS(), [&](const RockForm& f) { return f.id == t.kind; }) ? &rocks::rockOf(t.kind, t.variant) : nullptr;
    const Plant* p = r ? nullptr : &flora::plantOf(t.kind, t.variant);
    const double h = (r ? r->size[1] : p->height) * t.scale;
    // (a tree whose boughs hang to where an eye is stands in the way as wide as its crown)
    if (h >= STEP) out.push_back({t.at[0], t.at[2], h, (r ? len(r->size[0], r->size[2]) / 2 : layer == "trees" && p->clear * t.scale > 2 ? p->trunk : p->crown * 0.85) * t.scale});
  }
  return out;
}
/**
 * The nearest place to one from which the way ahead is open, with two metres clear about it of trunks, bushes and rocks, level enough and not far up or down from it; and the way to look from there, turned
 * no more than it must be, and `most` radians at the most, for nothing to stand before the eyes. Where all is shut it is the place, and the way, that sees farthest.
 * `may` says where it may be moved to: not over a hedge.
 */
Room roomAt(const Land& land, const List<Near>& near, const V2& at, const V2& facing, double most, double by, Call<bool(double x, double z)> may = nullptr) {
  const double x = at[0], z = at[1], fx = facing[0], fz = facing[1], y = groundAt(land, x, z);
  const int steps = static_cast<int>(round(most / (TAU / 30)));
  const auto steep = [&](double a, double b) { return len(groundAt(land, a + 1.5, b) - groundAt(land, a - 1.5, b), groundAt(land, a, b + 1.5) - groundAt(land, a, b - 1.5)) / 3; };
  Room room{.at = at, .facing = facing, .clear = 0, .worth = -INF};
  double open = -INF;
  for (int r = 0; r <= by; r += 2) for (int a = 0; a < (r ? 12 : 1); a++) {
    const double px = x + r * cos((a * TAU) / 12), pz = z + r * sin((a * TAU) / 12), h = groundAt(land, px, pz);
    if (!every(near, [&](const Near& t) { return len(t.x - px, t.z - pz) > t.r + 2; }) || abs(h - y) > r * 0.4 || (r && may && !may(px, pz)) || waterAt(land, px, pz)) continue;
    const double slope = 15 * max(0, steep(px, pz) - 0.25), less = r * 0.2 + slope;
    // (a turn of 12 degrees to one side, to the other, then twice that)
    for (int i = 0; i <= steps * 2; i++) {
      const int n = (i + 1) >> 1;
      const double b = ((i & 1 ? 1 : -1) * n * TAU) / 30, dx = fx * cos(b) - fz * sin(b), dz = fx * sin(b) + fz * cos(b);
      double clear = OPEN;
      // (nor is one to stand with a bank before one's face)
      for (const double u : {1.5, 3.0, 6.0, 10.0}) if (u < clear && groundAt(land, px + dx * u, pz + dz * u) > h + 1.4) clear = u;
      for (const Near& t : near) {
        const double u = (t.x - px) * dx + (t.z - pz) * dz, off = abs((t.x - px) * dz - (t.z - pz) * dx);
        if (t.h > 1.2 && u > 0 && u - t.r < clear && off < t.r + 0.6 + u * 0.1) clear = max(0, u - t.r);
      }
      if (clear - n * 0.7 - less > open) open = clear - n * 0.7 - less, room = {{px, pz}, {dx, dz}, clear, clear - slope};
    }
    if (open >= OPEN - steps * 0.35 - r * 0.2) break;
  }
  return room;
}

// ---- kept ----
struct Wild {
  /** The land without anything built, put or felled. (It lies beside its own heights, and does not count as theirs.) */
  Land bare;
  List<Found> marks, begins;
  /** The clear spot at each of the places to begin that was asked for, by its place in `begins`; -1 for the middle of the land. */
  std::map<int, Room> rooms;
  /** Where fields have hedges or walls: what is come to from the first of these. */
  Opt<Reached> come;
};
/** How much of the ground one is to come to from where one begins. */
constexpr double FAIR = 0.2;
Wild& wildMarks(const Land& land) {
  const Side& side = land.height.side();
  if (Wild* had = side.find<Wild>()) return *had;
  // (put in its place first: what is worked out from the bare land is kept beside it)
  Wild& k = side.put(Wild{.bare = land});
  Land& bare = k.bare;
  bare.height = land.height.unowned();
  if (!land.laid.empty() || !land.model->gone.empty()) {
    auto model = std::make_shared<Model>(*land.model);
    model->works.clear(), model->gone.clear(), bare.model = model, bare.laid = LaidList(List<std::shared_ptr<const Laid>>());
  }
  const Going& g = wildGoing(bare);
  const Coarse c = coarseOf(bare, g);
  const Woods& w = woodsOf(bare, g);
  Tops top = tops(c, bare);
  List<Found>& found = k.marks;
  append(found, top.summits), append(found, top.passes), append(found, rivers(bare, g)), append(found, shores(bare, g)), append(found, clearings(bare, g, w));
  for (const Lake& l : bare.lakes) if (l.area > 300) found.push_back({.kind = "lake", .at = l.middle, .y = l.level, .size = sqrt(l.area / 3.1416), .of = l.id, .id = "lake/" + l.id});
  // (five of them; a ledge under a rock face or a thicket is no view, whatever is behind it)
  int left = 5;
  for (const Found& v : views(bare, c, w, found)) {
    const Room r = roomAt(bare, about(bare, v.at, 4, {"trees", "under", "rocks"}), v.at, *v.facing, TAU / 10, 4);
    if (r.clear > OPEN / 3) found.push_back(v), found.back().at = r.at, found.back().facing = r.facing, left--;
    if (!left) break;
  }
  // (what no river, no lake and no way gave a name is numbered, the greatest of its kind first)
  Named<int> count;
  for (Found& m : found) if (m.id.empty()) m.id = m.kind + std::to_string(++count[m.kind]);
  // (nobody begins in a pen, if there is another place: the first that a fair share of the land is come to from, or else the one with the most. Without hedges and walls they are all on ground that hangs together)
  const List<Found> list = begins(bare, c, w, found);
  int first = 0;
  if (const auto& use = land.model->use; use && (use->bounds.find("hedge") != Str::npos || use->bounds.find("wall") != Str::npos))
    for (std::size_t i = 0; i < list.size() && !(k.come && k.come->share >= FAIR); i++) {
      if (k.come && k.come->has(list[i].at[0], list[i].at[1])) continue;
      Reached r = reach(bare, list[i].at);
      if (!k.come || r.share > k.come->share) k.come = std::move(r), first = static_cast<int>(i);
    }
  k.begins = slice(list, first), append(k.begins, slice(list, 0, first));
  return k;
}
/** Whether no yard, pool or pit was made of a place: the raster knows no better than to the half of its cell. */
bool isOpen(const Land& land, const Going& g, double x, double z) {
  return g.built.at(pointAt(g, x, z)) != BUILT && !some(land.laid, [&](const auto& l) {
    const Ring* outline = floorRing(l->work);
    return outline && x >= l->box[0] && x <= l->box[2] && z >= l->box[1] && z <= l->box[3] && inside(*outline, x, z);
  });
}
/** The spot at a place to begin that is clear of trunks and stones: as the wild land has it, whatever was felled about it, unless something that was built or put there now stands in it or before it. `wild`: whether it is that of the wild land. */
struct Cleared { Room room; bool wild = false; };
Cleared clearAt(const Land& land, const Going& g, Wild& wild, int number, const Found& begin) {
  const double by = 12;
  const V2 at = begin.at, facing = *begin.facing;
  const bool comes = wild.come && wild.come->has(at[0], at[1]);
  const auto stood = [&](const Land& l) { return about(l, at, by, {"trees", "under", "rocks", "stones"}); };
  const auto had = wild.rooms.find(number);
  const Room room = had != wild.rooms.end() ? had->second : comes ? roomAt(wild.bare, stood(wild.bare), at, facing, TAU / 5, by, [&](double x, double z) { return wild.come->has(x, z); }) : roomAt(wild.bare, stood(wild.bare), at, facing, TAU / 5, by);
  if (had == wild.rooms.end()) wild.rooms.emplace(number, room);
  if (!scatter::nearAny(land.laid, at[0], at[1], by * 2 + OPEN)) return {room, true};
  Opt<Land> whole;
  if (!land.model->gone.empty()) {
    auto model = std::make_shared<Model>(*land.model);
    model->gone.clear(), whole = land, whole->model = model;
  }
  const Land& now = whole ? *whole : land;
  const List<Near> near = stood(now);
  const double x = room.at[0], z = room.at[1];
  const auto may = [&](double px, double pz) { return (!comes || wild.come->has(px, pz)) && isOpen(land, g, px, pz); };
  // (in a thicket there is no clear spot, and only what is new in it counts)
  bool stays;
  if (room.worth > -INF) stays = roomAt(now, near, room.at, room.facing, 0, 0).worth > room.worth - 1e-6;
  else {
    const List<Near> shut = stood(wild.bare);
    stays = !some(near, [&](const Near& t) { return len(t.x - x, t.z - z) < t.r + 2 && !some(shut, [&](const Near& o) { return o.x == t.x && o.z == t.z; }); });
  }
  if (stays && isOpen(land, g, x, z)) return {room, true};
  const Room next = roomAt(now, near, at, facing, TAU / 5, by, may);
  return {next.worth > -INF || !whole ? next : roomAt(land, stood(land), at, facing, TAU / 5, by, may), false};
}
}  // namespace

const Woods& woodsOf(const Land& land, const Going& g) { return land.height.side().keep<Woods>([&] { return woodsIn(land, g); }); }
List<Mark> marksOf(const Land& land) {
  Wild& wild = wildMarks(land);
  const Going& g = goingOf(land);
  const auto stand = [&](const Found& m) { return Mark{.id = m.id, .kind = m.kind, .at = {m.at[0], m.y ? *m.y : groundAt(land, m.at[0], m.at[1]), m.at[1]}, .facing = m.facing, .size = m.size, .of = m.of}; };
  List<Mark> out = map(wild.marks, stand);
  for (const auto& l : land.laid) if (l->crossings) for (std::size_t i = 0; i < l->crossings->size(); i++) {
    const Laid::Crossed& c = (*l->crossings)[i];
    out.push_back({.id = "crossing/" + l->work.id + "." + std::to_string(i + 1), .kind = "crossing", .at = {c.at[0], c.level + c.over, c.at[1]}, .facing = V2{sin(c.turn), cos(c.turn)}, .size = c.to - c.from, .of = l->work.id});
  }
  // the first beginning that no yard or pit was made of (a way to it leaves it where it is), moved off whatever tree or stone stands there
  static const Found MIDDLE{.kind = "spawn", .at = {0, 0}, .facing = V2{0, -1}, .size = 6};
  const List<Found>& list = wild.begins;
  int spawn = list.empty() ? -1 : 0;
  Opt<Room> room;
  for (std::size_t i = 0; i < list.size(); i++) {
    const V2& at = list[i].at;
    if (!isOpen(land, g, at[0], at[1]) || g.deep[pointAt(g, at[0], at[1])] > DAMP) continue;
    const Cleared r = clearAt(land, g, wild, static_cast<int>(i), list[i]);
    const bool clear = r.room.worth > -INF;
    if (!room || clear) spawn = static_cast<int>(i), room = r.room;
    // (nor is it one that is built up all round; but in a thicket there never was a clear spot)
    if (clear || r.wild) break;
  }
  Found last = spawn < 0 ? MIDDLE : list[spawn];
  if (!room) room = clearAt(land, g, wild, spawn, last).room;
  last.id = "spawn", last.at = room->at, last.facing = room->facing;
  if (const Opt<Water> wet = waterAt(land, last.at[0], last.at[1])) last.y = wet->level;
  out.push_back(stand(last));
  return out;
}

}  // namespace env::game
