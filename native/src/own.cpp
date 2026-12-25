#include "own.h"
#include "flora/registry.h"
#include "rocks/forms.h"
#include "surface/ids.h"

namespace env {
namespace {
OwnArt& kept() { static OwnArt all; return all; }
}  // namespace

void bringOwn(const OwnArt& art) {
  const auto look = [](const auto& list, const char* kind, auto known) { for (const auto& [id, draw] : list) if (!known(id)) throw Refused("own art for \"" + id + "\", which is none of the " + kind + " there are"); };
  // (all of it is looked at before any is taken)
  look(art.surfaces, "surfaces", [](const Str& id) { return surface::SURFACE_AT().has(id); });
  look(art.plants, "plants", [](const Str& id) { return some(SPECIES(), [&](const Species& s) { return s.id == id; }); });
  look(art.rocks, "rocks", [](const Str& id) { return some(rocks::ROCKS(), [&](const RockForm& f) { return f.id == id; }); });
  kept().surfaces.take(art.surfaces), kept().leaves.take(art.leaves), kept().plants.take(art.plants), kept().rocks.take(art.rocks);
}
const OwnArt& ownArt() { return kept(); }

}  // namespace env
