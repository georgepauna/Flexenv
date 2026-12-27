// The wood of a grown tree as a look and a level would have it: the trunk with its foot, ridges, buttresses and hollow;
// limbs, down to the twigs or only the few that carry the masses; what props it.
#pragma once
#include "../../look/index.h"
#include "grow.h"
#include "wood.h"

namespace env::flora::trees {

/** How high a foot reaches, metres: where flare and buttresses end. */
double footOf(const Frame& t);
/** How far out a stem of a tree stands at a height, from its own middle: so many ways round (each `rotation.y` of +X), as it is drawn in a look midway between the finest and the fattest. */
List<double> girthOf(const Frame& f, int stem, double y, int ways);
struct Wall { double way = 0, far = 0, high = 0, thick = 0; };
/** What stands out from the foot of a trunk high enough to stop a leg: how far along each way it goes there, how high it is and how thick. */
List<Wall> wallsOf(const Frame& f);
struct Stilt {
  double up = 0, thick = 0;
  /** Which way it leaves the trunk and which way it comes down, how far out, and where the trunk is at its top. */
  double a = 0, b = 0, far = 0;
  P3 from{};
  P3 at(double s) const;
};
/** An arch of a stilted tree: how thick, and where it is at so much of the way from the trunk to the mud. */
Stilt stiltOf(const Frame& f, int i);
/** How deep a root that hangs from a limb goes, metres: so far out from the trunk the ground of the steepest slope it stands on lies that much lower. */
double propDeep(const Frame& t, double x, double z);
struct Wood {
  /** No more triangles than this (about): the thinnest limbs are left out. */
  double most = 0;
  /** Masses that hide what is in them: a limb is not followed far into one, or, if the leaves will fall, no farther than out of the last. */
  const List<Lobe>* within = nullptr;
  bool falls = false;
  /** How much of its length a limb has, 0 to 1. */
  double reach = 1;
  /** Limbs drawn, thickest first; how many sides the thickest has; how much line is spared, 0 none. */
  int limbs = 0, sides = 0;
  double least = 0, spare = 0;
  /** How much of the bark's roughness is in the shape. */
  double rough = 0;
  /** A limb begins on the line of its own as that is drawn, and not where it would run with nothing spared. */
  bool seated = false;
  /** Its crown is open below: from afar the trunk goes on up into it. */
  bool open = false;
};
void drawWood(const Tree& t, Sink& to, const Look& look, const Wood& o);
/** Fruit and berries through the crown. */
void drawFruit(const Tree& t, Sink& to, int many, double size, const List<Lobe>& bulks = {});

}  // namespace env::flora::trees
