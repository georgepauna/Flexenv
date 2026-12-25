// The skin of a field as triangles. A lattice of samples; a corner to each cell the skin goes through, put where the planes
// that cross the cell's edges meet, so that a broken edge stays an edge; a square to each edge of the lattice it crosses. Such a
// skin is that of the samples taken as cubes, and it is shut and simple wherever no two cubes touch by an edge or a
// corner alone: where they would, one more is filled in.
#pragma once
#include "field.h"

namespace env::rocks {

struct Skin {
  /** Three numbers a corner. */
  Doubles at;
  /** Three corners a triangle, anticlockwise from outside. */
  List<uint32_t> tri;
  /** The field between the samples, as near as they tell it: quick, and good enough to see how shut in a place is. */
  Field near;
};
/**
 * `low` and `high` are the corners of the box to look in, which must hold the whole of the shape; `cell` the size of a cell
 * each way. `slack` is how many metres the field may say too much by: what is farther than that from the skin is not looked at closely.
 */
Skin skinOf(const Field& d, const P3& low, const P3& high, const P3& cell, double slack);
/** The same skin without the crumbs: every shut piece of it but the greatest, unless it reaches down to `floor` and is no speck. */
Skin whole(Skin s, double floor);
/** Three equations with the same numbers across as down. Where they have no answer, `out` stays as it was. */
bool solve(double a, double b, double c, double e, double f, double i, double x, double y, double z, P3& out);

}  // namespace env::rocks
