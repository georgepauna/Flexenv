// Colours as three numbers, 0 to 255, in sRGB: what a painter mixes by eye. Light is added up in linear numbers alone, and only where
// means are taken, since that is how a graphics card shrinks a picture.
#pragma once
#include "../geom.h"
#include "../maths.h"
#include "ids.h"

namespace env::surface {

using Rgb = P3;
Rgb rgb(std::string_view hex);
constexpr Rgb mix(const Rgb& a, const Rgb& b, double t) { return {a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t}; }
/** Lighter or darker by `k` times, and warmer (above 0) or cooler. */
constexpr Rgb lit(const Rgb& c, double k, double warm = 0) { return {c[0] * k * (1 + warm), c[1] * k * (1 + warm * 0.15), c[2] * k * (1 - warm)}; }
constexpr double luma(const Rgb& c) { return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; }

/** What each of the 256 steps of sRGB is in light, 0 to 1. */
const std::array<double, 256>& LIGHT();
/** And back: light 0 to 1 as a number 0 to 255. */
inline double shown(double v) { return (v <= 0.0031308 ? max(0, v) * 12.92 : 1.055 * pow(min(1, v), 1 / 2.4) - 0.055) * 255; }

/** The colour that every picture of a surface comes to when it is shrunk to one point: `SurfaceInfo.color`, as numbers. */
Rgb meanOf(std::string_view id);
/** Seven tones of a surface from shade to light as a painter lays them out: the shades cooler, the lights warmer. */
std::array<Rgb, 7> tonesOf(std::string_view id);
struct Palette { Str light, mid, dark; };
FIELDS(Palette, light, mid, dark)
/** A surface's light, middle and dark, as sRGB hex: for what draws it with no picture. */
Palette palette(std::string_view id);

}  // namespace env::surface
