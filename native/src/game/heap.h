// The least of a heap of numbers with a point to each.
#pragma once
#include "../base.h"

namespace env::game {

class Heap {
  List<double> f;
  List<int> k;

 public:
  int size() const { return static_cast<int>(f.size()); }
  void push(double cost, int point) {
    std::size_t i = f.size();
    f.push_back(cost), k.push_back(point);
    while (i > 0) {
      const std::size_t p = (i - 1) >> 1;
      if (f[p] <= cost) break;
      f[i] = f[p], k[i] = k[p], i = p;
    }
    f[i] = cost, k[i] = point;
  }
  int pop() {
    const int top = k[0], point = k.back();
    const double cost = f.back();
    f.pop_back(), k.pop_back();
    const std::size_t n = f.size();
    if (!n) return top;
    std::size_t i = 0;
    for (;;) {
      std::size_t c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && f[c + 1] < f[c]) c++;
      if (f[c] >= cost) break;
      f[i] = f[c], k[i] = k[c], i = c;
    }
    f[i] = cost, k[i] = point;
    return top;
  }
};

}  // namespace env::game
