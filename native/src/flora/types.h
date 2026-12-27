// A plant as data: what it is, where it will grow, and the numbers its grower makes it from. What it takes up (`Plant`) is settled before any
// look is asked for, so a tree is as thick and as tall in a cartoon as it is in the real.
#pragma once
#include "../look/index.h"
#include "../mesh/types.h"

namespace env {

struct Species {
  Str id, label, says;
  /** Tags of the shared vocabulary, where it is of one age, culture or genre alone (a giant horsetail is `prehistoric`); none where it is of any. */
  List<Str> tags;
  /** `trees`, `under`, `small` or `grass`. */
  Str layer;
  /** Which grower makes it. */
  Str form;
  /** Metres tall, grown. */
  V2 height{};
  /** How wide its crown is and how thick its trunk at the foot, each beside its height (across, not out). */
  double spread = 0, girth = 0;
  /** How far up the crown begins, beside its height. */
  double clear = 0;
  /** Mean temperature of the year it lives in, °C, and rain, 0 to 1; how damp it wants the ground, 0 to 1. */
  V2 warmth{}, rain{}, damp{};
  /** The steepest ground it stands on, degrees. */
  double steep = 0;
  /** Grows under water: how deep, metres from least to greatest. Left out, on dry land only. */
  Opt<V2> under;
  Str bark;
  /** Leaf colours, spring to winter; in a season it stands bare in there is none. */
  std::array<Opt<Str>, 4> leaves;
  /** The picture on its leaf cards: a name of `LEAF_SHAPES`. */
  Str leaf;
  /** Numbers of its grower's own. */
  Named<double> p;
};
FIELDS(Species, id, label, says, tags, layer, form, height, spread, girth, clear, warmth, rain, damp, steep, under, bark, leaves, leaf, p)
/** What one plant takes up, at scale 1, standing at the origin. */
struct Plant {
  Str species;
  int variant = 0;
  double height = 0;
  /** Radius of the trunk as it is drawn between a man's ankles and his head, in the mean of all looks. */
  double trunk = 0;
  /** Radius of the crown, and how far up it begins. */
  double crown = 0, clear = 0;
  /** What stops a body, in its own frame at scale 1: none for a fern, a post for an oak, a row of low boxes for a log that lies. */
  List<Solid> solids;
};
FIELDS(Plant, species, variant, height, trunk, crown, clear, solids)
struct PlantOptions {
  Look look;
  /** 0 as near as one stands to it, 1 across a clearing, 2 across a valley. Farther than that a renderer shows a picture of level 2. From level 1 up it is one part: bark and leaves on one paint. */
  int lod = 0;
  /** The shape that throws its shadow: a crown one can look into from below is closed for the sun. */
  bool shade = false;
};
/** What makes the plants of a form: their size and what stops a body, before any look; and their shape in one. A plant always has its leaves on: what season it is, is a matter of paint (`Paint.turns`) and of `Now.lying.year`. */
struct Grower {
  Fn<Plant(const Species&, int variant)> plant;
  Fn<Mesh(const Species&, int variant, const PlantOptions&)> mesh;
};
/** How many different plants there are of each species, and how many of them are told apart at each level: far off, two oaks are one oak turned. */
inline constexpr int VARIANTS = 5, VARIANTS_AT[3] = {5, 3, 1};
/** Which of a species' trees grew in a wood, narrow under a high crown (`close` in the numbers of its grower), and which had the light to themselves: one of the three that are told apart across a clearing, so that none changes its shape as one walks up to it. */
constexpr bool grewClose(int variant) { return variant % VARIANTS_AT[1] == 1; }
/** Which of a tree's kinds a whole number picks (0 and up): one that grew in a wood, or one that stood alone. */
int treeVariant(uint32_t n, bool close);

}  // namespace env
