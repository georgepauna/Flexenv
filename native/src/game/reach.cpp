#include "reach.h"
#include "../fields/index.h"
#include "../land/sample.h"
#include "../scatter/works.h"
#include "bodies.h"
#include "going.h"

namespace env::game {

namespace {
/** Points no farther apart than this follow a lane between two hedges, metres. */
constexpr double LANE = 4;
struct Barred { Bytes bars; };
/** Where works leave nothing standing of a hedge or a wall over more than one bush of it takes: places that a gate as wide as any could be at, or the middle of what is narrower. */
List<V2> clearedIn(const Land& land, const Bound& h) {
  List<V2> out, run;
  const bool hedge = h.kind == "hedge";
  const auto end = [&] {
    const int n = static_cast<int>(run.size()), edge = min(5, n >> 1);
    if (n > 4) append(out, slice(run, edge, max(edge + 1, n - edge)));
    run.clear();
  };
  if (!land.laid.empty() && (hedge || h.kind == "wall")) for (std::size_t i = 0; i + 1 < h.line.size(); i++) {
    const V2 &a = h.line[i], &b = h.line[i + 1];
    const int n = static_cast<int>(ceil(len(b[0] - a[0], b[1] - a[1]) * 2));
    for (int q = 0; q < n; q++) {
      const double x = lerp(a[0], b[0], double(q) / n), z = lerp(a[1], b[1], double(q) / n);
      if (hedge ? scatter::barred(land, "under", x, z, 0.03, 0.75) : scatter::barred(land, "stones", x, z, 0.4, 0.4)) run.push_back({x, z});
      else end();
    }
  }
  end();
  return out;
}
Bytes barsIn(const Land& land, const Going& g) {
  const double cell = g.cell, x0 = g.x0, z0 = g.z0;
  const std::size_t N = static_cast<std::size_t>(g.nx) * g.nz;
  Bytes b(N);
  const auto line = [&](const V2& a, const V2& c) { crossed(g, a, c, [&](int k, int way) { b[k] |= 1 << way; }); };
  for (const land::Wall& w : land::wallsOf(land)) for (std::size_t i = 0; i + 1 < w.line.size(); i++) if (min(w.top[i] - w.foot[i], w.top[i + 1] - w.foot[i + 1]) > STEP) line(w.line[i], w.line[i + 1]);
  for (const Brim& e : brims(land)) if (e.top - e.floor > STEP) line(e.a, e.b);
  if (!land.model->use) return b;
  List<const Bound*> all;
  std::unordered_set<const Bound*> had;
  Bytes lane(cell > LANE ? N : 0);
  const auto open = [&](int k) { return g.built[k] == WAY || g.built[k] == BRIDGE || (!lane.empty() && lane[k] == 1); };
  for (double z = z0; z <= -z0; z += 16) for (double x = x0; x <= -x0; x += 16) for (const Bound* h : fields::boundsNear(land, x, z)) if (had.insert(h).second) all.push_back(h);
  // (a lane between two hedges slips through between points far apart, and with it every field that opens on it: there the points it goes by are the lane)
  if (cell > LANE) for (const Bound* h : all) if (h->kind == "track") for (std::size_t i = 0; i + 1 < h->line.size(); i++) along(g, h->line[i], h->line[i + 1], [&](int k, double) { lane[k] = 1; });
  std::unordered_map<const Bound*, List<V2>> felled;
  for (const Gone& gone : land.model->gone) {
    const bool under = gone.layer == "under";
    if (!under && gone.layer != "stones") continue;
    for (const Bound* h : fields::boundsNear(land, gone.at[0], gone.at[1])) if (h->kind == (under ? "hedge" : "wall") && alongLine(h->line, gone.at[0], gone.at[1]).far < 0.3) felled[h].push_back(gone.at);
  }
  for (const Bound* h : all) {
    List<V2> gaps = felled.count(h) ? felled.at(h) : List<V2>(), here;
    append(gaps, clearedIn(land, *h));
    const auto gates = [&](double x, double z) -> const List<V2>& {
      if (gaps.empty()) return fields::gatesNear(land, x, z);
      here = fields::gatesNear(land, x, z), append(here, gaps);
      return here;
    };
    fields::shutBy(g, {h}, gates, [&](const fields::Across& c) { if (!open(c.from) && !open(c.to)) b[c.k] |= 1 << c.way; });
  }
  return b;
}
/** Marks, with 2, every point that a rock, a trunk or a stump stands on. */
void stoodOn(const Land& land, const Going& g, Bytes& mark) {
  const double cell = g.cell, x0 = g.x0, z0 = g.z0;
  for (int pz = static_cast<int>(floor(z0 / PLOT)); pz * PLOT < -z0; pz++) for (int px = static_cast<int>(floor(x0 / PLOT)); px * PLOT < -x0; px++) for (const BodyPtr& p : *bodiesOf(land, px, pz)) {
    const Body& b = *p;
    for (int j = static_cast<int>(max(0, ceil((b.box[1] - z0) / cell))); j <= min(g.nz - 1, floor((b.box[3] - z0) / cell)); j++)
      for (int i = static_cast<int>(max(0, ceil((b.box[0] - x0) / cell))); i <= min(g.nx - 1, floor((b.box[2] - x0) / cell)); i++) {
        const double x = x0 + i * cell, z = z0 + j * cell, y = land::groundAt(land, x, z);
        if (over(b, x, z) && topOf(b, x, z) > y + STEP && b.foot < y + 1.8) mark[j * g.nx + i] = 2;
      }
  }
}
}  // namespace

Legs legsOf(const ReachOptions& o) { return {.rise = tan((clamp(o.climb.value_or(40), 1, 85) * PI) / 180), .wade = o.wade.value_or(WADE)}; }
const Bytes& barsOf(const Land& land, const Going& g) { return land.side.keep<Barred>([&] { return Barred{barsIn(land, g)}; }).bars; }
int footOn(const Going& g, double x, double z, double wade) {
  const int k = pointAt(g, x, z), i = k % g.nx, j = (k - i) / g.nx;
  if (g.deep[k] <= wade) return k;
  int best = k, far = std::numeric_limits<int>::max();
  for (int b = max(0, j - 4); b <= min(g.nz - 1, j + 4); b++) for (int a = max(0, i - 4); a <= min(g.nx - 1, i + 4); a++) {
    const int q = b * g.nx + a, d = (a - i) * (a - i) + (b - j) * (b - j);
    if (g.deep[q] <= wade && d < far) far = d, best = q;
  }
  return best;
}
Reached reach(const Land& land, const V2& from, const ReachOptions& o) {
  const Going& g = goingOf(land);
  const Legs l = legsOf(o);
  const int nx = g.nx, nz = g.nz, start = footOn(g, from[0], from[1], l.wade);
  Bytes mask(static_cast<std::size_t>(nx) * nz);
  if (o.things) stoodOn(land, g, mask);
  int n = 0;
  if (g.deep[start] <= l.wade) {
    Ints list(mask.size());
    n = flood(g, start, l, mask, 1, list, &barsOf(land, g));
  }
  // (what is too steep to stand on is no ground anybody misses)
  int all = 0;
  for (int k = 0; k < nx * nz; k++) {
    if (mask[k] == 2) mask[k] = 0;
    else if (mask[k]) all++;
    else if (g.deep[k] <= l.wade && stands(g, k) <= l.rise) all++;
  }
  return {.share = all ? double(n) / all : 0, .area = n * g.cell * g.cell, .mask = std::move(mask), .nx = nx, .nz = nz, .x0 = g.x0, .z0 = g.z0, .cell = g.cell};
}
double slopeAt(const Going& g, int k) {
  const int nx = g.nx, i = k % nx, j = (k - i) / nx, w = i > 0 ? k - 1 : k, e = i < nx - 1 ? k + 1 : k, n = j > 0 ? k - nx : k, s = j < g.nz - 1 ? k + nx : k;
  const Floats& h = g.high;
  const double dx = (h[e] - h[w]) / ((e - w) * g.cell), dz = (h[s] - h[n]) / ((double(s - n) / nx) * g.cell);
  return sqrt(dx * dx + dz * dz);
}

}  // namespace env::game
