#include "makes.h"

namespace env::test {

List<List<double>> drawn(double seed, int count, const List<V2>& within) {
  Rng r = rng(seed);
  List<List<double>> out(count);
  for (auto& set : out) for (const V2& w : within) set.push_back(r.range(w[0], w[1]));
  return out;
}
List<V2> spots(const Land& l, double seed, int count) {
  const V2 size = l.model->size;
  return map(drawn(seed, count, {{-0.55 * size[0], 0.55 * size[0]}, {-0.55 * size[1], 0.55 * size[1]}}), [](const List<double>& n) { return V2{n[0], n[1]}; });
}

}  // namespace env::test
