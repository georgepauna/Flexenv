// What was strewn, kept: by the land it was asked of, and by the wild land's heights, which every land has that differs from it in
// works alone, so that a house laid while a game runs costs only the plots it stands in.
#pragma once
#include "types.h"
#include "works.h"

namespace env::scatter {

/** `trees`, `under`, `rocks`, `stones`, `small`, `grass`. */
const List<Str>& LAYERS();
/** What was strewn in a plot, and what had been built near it and was gone from it then. */
struct Held {
  List<LaidPtr> laid;
  List<V2> gone;
  Opt<Use> use;
  StrewnPtr s;
};
/** Plots of a layer: when there are too many, the one that was put in longest ago is let go. */
template <class T> class Plots {
  struct Kept { T it; uint64_t since; };
  std::unordered_map<int64_t, Kept> all;
  uint64_t now = 0;

 public:
  T* find(int64_t k) { const auto p = all.find(k); return p == all.end() ? nullptr : &p->second.it; }
  /** As if it had been put in just now. */
  void again(int64_t k) { all.at(k).since = now++; }
  void put(int64_t k, T it, std::size_t most) {
    if (all.size() >= most) all.erase(std::min_element(all.begin(), all.end(), [](const auto& a, const auto& b) { return a.second.since < b.second.since; }));
    const auto [p, fresh] = all.try_emplace(k, Kept{it, now});
    if (fresh) now++; else p->second.it = std::move(it);
  }
};
inline int64_t plotKey(int px, int pz) { return (int64_t(px) + 32768) * 65536 + pz + 32768; }
/** The plots that are kept, a list to each layer: of this very land, and of all that differ from it in works. */
struct PlotsHere { std::array<Plots<StrewnPtr>, 6> of; };
struct PlotsHeld { std::array<Plots<Held>, 6> of; };
struct Lists { PlotsHere& all; PlotsHeld& old; };
Lists listsIn(const Land& land);
bool isSame(const Held& o, const Land& land, const List<LaidPtr>& laid, const List<V2>& gone);
/** What was strewn in a plot of the land, or of another that differs in nothing there, if it is still kept. */
StrewnPtr strewnIn(const Land& land, const Layer& layer, int px, int pz);

}  // namespace env::scatter
