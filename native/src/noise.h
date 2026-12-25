// Noise as functions of a place. Each is made from a seed, knows no grid and gives the same number to whoever asks, so a tile
// can be made without its neighbours and still meet them. All of it is exact arithmetic (maths.h).
#pragma once
#include "rng.h"

namespace env {

/** Any noise of the plan, or of space, where it does not matter which. Where it does, `const auto n = fbm2(…)` is faster. */
using Noise2 = Fn<double(double, double)>;
using Noise3 = Fn<double(double, double, double)>;

/** Gradient noise, about -1 to 1, 0 at every lattice point; one swell to a unit. */
struct Gradient2 { uint32_t seed; double operator()(double x, double y) const; };
struct Gradient3 { uint32_t seed; double operator()(double x, double y, double z) const; };
template <Num S> Gradient2 noise2(S seed) { return {word(seed)}; }
/** The same in space, for what has no plan: a boulder, a cliff's face. */
template <Num S> Gradient3 noise3(S seed) { return {word(seed)}; }

struct Octaves {
  Opt<int> octaves;
  /** How much finer each octave is than the last (2.03 unless said: not 2, or the lattices fall on one another). */
  Opt<double> lacunarity;
  /** How much weaker (0.5). */
  Opt<double> gain;
};
struct Layers { uint32_t seed; int octaves; double lacunarity, gain, total; };
struct Fbm2 : Layers { double operator()(double x, double y) const; };
struct Fbm3 : Layers { double operator()(double x, double y, double z) const; };
struct Ridged2 : Layers { double operator()(double x, double y) const; };
Layers layersOf(uint32_t seed, const Octaves& o, int octaves);
/** Octaves of noise added up, about -1 to 1: rolling ground. */
template <Num S> Fbm2 fbm2(S seed, const Octaves& o = {}) { return {layersOf(word(seed), o, 5)}; }
template <Num S> Fbm3 fbm3(S seed, const Octaves& o = {}) { return {layersOf(word(seed), o, 4)}; }
/** Creases instead of swells, 0 to 1 with the ridges at 1: crests, and sharper where the last octave was high. */
template <Num S> Ridged2 ridged2(S seed, const Octaves& o = {}) { return {layersOf(word(seed), o, 5)}; }

struct Cell {
  /** How far the nearest point is, and the next nearest. */
  double near = 0, next = 0;
  /** Which cell it is: the same whole number for every place in it. */
  uint32_t id = 0;
  /** The point itself. */
  double x = 0, y = 0;
};
/** A point to a unit square, thrown off the middle by `jitter` (0 to 1): stones, cracked mud, parcels of land. */
struct Cells2 { uint32_t seed; double jitter; Cell operator()(double x, double y) const; };
template <Num S> Cells2 cells2(S seed, double jitter = 0.9) { return {word(seed), jitter}; }

}  // namespace env
