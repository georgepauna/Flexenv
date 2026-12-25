#include "pens.h"
#include "../rng.h"

namespace env::fields {
namespace {
/** As a body goes that `reach` sends out: up no more than 40 degrees, in no deeper water. */
constexpr game::Legs LEGS{0.8391, game::WADE};
/** Points no farther apart than this find their way along a lane, metres. */
constexpr double FINE = 4;
/** The least ground that is worth going to, m²: what water and cliffs leave in smaller pieces nobody ploughs, and no gate is made to less than the second. */
constexpr double WORTH = 30000, SPECK = 60;

struct Pieces { Bytes of; };
/** The raster with its points no farther apart than `FINE`, and its rim no ground to go on: nobody gets round a hedge by the edge of the place. */
game::Going fine(const game::Going& g) {
  const int by = static_cast<int>(ceil(g.cell / FINE)), nx = (g.nx - 1) * by + 1, nz = (g.nz - 1) * by + 1;
  game::Going out;
  out.nx = nx, out.nz = nz, out.cell = g.cell / by, out.x0 = g.x0, out.z0 = g.z0;
  if (by < 2) out.high = g.high, out.deep = g.deep, out.built = g.built;
  else {
    const std::size_t N = static_cast<std::size_t>(nx) * static_cast<std::size_t>(nz);
    out.high.resize(N), out.deep.resize(N), out.built.resize(N);
    const Floats &h = g.high, &d = g.deep;
    for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
      const int a = min(g.nx - 2, i / by), b = min(g.nz - 2, j / by), q = b * g.nx + a;
      const double u = static_cast<double>(i) / by - a, v = static_cast<double>(j) / by - b;
      out.high[k] = (h[q] * (1 - u) + h[q + 1] * u) * (1 - v) + (h[q + g.nx] * (1 - u) + h[q + g.nx + 1] * u) * v;
      out.deep[k] = d[(v < 0.5 ? q : q + g.nx) + (u < 0.5 ? 0 : 1)];
    }
  }
  for (int i = 0; i < nx; i++) out.deep[i] = out.deep[(nz - 1) * nx + i] = INF;
  for (int j = 0; j < nz; j++) out.deep[j * nx] = out.deep[j * nx + nx - 1] = INF;
  return out;
}
/** A place in a hedge at which two pieces of ground meet, and how good a gate it makes: the greater the better. */
struct Pass { V2 at{}; double worth = -1; };
}  // namespace

const Bytes& mainland(const Land& land) {
  return land.height.side().keep<Pieces>([&] {
    const game::Going& g = game::wildGoing(land);
    const game::Parts p = game::parts(g, LEGS);
    double all = 0;
    for (const auto& s : p.sizes) all += s[1];
    const double least = min(WORTH / (g.cell * g.cell), all * 0.05);
    Bytes large(p.sizes.size() + 1);
    for (const auto& s : p.sizes) if (s[1] >= least) large[s[0]] = 1;
    Pieces m;
    m.of.resize(p.of.size());
    for (std::size_t k = 0; k < m.of.size(); k++) m.of[k] = large[p.of[k]];
    return m;
  }).of;
}

void shutBy(const game::Going& g, const List<const Bound*>& bounds, GatesBy gates, Call<void(const Across& c, const Bound& b)> f) {
  List<Across> all;
  List<char> shut;
  List<V2> near;
  for (const Bound* b : bounds) {
    if (b->kind != "hedge" && b->kind != "wall") continue;
    all.clear(), near.clear();
    for (int i = 0; i + 1 < static_cast<int>(b->line.size()); i++) {
      const V2 &a = b->line[i], &e = b->line[i + 1];
      game::crossed(g, a, e, [&](int k, int way, int from, int to, double t) { all.push_back(Across{k, way, from, to, {a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t}, i}); });
    }
    // (every line has places without a gate near by, and only a line that shuts something has to know its gates)
    if (all.empty()) continue;
    shut.assign(all.size(), 1);
    // (two gates at one place do no more than one)
    for (const V2& p : b->line) for (const V2& q : gates(p[0], p[1])) if (!includes(near, q)) near.push_back(q);
    for (const V2& q : near) {
      double best = g.cell * 1.5;
      int first = -1;
      for (std::size_t c = 0; c < all.size(); c++) {
        const double d = len(all[c].at[0] - q[0], all[c].at[1] - q[1]);
        if (d < GATE / 2) shut[c] = 0;
        if (d < best) best = d, first = static_cast<int>(c);
      }
      if (first >= 0 && alongLine(b->line, q[0], q[1]).far < 1) shut[first] = 0;
    }
    for (std::size_t c = 0; c < all.size(); c++) if (shut[c]) f(all[c], *b);
  }
}

Wanting::Wanting(const Land& land) : g(fine(game::wildGoing(land))), bars(static_cast<std::size_t>(g.nx) * static_cast<std::size_t>(g.nz)), seed(hash(land.model->seed, "fields/pens")) {}
bool Wanting::shut(const List<const Bound*>& bounds, GatesBy gates) {
  shutBy(g, bounds, gates, [&](const Across& c, const Bound& b) { bars[c.k] = static_cast<uint8_t>(bars[c.k] | 1 << c.way), found.push_back(Found{c, &b}); });
  return !found.empty();
}
void Wanting::part() { ground = game::parts(g, LEGS, &bars); }
void Wanting::open(BoundsBy near, Call<bool(double x, double z)> isField) {
  const double cell = g.cell;
  const Ints& of = ground.of;
  std::unordered_map<int, int> size;
  for (const auto& s : ground.sizes) size[s[0]] = s[1];
  // which piece meets which, and where best
  std::unordered_map<int, std::unordered_map<int, Pass>> meets;
  const auto field = [&](int k) { return isField(g.x0 + (k % g.nx) * cell, g.z0 + (k / g.nx) * cell); };
  for (const Found& one : found) {
    const Across& c = one.c;
    const Bound& b = *one.b;
    const int p = of[c.from], q = of[c.to];
    if (!p || !q || p == q || min(size[p], size[q]) * cell * cell < SPECK || abs(g.high[c.from] - g.high[c.to]) > LEGS.rise * cell || game::stands(g, c.from) > LEGS.rise || game::stands(g, c.to) > LEGS.rise) continue;
    // (not in a corner, nor where another hedge comes to this one)
    const double x = c.at[0], z = c.at[1], dx = b.line[c.piece + 1][0] - b.line[c.piece][0], dz = b.line[c.piece + 1][1] - b.line[c.piece][1];
    const bool corner = some(near(x, z), [&](const Bound* o) {
      if (o == &b || o->kind == "track") return false;
      const Along a = alongLine(o->line, x, z);
      const double ex = o->line[a.at + 1][0] - o->line[a.at][0], ez = o->line[a.at + 1][1] - o->line[a.at][1];
      return a.far < 3 && abs(ex * dz - ez * dx) > 0.35 * len(ex, ez) * len(dx, dz);
    });
    const double worth = (corner ? 0 : 4) + (field(c.from) && field(c.to) ? 0 : 2) + roll2(seed, c.k * 4 + c.way, 0);
    for (const auto& [a, e] : {std::pair{p, q}, std::pair{q, p}}) if (Pass& best = meets[a][e]; best.worth < worth) best = Pass{c.at, worth};
  }
  // from the greatest of what hangs together, then from the next that was not come to: across a river there is another
  std::unordered_set<int> come;
  for (const auto& s : ground.sizes) {
    if (!come.insert(s[0]).second) continue;
    List<int> list{s[0]};
    for (std::size_t n = 0; n < list.size(); n++) {
      const auto it = meets.find(list[n]);
      if (it == meets.end()) continue;
      List<std::pair<int, Pass>> next(it->second.begin(), it->second.end());
      sort(next, [](const auto& a, const auto& b) { return either(b.second.worth - a.second.worth, a.first - b.first); });
      for (const auto& [q, pass] : next) if (come.insert(q).second) list.push_back(q), out.push_back(pass.at);
    }
  }
}

}  // namespace env::fields
