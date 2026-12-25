// Kept land as data.
#pragma once
#include "../game/types.h"
#include "../model.h"

namespace env {

/** A field: what a game is told of a parcel, and how it is worked. */
struct Field {
  Str id;
  Ring outline;
  Str crop, bounds;
  List<Gate> gates;
  /** The turn about +Y of its furrows: they run along +Z turned by it. On a terrace they follow the hill (`furrowAt`). */
  double turn = 0;
  /** Of a terrace: how high its level would lie, metres over the sea. The ground is not changed for it: a game that wants steps makes `level` works of these. */
  Opt<double> level;
  /** How much shows between what grows there of what `Crop.thin` names, 0 to 1: sown late or thin, grazed or let go. No two fields side by side are of one colour. */
  double thin = 0;
  Rect box{};
  Side side;
};
FIELDS(Field, id, outline, crop, bounds, gates, turn, level, thin, box)
/** What stands between fields, along a line (`hedge`, `wall`, `ditch`, `trees`, `track`): a hedge has its gates, a track none. */
struct Bound {
  Str kind;
  Ring line;
  /** Metres across. */
  double width = 0;
  /** The least number of a thing on it: its own, whatever else is there. */
  int number = 0;
};
/** What a crop is on the ground, and in rows of what. `across` and `along` are metres between rows and in them. */
struct Crop {
  struct Rows { Str layer, of; double across = 0, along = 0, scale = 0; };
  Str surface;
  /** The ground that shows through it. */
  Str thin;
  Opt<Rows> rows;
  /** How steep and how damp it is put: below 0 the flat, the dry. */
  double steep = 0, wet = 0;
};
/** The steepest ground a crop is put on, rise over run: a plough turns over on what vines and sheep are content with. */
inline double steepest(const Crop& c) { return 0.23 + 0.14 * c.steep; }
/** What a word of `Use.crops` stands for: one of the crops there are, or any surface by its own name. */
Crop cropOf(const Str& word);

}  // namespace env
