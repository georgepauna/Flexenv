// Leaves, as a look would have them, on the tree that `grow.cpp` grew: sprays on cards, clumps of painted leaves, round
// masses or cut ones. Whatever they are made of they fill the same lumps of the same crown.
#pragma once
#include "../../look/index.h"
#include "../../surface/index.h"
#include "grow.h"
#include "wood.h"

namespace env::flora::trees {

/**
 * Where every leaf picture that stands on a stalk is white and has no hole. What is all of one colour (a trunk far off, the
 * dim heart of a crown) is put on the leaves' own paint with every corner at this one place, and is one draw with them.
 */
inline constexpr V2 STALK{surface::PLAIN[0], surface::PLAIN[1]};

// ---- cards -----------------------------------------------------------------------------------------------
/** Sprays over the whole crown, so many of them: the fewer the larger, so the crown stays as full. Those of one site start from its twig and spread from there, as the end of a bough does. */
void sprays(const Tree& t, Sink& to, int many, const Look& look, double most = 1);
/** What shows between the leaves, and is all there is in winter: fine twigs, on cards. */
void brush(const Tree& t, Sink& to, int many);
/** A tree in tiers with fewer cards than it has twigs: shingles laid round the trunk in rings, each ring over the top of the one below. */
void shingles(const Tree& t, Sink& to, int many, double paint);
/** A tree in tiers across a clearing: each bough a pair of long cards, one falling to either side of it as a roof does, so that the shelves it stands in are still there. With fewer cards than boughs some are left out, and the others are the broader for it. */
void roofs(const Tree& t, Sink& to, int many, const Look& look);

// ---- masses ----------------------------------------------------------------------------------------------
/** The lumps of a crown gathered into fewer and larger ones that take up the same room; none flatter than `least` beside its width. */
List<Lobe> masses(const Tree& t, int many, double least = 0);
/** Lumps drawn as solids have no twigs to bridge the sky between them: one that touches no other below it or beside it reaches out until it does (`near`: how much of the way between two their skins may cover, 1 is just touching). */
List<Lobe> joined(const List<Lobe>& lumps, double near);
struct Lump {
  /** How uneven it is, and how full its underside. */
  double rough = 0, under = 0, grow = 0;
  Call<P3(const P3& way, const P3& at)> tint;
  uint32_t seed = 0;
};
/** A lump as a ball drawn out of shape. */
void lump(const Tree& t, Sink& to, const Lobe& l, int cuts, const Lump& o);
struct Hull {
  /** How often the ball it is made of is cut, how uneven it is besides, and how many leaves stand off it and how long they are, metres. */
  int cuts = 0;
  double rough = 0;
  int leaves = 0;
  double leaf = 0;
  /** How much of the way from its lowest leaves to the ground it goes down before its stem. */
  double hangs = 0;
  /** How far its underside arches up over the trunk, as a share of its height. */
  double roof = 0;
  Call<P3(const P3& way, const P3& at)> tint;
};
/** One closed and crumpled skin over all the lumps of a crown: as far out from its middle every way as the last of them goes. A few leaves stand off it, so that its outline is not that of a stone. */
void hull(const Tree& t, Sink& to, const List<Lobe>& lumps, const Hull& o);
/** A column as lumps one over another, each near as wide as the crown is there: the twig of a cypress fills more of its card than the round. */
List<Lobe> beads(const Tree& t, int many);
/** What hangs from a weeping crown, as so many long drops round it. */
List<Lobe> drapes(const Tree& t, int many);
struct Skirted {
  int sides = 0;
  double grow = 0, wave = 0;
  Call<P3(double h, int i)> tint;
  int many = 0;
  double droop = 0;
  bool plain = false;
  double star = 0;
};
/** Skirts of a tree in tiers: from under the hem out over it and up to the peak. */
void skirts(const Tree& t, Sink& to, const Skirted& o);
struct Flame {
  int sides = 0, rings = 0;
  double grow = 0, rough = 0;
  Call<P3(double h, const P3& out)> tint;
};
/** A crown as one tall shape: a flame, a column. */
void flame(const Tree& t, Sink& to, const Flame& o);
struct Dabs { double paint = 0, fill = 0, most = 0, inset = 0.86, loose = 0.5; };
/** Cards of larger leaves over the skins of lumps, facing out of them: a brush's dabs. */
void dabs(const Tree& t, Sink& to, const List<Lobe>& lumps, int many, const Dabs& o);
struct Puffs {
  double paint = 0, dim = 0;
  /** The way the twigs of a lump go, where it is not out of the crown. */
  Call<P3(const Lobe& l)> way;
};
/**
 * A crown from afar: each lump of it some large cards that cross in its middle, most of them along the way it stands out of the crown. From wherever one looks one of them faces the eye, and they are as large as the lump
 * with the leaves on it: the crown keeps its outline and its clefts.
 */
void puffs(const Tree& t, Sink& to, const List<Lobe>& lumps, int many, const Puffs& o);

}  // namespace env::flora::trees
