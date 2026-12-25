// The lie of the land: what the ground's cover and what is strewn over it both go by. How steep a place is, what falls on
// it from above, which country it is in where two meet, how shut the wood is there. The rasters worked out here come from
// the wild land alone, so they are kept by its raster of heights and serve every land that has other works on it.
#pragma once
#include "../catalogue/biomes.h"
#include "../land/raster.h"
#include "../noise.h"
#include "slow.h"

namespace env::scatter {

/** A kind of country with what is asked of it at every place settled once. */
struct Country {
  int at = 0;
  Kind kind;
  catalogue::Biome biome;
  /** Its weather at the sea's height, and how high trees go. */
  double warmth = 0, rain = 0;
  /** The least damp its roots find, 0 but where a river feeds them: on its banks, which are steep but not high. */
  double fed = 0;
  double line = 0;
  /** How much of it groves shut, and how much lone trees shade between them. */
  double groves = 0, lone = 0;
  Side side;
};
/** The kinds of country of a land, and what it has under its sea. */
struct Countries { List<Country> countries; Country sea; };
struct Lie {
  /** The land it was worked out from: its rasters and rivers, without whatever was done to it. (Its heights are those this is kept beside, and do not count as its own.) */
  Land land;
  List<Country> countries;
  /** Which of them each point is in: the land's own, with the banks of rivers as the country they run through has them. */
  Bytes kind;
  /** Whether ice lies on any of it. */
  bool icy = false;
  /** What grows and lies under the sea. */
  Country sea;
  /** How steep: the rise in a metre. */
  Floats slope;
  /** How much rock has come down on a point from cliffs above it, 0 to 255. */
  Bytes fallen;
  /** 1 where another kind of country is within two points. */
  Bytes edge;
  /** Whether water, or a bank, could be within reach of the square a point begins. */
  Bytes near;
  /** Noise of its own for each question: swells of 170 m and 46 m for woods, and three finer ones for what lies about. */
  Gradient2 wide{}, groves{}, a{}, b{}, c{};
  /** What moves the borders of kinds off the raster's squares. */
  Gradient2 du{}, dv{};
  Side side;
};

/** How far a number of noise is along all there are, 0 to 1: gradient noise is spread as a bell is, `z` of its widths from the middle. */
double rank(double z);
/** The width of that bell for one layer of `noise2`. */
inline constexpr double WIDTH = 0.324;

extern const Slow<Lie> lying;
const Lie& lieOf(const Land& land);
Countries countriesOf(const Land& land);

inline constexpr double LAPSE = 0.0065;
/** A raster of the land read straight between its points, at a place. */
inline double read(const Land& land, const Floats& f, double x, double z) { return land::linear(f, land.nx, land.nz, (x + land.model->size[0] / 2) / land.cell, (z + land.model->size[1] / 2) / land.cell); }
inline double read8(const Land& land, const Bytes& f, double x, double z) { return land::linear8(f, land.nx, land.nz, (x + land.model->size[0] / 2) / land.cell, (z + land.model->size[1] / 2) / land.cell); }
/** The number of the point a place is just past, for a raster of flags. */
inline int pointOf(const Land& land, double x, double z) {
  return static_cast<int>(clamp(floor((z + land.model->size[1] / 2) / land.cell), 0, land.nz - 1)) * land.nx + static_cast<int>(clamp(floor((x + land.model->size[0] / 2) / land.cell), 0, land.nx - 1));
}

/** Which countries a place is in, and how much of each. */
struct Mix { int n = 0; std::array<int, 4> at{}; std::array<double, 4> share{}; };
/**
 * One country, or up to four where they meet. The border is thrown about by noise as wide as the raster's squares and
 * finer, so that it never shows them, and is mixed over a few metres.
 */
Mix countriesAt(const Lie& l, double x, double z);
/** One of them, by a number from 0 to 1 that is the place's own: where two countries meet their plants stand among one another. */
const Country& countryAt(const Lie& l, double x, double z, double roll);

/** How a place ranks among all as somewhere for a wood, 0 (inside the thickest) to 1: a wood stands where it is under the country's share. Woods, glades and thickets of every country are cut from this one field, so they go on over its borders. */
double groveAt(const Lie& l, double x, double z);
/** How shut a wood of this country is there, 0 to 1. `grove` as `groveAt` gives it. */
inline double shutAt(const Country& c, double grove) { return c.groves <= 0 ? 0 : clamp((c.groves * 1.06 - grove) / 0.09 + 0.3); }
/** What the height of a place leaves of its trees: all well under the line, none a little over it. The line goes up and down with the ground's swells. */
double heightLeaves(const Lie& l, const Country& c, double x, double z, double y);
/** How well a range of what something lives in fits what there is: 1 inside, falling to nothing `soft` past its ends. */
inline double fits(const std::array<double, 2>& range, double v, double soft) { return v < range[0] ? clamp(1 - (range[0] - v) / soft) : v > range[1] ? clamp(1 - (v - range[1]) / soft) : 1; }
/** The logarithm of a share as so many widths of noise: what makes a surface win that much of the ground against another of share 1. */
inline double lead(double share) { return 0.83 * log(max(share, 1e-3)); }

}  // namespace env::scatter
