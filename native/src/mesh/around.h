// What lies round a place: the same rules asked past its edge. The land knows the country there on a coarse raster four times as
// wide as the place (`Land.beyond`); past that it is laid out again turned over like a mirror, so that it goes on for ever and
// nowhere comes to an end or a step.
#pragma once
#include "../land/types.h"
#include "../scatter/types.h"

namespace env::mesh {

/** The country round as a land of its own, so that every rule that asks a land what lies and grows at a place can be asked about it; null where there is none. What was built on the land is on it too. It stays as long as the land does. */
const Land* wideLand(const Land& land);
/** The land that knows what lies and grows at a place: the place's own within it, the country's past its edge. */
const Land& landAt(const Land& land, double x, double z);
/** What stands and lies in a plot of the place or of the country round it. Of a plot that the edge goes through each side has its own. */
StrewnPtr strewAround(const Land& land, const Layer& layer, int px, int pz);
/** A place anywhere, brought back into a raster that reaches `half` either way: turned over at its edge, again and again. */
inline double mirrored(double v, double half) {
  const double t = v + half, w = t - floor(t / (4 * half)) * 4 * half;
  return (w > 2 * half ? 4 * half - w : w) - half;
}
/** How high the country is anywhere past the edge, however far: what `heightAt` says, as far as the land knows it. */
double countryAt(const Land& land, double x, double z);

}  // namespace env::mesh
