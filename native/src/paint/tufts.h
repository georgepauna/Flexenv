// Grass and flowers as they are drawn round an eye. What is strewn is an anchor to some metres of sward; here each has its tufts put about it, square by square, every one
// with the colour of the ground at its foot, so that nobody sees where the grass ends, and a number it goes by: as many as a distance asks for are the first so many of a square.
#pragma once
#include "../land/types.h"
#include "../scatter/types.h"

namespace env::paint {

/** Squares along a side of a plot, by layer (`grass`, `small`): flowers are few. */
int squaresOf(const Layer& layer);
/** A run of one kind in a square, by its place in the plot's `kinds`: from where, how many. */
struct Run { int kind = 0, from = 0, n = 0; };
FIELDS(Run, kind, from, n)
/** Tufts of a square, kind by kind and in each by the number a tuft goes by, the least first. */
struct Tufts {
  List<Run> runs;
  /** Three numbers a tuft: where its foot is. */
  Floats at;
  Floats turn, scale;
  /** Two numbers a tuft, as in `Strewn`. */
  Floats lean;
  /** Two numbers a tuft: how much wider and higher than the first of its kind it is. */
  Floats size;
  Bytes variant;
  Floats tint;
  /** Three numbers a tuft: the roots of the ground's red, green and blue (a byte of each goes further in the dark). */
  Bytes ground;
  /** The number it goes by, 0 to 1. */
  Floats by;
};
FIELDS(Tufts, runs, at, turn, scale, lean, size, variant, tint, ground, by)
/** What of a plot stands in one of its squares (row by row from its least corner), kind by kind, by its place in `order`. */
struct Anchors { const List<uint32_t>& order; List<Run> runs; };
Anchors anchorsIn(const Strewn& s, int square);
/** How low the feet in a square are, and how high what stands on them. */
V2 heightsIn(const Strewn& s, int square);
/** What colour the ground is at a place, as light: what lies there, gone over towards its other colour by the same spots as the ground's own shader has. */
P3 toneAt(const Land& land, double x, double z);
/** `blades`: the look's grass is blades, of which there are more; `thick`: how much of it all, 0 to 1. */
struct TuftOptions { bool blades = false; double thick = 1; };
FIELDS(TuftOptions, blades, thick)
/** The tufts of a square: as many about each anchor as `thick` says, and more where the look has grass in blades. */
Tufts tuftsIn(const Land& land, const Strewn& s, int square, const TuftOptions& o);

}  // namespace env::paint
