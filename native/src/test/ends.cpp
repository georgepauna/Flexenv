// What threads do with places. A hundred and more of them hold one, lay outlines over one another and end: what a thread keeps for
// itself has broken the heap before (kept.h), and then this ends with an error instead of a 0. And several hold one land at once, while
// the one that made it goes on asking and lets go of it before they are done: each must be told what a land of its own tells.
#include "../../include/flexenv.h"
#include "../clip.h"
#include <atomic>
#include <cstdio>
#include <thread>

using namespace flexenv;

/** Whatever of a land takes something that is kept beside it: heights, tiles with their woods, water, the hills' shade. */
std::string asked(double place, int begin) {
  std::string all;
  const auto say = [&](const auto& a) { all += a ? json(*a) : a.why; };
  const State now = *stateAt(place, {.day = 170, .hour = 9, .weather = "clear"});
  // (each begins elsewhere, so that no two work out the same at the same time; and what it is told is put in one order)
  std::vector<std::string> parts(6);
  for (int n = 0; n < 6; n++) {
    const int k = (n + begin) % 6;
    all.clear();
    if (k == 0) for (int i = 0; i < 3000; i++) { const auto h = heightOver(place, (i * 37 % 256) - 128 + i * 0.013, (i * 61 % 256) - 128 - i * 0.017); all += std::to_string(*h) + " "; }
    if (k == 1) say(facts(place));
    if (k == 2) if (const auto c = chosen(place, now, {4, 60, 9}, 60, 900, 60, 0)) { for (std::size_t i = 0; i < c->ground.size() && i < 12; i++) if (const auto g = ground(place, c->ground[i]); g && *g) all += json(**g); }
    if (k == 3) if (const auto c = chosen(place, now, {4, 60, 9}, 60, 900, 60, 0)) for (const Wet& w : c->water) say(water(place, w.tile));
    if (k == 4) say(hillShade(place, {0.6, 0.5, 0.62}));
    if (k == 5) say(pictures(place));
    parts[k] = all;
  }
  all.clear();
  for (const auto& p : parts) all += p;
  return all;
}

int together() {
  Asked ask;
  ask.place = "island", ask.seed = 2, ask.size = 512.0;
  const auto plan = planned(ask);
  if (!plan) return std::printf("%s\n", plan.why.c_str()), 1;
  const auto own = hold(plan->model, true);
  const std::string right = asked(*own, 0);
  const auto first = hold(plan->model, true);
  const MadePtr land = *made(*first);
  std::atomic<int> same = 0;
  std::vector<std::thread> all;
  for (int t = 0; t < 6; t++) all.emplace_back([&, t] {
    Answer<double> mine = t % 2 ? hold(plan->model, false) : hold(land);
    if (t % 2) same -= (bool)heightOver(*mine, 0, 0), bring(*mine, land);
    const MadePtr next = *made(*mine, t > 2);
    same += asked(*mine, t) == right;
    letGo(*mine), mine = hold(plan->model, false), bring(*mine, next), same += *heightOver(*mine, 3, 4) == *heightOver(*mine, 3, 4);
    leave();
  });
  const bool still = asked(*first, 3) == right;
  letGo(*first);
  for (auto& t : all) t.join();
  std::printf("%d of 12 answers of six threads on one land are right, and %s of its maker (%zu bytes each)\n", int(same), still ? "those" : "NOT those", right.size());
  return same == 12 && still ? 0 : 1;
}

int main() {
  Asked ask;
  ask.place = "hills", ask.seed = 3, ask.size = 256.0;
  const auto plan = planned(ask);
  if (!plan) return std::printf("%s\n", plan.why.c_str()), 2;
  std::atomic<int> well = 0;
  for (int round = 0; round < 25; round++) {
    std::vector<std::thread> all;
    for (int t = 0; t < 6; t++) all.emplace_back([&, t] {
      const env::MPoly a{{{{0, 0}, {10, 0}, {10, 10}, {0, 10}, {0, 0}}}}, b{{{{5.0 + t, 5}, {15, 5}, {15, 15}, {5, 15}, {5.0 + t, 5}}}};
      const bool cut = !env::clip::difference(a, {b}).empty() && !env::clip::union_(a, {b}).empty();
      const auto one = hold(plan->model, false), two = hold(plan->model, false);
      well += cut && one && two;
      if (t % 2) leave();
    });
    for (auto& t : all) t.join();
  }
  std::printf("%d threads held a place and ended\n", int(well));
  return (well == 150 ? 0 : 1) + together();
}
