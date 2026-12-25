#include "held.h"

namespace env::scatter {

const List<Str>& LAYERS() {
  static const List<Str> all{"trees", "under", "rocks", "stones", "small", "grass"};
  return all;
}
Lists listsIn(const Land& land) {
  return {land.side.keep<PlotsHere>([] { return PlotsHere(); }), land.height.side().keep<PlotsHeld>([] { return PlotsHeld(); })};
}
bool isSame(const Held& o, const Land& land, const List<LaidPtr>& laid, const List<V2>& gone) {
  return o.laid == laid && o.gone == gone && o.use == land.model->use;
}
StrewnPtr strewnIn(const Land& land, const Layer& layer, int px, int pz) {
  const int l = indexOf(LAYERS(), layer);
  const int64_t k = plotKey(px, pz);
  const Lists lists = listsIn(land);
  if (const StrewnPtr* had = lists.all.of[l].find(k)) return *had;
  const Held* o = lists.old.of[l].find(k);
  return o && isSame(*o, land, builtBy(land, px, pz), goneIn(land, layer, px, pz)) ? o->s : nullptr;
}

}  // namespace env::scatter
