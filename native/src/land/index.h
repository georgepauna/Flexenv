// A model made into land: its bones raised, worn by water, ice and frost, its rivers and lakes found, and what kind of country
// each part of it is. No chance is left here and no clock is read: the same model gives the same land to the last digit.
//
// The country round the place is worn first, on a coarse raster four times as wide; then the place, from a coarse raster to
// its own, each taking over what the last one came to. So great valleys are laid out while a step of the wear is cheap.
#pragma once
#include "beyond.h"
#include "cover.h"
#include "ice.h"
#include "print.h"
#include "sample.h"
#include "types.h"

namespace env::land {

struct ShapeOptions {
  /** Told how far it is, 0 to 1, and at what. */
  Fn<void(double, const Str&)> tell;
  /** Make land of a model of other rules all the same: it will not be the land it was. */
  bool anyway = false;
};
LandPtr shape(std::shared_ptr<const Model> model, const ShapeOptions& o = {});
/** The same land for another thread: its rasters, rivers and lakes are the very same, and what each thread works out from them it keeps for itself. It may be asked for while the land is in use elsewhere. */
LandPtr apart(const Land& land);

}  // namespace env::land
