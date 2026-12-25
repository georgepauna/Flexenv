// Kinds of country: the weather each is found in, what lies on its ground and what grows there. A point of the land is of
// the kind whose weather is nearest its own; a place may leave kinds out or add one that weather does not make.
#pragma once
#include "../model.h"

namespace env::catalogue {

struct Biome {
  Str id;
  Str label;
  /** Its own weather: mean temperature of the year, °C, and dampness of its ground, 0 to 1. A point goes to the nearest. */
  double warmth = 0;
  double damp = 0;
  /** Only where it is asked for (`asked`: `alien`), or where something other than weather makes it (`made`: `beach`, `riparian`, `marsh`). */
  Opt<Str> only;
  /** What lies on level ground, commonest first: surface and share. Steep ground is the place's rock, whatever it is. */
  Shares floor;
  Stand stand;
  /** How its trees keep together: 0 each by itself over the whole country, 1 all in woods with an edge. Left out, 0.9. */
  Opt<double> gather;
  /** What lies under its trees where they stand close, if its floor has nothing that does. */
  Opt<Str> shade;
  /** The country of its rivers' banks, `riparian` if none is said; its own name where it goes on to the water as it is. */
  Opt<Str> bank;
};
FIELDS(Biome, id, label, warmth, damp, only, floor, stand, gather, shade, bank)

const List<Biome>& BIOMES();
/** Whose banks a river has at a height, in this weather and among these kinds of wild country: those of the one it would be without the river. */
Str bankOf(const List<Biome>& wild, double warmth, double rain, double y);
Str bankOf(const List<const Biome*>& wild, double warmth, double rain, double y);
/** It stays where it is: a pointer to it may be kept. */
const Biome& biomeOf(std::string_view id);

}  // namespace env::catalogue
