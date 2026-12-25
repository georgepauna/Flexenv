// What was done to the ground. A work is settled once, against the land that has those before it (`settle`): how high a level
// lies, how a road runs over its hills, where it comes to a river. After that it is a function of a place: what it makes
// of the height it finds there (`heighten`). Nothing here knows rasters or rivers: they come in as `Before`.
#pragma once
#include "types.h"

namespace env::land {

/** The land as the works before one leave it. */
struct Before {
  struct Wet { Str of; double level = 0, bed = 0; };
  double step = 0;
  Fn<double(double x, double z)> height;
  Fn<Opt<Wet>(double x, double z)> water;
};

/** A line with a point every `step` metres or less, its own points among them. */
Ring evenly(const Ring& line, double step);
/** The turn about +Y that faces a way in plan: +Z turned by it goes that way. */
inline double turnTo(const V2& way) { return atan2(way[0], way[1]); }
/** How far outside a ring a place is, below 0 inside it: `offRing` in one pass over plain numbers. */
double offFlat(const Doubles& r, double x, double z);

namespace works {
struct Edge { V2 at{}, out{}; };
/** Places along the edge of a ring no more than `every` metres apart, each with the way out of the ring there. */
List<Edge> edgeOf(const Ring& ring, double every);
}  // namespace works

/** Settles what a work leaves open. */
Laid settle(const Work& work, const Before& b);

// ---- what a settled work makes of a height -----------------------------------------------------------------
/** A settled work made ready to be asked of many places. It lies beside the `Laid` it is of. */
struct Done {
  const Laid* laid = nullptr;
  /** It changes heights; it cuts the ground along its outline; it holds water. */
  bool shapes = false, cuts = false, wets = false;
  Doubles ring;
  double y = 0, wide = 0, pad = 0, reach = 0, rise = 0;
  Doubles x, z, at;
  /** Of a way, how much it falls to its right, metres a metre; and which stretches are open. */
  Doubles lean;
  Bytes open;
  /** What a lid of a pit (`lidsOf`) is of: a copy of the work, no larger than the piece it is. */
  std::shared_ptr<const Laid> own;
};
/** What of a work reaches a bucket of ground: of a line, which stretches of it (pairs of points, from and to). */
struct Piece { const Done* done = nullptr; List<int> runs; };
const Done& ready(const Laid& laid, double step);
/** The boxes it reaches: one, or of a line one to each `stretch` of its points. */
struct Reach { Rect box{}; int from = 0, to = 0; };
List<Reach> boxesOf(const Done& d, int stretch);

/** What a list of works makes of a height at a place, in the order they stand; `room` is how much a bank may change it. What cuts the ground is not in it (`cutAt`). */
double heighten(const List<const Piece*>& list, double h, double x, double z, double step, double room);
/** What of a work shuts the pits it is laid over, those in some boxes: a level, a way, a pool or a channel with its slopes where it lies, and of a line one piece to each stretch. What only changes the ground there is (`raise`, `lay`) leaves a hole a hole. */
List<Done> lidsOf(const Done& d, const List<Rect>& pits);
/** What has cut the ground at a place, by what was laid there last: a pit that nothing shuts, or a level or a pool with walls. In the list are those and, over a pit, what shuts it (`lidsOf`). */
const Done* cutAt(const List<const Done*>& cuts, double x, double z);
/** The height of the floor in what cuts the ground. */
double floorOf(const Done& d);
/** On which stretch of a line, and how far along that. */
struct On { int i = 0; double t = 0; };
/** Where the line of a channel is nearest to a place, or some stretches of it: how far off that is, with the stretch and how far along it in `on`. */
double besideOf(const Done& d, const List<int>& runs, double x, double z, On& on);
/** Dug water that was found at a place: whose, its level as it was laid, how it runs, and of a channel on which stretch and how far along it. */
struct Dug { const Done* done = nullptr; double level = 0; Opt<V2> way; On on; };
/** The dug water at a place, or `but` for one the others: the last work that has any there, going on under its banks. In an open pit there is none but its own. */
bool wetIn(const List<const Piece*>& list, const List<const Done*>& cuts, double x, double z, Dug& out, const Done* but = nullptr);

// ---- what a structure asks of the ground ---------------------------------------------------------------------
/**
 * The parts of a structure's game data that speak of the ground, as Flexitect gives them (`derive(model)`: hand it over as it
 * is): in the structure's own frame, its front to +Z, its ground at y = 0.
 */
struct Footprint {
  /** `kind`: `earth`, `paving` or `water`. */
  struct Ground { Str kind, of; MPoly shape; };
  /** `water` is how far below the ground water stands in one. */
  struct Pit { Str of; Ring outline; double depth = 0; Opt<double> water; };
  struct Space { Str id; int storey = 0; double y = 0, height = 0; Ring outline; };
  Opt<Bounds> bounds;
  Opt<List<Ground>> ground;
  Opt<List<Pit>> pits;
  /** Its rooms: over those of the ground floor there is a roof. */
  Opt<List<Space>> spaces;
};
FIELDS(Footprint::Ground, kind, of, shape)
FIELDS(Footprint::Pit, of, outline, depth, water)
FIELDS(Footprint::Space, id, storey, y, height, outline)
FIELDS(Footprint, bounds, ground, pits, spaces)
struct Placed {
  /** A name for the whole of it: every work carries it as `of`. */
  Str id;
  V2 at{};
  /** About +Y, as the structure itself is turned. */
  Opt<double> turn;
  /** The height of its ground; left out, the mean of what is there. */
  Opt<double> y;
  /** How the ground falls back to the land round it (left out, a bank of 26 degrees), or the surface of a wall that holds it. */
  Opt<Skirt> skirt;
  Opt<Str> wall;
  /** Metres of level ground past its bounds; false for what stands on legs over the land or the water as it is. */
  Opt<std::variant<double, bool>> apron;
  /** What its trodden and its paved ground is, and how deep its water is; a depth of 0 leaves the water to whoever draws the structure. */
  Opt<Str> earth, paving;
  Opt<double> deep;
};
FIELDS(Placed, id, at, turn, y, skirt, wall, apron, earth, paving, deep)
/** What has to be done to the ground for a structure to stand on it: level ground, its cellars open, its yard laid, nothing growing in it. */
List<Work> worksFor(const Footprint& from, const Placed& o);

}  // namespace env::land
