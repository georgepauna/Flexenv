// The land as it was made: rasters over the place, and the rivers and lakes that were found in it. It is made from the model (`shape`): a few
// megabytes of plain arrays. What is worked out from it to answer fast (buckets, tiles) lies beside it (`side`) and not in it.
//
// A raster has `nx` x `nz` points `cell` metres apart; point (i, j) stands at x = -size[0]/2 + i * cell, z = -size[1]/2 + j * cell and is number
// j * nx + i. The rasters are the land's large shape. The ground itself is `heightAt`: the raster drawn smooth, with the small unevenness of
// rock and turf on it, the beds of rivers cut into it, the works that were done to it and the ice that lies on it the year round.
#pragma once
#include "../model.h"

namespace env {

/** The level told where there is no water. */
inline constexpr double DRY = -1e6;
/** What `Land.body` holds: no water, the sea, or lake number `body - LAKE`. */
inline constexpr int NONE = 0, SEA = 1, LAKE = 2;

struct River {
  /** Where it falls: the lip is point `at` of the line and the foot the point after it, close under it; the levels of both, and how deep the pool is. Between the two there is no level: it is drawn as a fall. */
  struct Fall { int at = 0; double top = 0, foot = 0, pool = 0; };
  Str id;
  /** Where it begins (`spring`, `in` over the edge of the place, a lake's id, or the id of the river it is an arm of), and what it runs into: `sea`, a lake's id, another river's id, `ice` it goes in under, or `out` over the edge. */
  Str from, into;
  /** Its way, points no farther apart than twice the lattice's step or half its width, whichever is more, with the water's level at each. It never rises; its last level is that of what it runs into there, its first that of a lake it leaves. */
  Ring line;
  Shared<F32> level;
  /** Metres across at each point, how wide its bank is on either side past that, how deep it is in the middle, and how fast it runs, m/s. */
  Shared<F32> width, bank, depth, speed;
  List<Fall> falls;
};
FIELDS(River::Fall, at, top, foot, pool)
FIELDS(River, id, from, into, line, level, width, bank, depth, speed, falls)
struct Lake {
  Str id;
  double level = 0;
  /** Its deepest place, how deep that is, and how much of the place it covers, m². */
  V2 middle{};
  double deep = 0, area = 0;
  /** The river that runs out of it; a lake none leaves is salt where the country is dry. */
  Opt<Str> out;
  Opt<bool> salt;
};
FIELDS(Lake, id, level, middle, deep, area, out, salt)

/** A work with its numbers settled. `box` is all it reaches, in plan. */
struct Laid {
  struct Crossed { Str of; double from = 0, to = 0; V2 at{}; double turn = 0, level = 0, deep = 0, over = 0; };
  Work work;
  Rect box{};
  /** The height of a level, the edge of a pit, or the level of a pool. */
  Opt<double> y;
  /** A way or a channel: its line with a point every 2 m or less, and its height at each. */
  Opt<Ring> line;
  Opt<Floats> ys;
  /** Where a way comes to water: metres along it from and to, whose water, its level and how deep, and how high the way is over it. A bridge belongs there, unless the way fords or fills it. */
  Opt<List<Crossed>> crossings;
  /** How far past its level part it changes the ground, metres; of a way, and of the banks of a wet channel, at each point of its line. */
  Opt<double> reach;
  Opt<Floats> reaches;
  /** Whose water a pool or a channel is joined to, the lower of two: `sea`, or the id of a lake, a river or another work. */
  Opt<Str> tied;
  /** Of such a channel, whose is the water at its first end, and at its last. */
  Opt<std::array<Opt<Str>, 2>> joins;
  /** Where the edge of such a pool lies in that water, and how far along from either end such a channel does, metres. */
  Opt<Ring> mouth;
  Opt<V2> mouths;
  /** The level of the water in a channel at each point of its line. */
  Opt<Floats> wet;
  /** Stretches of a way's line that are left open for a bridge, by number of point. */
  Opt<List<std::array<int, 2>>> gaps;
  Side side;
};
FIELDS(Laid::Crossed, of, from, to, at, turn, level, deep, over)
FIELDS(Laid, work, box, y, line, ys, crossings, reach, reaches, tied, joins, mouth, mouths, wet, gaps)
/** The works on a land, in their order. Two lands with other works on them share those that are the same. */
using LaidList = Shared<std::shared_ptr<const Laid>>;

struct Land {
  struct Beyond {
    int nx = 0, nz = 0;
    double cell = 0;
    Shared<F32> height;
    Shared<uint16_t> body;
    Shared<uint8_t> kind;
    /** How much of that height is ice, metres, where there is any. */
    Opt<Shared<F32>> ice;
  };
  std::shared_ptr<const Model> model;
  int nx = 0, nz = 0;
  double cell = 0;
  /** How far apart the points of the ground's finest lattice are, metres: what is drawn near by and what is walked. */
  double step = 0;
  /** The rock and earth, or the bed under water, metres over the sea. */
  Shared<F32> height;
  /** Ice that lies on that the year round, metres thick. It is ground: `heightAt` stands on it. */
  Shared<F32> ice;
  /** Whose water is over a point: `NONE`, `SEA`, or `LAKE + n` for `lakes[n]`. It goes on some way under the banks (24 m or two points, whichever is more), so that whether a place is wet is settled by the ground there and never by the raster. Rivers are not in it: they are lines. */
  Shared<uint16_t> body;
  /** How much land drains through a point, km². */
  Shared<F32> drain;
  /** How deep loose ground lies on the rock, metres. */
  Shared<F32> soil;
  /** How damp the ground is, 0 to 255. */
  Shared<uint8_t> damp;
  /** How much of the sky a point sees, 0 (the foot of a gorge) to 255: what light painted into the ground goes by. */
  Shared<uint8_t> open;
  /** Which country a point is: a place in `model.kinds`. */
  Shared<uint8_t> kind;
  Shared<River> rivers;
  Shared<Lake> lakes;
  /** The least and the greatest height of the ground. */
  double low = 0, high = 0;
  /**
   * The country round the place, on a coarse raster four times as wide with the same middle, met at the place's edge: what the rivers come in from
   * and what one sees past the edge. `kind` and `body` as above. It is ground to `heightAt`.
   */
  Opt<Beyond> beyond;
  /** The works, each with what it left open settled. */
  LaidList laid;
  Side side;
};
FIELDS(Land::Beyond, nx, nz, cell, height, body, kind, ice)
/** All but the model. */
FIELDS(Land, nx, nz, cell, step, height, ice, body, drain, soil, damp, open, kind, rivers, lakes, low, high, beyond, laid)
/** A land is asked as `const Land&` and handed on as this: never copied but to put other works on it, for what is kept beside one is not copied with it. */
using LandPtr = std::shared_ptr<const Land>;

struct Water {
  /** `sea`, `lake`, `river` or `pool`. */
  Str kind;
  /** The river's, the lake's or the work's id; `sea` for the sea. */
  Str of;
  Liquid liquid;
  double level = 0;
  /** From the level down to the bed. */
  double depth = 0;
  /** How it runs in plan, m/s. */
  V2 flow{};
  /** Ice on it, metres: 0.1 bears a body, 0.4 a cart. */
  double ice = 0;
};
FIELDS(Water, kind, of, liquid, level, depth, flow, ice)
/** What `withWorks` gives: the land with the works on it, and where the ground may now be other than it was. */
struct Changed { LandPtr land; List<Rect> dirty; };
/** A tile of ground: `LATTICE` squares a side whatever its level, each square `step * 2^level` metres, so a tile of the next level covers four of this one. */
struct Tile { int level = 0, i = 0, j = 0; bool operator==(const Tile&) const = default; };
FIELDS(Tile, level, i, j)

}  // namespace env
