// A line of points measured many times over: flat numbers and no allocation, where `alongLine` of geom.h makes an answer each
// time it is asked. What was found last stands in its fields.
#pragma once
#include "../geom.h"

namespace env::land {

class Line {
 public:
  int many = 0;
  /** Metres from its first point to each of its points. */
  Doubles gone;
  double long_ = 0;
  double far = 0, along = 0;
  int at = 0;
  double t = 0;
  /** Which side of the line the place was: 1 to the right of the way it goes seen from above, -1 to the left. */
  int side = 1;

  explicit Line(const Ring& points, bool closed = false);
  /** Finds the nearest place of the line and gives how far it is. */
  double near(double x, double z) {
    double best = INF, tt = 0;
    int found = 0;
    for (int i = 0; i < many; i++) {
      const Piece& a = pieces[i];
      const double px = x - a.x, pz = z - a.z;
      double s = (px * a.dx + pz * a.dz) * a.inv;
      s = s < 0 ? 0 : s > 1 ? 1 : s;
      const double qx = px - a.dx * s, qz = pz - a.dz * s, d = qx * qx + qz * qz;
      if (d < best) best = d, found = i, tt = s;
    }
    at = found, t = tt, along = gone[found] + (gone[found + 1] - gone[found]) * tt;
    const Piece& a = pieces[found];
    side = a.dx * (z - a.z) - a.dz * (x - a.x) >= 0 ? 1 : -1;
    return far = sqrt(best);
  }
  /** How far outside a closed line a place is; below 0 inside it. */
  double off(double x, double z) {
    const double d = near(x, z);
    return holds(x, z) ? -d : d;
  }
  bool holds(double x, double z) const {
    bool c = false;
    if (closed) for (const Piece& p : pieces) {
      const double a = p.z, b = a + p.dz;
      if ((a > z) != (b > z) && x < p.x + (p.dx * (z - a)) / p.dz) c = !c;
    }
    return c;
  }
  /** The place `s` metres along it. */
  V2 place(double s) const;

 private:
  struct Piece { double x, z, dx, dz, inv; };
  List<Piece> pieces;
  bool closed;
};

}  // namespace env::land
