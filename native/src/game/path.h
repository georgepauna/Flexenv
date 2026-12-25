// A way for a body from one place to another over the land as it is: by gates and fords, round trunks, rocks and walls. The raster of
// the land knows in a moment which way about it is; along that way the ground itself is gone over by points half a metre apart, each
// moved aside from what stands too near it; and what is found is pulled tight, so that a body goes straight where it can.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::game {

struct PathOptions {
  /** How far a body reaches from its middle, metres (0.3), a metre at the most. */
  Opt<double> radius;
  /** The steepest ground it goes up and down, metres a metre (0.84, 40 degrees). A step of 0.35 m it always takes, and floors of the game's own as steep as they were built, step by step. */
  Opt<double> steepest;
  /** The deepest it wades, metres (0.9). Water that runs fast counts for deeper. More than that is a swimmer's: INF for one who swims anywhere. */
  Opt<double> wade;
  /** What stands there of the game's own (a structure's colliders), as `collidersIn` tells the land's. Floors and steps among them stop nobody. Hand over the same list again as long as it is the same: it is sorted once. */
  Shared<Collider> solids;
  /** The game's own floors, as `floorAt` takes them. A bridge is one: without it a way ends at the gap it leaves. */
  Floors own = {};
  /** How far aside of the straight line between the two it may go, metres; left out, as far as it must. Where there is no way so near to it there is none. */
  Opt<double> within;
};
struct Path {
  /** Its corners, from where one stands to where one goes, or to the nearest place to that where a body can stand. */
  Ring line;
  double long_ = 0;
};
FIELDS(Path, line, long_)
/** A place a way begins or ends at: `{x, z}`, or `{x, y, z}` for the floor a body stands on that comes down there from height `y`. */
struct PathEnd {
  V2 at{};
  Opt<double> y;
  PathEnd(const V2& p) : at(p) {}
  PathEnd(const P3& p) : at{p[0], p[2]}, y(p[1]) {}
};
/**
 * How a body goes from one place to another over the land as it is, or nothing where it cannot: round trunks, rocks, hedges and walls, through gates, over what is no higher than a step,
 * in no deeper water than it wades and up nothing steeper than it climbs. `routeFor` finds the way somebody would have made. A place told without a height
 * is the ground or the floor on it, and only where nobody could stand on that the topmost floor there is, as of a bridge. Its first question about a stretch of country strews it.
 */
Opt<Path> pathFor(const Land& land, const PathEnd& from, const PathEnd& to, const PathOptions& o = {});

}  // namespace env::game
