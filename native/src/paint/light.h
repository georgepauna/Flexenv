// Two things no lamp of an engine does, as plain numbers for every renderer: the shade of whole hills as far as one sees, and how the
// look and the moment set the light. Then what of the sky's light a thing takes for white.
#pragma once
#include "../land/types.h"
#include "../look/index.h"
#include "../sky/types.h"

namespace env::paint {

/** Points a side of the sweep of hills. */
inline constexpr int SWEEP = 256;
/** The light from the sky as things take it. (An eye, and a photograph's white, take some of the blue of what the sky lights for white: with all of it shade is slate and not shade.) */
P3 paled(const P3& above);

/** How high the land stands on a lattice of `SWEEP` a side, the place with as much again round it, for hills outside throw their shade in: metres between two points, and metres from side to side less one of those. */
struct Hills { Floats high; double wide = 0, long_ = 0; };
Hills hillsOf(const Land& land);
/** How far the light may go on before the hills are swept anew, as a share of the length of shadows: whether it has gone farther. (As the sun sinks shadows grow the faster: what counts is how far their ends have gone.) */
bool hasMoved(const P3& last, const P3& to);
/** Fills `out` with two numbers a point: how high the shade stands, metres over the sea, and over how many metres its edge is soft. `to` is the way to the light. */
void shadeOfHills(const Floats& h, int nx, int nz, double cell, const P3& to, Floats& out);

/** How a look takes light, by the names its shaders have for it. `shade`: 0 real, 1 soft, 2 in steps; how many; how soft their edge; hatching. `tint`: what shade is mixed with. `grade`: saturation, contrast, warmth, haze. */
struct LookTold { std::array<double, 4> shade{}; P3 tint{}; std::array<double, 4> grade{}; double poster = 0; P3 line{}; };
LookTold lookTold(const Look& l);
/** Of a look and a moment: how much shade is mixed with its tint, and how much lighter it is kept. `floor` is how low the land goes, or the sea. */
struct ShadeTold { double tinted = 0, fill = 0; };
ShadeTold shadeTold(const Look& l, const Now& n, double floor);
/** How much frost there is, and how strongly the sun of a moment takes it from what it shines on squarely: not at night, and little under a shut sky. */
V2 frostTold(const Now& n);

}  // namespace env::paint
