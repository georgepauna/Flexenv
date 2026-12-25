// The waves: twenty trains, each a plain sine that runs at the speed deep water gives its length. Which trains there are is the
// model's; how high each stands follows the wind, as a sea does that has had some ninety kilometres to grow in, so its long
// waves only rise when it blows hard. Boats, swimmers and shaders all add up the same sum.
#pragma once
#include "../land/types.h"
#include "types.h"

namespace env::sky {

/** How many trains, and after how many seconds they all stand as they began. */
inline constexpr int TRAINS = 20;
inline constexpr double WAVE_LOOP = 600;
/** From crest to trough of the greatest third of the waves on open sea, metres, in a wind of so many m/s: 1.5 at 10, 5 at 20. */
double waveHeight(double speed);
/** The sea in a wind: which trains there are comes from the model, how high they are from the wind (of which only its speed is asked). */
Swell swellOf(const Model& model, const Wind& wind);
/** Seconds into the loop the waves are: what a shader is given for a clock. */
double waveTime(const Now& n);
/** How far open water stands over its level at a place and a time. `calm` 0 to 1 takes from it (a small lake, the shallows). */
double waveAt(const Now& n, double x, double z, double calm = 0);
/** The way the water's face looks there, a unit vector. */
P3 waveNormal(const Now& n, double x, double z, double calm = 0);
/** How far waves are damped where water is so deep and so wide open. */
double calmAt(double depth, double open = 1);
/** The same at a place of the land: the sea is open, a lake as wide as it is, rivers and pools only ripple, lava and tar hardly heave; 1 where there is none of it. */
double calmOver(const Land& land, double x, double z);
/** How far the water at a place stands over its level just now: 0 where there is none, or ice on it. */
double waveOver(const Land& land, double x, double z, const Now& n);
P3 waveNormalOver(const Land& land, double x, double z, const Now& n);
/** The trains as a shader takes them, four numbers each: radians a metre along x and along z, radians a second, and height. */
Floats waveTable(const Swell& s);
/**
 * The same sum for a shader: `waveAt(x, z, calm)` gives the height and its slope along x and z. `uWaves` is `waveTable`, `uWaveTime`
 * is `waveTime`. The trains stand longest first: far off, where the water's mesh is too coarse to bear them, a shader may stop at `uWaveCount`.
 */
const Str& WAVE_GLSL();

}  // namespace env::sky
