// Which leaves a look would have on a tree at a level, and the lumps that stand for its crown where leaves are solid.
#pragma once
#include "../../look/index.h"
#include "../../mesh/build.h"
#include "grow.h"

namespace env::flora::trees {

struct Crown { bool tiers = false, column = false, weeps = false, plates = false; };
/** What kind of crown it is, for all that draws it: in tiers, a column, weeping, or in plates one over another. */
Crown crownOf(const Tree& t);
/** The masses that stand for a crown: enough for the shape its nature gives it, and no more. None for one that is a stack of skirts or a flame. */
List<Lobe> bulksOf(const Tree& t, int lod);
struct Foliage {
  const Look& look;
  int lod;
  bool picture;
  const List<Lobe>& bulks;
  /** How many cards there may still be. */
  Call<int()> left;
};
/** Puts the leaves of a tree into `leaf`. */
void foliage(const Tree& t, mesh::Sink& leaf, const Foliage& o);

}  // namespace env::flora::trees
