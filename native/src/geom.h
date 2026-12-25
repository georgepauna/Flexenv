// Points and outlines, in the shapes the sibling libraries use: a point in plan is `[x, z]`, one in space `[x, y, z]`, a ring is a
// list of plan points, a polygon an outer ring then its holes.
#pragma once
#include "fields.h"
#include "maths.h"

namespace env {

using V2 = std::array<double, 2>;
using P3 = std::array<double, 3>;
using Ring = List<V2>;
using Poly = List<Ring>;
using MPoly = List<Poly>;
/** A box in plan: least x, least z, greatest x, greatest z. */
using Rect = std::array<double, 4>;
struct Bounds { P3 min, max; };
FIELDS(Bounds, min, max)

/** A turn about +Y, as three.js's `rotation.y`: takes `(x, z)` to `(x cos a + z sin a, -x sin a + z cos a)`. */
V2 turned(const V2& p, double a);
/** The outline of a rectangle `width` along x and `depth` along z, turned and stood at a place. */
Ring rectangle(const V2& at, double width, double depth, double turn = 0);
Rect boxOf(const Ring& ring);
inline Rect grown(const Rect& r, double by) { return {r[0] - by, r[1] - by, r[2] + by, r[3] + by}; }
inline bool meets(const Rect& a, const Rect& b) { return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]; }
bool inside(const Ring& ring, double x, double z);
struct Along { double far, along; int at; double t; };
/** How far a place is from a line of points, how far along the line the nearest place of it is, and on which stretch. */
Along alongLine(const Ring& line, double x, double z, bool closed = false);
/** How far outside a ring a place is; below 0 inside it. */
double offRing(const Ring& ring, double x, double z);

// ---- what stops a body -----------------------------------------------------------------------------------
// The shapes and the names Flexitect tells its colliders in, so that a game hands both to one physics world.
struct BoxSolid {
  static constexpr std::string_view shape = "box";
  /** The middle of its base. */
  P3 at{};
  P3 size{};
  double yaw = 0;
};
struct CylinderSolid {
  static constexpr std::string_view shape = "cylinder";
  P3 at{};
  double radius = 0, height = 0;
};
/** A level slab of any outline, its top at `y`. */
struct PrismSolid {
  static constexpr std::string_view shape = "prism";
  MPoly outline;
  double y = 0, thick = 0;
};
FIELDS(BoxSolid, shape, at, size, yaw)
FIELDS(CylinderSolid, shape, at, radius, height)
FIELDS(PrismSolid, shape, outline, y, thick)
using Solid = OneOf<BoxSolid, CylinderSolid, PrismSolid>;

}  // namespace env
