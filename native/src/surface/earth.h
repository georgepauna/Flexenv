// What lies underfoot, drawn as it is seen from above: grass blade by blade, leaves leaf by leaf, sand by its ripples. Every size is in
// metres. A picture for another manner is made from the same rules over a smaller square, so that there is less in it and that is larger.
#pragma once
#include "sheet.h"

namespace env::surface {

using Recipe = Fn<void(Sheet& s)>;
using Row = List<Rgb>;
inline Row row(std::initializer_list<const char*> hex) { return map(hex, [](const char* h) { return rgb(h); }); }
/** One of a row of colours, not quite. */
inline Rgb near(Rng& r, const Row& list, double by = 0.08) {
  const Rgb& c = list[static_cast<std::size_t>(r() * list.size())];
  const double k = 1 + (r() - 0.5) * 2 * by, warm = (r() - 0.5) * by;
  return lit(c, k, warm);
}

/** Leaves that have fallen: each drawn, with its rib and veins, one over another. */
struct Fallen {
  double every;
  V2 long_, wide;
  /** 0 pointed oval, 1 lobed as an oak's, 2 long and narrow. */
  List<int> forms;
  Row colors;
  int layers;
  /** How far the edges have curled up. */
  double curl = 0.35;
};
struct LeafLying { double long_, wide; int form; Rgb color; double lift, curl; };
void leaf(Sheet& s, double x, double y, Rng& r, const LeafLying& o);
void fallen(Sheet& s, const Fallen& o);

struct Sand { Row tones; double every, high, wander = 0.5, grain = 1; Row specks; double many = 1, soft = 0; };
/** Sand: grain, and the ripples wind or water left, steeper on the side away from it. */
void sand(Sheet& s, const Sand& o);

struct Stones { double great, small; Row colors, bed; bool worn = true; double flat = 0.7; Sheet::Packing pack; Opt<Rgb> vein; int layers = 1; double speck = 0.12; int sides = 6; };
/** Stones that lie packed, the great ones first and ever smaller ones between. */
void stones(Sheet& s, const Stones& o);

struct Cracks { double many, long_, wide, deep; Rgb color; double dark = 0.85; Opt<double> turn; double stray = 0.5, fork = 0.18; };
/** Cracks that wander: each a line of short pieces that forks. */
void cracks(Sheet& s, std::string_view name, const Cracks& o);

const Named<Recipe>& EARTH();

}  // namespace env::surface
