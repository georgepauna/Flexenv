// The water of a tile. Every body lies at its own level to the last digit and goes on under the ground, which cuts its
// shore; a river falls along its line and carries how it runs; between two waters of different level no triangle reaches
// across. Where a river is too narrow for the squares of a level it is a ribbon along its line, and where it falls, a sheet.
#pragma once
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

}  // namespace env::mesh
