// What in a land is worth a name, found by rule: each kind of mark from what makes one. They are found in the land as it was
// before anything was built, once, so a mark keeps its name whatever a game lays on the land; only the bridges, the heights
// of the ground and the place one begins go by what is there now.
#pragma once
#include "types.h"
#include "wild.h"

namespace env::game {

struct Woods {
  int nx = 0, nz = 0;
  double cell = 0;
  /** How shut the wood is over each point, 0 to 1, and how high it stands in the way of what lies behind it, metres. */
  Floats shut, high;
};
/** How the wild woods lie, some hundred points a side: from how they are laid out, and no tree is asked. */
const Woods& woodsOf(const Land& land, const Going& g);
inline double shutBy(const Woods& w, const Going& g, double x, double z) { return w.shut[static_cast<int>(clamp(round((z - g.z0) / w.cell), 0, w.nz - 1)) * w.nx + static_cast<int>(clamp(round((x - g.x0) / w.cell), 0, w.nx - 1))]; }
/** Every mark of a land, and last where one begins. */
List<Mark> marksOf(const Land& land);

}  // namespace env::game
