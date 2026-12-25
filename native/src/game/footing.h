// What a foot finds. Coming down at a place from the height it is at, the first floor within a step: the ground, ice that
// bears, the top of a rock, a log. `floorAt` is the height alone, for every foot of every body of every frame; `footing`
// says what it is and how it goes there.
#pragma once
#include "../land/types.h"
#include "../sky/types.h"
#include "types.h"

namespace env::game {

/** Ice no thicker than this gives under a body, metres. */
inline constexpr double BEARS = 0.1;
/**
 * The height of the floor under a foot at `from`: the highest of the ground, what bears on it and, with `now`, ice that bears, that is no more
 * than a step (0.35 m) above it. Where the ground itself is higher it is the ground all the same: a wall to whoever stands
 * below it, as Flexoid's `Terrain.ground` has it. Without `from`, the highest there is. A body with a longer step asks
 * from so much higher. `own` are the game's own floors, which come before all of these.
 */
double floorAt(const Land& land, double x, double z, double from = INF, const Now* now = nullptr, const Floors& own = {});
/** All that a foot finds at a place, coming down from height `from`, at a moment. */
Footing footing(const Land& land, double x, double z, double from = INF, const Now* now = nullptr, const Floors& own = {});
/**
 * Where a body that stands at `at`, `radius` wide and `height` tall, comes to be when what it is in has pushed it out: trunks, rocks,
 * hedges and walls that stand higher over its feet than a step and lower than its head. The way it was going along a wall is
 * kept, so a body slides. `radius` is a metre at the most.
 */
V2 keepOut(const Land& land, const P3& at, double radius, double height);

}  // namespace env::game
