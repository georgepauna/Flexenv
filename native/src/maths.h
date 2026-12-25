// Arithmetic that is the same everywhere (src/maths.ts says why): made of + - * / and the square root alone. Whatever decides
// the land uses these and never the compiler's own.
#pragma once
#include "base.h"

namespace env {

inline constexpr double PI = 3.141592653589793, TAU = 6.283185307179586;

/** Whole numbers give a whole one, anything else a double. */
template <Num V, Num L, Num H> constexpr auto clamp(V v, L lo, H hi) {
  if constexpr (Whole<V> && Whole<L> && Whole<H>) { const int64_t a = v, b = lo, c = hi; return static_cast<int>(a < b ? b : a > c ? c : a); }
  else { const double a = v, b = lo, c = hi; return a < b ? b : a > c ? c : a; }
}
constexpr double clamp(double v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
constexpr double lerp(double a, double b, double t) { return a + (b - a) * t; }
/** 0 at `a`, 1 at `b`, level at both ends; `a` may be greater than `b`. */
constexpr double smooth(double a, double b, double v) { const double t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }
/** The same with the bend level too at both ends, for ground whose shading must show no line. */
constexpr double smoother(double a, double b, double v) { const double t = clamp((v - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); }
/** The lesser of two, rounded over `k` where they meet; `-smin(-a, -b, k)` is the greater. */
constexpr double smin(double a, double b, double k) {
  if (k <= 0) return a < b ? a : b;
  const double h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
}
constexpr double smax(double a, double b, double k) { return -smin(-a, -b, k); }
/** The length of a vector. */
inline double len(double x, double y, double z = 0) { return std::sqrt(x * x + y * y + z * z); }

double sin(double x);
double cos(double x);
inline double tan(double x) { return sin(x) / cos(x); }
double exp(double x);
double log(double x);
/** `x` to the power `y`, for `x` of 0 or more. */
double pow(double x, double y);
double atan(double x);
double atan2(double y, double x);
inline double asin(double x) { return atan2(x, std::sqrt(max(0.0, 1 - x * x))); }
inline double acos(double x) { return PI / 2 - asin(x); }

}  // namespace env
