// Threads that hold a place, lay outlines over one another and end, a hundred and more of them: what a thread keeps for
// itself has broken the heap before (kept.h), and then this ends with an error instead of a 0.
#include "../../include/flexenv.h"
#include "../clip.h"
#include <atomic>
#include <cstdio>
#include <thread>

int main() {
  flexenv::Asked asked;
  asked.place = "hills", asked.seed = 3, asked.size = 256.0;
  const auto plan = flexenv::planned(asked);
  if (!plan) return std::printf("%s\n", plan.why.c_str()), 2;
  std::atomic<int> well = 0;
  for (int round = 0; round < 25; round++) {
    std::vector<std::thread> all;
    for (int t = 0; t < 6; t++) all.emplace_back([&, t] {
      const env::MPoly a{{{{0, 0}, {10, 0}, {10, 10}, {0, 10}, {0, 0}}}}, b{{{{5.0 + t, 5}, {15, 5}, {15, 15}, {5, 15}, {5.0 + t, 5}}}};
      const bool cut = !env::clip::difference(a, {b}).empty() && !env::clip::union_(a, {b}).empty();
      const auto one = flexenv::hold(plan->model, false), two = flexenv::hold(plan->model, false);
      well += cut && one && two;
      if (t % 2) flexenv::leave();
    });
    for (auto& t : all) t.join();
  }
  std::printf("%d threads held a place and ended\n", int(well));
  return well == 150 ? 0 : 1;
}
