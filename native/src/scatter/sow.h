// One thing to a cell, thrown somewhere in it, and room for each: what stands is what no greater one that stands leaves too
// little room. Greater ones are settled first whatever is asked first, so the answer at a place is a function of the place.
#pragma once
#include "../maths.h"
#include "types.h"

namespace env::scatter {

/** What a rule makes of a cell: filled by it, or refused. */
struct Seed {
  double x = 0, z = 0;
  /** A name that stays where it is as long as the rule does. */
  const Str* kind = nullptr;
  int variant = 0;
  double scale = 1;
  /** How far round its middle it keeps others of its layer, metres: two stand no nearer than the sum of both. */
  double room = 0;
  /** Which of two that are too near is left standing: the greater. */
  double rank = 0;
};
using Draw = Fn<bool(int i, int j, Seed& s)>;
class Sower {
  /** The cells of a plot are asked for one at a time. */
  enum State : uint8_t { UNASKED, EMPTY, MAYBE, STANDS, OUT };
  struct Cell { F32 x = 0, z = 0, room = 0, rank = 0, scale = 0; uint16_t kind = 0; uint8_t variant = 0; State state = UNASKED; };
  using Plot = List<Cell>;
  List<const Str*> names;
  std::unordered_map<int64_t, std::unique_ptr<Plot>> plots;
  /** The plots that are kept, the oldest first; and those that were let go while somebody may still be looking at them. */
  std::deque<int64_t> order;
  List<std::unique_ptr<Plot>> gone;
  int64_t last = -1;
  Plot* lastPlot = nullptr;
  int busy = 0;
  double most = 0;
  Draw draw;
  std::size_t keep = 0;

  /** While a question lasts, no plot it has seen goes away. */
  struct Asked {
    Sower& s;
    explicit Asked(Sower& s) : s(s) { if (!s.busy++) s.gone.clear(); }
    ~Asked() { s.busy--; }
  };
  static int over(int a, int n) { return a >= 0 ? a / n : -((n - 1 - a) / n); }
  int cell(int i, int j) const { return (j - over(j, n) * n) * n + i - over(i, n) * n; }
  Plot& plot(int i, int j);
  /** A cell, settled as far as whether anything would be in it. */
  Cell& drawn(int i, int j);
  /** Whether something stands in a cell. */
  bool stands(int i, int j);

 public:
  int n = 0;
  Sower() = default;
  /** `n` cells along the side of a plot, and `most` the greatest room any of them asks for. */
  Sower(int n, double most, Draw draw, int keep = 700) : most(most), draw(std::move(draw)), keep(static_cast<std::size_t>(keep)), n(n) {}
  /** Goes through what stands in the cells of a plot, and in those `more` cells round it: `q` is the number of the cell in its own plot. */
  void each(int px, int pz, int more, Call<void(int q, double x, double z, const Str& kind, int variant, double scale, double room)> f);
  /** Whether `f` says so of any of what stands with its middle within `r` metres; it is told which cell of which plot each is in. */
  bool some(double x, double z, double r, Call<bool(int px, int pz, int q, double x, double z, const Str& kind, int variant, double scale)> f);
  /** How far the nearest of what stands is, less `part` of its own room (0 to its middle, 1 to its edge); infinite if none is within `r` metres. */
  double off(double x, double z, double r, double part);
};

}  // namespace env::scatter
