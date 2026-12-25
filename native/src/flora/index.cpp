#include "index.h"
#include "../own.h"
#include "placeholder.h"

namespace env::flora {
namespace {
const Grower& growing(const Species& s) { const Grower* g = growerOf(s.form); return g ? *g : ball(); }
}  // namespace

const Species& speciesOf(std::string_view id) {
  if (const Species* s = find(SPECIES(), [&](const Species& x) { return x.id == id; })) return *s;
  static Once<Str, Species> kept;
  return kept.of(Str(id), [&] { return unwritten(id); });
}
const Plant& plantOf(const Str& species, int variant) {
  static Once<std::pair<Str, int>, Plant> kept;
  return kept.of({species, variant}, [&] { const Species& s = speciesOf(species); return growing(s).plant(s, variant); });
}
Mesh plantMesh(const Str& species, int variant, const PlantOptions& o) {
  const Species& s = speciesOf(species);
  if (const auto* drawn = ownArt().plants.find(species)) if (Opt<Mesh> m = (*drawn)(variant, o)) return std::move(*m);
  return growing(s).mesh(s, variant, o);
}

}  // namespace env::flora
