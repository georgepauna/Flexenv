// How the wild land goes underfoot, over the points of its raster: how high, how deep the water is, how far the nearest water or
// shore, and which of it hangs together. Nothing here knows what was built (`going.h` does), so that the fields can ask it as well.
#pragma once
#include "../land/types.h"

namespace env::game {

/** What was built over a point. */
inline constexpr int WAY = 1, BUILT = 2, BRIDGE = 3;
struct Going {
  int nx = 0, nz = 0;
  double cell = 0;
  /** Where point (0, 0) is. */
  double x0 = 0, z0 = 0;
  /** The height of the ground, works and ice and all; the bed, where there is water. */
  Floats high;
  /** How deep water is over a point, metres, 0 where it is dry. Fast water counts for deeper than it is, as it does to whoever wades it. */
  Floats deep;
  /** How wide the river is that runs over a point, metres; 0 where none does. A river is told on an unbroken row of points, however narrow. */
  Floats wide;
  /** Metres to the nearest water, or in it, below 0, to the nearest dry ground. */
  Floats shore;
  Bytes built;
};
/** No deeper water is waded, and a step into water shallower than this is none. */
inline constexpr double WADE = 0.9, DAMP = 0.05;

/** The points a line goes through, each beside the last and never cornerwise, so that nothing slips between two. */
template <class F> void along(const Going& g, const V2& a, const V2& b, F&& f) {
  const double u0 = (a[0] - g.x0) / g.cell + 0.5, v0 = (a[1] - g.z0) / g.cell + 0.5, u1 = (b[0] - g.x0) / g.cell + 0.5, v1 = (b[1] - g.z0) / g.cell + 0.5, du = u1 - u0, dv = v1 - v0;
  const int su = du < 0 ? -1 : 1, sv = dv < 0 ? -1 : 1;
  int i = static_cast<int>(floor(u0)), j = static_cast<int>(floor(v0));
  double tu = du != 0 ? ((du > 0 ? i + 1 : i) - u0) / du : INF, tv = dv != 0 ? ((dv > 0 ? j + 1 : j) - v0) / dv : INF, t = 0;
  for (int n = abs(static_cast<int>(floor(u1)) - i) + abs(static_cast<int>(floor(v1)) - j); n >= 0; n--) {
    if (i >= 0 && j >= 0 && i < g.nx && j < g.nz) f(j * g.nx + i, min(1.0, t));
    if (tu < tv) t = tu, tu += 1 / abs(du), i += su;
    else t = tv, tv += 1 / abs(dv), j += sv;
  }
}
/** Every point within `r` of a place, with how far off it is. */
template <class F> void stamp(const Going& g, double x, double z, double r, F&& f) {
  const int i0 = max(0, static_cast<int>(ceil((x - r - g.x0) / g.cell))), i1 = min(g.nx - 1, static_cast<int>(floor((x + r - g.x0) / g.cell)));
  for (int j = max(0, static_cast<int>(ceil((z - r - g.z0) / g.cell))); j <= min(g.nz - 1, static_cast<int>(floor((z + r - g.z0) / g.cell))); j++)
    for (int i = i0; i <= i1; i++) {
      const double d = len(g.x0 + i * g.cell - x, g.z0 + j * g.cell - z);
      if (d <= r) f(j * g.nx + i, d);
    }
}
/** Metres from each point to the nearest where `f` is 0, by steps along and across the raster: there, what was more than 0 gives way to them. */
void distances(Floats& f, int nx, int nz, double cell);
/** Below 0 from the shore out into the water, above it from the shore in. */
void shores(Going& g);
/** As deep as water feels: one stands in a slow stream to the waist and is taken off one's feet by a fast one at the knee. */
inline double felt(double deep, double speed) { return deep * max(1.0, 0.4 + 0.6 * speed); }
/** The land as it is without what was built. */
const Going& wildGoing(const Land& land);

// ---- what hangs together ----
/** A pass from one point to the next: how much it may rise in a metre, and how deep it may be there. */
struct Legs { double rise = 0, wade = 0; };
/** How steep it is where one would stand at a point, metres a metre: along x and along z by the gentler of the two sides, so that the foot and the brow of a cliff are the level ground they are. */
double stands(const Going& g, int k);
/** The passes between two points of the raster that a line stands across: of point `k` to the one east of it, south, south-east (`way` 0, 1, 2), or from the one east of it to the one south of it (3); `from` and `to` are the two, and `t` is how far along the line. */
void crossed(const Going& g, const V2& a, const V2& b, Call<void(int k, int way, int from, int to, double t)> f);
/** Fills `mark` with `as` from a point on, where it is 0, and gives how many points it came to. */
template <class M> int flood(const Going& g, int from, const Legs& l, std::vector<M>& mark, int as, Ints& list, const Bytes* bars = nullptr) {
  const int nx = g.nx, nz = g.nz;
  const Floats &high = g.high, &deep = g.deep;
  const double side = l.rise * g.cell, slant = side * 1.4142;
  int n = 1;
  list[0] = from, mark[from] = static_cast<M>(as);
  for (int c = 0; c < n; c++) {
    const int k = list[c], i = k % nx, j = k / nx;
    const double h = high[k];
    for (int b = j > 0 ? -1 : 0; b <= (j < nz - 1 ? 1 : 0); b++)
      for (int a = i > 0 ? -1 : 0; a <= (i < nx - 1 ? 1 : 0); a++) {
        const int q = k + b * nx + a;
        if (mark[q] || deep[q] > l.wade) continue;
        const double d = high[q] - h, most = a && b ? slant : side;
        if (d > most || d < -most) continue;
        if (bars && (b == 0 ? (*bars)[a > 0 ? k : q] & 1 : a == 0 ? (*bars)[b > 0 ? k : q] & 2 : a == b ? (*bars)[a > 0 ? k : q] & 4 : (*bars)[b > 0 ? k - 1 : k - nx] & 8)) continue;
        if (stands(g, q) > l.rise) continue;
        mark[q] = static_cast<M>(as), list[n++] = q;
      }
  }
  return n;
}
struct Parts { Ints of; /** The number of each, and how many points it has. */ List<std::array<int, 2>> sizes; };
/** Every stretch of ground that hangs together, numbered from 1, the largest first in `sizes`. */
Parts parts(const Going& g, const Legs& l, const Bytes* bars = nullptr);
inline int pointAt(const Going& g, double x, double z) { return static_cast<int>(clamp(round((z - g.z0) / g.cell), 0, g.nz - 1)) * g.nx + static_cast<int>(clamp(round((x - g.x0) / g.cell), 0, g.nx - 1)); }
inline V2 spotOf(const Going& g, int k) { return {g.x0 + (k % g.nx) * g.cell, g.z0 + (k / g.nx) * g.cell}; }

}  // namespace env::game
