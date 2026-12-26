// Plants and rocks as big flat triangles: what `flora` and `rocks` make for a look of shards, told by the triangle, and a shape of a few triangles for whoever is far off.
#pragma once
#include "../land/types.h"
#include "../mesh/types.h"
#include "../scatter/types.h"

namespace env::facet {

/** The least of a thing there is: level 3 is of some twenty triangles, whatever it is. */
inline constexpr int LEAST = 3;
struct ThingFacets {
  /** Three a vertex, metres from its foot; and the way from there to the middle of the triangle whose first corner it is. What follows but for `sway` is of that triangle too. */
  Floats at, mid;
  /** Three a vertex: how far wind moves its bough (255: `SWAYS` metres) and its leaf (255: a quarter of a metre), and when. */
  Bytes sway;
  /** Three a vertex, in 16 bits: the way it faces. */
  List<int16_t> normal;
  /** Four a vertex: a tint, 128 for as it is; and which of the paints. */
  Bytes tint;
  List<uint16_t> index;
  /** Twenty a paint: four times the colour of a season, spring first, and how much of it is there then; what it varies towards beside that; and what it is: 0 dull, 1 a leaf, which light comes through, 2 aglow, 3 ice or glass. */
  Doubles paints;
  /** How far it reaches from its upright, and how high it stands. */
  double wide = 0, high = 0;
};
FIELDS(ThingFacets, at, mid, sway, normal, tint, index, paints, wide, high)
/** Metres that 255 stands for in how far a bough is moved. */
inline constexpr double SWAYS = 2;
ThingFacets thingFacets(const Mesh& mesh);
/** The same thing from so far that it is all of one lump: its outline, as wide at two heights as it is there, and what it is of for the most part. */
ThingFacets farFacets(const Mesh& mesh, uint32_t seed);

/** What a plot's things are like beside their places, two a thing: how much of the sky is shut out over it by the trees round it (0 to 1); and of a rock how much moss it has. */
Floats aboutOf(const Land& land, const Strewn& s);

}  // namespace env::facet
