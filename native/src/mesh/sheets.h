// The water's tiles: which there are, on past the edge of the place where a sea goes on, what a mesh of the core's needs more
// before a shader has it, and how the edge of a tile is drawn along the wider squares of the one beside it.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::mesh {

/** Where a tile lies in plan: also one of those under the land's own lattice (`level` -1, -2). */
Rect rectOf(const Land& land, const Tile& t);
/** Whether the sea goes on past the edge of a place. */
bool opens(const Land& land);
/**
 * The tiles of all the water there is to see from a place: those of `tilesFor` inside, and with a sea more of the same lattice out to
 * the horizon. They cover it once, two that touch are never more than one level apart, and one that the edge of the place goes
 * through has that edge between its squares. Where the sea is right under the eye they go on below the land's own lattice, to level `least`:
 * waves are shorter than what the ground is told in (`finer`).
 */
List<Tile> waterTiles(const Land& land, const P3& eye, double near, int least = 0);
/** Which sides of each tile lie along a wider one, a bit to each: 1 west, 2 east, 4 north, 8 south. */
List<int> seams(const List<Tile>& tiles);
/** Whether any of a tile is in the place, and any of it out. */
struct Lying { bool inside = false, outside = false; };
Lying lies(const Land& land, const Tile& t);

/** What a tile of water is to the graphics card. */
struct Sheet {
  Floats position, depth, flow;
  /** Whose it is (0 the sea's, 0.3 a harbour's, 1 a lake's, 2 a river's, 3 dug), how open to the wind, 0 to 1, and how much a fall has beaten it. */
  Floats of;
  List<uint32_t> index;
  /** For each side the places in the index that go to another point where the tile beside it has wider squares: place, own point, other point. */
  List<List<uint32_t>> rims;
};
FIELDS(Sheet, position, depth, flow, of, index, rims)
/** The sea of a tile past the edge of the place, or nothing where there is none. */
Opt<Sheet> openSheet(const Land& land, const Tile& t);
/** Where water comes down a fall, and how far round it is beaten white; the way it runs, its lip and how high and half how wide that is. */
struct Foot { double x = 0, z = 0, y = 0, wide = 0; V2 way{}, lip{}; double top = 0, half = 0; };
const List<Foot>& footsOf(const Land& land);
/** A tile's water as the core makes it, with what the shaders want to know besides. */
Sheet sheetOf(const Land& land, const Tile& t, Buffers b);
/** A quarter of a tile with every triangle of it cut in four: what is said of a point between two is the middle of what is said of them. */
Opt<Sheet> finer(const Land& land, const Tile& t, const Sheet& whole);
/** Lays the edges of a tile along the wider squares beside it, or lets them go: `was` and `is` are sides as `seams` tells them. Writes into `index`. */
void stitch(List<uint32_t>& index, const List<List<uint32_t>>& rims, int was, int is);

/** The water of a tile as the graphics card takes it, whole, on the land's own lattice or finer. */
struct Sheets {
  /** What lies in the place; and what of the open sea past its edge. */
  OrNull<Sheet> here, open;
  /** What falls. It belongs to the tile of the land's own lattice, and is given with that and with the first quarter of it. */
  Opt<Buffers> fall;
};
FIELDS(Sheets, here, open, fall)
Sheets sheetsOf(const Land& land, const Tile& tile);

}  // namespace env::mesh
