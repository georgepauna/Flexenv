#include "../include/flexenv.h"
#include "catalogue/places.h"
#include "facet/dome.h"
#include "facet/falls.h"
#include "facet/ground.h"
#include "facet/shards.h"
#include "facet/things.h"
#include "facet/water.h"
#include "flora/index.h"
#include "flora/trees/index.h"
#include "game/index.h"
#include "json.h"
#include "kept.h"
#include "land/index.h"
#include "look/index.h"
#include "mesh/around.h"
#include "rocks/ore.h"
#include "mesh/country.h"
#include "mesh/ground.h"
#include "mesh/sheets.h"
#include "mesh/tile.h"
#include "paint/index.h"
#include "plan.h"
#include "planning/check.h"
#include "rng.h"
#include "rocks/index.h"
#include "rocks/ore.h"
#include "scatter/index.h"
#include "sky/index.h"
#include "sky/tint.h"
#include "surface/index.h"

namespace flexenv {

// ---- as JSON ---------------------------------------------------------------------------------------------
/** What is asked for: of that a list or names with nothing in them are not told at all. */
template <class T> inline constexpr bool ASKED = false;
#define ASKED_FIELDS(T, ...) FIELDS(T, __VA_ARGS__) template <> inline constexpr bool ASKED<T> = true;
FIELDS(CountryStandRocks, share, of)
FIELDS(CountryStandStones, share, of)
ASKED_FIELDS(CountryStand, close, trees, under, thick, small, grass, sward, rocks, stones)
ASKED_FIELDS(Country, biomes, stand, stone)
ASKED_FIELDS(AskedLook, id, set, paints)
ASKED_FIELDS(Constraint, place, at, height, radius, soft, line, width, forbid, within, slope)
FIELDS(AskedWatersSaid, id, line, width, depth)
FIELDS(AskedWatersHeld, id, at, radius, level)
ASKED_FIELDS(AskedWaters, of, clear, tint, rivers, lakes, said, held)
FIELDS(AskedHeavensBodies, id, kind, size, color, light, lag, rings, fixed)
ASKED_FIELDS(AskedHeavens, air, day, edge, dusk, tilt, hours, days, gravity, bodies)
ASKED_FIELDS(Region, id, outline, fade, warmth, rain, biomes, stand, stone)
FIELDS(AskedGone, layer, at)
FIELDS(AskedState, day, hour, weather)
FIELDS(AskedClimateWind, to, speed)
FIELDS(AskedClimate, warmth, swing, rain, latitude, wind)
ASKED_FIELDS(AskedUse, share, parcel, crops, bounds, lay)
ASKED_FIELDS(Asked, works, beyond, country, look, constraints, place, waters, size, world, heavens, zones, gone, state, seed, tags, climate, step, use, params)
FIELDS(ReportSoft, constraint, met, why)
FIELDS(Report, chose, attempts, rolled, soft)
FIELDS(Plan, model, report)
FIELDS(Facts, size, low, high, step, side, top, around, open, highest, beds)
FIELDS(Field, wide, high, data, by)
FIELDS(Pictures, blots, crowns, foam, clouds, shore, country, ripples, chop)
FIELDS(HillShade, points, data, from, wide)
FIELDS(Weather, cloud, dark, falls, hard, sight, lies, haze, tints, wind, gusts, thunder)
FIELDS(StateWind, to, speed)
FIELDS(State, time, day, hour, weather, wind, run, drift, tide, flood, snow, wet, ice, frost)
FIELDS(Begins, day, hour, weather)
FIELDS(Passing, hoursPerSecond, wander)
FIELDS(Tile, level, i, j)
FIELDS(Seen, tile, country, wood)
FIELDS(Wet, tile, seams)
FIELDS(Over, level, depth, calm)
FIELDS(Chosen, ground, water, over)
FIELDS(Ground, position, normal, above, morph, share, over, lies, lands, wood, index, palette, box, step, side, low, high)
FIELDS(Sheet, position, depth, flow, of, index, rims)
FIELDS(Sheets, here, open)
FIELDS(Surface, deep, color, detail)
FIELDS(Eye, at, over)
FIELDS(Light, sunTo, sun, secondTo, second, above, below, fog, glow, hue, thick, thins, floor, exposure, film, wind, speed, gusts, run, drowned, level, murk, underColor, underFades, snow, line, wet, pools, seed, year, drift, cloudFrom, cloudTakes)
FIELDS(Told::Body, kind, rings, seen, to, right, up, color, lamp, size, bright)
FIELDS(Told, uShade, uShadowTint, uMore, uGrade, uPoster, uExpose, uAbove, uBelow, uLine, uGround, uShore, uWaves, uWaveAgo, uWaveTime, uFoam, uSurf, uSteep, uIceAt, uTint, uShadeOf, uTakes, uDrops, uWeed, uWind, uRun, uTide, uFlood, uFrost, uTo, uLight, uSkyRay, uSkyMie, uSkyLost, uSkyNight, uSkyEdge, uSkyMore, uSkyMost, uOwnDay, uOwnEdge, uOwnDusk, uZenith, uHorizon, uGlow, uNight, uTurn, uHidden, uCloudLit, uCloudShade, uCloudHigh, uHigh, uCloud, bodies, mood)
FIELDS(Body, id, kind, to, color, size, full, rings)
FIELDS(Overhead, lit, shade, shut, dark, bodies, stars, aurora, turned, falls, hard, haze)
FIELDS(Moment, light, told, overhead, turned, changed)
FIELDS(Finishing, line, lineColor, lineOwn, folds, hollows, corners, opens, bloom, smear, saturation, shadow, mixed, drawn)
FIELDS(Water, kind, of, liquid, level, depth, flow, ice)
FIELDS(GroundGrid, x, z, step, nx, nz)
FIELDS(Floor, y, on, surface)
ASKED_FIELDS(Collider, shape, at, size, yaw, radius, height, outline, y, thick, role, of, storey, tops)
FIELDS(Ledge, a, b, inward, depth, of)
FIELDS(Bounds, rect, low, high)
FIELDS(Mark, id, kind, at, facing, size, of)
FIELDS(Gate, at, width)
FIELDS(Parcel, id, outline, crop, bounds, gates)
FIELDS(MapRiver, id, from, line, width, into)
FIELDS(MapLake, id, middle, level, deep, area)
FIELDS(Crossing, id, way, of, at, turn, span, wide, reach, level, deep)
FIELDS(GameData, bounds, marks, parcels, rivers, lakes, crossings)
FIELDS(Standing, id, layer, kind, variant, at, turn, scale, lean, tint, stone, ore)
FIELDS(FacetNet, side, block, step, finest, highest)
FIELDS(FacetGround, at, to, normal, grid, kind, other, lies, lands, index, blocks, low, high)
FIELDS(FacetSky, at, on, index)
FIELDS(FacetCloth, data, side, wide, here)
FIELDS(FacetFalls, at, mid, way, down, tone, each)
FIELDS(FacetWater, at, to, depth, flow, grid, kind, around, trees, index, blocks, low, high)
FIELDS(FacetThing, at, sway, normal, tint, index, paints, wide, high)
FIELDS(FacetPlot, kinds, stones, ores, kind, variant, stone, ore, at, turn, scale, lean, tint, about)

// (found by env::toJson and env::fromJson for what is of this namespace)
template <class T> void write(std::string& out, const Named<T>& x) {
  env::few::Writer w{out};
  out += '{';
  for (const auto& [name, v] : x) w(name, v);
  out += '}';
}
template <class T> void read(const env::Json& j, Named<T>& x) {
  if (j.kind != env::Json::Object) throw env::Refused("JSON has something else where names should be");
  x.clear();
  for (const auto& [name, v] : j.names) x.emplace_back(name, env::fromJson<T>(v));
}
struct Asker {
  env::few::Writer to;
  template <class T> void operator()(std::string_view name, const T& x) {
    // (an outline is asked for with whatever it has: without it nobody could say what is wrong)
    if constexpr (requires { x.empty(); } && !std::is_same_v<T, std::string>) if (x.empty() && !(name == "outline" && std::is_same_v<T, std::vector<Vec2>>)) return;
    to(name, x);
  }
};
template <class T> requires ASKED<T> void write(std::string& out, const T& x) { out += '{', eachField(Asker{{out}}, x), out += '}'; }

template <class T> std::string toldOf(const T& o) {
  std::string out;
  if constexpr (ASKED<T>) write(out, o);
  else out = env::toJson(o);
  return out;
}
#define FLEXENV_JSON(T) \
  std::string json(const T& o) { return toldOf(o); } \
  bool read(const std::string& text, T& o) { try { o = env::fromJson<T>(text); return true; } catch (const std::exception&) { return false; } }
FLEXENV_JSON(CountryStandRocks) FLEXENV_JSON(CountryStandStones) FLEXENV_JSON(CountryStand) FLEXENV_JSON(Country) FLEXENV_JSON(AskedLook) FLEXENV_JSON(Constraint)
FLEXENV_JSON(AskedWatersSaid) FLEXENV_JSON(AskedWatersHeld) FLEXENV_JSON(AskedWaters) FLEXENV_JSON(AskedHeavensBodies) FLEXENV_JSON(AskedHeavens) FLEXENV_JSON(Region)
FLEXENV_JSON(AskedGone) FLEXENV_JSON(AskedState) FLEXENV_JSON(AskedClimateWind) FLEXENV_JSON(AskedClimate) FLEXENV_JSON(AskedUse) FLEXENV_JSON(Asked)
FLEXENV_JSON(ReportSoft) FLEXENV_JSON(Report) FLEXENV_JSON(Plan) FLEXENV_JSON(Facts) FLEXENV_JSON(Field) FLEXENV_JSON(Pictures) FLEXENV_JSON(HillShade)
FLEXENV_JSON(Weather) FLEXENV_JSON(StateWind) FLEXENV_JSON(State) FLEXENV_JSON(Begins) FLEXENV_JSON(Passing) FLEXENV_JSON(Tile) FLEXENV_JSON(Seen) FLEXENV_JSON(Wet)
FLEXENV_JSON(Over) FLEXENV_JSON(Chosen) FLEXENV_JSON(Ground) FLEXENV_JSON(Sheet) FLEXENV_JSON(Sheets) FLEXENV_JSON(Surface) FLEXENV_JSON(Eye) FLEXENV_JSON(Light)
FLEXENV_JSON(Told) FLEXENV_JSON(Body) FLEXENV_JSON(Overhead) FLEXENV_JSON(Moment) FLEXENV_JSON(Finishing) FLEXENV_JSON(Water) FLEXENV_JSON(GroundGrid) FLEXENV_JSON(Floor) FLEXENV_JSON(Collider) FLEXENV_JSON(Ledge)
FLEXENV_JSON(Bounds) FLEXENV_JSON(Mark) FLEXENV_JSON(Gate) FLEXENV_JSON(Parcel) FLEXENV_JSON(MapRiver) FLEXENV_JSON(MapLake) FLEXENV_JSON(Crossing) FLEXENV_JSON(GameData)
FLEXENV_JSON(Standing) FLEXENV_JSON(FacetNet) FLEXENV_JSON(FacetGround) FLEXENV_JSON(FacetSky) FLEXENV_JSON(FacetCloth) FLEXENV_JSON(FacetWater) FLEXENV_JSON(FacetFalls) FLEXENV_JSON(FacetThing) FLEXENV_JSON(FacetPlot)

struct Made {
  /** (nobody asks this one itself: each who holds it takes one apart from it) */
  env::LandPtr land;
  /** One that was asked already, for whoever is first to bring it. */
  mutable std::mutex shut;
  mutable env::LandPtr quick;
};

namespace {
// ---- what a thread holds ---------------------------------------------------------------------------------
struct Held {
  std::shared_ptr<const env::Model> model;
  env::LandPtr land;
  /** What was worked out once: the hills under the sun's sweep, and the paint of each look's leaves. */
  std::optional<env::paint::Hills> hills;
  std::map<std::string, env::Named<env::Paint>> leaves;
  /** What the hills' shade and the painted sky were last asked for at. */
  env::P3 sun{9, 9, 9};
  std::vector<double> mood;
  /** The state that was last asked by, and what the rules make of it. */
  std::optional<State> at;
  std::optional<env::Now> now;
};
std::map<int, Held>& held() { static thread_local flexitect::in::Kept<std::map<int, Held>> mine; return mine(); }
thread_local int last = 0;
Held& of(double place) {
  if (const auto h = held().find(static_cast<int>(place)); h != held().end()) return h->second;
  throw env::Refused("no place " + env::text(place) + " on this thread");
}
const env::Land& landOf(double place) {
  if (const env::LandPtr& land = of(place).land) return *land;
  throw env::Refused("place " + env::text(place) + " was held without its land");
}
/** Whether a look is of flat triangles, each of one colour. */
bool facets(const env::Look& l) { return l.facet && l.leaves == "shards"; }
/** A look by its name, or for none the place's own. Only what is drawn as it is. */
env::Look looked(const Held& h, const std::string& name) {
  env::Look l = name.empty() ? env::lookOf(h.model->look) : env::lookOf(name);
  if (facets(l)) return l;
  if (l.surface != "real" || l.shade != "real" || l.water != "real" || l.sky != "real" || l.facet) throw env::Refused("the look \"" + l.id + "\" is not drawn by Vulkan yet: there are real, natural and faceted");
  return l;
}
/** What `ask` gives, or what it says is wrong. */
template <class F> auto answered(F ask) -> Answer<decltype(ask())> {
  try { return {ask(), {}}; }
  catch (const std::exception& e) { return {{}, e.what()}; }
}

// ---- between the core's words and these ------------------------------------------------------------------
std::vector<float> floats(const env::Floats& f) { return {f.begin(), f.end()}; }
template <class C> std::vector<double> numbers(const C& c) { return {c.begin(), c.end()}; }
env::Tile tileOf(const Tile& t) { return {.level = static_cast<int>(t.level), .i = static_cast<int>(t.i), .j = static_cast<int>(t.j)}; }
Tile told(const env::Tile& t) { return {double(t.level), double(t.i), double(t.j)}; }
env::Weather weatherOf(const Weather& w) { return {.cloud = w.cloud, .dark = w.dark, .falls = w.falls, .hard = w.hard, .sight = w.sight, .lies = w.lies, .haze = w.haze, .tints = w.tints, .wind = w.wind, .gusts = w.gusts, .thunder = w.thunder}; }
Weather told(const env::Weather& w) { return {.cloud = w.cloud, .dark = w.dark, .falls = w.falls, .hard = w.hard, .sight = w.sight, .lies = w.lies, .haze = w.haze, .tints = w.tints, .wind = w.wind, .gusts = w.gusts, .thunder = w.thunder}; }
env::State stateOf(const State& s) {
  env::State o{.time = s.time, .day = s.day, .hour = s.hour, .weather = weatherOf(s.weather), .run = s.run, .drift = s.drift, .tide = s.tide, .flood = s.flood, .snow = s.snow, .wet = s.wet, .ice = s.ice, .frost = s.frost};
  if (s.wind) o.wind = env::Blows{s.wind->to, s.wind->speed};
  return o;
}
State told(const env::State& s) {
  State o{.time = s.time, .day = s.day, .hour = s.hour, .weather = told(s.weather), .run = s.run, .drift = s.drift, .tide = s.tide, .flood = s.flood, .snow = s.snow, .wet = s.wet, .ice = s.ice, .frost = s.frost};
  if (s.wind) o.wind = StateWind{s.wind->to, s.wind->speed};
  return o;
}
/** A moment as the rules go by it, worked out again only when it is another. */
const env::Now* momentOf(double place, const std::optional<State>& s) {
  if (!s) return nullptr;
  Held& h = of(place);
  if (h.at != s) h.now = env::sky::now(*h.model, stateOf(*s)), h.at = s;
  return &*h.now;
}
Water told(const env::Water& w) { return {.kind = w.kind, .of = w.of, .liquid = w.liquid, .level = w.level, .depth = w.depth, .flow = w.flow, .ice = w.ice}; }
Collider told(const env::Collider& c) {
  Collider o{.role = c.role, .of = c.of, .storey = double(c.storey)};
  if (const auto* b = c.solid.as<env::BoxSolid>()) o.shape = b->shape, o.at = b->at, o.size = b->size, o.yaw = b->yaw;
  if (const auto* r = c.solid.as<env::CylinderSolid>()) o.shape = r->shape, o.at = r->at, o.radius = r->radius, o.height = r->height;
  if (const auto* p = c.solid.as<env::PrismSolid>()) o.shape = p->shape, o.outline = p->outline, o.y = p->y, o.thick = p->thick;
  if (c.tops) o.tops = *c.tops;
  return o;
}
Standing told(const env::Standing& s) { return {.id = s.id, .layer = s.layer, .kind = s.kind, .variant = double(s.variant), .at = s.at, .turn = s.turn, .scale = s.scale, .lean = s.lean, .tint = s.tint, .stone = s.stone, .ore = s.ore}; }
/** A layer that there is. */
const std::string& layerOf(const std::string& layer) {
  if (!env::includes(env::scatter::LAYERS(), layer)) throw env::Refused("there is no layer \"" + layer + "\": there are " + env::join(env::scatter::LAYERS(), ", "));
  return layer;
}
/** Puts the land as it is now under the place's number. */
Dirty changed(Held& h, env::Changed&& to) {
  h.land = std::move(to.land), h.model = h.land->model;
  return {to.dirty.begin(), to.dirty.end()};
}
/** As many points as a grid has, if it is one that can be asked for. */
std::size_t pointsOf(const GroundGrid& g) {
  if (!(g.nx >= 1 && g.nz >= 1 && g.nx * g.nz <= 1 << 28) || !env::isInteger(g.nx) || !env::isInteger(g.nz)) throw env::Refused("a grid has whole numbers of points, one at the least and 2^28 at the most, not " + env::text(g.nx) + " by " + env::text(g.nz));
  return static_cast<std::size_t>(g.nx) * static_cast<std::size_t>(g.nz);
}
Sheet told(const env::mesh::Sheet& s) { return {floats(s.position), floats(s.depth), floats(s.flow), floats(s.of), s.index, s.rims}; }
}  // namespace

// ---- a place ---------------------------------------------------------------------------------------------
Answer<Plan> planned(const Asked& request) {
  return answered([&] {
    env::Json ask = env::parseJson(json(request));
    if (request.works) {
      // (as JSON of their own, and what is wrong with them said last)
      std::erase_if(ask.names, [](const auto& e) { return e.first == "works"; });
      ask.names.push_back({"works", env::parseJson(*request.works)});
    }
    const env::Planned p = env::plan(ask);
    return Plan{env::toJson(*p.model), env::fromJson<Report>(env::toJson(p.report))};
  });
}
Answer<double> hold(const std::string& model, bool land) {
  return answered([&] {
    Held h{.model = std::make_shared<const env::Model>(env::fromJson<env::Model>(model))};
    if (land) h.land = env::land::shape(h.model);
    held().emplace(++last, std::move(h));
    return double(last);
  });
}
Answer<bool> letGo(double place) { held().erase(static_cast<int>(place)); return {true, {}}; }
Answer<MadePtr> made(double place, bool quick) {
  return answered([&]() -> MadePtr {
    const auto m = std::make_shared<Made>();
    m->land = env::land::apart(landOf(place));
    if (quick) m->quick = env::land::apart(*m->land), env::land::groundAt(*m->quick, 0, 0), env::land::waterAt(*m->quick, 0, 0);
    return m;
  });
}
Answer<double> hold(const MadePtr& made) {
  return answered([&] {
    if (!made) throw env::Refused("no land was handed over");
    Held h{.land = env::land::apart(*made->land)};
    h.model = h.land->model;
    held().emplace(++last, std::move(h));
    return double(last);
  });
}
Answer<bool> bring(double place, const MadePtr& made) {
  return answered([&] {
    if (!made) throw env::Refused("no land was handed over");
    Held& h = of(place);
    {
      const std::lock_guard in(made->shut);
      h.land = std::exchange(made->quick, nullptr);
    }
    if (!h.land) h.land = env::land::apart(*made->land);
    h.model = h.land->model, h.hills.reset(), h.leaves.clear();
    return true;
  });
}

Answer<Facts> facts(double place) {
  return answered([&] {
    const env::Land& l = landOf(place);
    return Facts{.size = l.model->size, .low = l.low, .high = l.high, .step = l.step, .side = env::land::LATTICE * l.step, .top = double(env::mesh::topLevel(l, true)), .around = env::mesh::aroundOf(l), .open = env::mesh::opens(l), .highest = env::paint::highest(l), .beds = env::paint::bedsOf(l)};
  });
}
Answer<double> heightOver(double place, double x, double z) {
  return answered([&] {
    const env::Land& land = landOf(place);
    const auto water = env::land::waterAt(land, x, z);
    return env::max(env::land::groundAt(land, x, z), water ? water->level : -1e9);
  });
}
namespace {
template <class At> Field fieldOf(int wide, int high, double cell, At at) {
  Field f{.wide = double(wide), .high = double(high), .data = std::vector<float>(static_cast<std::size_t>(wide) * high * 2), .by = {1 / (wide * cell), 1 / (high * cell), 0.5, 0.5}};
  for (int k = 0; k < wide * high; k++) { const env::V2 v = at(k); f.data[k * 2] = static_cast<float>(v[0]), f.data[k * 2 + 1] = static_cast<float>(v[1]); }
  return f;
}
Field shoreIn(const env::Land& land, const std::vector<double>& trees) {
  env::Floats up(land.nx * land.nz);
  env::paint::standing(land, {0, 0, land.nx, land.nz}, up);
  const env::Floats far = env::paint::shoreFar(land, up);
  return fieldOf(land.nx, land.nz, land.cell, [&](int k) { const std::size_t kind = land.kind[k]; return env::V2{far[k], up[k] + (far[k] < 0 && kind < trees.size() ? trees[kind] : 0)}; });
}
}  // namespace
Answer<Field> shoreOf(double place) { return answered([&] { const env::Land& land = landOf(place); return shoreIn(land, env::paint::treesOf(*land.model)); }); }
Answer<Pictures> pictures(double place) {
  return answered([&] {
    const env::Land& land = landOf(place);
    const env::Model& model = *land.model;
    const std::vector<double> trees = env::paint::treesOf(model);
    env::paint::Noises n = env::paint::noises();
    Pictures p{.blots = std::move(n.blots), .crowns = std::move(n.crowns), .foam = env::paint::foamPicture(), .clouds = env::paint::cloudPicture().data};
    p.ripples = floats(env::paint::trainsOf(model, env::paint::RIPPLE, "ripples")), p.chop = floats(env::paint::trainsOf(model, env::paint::CHOP, "chop"));
    p.shore = shoreIn(land, trees);
    if (const auto& b = land.beyond) p.country = fieldOf(b->nx, b->nz, b->cell, [&](int k) { return env::V2{0, env::paint::countryHigh(land, trees, k)}; });
    return p;
  });
}
SkyPictures skyPictures() {
  SkyPictures p{.block = env::paint::cloudBlock(), .high = env::paint::highPicture()};
  const env::paint::StarField stars = env::paint::starField();
  for (std::size_t i = 0; i < stars.at.size(); i += 3) for (const env::Floats* f : {&stars.at, &stars.of}) for (std::size_t k = 0; k < 3; k++) p.stars.push_back((*f)[i + k]);
  return p;
}
Answer<HillShade> hillShade(double place, const Vec3& to) {
  return answered([&] {
    using env::paint::SWEEP;
    Held& h = of(place);
    if (!h.hills) h.hills = env::paint::hillsOf(landOf(place));
    env::Floats data(SWEEP * SWEEP * 2);
    env::paint::shadeOfHills(h.hills->high, SWEEP, SWEEP, h.hills->wide, to, data);
    const double all = h.hills->long_ + h.hills->wide;
    return HillShade{double(SWEEP), floats(data), -all / 2, all};
  });
}

// ---- what is seen of it ----------------------------------------------------------------------------------
Answer<Chosen> chosen(double place, const State& state, const Vec3& eye, double near_, double far_, double wet, double least) {
  return answered([&] {
    const env::Land& land = landOf(place);
    const env::Now n = env::sky::now(*land.model, stateOf(state));
    const auto tiles = env::mesh::waterTiles(land, eye, wet, static_cast<int>(least));
    const auto sides = env::mesh::seams(tiles);
    Chosen out;
    for (const env::paint::Seen& s : env::paint::groundSeen(land, eye, near_, far_)) out.ground.push_back({told(s.tile), s.country, s.wood});
    for (std::size_t i = 0; i < tiles.size(); i++) out.water.push_back({told(tiles[i]), double(sides[i])});
    if (const auto w = env::land::waterAt(land, eye[0], eye[2], &n)) out.over = Over{w->level, w->depth, n.lying.frozen > 0 && env::sky::frozenAt(land, eye[0], eye[2], n) > 0.02 ? 1 : env::sky::calmOver(land, eye[0], eye[2])};
    return out;
  });
}
namespace {
/** Metres that the woods painted on a tile may rise over its ground. */
constexpr double WOODED = 36;
}  // namespace
Answer<std::optional<Ground>> ground(double place, const Seen& seen) {
  return answered([&]() -> std::optional<Ground> {
    const env::Land& land = landOf(place);
    const env::Tile tile = tileOf(seen.tile);
    std::optional<env::mesh::GroundTile> made = seen.country ? env::mesh::countryTile(land, tile, true) : env::mesh::groundTile(land, tile, {.wood = seen.wood, .past = true});
    if (!made) return {};
    env::mesh::GroundTile& t = *made;
    const env::Rect box = env::mesh::tileRect(land, tile);
    const double step = env::land::stepOf(land, tile) * (seen.country ? 2 : 1), side = env::round((box[2] - box[0]) / step);
    if (t.wood) env::paint::massed(t, static_cast<int>(side) + 1, box[0], box[1], step);
    Ground g{.position = floats(t.position), .normal = std::move(t.normal), .above = std::move(t.above), .morph = floats(t.morph), .share = std::move(t.share), .over = std::move(t.over), .lies = std::move(t.lies), .lands = std::move(t.place)};
    if (t.wood) g.wood = std::move(*t.wood);
    std::visit([&](const auto& index) { g.index.assign(index.begin(), index.end()); }, t.index);
    g.palette = std::move(t.palette), g.box = box, g.step = step, g.side = side, g.low = t.low, g.high = t.high + (t.wood ? WOODED : 0);
    return g;
  });
}
Answer<Sheets> water(double place, const Tile& tile) {
  return answered([&] {
    const env::mesh::Sheets s = env::mesh::sheetsOf(landOf(place), tileOf(tile));
    Sheets out;
    if (s.here) out.here = told(*s.here);
    if (s.open) out.open = told(*s.open);
    return out;
  });
}
Answer<std::vector<double>> kind(double place, const std::string& id, double year) {
  return answered([&] {
    const auto& look = of(place).model->look;
    std::vector<double> out = numbers(env::paint::kindOf(id, look.paints ? look.paints->find(id) : nullptr));
    for (const double v : env::paint::turnOf(id, year)) out.push_back(v);
    return out;
  });
}
Answer<Surface> surface(double place, const std::string& id, double size, const std::string& look) {
  return answered([&] {
    landOf(place);
    env::SurfaceMaps m = env::surface::surfaceMaps(id, {.size = static_cast<int>(size), .style = looked(of(place), look).surface});
    return Surface{m.deep, std::move(m.color), std::move(m.detail)};
  });
}

// ---- what stands on it -----------------------------------------------------------------------------------
namespace {
env::paint::Fineness fineOf(const Fineness& f) { return {f.plants, f.far, f.grass, f.thick, f.calls}; }
/** How it is drawn at its edge too, where the country goes on. */
env::StrewnPtr strewnAt(double place, const std::string& layer, double px, double pz) { return env::mesh::strewAround(landOf(place), layerOf(layer), static_cast<int>(px), static_cast<int>(pz)); }
std::vector<uint8_t> bytes(const env::Opt<env::Bytes>& b) { return b ? *b : std::vector<uint8_t>(); }
}  // namespace
Answer<Sort> sortOf(const std::string& layer, const std::string& kind, const Fineness& fine) {
  return answered([&] {
    const env::paint::Sizes s = env::paint::sizesOf(layerOf(layer), kind);
    const env::paint::Ranges r = env::paint::rangesOf(layer, s.high, fineOf(fine));
    return Sort{s.size, r.near, r.far, r.pictured, env::paint::variantsOf(layer, fineOf(fine)), layer == "trees" ? env::paint::boleOf(kind) : layer == "under" ? Vec3{0, 0, env::flora::speciesOf(kind).leaves[3] ? 0.0 : 1.0} : Vec3{}};
  });
}
Answer<std::vector<std::string>> kindsIn(double place, const std::string& layer) { return answered([&] { return env::paint::kindsIn(*of(place).model, layerOf(layer)); }); }
Answer<Strewn> strewn(double place, const std::string& layer, double px, double pz) {
  return answered([&] {
    const env::StrewnPtr made = strewnAt(place, layer, px, pz);
    const env::Strewn& s = *made;
    Strewn o{.kinds = s.kinds, .kind = s.kind, .variant = s.variant, .stone = bytes(s.stone), .ore = bytes(s.ore), .at = floats(s.at), .turn = floats(s.turn), .scale = floats(s.scale), .lean = floats(s.lean), .tint = floats(s.tint), .own = floats(env::paint::ownOf(landOf(place), s)), .number = s.number};
    if (s.stones) o.stones = *s.stones;
    for (const auto& x : env::rocks::ORES()) o.ores.push_back(x.id);
    return o;
  });
}
Answer<Tufts> tufts(double place, const std::string& layer, double px, double pz, double square, double thick, const std::string& look) {
  return answered([&] {
    const std::string grass = looked(of(place), look).grass;
    Tufts o;
    if (grass == "none" && layer == "grass") return o;
    const env::StrewnPtr s = strewnAt(place, layer, px, pz);
    const env::V2 h = env::paint::heightsIn(*s, static_cast<int>(square));
    if (h[0] > h[1]) return o;
    env::paint::Tufts t = env::paint::tuftsIn(landOf(place), *s, static_cast<int>(square), {.blades = grass == "blades", .thick = thick});
    for (const env::paint::Run& r : t.runs) o.runs.push_back({s->kinds[r.kind], static_cast<uint32_t>(r.from), static_cast<uint32_t>(r.n)});
    o.at = floats(t.at), o.turn = floats(t.turn), o.scale = floats(t.scale), o.lean = floats(t.lean), o.size = floats(t.size), o.tint = floats(t.tint), o.by = floats(t.by), o.variant = std::move(t.variant), o.ground = std::move(t.ground), o.low = h[0], o.high = h[1];
    return o;
  });
}
Answer<Shape> shape(double place, const std::string& layer, const std::string& kind, double variant, const std::string& stone, const std::string& ore, double lod, const std::string& look) {
  return answered([&] {
    const env::Look l = looked(of(place), look);
    const int v = static_cast<int>(variant), level = static_cast<int>(lod);
    env::Mesh m = layerOf(layer) == "rocks" || layer == "stones" ? env::rocks::rockMesh(kind, v, stone, {.look = l, .lod = level, .ore = ore.empty() ? env::Opt<env::Str>() : ore}) : env::flora::plantMesh(kind, v, {.look = l, .lod = level});
    Shape o;
    for (env::Group& g : m.groups) for (auto& [name, b] : g.parts) {
      const env::Paint& p = *m.paints.find(name);
      Shape::Part part{.paint = {.color = p.color, .kind = p.kind, .varies = p.varies, .surface = p.surface, .picture = p.picture, .both = p.both.value_or(false)}, .position = floats(b.position), .normal = floats(b.normal), .color = floats(b.color), .uv = floats(b.uv)};
      const env::paint::Nature n = env::paint::natureOf(p.kind, p.picture);
      part.paint.leafy = n.leafy, part.paint.rough = n.rough, part.paint.metal = n.metal, part.paint.lines = n.lines, part.paint.through = n.through;
      if (p.turns) part.paint.turns.assign(p.turns->begin(), p.turns->end());
      if (b.sway) part.sway = floats(*b.sway);
      if (b.index) part.index = std::move(*b.index);
      else for (uint32_t i = 0; i < part.position.size() / 3; i++) part.index.push_back(i);
      o.parts.push_back(std::move(part));
    }
    return o;
  });
}
Leaves leavesNow(const std::vector<std::optional<std::string>>& turns, double year) {
  if (turns.size() < 4) return {};
  const env::paint::Leaves l = env::paint::leavesNow({turns[0], turns[1], turns[2], turns[3]}, year);
  return {l.any, l.all};
}
Answer<Leaf> leaf(double place, const std::string& picture, double size, const std::string& look) {
  return answered([&] {
    Leaf o;
    for (env::LeafPicture& p : env::surface::leafMips(env::surface::leafPicture(picture, {.size = static_cast<int>(size), .style = looked(of(place), look).surface}))) o.levels.push_back({static_cast<uint32_t>(p.size), std::move(p.color), std::move(p.ways)});
    return o;
  });
}
Answer<Coat> coatOf(const std::string& surface) { return answered([&] { const env::SurfaceInfo& i = env::surface::surfaceInfo(surface); return Coat{i.metres, i.on == "ground", i.color}; }); }

Answer<std::vector<float>> woods(double place, double year, const std::string& look) {
  return answered([&] {
    Held& h = of(place);
    landOf(place);
    auto known = h.leaves.find(look);
    if (known == h.leaves.end()) {
      env::Named<env::Paint> leaves;
      const env::Look l = looked(h, look);
      for (std::size_t n = 0; n < h.model->kinds.size() && n < env::paint::KINDS; n++) for (const auto& tree : h.model->kinds[n].stand.trees) if (!leaves.has(tree.first)) {
        const env::Mesh m = env::flora::plantMesh(tree.first, 0, {.look = l, .lod = 2});
        const env::Paint* p = m.paints.find("leaves");
        leaves[tree.first] = p ? *p : m.paints.front().second;
      }
      known = h.leaves.emplace(look, std::move(leaves)).first;
    }
    env::Floats out(env::paint::KINDS * 4);
    env::paint::woodColors(*h.model, year, known->second, out);
    return floats(out);
  });
}

// ---- the look of flat triangles --------------------------------------------------------------------------
Answer<bool> isFacets(double place, const std::string& look) { return answered([&] { return facets(looked(of(place), look)); }); }
Answer<FacetNet> facetNet(double place) { return answered([&] { const env::Land& l = landOf(place); return FacetNet{env::facet::SIDE, env::facet::BLOCK, l.step, double(env::facet::finestOf(l)), env::facet::HIGHEST}; }); }
Answer<FacetGround> facetGround(double place, const Tile& tile) {
  return answered([&] {
    env::facet::GroundFacets g = env::facet::groundFacets(landOf(place), tileOf(tile));
    return FacetGround{.at = floats(g.at), .to = floats(g.to), .normal = std::move(g.normal), .grid = std::move(g.grid), .kind = std::move(g.kind), .other = std::move(g.other), .lies = std::move(g.lies), .lands = std::move(g.place), .index = std::move(g.index), .blocks = numbers(g.blocks), .low = g.low, .high = g.high};
  });
}
Answer<FacetWater> facetWater(double place, const Tile& tile) {
  return answered([&] {
    env::facet::WaterFacets w = env::facet::waterFacets(landOf(place), tileOf(tile));
    return FacetWater{.at = floats(w.at), .to = floats(w.to), .depth = floats(w.depth), .flow = floats(w.flow), .grid = std::move(w.grid), .kind = std::move(w.kind), .around = std::move(w.around), .trees = std::move(w.trees), .index = std::move(w.index), .blocks = numbers(w.blocks), .low = w.low, .high = w.high};
  });
}
Answer<FacetFalls> facetFalls(double place) { return answered([&] { env::facet::FallFacets f = env::facet::fallFacets(landOf(place)); return FacetFalls{floats(f.at), floats(f.mid), floats(f.way), floats(f.down), std::move(f.tone), std::move(f.each)}; }); }
Answer<FacetSky> facetSky(bool shut) { return answered([&] { env::facet::SkyFacets s = env::facet::skyFacets(shut); return FacetSky{floats(s.at), floats(s.on), std::move(s.index)}; }); }
Answer<FacetCloth> facetCloth(double side) { return answered([&] { return FacetCloth{env::facet::shardCloth(static_cast<int>(side)).data, side, double(env::facet::CLOTH), double(env::facet::HERE)}; }); }
Answer<FacetPlot> facetPlot(double place, const std::string& layer, double px, double pz) {
  return answered([&] {
    const env::Land& land = landOf(place);
    layerOf(layer);
    const env::StrewnPtr s = env::mesh::strewAround(land, layer, static_cast<int>(px), static_cast<int>(pz));
    std::vector<std::string> ores;
    for (const auto& o : env::rocks::ORES()) ores.push_back(o.id);
    return FacetPlot{.kinds = s->kinds, .stones = s->stones ? *s->stones : std::vector<std::string>(), .ores = std::move(ores), .kind = s->kind, .variant = s->variant, .stone = s->stone ? *s->stone : std::vector<uint8_t>(), .ore = s->ore ? *s->ore : std::vector<uint8_t>(), .at = floats(s->at), .turn = floats(s->turn), .scale = floats(s->scale), .lean = floats(s->lean), .tint = floats(s->tint), .about = floats(env::facet::aboutOf(land, *s))};
  });
}
Answer<FacetThing> facetThing(double place, const std::string& layer, const std::string& kind, double variant, const std::string& stone, const std::string& look, double lod, const std::string& ore) {
  return answered([&] {
    const env::Look l = looked(of(place), look);
    const bool rock = layer == "rocks" || layer == "stones";
    const int v = static_cast<int>(variant), of = static_cast<int>(lod), at = of > 3 ? of - 3 : std::min(of, 2);
    const env::Mesh m = rock ? env::rocks::rockMesh(kind, v, stone, {.look = l, .lod = at, .ore = ore.empty() ? env::Opt<env::Str>() : env::Opt<env::Str>(ore)}) : env::flora::plantMesh(kind, v, {.look = l, .lod = at, .shade = of > 3});
    env::facet::ThingFacets t = of == env::facet::LEAST ? env::facet::farFacets(m, env::hash(v, kind)) : env::facet::thingFacets(m, rock);
    return FacetThing{.at = floats(t.at), .sway = std::move(t.sway), .normal = std::move(t.normal), .tint = std::move(t.tint), .index = std::move(t.index), .paints = std::move(t.paints), .wide = t.wide, .high = t.high, .open = !rock && env::flora::trees::showsBoughs(env::flora::speciesOf(kind), v, l)};
  });
}
Answer<std::vector<uint8_t>> cloudShade(double place) { return answered([&] { of(place); return env::paint::cloudPicture().data; }); }
const std::vector<std::string>& surfaces() { return env::surface::SURFACE_IDS(); }

// ---- its moments -----------------------------------------------------------------------------------------
Answer<State> stateAt(double place, const Begins& from) {
  return answered([&] {
    env::sky::StateLike s{.day = from.day, .hour = from.hour};
    if (from.weather) s.weather = *from.weather;
    return told(env::sky::stateOf(*of(place).model, s));
  });
}
Answer<State> later(double place, const State& state, double seconds, const Passing& how) {
  return answered([&] { return told(env::sky::advance(*of(place).model, stateOf(state), seconds, {.hoursPerSecond = how.hoursPerSecond, .wander = how.wander.value_or(false)})); });
}
Answer<Moment> moment(double place, const State& state, const std::string& look, double low, const Eye& from, double few) {
  return answered([&] {
    namespace paint = env::paint;
    namespace sky = env::sky;
    Held& h = of(place);
    const env::Model& model = *h.model;
    const env::Look l = looked(h, look);
    const env::Now n = sky::now(model, stateOf(state));
    const env::Daylight& d = n.light;
    const env::Wind& w = n.wind;
    const env::Lying& y = n.lying;
    if (model.waters.of == "lava" || model.waters.of == "tar") throw env::Refused(model.waters.of + " is not drawn by Vulkan yet");
    const double floor = env::max(0, low);
    const paint::LookTold t = paint::lookTold(l);
    const paint::ShadeTold shade = paint::shadeTold(l, n, floor);
    const paint::CloudsTold clouds = paint::cloudsTold(model, n);
    const paint::SkyTold up = paint::skyTold(model, l, n, shade.fill);
    const paint::SwellTold swell = paint::swellTold(n, static_cast<int>(few));
    const paint::LiquidTold liquid = paint::liquidTold(model);
    const paint::SkyLights lamps = paint::skyLights(n);
    const paint::Wash wash = paint::reachOf(n);
    const env::Sky& s = d.sky;
    const Vec3 &eye = from.at, none{};
    const std::optional<Over>& over = from.over;
    std::vector<double> mood = paint::skyMood(n);

    Moment m{.turned = paint::hasMoved(h.sun, d.to), .changed = !paint::sameMood(mood, h.mood)};
    if (m.turned) h.sun = d.to;
    if (m.changed) h.mood = std::move(mood);

    Light& o = m.light;
    o.sunTo = d.to, o.sun = d.sun, o.above = paint::paled(d.above), o.below = d.below, o.fog = up.fog, o.glow = up.glow, o.hue = d.fog.hue;
    if (!d.others.empty()) o.secondTo = d.others[0].to, o.second = d.others[0].sun;
    o.thick = d.fog.dense * l.haze, o.thins = d.fog.thins, o.floor = floor, o.exposure = d.expose * l.bright, o.film = l.tone == "film";
    o.wind = w.to, o.speed = w.speed, o.gusts = w.gusts, o.run = w.run;
    o.drowned = over && eye[1] < over->level + sky::waveAt(n, eye[0], eye[2], over->calm) && eye[1] > over->level - over->depth;
    o.level = over ? over->level : 0, o.murk = d.under.dense, o.underColor = d.under.color, o.underFades = d.under.fades;
    o.snow = y.snow, o.line = y.line, o.wet = y.wet, o.pools = y.pools, o.seed = env::hash(model.seed, "snowline"), o.year = y.year;
    o.drift = clouds.drift, o.cloudFrom = clouds.cloud[0], o.cloudTakes = clouds.cloud[3];

    Overhead& v = m.overhead;
    v.lit = d.cloud.lit, v.shade = d.cloud.shade, v.shut = clouds.cloud[1], v.dark = clouds.cloud[2], v.stars = d.stars, v.aurora = d.aurora, v.turned = sky::starsTurn(model, n.state), v.falls = n.state.weather.falls, v.hard = n.state.weather.hard;
    if (const auto& haze = n.state.weather.haze) v.haze = env::sky::lightOf(*haze);
    for (const auto& b : d.bodies) v.bodies.push_back({.id = b.id, .kind = b.kind, .to = b.to, .color = b.color, .size = b.size, .full = b.full, .rings = b.rings.value_or(false)});

    Told& u = m.told;
    // (the haze is in how thick the air is told to be)
    u.uShade = numbers(t.shade), u.uShadowTint = {t.tint[0], t.tint[1], t.tint[2], shade.tinted}, u.uMore = {shade.fill, l.rim, 0, 0}, u.uGrade = {t.grade[0], t.grade[1], t.grade[2], 1}, u.uPoster = t.poster;
    u.uExpose = d.expose, u.uAbove = d.above, u.uBelow = d.below, u.uLine = {t.line[0] / d.expose, t.line[1] / d.expose, t.line[2] / d.expose};
    u.uGround = {l.grain, l.relief, 1, 0}, u.uShore = {wash.level, wash.reach, 0};
    u.uWaves = floats(swell.table), u.uWaveAgo = floats(swell.ago), u.uWaveTime = sky::waveTime(n), u.uFoam = numbers(swell.foam), u.uSurf = swell.surf, u.uSteep = swell.steep;
    u.uIceAt = floats(paint::icesOf(model, n, 11)), u.uTint = liquid.tint, u.uShadeOf = numbers(liquid.shade), u.uTakes = numbers(liquid.takes), u.uDrops = paint::dropsOf(n), u.uWeed = paint::weedOf(model, n);
    u.uWind = {w.to[0], w.to[1], w.speed, w.gusts}, u.uRun = w.run - env::floor(w.run / sky::GUST_LOOP) * sky::GUST_LOOP, u.uTide = state.tide.value_or(0), u.uFlood = state.flood.value_or(0), u.uFrost = paint::frostTold(n);
    u.uTo = {lamps.to[0], lamps.to[1]}, u.uLight = {lamps.light[0], lamps.light[1]};
    u.uSkyRay = s.ray, u.uSkyMie = s.mie, u.uSkyLost = s.lost, u.uSkyNight = s.night, u.uSkyEdge = s.edge, u.uSkyMore = {s.ozone, s.gain, s.own ? s.own->low : 0, s.own ? 1.0 : 0.0}, u.uSkyMost = s.most;
    u.uOwnDay = s.own ? s.own->day : none, u.uOwnEdge = s.own ? s.own->edge : none, u.uOwnDusk = s.own ? s.own->dusk : none, u.uZenith = up.zenith, u.uHorizon = up.horizon, u.uGlow = up.glow;
    u.uNight = numbers(up.night), u.uTurn = {up.turn.begin(), up.turn.end()}, u.uHidden = {up.hidden.begin(), up.hidden.end()}, u.uCloudLit = up.lit, u.uCloudShade = up.shade, u.uCloudHigh = up.high, u.uHigh = up.veils, u.uCloud = numbers(clouds.cloud), u.mood = numbers(paint::cloudMood(n));
    for (const paint::BodyTold& b : up.bodies) u.bodies.push_back({.kind = b.kind, .rings = b.rings, .seen = b.seen, .to = b.to, .right = b.right, .up = b.up, .color = b.color, .lamp = b.lamp, .size = b.size, .bright = b.bright});
    return m;
  });
}
Answer<Finishing> finishing(double place, const std::string& look) {
  return answered([&] {
    const env::Look l = looked(of(place), look);
    const bool film = l.tone == "film";
    return Finishing{.line = l.line, .lineColor = env::sky::lightOf(l.lineColor), .lineOwn = l.lineOwn, .folds = 0.5, .hollows = facets(l) ? 0 : 0.85, .corners = film ? 0.16 : 0.05, .opens = film ? 0.9 : 0.35, .bloom = l.bloom, .smear = l.smear, .saturation = l.saturation, .shadow = env::sky::lightOf(l.shadow),
                     .mixed = l.poster != 0 || l.saturation != 1 || l.warm != 0 || l.shadowed != 0 || l.fill != 0, .drawn = l.rim != 0 || l.hatch != 0 || l.contrast != 1, .grain = l.grain, .relief = l.relief, .leaf = l.surface == "real" ? 1 : env::max(l.grain, 0.5)};
  });
}
// ---- what a body meets -----------------------------------------------------------------------------------
Answer<double> groundAt(double place, double x, double z) { return answered([&] { return env::land::groundAt(landOf(place), x, z); }); }
Answer<std::optional<Water>> waterAt(double place, double x, double z, const std::optional<State>& state) {
  return answered([&]() -> std::optional<Water> {
    const auto w = env::land::waterAt(landOf(place), x, z, momentOf(place, state));
    return w ? std::optional(told(*w)) : std::nullopt;
  });
}
Answer<std::vector<double>> groundOver(double place, const GroundGrid& g) {
  return answered([&] {
    const env::Land& land = landOf(place);
    std::vector<double> out(pointsOf(g));
    std::size_t k = 0;
    for (int j = 0; j < g.nz; j++) for (int i = 0; i < g.nx; i++) out[k++] = env::land::groundAt(land, g.x + i * g.step, g.z + j * g.step);
    return out;
  });
}
Answer<std::vector<std::optional<double>>> waterOver(double place, const GroundGrid& g, const std::optional<State>& state) {
  return answered([&] {
    const env::Land& land = landOf(place);
    const env::Now* now = momentOf(place, state);
    std::vector<std::optional<double>> out(pointsOf(g));
    std::size_t k = 0;
    for (int j = 0; j < g.nz; j++) for (int i = 0; i < g.nx; i++, k++) if (const auto w = env::land::waterAt(land, g.x + i * g.step, g.z + j * g.step, now)) out[k] = w->level;
    return out;
  });
}
Answer<double> floorAt(double place, double x, double z, double from, const std::optional<State>& state, const Floors& own) {
  return answered([&] {
    env::Floors mine;
    if (own) mine = [&](double x, double z, double from) -> env::Opt<env::Floor> {
      auto f = own(x, z, from);
      return f ? env::Opt<env::Floor>(env::Floor{f->y, std::move(f->on), std::move(f->surface)}) : std::nullopt;
    };
    return env::game::floorAt(landOf(place), x, z, from, momentOf(place, state), mine);
  });
}
Answer<std::vector<Collider>> collidersIn(double place, const std::array<double, 4>& rect) {
  return answered([&] {
    std::vector<Collider> out;
    for (const env::Collider& c : env::game::collidersIn(landOf(place), env::Rect(rect))) out.push_back(told(c));
    return out;
  });
}
Answer<std::vector<Ledge>> ledgesIn(double place, const std::array<double, 4>& rect) {
  return answered([&] {
    std::vector<Ledge> out;
    for (const env::Ledge& l : env::game::ledgesIn(landOf(place), rect)) out.push_back({.a = l.a, .b = l.b, .inward = l.inward, .depth = l.depth, .of = l.of});
    return out;
  });
}
Answer<GameData> derive(double place) { return answered([&] { return env::fromJson<GameData>(env::toJson(env::game::derive(landOf(place)))); }); }

// ---- what stands on it, and what was built and taken away --------------------------------------------------
Answer<std::vector<Standing>> thingsNear(double place, double x, double z, double radius, const std::vector<std::string>& layers) {
  return answered([&] {
    const env::Land& land = landOf(place);
    if (!(radius >= 0 && radius <= 1000) || !(env::abs(x) <= 1e6) || !(env::abs(z) <= 1e6)) throw env::Refused("things are asked for within 0 to 1000 metres of a place, not " + env::text(radius) + " of " + env::text(x) + ", " + env::text(z));
    struct Near { double far; Standing thing; };
    std::vector<Near> all;
    for (const std::string& layer : layers) layerOf(layer);
    for (const std::string& layer : env::scatter::LAYERS()) if (layers.empty() || std::find(layers.begin(), layers.end(), layer) != layers.end())
      for (const env::Standing& s : env::scatter::thingsNear(land, layer, x, z, radius)) all.push_back({(s.at[0] - x) * (s.at[0] - x) + (s.at[2] - z) * (s.at[2] - z), told(s)});
    std::stable_sort(all.begin(), all.end(), [](const Near& a, const Near& b) { return a.far < b.far; });
    std::vector<Standing> out;
    for (Near& n : all) out.push_back(std::move(n.thing));
    return out;
  });
}
Answer<std::optional<Standing>> thingOf(double place, const std::string& id) {
  return answered([&]() -> std::optional<Standing> {
    const auto s = env::scatter::thingOf(landOf(place), id);
    return s ? std::optional(told(*s)) : std::nullopt;
  });
}
Answer<Dirty> setGone(double place, const std::vector<AskedGone>& gone) {
  return answered([&] {
    const env::Land& land = landOf(place);
    env::List<env::Gone> all;
    for (const AskedGone& g : gone) {
      if (!std::isfinite(g.at[0]) || !std::isfinite(g.at[1])) throw env::Refused("what is gone from " + env::text(g.at[0]) + ", " + env::text(g.at[1]) + " is nowhere");
      all.push_back({layerOf(g.layer), g.at});
    }
    return changed(of(place), env::land::withGone(land, all));
  });
}
Answer<Dirty> setWorks(double place, const std::string& works) {
  return answered([&] {
    const env::Land& land = landOf(place);
    const env::Json said = env::parseJson(works);
    if (auto wrong = env::planning::wrongWorks(said, land.model->size); !wrong.empty()) throw env::PlanError(std::move(wrong), "These works cannot be laid");
    auto all = env::fromJson<env::List<env::Work>>(said);
    // (what the place came with, a landmark arch or an iceberg, is no work of the game's: it stays, as it is there whatever a request says)
    const auto own = [](const env::Work& w) { return w.id == "place"; };
    if (!env::some(all, own)) for (const env::Work& w : env::filter(land.model->works, own)) all.insert(all.begin(), w);
    Held& h = of(place);
    Dirty dirty = changed(h, env::land::withWorks(land, all));
    h.hills.reset();
    return dirty;
  });
}
Answer<std::string> modelOf(double place) { return answered([&] { return env::toJson(*of(place).model); }); }

Answer<std::optional<Falling>> falling(double place, const State& state, const std::string& look, const FallAsk& ask) {
  return answered([&]() -> std::optional<Falling> {
    const Held& h = of(place);
    const env::State s = stateOf(state);
    env::paint::FallAsk o{.at = ask.at, .calls = ask.calls, .look = looked(h, look), .under = ask.under};
    if (ask.flat) o.flat = env::paint::FallAsk::Flat{ask.flat->box, ask.flat->at, ask.flat->large};
    const auto f = env::paint::fallOf(s, env::sky::windOf(*h.model, s), o);
    if (!f) return {};
    Falling t{.what = f->what, .many = f->many, .near = f->near, .far = f->far, .box = f->box, .wider = f->wider, .goes = f->goes, .size = f->size, .long_ = f->long_, .sway = f->sway, .form = f->form, .drawn = f->drawn, .hides = f->hides, .open = f->open, .turns = f->turns, .clock = f->clock, .hue = f->hue};
    if (const auto& p = f->splash) t.splash = Falling::Splash{p->many, p->wide, p->size, p->hail, p->at, p->hides};
    if (const auto& p = f->sheets) t.sheets = Falling::Sheets{p->many, p->wide, p->far, p->hides, p->hue};
    return t;
  });
}
Answer<std::vector<float>> fallSeeds(double place) { return answered([&] { return floats(env::paint::fallSeeds(of(place).model->seed, env::paint::FALLING)); }); }
Answer<Landing> landingAt(double place, double x, double z, double cell) {
  return answered([&] {
    using env::paint::PATCH;
    const env::V2 from = env::paint::patchFrom(x, z, cell);
    env::Floats out(static_cast<std::size_t>(PATCH * PATCH * 4));
    env::paint::patchOf(landOf(place), from, cell, 0, PATCH, out);
    return Landing{double(PATCH), floats(out), from, PATCH * cell};
  });
}
Answer<Vec2> woodsFrom() { return {env::paint::WOODS, {}}; }

void start() { env::SPECIES(), env::growerOf("boughs"), env::rocks::ROCKS(), env::surface::SURFACE_INFO(), env::LOOKS(), env::catalogue::PLACES(); }
void leave() { held().clear(); }

}  // namespace flexenv
