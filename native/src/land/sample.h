// The ground at a place. `heightAt` is the one rule every part of the library asks; `groundAt` is what is drawn at the
// nearest level and what is walked: the same rule at the points of a lattice, flat between them, cut into the same
// triangles. So a foot stands on what is seen, and a physics engine's heightfield, the walker and the mesh agree.
//
// What is worked out to answer fast lies beside a land and not in it: from its rasters and rivers (`Wild`, shared by every
// land that differs in its works only) and from its works (`Index`), each found by the 32 m square a place is in.
#pragma once
#include "../sky/types.h"
#include "types.h"
#include "works.h"

namespace env::land {

// ---- what the rasters and the rivers give --------------------------------------------------------------------
/** A river made ready to be asked of many places. */
struct Stream {
  const River* river = nullptr;
  Doubles x, z;
  /** Metres along it, half its width as the lattice can hold it, its bank and its depth with the pools under falls. */
  Doubles at, half, bank, depth;
  /** Of each stretch, how many falls are above it, and the level at its start and its end. */
  Bytes leg;
  Doubles from, to;
  /** Which stream it runs into, or -1; and whether it comes to the sea in the end, so that tide goes up it. */
  int into = -1;
  bool tidal = false;
  /** `slimTo`, by size of square. */
  mutable std::map<double, int> slim;
};
/** Where a place is on a river: the stretch, how far along it, how far from the middle and past the edge, and what it is there. */
struct Hit {
  int n = 0;
  const Stream* s = nullptr;
  int i = 0;
  double t = 0, far = 0, off = 0, half = 0, bank = 0, level = 0, depth = 0;
};
struct OnRiver {
  const River* river = nullptr;
  /** How far from its middle line, how far along in points of the line, and there: its level, width, bank, depth, way and speed. */
  double far = 0, at = 0, level = 0, width = 0, bank = 0, depth = 0;
  V2 way{};
  double speed = 0;
};
/** Every river whose water or banks a place is on, the nearest by its edge first. */
List<OnRiver> riversAt(const Land& land, double x, double z);
Opt<OnRiver> riverAt(const Land& land, double x, double z);
/** Whose water is over a place, by the nearest raster point that has any: `NONE`, `SEA` or `LAKE + n`. */
int bodyAt(const Land& land, double x, double z);
/** Where a place lies on a face of rock: 1 on a ledge, where earth, stones and snow come to lie, 0 on the wall between two; and 1 wherever there is no such face. */
double ledgeAt(const Land& land, double x, double z);
/** The rock and earth as they were before anything was done to them. */
double wildAt(const Land& land, double x, double z);
/** The same with the ice that lies on it. */
double wildIceAt(const Land& land, double x, double z);

// ---- with the works on it -------------------------------------------------------------------------------------
/** The rock and earth: the bed, where there is water or ice. */
double bedAt(const Land& land, double x, double z);
/** Ice that lies there the year round, metres thick: what works have left of it. */
double iceAt(const Land& land, double x, double z);
/** How high the ground is, metres over the sea: the earth, or the ice on it. Snow and frozen water are the moment's and not in it. */
double heightAt(const Land& land, double x, double z);

// ---- the lattice ----------------------------------------------------------------------------------------------
/** Squares along the side of a tile, whatever its level. */
inline constexpr int LATTICE = 64;
inline double stepOf(const Land& land, const Tile& t) { return land.step * (1 << t.level); }
/** Points along the side of a tile as it is kept: its own and a rim of one round them, which normals are taken from. */
inline constexpr int RIMMED = LATTICE + 3;
/**
 * The heights of any points of a level's lattice, `mi` by `mj` of them from point (i0, j0) on. At level 0 they are the ground's own.
 * Above it they are bent to what must stay true from afar: a level that something stands on stays level under it, and a river
 * narrower than a square is not buried by one.
 */
Floats latticeOf(const Land& land, int level, int i0, int j0, int mi, int mj);
/** Whether a river's water can be seen at a point of its line, or something was laid over it. */
bool buried(const Land& land, const Stream& s, int i);
/**
 * The point of a river's line down to which squares of a size are too coarse for it, so that it is drawn as a ribbon along the line
 * and the ground is pressed down under it: past that point it is three squares wide or more to its end.
 */
int slimTo(const Stream& s, double step);
/** Every river's line, for those who draw it. */
const List<Stream>& streamsOf(const Land& land);
/** A tile with the rim round it, `RIMMED` points a side, kept while it is asked for. */
Shared<F32> rimmedOf(const Land& land, const Tile& t);
/** The heights of a tile's points, 65 x 65, kept while they are asked for. Every square of every level is cut from (i + 1, j) to (i, j + 1), as physics engines cut a heightfield. */
Shared<F32> tileOf(const Land& land, const Tile& t);
/** Whether a square of the finest lattice is open for what stands in it: the one rule for holes. */
bool squareOpen(const Land& land, int i, int j);
/** Whether the ground is open at a place: in a pit. */
bool openAt(const Land& land, double x, double z);
/** The outlines that cut the ground somewhere in a box, in their order: pits, and what has walls (`Done.cuts`), and what was laid over a pit and shuts it. */
List<const Done*> cutsIn(const Land& land, const Rect& r);
/** The ground under a foot: on the drawn triangles; in an open pit, its floor. */
double groundAt(const Land& land, double x, double z);
/** The way the ground faces, a unit vector: of the smooth land, not of one triangle. `e` is how far to either side it looks, the lattice's step unless said. */
P3 normalAt(const Land& land, double x, double z, double e);
inline P3 normalAt(const Land& land, double x, double z) { return normalAt(land, x, z, land.step); }

/** An upright face that holds the ground: the sides of a level or a pool that has a wall. */
struct Wall {
  /** The work it is of, and what it is faced with. */
  Str of, surface;
  /** Its line in plan, a point every 2 m or less, going round the work so that the work lies to the left; closed if it goes all the way round. */
  Ring line;
  bool closed = false;
  /** At each point, the height of its upper edge and of its foot; and whether the work's side is the higher (it holds the `work` up) or the lower (it holds the `land` back). */
  List<double> top, foot;
  Str holds;
};
FIELDS(Wall, of, surface, line, closed, top, foot, holds)
/** Every wall of the land's works as data, or of those that are wanted: what is drawn of them is in the mesh of the ground. */
List<Wall> wallsOf(const Land& land, Call<bool(const Laid&)> wanted = nullptr);

// ---- water ------------------------------------------------------------------------------------------------------
/** Whose water it is, as a number: a body's own (`SEA`, `LAKE + n`), or from these on a river's (32 legs to each, a leg between two falls) and a work's. */
inline constexpr int RIVER = 1 << 17, DUG = 1 << 27;
/** The answer of `wetAt`: whose water it is, the level there, and of a river the hit. */
struct Wet { int who = NONE; double level = DRY; Opt<Hit> hit; const Done* dug = nullptr; Opt<V2> way; };
/** Whether a pit or a floor in walls lies under the sea, a lake or a river, that go on over it as if it were a deep place in their bed. */
bool drowned(const Land& land, const Done& d);
/** Whether a floor in walls lies in dug water that stands over it. */
bool flooded(const Land& land, const Done& d, const Now* now = nullptr);
/** How high the water of a pool stands. */
double standsAt(const Land& land, const Done& d, const Now* now = nullptr);
/** What dug water is open to, through whatever else was dug: `sea`, the id of a lake or a river, or nothing. */
Opt<Str> openTo(const Land& land, const Done& d);
/** Whose water stands at a place, or would if the ground there were low enough; `NONE` for none. Never a mean of two: it is one water's or another's. With `squares` of a size, no river too narrow for them. */
Wet wetAt(const Land& land, double x, double z, const Now* now = nullptr, double squares = 0);
/** The level of a river's water as it would go on at a place beside it, on one leg of it; NaN if it is nowhere near. */
double levelBeside(const Land& land, int who, double x, double z);
/** The level of the water at a place, or `DRY`. It goes on a little under the banks: whether a place is under water is `waterAt`'s to say. */
double levelAt(const Land& land, double x, double z);
/** The water at a place, or nothing where it is dry; with `now`, as tide, flood and frost have it. */
Opt<Water> waterAt(const Land& land, double x, double z, const Now* now = nullptr);

// ---- laying works and taking them up --------------------------------------------------------------------------------
/** Settles what works leave open, each against the land with those before it. */
LaidList lay(const Land& land, const List<Work>& works);
/**
 * The same land with other works on it, and where the ground may be other than it was. Nothing is made again but what they
 * touch, and what was settled once stays as it is: the model of the land that is given has it written in. A work that was not in
 * the land before is looked at first, and what is wrong with it is thrown as a `PlanError`; the old land is then what it was.
 */
Changed withWorks(const Land& land, const List<Work>& works);
/** The same land without some of its things: no height changes. */
Changed withGone(const Land& land, const List<Gone>& gone);

}  // namespace env::land
