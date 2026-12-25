// What a physics world takes of a land, and what a climber gets up onto.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::game {

/** A plot of what is strewn (`PLOT` metres a side), by its number along x and along z. */
struct Plot { int px = 0, pz = 0; };
FIELDS(Plot, px, pz)
/**
 * What stops a body: trunks, rocks and the taller stones, hedges and field walls, the faces of works, and a floor for each place of
 * a work that a heightfield cannot hold (behind a wall, in a pit). In a box, all that comes into it, each once; of a plot, what has its foot or its
 * middle there, so that plots taken one by one give everything once. All are upright: what leans on a slope is told at the
 * height of a chest, or in strips across the slope no more than 0.3 m one over the next, and with the slope itself in `tops`.
 */
List<Collider> collidersIn(const Land& land, const Rect& where);
List<Collider> collidersIn(const Land& land, const Plot& where);
/** A collider for an engine that knows boxes and cylinders alone, as Flexoid's solids are: a prism as the least box that holds it. */
OneOf<BoxSolid, CylinderSolid> boxed(const Collider& c);
/** The edges somebody can get up onto in a box: of the level tops of rocks and of field walls, of what was built with walls, and out of pits. Heights are of the ground outside them as it is, without snow. */
List<Ledge> ledgesIn(const Land& land, const Rect& r);

}  // namespace env::game
