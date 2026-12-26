// What stands on the land as a renderer sorts it, whichever it is: how near a kind is drawn at which level, how large each of its variants
// is, and what its shaders like to know of one that stands there: how much moss is on a rock, how closely others stand round a tree, how much of the sky is shut out over a bush.
#pragma once
#include "../land/types.h"
#include "../scatter/types.h"

namespace env::paint {

/** How much a machine is asked to do with them: metres to which plants and rocks are at levels 0, 1 and 2, and to which trees are drawn at all; metres to which there is grass, and how much of it, 0 to 1; and draws a frame may take. */
struct Fineness { P3 plants{}; double far = 0, grass = 0, thick = 0, calls = 0; };
FIELDS(Fineness, plants, far, grass, thick, calls)
/** To how many metres a thing is at levels 0, 1 and 2, and how far off it is last seen; `pictured`: from the end of level 2 on it is a picture. */
struct Ranges { P3 near{}; double far = 0; bool pictured = false; };
FIELDS(Ranges, near, far, pictured)
/** A big thing is near from farther off than a small one: `Fineness.plants` is told of what stands twelve metres high. (Trees go on, however low, to where the ground begins to be painted as woods.) */
Ranges rangesOf(const Layer& layer, double high, const Fineness& q);
/** How many variants of a thing are told apart at each level: a small machine, and what is small, make do with fewer. */
std::array<int, 3> variantsOf(const Layer& layer, const Fineness& q);
/** Metres across, high and deep of each variant of a kind at scale 1; and how high it is on the whole, which `rangesOf` goes by. */
struct Sizes { List<P3> size; double high = 0; };
FIELDS(Sizes, size, high)
Sizes sizesOf(const Layer& layer, const Str& kind);
/** The kinds of a layer that may stand somewhere in a place: the tallest of them says how far off its plots are wanted. */
List<Str> kindsIn(const Model& model, const Layer& layer);
/** Where a tree is bole and nothing else, to be told from its crown where one paint has both: under this share of its height and nearer than this to its middle; and 1 if it stands bare in winter. */
P3 boleOf(const Str& kind);

/** How much moss is on a rock that lies at a place, 0 to 1. */
double mossOn(const Land& land, double x, double z, double tint);
/** Of each thing of a plot what its shaders like to know of it, 0 to 1: of a rock, how much moss is on it, of a tree, how closely others stand round it, of a bush, how much of the sky the trees over it shut out. */
Floats ownOf(const Land& land, const Strewn& s);

/** Up to which share of the distance grass is drawn to it is as thick as it is anywhere, and how thick it is at the end before it sinks away. */
inline constexpr double FULL = 0.3, THIN = 0.2;
/** How much of the grass there is stands at a distance, 0 to 1: the same here and in the shader, `most` the distance it is drawn to. */
double thickAt(double far, double most);

}  // namespace env::paint
