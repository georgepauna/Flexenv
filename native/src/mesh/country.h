// The country past the edge of a place, as far as one sees. For some hundreds of metres (`aroundOf`) the place's own tiles and plots
// can go on into it, as good as within: the same ground to walk on and the same rules for what lies and grows there, so that nobody
// sees where the place ends. Past that it is for looking at: wider squares, and woods that are painted. Rivers are not cut into it,
// and nothing of a game's need stand there.
#pragma once
#include "tile.h"

namespace env::mesh {

/**
 * The tiles that cover the country from the place's edge to `far` metres past it, each at the level its distance from the eye asks
 * for, by the same measure as `tilesFor`. One that lies over the edge holds only what is outside. `past`: from where the place's own tiles end that go on past its edge (`aroundOf`).
 */
List<Tile> countryTiles(const Land& land, const P3& eye, double near, double far, bool past = false);
/** One of those tiles; nothing where it lies so deep under the sea that nobody sees it. `past` as `countryTiles` has it. */
Opt<GroundTile> countryTile(const Land& land, const Tile& tile, bool past = false);
/** The sides of a place that has nothing round it, as if it were cut out of its country: earth over rock, down to under its lowest ground. */
Mesh rimMesh(const Land& land);

}  // namespace env::mesh
