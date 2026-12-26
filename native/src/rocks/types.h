// Loose stone and ice as data. What a rock takes up (`Rock`) is settled before any look is asked for.
#pragma once
#include "../look/index.h"
#include "../mesh/types.h"

namespace env {

struct RockForm {
  Str id, label, says;
  /** `rocks` or `stones`. */
  Str layer;
  /** Metres: across, high, deep, at scale 1, each a range over its variants. */
  std::array<V2, 3> size{};
  /** How far it is sunk in the ground, beside its height. */
  double sunk = 0;
  /** Of ice, or of snow, whatever the rock of the place is. */
  Opt<Str> of;
  /** Floats on water rather than lying on ground: y = 0 is then the line of the water. */
  Opt<bool> floats;
  /** Shaped as another form is, in sizes of its own. */
  Opt<Str> like;
};
FIELDS(RockForm, id, label, says, layer, size, sunk, of, floats, like)
struct Rock {
  struct Top { Ring outline; double y = 0; };
  Str form;
  int variant = 0;
  /** The box it takes up over the ground: across, high, deep. */
  P3 size{};
  /** What stops a body, in its own frame at scale 1: an arch is two legs and a slab over them, and is gone under. */
  List<Solid> solids;
  /** Level enough to stand on: each an outline in plan and how high it is. */
  List<Top> tops;
};
FIELDS(Rock::Top, outline, y)
FIELDS(Rock, form, variant, size, solids, tops)
/** `ore`: what it bears, an id of `ORES`. */
struct RockOptions { Look look; int lod = 0; Opt<Str> ore = {}; };
inline constexpr int ROCK_VARIANTS = 6, ROCK_VARIANTS_AT[3] = {6, 3, 1};

}  // namespace env
