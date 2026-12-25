// A skin made ready to draw: which way each corner faces (round over what is worn, parted at a broken edge), where it lies
// in metres along its greatest axis, and how light it is: dark in a crack, under a ledge and at the foot, light on an edge.
#pragma once
#include "../mesh/types.h"
#include "skin.h"

namespace env::rocks {

struct Dressing {
  struct Smooth { const Field& d; double by, share; };
  /** Two faces that turn from one another by more than this keep an edge between them: its cosine. */
  double crease = 0;
  bool facet = false;
  /** How much each corner faces as the shape does about it, over `by` metres, and not as its own few triangles do: what a drawn look needs, whose light falls in steps. */
  Opt<Smooth> smooth;
  /** The tint at a place on the skin, with the way it faces there. */
  Call<P3(double x, double y, double z, double nx, double ny, double nz)> tint;
};
Buffers dressed(const Skin& s, const Dressing& o);

}  // namespace env::rocks
