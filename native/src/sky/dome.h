// The colour of clear air in any direction: sunlight scattered once on its way to the eye, added up along the ray, and what
// is scattered again and again as an even glow by the height of the sun. The core asks it for the few colours an engine's
// lamps want, a shader for every part of the sky; both are made from the numbers below, so land fades into the sky it meets.
// Kilometres in here. Within a few hundredths of a full reckoning (Hillaire's) by day, and near it down to the end of dusk.
#pragma once
#include "types.h"

namespace env::sky {

/** What a kilometre of air at the sea scatters of red, green and blue. */
inline constexpr P3 RAY{0.005802, 0.013558, 0.0331};
/** What comes through to a place `h` km up of a light that stands `c` (a sine) over the horizon there. */
P3 through(const Sky& sky, double c, double h = 0);
/** What the air sends from `way` as a meter would find it. */
P3 scattered(const Sky& sky, const P3& way);
/** The clear sky towards `way`, a unit vector at the horizon or over it, told as light is in `Daylight`. */
P3 skyAt(const Sky& sky, const P3& way);
/** A light with its colour kept and its brightest part drawn under `most`, gently from six tenths of it. */
P3 capped(const P3& c, double most);
/** How bright a sky as a meter finds it is told to be, before the eye opens: what another world's colours are measured by. */
double lifted(double bright);
/**
 * The same for a shader. `airAlong` goes along a ray for one light (a vertex of a dome is often enough: what it gives is smooth),
 * `airPhase` makes of its parts what is seen towards `way`, and `skyTold` what `skyAt` tells of the sum. The uniforms are the fields of `Sky`:
 * `uSkyRay uSkyMie uSkyLost`, `uSkyMore` (ozone, gain, how low the sun is, 1 for another world's own colours), `uSkyMost uSkyNight uSkyEdge`, `uOwnDay uOwnEdge uOwnDusk`.
 */
const Str& SKY_GLSL();

}  // namespace env::sky
