#include "index.h"
#include "../own.h"
#include "mesh.h"

namespace env::rocks {
namespace {
std::map<Str, RockMesh>& own() { static std::map<Str, RockMesh> all; return all; }
}  // namespace

const Rock& rockOf(const Str& form, int variant) {
  static Once<std::pair<Str, int>, Rock> kept;
  return kept.of({form, variant}, [&] {
    const Bones& b = bonesOf(form, variant);
    return Rock{form, variant, b.size, b.solids, b.tops};
  });
}
Mesh rockMesh(const Str& form, int variant, const Str& stone, const RockOptions& o) {
  if (const auto* drawn = ownArt().rocks.find(form)) if (Opt<Mesh> m = (*drawn)(variant, stone, o)) return std::move(*m);
  const auto it = own().find(form);
  return it != own().end() ? it->second(form, variant, stone, o) : meshOf(form, variant, stone, o);
}
void registerRock(const RockForm& f, RockMesh mesh) {
  if (some(ROCKS(), [&](const RockForm& x) { return x.id == f.id; })) throw Refused("the form of rock \"" + f.id + "\" is registered twice");
  addForm(f);
  if (mesh) own()[f.id] = std::move(mesh);
}

}  // namespace env::rocks
