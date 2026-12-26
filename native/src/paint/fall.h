// What falls from the sky or drifts through the air: rain, snow, hail, dust, ash, spores and embers, and what floats in water. It fills a box that goes with the eye and wraps
// round it, so there is as much of it wherever one goes. Where each drop and flake is follows from the state alone: the same moment has the same ones in the same places.
#pragma once
#include "../land/types.h"
#include "../look/index.h"
#include "../sky/types.h"

namespace env::paint {

/** How many there are at the most of what falls. */
inline constexpr int FALLING = 40000;

/** `at`: what it all goes on round, the eye. `calls`: draws a frame of this machine may take. `under`: the colour of the water that the eye is in, if it is. For a camera without perspective: metres a side of a box all of its picture is within, the middle of that, and how much larger what falls is shown. */
struct FallAsk {
  struct Flat { double box = 0; P3 at{}; double large = 1; };
  P3 at{};
  double calls = 0;
  Look look;
  Opt<P3> under;
  Opt<Flat> flat;
};
FIELDS(FallAsk::Flat, box, at, large)
/**
 * What a shader is told. `near` and `far`: how far all has come in each of the two boxes, 0 to 1 of its side; `goes` the way it goes, m/s; `size` metres across; `long` seconds of its way that are seen as one streak; `sway` metres to and fro; `form` 0 a streak, 1 a flake, 2 a soft mote, 3 a spark;
 * `drawn` how a look draws it: 0 soft, 1 crisp, 2 with a pen; `hides` how much of what is behind it; `open` whether a roof keeps it off; `turns` and `clock` seconds, less whole times 4096 and 1024 of them.
 */
struct Falling {
  /** What rain and hail throw up from the ground: how many, in a box how wide, how high each goes, and where in that box the eye is. */
  struct Splash { double many = 0, wide = 0, size = 0; bool hail = false; V2 at{}; double hides = 0; };
  /** Whole sheets of dust or driven snow that go by on the wind. */
  struct Sheets { double many = 0, wide = 0; V2 far{}; double hides = 0; P3 hue{}; };
  Str what;
  double many = 0;
  P3 near{}, far{};
  double box = 0, wider = 1;
  P3 goes{};
  double size = 0, long_ = 0, sway = 0, form = 0, drawn = 0, hides = 0;
  bool open = true;
  double turns = 0, clock = 0;
  P3 hue{};
  Opt<Splash> splash;
  Opt<Sheets> sheets;
};
FIELDS(Falling::Splash, many, wide, size, hail, at, hides)
FIELDS(Falling::Sheets, many, wide, far, hides, hue)
FIELDS(Falling, what, many, near, far, box, wider, goes, size, long_, sway, form, drawn, hides, open, turns, clock, hue, splash, sheets)
/** What is in the air at a moment, or nothing. */
Opt<Falling> fallOf(const State& s, const Wind& wind, const FallAsk& o);
/** Where each of so many is in its box, 0 to 1 along x, y and z, and a number of its own: four numbers each. */
Floats fallSeeds(double seed, int many);

/** A small map of the ground near by tells each where it lands and what roof keeps it off: points a side, and metres between two (more where a picture without perspective is larger). */
inline constexpr int PATCH = 64;
inline constexpr double CELL = 0.8;
/** Where the map round a place begins: its points are the same ones wherever the eye is. */
V2 patchFrom(double x, double z, double cell);
/**
 * Rows `from` to `to` of such a map, four numbers a point: the ground or the water that is highest there, how high a roof over it is, whether it is water, and how high the trees over it are with how shut they stand as what is over a whole number.
 * (How the trees stand is asked for at every fourth point each way: it is dear, and a wood goes on.)
 */
void patchOf(const Land& land, const V2& start, double cell, int from, int to, Floats& out);

}  // namespace env::paint
