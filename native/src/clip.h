// Outlines laid over one another (polygon-clipping, which src/fields and src/game ask). `taken/clip.h` and `taken/clip.cpp` are Flexitect's,
// unchanged: they stand on the standard library and on `kept.h`, which is Flexitect's as well, and what is changed in them is changed there.
#pragma once
#include "geom.h"
#include "taken/clip.h"

namespace env::clip {

namespace few {
inline MPoly laid(FLEX_CLIP::Op op, const MPoly& first, const List<MPoly>& more) {
  List<const MPoly*> all{&first};
  for (const MPoly& m : more) all.push_back(&m);
  return FLEX_CLIP::clip(op, all);
}
}  // namespace few
inline MPoly union_(const MPoly& first, const List<MPoly>& more = {}) { return few::laid(FLEX_CLIP::Op::Union, first, more); }
inline MPoly intersection(const MPoly& first, const List<MPoly>& more) { return few::laid(FLEX_CLIP::Op::Intersection, first, more); }
/** What is left of the first without the others. */
inline MPoly difference(const MPoly& first, const List<MPoly>& more) { return few::laid(FLEX_CLIP::Op::Difference, first, more); }

}  // namespace env::clip
