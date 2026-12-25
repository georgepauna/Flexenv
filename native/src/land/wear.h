// What rain and frost do to the bones. Streams cut down in proportion to what runs in them (stream power, solved from the
// mouth up as Braun and Willett do, so that a step may be as long as one likes), what they cut is laid where the slope gives
// out, tops creep round, and ground steeper than it can stand slips.
#pragma once
#include "../noise.h"
#include "raise.h"
#include "raster.h"

namespace env::land {

/** A land while it is made: its rasters, and how water comes to it and leaves it. */
struct Ground : Raised {
  /** Under the sea, 1. */
  Bytes sea;
  /** Where water leaves: the sea and the edge, but not where water comes in over it. */
  Bytes open;
  /** What falls on each point and what comes in over the edge there, m² of country. */
  Floats own;
  /** The way of rivers that were said, and which must be kept free. */
  Opt<Ints> forced;
  Opt<List<List<int>>> ways;
  /** The level of a lake that is held over a point; -1e9 where none is. */
  Opt<Floats> still;

  const Ints* force() const { return forced ? &*forced : nullptr; }
};

/** What the sea covers: ground under 0 that hangs together with the edge, or with one of the points `from`. */
Bytes seaOf(const Floats& h, const Frame& frame, bool has, const List<int>& from = {});
template <class F> void edgeOf(int nx, int nz, F f) {
  for (int i = 0; i < nx; i++) f(i), f((nz - 1) * nx + i);
  for (int j = 1; j < nz - 1; j++) f(j * nx), f(j * nx + nx - 1);
}

/** Rock in beds: how hard it is at a height, and the height that a slope worn even would have there, cut in steps. */
class Beds {
  uint32_t seed;
  Gradient2 lie;
  double long_, lo, hi, thick, firm;
  struct At { double n, t, thick; };
  double floorOf(double n) const;
  double part(double n) const;
  At at(double x, double y, double z) const;
  bool within(double y) const { return !(y < lo || y > hi); }
 public:
  Beds(const Model& model, const form::Beds& f);
  double hard(double x, double y, double z) const;
  double step(double x, double y, double z) const;
};
Opt<Beds> bedsOf(const Model& model);

struct WearOptions {
  int turns = 0;
  /** How much rain in all: 1 cuts a valley back from its mouth about as far as is left of it. */
  double much = 0;
  /** m² that must drain through a point before a stream begins there. */
  double spring = 0;
  /** How much of a hollow is filled at each step; the rest is for the streams to cut open. */
  double fill = 0;
  /** How much of what is taken off comes back from below. */
  double rise = 0;
  /** The long side of the place. */
  double long_ = 0;
  uint32_t seed = 0;
  const Beds* beds = nullptr;
  /** How far its beds are clay, 0 to 1: its tops stay as sharp as the gullies between leave them. */
  double clay = 0;
};
/** `raw` is the bones before anything was at them. */
void wear(const Model& model, Ground& g, const WearOptions& o, const Floats& raw);
/**
 * Mountains stand as high as their bones were raised, whatever the wear took off their tops: where the highest ground about has come
 * down, it is drawn up from the valleys' floors, by `share` of what is missing: the more the higher it stands, so that a side
 * goes up gently from its foot and ends in faces. Told by squares a twentieth of the place wide.
 */
void lift(Ground& g, const Floats& raw, double long_, double share);
/** What falls from faces lies at their feet and fills the bottoms of narrow valleys: fans and aprons, gentle below and steeper up to the rock. Nothing is taken from what stands over them, and gentle country is left as it is. */
void apron(Ground& g, double long_, double share);
/** Ground worn even in rock that lies in beds, cut into the steps such ground has: not in the ways of streams, and not where it hardly slopes. */
void cutBeds(Ground& g, const Beds& beds, const Floats& area, double spring);
/** Takes off whatever stands steeper than it can, whichever way it faces: `most` says how much each point may rise over a step of the raster. Swept over from the four corners, so that no way along the raster counts for more than another. */
template <class F> void lean(Floats& h, const Frame& frame, F most) {
  const int nx = frame.nx, nz = frame.nz;
  for (int turn = 0; turn < 4; turn++) {
    const int di = turn == 0 || turn == 3 ? 1 : -1, dj = turn < 2 ? 1 : -1;
    for (int j = dj > 0 ? 0 : nz - 1; j >= 0 && j < nz; j += dj) for (int i = di > 0 ? 0 : nx - 1, k = j * nx + i; i >= 0 && i < nx; i += di, k += di) {
      const double a = reading::under(i > 0 ? h[k - 1].v : INF, i < nx - 1 ? h[k + 1].v : INF), b = reading::under(j > 0 ? h[k - nx].v : INF, j < nz - 1 ? h[k + nx].v : INF), y = h[k];
      if (y <= a && y <= b) continue;
      const double f = most(k), d = a - b, top = d >= f ? b + f : d <= -f ? a + f : (a + b + sqrt(2 * f * f - d * d)) / 2;
      if (y > top) h[k] = top;
    }
  }
}

}  // namespace env::land
