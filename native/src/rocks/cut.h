// A solid cut out of space by planes, as faces with their corners in common: what a few cuts leave of a block, exactly.
#pragma once
#include "field.h"

namespace env::rocks {

struct Cut {
  /** Corners of a face, anticlockwise from outside, and the plane it lies in (its place in the list; below 0 the box it was cut from). */
  struct Face { List<int> ring; int of = 0; };
  List<P3> at;
  List<Face> faces;
};
/** What is left of a box of half-size `big` about the origin after every cut; no faces if nothing is. */
Cut cutBy(const Planes& planes, double big = 1000);
/** The outline in plan of what the planes leave at a height; empty if that is nothing. */
Ring sectionAt(const Planes& planes, double y, double big = 1000);
/** What of a ring lies where `a x + b z` is no more than `w`. */
Ring clipped(const Ring& ring, double a, double b, double w);
double areaOf(const Ring& ring);

}  // namespace env::rocks
