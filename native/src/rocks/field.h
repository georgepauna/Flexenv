// Solid shapes as fields: a number for every place, below 0 inside, about how many metres it is to the skin. A stone is a few
// planes that cut it, worn round where they meet; what weather does to it is added to the number.
#pragma once
#include "../geom.h"
#include "../rng.h"

namespace env::rocks {

using Field = Fn<double(double x, double y, double z)>;

/**
 * Numbers thrown once on a lattice that repeats after 16. Reading them is many times quicker than `noise3`, which hashes at
 * each corner, and a stone asks fifty thousand times.
 */
const std::array<double, 4096>& THROWN();
/** One of the thrown numbers, -1 to 1, for three whole numbers. */
inline double thrown(int i, int j, int k) { return THROWN()[static_cast<std::size_t>((i & 15) | (j & 15) << 4 | (k & 15) << 8)]; }
/** Swells, about -1 to 1, one to a unit: what is worn. */
double lump(double x, double y, double z);
/** The same in flat pieces with an edge between any two, for the numbers run straight from corner to corner of a tetrahedron: what is broken. */
double chip(double x, double y, double z);

/** The way out of the stone, and how far out along it the plane lies. */
using Plane = std::array<double, 4>;
using Planes = List<Plane>;
/** How far out of a stone's planes a place is; far within, if there are none. */
inline double within(const Planes& p, double x, double y, double z) {
  double d = -1e9;
  for (const Plane& q : p) d = max(d, q[0] * x + q[1] * y + q[2] * z - q[3]);
  return d;
}
Plane plane(const P3& n, double out);
/** A plane through a place. */
Plane through(const P3& n, const P3& at);
/** `count` ways out spread evenly over a ball and each thrown off its place by `loose`. */
List<P3> ways(Rng& r, int count, double loose);

}  // namespace env::rocks
