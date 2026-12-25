// What is kept by squares of ground: so many of them, and the one that was put in longest ago goes first.
#pragma once
#include "../base.h"

namespace env::game {

inline int64_t squareKey(int i, int j) { return (int64_t(i) + 32768) * 65536 + j + 32768; }
template <class T> class Squares {
  std::unordered_map<int64_t, T> all;
  std::deque<int64_t> order;

 public:
  T* find(int64_t k) { const auto p = all.find(k); return p == all.end() ? nullptr : &p->second; }
  /** One that is not there yet. */
  T& put(int64_t k, T it, std::size_t most) {
    if (all.size() >= most) all.erase(order.front()), order.pop_front();
    order.push_back(k);
    return all.insert_or_assign(k, std::move(it)).first->second;
  }
};

}  // namespace env::game
