// What was done to the ground, as what is strewn and what the ground is covered with meet it: found by buckets, so that a
// town of a thousand works costs a tree in a wood nothing. Works only ever take things away; where a wood stood it goes
// on standing round them, tree for tree.
#pragma once
#include "../land/types.h"

namespace env::scatter {

/** One of `land.laid`. Who keeps a list to compare a later land's with keeps what is in it: another could come to lie at the same address. */
using LaidPtr = std::shared_ptr<const Laid>;
/** A work, or a stretch of a long one, or one thing of those that were put. */
struct Part {
  const Laid* laid = nullptr;
  /** Of a way or a channel: this stretch of its line, and the number of the point of the whole that it begins at. */
  Ring line;
  int first = 0;
  Rect box{};
  const Thing* thing = nullptr;
  /** How far round a thing nothing else stands. */
  double room = 0;
};
struct Put { const Thing* thing = nullptr; Layer layer; };
/** The works, in their order, that a place could be on or near; the stretches of one way follow one another. */
const List<const Part*>& partsAt(const Land& land, double x, double z);
const List<const Put*>& putsIn(const Land& land, int px, int pz);
const Put* putBy(const Land& land, std::string_view id);

/** How far outside the nearest edge of it a place is; below 0 inside. */
double offMPoly(const MPoly& m, double x, double z);
/**
 * Whether a work keeps something of a layer from standing at a place. `foot` is how wide it is on the ground from its middle,
 * `crown` how wide above: a tree keeps its trunk a metre and half its crown off what was built.
 */
bool barred(const Land& land, const Layer& layer, double x, double z, double foot, double crown);

/** What was built where it could make a difference to what stands in a plot. */
List<LaidPtr> builtBy(const Land& land, int px, int pz);
/** What one of two lists of works has and the other has not; nothing where those of both do not stand in the same order. */
Opt<List<LaidPtr>> otherThan(const List<LaidPtr>& a, const List<LaidPtr>& b);
/** Whether anything within `by` metres of a place could be other than it was without these works. */
bool nearAny(const List<LaidPtr>& works, double x, double z, double by);
/** The places in a plot from which something of a layer was taken away. */
const List<V2>& goneIn(const Land& land, const Layer& layer, int px, int pz);

}  // namespace env::scatter
