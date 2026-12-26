// What stands and lies on the ground, tile by tile. Where each thing is comes from the model alone, whoever asks, in whatever order, and
// whatever the look: a tile needs none of its neighbours to agree with them.
#pragma once
#include "../model.h"

namespace env {

/** Metres along the side of a plot: what is strewn is asked for a plot at a time. Plot (0, 0) has its least corner at the origin. Not to be confused with a `Tile` of ground, whose size goes by its level. */
inline constexpr int PLOT = 64;
/** Plots along the side of what a renderer draws in one go, by level: a plot is a source that is copied into those and never a draw of its own. */
inline constexpr int BLOCK[4] = {2, 2, 8, 8};
/** What stands in a plot. Plots are kept and given to whoever asks again. */
struct Strewn {
  Layer layer;
  int px = 0, pz = 0, count = 0;
  /** Species, or forms of rock; `kind` is a place in it. */
  List<Str> kinds;
  List<uint16_t> kind;
  Bytes variant;
  /** Three numbers a thing: where its foot is. */
  Floats at;
  Floats turn, scale;
  /** Two numbers a thing, x and z: its upright points along (x, 1, z), so (0, 0) stands straight. What lies goes with the ground, what grows stands up. It is turned about its upright first and leaned then. */
  Floats lean;
  /** 0 to 1: where between its two colours it is, and how old or dry it looks. */
  Floats tint;
  /** The rule's own number of each thing in its plot, whatever else of the plot is left out. */
  List<uint32_t> number;
  /** Of rocks and stones: what each is of, a surface, by its place in `stones`. */
  Opt<List<Str>> stones;
  Opt<Bytes> stone;
  /** Of rocks: what each bears that a game can win from it, one more than its place in `ORES`; 0 for nothing. */
  Opt<Bytes> ore;
  /** Names of things that were put there (`Work` of kind `put`), by their place in the lists. */
  Opt<std::map<int, Str>> names;
  Side side;
};
FIELDS(Strewn, layer, px, pz, count, kinds, kind, variant, at, turn, scale, lean, tint, number, stones, stone, ore, names)
/** Plots are kept, some hundreds of them, and let go again: whoever has this has the plot. */
using StrewnPtr = std::shared_ptr<const Strewn>;
/** Where the numbers of what is not wild begin: rows of crops, the hedges and walls round fields, and what was put there. */
inline constexpr uint32_t ROWS = 100000, EDGES = 200000, PUT = 0xf0000000u;
/** One thing, taken out of its plot. */
struct Standing {
  Str id;
  Layer layer;
  Str kind;
  int variant = 0;
  P3 at{};
  double turn = 0, scale = 0;
  V2 lean{};
  double tint = 0;
  /** What it is of, if it is a rock: a surface. */
  Opt<Str> stone;
  /** What it bears, if it is a rock that bears any: an id of `ORES`. */
  Opt<Str> ore;
};
FIELDS(Standing, id, layer, kind, variant, at, turn, scale, lean, tint, stone, ore)
/** `trees.3.-2.17`, or the name a thing was put there by. */
inline Str idOf(const Strewn& s, int i) {
  if (s.names) if (const auto it = s.names->find(i); it != s.names->end()) return it->second;
  return s.layer + "." + std::to_string(s.px) + "." + std::to_string(s.pz) + "." + std::to_string(s.number[i]);
}

}  // namespace env
