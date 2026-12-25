// What lies on the land for now: snow, ice, wet and puddles. The season and the weather say how much there is (`lyingOf`,
// once a frame); the rest say how much of it is at one place, for a foot, a wheel, or the shader that paints it.
#pragma once
#include "../land/types.h"
#include "../noise.h"
#include "types.h"

namespace env::sky {

Lying lyingOf(const Model& model, const State& s);

/** The edge of the snow: how many metres its bays are long, and how many each throws it up or down. And the hollows puddles stand in: how long, and their shares of the whole. */
inline constexpr double BAYS[3][2] = {{61, 55}, {17, 16}, {4.3, 5}}, HOLLOWS[2][2] = {{7, 0.65}, {2.3, 0.35}};
/** How level ground must be for water to stand on it (how much it faces up): none past four degrees, all it can hold under a degree and a half. On anything steeper a puddle would be a mirror hung askew. */
inline constexpr double LEVEL[2] = {0.9976, 0.9996};
struct Noises { Noise2 ragged, puddles; };
/** The two noises of a land that `BAYS` and `HOLLOWS` are lengths in: for whoever paints the same snow and the same puddles. */
const Noises& noisesOf(const Land& land);
/** Whether there is a roof over a place so high; `y` left out, on the ground. */
bool roofed(const Land& land, double x, double z, double y);
bool roofed(const Land& land, double x, double z);
/**
 * Metres of snow on dry ground, for whoever has its height `y` and how much it faces up (`up`, 1 level) already, as a mesh does:
 * a ragged line, thin on steep ground and none on a cliff, blown off crests and into hollows and the lee of the wind the
 * place mostly has. It asks nothing about water or roofs.
 */
double snowLies(const Land& land, double x, double z, double y, double up, const Lying& lying);
/** Metres of snow at a place just now: on the ground, or on ice that bears it; none on open water, under a roof or on a cliff. */
double snowAt(const Land& land, double x, double z, const Now& n);
/**
 * Metres of ice on the water at a place just now, 0 where there is none: still water first and from its shores inwards, a lake
 * high up before one by the sea, a river where it is slow, salt water only in long hard frost.
 */
double frozenAt(const Land& land, double x, double z, const Now& n);
/** How wet the ground is, 0 to 1: rain on it, water that stands in it, and the sea's edge as far as waves run up. */
double wetAt(const Land& land, double x, double z, const Now& n);
/** How much of a puddle there is at a place, 0 none to 1 its middle: on level ground after rain, more of it as `Lying.pools` rises. */
double puddleAt(const Land& land, double x, double z, const Now& n);

}  // namespace env::sky
