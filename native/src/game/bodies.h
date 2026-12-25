// What stands on the land as a body meets it: trunks, rocks, hedges and the faces of works, each an upright solid in the
// shapes Flexitect tells its colliders in. They are worked out plot by plot from what is strewn there, and kept, with the
// squares they are found by: what stops a body, what it stands on and what a ray meets are all asked of one list.
#pragma once
#include "../land/types.h"
#include "../scatter/types.h"
#include "types.h"

namespace env::game {

/** A step: what stands no higher is walked over. As the metrics Flexitect builds to unless it is told others. */
inline constexpr double STEP = 0.35;
/** A collider with what is asked of it a thousand times a frame worked out. */
struct Body {
  Collider solid;
  /** The kind of thing it is of: a species, a form of rock; none for a work. And what stone a rock is. */
  Str kind;
  Opt<Str> stone;
  Rect box{};
  double foot = 0;
  /** The height of its top at (x, z), and how much that rises in a metre along x and along z: a rock that lies on a slope is told as steps, and stood on as the slope it is. */
  double top = 0, x = 0, z = 0, gx = 0, gz = 0;
  /** One can stand on it. */
  bool bears = false;
  /** A prism's outline as plain numbers, or the corners of a box; none of a cylinder. And the sine and cosine of a box's turn. */
  Doubles ring;
  double s = 0, c = 1;
};
/** The same object each time it is asked for: a ray and a list know one again by where it is. */
using BodyPtr = std::shared_ptr<const Body>;
using Bodies = std::shared_ptr<const List<BodyPtr>>;

/** The outline of what makes a floor: a level, a pool or a pit; null of any other work. */
inline const Ring* floorRing(const Work& w) {
  if (const auto* l = w.as<work::Level>()) return &l->outline;
  if (const auto* p = w.as<work::Pool>()) return &p->outline;
  if (const auto* p = w.as<work::Pit>()) return &p->outline;
  return nullptr;
}
/** Takes points of a thing's own frame to where they stand: made as large as it is, turned about its upright, then leaned. */
class Pose {
  double X, Y, Z, k, c, n, a = 0, b = 1, d = 0, q = 0;
  bool leans;

 public:
  Pose(const Strewn& s, int i);
  P3 operator()(double x, double y, double z) const {
    if (!leans) return {X + x * c + z * n, Y + y * k, Z - x * n + z * c};
    const double u = x * c + z * n, v = y * k, w = z * c - x * n;
    return {X + (1 - a * a * q) * u + a * v - a * d * q * w, Y - a * u + b * v - d * w, Z - a * d * q * u + d * v + (1 - d * d * q) * w};
  }
};
inline Pose poseOf(const Strewn& s, int i) { return Pose(s, i); }
/** What a game hands over of its own, a body to each piece of it. */
List<BodyPtr> bodiesFrom(const Solid& solid);
/** A length of the edge of a pit: the level way out of it, how high the ground at it is, and its floor. */
struct Brim { Str of; V2 a{}, b{}, out{}; double top = 0, floor = 0; };
/** The edges of every pit, or of those that are wanted, but where another opens into it. */
List<Brim> brims(const Land& land, Call<bool(const Laid&)> wanted = nullptr);

/** Of so many plots the solids are kept: all of a land of 1.6 km, or what lies within some 850 m of a place. A wooded one takes a third of a megabyte. */
inline constexpr int PLOTS = 700;
/** Solids are found by squares of so many metres. */
inline constexpr int CELL = 8;
/** Farther from a square than this nothing is told of it: who asks about a wider body asks more than one. */
inline constexpr double CLOSE = 1;
/** Whether every variant of a kind has been grown or shaped, and measured. */
bool isMeasured(const Str& kind);
/** How far from its foot any solid of this land goes. */
double reachIn(const Land& land);
const List<BodyPtr>& worksIn(const Land& land);
/** The layers of what is strewn that have solids. */
inline constexpr const char* SOLID[4] = {"trees", "rocks", "under", "stones"};
/** Whether the solids of a plot have been worked out. Of those that are kept, the one asked about longest ago is the first to go. */
bool isTold(const Land& land, int px, int pz);
/** Whether the solids of all that was built are known, or all but those of a work or two: a house more makes nobody wait. */
bool worksTold(const Land& land);
/** Whether the solids of all that stands in a plot are known, if not yet of this very land. */
bool isKnown(const Land& land, int px, int pz);
/** The solids of what has its foot in a plot: the same objects each time. */
Bodies bodiesOf(const Land& land, int px, int pz);
/** Every solid that comes within `CLOSE` metres of the square of ground a place is in. */
Bodies bodiesAt(const Land& land, double px, double pz);
/** Every solid that comes into a box, each once. */
List<BodyPtr> bodiesIn(const Land& land, const Rect& r);

/** Whether a place in plan is over a solid. */
bool over(const Body& b, double x, double z);
inline double topOf(const Body& b, double x, double z) { return b.top + (x - b.x) * b.gx + (z - b.z) * b.gz; }
/** How far outside a solid a place is in plan (below 0 inside it), and the level way out of it. */
struct Off { double far = 0, x = 0, z = 0; };
Off offBody(const Body& b, double x, double z);

}  // namespace env::game
