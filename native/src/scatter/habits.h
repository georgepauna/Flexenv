// How things keep: which plants want shade or sun, which stand in drifts, which with their feet in water, where each form
// of rock comes to lie. What a species lives in (warmth, rain, damp, slope) is its own to say; this is how it lies about.
#pragma once
#include "../base.h"

namespace env::scatter {

struct Habit {
  /** -1 in the open only, 1 under trees only; 0 it does not mind. */
  double shade = 0;
  /** Metres across a drift of its own kind; 0 for what stands by itself and in no drift. */
  double drift = 0;
  /** Where water is near: the least and the greatest its foot stands over (above 0) or under (below 0) the water's level, metres. */
  Opt<std::array<double, 2>> brink;
  /** Lies along the ground and not up from it. */
  bool lies = false;
  /** It is what is left of a tree: there is as much of it as there are trees. */
  bool wood = false;
  /** How close two of it stand, beside where their crowns would touch. */
  double tight = 0.8;
  /** It creeps: what stands here is a colony so many times as wide as one plant, and together they cover the ground. */
  Opt<double> mat;
};
/** It stays where it is, as do the two below. */
const Habit& habitOf(std::string_view species);

/** Where a form of rock comes to lie. */
struct Bed {
  /** Only where the ground is `steep`, or has rock standing over it; only where it is highest (`top`); in the `sea` off a cliff; `afloat` in water so many metres deep. */
  Opt<Str> on;
  Opt<double> deep;
  /** One stands alone or with a few, whatever a share says of loose rock. */
  bool lone = false;
};
const Bed& bedOf(std::string_view form);

struct Tuft { List<Str> of; double much = 0; };
/** The grass that goes with a surface, where a country has it: so that the tufts are of the colour of the ground they stand on. */
const Named<Tuft>& TUFTS();
/** Surfaces that something has been sown on: nothing else stands there. */
const List<Str>& SOWN();

}  // namespace env::scatter
