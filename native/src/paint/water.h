// What the shader of water takes besides its meshes, as plain numbers, so that every renderer draws the same water: the picture its foam is
// cut from, how far the shore is, the trains of ripples, and what the moment and the liquid make of it all.
#pragma once
#include "../land/types.h"
#include "../sky/types.h"

namespace env::paint {

// ---- foam ----------------------------------------------------------------------------------------------
/** Points a side of the picture of foam. */
inline constexpr int FOAM = 256;
/** What foam, spray and the crusts of thicker liquids are cut from, four numbers a point, each evened out. Red: lace, the walls between bubbles last to go. Green: small bubbles. Blue: soft blots. Alpha: threads that hang down it. */
Bytes foamPicture();

// ---- the shore -----------------------------------------------------------------------------------------
/** Metres past which no water knows how far the shore is, and how high trees are told to stand where a wood is shut. */
inline constexpr double OFFING = 96, TREES = 11;
/** A window of the land's raster: columns and rows, the last not in it. */
struct Window { int i0 = 0, j0 = 0, i1 = 0, j1 = 0; };
/** The points of the raster that boxes touch, and so many metres round them. */
Window windowOf(const Land& land, const Rect& box, double round);
/** How high whatever stands in the water is at each point of a window: the bed, the ice on it, and what was built there, which the raster does not know. */
void standing(const Land& land, const Window& w, Floats& out);
/** Metres from each point of the land's raster to the nearest shore of the sea or a lake, more than 0 in the water and less on the land; `high` as `standing` has it. */
Floats shoreFar(const Land& land, const Floats& high);
/** The same of a box alone, written into what was told of it before. */
void shoreFar(const Land& land, Floats& into, const Rect& box);
/** How high the trees of each country stand where the shader asks what a lake would show of them. */
List<double> treesOf(const Model& model);
/** How high the country past the edge stands with its trees at a point of its raster. */
double countryHigh(const Land& land, const List<double>& trees, int k);
/** The highest that anything stands in the place and round it. */
double highest(const Land& land);
/** What colour the bed is near the shore and farther down, as light: the middle of some places asked. */
std::array<P3, 2> bedsOf(const Land& land);

// ---- waves ---------------------------------------------------------------------------------------------
/** Metres the picture of ripples covers before it comes again, and how many trains it is made of: from a fifth of that down to a ninetieth. */
inline constexpr double RIPPLE = 12;
/** And the picture of what the sea's trains are seen as from so far off that so few of them would cross as a weave. */
inline constexpr double CHOP = 108;
inline constexpr int MANY = 44;
/** Trains whose lengths go a whole number of times into a picture `wide` metres wide, most along the wind and some against it, each as steep as the next: ripples have as much slope in one octave as in another. Four numbers each. */
Floats trainsOf(const Model& model, double wide, std::string_view name);
/** The sea of a moment as its shader takes it: over which pinch of a crest it breaks and how sharply, how much of it is white, whether it is drawn out by a gale; how high its waves are; and how steep, all of them and those a shader that asks for the first `few` leaves out; the trains (`waveTable`), and where each stood some seconds ago, four numbers a train. */
struct SwellTold { std::array<double, 4> foam{}; double surf = 0; V2 steep{}; Floats table, ago; };
SwellTold swellTold(const Now& n, int few);
/** How high waves wash up a shore, and to what height over the sea it is wet by them. */
struct Wash { double level = 0, reach = 0; };
Wash reachOf(const Now& n);

// ---- what it is ----------------------------------------------------------------------------------------
/** A liquid as its shader takes it: what it throws back of what falls straight on it, how bright its foam is and how much of its own colour that has, and what light it has of itself; its own colour as light; and what a metre of it takes of the red, the green and the blue whatever is in it (so pale sand under it is turquoise), and by what it carries. */
struct LiquidTold { std::array<double, 4> shade{}; P3 tint{}; std::array<double, 4> takes{}; };
LiquidTold liquidTold(const Model& model);
/** How much duckweed there is: in summer, on what is still and brown. */
double weedOf(const Model& model, const Now& n);
/** Ice on still water by its height over the sea, a number to each 300 m of it. */
Floats icesOf(const Model& model, const Now& n, int count);
/** Whether drops fall into it that make rings, and how hard. */
double dropsOf(const Now& n);

}  // namespace env::paint
