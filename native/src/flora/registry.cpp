#include "registry.h"
#include "ground/species.h"
#include "low/species.h"
#include "trees/species.h"

namespace env {
namespace {
void add(std::deque<Species>& all, const List<Species>& list) {
  for (const Species& s : list) {
    if (some(all, [&](const Species& x) { return x.id == s.id; })) throw Refused("the species \"" + s.id + "\" is registered twice");
    all.push_back(s);
  }
}
std::deque<Species>& kept() {
  static std::deque<Species> all = [] {
    std::deque<Species> of;
    add(of, flora::trees::TREES()), add(of, flora::low::PLANTS()), add(of, flora::ground::PLANTS());
    return of;
  }();
  return all;
}
}  // namespace

const std::deque<Species>& SPECIES() { return kept(); }
void registerSpecies(const List<Species>& list) { add(kept(), list); }

}  // namespace env
