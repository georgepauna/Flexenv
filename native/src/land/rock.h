// How a face of rock stands, finer than the raster can say: in steps where the stone lies in beds, along its cracks where it
// does not, and in ribs with gullies between that run down the way water falls. It is added to the smooth ground of every
// place that has no earth on it, so it is asked millions of times and does no more than it must.
#pragma once
#include "../model.h"
#include "../noise.h"

namespace env::land {

struct Ground;

struct Rockwork {
  struct Rib { double long_, high; uint32_t seed; };
  struct Crack { double thick, ax, az, step; uint32_t seed; };
  struct Lump { double long_, high; Gradient2 of; };
  /** Waves of ribs, the widest first: metres from one to the next, how high over how deep, and a seed. */
  List<Rib> ribs;
  /** Cracks made ready: thickness, the lean along x and along z, the share of a step, and a seed. */
  List<Crack> cracks;
  Gradient2 bend;
  /** Small lumps: metres across and how high. */
  List<Lump> lumps;
};
/** 0 to 1: how far the beds a land lies in are no stone but clay, which runs into gullies and stands in no steps. */
double clayOf(const Model& model);
/** What is worked out once for a land: `coarse` is the finest the raster holds, `fine` what the lattice does. `great` asks for what the raster holds itself. */
Rockwork rockworkOf(double seed, std::string_view stone, double coarse, double fine, double clay, double great = 1);
/** How high the rock stands over the smooth ground at a place: `y` is the height of that, (gx, gz) how it rises along x and z, and `share` how much of a rock it is, 0 to 1. */
double rockAt(const Rockwork& r, double y, double x, double z, double gx, double gz, double share);
/** Cuts faces of rock into what the raster itself can hold: great ribs with gullies between, and walls where the hardest beds come out. */
void carve(const Model& model, Ground& g, Call<double(int)> holds);
/** Of a place on a face: 1 on a tread, where what falls comes to lie, 0 on the riser under it. The same as `rockAt` has it, by its coarsest cracks. */
double treadAt(const Rockwork& r, double y, double x, double z);

}  // namespace env::land
