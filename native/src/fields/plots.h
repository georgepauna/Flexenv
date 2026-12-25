// Land shared out: blocks between tracks, each block cut into parcels. It is laid out on a plane of its own, square and in
// metres, and carried over to the ground by one bent map, so that two parcels side by side share a crooked edge to the
// last digit and long lines run on from field to field as they do where land was shared out once and ploughed since.
#pragma once
#include "../model.h"

namespace env::fields {

/** A parcel on the plane it is laid out on, and which of its sides (least u, greatest u, least v, greatest v) lie along a track. */
struct Plot {
  int bi = 0, bj = 0, n = 0;
  double u0 = 0, u1 = 0, v0 = 0, v1 = 0;
  /** Bits: 1 the least u, 2 the greatest u, 4 the least v, 8 the greatest v. */
  int track = 0;
  /** Which sides are the edge of its block. */
  int edge = 0;
  /** Its furrows run along v rather than u. */
  bool down = false;
};
struct Layout {
  struct Track { V2 a{}, b{}; int bi = 0, bj = 0; bool down = false; };
  List<Plot> plots;
  /** From the plane to the ground. */
  Fn<V2(double u, double v)> to;
  /** Tracks, as lines on the plane. */
  List<Track> tracks;
};
inline constexpr double TRACK = 2.8;
Layout layout(double seed, const Use& use, double turn, const V2& half);
/** The way most of the good ground falls, as a turn: fields are ploughed along the hill and not down it. */
double hang(const Floats& height, const Bytes& good, int nx, int nz);

}  // namespace env::fields
