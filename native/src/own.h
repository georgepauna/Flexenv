// What a project draws itself in place of the rules: a scanned rock face, a painted leaf, a sculpted oak. It changes what is seen and nothing
// else. How large a tree is, what stops a body and how a foot sounds stay as the rules have them, so an authored thing must fill the size
// they give (`plantOf`, `rockOf`).
#pragma once
#include "flora/types.h"
#include "rocks/types.h"
#include "surface/types.h"

namespace env {

/** Each gives what it has for what is asked, or nothing where it has nothing (another look, another level): there the rules draw. */
struct OwnArt {
  struct Maps { Bytes color, detail; Opt<double> metres, deep; };
  using Surfaces = Fn<Opt<Maps>(const MapOptions&)>;
  using Leaves = Fn<Opt<LeafPicture>(const MapOptions&)>;
  using Plants = Fn<Opt<Mesh>(int variant, const PlantOptions&)>;
  using Rocks = Fn<Opt<Mesh>(int variant, const Str& stone, const RockOptions&)>;
  /** Pictures of ground, rock and bark, by the surface (`SURFACE_IDS`). Their mean colour should be near the surface's (`surfaceInfo(id).color`), which is what far ground is painted in. */
  Named<Surfaces> surfaces;
  /** Pictures on cards, by their name: one of `LEAF_SHAPES`, or a new one that a mesh of the project's own names in its paint. */
  Named<Leaves> leaves;
  /** The shape of a plant, by its species, and of a rock, by its form. */
  Named<Plants> plants;
  Named<Rocks> rocks;
};
/** Takes a project's own art from here on. To be called before the first view is made, and before any other thread asks: what has been drawn is not drawn again. */
void bringOwn(const OwnArt& art);
/** All that was brought: `ownArt().leaves.find("oak")` is what a project draws an oak's leaf with, or null. */
const OwnArt& ownArt();

}  // namespace env
