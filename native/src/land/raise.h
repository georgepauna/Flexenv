// The bones of the land: its forms laid one on another, before rain and frost have been at them. A form is a function of a
// place and of the ground under it, so it is the same on every raster it is laid on: the place's own, and the wide one round it.
#pragma once
#include "../model.h"

namespace env::land {

/** A raster with its middle at the origin. */
struct Frame { int nx = 0, nz = 0; double cell = 0; };
inline Frame frameOf(const V2& size, double cell) { return {static_cast<int>(round(size[0] / cell)) + 1, static_cast<int>(round(size[1] / cell)) + 1, cell}; }

/** The ground at a place while the forms are laid. */
struct Spot {
  double h = 0;
  /** How much of its height stands in peaks and ranges: they are the greater of one another where they meet, and do not pile up. */
  double up = 0;
  /** 0 to 1: a hollow that somebody asked for, which the wear shall not drain or fill. */
  double keep = 0;
  /** 0 to 1: rock that stands, however loose the rest of the country is. */
  double rock = 0;
};
/** How high the ground is at a place, while a form is made ready. */
using Under = Call<double(double, double)>;
struct Former {
  /** All it reaches; left out, everything. */
  Opt<Rect> box;
  /** `rock` or `sand`, laid when the wear is done: rock that is what the wear of ages left, and sand that lies where the wind put it yesterday. */
  Opt<Str> late;
  /** It is a valley. */
  bool cuts = false;
  /** Shown the ground it will be laid on, where it must know more of that than the one place. */
  Fn<void(Under)> look;
  Fn<void(double, double, Spot&)> lay;
};
struct Raised : Frame { Floats h, keep, rock; };

/** The forms of a model, made ready to lay. */
List<Former> formersOf(const Model& model);
/** Lays forms on a raster: those that are not laid late, or those `late`. `from` given, over what is there. */
Raised raise(const List<Former>& formers, const Frame& frame, const Opt<Str>& late = {}, Floats from = {});
/** Tangent of an angle in degrees. */
inline double steepness(double degrees) { return tan((degrees * PI) / 180); }

}  // namespace env::land
