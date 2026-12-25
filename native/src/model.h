// What a place is, decided: plain data, a few kilobytes of JSON, and all a game has to keep. The land, what grows on it and
// everything drawn are made from the model and from nothing else, so a model always gives the same place.
//
// Metres. +Y up, y = 0 is the level of the sea (of a place with no sea too). The place is a rectangle with its middle at the
// origin. North is -Z and east +X, so what faces +Z, as the front of a house does, faces south and the sun.
#pragma once
#include "geom.h"

namespace env {

/**
 * Which rules make land of a model. It goes up whenever a change to them would move the ground, a river or a tree of a model
 * that was made before, and `shape` refuses a model of other rules rather than give a saved game other ground.
 */
inline constexpr int RULES = 4;

/** The wind it mostly has: the way it blows to, in plan, a unit vector, and how fast, m/s. */
struct Blows { V2 to{}; double speed = 0; };
FIELDS(Blows, to, speed)
/** The weather a place has over the years: what grows there, what lies there and how the sun goes over it. */
struct Climate {
  /** Mean temperature of the year at sea level, °C. It falls by 6.5 for every 1000 m up. */
  double warmth = 0;
  /** How much warmer than that the middle of summer is, and how much colder the middle of winter, °C. */
  double swing = 0;
  /** 0 a desert, 0.5 fields and woods, 1 a rain forest. */
  double rain = 0;
  /** Degrees north (below 0: south): the path of the sun and the length of the day. */
  double latitude = 0;
  Blows wind;
};
FIELDS(Climate, warmth, swing, rain, latitude, wind)

/**
 * The bones of a land, each said outright: what the ground is raised from before rain and frost have been at it. Heights are metres
 * over the sea or, where `add` says so, over what is there. They are laid in the order they stand.
 */
namespace form {
/** Ground that rolls: noise of a height (from the middle to a crest) and a length (from crest to crest). `crest` 0 swells, 1 sharp ridges. */
struct Rolls { static constexpr std::string_view kind = "rolls"; double height = 0, length = 0, crest = 0, rough = 0; Opt<double> warp; Opt<Ring> within; Opt<double> fade; };
/** A level everything stands on, sloping `tilt` metres a metre the way it goes down. */
struct Base { static constexpr std::string_view kind = "base"; double height = 0; Opt<V2> tilt; };
/** A chain of mountains, or a single ridge: the line of its crest, the height at each point of it, and how wide it is from the crest to its foot. */
struct Range { static constexpr std::string_view kind = "range"; Ring line; List<double> heights; double width = 0, sharp = 0, rough = 0; };
/** One hill or mountain: a dome, cone, shield, horn, volcano, mesa or butte. A `volcano` with a crater is as high as the rim of that. A `mesa` or a `butte` may say how high over the sea its top lies, whatever ground it stands on (`top`). */
struct Peak { static constexpr std::string_view kind = "peak"; V2 at{}; double radius = 0, height = 0; Str shape; double rough = 0; Opt<double> crater, top; };
/** A hollow: a lake's bed, a crater, a lagoon. `rim` raises its edge. */
struct Hollow { static constexpr std::string_view kind = "hollow"; V2 at{}; double radius = 0, depth = 0; Opt<double> rim, flat; };
/** High ground with an edge: a plateau, a shelf. `steps` cuts its side into ledges, as rock that lies in beds is. */
struct Shelf { static constexpr std::string_view kind = "shelf"; Ring outline; double height = 0, edge = 0; Opt<double> steps; double rough = 0; };
/** A valley along a line: how wide its floor is, how far down, how wide its sides. `round` 0 cut by water (a V), 1 by ice (a U). */
struct Valley { static constexpr std::string_view kind = "valley"; Ring line; double floor = 0, depth = 0, sides = 0, round = 0; };
/** Everything outside the outline goes down to the sea and under it. `shore` is how wide the slope from land to sea is, `deep` how deep it comes. */
struct Coast { static constexpr std::string_view kind = "coast"; Ring outline; double shore = 0, deep = 0, rough = 0; Opt<double> cliff; };
/** Sand in waves across the wind: `barchan`, `line` or `star`. */
struct Dunes { static constexpr std::string_view kind = "dunes"; double height = 0, length = 0; V2 to{}; Str shape; Opt<Ring> within; Opt<double> fade; };
/** Ground shut in beds of rock, hard and soft by turns: it wears into steps. */
struct Beds { static constexpr std::string_view kind = "beds"; double thick = 0, hard = 0; Opt<double> from, to; };
/** Pits blasted or struck into the ground. */
struct Craters { static constexpr std::string_view kind = "craters"; int count = 0; std::array<double, 2> radius{}; Opt<Ring> within; };
FIELDS(Rolls, kind, height, length, crest, rough, warp, within, fade)
FIELDS(Base, kind, height, tilt)
FIELDS(Range, kind, line, heights, width, sharp, rough)
FIELDS(Peak, kind, at, radius, height, shape, rough, crater, top)
FIELDS(Hollow, kind, at, radius, depth, rim, flat)
FIELDS(Shelf, kind, outline, height, edge, steps, rough)
FIELDS(Valley, kind, line, floor, depth, sides, round)
FIELDS(Coast, kind, outline, shore, deep, rough, cliff)
FIELDS(Dunes, kind, height, length, to, shape, within, fade)
FIELDS(Beds, kind, thick, hard, from, to)
FIELDS(Craters, kind, count, radius, within)
}  // namespace form
using Form = OneOf<form::Rolls, form::Base, form::Range, form::Peak, form::Hollow, form::Shelf, form::Valley, form::Coast, form::Dunes, form::Beds, form::Craters>;

/** What the weather of ages did to the bones. */
struct Age {
  /** Rain and rivers, 0 (as raised) to 1 (worn into valleys, spurs and fans). */
  double water = 0;
  /** Frost and slips: how steep loose ground may stand, degrees; and how much of the ground is loose, 0 to 1. */
  double repose = 0, loose = 0;
  /** Ice, 0 to 1: valleys scoured round, hollows under the peaks. */
  double ice = 0;
};
FIELDS(Age, water, repose, loose, ice)

/** `water`, `lava`, `tar`, `acid` or `methane`. */
using Liquid = Str;
/** The water that lies and runs: found by where rain would go, unless it is said. */
struct Waters {
  struct Said { Str id; Ring line; double width = 0, depth = 0; };
  struct Held { Str id; V2 at{}; double radius = 0; Opt<double> level; };
  /** Whether there is a sea at y = 0. */
  bool sea = false;
  /** How readily rain gathers to a stream, 0 (none is drawn) to 1 (every valley has one). */
  double rivers = 0;
  /** How readily a hollow holds water, 0 to 1. */
  double lakes = 0;
  /** Rivers whose way is said: from its spring (or where it comes in) to where it ends. */
  List<Said> said;
  /** Lakes whose place is said; `level` left out, it fills to its lowest edge. */
  List<Held> held;
  /** What it is, how far one sees through it, metres, and the colour of what is deep. */
  Liquid of;
  double clear = 0;
  Str tint;
};
FIELDS(Waters::Said, id, line, width, depth)
FIELDS(Waters::Held, id, at, radius, level)
FIELDS(Waters, sea, rivers, lakes, said, held, of, clear, tint)

/** Forms of loose rock, or species, with how much of the whole each is. */
using Shares = List<std::pair<Str, double>>;
/** What one kind of country grows, and what lies about in it. */
struct Stand {
  struct Loose { double share = 0; Shares of; };
  /** How close trees stand, 0 (none) to 1 (a shut forest). */
  double close = 0;
  Shares trees;
  /** What grows under them or in their place, and how much of the ground that is, 0 to 1. */
  Shares under;
  double thick = 0;
  /** Flowers and small things drawn near by. */
  Shares small;
  /** Grass, by species, and how much of the ground it stands on. */
  Shares grass;
  double sward = 0;
  /** Rocks one goes round, and stones one steps over: how much there is of each, 0 to 1, and in which forms. */
  Loose rocks, stones;
};
FIELDS(Stand::Loose, share, of)
FIELDS(Stand, close, trees, under, thick, small, grass, sward, rocks, stones)
/** One kind of country in the place: a biome as it is here. The land's raster `kind` holds a place in `Model.kinds`. */
struct Kind {
  Str biome;
  Stand stand;
  /** The rock of its cliffs, boulders and scree, by id of surface. */
  Str stone;
  /** Only in the zone of this id; left out, wherever no zone says otherwise. */
  Opt<Str> zone;
};
FIELDS(Kind, biome, stand, stone, zone)
/** A part of the place that is other country: snow in the north of it, a burnt belt, an enchanted wood. Later ones lie over earlier. */
struct Zone {
  Str id;
  Ring outline;
  /** Metres its edge is mixed over. */
  double fade = 0;
  /** Added to the place's own weather in it. */
  Opt<double> warmth, rain;
};
FIELDS(Zone, id, outline, fade, warmth, rain)

/** What is strewn over the ground, by size: `trees`, `under`, `rocks`, `stones`, `small` or `grass`. Each is laid by a rule and a cell of its own. */
using Layer = Str;
/** A thing somebody put somewhere: a landmark arch, an iceberg, the tree on the green, the log a felled tree left. */
struct Thing {
  /** A name of its own; it is told by this and not by a tile's number. */
  Str id;
  /** A species or a form of rock. */
  Str kind;
  Opt<int> variant;
  V2 at{};
  /** Where its foot is; left out, on the ground, or on the water if it floats. */
  Opt<double> y, turn, scale;
};
FIELDS(Thing, id, kind, variant, at, y, turn, scale)

/** How far past itself a work changes the ground: over so many metres, or over as many as keep it under a slope in degrees. */
struct Slope { double slope = 0; };
FIELDS(Slope, slope)
using Skirt = OneOf<double, Slope>;
namespace work {
/**
 * Ground made level inside an outline, at `y` (left out: the mean of what was there), and as far past it as makes every place inside exactly
 * level. It falls back to the land over `skirt`. `wall`: its sides stand upright instead, faced with this surface (a quay, a terrace), and are told as colliders.
 */
struct Level { static constexpr std::string_view kind = "level"; Ring outline; Opt<double> y; Skirt skirt; Opt<Str> wall; Opt<double> margin; };
/**
 * A way: level across (or banked, radians at each point: above 0 it falls to the right of the way it goes), of a surface, its fall evened along its line and no
 * steeper than `grade`. `ys` says its height at points of the line. Where it comes to a river it leaves a `gap` for a bridge and says so (`Laid.crossings`),
 * goes through it (`ford`), or dams it (`fill`).
 */
struct Way { static constexpr std::string_view kind = "way"; Ring line; double width = 0; Skirt skirt; Str surface; Opt<double> even; Opt<List<Opt<double>>> ys; Opt<double> grade; Opt<List<double>> bank; Opt<bool> loop; Opt<Str> over; };
/** A hole: the ground is open inside the outline, cut along it, and its floor is `depth` under `y` (left out: the ground at its edge, as a level leaves it). Water stands in it `water` metres under `y`. What stands there shows its own sides. */
struct Pit { static constexpr std::string_view kind = "pit"; Ring outline; Opt<double> y; double depth = 0; Opt<double> water; };
/** Water somebody dug: its level (left out: of the sea or the lake it touches, or the ground at its edge less 0.3 m) and how deep it is, with a bank wherever the land round it is lower. `wall` as of a level. */
struct Pool { static constexpr std::string_view kind = "pool"; Ring outline; Opt<double> level; double depth = 0, edge = 0; Opt<Str> wall; };
/** A trench or a canal along a line; with `water` it is wet to that far below its banks, which are built up where the land beside it falls away, or `joins` the water it comes to: level with it at each end, and sloping between two of different heights. */
struct Channel { static constexpr std::string_view kind = "channel"; Ring line; double width = 0, depth = 0, sides = 0; Opt<std::variant<double, Str>> water; Opt<Str> surface; };
/** Another surface laid on the ground as it lies. `edge` is how many metres it fades over. */
struct Lay { static constexpr std::string_view kind = "lay"; MPoly outline; Str surface; Opt<double> edge; };
/** Ground raised (or, below 0, dug) by `by` in the middle, down to nothing at the outline over `skirt` metres. */
struct Raise { static constexpr std::string_view kind = "raise"; Ring outline; double by = 0, skirt = 0; };
/** Nothing grows or lies here, or only some of it; `margin` metres past the outline too. */
struct Clear { static constexpr std::string_view kind = "clear"; MPoly outline; Opt<List<Layer>> layers; Opt<double> margin; };
/** There is a roof over this: no rain, no snow and no grass under it, between `y` and `y + height`. */
struct Cover { static constexpr std::string_view kind = "cover"; Ring outline; double y = 0, height = 0; };
/** Things put there. */
struct Put { static constexpr std::string_view kind = "put"; List<Thing> things; };
FIELDS(Level, kind, outline, y, skirt, wall, margin)
FIELDS(Way, kind, line, width, skirt, surface, even, ys, grade, bank, loop, over)
FIELDS(Pit, kind, outline, y, depth, water)
FIELDS(Pool, kind, outline, level, depth, edge, wall)
FIELDS(Channel, kind, line, width, depth, sides, water, surface)
FIELDS(Lay, kind, outline, surface, edge)
FIELDS(Raise, kind, outline, by, skirt)
FIELDS(Clear, kind, outline, layers, margin)
FIELDS(Cover, kind, outline, y, height)
FIELDS(Put, kind, things)
}  // namespace work
/**
 * What was done to the ground: by a game, or for a structure that stands there. Works lie over the finished land and change nothing
 * outside themselves, and no river moves for one, so one can be added while a game runs without the land being made again.
 * Applied in the order they stand: a pit is open in what was laid before it (a cellar in the level its house stands on), and what is
 * laid over it afterwards shuts it where that lies: a level, a way, a pool or a channel with its slopes. A mound, another
 * surface and whatever changes no ground (`raise`, `lay`, `clear`, `cover`, `put`) leave it open.
 * Water somebody dug runs out as far as the lowest place that later works leave of its rim, the floor of a pit among them, and is back
 * when those are taken up. None of it is told inside an open pit, which has only water of its own.
 * On ice they do what they do on earth: it is cut and filled as ground is, and gone where one goes down to the rock.
 */
struct Work {
  using Is = OneOf<work::Level, work::Way, work::Pit, work::Pool, work::Channel, work::Lay, work::Raise, work::Clear, work::Cover, work::Put>;
  Str id;
  /** What it is a part of: all the works of one house carry its id, and go when it goes. */
  Opt<Str> of;
  Is is;
  /** `w.as<work::Way>()`: what it says as that, or null. */
  template <class K> const K* as() const { return is.template as<K>(); }
  std::string_view kind() const { return is.visit([](const auto& w) { return w.kind; }); }
};
FIELDS_WITH(Work, is, id, of)

/** Land that people keep: parcels of field, pasture and orchard on what is level enough, with hedges, walls or ditches between. */
struct Use {
  /** How much of the good ground is kept, 0 to 1. */
  double share = 0;
  /** The size of a parcel, metres. */
  double parcel = 0;
  /** What lies in them, by share: surfaces (`wheat`, `plough`, `pasture`, `paddy`). */
  Shares crops;
  /** What stands between them: `hedge`, `wall`, `ditch`, `trees` or `none`. */
  Str bounds;
  /** How they lie: thrown together (`patch`), in strips (`strip`), square to one another (`square`), or `terrace`. */
  Str lay;
  bool operator==(const Use&) const = default;
};
FIELDS(Use, share, parcel, crops, bounds, lay)

/** What goes over the sky of another world. Left out of a model, it is Earth's. */
struct Heavens {
  struct Body {
    Str id;
    /** `sun`, `moon` or `planet`. */
    Str kind;
    /** Degrees across. */
    double size = 0;
    Str color;
    /** Beside the sun of Earth; and hours behind the first sun. */
    double light = 0, lag = 0;
    /** Rings round a planet. */
    Opt<bool> rings;
    /** It hangs still in this direction. */
    Opt<P3> fixed;
  };
  /** How much air there is: 1 as on Earth, 0 none (a black sky by day, no haze, no weather). */
  double air = 0;
  /** The colour of the sky overhead at noon, at its edge, and round a low sun. */
  Str day, edge, dusk;
  /** Lean of the axis, degrees; hours in a day; days in a year. */
  double tilt = 0, hours = 0, days = 0;
  /** m/s²: 9.81 on Earth. For a game's bodies, and for how things fall out of the air. */
  double gravity = 0;
  List<Body> bodies;
};
FIELDS(Heavens::Body, id, kind, size, color, light, lag, rings, fixed)
FIELDS(Heavens, air, day, edge, dusk, tilt, hours, days, gravity, bodies)

/** What a slider of a look is set to. */
using Slider = std::variant<double, bool, Str>;
/** A look by its id, with sliders and colours of one's own over it. */
struct LookSaid { Str id; Opt<Named<Slider>> set; Opt<Named<Str>> paints; };
FIELDS(LookSaid, id, set, paints)
/** A thing of the land that is gone. */
struct Gone { Layer layer; V2 at{}; };
FIELDS(Gone, layer, at)

struct Model {
  struct Grid { double cell = 0, step = 0; };
  struct Begins { double day = 0, hour = 0; Str weather; };
  int v = 1;
  /** The rules it was made for (`RULES`). */
  int rules = 0;
  /** Metres between points of the land's rasters, and of the lattice the ground is drawn and walked on. Both are part of which land it is. */
  Grid grid;
  /** What kind of place it is: an id of `PLACES`. */
  Str place;
  /** The world it was asked for, and the tags that stand for it with those the request added. Nothing of the land goes by the tags. */
  Opt<Str> world;
  List<Str> tags;
  double seed = 0;
  /** Metres along x and along z. */
  V2 size{};
  Climate climate;
  List<Form> forms;
  Age age;
  Waters waters;
  /** What lies past its edge, as far as one sees: more of the `same`, the `sea`, higher country (`ranges`), or nothing (`void`). */
  Str beyond;
  List<Kind> kinds;
  List<Zone> zones;
  Opt<Use> use;
  Opt<Heavens> heavens;
  List<Work> works;
  /** Things of the land that are gone: a tree that was felled. Each takes the nearest of that layer that stands within half a metre and no other, so that a stale one fells nothing else, and what is put there afterwards stands. */
  List<Gone> gone;
  /** How it is drawn. It changes nothing of the land: not a height, not a tree's place, not a collider. */
  LookSaid look;
  /** When and in what weather it is first seen (a game changes it as it runs). */
  Begins state;
  Side side;
};
FIELDS(Model::Grid, cell, step)
FIELDS(Model::Begins, day, hour, weather)
FIELDS(Model, v, rules, grid, place, world, tags, seed, size, climate, forms, age, waters, beyond, kinds, zones, use, heavens, works, gone, look, state)

inline P3 at3(const V2& p, double y) { return {p[0], y, p[1]}; }

}  // namespace env
