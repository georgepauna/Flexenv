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

/** How far clouds have gone, metres along x and z, and how much air had gone by then. They go with the air, and as the wind turns they turn from where they are. */
struct Drift { V2 at{}; double gone = 0; };
Drift drifted(const Drift& d, const Now& n);
/** The clouds of a moment for a shader: how far they have gone, in maps (a hundred of them on, at all the scales the map is looked at, things are where they were); the number on the map over which there is cloud, how far the sky is shut, how thick and dark it is, and how much of the sun's light the shade of one takes. */
struct CloudsTold { V2 drift{}; std::array<double, 4> cloud{}; };
CloudsTold cloudsTold(const Model& model, const Now& n, const Drift& d);
/** What of a moment makes a painted sky another, and whether it has changed by enough to be seen. */
List<double> skyMood(const Now& n);
bool sameMood(const List<double>& a, const List<double>& b);
/** The one or two lights that shine through the air, as the shader of the sky takes them: always two, the second dark where there is one. */
struct SkyLights { std::array<P3, 2> to{}, light{}; };
SkyLights skyLights(const Now& n);

}  // namespace env::paint
