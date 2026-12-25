// The rules by which each layer is sown: what would stand in a cell, from the lie of the land there. They look at the wild
// land alone, never at what was built, so that building takes things away and moves none.
#pragma once
#include "../flora/index.h"
#include "../land/raster.h"
#include "habits.h"
#include "lie.h"
#include "sow.h"

namespace env::scatter {

/** A plant of a country's list, with all that is asked of it at every place. */
struct Growing {
  Str id;
  double share = 0;
  const Species* species = nullptr;
  const Habit* habit = nullptr;
  /** Where its own patches lie in the noise all share. */
  double off = 0;
  /** How well it lives in its country's warmth and rain, by height: a number to each sixty-four metres over the lowest ground, worked out as it is asked for. */
  mutable std::array<double, 201> lives;
  mutable std::array<const Plant*, VARIANTS> plants{};
  const Plant& plant(int variant) const { const Plant*& p = plants[variant]; return *(p ? p : p = &flora::plantOf(id, variant)); }
};
struct Loose {
  Str id;
  double share = 0;
  const Bed* bed = nullptr;
  /** It is ice or snow, not stone. */
  bool cold = false;
};
struct Sown {
  List<Growing> trees, under, small;
  /** Rock that stands alone or crops out, and blocks that lie about. */
  List<Loose> great, blocks, stones;
  /** Country under snow: of stone there is on it only what came down from rock above. */
  bool white = false;
};
const Sown& listsOf(const Country& c);
/** How high the water stands at a place of the wild land, whether the ground is over it or under; minus infinity away from any. A river's own banks count. */
double waterLevel(const Lie& l, double x, double z);
/** How high a place of the wild land is over the water there, metres, under 0 in it; infinite away from any. */
double overWater(const Lie& l, double x, double z);
inline double heightOf(const Land& land, double x, double z) { return land::cubic(land.height.data(), land.nx, land.nz, (x + land.model->size[0] / 2) / land.cell, (z + land.model->size[1] / 2) / land.cell); }
/** The turn of the thing of a number in a plot, by the seed its layer is set down with. */
inline double turnOf(uint32_t seed, int px, int pz, int number) { return ((hash2(seed, px * 4096 + number, pz) & 0xffff) / 65536.0) * TAU; }

struct Rules {
  const Lie& lie;
  Sower trees, under, great, blocks, stones;
};
/** How many cells of each layer go along the side of a plot. */
namespace CELLS { inline constexpr int trees = 20, under = 40, great = 4, blocks = 16, stones = 32; }
Rules& rulesOf(const Land& land);

}  // namespace env::scatter
