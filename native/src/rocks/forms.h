// The forms there are, and the bones of each: the few great shapes that make a tor a tor and an arch an arch, in metres,
// from the form and the variant alone. What stops a body and where one can stand come from the same bones, so no look and no
// kind of stone changes them; those only work on the skin (`stone.cpp`, `mesh.cpp`).
#pragma once
#include "field.h"
#include "types.h"

namespace env::rocks {

/** A side that is no plane: how far outside it a place is, and how far along it, level. */
struct Face { Field d, along; };
/** One great shape of a rock: what lies within all its sides. */
struct Part {
  /** Its upright sides, which joints and beds come out in, and what slopes over it, which is worn and not broken, as beds lie along it. */
  Planes walls, roof;
  /** A level top, left as it is by all that wears the sides; infinite where there is none. */
  double top = INF;
  /** Half its least width: what rounding is measured by. */
  double thick = 0;
  /** The box it lies in: least and greatest x, y, z. */
  std::array<double, 6> box{};
  List<Face> faces;
  /** How far its sides are eaten in at a place, metres. */
  Field eaten;
};
struct Bones {
  P3 size{};
  List<Part> parts;
  /** How far the rock goes under the ground, and all it takes up in plan, under it too. */
  double low = 0;
  Rect reach{};
  /** How big a block it breaks into, how far one stands back from the next at the most, which way its beds dip. */
  double unit = 0, bite = 0, turn = 0;
  /** How far its parts run into one another, metres; how much of its stone's roundness it takes, and of its own beside. */
  double melt = 0, wear = 0, round = 0;
  /** How much its joints gape, 0 to 1. */
  double open = 0;
  /** A block that came from somewhere: no columns stand in it, and its skin is worn. */
  bool loose = false;
  /** Swells of its faces, metres. */
  double swell = 0;
  List<Solid> solids;
  List<Rock::Top> tops;
  /** How far in from an edge a level top is still level, and how many square metres of one are worth telling of. */
  double inset = 0, least = 0;
  /** Made of separate pieces, each cut by planes: a heap, a cluster. The greatest first. */
  Opt<List<Planes>> pieces;
  /** Fewer and plainer pieces for the two levels farther off; where there are none, one skin is drawn over them all. */
  std::array<Opt<List<Planes>>, 2> fewer;
};

double insetOf(const Part& p, double inset);
/** Every form there is. Each stays where it is when more are registered. */
const std::deque<RockForm>& ROCKS();
/** Adds one: `registerRock` of `index.h` is how a project does. */
void addForm(const RockForm& f);
const RockForm& rockForm(std::string_view id);
/** Kept, as it is asked for at every stone of a tile. */
const Bones& bonesOf(const Str& id, int variant);

}  // namespace env::rocks
