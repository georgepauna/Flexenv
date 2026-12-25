// Colours as light: a paint's hex as linear red, green and blue, made with exact arithmetic so that every machine tells the same.
#pragma once
#include "../geom.h"

namespace env::sky {

/** The light a hex colour stands for, each part 0 to 1. */
const P3& lightOf(std::string_view hex);
/** A hex colour between two, by their roots, which is near enough to how an eye goes from one to the other. */
Str mixHex(std::string_view a, std::string_view b, double t);
/** How bright a light looks. */
template <class C> double lumen(const C& c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
inline P3 mix(const P3& a, const P3& b, double t) { return {lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)}; }
inline P3 times(const P3& a, double k) { return {a[0] * k, a[1] * k, a[2] * k}; }
inline P3 both(const P3& a, const P3& b) { return {a[0] * b[0], a[1] * b[1], a[2] * b[2]}; }
inline P3 plus(const P3& a, const P3& b, double k = 1) { return {a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k}; }

}  // namespace env::sky
