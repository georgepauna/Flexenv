// What some worlds have that the list they share with Flexoid and Flexitect does not say: their own sky, the country that
// grows nowhere else, what their water is.
#pragma once
#include "../request.h"

namespace env::planning {

/** How far one sees into a water, and its colour. */
struct Plain { double clear = 0; Str tint; };
struct Own {
  /** Skies by name (`HEAVENS`) and share; left out, Earth's. */
  Opt<Shares> sky;
  /** No water runs or stands there. */
  bool dry = false;
  /** The only country there is in it, whatever the weather. */
  Opt<List<Str>> only;
  /** Country it has beside what weather makes, and what it never has. */
  List<Str> has, never;
  /** Another country in a part of it, by share; `""` for none. */
  Opt<Shares> patch;
  Opt<SomeStand> stand;
  Opt<Shares> stones;
  /** What lies in its hollows, by share, and how plain water looks there. */
  Opt<Shares> of;
  Opt<Plain> water;
};
/** Yucca, tumbleweed, agave and cactuses are of one continent, and so is the country they make. */
const List<Str>& NEW_WORLD();
const Own& ownOf(const Opt<Str>& world);
/** The same under a sky: bare ground is of the dust the air is red with. */
Own under(const Own& own, const Opt<Str>& sky);

/** How far one sees into what is not water, and its colour. */
const Named<Plain>& LIQUIDS();

}  // namespace env::planning
