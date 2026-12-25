// What a project asks for. Every parameter is free (left out: drawn from the ranges the place and the world give), ranged
// ([lo, hi]: picked within) or pinned (a value: kept). A pin on the map is kept exactly, or refused with why.
#pragma once
#include "model.h"

namespace env {

using Param = std::variant<double, bool, Str, V2>;

namespace constraint {
/** A summit here, this high; a lake here; ground here that is level enough to build on (`radius` round it), a spring's or a river's way. */
struct Peak { static constexpr std::string_view place = "peak"; V2 at{}; Opt<double> height, radius; Opt<bool> soft; };
struct Lake { static constexpr std::string_view place = "lake"; V2 at{}; double radius = 0; Opt<bool> soft; };
struct River { static constexpr std::string_view place = "river"; Ring line; Opt<double> width; Opt<bool> soft; };
struct Clearing { static constexpr std::string_view place = "clearing"; V2 at{}; double radius = 0; Opt<bool> soft; };
/** No `water`, no `trees` or nothing `steep` (over `slope` degrees) inside an outline. */
struct Forbid { Str forbid; Ring within; Opt<double> slope; Opt<bool> soft; };
FIELDS(Peak, place, at, height, radius, soft)
FIELDS(Lake, place, at, radius, soft)
FIELDS(River, place, line, width, soft)
FIELDS(Clearing, place, at, radius, soft)
FIELDS(Forbid, forbid, within, slope, soft)
}  // namespace constraint
using Constraint = OneOf<constraint::Peak, constraint::Lake, constraint::River, constraint::Clearing, constraint::Forbid>;

/** Of each of these, only what is said: it is laid over what the place and the world give. */
struct SomeStand { Opt<double> close; Opt<Shares> trees, under; Opt<double> thick; Opt<Shares> small, grass; Opt<double> sward; Opt<Stand::Loose> rocks, stones; };
struct SomeClimate { Opt<double> warmth, swing, rain, latitude; Opt<Blows> wind; };
struct SomeHeavens { Opt<double> air; Opt<Str> day, edge, dusk; Opt<double> tilt, hours, days, gravity; Opt<List<Heavens::Body>> bodies; };
struct SomeUse { Opt<double> share, parcel; Opt<Shares> crops; Opt<Str> bounds, lay; };
struct SomeBegins { Opt<double> day, hour; Opt<Str> weather; };
FIELDS(SomeStand, close, trees, under, thick, small, grass, sward, rocks, stones)
FIELDS(SomeClimate, warmth, swing, rain, latitude, wind)
FIELDS(SomeHeavens, air, day, edge, dusk, tilt, hours, days, gravity, bodies)
FIELDS(SomeUse, share, parcel, crops, bounds, lay)
FIELDS(SomeBegins, day, hour, weather)

/** Which country, where weather alone should not say: only these biomes, with changes to what they grow, other rock, other land use. */
struct CountrySaid { Opt<List<Str>> biomes; Opt<SomeStand> stand; Opt<Str> stone; };
FIELDS(CountrySaid, biomes, stand, stone)
/** A part of a place that is other country: inside an outline, that frays over so many metres. `warmth` and `rain` are added to the place's. */
struct Region { CountrySaid country; Str id; Ring outline; Opt<double> fade, warmth, rain; };
FIELDS_WITH(Region, country, id, outline, fade, warmth, rain)

/**
 * What its water is, how far one sees into it, and how readily streams and lakes are found (`Waters`). `said` are rivers whose way you say,
 * from where each begins (outside the place, if it comes in) to where it ends, and `held` lakes whose place you say: they stand in place
 * of the place's own, and are laid as they are. Where one cannot be, or may move the land about it to be there at all, ask for it as a
 * constraint, which is tried and refused with the reason.
 */
struct WatersSaid {
  struct Said { Opt<Str> id; Ring line; double width = 0; Opt<double> depth; };
  struct Held { Opt<Str> id; V2 at{}; double radius = 0; Opt<double> level; };
  Opt<Liquid> of;
  Opt<double> clear;
  Opt<Str> tint;
  Opt<double> rivers, lakes;
  Opt<List<Said>> said;
  Opt<List<Held>> held;
};
FIELDS(WatersSaid::Said, id, line, width, depth)
FIELDS(WatersSaid::Held, id, at, radius, level)
FIELDS(WatersSaid, of, clear, tint, rivers, lakes, said, held)

struct Request {
  /** What kind of place: an id of `PLACES`. Left out, the world's own (a fjord for the north, dunes for the caravans), drawn by the seed. */
  Opt<Str> place;
  /** A world by name (`norse`, `medieval`, `scifi`): the same words Flexoid and Flexitect are asked by. One that is not there is refused. */
  Opt<Str> world;
  /** More ages, cultures and genres to be written in `Model.tags` after the world's own, for whoever reads the model. They choose nothing: place, weather, plants and fields go by the world. */
  Opt<List<Str>> tags;
  Opt<double> seed;
  /** Metres along each side, 64 (a glade) to 16384; or along x and along z. */
  Opt<std::variant<double, V2>> size;
  Opt<Named<Param>> params;
  Opt<SomeClimate> climate;
  Opt<CountrySaid> country;
  /** Parts of the place that are other country, later ones over earlier. */
  Opt<List<Region>> zones;
  Opt<WatersSaid> waters;
  Opt<Str> beyond;
  /** The sky of another world: one of `HEAVENS` by name, or what differs from Earth's. Left out, that of the world asked for. */
  Opt<std::variant<Str, SomeHeavens>> heavens;
  /** Metres between points of the walked ground, 0.5, 1 or 2; left out, by the size. */
  Opt<double> step;
  Opt<List<Constraint>> constraints;
  /** Fields and hedges; `false` for wild land whatever the world. */
  Opt<std::variant<bool, SomeUse>> use;
  Opt<List<Work>> works;
  /** Things of the land that are gone from the beginning, as `Model.gone` has them: what a player felled, told to the same request again. */
  Opt<List<Gone>> gone;
  /** How it is drawn, by id of `LOOKS`, with sliders and colours of your own over it. */
  Opt<std::variant<Str, LookSaid>> look;
  Opt<SomeBegins> state;
};
FIELDS(Request, place, world, tags, seed, size, params, climate, country, zones, waters, beyond, heavens, step, constraints, use, works, gone, look, state)

struct Report {
  struct Soft { Constraint constraint; bool met = false; Opt<Str> why; };
  /** What the world, the place and the seed chose, as it ended up. */
  Named<Slider> chose;
  /** How often something was rolled again, and what failed. */
  int attempts = 0;
  List<Str> rolled;
  List<Soft> soft;
};
FIELDS(Report::Soft, constraint, met, why)
FIELDS(Report, chose, attempts, rolled, soft)
struct Planned { std::shared_ptr<const Model> model; Report report; };
FIELDS(Planned, model, report)

/** A request that cannot be met, or works that cannot be laid: each conflict says what stood in the way. */
struct PlanError : Refused {
  List<Str> conflicts;
  explicit PlanError(List<Str> all, const Str& what = "This request cannot be met") : Refused(what + ":\n  - " + join(all, "\n  - ")), conflicts(std::move(all)) {}
};

}  // namespace env
