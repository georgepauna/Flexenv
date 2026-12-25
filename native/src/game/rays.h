// What a line through the air meets: the ground, and what stands on it. For a shot, a pointer, an eye.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::game {

/** `far`: metres along the ray. `normal`: the way the surface faces there. */
struct Met { P3 at{}; double far = 0; P3 normal{}; };
FIELDS(Met, at, far, normal)
/** `of`: the thing's id, or the work's. */
struct MetThing { P3 at{}; double far = 0; P3 normal{}; Str of; Collider solid; };
FIELDS(MetThing, at, far, normal, of, solid)
/** Where a ray first comes to the ground, as it is walked and drawn near by; nothing if it does not within `far` metres. One that begins under it is there at once. */
Opt<Met> rayGround(const Land& land, const P3& from, const P3& way, double far);
/** The first thing a ray meets: a trunk, a rock, a hedge, a wall. Crowns are leaves and stop nothing. What it asks about first has to be strewn, a few milliseconds to each 64 m of new country. */
Opt<MetThing> rayThings(const Land& land, const P3& from, const P3& way, double far);
/** Whether one sees from one place to another past the ground and, unless `things` is false, past trunks, rocks, hedges and walls. Leaves are not reckoned with: how much a wood hides is `treesOver`'s to say. */
bool sees(const Land& land, const P3& a, const P3& b, bool things = true);

}  // namespace env::game
