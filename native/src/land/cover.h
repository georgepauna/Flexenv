// What lies on the ground at a place: which surfaces, and how much of each. A country's floor lies in patches of several
// sizes, by damp and by shade; over it come bare rock where it is steep, scree under that, what water leaves at its edge,
// ice, the fields, and last what was built.
#pragma once
#include "../sky/types.h"
#include "types.h"

namespace env::land {

/** Shares of surfaces, by their place in `SURFACE_IDS`, adding to 1: four at the most, the greatest first. */
struct Cover {
  List<int> ids;
  List<double> shares;
  int size() const { return static_cast<int>(ids.size()); }
  Opt<double> get(int id) const { const int i = indexOf(ids, id); return i < 0 ? Opt<double>() : shares[i]; }
};
FIELDS(Cover, ids, shares)
struct CoverOptions {
  /** Metres the answer stands for: a path half a metre wide is half of a metre's worth of ground, and is never missed or doubled by a coarse lattice. */
  double wide = 0.5;
  /** With the snow, the wet and the ice of a moment. */
  const Now* now = nullptr;
  /** The height of the ground there, where whoever asks has it already: it saves asking twice. */
  Opt<double> y;
};
Cover coverAt(const Land& land, double x, double z, const CoverOptions& o = {});
/** The same without anything that was built: what a rule that sees to works itself goes by. */
Cover wildCover(const Land& land, double x, double z, double wide);

}  // namespace env::land
