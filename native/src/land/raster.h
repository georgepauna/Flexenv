// Rasters: reading between the points of one, and the few things done to a whole one.
#pragma once
#include "../maths.h"
#include "../rng.h"

namespace env::land {

namespace reading {
/** Four times how far a surface may swing over its points, metres. */
inline constexpr double SWING = 2.4;
// (the greater and the lesser as the processor has them, with no question which nought it is or whether it is a number)
inline double over(double a, double b) { return a > b ? a : b; }
inline double under(double a, double b) { return a < b ? a : b; }
/** Which square of a raster a place lies in, along one side of `n` points. */
inline int square(double u, int n) { return !(u > 0) ? 0 : u >= n - 2 ? n - 2 : static_cast<int>(u); }
template <class T> double straight(const T* f, int nx, int nz, double u, double v) {
  const int i = square(u, nx), j = square(v, nz), k = j * nx + i;
  const double s = clamp(u - i), t = clamp(v - j);
  const double a = f[k] + (f[k + 1] - f[k]) * s, b = f[k + nx] + (f[k + nx + 1] - f[k + nx]) * s;
  return a + (b - a) * t;
}
}  // namespace reading

/**
 * A raster read as a smooth surface through its points (Catmull-Rom), at a place given in points. Outside it, the edge goes on.
 * Between two points it goes no more than some decimetres over the higher or under the lower: beside a wall it would swing by a
 * tenth of the wall's height, and every table of rock would have a rim of teeth. (Asked for by the million: written out, and
 * held by the lesser and the greater, as a branch taken now and then costs more than all the rest.)
 */
inline double cubic(const F32* f, int nx, int nz, double u, double v) {
  using reading::over, reading::under;
  const int i = reading::square(u, nx), j = reading::square(v, nz);
  const double s = clamp(u - i), t = clamp(v - j);
  const double s2 = s * s, s3 = s2 * s, t2 = t * t, t3 = t2 * t;
  const double a0 = -0.5 * s3 + s2 - 0.5 * s, a1 = 1.5 * s3 - 2.5 * s2 + 1, a2 = -1.5 * s3 + 2 * s2 + 0.5 * s, a3 = 0.5 * s3 - 0.5 * s2;
  const int b = j * nx + i, l = i > 0 ? 1 : 0, r = i + 2 < nx ? 2 : 1, a = j > 0 ? b - nx : b, c = b + nx, d = j + 2 < nz ? c + nx : c;
  const double b1 = f[b], b2 = f[b + 1], c1 = f[c], c2 = f[c + 1], p = reading::SWING * (s - s2), q = reading::SWING * (t - t2);
  const double B = over(under(b1, b2) - p, under(over(b1, b2) + p, f[b - l] * a0 + b1 * a1 + b2 * a2 + f[b + r] * a3)), C = over(under(c1, c2) - p, under(over(c1, c2) + p, f[c - l] * a0 + c1 * a1 + c2 * a2 + f[c + r] * a3));
  const double A = f[a - l] * a0 + f[a] * a1 + f[a + 1] * a2 + f[a + r] * a3, D = f[d - l] * a0 + f[d] * a1 + f[d + 1] * a2 + f[d + r] * a3;
  return over(under(B, C) - q, under(over(B, C) + q, A * (-0.5 * t3 + t2 - 0.5 * t) + B * (1.5 * t3 - 2.5 * t2 + 1) + C * (-1.5 * t3 + 2 * t2 + 0.5 * t) + D * (0.5 * t3 - 0.5 * t2)));
}
inline double cubic(const Floats& f, int nx, int nz, double u, double v) { return cubic(f.data(), nx, nz, u, v); }
/** The same read straight between its four nearest points. */
inline double linear(const Floats& f, int nx, int nz, double u, double v) { return reading::straight(f.data(), nx, nz, u, v); }
/** The same of a raster of bytes. */
inline double linear8(const Bytes& f, int nx, int nz, double u, double v) { return reading::straight(f.data(), nx, nz, u, v); }

/** Each point the mean of those within `r` points, both ways, `times` over: three is near enough a bell. */
Floats blur(const Floats& f, int nx, int nz, int r, int times = 2);
/** Rolling noise over a whole raster, about -1 to 1: the first swells `long_` metres from one to the next, each octave half as long and `gain` as strong, none finer than the raster can hold. Far cheaper than asking a noise for every point. */
Floats grain(uint32_t seed, int nx, int nz, double cell, double long_, double gain);
template <class Raster> Floats grain(uint32_t seed, const Raster& of, double long_, double gain) { return grain(seed, of.nx, of.nz, of.cell, long_, gain); }

}  // namespace env::land
