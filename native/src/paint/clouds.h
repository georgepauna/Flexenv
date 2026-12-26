// Where clouds are, as one picture that every renderer reads: what is drawn in the sky and the shade it throws on the land come out of the same map, so they stand together.
#pragma once
#include "../model.h"
#include "../sky/types.h"

namespace env::paint {

/** Points a side of the map, and metres it covers before it comes again. */
inline constexpr int CLOUDS = 256;
inline constexpr double CLOUD_TILE = 9000;
/** Gradient noise over the unit square, `p` cells across and `r` down, that comes round at its edges. */
class Billows {
  Bytes ways;
  int p, r;

 public:
  Billows(double seed, int p, int r);
  Billows(double seed, int p) : Billows(seed, p, p) {}
  double operator()(double x, double y) const;
};
/** Round heads side by side in a square that comes round, `p` to a side: 1 in the middle of each, 0 between them. */
class Heads {
  Floats at;
  int p;

 public:
  Heads(double seed, int p);
  double operator()(double x, double y) const;
};
/** Spread evenly: over a number lies as much of a picture as that number says. */
Floats evened(const Floats& f);
/** The map, four numbers a point, and its first as numbers from 0 to 1. Red: where clouds are. Green: small heads. Blue: high fibres. Alpha: broad ripples. */
struct CloudPicture { Bytes data; Floats mass; };
CloudPicture cloudPicture();

/** Points along each side of the block of heads, and of the picture of high clouds. */
inline constexpr int CLOUD_BLOCK = 64, HIGH_CLOUDS = 384;
/** Heads in space, two numbers a point: large ones with small ones on them, and finer ones to wear edges with. */
Bytes cloudBlock();
/**
 * The high clouds, as thin as pictures, two numbers a point. The first: ice that falls out of small heads and is drawn out by winds that turn, so that no two of its fibres
 * run the same way for long. The second: fleece, small round clouds side by side in rows that bend.
 */
Bytes highPicture();
/** The clouds of a moment for a shader: how far they have gone, in maps (a hundred of them on, at all the scales the map is looked at, things are where they were); the number on the map over which there is cloud, how far the sky is shut, how thick and dark it is, and how much of the sun's light the shade of one takes. */
struct CloudsTold { V2 drift{}; std::array<double, 4> cloud{}; };
FIELDS(CloudsTold, drift, cloud)
CloudsTold cloudsTold(const Model& model, const Now& n);
/** What of a moment makes a painted sky another, and whether it has changed by enough to be seen. */
List<double> skyMood(const Now& n);
/** What makes the picture of clouds another: the way to the light (where there is any: from the sun it goes over to the moon while neither gives light), and how much cloud there is and of what light, as bright as it is shown; and whether any of it is other by more than a share. */
List<double> cloudMood(const Now& n);
bool moodsApart(const List<double>& a, const List<double>& b, double by);
bool sameMood(const List<double>& a, const List<double>& b);
/** The one or two lights that shine through the air, as the shader of the sky takes them: always two, the second dark where there is one. */
struct SkyLights { std::array<P3, 2> to{}, light{}; };
SkyLights skyLights(const Now& n);

}  // namespace env::paint
