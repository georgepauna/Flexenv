// The water of a tile. Every body lies at its own level to the last digit and goes on under the ground, which cuts its
// shore; a river falls along its line and carries how it runs; between two waters of different level no triangle reaches
// across. Where a river is too narrow for the squares of a level it is a ribbon along its line, and where it falls, a sheet.
#pragma once
#include "../geom.h"
#include "../land/sample.h"
#include "../land/types.h"
#include "../sky/types.h"
#include "types.h"

namespace env::mesh {

struct WaterOptions {
  /** With the tide and the flood of a moment; left out, at its mean. */
  const Now* now = nullptr;
  /** Draw the water that stands in pits too: what was built round one mostly draws its own. */
  bool pits = false;
};
/** Nothing where the tile has no water. */
Opt<Mesh> waterMesh(const Land& land, const Tile& tile, const WaterOptions& o = {});
/** How far out from its lip a fall comes down at a level. */
double reachOf(const River& r, const River::Fall& f, double y);
/** The last of the falls of a river that its `n`th goes down: a ledge that the water shoots out over does not hold it. */
int lastOf(const River& r, int n);
/** The falls of a river that are drawn: one that shoots out over the ledges under it is one from its lip to the last foot, and those are not drawn behind it. */
List<River::Fall> fallsOf(const River& r);
/** What comes down a fall: the way it goes and how fast it leaves the lip, half how wide it is, and its strands from one side to the other: where each begins, how far from the middle (-1 to 1), and its path, metres out and height. */
struct Strand { double x = 0, z = 0, u = 0; Ring path; };
struct Strands { V2 way{}; double v = 0, half = 0; List<Strand> strands; };
/**
 * A fall: water that leaves the lip as fast as the river runs and comes down clear of the rock, or over it where that slopes,
 * to the pool at its foot. It bows out in the middle, where the water is fastest.
 */
Strands strandsOf(const Land& land, const land::Stream& r, const River::Fall& f, int cols);
/** Places evenly along a path, `rows` + 1 of them: metres out, height, the way it goes there, out and up, how long that is, and metres of path so far. */
struct Step { double e = 0, y = 0, out = 0, up = 0, dist = 0, at = 0; };
List<Step> stepsOn(const Ring& path, int rows);

}  // namespace env::mesh
