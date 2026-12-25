// What the shader of the ground takes besides the tiles, as plain numbers, so that every renderer paints the same ground: pictures of
// noise and of crowns, what each surface is, and what the time of the year makes of it. Which tiles are drawn is asked here too.
#pragma once
#include "../land/types.h"
#include "../mesh/tile.h"
#include "../mesh/types.h"

namespace env::paint {

/** Points a side of the two pictures below. */
inline constexpr int NOISES = 256;
/** Four soft noises that repeat, side by side in one picture: three of many sizes and one of a single one. And a wood from above: how its crowns face, how high each point of them stands, and what tells one from the next. */
struct Noises { Bytes blots, crowns; };
Noises noises();
/** How much of the ground a wood without leaves hides, seen from above. */
inline constexpr double BARE = 0.72;

/** Rows of four numbers that the shader reads of a surface, and the most surfaces a place may have. */
inline constexpr int KIND_ROWS = 5, KINDS = 64;
/**
 * A surface as the shader reads it, but for its last row (`turnOf`): metres its picture covers, metres from its lowest height to its highest (0 here: its picture tells), how dull it is, whether its picture is there (0 here); whether it is drawn
 * from the side too, whether it may be shifted, its own number, whether it is blades that water sinks between; its colour, linear, and whether that is the model's own (`paint`), by which the picture's is then multiplied; the one it varies towards.
 */
std::array<double, 16> kindOf(const Str& id, const Str* paint = nullptr);
/** Between which two seasons a time of the year lies (`Lying.year`), spring 0 to winter 3, and how far it has gone from the one to the other. */
struct Season { int a = 0, b = 0; double t = 0; };
Season seasonOf(double year);
/** What the time of the year does to the colour of a surface: red, green and blue, 1 in summer and for what does not grow. */
P3 turnOf(const Str& id, double year);
/** What each country's woods look like from afar at a time of the year: the colour of their leaves, as `leaves` has the paint of each kind of tree, and how much hides the ground. Four numbers to each of the model's countries. */
void woodColors(const Model& model, double year, const Named<Paint>& leaves, Floats& out);

/** A tile that is to be drawn: of the place, or of the country round it, and whether a wood too far off for trees may be painted on it. */
struct Seen { Tile tile; bool country = false, wood = false; };
FIELDS(Seen, tile, country, wood)
/** From where on, of the metres to which plants are drawn, the woods that stand on a tile are painted: they begin to rise there, and stand by the second. */
inline constexpr V2 WOODS{0.72, 0.98};
/** A tile as it is to be drawn: at its finest to `near` metres, and trees drawn to `far`. */
Seen seenAs(const Land& land, const Tile& tile, bool country, double near, double far);
/** All ground that is seen from a place, at the levels its distance asks for. */
List<Seen> groundSeen(const Land& land, const P3& eye, double near, double far);
/**
 * Writes into the third number of a tile's woods how much of a wood stands round each point, 0 to 1: a grove that only one point knows of would be raised to a pointed tent, and lies low. Woods are told at every second point of a lattice of `m` by `m`;
 * at a tile's rim only the points along it are asked, which its neighbour has as well.
 */
void massed(mesh::GroundTile& t, int m, double x0, double z0, double step);

}  // namespace env::paint
