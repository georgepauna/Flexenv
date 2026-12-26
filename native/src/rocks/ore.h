// What a rock bears. Which one bears what goes by its place alone and has a stream of its own, so that nothing stands otherwise for it. How
// it shows: veins and bands are cut into the skin along their edges, so that they are as plain on a rock of fifty triangles as on one of
// five thousand; the stone about them is stained; flints stand out of it in rows.
#pragma once
#include "../mesh/types.h"
#include "../model.h"
#include "skin.h"

namespace env {

struct Ore {
  Str id, label, says;
  /** The stones it is found in, each with how much of it there is beside what else that stone bears. */
  Shares in;
  Str color, varies, kind;
  /** The surface it has, if not that of the stone it lies in. */
  Opt<Str> surface;
  /** What its veins are filled with where they are not ore. */
  Opt<Str> vein;
  /** What the stone about it turns to. */
  Opt<Str> stain;
};
FIELDS(Ore, id, label, says, in, color, varies, kind, surface, vein, stain)

}  // namespace env
namespace env::rocks {

/** All a rock can bear. `Strewn.ore` counts from 1 in this order: what is added goes last. */
const List<Ore>& ORES();
bool bears(std::string_view form);
/** What a rock of the rules bears, by its plot and its number in it (`h`: `hash(seed, "ore")`): 0 for nothing, else one more than its place in `ORES`. */
int oreAt(uint32_t h, int px, int pz, int number, const Str& stone);
const Ore& oreOf(const Str& id);

/** A sheet through a rock: which way it faces, how far out it lies, half how thick it is, and how far it swells, beside metres. */
struct Sheet {
  P3 n{};
  double d = 0, half = 0, wave = 0, salt = 0;
};
/** How an ore lies in one rock, in the rock's own metres. */
struct Lode {
  const Ore& ore;
  List<Sheet> sheets;
  /** Metres across it, as wide as it is deep, near enough. */
  double big;
  uint32_t seed;
};
Lode lodeOf(const Str& id, const Str& form, int variant, const P3& size);
/** How much of its stain the stone has at a place, 0 to 1. */
double stainAt(const Lode& l, double x, double y, double z);

/** What each triangle of a rock is of. */
inline constexpr uint8_t STONE = 0, ORE = 1, VEIN = 2;
struct Laced {
  Skin skin;
  Bytes of;
};
/**
 * The skin with the edges of its veins cut into it, and its lumps put on. `round`: how round a lump may be: 0 has eight sides, 1 twenty;
 * `few`: of a rock of few triangles, which is to have no more of them than its ore needs to be seen.
 */
Laced laced(const Lode& l, const Skin& s, int round, bool few);
struct Parted { Named<Buffers> parts; Named<Paint> paints; };
/**
 * A rock's buffers parted by what each triangle is of, the stone stained: in a look of flat faces each triangle as a whole. A tint only
 * ever darkens, so stained stone has for its paint the brighter of stone and stain, red, green and blue each by itself.
 */
Parted parted(const Buffers& b, const Bytes& of, const Lode& l, const Paint& on, bool facet);

}  // namespace env::rocks
