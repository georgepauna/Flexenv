#include "types.h"

namespace env {

int treeVariant(uint32_t n, bool close) {
  static const auto of = [](bool grew) { List<int> l; for (int v = 0; v < VARIANTS; v++) if (grewClose(v) == grew) l.push_back(v); return l; };
  static const List<int> CLOSE = of(true), ALONE = of(false);
  const List<int>& l = close ? CLOSE : ALONE;
  return l[n % l.size()];
}

}  // namespace env
