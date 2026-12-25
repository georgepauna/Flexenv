// Wood: arithmetic of points, bark laid round a line, and colours told beside a paint's own. Used by whatever has a stem.
#pragma once
#include "../../mesh/build.h"

namespace env::flora::trees {

using mesh::cross, mesh::Sink, mesh::unit;

inline P3 plus(const P3& a, const P3& b, double k = 1) { return {a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k}; }
inline P3 less(const P3& a, const P3& b) { return {a[0] - b[0], a[1] - b[1], a[2] - b[2]}; }
inline P3 times(const P3& a, double k) { return {a[0] * k, a[1] * k, a[2] * k}; }
inline double dot(const P3& a, const P3& b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
inline P3 mixed(const P3& a, const P3& b, double t) { return {a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t}; }
inline double long_(const P3& a) { return sqrt(dot(a, a)); }
/** What of `a` is square to `n`, made one long: `a` turned as little as may be. */
P3 square(const P3& a, const P3& n);
/** A direction turned about an axis (both one long). */
P3 swung(const P3& a, const P3& axis, double by);

/** An sRGB colour as light. */
P3 linearOf(std::string_view colour);
Str hexOf(double n);
/** The tint that makes a paint of one colour look like another. */
P3 tintTo(std::string_view paint, std::string_view wanted);
/** A colour part of the way from one to another. */
Str between(std::string_view a, std::string_view b, double t);
/** A colour with so many times its red, green and blue, as light. */
Str tinted(std::string_view colour, const P3& by);

struct Bark {
  int sides = 0;
  /** How far out the bark stands beside the radius there: at an angle round the stem (0 to TAU) and a point of the line. */
  Call<double(double angle, int i)> shape;
  Call<P3(int i, const P3& out, double angle)> tint;
  Call<P3(int i)> moves;
  /** Metres its picture covers: the bark then goes round a whole number of times, and shows no seam. 0: it goes round as it comes. */
  double metres = 0;
  /** So many rings at its foot lie level, however the line leans: what is as wide as a root flare would else dip under the ground on one side. */
  int level = 0;
  /** The end is closed: by a splintered stump of this many metres; 0 is a flat cut. */
  Opt<double> broken;
};
/** Bark round a line, of any cross-section: roots that flare, ridges, buttresses. Its light follows the shape. */
void pipe(Sink& to, const List<P3>& line, const List<double>& radii, const Bark& o);
struct Hoop { P3 at{}; double wide = 0; };
struct Turned {
  int sides = 0;
  /** What a ring's width is multiplied by at an angle, and how much it is lifted there, metres. */
  Call<V2(double angle, int i)> shape;
  Call<P3(int i, const P3& out)> tint;
  Call<P3(int i)> moves;
};
/** A shape as from a lathe about an upright line: rings from the lowest within to the peak, which may turn back under themselves. */
void lathe(Sink& to, const List<Hoop>& rings, const Turned& o);
struct Skinned {
  Call<P3(const P3& p, const P3& out)> tint;
  Opt<P3> moves;
};
/** A skin over rows of points, each row as long as the last, its light that of its shape: a buttress, a slab of root. The front is the side away from the middles of the rows. */
void skin(Sink& to, const List<List<P3>>& rows, const Skinned& o);
/** Puts what one sink holds into another whose paint has a picture on it: every corner at one place of the picture (where it has one of its own, if none is said), tinted besides. */
void pour(const Sink& from, Sink& into, const Opt<V2>& at, const P3& tint = {1, 1, 1});

}  // namespace env::flora::trees
