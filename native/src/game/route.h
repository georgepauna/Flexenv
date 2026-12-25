// A way somebody could make from one place to another. The least dear line over a coarse lattice, where steep ground, ground
// that falls away to one side, soft ground, water and sharp turns all cost metres and a way that is there already saves
// them; then drawn round, square to the rivers it goes over, and given as works to lay.
#pragma once
#include "../land/types.h"

namespace env::game {

struct RouteOptions {
  /** Metres across (3), the steepest it may go, metres a metre (0.12; a footpath 0.35), and what it is laid with (`track`). */
  Opt<double> width, grade;
  /** The steepest ground it takes where there is no gentler (1, 45 degrees, over any 16 m): up what is steeper than that there is no way. */
  Opt<double> steepest;
  Opt<Str> surface;
  /** What the works are called: `id`, then `id/2` and on, where it uses ways that are there and is laid in several pieces. */
  Opt<Str> id;
  /** The widest water it goes over, metres (40); 0 to go round it all. */
  Opt<double> span;
  /** What is done at water: left open for a bridge (`gap`), gone through (`ford`), or dammed (`fill`). */
  Opt<Str> over;
};
FIELDS(RouteOptions, width, grade, steepest, surface, id, span, over)
struct Route {
  /** The whole of it, along what is there as well, and how long that is. */
  Ring line;
  double long_ = 0;
  /** The steepest the ground is under it over any 16 m, before it is evened: where that is half as much again as `grade` or more there was no gentler way, and the works are let be steeper too. */
  double steepest = 0;
  /** What there is to lay (each a `way`), in order: hand it to `withWorks`, which says where it wants bridges (`Laid.crossings`). None, if a way goes there already. */
  List<Work> works;
};
FIELDS(Route, line, long_, steepest, works)
/** The way from one place to another, or nothing where there is none: over water wider than `span`, up a cliff, or off the land. */
Opt<Route> routeFor(const Land& land, const V2& from, const V2& to, const RouteOptions& o = {});

}  // namespace env::game
