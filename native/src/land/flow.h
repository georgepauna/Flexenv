// Which way water goes over a raster, found in a time that goes up only with its points: the wear asks it at every step. Each
// point gives its water to one lower neighbour, and a hollow gives it over its lowest lip, up the way the water came.
//
// A point has eight ways and country has all of them, so water that always went the steepest of eight would cut valleys that
// lie along the grid. With `jitter` each step throws a die for ways that are nearly as steep: over the steps of the wear a
// slope that faces between two ways sends its water both ways, in the shares that make its true direction.
#pragma once
#include "../base.h"

namespace env::land {

/** Numbers taken out lowest first, equal ones by what they stand for, so that the order never hangs on how they went in. */
class Heap {
  struct One { double key; int value; bool before(const One& o) const { return key < o.key || (key == o.key && value < o.value); } };
  List<One> all;
 public:
  explicit Heap(int n) { all.reserve(n); }
  int size() const { return static_cast<int>(all.size()); }
  void push(double key, int value) {
    const One one{key, value};
    std::size_t i = all.size();
    all.push_back(one);
    while (i > 0) {
      const std::size_t p = (i - 1) >> 1;
      if (!one.before(all[p])) break;
      all[i] = all[p], i = p;
    }
    all[i] = one;
  }
  int pop() {
    const int top = all[0].value;
    const One last = all.back();
    all.pop_back();
    const std::size_t n = all.size();
    if (!n) return top;
    std::size_t i = 0;
    for (;;) {
      std::size_t c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && all[c + 1].before(all[c])) c++;
      if (!all[c].before(last)) break;
      all[i] = all[c], i = c;
    }
    all[i] = last;
    return top;
  }
};
/** The eight ways round a point, in turn: east, south-east, south and on. The odd ones are the long ones. */
inline constexpr int DI[8] = {1, 1, 0, -1, -1, -1, 0, 1}, DJ[8] = {0, 1, 1, 1, 0, -1, -1, -1};
inline constexpr double ROOT2 = 1.4142135623730951;

struct FlowOptions {
  /** Where water leaves: the sea, and the edge but where water comes in over it. At least one point is. */
  const Bytes& open;
  /** Where the water of a point must go, whatever the ground; -1 where the ground says. Each must be lower than the last. */
  const Ints* forced = nullptr;
  /** 0: always the steepest way. */
  double jitter = 0;
  uint32_t seed = 0;
};

class Flow {
 public:
  int nx, nz, N;
  /** The point each gives its water to, or -1 where it leaves. */
  Ints to;
  /** Every point, each after the one it gives its water to. */
  Ints order;
  /** The level a hollow would fill to, for each point in one's country; -1e9 for the rest. */
  Floats spill;
  /** How many hollows there were. */
  int hollows = 0;

  Flow(int nx, int nz);
  Flow& route(const Floats& h, const FlowOptions& o);
  /** How much runs through each point: what falls on it, `own`, and what comes from above, into `out`. */
  Floats& gather(const Floats& own, Floats& out) const;

 private:
  Ints basin;
  Bytes givers;
  void sort();
};

}  // namespace env::land
