// What a game is given about a place, in the shapes the sibling libraries use: colliders as Flexitect tells them, so one physics world
// takes both.
#pragma once
#include "../geom.h"

namespace env {

struct Collider {
  Solid solid;
  /** `post`: a trunk; `prop`: what is gone round; `wall`: an upright face of a work; `rail`: a hedge or a field's wall; `floor`: what is stood on and gone under. */
  Str role;
  /** The thing, the work or the parcel it is of. */
  Str of;
  /** Always 0: a land has no storeys. Flexitect's have one, and so one list takes both. */
  int storey = 0;
  /** Of a prism that lies with a slope: how high its top is at each corner of the outline, where `y` has it level at the height of its middle. The same slope `floorAt` stands on. */
  Opt<List<double>> tops;
};
FIELDS_WITH(Collider, solid, role, of, storey, tops)
/** An edge one can get up onto, as Flexoid takes it: from `a` to `b` along its top, `inward` the level way onto it, `depth` of floor behind it. */
struct Ledge { P3 a{}, b{}; V2 inward{}; double depth = 0; Str of; };
FIELDS(Ledge, a, b, inward, depth, of)
/** A floor of the game's own: a bridge's deck, a jetty, a floor of a house. `on`: its name, as `Footing.on` gives it. `surface`: what it is of; left out, boards. */
struct Floor { double y = 0; Str on; Opt<Str> surface; };
FIELDS(Floor, y, on, surface)
/**
 * What a game has for a floor under a foot that comes down from height `from`, or nothing where it has none there or none that such a foot can step onto.
 * Where there is one it is the floor, though the ground be higher: what is a way under a bridge or a cellar under a house is the game's to say.
 */
using Floors = Fn<Opt<Floor>(double x, double z, double from)>;
/** What a foot finds: how high, on what, how far it goes in, how it holds. */
struct Footing {
  double y = 0;
  /** `ground`, `glacier`, `frozen` (ice on water), or the id of the thing it stands on. */
  Str on, surface;
  /** Metres a foot goes in: snow and mud. `y` is where the ground is drawn, and the foot is so far under it. */
  double sinks = 0, grip = 0, pace = 0;
  /** What a step on it sounds like. */
  Str sound;
  /** How deep water stands over it, metres; left out where none does. */
  Opt<double> water;
};
FIELDS(Footing, y, on, surface, sinks, grip, pace, sound, water)
/** Somewhere a structure can stand: where, which way its front faces, how high its floor would lie, and how much earth is cut and filled for it. */
struct Site {
  P3 at{};
  double turn = 0, width = 0, depth = 0;
  /** m³ of earth taken away and brought, to make it level. */
  double cut = 0, fill = 0;
  /** The steepest the ground was under it, degrees, and how far it is to water a body could drink or land at. */
  double slope = 0, toWater = 0;
  /** The way from its middle by which it is easiest come to, level, a unit vector: before its front, unless the ground there is steep or wet. */
  V2 access{};
  /** How good it is beside the others of its list, 0 to 1. */
  double worth = 0;
};
FIELDS(Site, at, turn, width, depth, cut, fill, slope, toWater, access, worth)
/** Somewhere worth a name: a `summit`, `pass`, `spring`, `mouth`, `meeting`, `fall`, `ford`, `beach`, `cove`, `clearing`, `view`, `lake`, `headland`, `crossing` or the `spawn`. */
struct Mark {
  Str id, kind;
  P3 at{};
  /** Level, a unit vector: over the water from a shore, down the stream of a mouth, a meeting and a fall, across it at a ford, through a pass, along a bridge, to what is worth seeing from a view and the place one begins. */
  Opt<V2> facing;
  /** Metres: how far it reaches, how high it stands over what is round it, or how far a fall drops. */
  double size = 0;
  Opt<Str> of;
};
FIELDS(Mark, id, kind, at, facing, size, of)
struct Gate { V2 at{}; double width = 0; };
FIELDS(Gate, at, width)
/** A field, with what stands round it (`hedge`, `wall`, `ditch`, `trees`, `none`): `gates` are places in the outline that are open. */
struct Parcel { Str id; Ring outline; Str crop, bounds; List<Gate> gates; };
FIELDS(Parcel, id, outline, crop, bounds, gates)
/** Where a way comes to water and leaves a gap for a bridge. */
struct Crossing {
  Str id;
  /** The way, and whose water it is. */
  Str way, of;
  /** The middle of the gap, as high as the way. */
  P3 at{};
  /** Of a bridge whose length lies along its z. */
  double turn = 0;
  /** From bank to bank, metres, and how wide the way is. */
  double span = 0, wide = 0;
  /** How far from `at` a deck of that height must go, against `turn` and along it, for its ends to be no more than a step over the ground: a bank can be lower than the way. */
  V2 reach{};
  double level = 0, deep = 0;
};
FIELDS(Crossing, id, way, of, at, turn, span, wide, reach, level, deep)
struct GameData {
  struct Box { Rect rect{}; double low = 0, high = 0; };
  struct River { Str id, from; List<P3> line; List<double> width; Str into; };
  struct Lake { Str id; V2 middle{}; double level = 0, deep = 0, area = 0; };
  /** The place in plan, and the least and greatest height in it. */
  Box bounds;
  List<Mark> marks;
  List<Parcel> parcels;
  /** Rivers and lakes as a map draws them. `from`: `spring`, `in` over the edge, or a lake's or a river's id; `into`: `sea`, a lake's or a river's id, `ice` it goes in under, or `out` over the edge. */
  List<River> rivers;
  List<Lake> lakes;
  List<Crossing> crossings;
};
FIELDS(GameData::Box, rect, low, high)
FIELDS(GameData::River, id, from, line, width, into)
FIELDS(GameData::Lake, id, middle, level, deep, area)
FIELDS(GameData, bounds, marks, parcels, rivers, lakes, crossings)

}  // namespace env
