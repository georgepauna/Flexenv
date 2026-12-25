#include "prepare.h"
#include "../fields/index.h"
#include "../flora/index.h"
#include "../land/sample.h"
#include "../rocks/index.h"
#include "../scatter/held.h"
#include "../scatter/index.h"
#include "../scatter/lie.h"
#include "bodies.h"

namespace env::game {
using scatter::lying;

namespace {
/** Of the wild land's kinds, what is still to be grown; and whether its ground was asked about. */
struct Ungrown { List<std::pair<Str, Fn<void()>>> list; };
struct Trodden {};
List<std::pair<Str, Fn<void()>>>& growing(const Land& land) {
  auto& list = land.height.side().keep<Ungrown>([&] {
    const scatter::Countries all = scatter::countriesOf(land);
    Ungrown out;
    // (half of the forms of a kind at a time)
    const auto add = [&](auto of, int n, auto make) {
      List<Str> ids;
      const auto take = [&](const scatter::Country& c) { for (const Shares* s : of(c.kind.stand)) for (const auto& [id, share] : *s) if (!includes(ids, id)) ids.push_back(id); };
      for (const auto& c : all.countries) take(c);
      take(all.sea);
      for (const Str& id : ids) for (int h = 0; h < 2; h++) out.list.push_back({id, [=] { for (int v = h; v < n; v += 2) make(id, v); }});
    };
    add([](const Stand& s) { return std::array{&s.rocks.of, &s.stones.of}; }, ROCK_VARIANTS, [](const Str& kind, int v) { rocks::rockOf(kind, v); });
    add([](const Stand& s) { return std::array{&s.trees, &s.under}; }, VARIANTS, [](const Str& kind, int v) { flora::plantOf(kind, v); });
    return out;
  }).list;
  // (whoever asked about a solid meanwhile has had to grow them all)
  while (!list.empty() && isMeasured(list.back().first)) list.pop_back();
  return list;
}
/** What is made once for a land and its works, a step at a time: how many steps are left of each part of it, and one of them. */
struct Once_ { int (*left)(const Land&); void (*step)(const Land&, const V2& at); };
const Once_ once[] = {
  // (the ground between the points of the raster: whoever asks for one height waits for it)
  {[](const Land& l) { return lying.left(l) && !l.height.side().find<Trodden>() ? 1 : 0; }, [](const Land& l, const V2& at) { land::heightAt(l, at[0], at[1]), l.height.side().put(Trodden{}); }},
  {[](const Land& l) { return lying.left(l); }, [](const Land& l, const V2&) { lying.step(l); }},
  {[](const Land& l) { return static_cast<int>(growing(l).size()); }, [](const Land& l, const V2&) { auto& list = growing(l); const auto make = list.back().second; list.pop_back(), make(); }},
  {[](const Land& l) { return fields::fieldsLeft(l); }, [](const Land& l, const V2&) { fields::fieldsStep(l); }},
  {[](const Land& l) { return worksTold(l) ? 0 : 1; }, [](const Land& l, const V2&) { worksIn(l); }},
};
int leftOf(const Land& land) { int n = 0; for (const auto& o : once) n += o.left(land); return n; }
struct Spot { int px = 0, pz = 0; };
/** Of each land, how many layers of a plot have been strewn for this. */
struct Strewing { std::unordered_map<int64_t, int> done; };
/** Of each land, the plots of the country asked about last, the nearest first: a loading screen asks about the same some thousand times. */
struct Asked { double x = 0, z = 0, by = 0; List<Spot> plots; };
/** The plots anything within `far` metres of a place may have to do with, which has solids up to `side` metres from its foot: no more of them than are kept, and none that is all outside the land. */
const List<Spot>& round(const Land& land, const V2& at, double far, double side) {
  const double x = at[0], z = at[1], by = far + side, hx = land.model->size[0] / 2 + side, hz = land.model->size[1] / 2 + side;
  if (const Asked* had = land.side.find<Asked>(); had && had->x == x && had->z == z && had->by == by) return had->plots;
  struct Near { double off; Spot plot; };
  List<Near> all;
  for (int pz = static_cast<int>(floor(max(z - by, -hz) / PLOT)); pz <= floor(min(z + by, hz) / PLOT); pz++) for (int px = static_cast<int>(floor(max(x - by, -hx) / PLOT)); px <= floor(min(x + by, hx) / PLOT); px++) {
    const double ex = max(px * PLOT - x, 0, x - (px + 1) * PLOT), ez = max(pz * PLOT - z, 0, z - (pz + 1) * PLOT);
    if (len(max(0, ex - side), max(0, ez - side)) <= far) all.push_back({len(ex, ez), {px, pz}});
  }
  sort(all, [](const Near& a, const Near& b) { return a.off - b.off; });
  return land.side.put(Asked{x, z, by, map(slice(all, 0, PLOTS), [](const Near& q) { return q.plot; })}).plots;
}
/** How many pieces are not worked out yet of the country round a place, and the plot of the next. */
struct Missing { int left = 0; Opt<Spot> next; std::unordered_map<int64_t, int>& done; };
Missing missing(const Land& land, const V2& at, double far) {
  // (until the plants are grown the plots are counted as if the widest were a fig with its roots)
  // (and whoever asks about a place is told of the whole square it is in)
  const bool young = lying.left(land) > 0 || !growing(land).empty();
  const List<Spot>& plots = round(land, at, far, (young ? 21 : reachIn(land)) + CELL + CLOSE);
  Missing m{.done = land.side.keep<Strewing>([] { return Strewing{}; }).done};
  const int most = static_cast<int>(std::size(SOLID)) + 1;
  // (the nearest last: it is then the next, and of all these the last to be thrown out when others are wanted)
  for (std::size_t i = plots.size(); i--;) {
    const Spot p = plots[i];
    // (a land with one more house on it has every other plot from the land it was)
    if (!young && (isTold(land, p.px, p.pz) || isKnown(land, p.px, p.pz))) continue;
    const auto n = m.done.find(scatter::plotKey(p.px, p.pz));
    m.left += most - (n == m.done.end() ? 0 : n->second), m.next = p;
  }
  return m;
}
}  // namespace

int prepare(const Land& land, const V2& at, double far) {
  if (const Once_* first = find(once, [&](const Once_& o) { return o.left(land) > 0; })) {
    first->step(land, at);
    const int left = missing(land, at, far).left;
    return left + leftOf(land);
  }
  const Missing m = missing(land, at, far);
  if (!m.next) return 0;
  const int px = m.next->px, pz = m.next->pz;
  const int64_t key = scatter::plotKey(px, pz);
  const auto had = m.done.find(key);
  const int n = had == m.done.end() ? 0 : had->second;
  if (n < static_cast<int>(std::size(SOLID))) scatter::strew(land, SOLID[n], px, pz), m.done[key] = n + 1;
  else bodiesOf(land, px, pz), m.done.erase(key);
  return m.left - 1;
}
bool prepared(const Land& land, const V2& at, double far) { return every(once, [&](const Once_& o) { return o.left(land) == 0; }) && missing(land, at, far).left == 0; }

}  // namespace env::game
