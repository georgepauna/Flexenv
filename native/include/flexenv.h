// What a game in C++ calls. It stands by itself: of the library's own headers nobody who includes this needs any.
// It holds no rules of its own: how a land lies and what is seen of it the core decides. A place is held by the thread that asked
// for it, and its number means nothing on another. Its land is made once and handed on (`made`): every thread that holds it reads the same.
#pragma once
#include <array>
#include <cstdint>
#include <functional>
#include <limits>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <variant>
#include <vector>

namespace flexenv {

using Vec2 = std::array<double, 2>;
using Vec3 = std::array<double, 3>;
/** Names and what stands under them, in the order they were given. */
template <class T> struct Named : std::vector<std::pair<std::string, T>> {
  using std::vector<std::pair<std::string, T>>::vector;
  const T* find(const std::string& name) const { for (const auto& e : *this) if (e.first == name) return &e.second; return nullptr; }
};
/** What was asked for, or why it cannot be. */
template <class T> struct Answer {
  std::optional<T> value;
  /** Why there is nothing: a request that contradicts itself says what does. */
  std::string why;
  explicit operator bool() const { return value.has_value(); }
  T& operator*() { return *value; }
  const T& operator*() const { return *value; }
  T* operator->() { return &*value; }
  const T* operator->() const { return &*value; }
};

// ---- asking for a place ----------------------------------------------------------------------------------
// In what follows a list or a set of names that is empty counts as left out, as a field that says nothing does.

/** Kinds of something and how much there is of each beside the others. */
using Shares = std::vector<std::pair<std::string, double>>;
struct CountryStandRocks { double share = 0; Shares of; };
struct CountryStandStones { double share = 0; Shares of; };
struct CountryStand {
  /** How close trees stand, 0 (none) to 1 (a shut forest). */
  std::optional<double> close;
  Shares trees;
  /** What grows under them or in their place, and how much of the ground that is, 0 to 1. */
  Shares under;
  std::optional<double> thick;
  /** Flowers and small things drawn near by. */
  Shares small;
  /** Grass, by species, and how much of the ground it stands on. */
  Shares grass;
  std::optional<double> sward;
  /** Rocks one goes round, and stones one steps over: how much there is of each, 0 to 1, and in which forms. */
  std::optional<CountryStandRocks> rocks;
  std::optional<CountryStandStones> stones;
};
/** Which country, where weather alone should not say: only these biomes, with changes to what they grow, other rock, other land use. */
struct Country {
  std::vector<std::string> biomes;
  std::optional<CountryStand> stand;
  std::optional<std::string> stone;
};
struct AskedLook {
  std::string id;
  Named<std::variant<double, bool, std::string>> set;
  Named<std::string> paints;
};
/** What must be where: `place` is `peak`, `lake`, `river` or `clearing`, with what goes with that; or `forbid` keeps something out of an outline. */
struct Constraint {
  std::optional<std::string> place;
  std::optional<Vec2> at;
  std::optional<double> height, radius;
  /** Tried, and let go if it cannot be. */
  std::optional<bool> soft;
  std::vector<Vec2> line;
  std::optional<double> width;
  std::optional<std::string> forbid;
  std::vector<Vec2> within;
  std::optional<double> slope;
};
struct AskedWatersSaid { std::optional<std::string> id; std::vector<Vec2> line; double width = 0; std::optional<double> depth; };
struct AskedWatersHeld { std::optional<std::string> id; Vec2 at{}; double radius = 0; std::optional<double> level; };
struct AskedWaters {
  std::optional<std::string> of;
  std::optional<double> clear;
  std::optional<std::string> tint;
  std::optional<double> rivers, lakes;
  std::vector<AskedWatersSaid> said;
  std::vector<AskedWatersHeld> held;
};
struct AskedHeavensBodies {
  std::string id, kind;
  double size = 0;
  std::string color;
  double light = 0, lag = 0;
  std::optional<bool> rings;
  std::optional<Vec3> fixed;
};
struct AskedHeavens {
  /** How much air there is: 1 as on Earth, 0 none (a black sky by day, no haze, no weather). */
  std::optional<double> air;
  /** The colour of the sky overhead at noon, at its edge, and round a low sun. */
  std::optional<std::string> day, edge, dusk;
  /** Lean of the axis, degrees; hours in a day; days in a year. */
  std::optional<double> tilt, hours, days;
  /** m/s²: 9.81 on Earth. For a game's bodies, and for how things fall out of the air. */
  std::optional<double> gravity;
  std::vector<AskedHeavensBodies> bodies;
};
/** A part of a place that is other country: inside an outline, that frays over so many metres. `warmth` and `rain` are added to the place's. */
struct Region {
  std::string id;
  std::vector<Vec2> outline;
  std::optional<double> fade, warmth, rain;
  std::vector<std::string> biomes;
  std::optional<CountryStand> stand;
  std::optional<std::string> stone;
};
struct AskedGone { std::string layer; Vec2 at{}; };
struct AskedState { std::optional<double> day, hour; std::optional<std::string> weather; };
struct AskedClimateWind { Vec2 to{}; double speed = 0; };
struct AskedClimate {
  /** Mean temperature of the year at sea level, °C. It falls by 6.5 for every 1000 m up. */
  std::optional<double> warmth;
  /** How much warmer than that the middle of summer is, and how much colder the middle of winter, °C. */
  std::optional<double> swing;
  /** 0 a desert, 0.5 fields and woods, 1 a rain forest. */
  std::optional<double> rain;
  /** Degrees north (below 0: south): the path of the sun and the length of the day. */
  std::optional<double> latitude;
  /** The wind it mostly has: the way it blows to, in plan, a unit vector, and how fast, m/s. */
  std::optional<AskedClimateWind> wind;
};
struct AskedUse {
  /** How much of the good ground is kept, 0 to 1. */
  std::optional<double> share;
  /** The size of a parcel, metres. */
  std::optional<double> parcel;
  /** What lies in them, by share: surfaces (`wheat`, `plough`, `pasture`, `paddy`). */
  Shares crops;
  /** What stands between them. */
  std::optional<std::string> bounds;
  /** How they lie: thrown together, in strips, or square to one another. */
  std::optional<std::string> lay;
};
/** What a place is asked for by. */
struct Asked {
  /** What is built there from the beginning, as JSON: a list of `Work` (src/model.h). */
  std::optional<std::string> works;
  std::optional<std::string> beyond;
  std::optional<Country> country;
  /** How it is drawn, by id of `LOOKS`, with sliders and colours of your own over it. */
  std::optional<std::variant<std::string, AskedLook>> look;
  std::vector<Constraint> constraints;
  /** What kind of place: an id of `PLACES`. Left out, the world's own (a fjord for the north, dunes for the caravans), drawn by the seed. */
  std::optional<std::string> place;
  /**
   * What its water is, how far one sees into it, and how readily streams and lakes are found (`Waters`). `said` are rivers whose
   * way you say, from where each begins (outside the place, if it comes in) to where it ends, and `held` lakes whose place you
   * say: they stand in place of the place's own, and are laid as they are. Where one cannot be, or may move the land about it
   * to be there at all, ask for it as a constraint, which is tried and refused with the reason.
   */
  std::optional<AskedWaters> waters;
  /** Metres along each side, 64 (a glade) to 16384; or along x and along z. */
  std::optional<std::variant<double, Vec2>> size;
  /** A world by name (`norse`, `medieval`, `scifi`): the same words Flexoid and Flexitect are asked by. One that is not there is refused. */
  std::optional<std::string> world;
  /** The sky of another world: one of `HEAVENS` by name, or what differs from Earth's. Left out, that of the world asked for. */
  std::optional<std::variant<std::string, AskedHeavens>> heavens;
  /** Parts of the place that are other country, later ones over earlier. */
  std::vector<Region> zones;
  /** Things of the land that are gone from the beginning, as `Model.gone` has them: what a player felled, told to the same request again. */
  std::vector<AskedGone> gone;
  std::optional<AskedState> state;
  std::optional<double> seed;
  /** More ages, cultures and genres to be written in `Model.tags` after the world's own, for whoever reads the model. They choose nothing: place, weather, plants and fields go by the world. */
  std::vector<std::string> tags;
  std::optional<AskedClimate> climate;
  /** Metres between points of the walked ground, 0.5, 1 or 2; left out, by the size. */
  std::optional<double> step;
  /** Fields and hedges; `false` for wild land whatever the world. */
  std::optional<std::variant<bool, AskedUse>> use;
  Named<std::variant<double, bool, std::string, Vec2>> params;
};

struct ReportSoft { Constraint constraint; bool met = false; std::optional<std::string> why; };
struct Report {
  /** What the world, the place and the seed chose, as it ended up. */
  Named<std::variant<double, bool, std::string>> chose;
  /** How often something was rolled again, and what failed. */
  double attempts = 0;
  std::vector<std::string> rolled;
  std::vector<ReportSoft> soft;
};
/** A place that was planned: its model as JSON, which is all of it (keep it, send it, hold it on any thread), and what was chosen. */
struct Plan { std::string model; Report report; };

// ---- what stays the same of it ---------------------------------------------------------------------------
/** What stays the same of a place as long as its land does. Metres. */
struct Facts {
  Vec2 size{};
  double low = 0, high = 0;
  /** Between two points of the ground at its finest; and the side of a tile of it, whose tile (0, 0) begins at the middle. Every level is twice the one before, up to `top`. */
  double step = 0, side = 0, top = 0;
  /** From the middle to where the ground's own tiles end and the country's begin. */
  Vec2 around{};
  /** Whether a sea goes on past its edge. */
  bool open = false;
  /** The highest that anything stands in it and round it. */
  double highest = 0;
  /** The colour of the bed near the shore and farther down, as light. */
  std::array<Vec3, 2> beds{};
};
/** Two numbers a point, `wide` by `high` points; `by`: what a place in plan is multiplied by, and what is added, to find its point (0 to 1). */
struct Field { double wide = 0, high = 0; std::vector<float> data; std::array<double, 4> by{}; };
/** The pictures that a place is drawn with and that stay as they are. Those in bytes have 256 points a side and four numbers a point. */
struct Pictures {
  std::vector<uint8_t> blots, crowns, foam, clouds;
  /** Metres to the shore, and how high the land stands; the same past the edge, where there is a country. */
  Field shore;
  std::optional<Field> country;
  /** What ripples are painted from, by the metre and from afar: four numbers a train. */
  std::vector<float> ripples, chop;
};
/** The shade that whole hills throw while the light comes from one way: two numbers a point, how high it stands and over how many metres its edge is soft; where the picture begins, and how wide and deep it is. */
struct HillShade { double points = 0; std::vector<float> data; double from = 0, wide = 0; };

// ---- its moments -----------------------------------------------------------------------------------------
struct Weather {
  /** How much of the sky is cloud, 0 to 1, and how thick and dark that cloud is. */
  double cloud = 0, dark = 0;
  /** What falls, and how hard, 0 to 1. */
  std::string falls;
  double hard = 0;
  /** How far one sees on level ground, metres; how thick it lies in hollows (0 even, 1 only there) and of what colour, where it is not the sky's. */
  double sight = 0, lies = 0;
  std::optional<std::string> haze;
  /** How much of its colour that haze has, 0 to 1; left out, all of it. */
  std::optional<double> tints;
  /** Beside the wind of the place: how strong, and how gusty, 0 to 1. */
  double wind = 0, gusts = 0, thunder = 0;
  bool operator==(const Weather&) const = default;
};
struct StateWind { Vec2 to{}; double speed = 0; bool operator==(const StateWind&) const = default; };
/** What a game keeps and sends: plain JSON. Two machines with the same model and state see the same waves. */
struct State {
  /** Seconds on the game's own clock, the same on every machine of it. Waves go by it. */
  double time = 0;
  /** Day of the year, 0 to 365, 0 the first of January. It may run on past the end of the year: the seasons go round by it, and the moon and the weather simply go on. */
  double day = 0;
  /** Hour of the day by the sun, 0 to 24. */
  double hour = 0;
  Weather weather;
  /** The wind, where it is not the place's own: the way it blows to, a unit vector, and m/s. */
  std::optional<StateWind> wind;
  /** Metres of air gone by since the clock began: gusts, clouds and rain go by it, never by time times speed, which would jump when the wind changes. Left out, as if this wind had blown all along. */
  std::optional<double> run;
  /** Metres the clouds have gone by now, along x and z: with the air, and as the wind turns they turn from where they are. Left out, as if this wind had blown all along. */
  std::optional<Vec2> drift;
  /** Metres the sea stands over its mean, and rivers and their lakes over theirs. */
  std::optional<double> tide, flood;
  /** Lying snow on level open ground at the sea's height, metres. Left out, the season's own. */
  std::optional<double> snow;
  /** How wet everything is, 0 to 1, and how thick ice lies on still water, metres. Left out, what weather and season make them. */
  std::optional<double> wet, ice;
  /** How much hard frost lies on the ground and on what is low on it, 0 to 1: white on the edges of grass and on earth, with the ground to be seen through it. The sun takes it off the slopes that it shines on. Left out, none. */
  std::optional<double> frost;
  bool operator==(const State&) const = default;
};
/** What a state is to begin with; what is left out is as the place has it. `weather` by name: one of `WEATHERS`. */
struct Begins { std::optional<double> day, hour; std::optional<std::string> weather; };
/** How time goes by. */
struct Passing {
  /** Hours of the day in a second of the game; left out, as fast as real ones. */
  std::optional<double> hoursPerSecond;
  /** The weather goes its own way. */
  std::optional<bool> wander;
};

// ---- what is seen of it ----------------------------------------------------------------------------------
/** A tile of ground: `LATTICE` squares a side whatever its level, each square `step * 2^level` metres, so a tile of the next level covers four of this one. */
struct Tile { double level = 0, i = 0, j = 0; };
/** A tile that is to be drawn: of the place, or of the country round it, and whether a wood too far off for trees may be painted on it. */
struct Seen { Tile tile; bool country = false, wood = false; };
/** A tile of water, and which of its sides lie along wider squares, a bit to each: 1 west, 2 east, 4 north, 8 south. */
struct Wet { Tile tile; double seams = 0; };
/** Water that stands where the eye is: its level and depth, and how much of the waves it lacks. */
struct Over { double level = 0, depth = 0, calm = 0; };
/** What is to be drawn for an eye. */
struct Chosen { std::vector<Seen> ground; std::vector<Wet> water; std::optional<Over> over; };
/** A tile of ground for the card. The numbers at its corners are told in `GroundTile` (src/mesh/tile.h). */
struct Ground {
  std::vector<float> position;
  std::vector<int16_t> normal, above;
  std::vector<float> morph;
  std::vector<uint8_t> share, over, lies, lands;
  /** Nothing, but where woods are painted. */
  std::vector<uint8_t> wood;
  std::vector<uint32_t> index;
  /** The surfaces that lie on it, eight at the most. */
  std::vector<std::string> palette;
  /** Where it begins and ends in plan; metres between two points of it and squares along a side; the least and greatest height of all that is drawn of it. */
  std::array<double, 4> box{};
  double step = 0, side = 0, low = 0, high = 0;
};
/** What a tile of water is to the graphics card. */
struct Sheet {
  std::vector<float> position, depth, flow;
  /** Whose it is (0 the sea's, 0.3 a harbour's, 1 a lake's, 2 a river's, 3 dug), how open to the wind, 0 to 1, and how much a fall has beaten it. */
  std::vector<float> of;
  std::vector<uint32_t> index;
  /** For each side the places in the index that go to another point where the tile beside it has wider squares: place, own point, other point. */
  std::vector<std::vector<uint32_t>> rims;
};
/** The water of a tile: what lies in the place, and what of the open sea past its edge. */
struct Sheets { std::optional<Sheet> here, open; };
/** The two pictures of a surface: colour with height, and the way it faces, how dull it is and how much light reaches it; and metres from its lowest height to its highest. */
struct Surface { double deep = 0; std::vector<uint8_t> color, detail; };

/** Who looks: from where, and the water that stands there (`Chosen.over`). */
struct Eye { Vec3 at{}; std::optional<Over> over; };
/** The light and the air of a moment, as one frame of a game is told of them. */
struct Light {
  /** The way to the sun, or at night the moon, and its light: 1 is a white sheet in full sun. The same of a second one. */
  Vec3 sunTo{}, sun{}, secondTo{}, second{};
  /** What a white wall has from the sky and from the ground below, as things take it. */
  Vec3 above{}, below{};
  Vec3 fog{}, glow{}, hue{};
  double thick = 0, thins = 0;
  /** From what height on the air grows thinner. */
  double floor = 0;
  /** What to multiply light by, and whether it is laid out as film does. */
  double exposure = 0;
  bool film = false;
  Vec2 wind{};
  double speed = 0, gusts = 0, run = 0;
  /** Whether the eye is under water, how high that stands, and what it does to what is seen. */
  bool drowned = false;
  double level = 0, murk = 0;
  Vec3 underColor{}, underFades{};
  double snow = 0, line = 0, wet = 0, pools = 0, seed = 0, year = 0;
  /** How far the clouds have gone, in maps (a hundred of them on, all is where it was); from what number of the map on there is a cloud, and how much of the sun one takes. */
  Vec2 drift{};
  double cloudFrom = 0, cloudTakes = 0;
};
/** What a look and a moment make of ground, water and sky: by the names the shaders have for them. */
struct Told {
  std::vector<double> uShade, uShadowTint, uMore, uGrade;
  double uPoster = 0, uExpose = 0;
  Vec3 uAbove{}, uBelow{}, uLine{};
  std::vector<double> uGround, uShore;
  std::vector<float> uWaves, uWaveAgo;
  double uWaveTime = 0;
  std::vector<double> uFoam;
  double uSurf = 0;
  Vec2 uSteep{};
  std::vector<float> uIceAt;
  Vec3 uTint{};
  std::vector<double> uShadeOf, uTakes;
  double uDrops = 0, uWeed = 0;
  std::vector<double> uWind;
  double uRun = 0, uTide = 0, uFlood = 0;
  /** How much frost there is, and how strongly the sun takes it away. */
  Vec2 uFrost{};
  std::vector<Vec3> uTo, uLight;
  Vec3 uSkyRay{}, uSkyMie{}, uSkyLost{}, uSkyNight{}, uSkyEdge{};
  std::vector<double> uSkyMore;
  double uSkyMost = 0;
  Vec3 uOwnDay{}, uOwnEdge{}, uOwnDusk{}, uZenith{}, uHorizon{}, uGlow{};
  /** Stars, northern lights, which way the pole is, and whether a sun is up; how the stars' own sky is turned, three columns; and behind what no star is seen. */
  std::vector<double> uNight;
  std::vector<Vec3> uTurn;
  std::vector<std::array<double, 4>> uHidden;
  Vec3 uCloudLit{}, uCloudShade{}, uCloudHigh{}, uHigh{};
  std::vector<double> uCloud;
  /** Suns, moons and planets, as cards that are turned to the eye: `kind` is `sun`, `moon` or `planet`; the way to it, which ways are right and up on it, and half as wide as it is at one metre. */
  struct Body { std::string kind; bool rings = false, seen = false; Vec3 to{}, right{}, up{}, color{}, lamp{}; double size = 0, bright = 0; };
  std::vector<Body> bodies;
  /** What makes the picture of clouds another when it changes. */
  std::vector<double> mood;
};
/** A sun, a moon or a planet: the way there, its colour, degrees across, and how much of its face is lit. */
struct Body { std::string id, kind; Vec3 to{}, color{}; double size = 0, full = 0; bool rings = false; };
/** What hangs in the sky, for whoever draws it by itself. */
struct Overhead {
  /** How bright a cloud is where the sun is on it, and underneath; how far the sky is shut with them, and how thick and dark they are. */
  Vec3 lit{}, shade{};
  double shut = 0, dark = 0;
  std::vector<Body> bodies;
  /** How many stars are seen, 0 to 1, how strong the northern lights are, and how the stars' sky is turned (a quaternion). */
  double stars = 0, aurora = 0;
  std::array<double, 4> turned{};
  /** What falls, by its name in `Weather`, how hard (0 to 1), and what colour it is where the weather says. */
  std::string falls;
  double hard = 0;
  Vec3 haze{1, 1, 1};
};
struct Moment {
  Light light;
  Told told;
  Overhead overhead;
  /** Since it was last said here: whether the sun has gone so far that the hills' shade is another, and whether the sky looks so different that its mirror is to be painted anew. */
  bool turned = false, changed = false;
};
/** What a look asks of the finish (`flex::Look`), and the colour of its shade; colours as light. */
struct Finishing {
  double line = 0;
  Vec3 lineColor{};
  double lineOwn = 0, folds = 0, hollows = 0, corners = 0, opens = 0, bloom = 0, smear = 0, saturation = 0;
  Vec3 shadow{};
  /** Whether the look mixes pigments and the light of the shade in its own way; and whether it has a pen, light round the edge of things, or a contrast of its own. A shader may leave out what a look has not. */
  bool mixed = false, drawn = false;
  /** How much is seen of the colour that a surface's picture has, of its relief, and of the colour of a leaf's, each 0 to 1. */
  double grain = 1, relief = 1, leaf = 1;
};

// ---- the look of flat triangles --------------------------------------------------------------------------
/** The net its ground is cut from: squares along the side of a tile, and of a block, the least of it that is drawn by itself; metres along a square of level 0; the finest level and the last there is. */
struct FacetNet { double side = 0, block = 0, step = 0, finest = 0, highest = 0; };
/** A tile of it for the card. The numbers at its corners are told in `GroundFacets` (src/facet/ground.h). */
struct FacetGround {
  std::vector<float> at, to;
  std::vector<int16_t> normal;
  std::vector<uint8_t> grid, kind, other, lies, lands;
  std::vector<uint16_t> index;
  std::vector<double> blocks;
  double low = 0, high = 0;
};
/** A plant or a rock of triangles, told in `ThingFacets` (src/facet/things.h). */
struct FacetThing {
  std::vector<float> at;
  std::vector<uint8_t> sway;
  std::vector<int16_t> normal;
  std::vector<uint8_t> tint;
  std::vector<uint16_t> index;
  std::vector<double> paints;
  double wide = 0, high = 0;
  /** Whether another shape throws its shadow: a crown one can look into from below is closed for the sun. */
  bool open = false;
};
/** What stands in a plot of 64 metres: of which kind each thing is, by its place in `kinds`, and of a rock of what stone, and what ore it bears (one more than its place in `ores`, 0 for none); where it stands, how it is turned, how large it is, and what is told of it besides (`aboutOf`). */
struct FacetPlot {
  std::vector<std::string> kinds, stones, ores;
  std::vector<uint16_t> kind;
  std::vector<uint8_t> variant, stone, ore;
  std::vector<float> at, turn, scale, lean, tint, about;
};
/** Its sky: ways from the eye and not places, told in `SkyFacets` (src/facet/dome.h). */
struct FacetSky { std::vector<float> at, on; std::vector<uint16_t> index; };

// ---- what a body meets -----------------------------------------------------------------------------------
/** The water at a place. `kind`: `sea`, `lake`, `river` or `pool`; `of`: whose it is; `liquid`: what it is of. `depth` is from its level down to the bed, `flow` how it runs in plan, m/s, and `ice` how thick ice lies on it, metres: 0.1 bears a body, 0.4 a cart. */
struct Water { std::string kind, of, liquid; double level = 0, depth = 0; Vec2 flow{}; double ice = 0; };
/** Points in rows over a place: point (i, j) stands at `x + i * step`, `z + j * step` and is number `j * nx + i`. */
struct GroundGrid { double x = 0, z = 0, step = 1, nx = 0, nz = 0; };
/** A floor of the game's own: a bridge's deck, a jetty, a floor of a house. `surface`: what it is of; left out, boards. */
struct Floor { double y = 0; std::string on; std::optional<std::string> surface; };
/**
 * What a game has for a floor under a foot that comes down from height `from`, or nothing where it has none there or none that such a foot can step onto.
 * Where there is one it is the floor, though the ground be higher.
 */
using Floors = std::function<std::optional<Floor>(double x, double z, double from)>;
/**
 * What stops a body, as Flexitect tells it. `shape`: a `box` has `at`, the middle of its base, `size` and `yaw`; a `cylinder` `at`, `radius` and `height`; a `prism`,
 * which is a level slab, its `outline`, its top at `y`, and how `thick` it is.
 */
struct Collider {
  std::string shape;
  std::optional<Vec3> at, size;
  std::optional<double> yaw, radius, height;
  /** Polygons, each a ring and the rings of its holes. */
  std::vector<std::vector<std::vector<Vec2>>> outline;
  std::optional<double> y, thick;
  /** `post`: a trunk; `prop`: what is gone round; `wall`: an upright face of a work; `rail`: a hedge or a field's wall; `floor`: what is stood on and gone under. */
  std::string role;
  /** The thing, the work or the parcel it is of. */
  std::string of;
  /** Always 0: a land has no storeys. */
  double storey = 0;
  /** Of a prism that lies with a slope: how high its top is at each corner of the outline, where `y` has it level at the height of its middle. */
  std::vector<double> tops;
};
/** An edge one can get up onto: from `a` to `b` along its top, `inward` the level way onto it, `depth` metres of floor behind it. */
struct Ledge { Vec3 a{}, b{}; Vec2 inward{}; double depth = 0; std::string of; };
/** The place in plan (`rect`: least x and z, greatest x and z), and the least and greatest height in it, the bed of the sea too. */
struct Bounds { std::array<double, 4> rect{}; double low = 0, high = 0; };
/** Somewhere worth a name: a `summit`, `pass`, `spring`, `mouth`, `meeting`, `fall`, `ford`, `beach`, `cove`, `clearing`, `view`, `lake`, `headland`, `crossing`, or the `spawn`, of which there is always one. What `facing` and `size` say of each stands in docs/CONTRACT.md. */
struct Mark { std::string id, kind; Vec3 at{}; std::optional<Vec2> facing; double size = 0; std::optional<std::string> of; };
struct Gate { Vec2 at{}; double width = 0; };
/** A field, with what stands round it (`hedge`, `wall`, `ditch`, `trees`, `none`); `gates` are places in the outline that are open. */
struct Parcel { std::string id; std::vector<Vec2> outline; std::string crop, bounds; std::vector<Gate> gates; };
/** Rivers and lakes as a map draws them. */
struct MapRiver { std::string id, from; std::vector<Vec3> line; std::vector<double> width; std::string into; };
struct MapLake { std::string id; Vec2 middle{}; double level = 0, deep = 0, area = 0; };
/** Where a way comes to water and leaves a gap for a bridge. */
struct Crossing { std::string id, way, of; Vec3 at{}; double turn = 0, span = 0, wide = 0; Vec2 reach{}; double level = 0, deep = 0; };
/**
 * One thing that stands or lies on the land. `id`: `trees.3.-2.17`, or the name it was put there by; `kind`: a species, or a form of rock; `at`: where its foot is; `turn` about its upright, then leaned
 * along (`lean[0]`, 1, `lean[1]`); `tint`, 0 to 1: how old or dry it looks. `stone`: of a rock, the surface it is of; `ore`: what it bears, if it bears any: `copper`,
 * `tin`, `iron` or `flint` (one in six of the boulders, crags, outcrops and tors, by what goes with their stone).
 */
struct Standing { std::string id, layer, kind; double variant = 0; Vec3 at{}; double turn = 0, scale = 0; Vec2 lean{}; double tint = 0; std::optional<std::string> stone, ore; };
/** Rectangles in plan (least x and z, greatest x and z) in which the land may now be other than it was. */
using Dirty = std::vector<std::array<double, 4>>;
/** What a game is given once of a place, field by field in docs/CONTRACT.md. */
struct GameData {
  Bounds bounds;
  std::vector<Mark> marks;
  std::vector<Parcel> parcels;
  std::vector<MapRiver> rivers;
  std::vector<MapLake> lakes;
  std::vector<Crossing> crossings;
};

// ---- the questions ---------------------------------------------------------------------------------------
/** Plans a place. The same request gives the same model wherever it is asked for, to the last bit. */
Answer<Plan> planned(const Asked& request);
/** Holds a place on this thread and gives the number to ask for it by. `land`: with its land, which takes from a tenth of a second to some seconds; what only wants to know the moment needs none. */
Answer<double> hold(const std::string& model, bool land);
Answer<bool> letGo(double place);
/**
 * A land that was made, with its model. Nothing changes it, and any number of threads may hold it and ask at the same time, each by its own number.
 * It stays as long as anybody holds it: whoever made it may let go of it first, and may end.
 */
struct Made;
using MadePtr = std::shared_ptr<const Made>;
/** The land that this thread holds, to be handed to others. `quick`: with what the first question takes worked out for one who will `bring` it, some hundredths of a second that a thread that draws should not lose. */
Answer<MadePtr> made(double place, bool quick = false);
/** Holds a land that was made on whichever thread, which takes next to no time. What a land is made of (its heights, its rivers, what country is where) is in memory once however many hold it; what a thread works out from that to answer fast is its own. */
Answer<double> hold(const MadePtr& made);
/** Gives a place that is held without its land the land that another thread has made meanwhile. Its number stays. */
Answer<bool> bring(double place, const MadePtr& made);
Answer<Facts> facts(double place);
/** How high the ground is at a place, or the water that stands on it. */
Answer<double> heightOver(double place, double x, double z);
Answer<Pictures> pictures(double place);
/** What a sky is drawn from, the same over every place. Two bytes a point: a block of the heads of clouds, 64 points along each side, and the high clouds, 384 a side. The stars, six numbers each: the way to it, how bright and how warm it is, and when it twinkles. */
struct SkyPictures { std::vector<uint8_t> block, high; std::vector<float> stars; };
SkyPictures skyPictures();
/** Of the pictures the shore's alone: the one that another is made of when something is built. */
Answer<Field> shoreOf(double place);
Answer<HillShade> hillShade(double place, const Vec3& to);
/** The tiles that are seen from a place: ground at its finest to `near_` metres and woods painted from `far_` on, water by its own `wet`, where the sea is cut down to level `least`. */
Answer<Chosen> chosen(double place, const State& state, const Vec3& eye, double near_, double far_, double wet, double least);
/** Makes a tile that `chosen` asks for; nothing where there is nothing to see of it. Upright faces of what was built are not in it. */
Answer<std::optional<Ground>> ground(double place, const Seen& seen);
/** Makes a tile of water. What falls is not in it. */
Answer<Sheets> water(double place, const Tile& tile);
/** What a surface that lies on the ground is, at a time of the year: twenty numbers (`kindOf` and `turnOf` in src/paint/ground.h). */
Answer<std::vector<double>> kind(double place, const std::string& id, double year);
Answer<Surface> surface(double place, const std::string& id, double size, const std::string& look);
/** What the woods of each country look like from afar at a time of the year: four numbers to each of 64. */
Answer<std::vector<float>> woods(double place, double year, const std::string& look);
/**
 * What stands on the land, to be drawn (src/paint/things.h says each rule). `Fineness`: metres to which plants and rocks are at levels 0, 1 and 2, and to which trees are drawn at all;
 * metres to which there is grass, and how much of it, 0 to 1; and draws a frame may take.
 */
struct Fineness { Vec3 plants{}; double far = 0, grass = 0, thick = 0, calls = 0; };
/** A species, or a form of rock: metres across, high and deep of each variant; to how many metres it is at each level, how far off it is last seen, and whether it is a picture from the end of level 2 on; how many variants are told apart at each level; and of a tree, where it is bole and nothing else (how high, how thick), and of a tree and a bush 1 if it is bare in winter. */
struct Sort { std::vector<Vec3> size; Vec3 near{}; double far = 0; bool pictured = false; std::array<int, 3> variants{}; Vec3 bole{}; };
Answer<Sort> sortOf(const std::string& layer, const std::string& kind, const Fineness& fine);
/** The kinds of a layer that may stand somewhere in a place, by its rules. */
Answer<std::vector<std::string>> kindsIn(double place, const std::string& layer);
/** What stands in a plot of 64 m a side, plot (0, 0) with its least corner at the middle of the place. Each is turned about its upright first and leaned then. `stone` and `ore` are places in `stones` and `ores`, the second one more than that and 0 for none. `own`, 0 to 1: moss on a rock, how closely others stand round a tree, how much of the sky is shut out over a bush. */
struct Strewn {
  std::vector<std::string> kinds, stones, ores;
  std::vector<uint16_t> kind;
  std::vector<uint8_t> variant, stone, ore;
  std::vector<float> at, turn, scale, lean, tint, own;
  std::vector<uint32_t> number;
};
/** Of `trees`, `under`, `rocks` or `stones`. */
Answer<Strewn> strewn(double place, const std::string& layer, double px, double pz);
/** Grass or flowers of a square of a plot: 8 squares a side of `grass`, 4 of `small`, row by row. Kind by kind, and in each by the number a tuft goes by, the least first. `size`: how much wider and higher than the first variant each is; `ground`: the roots of the ground's colour at its foot. */
struct Tufts {
  struct Run { std::string kind; uint32_t from = 0, n = 0; };
  std::vector<Run> runs;
  std::vector<float> at, turn, scale, lean, size, tint, by;
  std::vector<uint8_t> variant, ground;
  double low = 0, high = 0;
};
Answer<Tufts> tufts(double place, const std::string& layer, double px, double pz, double square, double thick, const std::string& look);
/** A thing's shape in a look, a part to each paint. Colours of a paint are sRGB as `#rrggbb`; `turns`: in spring, summer, autumn and winter, nothing where it is not there. `through`: how much light comes through it and what that does to its red, green and blue; `leafy`: as through a leaf; `lines`: how much of a drawn look's lines are drawn round it. */
struct Shape {
  struct Paint { std::string color, kind; std::optional<std::string> varies, surface, picture; std::vector<std::optional<std::string>> turns; bool both = false, leafy = false; double rough = 0, metal = 0, lines = 1; std::array<double, 4> through{}; };
  struct Part { Paint paint; std::vector<float> position, normal, color, uv, sway; std::vector<uint32_t> index; };
  std::vector<Part> parts;
};
/** Of a plant, or of a rock of a stone, by the ore it bears if it bears any. */
Answer<Shape> shape(double place, const std::string& layer, const std::string& kind, double variant, const std::string& stone, const std::string& ore, double lod, const std::string& look);
/** Of what turns with the year (`Light::year`): whether any of it is there, on the earliest of its plants or on the latest, and whether all of it is. */
struct Leaves { bool any = true, all = true; };
Leaves leavesNow(const std::vector<std::optional<std::string>>& turns, double year);
/** The picture a leaf is cut from, and its halves down to one point: colour and what is cut away, and which way it faces. */
struct Leaf { struct Level { uint32_t side = 0; std::vector<uint8_t> color, ways; }; std::vector<Level> levels; };
Answer<Leaf> leaf(double place, const std::string& picture, double size, const std::string& look);
/** What a surface is as something else than ground is made of it: metres its picture covers, whether it is laid on from three sides, and its mean colour, sRGB. */
struct Coat { double metres = 1; bool boxed = false; std::string color; };
Answer<Coat> coatOf(const std::string& surface);

Answer<State> stateAt(double place, const Begins& from);
/** The state some seconds later. */
Answer<State> later(double place, const State& state, double seconds, const Passing& how);
/** Settles a state for the one frame that is drawn at it. `low`: how low the land goes (`Facts`); `few`: how many trains of waves a point of the screen reckons with. */
Answer<Moment> moment(double place, const State& state, const std::string& look, double low, const Eye& from, double few);
Answer<Finishing> finishing(double place, const std::string& look);
/**
 * What is in the air at a moment, or nothing: rain, snow, hail, dust, ash, spores or embers, and what floats in water. It fills a box that goes with the eye and wraps round it. Where each drop and flake is follows from the state alone.
 * It is asked with: `at` what it all goes on round, the eye; `calls` draws a frame of this machine may take; `under` the colour of the water the eye is in, if it is; for a camera without perspective, metres a side of a box all of its picture is within, the middle of that, and how much larger what falls is shown.
 */
struct FallAsk { struct Flat { double box = 0; Vec3 at{}; double large = 1; }; Vec3 at{}; double calls = 0; std::optional<Vec3> under; std::optional<Flat> flat; };
/** (src/paint/fall.h says what each number is) */
struct Falling {
  struct Splash { double many = 0, wide = 0, size = 0; bool hail = false; Vec2 at{}; double hides = 0; };
  struct Sheets { double many = 0, wide = 0; Vec2 far{}; double hides = 0; Vec3 hue{}; };
  std::string what;
  double many = 0;
  Vec3 near{}, far{};
  double box = 0, wider = 1;
  Vec3 goes{};
  double size = 0, long_ = 0, sway = 0, form = 0, drawn = 0, hides = 0;
  bool open = true;
  double turns = 0, clock = 0;
  Vec3 hue{};
  std::optional<Splash> splash;
  std::optional<Sheets> sheets;
};
Answer<std::optional<Falling>> falling(double place, const State& state, const std::string& look, const FallAsk& ask);
/** Where each of all there can be is in its box, 0 to 1 along x, y and z, and a number of its own: four numbers each. */
Answer<std::vector<float>> fallSeeds(double place);
/** A small map of the ground round a place, four numbers a point: the ground or the water that is highest there, how high a roof over it is, whether it is water, and how high the trees over it are with how shut they stand as what is over a whole number. Where it begins, and how wide and deep it is. */
struct Landing { double points = 0; std::vector<float> data; Vec2 from{}; double wide = 0; };
Answer<Landing> landingAt(double place, double x, double z, double cell);
/** Whether a look is of flat triangles, each of one colour: such a one is drawn from what follows and from no picture. */
Answer<bool> isFacets(double place, const std::string& look);
Answer<FacetNet> facetNet(double place);
/** A tile of its ground, of any level from `finest` on and anywhere: past the place's edge the country goes on. */
Answer<FacetGround> facetGround(double place, const Tile& tile);
Answer<FacetSky> facetSky(bool shut = false);
/** The cloth of small triangles that lies over all of it, told in `ShardCloth` (src/facet/shards.h): four bytes a pixel, `side` of them a row; and how many ways between two of its points it is wide, and which of its last two numbers says of a pixel that it is itself the middle (one more: the next pixel is). */
struct FacetCloth { std::vector<uint8_t> data; double side = 0, wide = 0, here = 0; };
Answer<FacetCloth> facetCloth(double side);
/** The water of the same tile, told in `WaterFacets` (src/facet/water.h): no vertices where there is none. */
struct FacetWater { std::vector<float> at, to, depth, flow; std::vector<uint8_t> grid, kind, around, trees; std::vector<uint16_t> index; std::vector<double> blocks; double low = 0, high = 0; };
Answer<FacetWater> facetWater(double place, const Tile& tile);
/** What comes down where its rivers fall, all of it, told in `FallFacets` (src/facet/falls.h): every three corners are a triangle. */
struct FacetFalls { std::vector<float> at, mid, way, down; std::vector<uint8_t> tone; std::vector<double> each; };
Answer<FacetFalls> facetFalls(double place);
/** What stands in a plot, of a layer: `trees`, `under`, `rocks`, `stones`, `small` or `grass`. Anywhere, past the edge of the place too. */
Answer<FacetPlot> facetPlot(double place, const std::string& layer, double px, double pz);
/** One of them, as a look has it: at levels 0 to 2, and 3 for the least there is; 4 and 5 are what throws the shadow of one that is `open`, at levels 1 and 2. */
Answer<FacetThing> facetThing(double place, const std::string& layer, const std::string& kind, double variant, const std::string& stone, const std::string& look, double lod, const std::string& ore = {});
/** Of the pictures the clouds' alone, by which they shade the land. */
Answer<std::vector<uint8_t>> cloudShade(double place);
/** The surfaces there are, by the number that `kind` has of each. */
const std::vector<std::string>& surfaces();
/** From where on, of the metres to which plants are drawn, the woods of a tile are painted: they begin to rise there, and stand by the second. */
Answer<Vec2> woodsFrom();

// What a game asks of the land for its rules. None of it asks for a view or a graphics card, and all of it is the same number to the last bit wherever the library runs.
/** How high the ground is at a place, as it is walked and as it is drawn near by; the bed where there is water. */
Answer<double> groundAt(double place, double x, double z);
/** The water at a place, or nothing where it is dry; with a state, as its tide, flood and frost have it. */
Answer<std::optional<Water>> waterAt(double place, double x, double z, const std::optional<State>& state = {});
/** The two at many places in one call: how high the ground is, and the level of the water or nothing where it is dry. */
Answer<std::vector<double>> groundOver(double place, const GroundGrid& grid);
Answer<std::vector<std::optional<double>>> waterOver(double place, const GroundGrid& grid, const std::optional<State>& state = {});
/**
 * How high a body stands at a place, that comes from height `from`: on the highest of the ground, what bears it (a rock, a log) and, with a state, ice that bears, that is
 * no more than a step of 0.35 m over `from`; and on the ground wherever that is higher. Without `from`, the highest there is. `own`: the game's own floors, which come before all of these.
 */
Answer<double> floorAt(double place, double x, double z, double from = std::numeric_limits<double>::infinity(), const std::optional<State>& state = {}, const Floors& own = {});
/** What stops a body, and what one can get up onto, in a rectangle (least x and z, greatest x and z): all that comes into it, each once. */
Answer<std::vector<Collider>> collidersIn(double place, const std::array<double, 4>& rect);
Answer<std::vector<Ledge>> ledgesIn(double place, const std::array<double, 4>& rect);
/** What stands and lies within `radius` metres of a place (1000 at the most), the nearest first. `layers`: which of `trees`, `under`, `rocks`, `stones`, `small`, `grass`; left out, all of them. */
Answer<std::vector<Standing>> thingsNear(double place, double x, double z, double radius, const std::vector<std::string>& layers = {});
/** The thing of an id, as `Collider.of` and `thingsNear` have it, or nothing if it does not stand there now. */
Answer<std::optional<Standing>> thingOf(double place, const std::string& id);
/**
 * Takes away what is in the list and brings back what no longer is: always the whole list, each entry with the thing's layer and its `at` in plan as it was told. An entry takes the one thing of its
 * layer that is nearest, within half a metre. The place keeps its number, and is changed for this thread alone: others do the same with theirs, or take what `made` hands on after this.
 */
Answer<Dirty> setGone(double place, const std::vector<AskedGone>& gone);
/**
 * The same for what a game builds or puts there: its whole list of works as JSON, as `Asked.works` has it, and with the same land for it. What the place came with (the work named `place`: an arch, an iceberg)
 * stays, unless the list has one of that name. If a work cannot be laid it says why, and nothing is changed.
 */
Answer<Dirty> setWorks(double place, const std::string& works);
/** The model of a place as it is now, with what was built and what is gone, to be stored: `hold` makes the same land of it again. */
Answer<std::string> modelOf(double place);
/** What a game is given once: bounds, marks with the place one begins at, fields and their gates, rivers and lakes for a map. The first time takes some tenths of a second. */
Answer<GameData> derive(double place);

/** Any of these as JSON, and back: false for a text that is none. */
#define FLEXENV_JSON(T) std::string json(const T& o); bool read(const std::string& text, T& o);
FLEXENV_JSON(CountryStandRocks) FLEXENV_JSON(CountryStandStones) FLEXENV_JSON(CountryStand) FLEXENV_JSON(Country) FLEXENV_JSON(AskedLook) FLEXENV_JSON(Constraint)
FLEXENV_JSON(AskedWatersSaid) FLEXENV_JSON(AskedWatersHeld) FLEXENV_JSON(AskedWaters) FLEXENV_JSON(AskedHeavensBodies) FLEXENV_JSON(AskedHeavens) FLEXENV_JSON(Region)
FLEXENV_JSON(AskedGone) FLEXENV_JSON(AskedState) FLEXENV_JSON(AskedClimateWind) FLEXENV_JSON(AskedClimate) FLEXENV_JSON(AskedUse) FLEXENV_JSON(Asked)
FLEXENV_JSON(ReportSoft) FLEXENV_JSON(Report) FLEXENV_JSON(Plan) FLEXENV_JSON(Facts) FLEXENV_JSON(Field) FLEXENV_JSON(Pictures) FLEXENV_JSON(HillShade)
FLEXENV_JSON(Weather) FLEXENV_JSON(StateWind) FLEXENV_JSON(State) FLEXENV_JSON(Begins) FLEXENV_JSON(Passing) FLEXENV_JSON(Tile) FLEXENV_JSON(Seen) FLEXENV_JSON(Wet)
FLEXENV_JSON(Over) FLEXENV_JSON(Chosen) FLEXENV_JSON(Ground) FLEXENV_JSON(Sheet) FLEXENV_JSON(Sheets) FLEXENV_JSON(Surface) FLEXENV_JSON(Eye) FLEXENV_JSON(Light)
FLEXENV_JSON(Told) FLEXENV_JSON(Body) FLEXENV_JSON(Overhead) FLEXENV_JSON(Moment) FLEXENV_JSON(Finishing) FLEXENV_JSON(Water) FLEXENV_JSON(GroundGrid) FLEXENV_JSON(Floor) FLEXENV_JSON(Collider) FLEXENV_JSON(Ledge)
FLEXENV_JSON(Bounds) FLEXENV_JSON(Mark) FLEXENV_JSON(Gate) FLEXENV_JSON(Parcel) FLEXENV_JSON(MapRiver) FLEXENV_JSON(MapLake) FLEXENV_JSON(Crossing) FLEXENV_JSON(GameData)
FLEXENV_JSON(Standing) FLEXENV_JSON(FacetNet) FLEXENV_JSON(FacetGround) FLEXENV_JSON(FacetSky) FLEXENV_JSON(FacetCloth) FLEXENV_JSON(FacetWater) FLEXENV_JSON(FacetFalls) FLEXENV_JSON(FacetThing) FLEXENV_JSON(FacetPlot)
#undef FLEXENV_JSON

/** Makes the library ready, which the first call does otherwise: some hundredths of a second. */
void start();
/** Lets go of every place that is held on this thread. A thread that ends does it by itself, but not where MinGW's GCC built it: there it has to ask for this, or its places stay in memory. What was handed out stays. */
void leave();

}  // namespace flexenv
