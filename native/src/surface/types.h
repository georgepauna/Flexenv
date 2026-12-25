// What ground, rock, bark and leaves are made of, as a game needs to know of each, and the pictures they are drawn with.
#pragma once
#include "../fields.h"

namespace env {

/** What a game does with ground: how a foot sounds on it, how it holds, how far a foot goes in. */
struct Ground {
  /** What footsteps on it sound like: a word for a game's sounds. */
  Str sound;
  /** Grip: 1 dry earth, 0.1 wet ice. */
  double grip = 0;
  /** How fast a body goes on it beside firm ground, 0 to 1. */
  double pace = 0;
  /** How far a foot sinks, metres. */
  double sinks = 0;
};
FIELDS(Ground, sound, grip, pace, sinks)
struct SurfaceInfo {
  Str id, label;
  /** Its mean colour, sRGB: what far ground is painted, and what an engine with no textures shows. */
  Str color;
  /** Another it varies towards from place to place. */
  Str varies;
  /** What of it grows turns with the year: its colour in spring, summer, autumn and winter. Its own is its summer's. */
  Opt<std::array<Str, 4>> year;
  /** Metres its picture covers before it repeats. */
  double metres = 0;
  /** Laid on `ground`, or on a `thing` that stands (bark, leaves). */
  Str on;
  /** Lies on what is steep (rock), so it is drawn from the side as well as from above. */
  Opt<bool> steep;
  /** Dull 1 to wet and shining 0. */
  double rough = 0;
  Opt<Ground> ground;
};
FIELDS(SurfaceInfo, id, label, color, varies, year, metres, on, steep, rough, ground)
struct MapOptions {
  /** Pixels along a side: a power of two. */
  int size = 0;
  /** `Look.surface`. */
  Str style;
};
FIELDS(MapOptions, size, style)
/** A surface as two pictures. Rows run from v = 0 up, as GL takes them. */
struct SurfaceMaps {
  int size = 0;
  /** Metres the picture covers before it repeats. */
  double metres = 0;
  /** Metres from the lowest height in it to the highest: what 0 and 255 in the fourth number of `color` stand for. */
  double deep = 0;
  /** sRGB colour, and in the fourth number the height, 0 to 255: what stands highest shows where two surfaces meet. */
  Bytes color;
  /** The way it faces in x and y (128: straight out), how dull it is, and how much light reaches it. */
  Bytes detail;
};
FIELDS(SurfaceMaps, size, metres, deep, color, detail)
/** A picture on a card: colour (white is the paint's own) and what is cut away (0). `ways`: which way it faces, as `SurfaceMaps.detail`. */
struct LeafPicture {
  int size = 0;
  Bytes color, ways;
  /** How crowded it is with leaves, 0 to 1: how much of its holes and of its light and dark its small sizes keep (`leafMips`). */
  Opt<double> rough;
};
FIELDS(LeafPicture, size, color, ways, rough)

}  // namespace env
