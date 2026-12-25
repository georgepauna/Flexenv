#include "plan.h"
#include "catalogue/biomes.h"
#include "catalogue/worlds.h"
#include "look/index.h"
#include "maths.h"
#include "planning/check.h"
#include "planning/own.h"
#include "planning/pins.h"
#include "rng.h"
#include "sky/heavens.h"

namespace env {
namespace {
using namespace catalogue;
using planning::Own, planning::show;
using Chose = Named<Slider>;

/** How often what was pinned to the map is tried with other land. */
constexpr int TRIES = 8;
/** The weather and the kinds of place where no world is asked for. */
constexpr V2 WARMTH{8, 13}, SWING{7, 11}, RAIN{0.45, 0.65}, LATITUDE{42, 52};
constexpr const char* ANYWHERE = "modern";
/** How people keep their land where a request asks for fields and its world has none. */
const Use& FARMED() { static const Use use{.share = 0.4, .parcel = 65, .crops = {{"wheat", 3}, {"pasture", 4}, {"plough", 2}}, .bounds = "hedge", .lay = "patch"}; return use; }

/** What it is made for, settled once for however many tries. */
struct Settled {
  const Request& request;
  double seed;
  const World* world;
  Own own;
  const PlaceDef& place;
  V2 size;
  Model::Grid grid;
};

/** Every number in a thing, whatever it is made of. */
template <class F> struct Numbers {
  F f;
  template <class T> void go(T& x) {
    using namespace few;
    if constexpr (std::is_same_v<T, double>) f(x);
    else if constexpr (std::is_arithmetic_v<T> || std::is_same_v<T, Str>) {}
    else if constexpr (IsOpt<T>::value) { if (x) go(*x); }
    else if constexpr (IsVariant<T>::value) std::visit([&](auto& a) { go(a); }, static_cast<typename IsVariant<T>::Base&>(x));
    else if constexpr (IsNamed<T>::value) for (auto& e : x) go(e.second);
    else if constexpr (IsPair<T>::value) go(x.first), go(x.second);
    else if constexpr (IsList<T>::value || IsArray<T>::value) for (auto& v : x) go(v);
    else eachField(*this, x);
  }
  void operator()(std::string_view, const std::string_view&) {}
  template <class T> void operator()(std::string_view, T& x) { go(x); }
  template <class T> void operator()(Flat, T& x) { go(x); }
};
template <class F> Numbers(F) -> Numbers<F>;  // (Clang before 17 does not work it out)
/** What a drawing draws needs no more digits than a millimetre, and a kept model is read by people. */
template <class... T> void round3(T&... x) {
  Numbers n{[](double& v) { v = either(round(v * 1000) / 1000, 0); }};
  (n.go(x), ...);
}
/** As it is after it was written down and read again: JSON has no nought below nought. */
std::shared_ptr<const Model> plain(Model m) {
  Numbers{[](double& v) { v = v + 0.0; }}.go(m);
  return std::make_shared<const Model>(std::move(m));
}
/** What is said of something over what it is: `{ ...to, ...given(some) }`. */
template <class T> void lay(T& to, const Opt<T>& some) { if (some) to = *some; }
void over(Stand& to, const SomeStand& s) { lay(to.close, s.close), lay(to.trees, s.trees), lay(to.under, s.under), lay(to.thick, s.thick), lay(to.small, s.small), lay(to.grass, s.grass), lay(to.sward, s.sward), lay(to.rocks, s.rocks), lay(to.stones, s.stones); }

/** The sides asked for, if they are numbers at all. */
Opt<V2> sidesOf(const Json* size) {
  if (size && size->kind == Json::Number) return V2{size->number, size->number};
  if (size && size->kind == Json::Array && size->list.size() == 2 && every(size->list, [](const Json& s) { return s.kind == Json::Number; })) return V2{size->list[0].number, size->list[1].number};
  return {};
}
Str bySides(const V2& size) { return text(size[0]) + " x " + text(size[1]); }
struct Found { const PlaceDef* place = nullptr; Str why; };
/** The kind of place asked for; or one the world is at home in that can be so large; or why there is none. */
Found placeFor(const Json* asked, double seed, const World* world, const Opt<V2>& sides) {
  if (asked) {
    if (asked->kind == Json::Word) if (const PlaceDef* p = find(PLACES(), [&](const PlaceDef& p) { return p.id == asked->word; })) return {p, ""};
    return {nullptr, "there is no place " + show(asked)};
  }
  const auto all = placesFor(world ? world->id : ANYWHERE);
  const auto fit = filter(all, [&](const auto& p) { return !sides || every(*sides, [&](double s) { return s >= p.first->size.least && s <= p.first->size.most; }); });
  if (!fit.empty()) return {stream(seed, "place").weighted(fit), ""};
  return {nullptr, "none of the places of " + (world ? world->label : "the present day") + " is made " + bySides(*sides) + " m: " + join(map(all, [](const auto& p) { return p.first->id + " " + text(p.first->size.least) + " to " + text(p.first->size.most); }), ", ")};
}

double tidy(double v) { return round(v * 100) / 100; }
List<Str> wrongParams(const PlaceDef& place, const Json& given, const V2& size) {
  List<Str> out;
  for (const auto& entry : given.names) {
    const Str& name = entry.first;
    const Json& v = entry.second;
    const ParamDef* d = place.params.find(name);
    const Str of = "\"" + name + "\" of " + place.label;
    if (!d) {
      const Str names = join(map(place.params, [](const auto& p) { return p.first; }), ", ");
      out.push_back(place.label + " has no parameter \"" + name + "\": it has " + (names.empty() ? "none" : names));
    } else if (d->range) {
      const V2 may = endsOf(place, name, size)->may;
      const bool pair = v.kind == Json::Array;
      const List<Json> ends = pair ? v.list : List<Json>(1, v);
      if ((pair && ends.size() != 2) || !every(ends, [](const Json& x) { return x.kind == Json::Number && std::isfinite(x.number); })) out.push_back(of + " is a number, or [least, most], not " + show(v));
      else if (pair && ends[0].number > ends[1].number) out.push_back(of + ": " + show(v) + " has its least after its most");
      else if (d->whole && some(ends, [](const Json& x) { return !isInteger(x.number); })) out.push_back(of + " is a whole number, not " + show(v));
      else if (some(ends, [&](const Json& x) { return x.number < may[0] || x.number > may[1]; })) out.push_back(of + " goes from " + text(may[0]) + " to " + text(may[1]) + ", not " + show(v));
    } else if (d->of) {
      if (v.kind != Json::Word || !includes(*d->of, v.word)) out.push_back(of + " is one of " + join(*d->of, ", ") + ", not " + show(v));
    } else if (v.kind != Json::Truth) out.push_back(of + " is true or false, not " + show(v));
  }
  return out;
}
/** Whether two stretches of line cross. */
bool across(const V2& a, const V2& b, const V2& c, const V2& d) {
  const auto side = [](const V2& p, const V2& q, const V2& r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); };
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
/** What is wrong with the rivers and lakes that are said. Whether the ground takes them is not asked: `constraints` are for that. */
List<Str> wrongWaters(const Json& w, const V2& size) {
  List<Str> out;
  std::set<Str> names;
  const auto point = [](const Json* p) { return p && p->kind == Json::Array && p->list.size() == 2 && every(p->list, [](const Json& v) { return v.kind == Json::Number && abs(v.number) <= 1e6; }); };
  const auto at2 = [](const Json& p) { return V2{p.list[0].number, p.list[1].number}; };
  const auto within = [&](const V2& p) { return abs(p[0]) <= size[0] / 2 && abs(p[1]) <= size[1] / 2; };
  const auto each = [&](const char* key, const List<Str>& fields, Call<void(const Json&, const Str&)> f) {
    const Json* list = w.find(key);
    if (!list) return;
    if (list->kind != Json::Array || list->list.size() > 60) return out.push_back("`waters." + Str(key) + "` is a list of 60 at the most, not " + show(list));
    for (std::size_t i = 0; i < list->list.size(); i++) {
      const Json& v = list->list[i];
      const Str at = "waters." + Str(key) + "[" + std::to_string(i) + "]";
      if (v.kind != Json::Object) { out.push_back("`" + at + "` is a record of " + join(fields, ", ") + ", not " + show(v)); continue; }
      for (const auto& k : v.names) if (!includes(fields, k.first)) out.push_back("`" + at + "` has no `" + k.first + "`: it has " + join(fields, ", "));
      const Json* id = v.find("id");
      if (id && (id->kind != Json::Word || planning::blank(id->word) || names.count(id->word))) out.push_back("`" + at + ".id` is a name of its own, not " + show(id));
      names.insert(!id ? "undefined" : id->kind == Json::Word ? id->word : toJson(*id)), f(v, at);
    }
  };
  const auto number = [&](const Json* v, const Str& at, double lo, double hi) {
    if (v && v->kind == Json::Number && v->number >= lo && v->number <= hi) return true;
    out.push_back("`" + at + "` is a number of metres from " + text(lo) + " to " + text(hi) + ", not " + show(v));
    return false;
  };
  each("said", {"id", "line", "width", "depth"}, [&](const Json& v, const Str& at) {
    number(v.find("width"), at + ".width", 0.5, 400);
    if (const Json* depth = v.find("depth")) number(depth, at + ".depth", 0.1, 40);
    const Json* said = v.find("line");
    if (!said || said->kind != Json::Array || said->list.size() < 2 || said->list.size() > 4000 || !every(said->list, [&](const Json& p) { return point(&p); })) return out.push_back("`" + at + ".line` is two points [x, z] or more, not " + show(said));
    const Ring line = map(said->list, at2);
    if (!some(line, within)) out.push_back("`" + at + "` is all outside the place, which is " + bySides(size) + " m about its middle");
    for (std::size_t i = 0; i + 1 < line.size(); i++) for (std::size_t j = i + 2; j + 1 < line.size(); j++)
      if (across(line[i], line[i + 1], line[j], line[j + 1])) return out.push_back("`" + at + "` crosses itself after its point " + std::to_string(i) + ", and water does not");
  });
  struct Pool { V2 at; double radius; Str name; };
  List<Pool> lakes;
  each("held", {"id", "at", "radius", "level"}, [&](const Json& v, const Str& at) {
    const bool fine = number(v.find("radius"), at + ".radius", 3, min(size[0], size[1]) / 2);
    if (const Json* level = v.find("level")) number(level, at + ".level", -500, 9000);
    const Json* place = v.find("at");
    if (!point(place) || !within(at2(*place))) return out.push_back("`" + at + ".at` is a point [x, z] of the place, not " + show(place));
    if (!fine) return;
    const Pool here{at2(*place), v.find("radius")->number, at};
    if (const Pool* other = find(lakes, [&](const Pool& l) { return len(l.at[0] - here.at[0], l.at[1] - here.at[1]) < l.radius + here.radius; })) out.push_back("`" + at + "` and `" + other->name + "` lie over one another: two lakes are one");
    lakes.push_back(here);
  });
  return out;
}

Named<Param> paramsOf(const Settled& s, double seed) {
  Named<Param> out;
  for (const auto& entry : s.place.params) {
    const Str& name = entry.first;
    const ParamDef& d = entry.second;
    Rng r = stream(seed, "param/" + s.place.id + "/" + name);
    const Param* g = s.request.params ? s.request.params->find(name) : nullptr;
    const auto drawn = [&](const V2& ends) {
      const double lo = ends[0], hi = ends[1];
      return d.whole ? clamp(round(lo - 0.49 + (hi - lo + 0.98) * r()), ceil(lo), max(ceil(lo), floor(hi))) : tidy(r.range(lo, hi));
    };
    if (d.range) {
      if (g && std::holds_alternative<double>(*g)) out[name] = *g;
      else out[name] = drawn(g ? std::get<V2>(*g) : endsOf(s.place, name, s.size)->drawn);
    } else if (g) out[name] = *g;
    else if (d.of) out[name] = r.pick(*d.of);
    else out[name] = r.chance(d.chance.value_or(0.5));
  }
  return out;
}

/** The weather: the request's own over what the place and the world have in common, or the place's where they have nothing. */
Climate climateOf(const Settled& s, double seed, bool airless) {
  const auto draw = [&](const char* k, V2 World::Climate::*ofWorld, Opt<V2> Weathers::*ofPlace, const V2& otherwise) {
    const Opt<V2> held = s.place.climate ? (*s.place.climate).*ofPlace : Opt<V2>(), usual = s.place.usual ? (*s.place.usual).*ofPlace : Opt<V2>();
    V2 ends = s.world ? s.world->climate.*ofWorld : usual ? *usual : held ? *held : otherwise;
    if (held) ends = max(ends[0], (*held)[0]) <= min(ends[1], (*held)[1]) ? V2{max(ends[0], (*held)[0]), min(ends[1], (*held)[1])} : *held;
    return tidy(stream(seed, "climate/" + Str(k)).range(ends[0], ends[1]));
  };
  Rng r = stream(seed, "climate/wind");
  const double a = r() * TAU;
  Climate c{
    .warmth = draw("warmth", &World::Climate::warmth, &Weathers::warmth, WARMTH), .swing = draw("swing", &World::Climate::swing, &Weathers::swing, SWING), .rain = airless ? 0 : draw("rain", &World::Climate::rain, &Weathers::rain, RAIN),
    .latitude = draw("latitude", &World::Climate::latitude, &Weathers::latitude, LATITUDE), .wind = {.to = {cos(a), sin(a)}, .speed = tidy(r.range(2, 6))},
  };
  if (const auto& g = s.request.climate) lay(c.warmth, g->warmth), lay(c.swing, g->swing), lay(c.rain, g->rain), lay(c.latitude, g->latitude), lay(c.wind, g->wind);
  return c;
}
struct Skies { Opt<Str> name; Opt<Heavens> heavens; };
/** The sky: Earth's (none said), the world's own, or the request's, which may change only some of either. */
Skies skyOf(const Settled& s, double seed) {
  const auto* asked = s.request.heavens ? &*s.request.heavens : nullptr;
  Opt<Str> name;
  if (asked && std::holds_alternative<Str>(*asked)) name = std::get<Str>(*asked);
  else if (s.own.sky) {
    const bool wet = s.place.climate && s.place.climate->rain && (*s.place.climate->rain)[0] > 0.05;
    name = stream(seed, "sky").weighted(filter(*s.own.sky, [&](const auto& k) { return sky::HEAVENS().at(k.first).air > 0 || !wet; }));
  }
  Opt<Heavens> from;
  if (name && !name->empty() && *name != "earth") from = sky::heavensOf(*name);
  if (const auto* some = asked ? std::get_if<SomeHeavens>(asked) : nullptr) {
    Heavens h = from ? *from : sky::heavensOf(SomeHeavens{});
    lay(h.air, some->air), lay(h.day, some->day), lay(h.edge, some->edge), lay(h.dusk, some->dusk), lay(h.tilt, some->tilt), lay(h.hours, some->hours), lay(h.days, some->days), lay(h.gravity, some->gravity), lay(h.bodies, some->bodies);
    return {name ? *name : "its own", h};
  }
  if (from) return {name, from};
  return {};
}

/** Nothing of the kind lives where nothing lives. */
const SomeStand& BARE() { static const SomeStand bare{.close = 0, .trees = Shares{}, .under = Shares{}, .thick = 0, .small = Shares{}, .grass = Shares{}, .sward = 0}; return bare; }
/** No ground of a drawing stands higher than this. */
double topOf(const List<Form>& forms) {
  double s = 0;
  for (const Form& f : forms) s = s + f.visit([](const auto& x) -> double {
    if constexpr (requires { x.heights; }) return maxOf(x.heights);
    else if constexpr (requires { x.height; }) return max(0, x.height);
    else return 0;
  });
  return s;
}
/** Which kinds of country it has. */
List<Kind> kindsOf(const Settled& s, const Bones& bones, const Climate& climate, const Waters& waters, const Str& stone) {
  const Own& own = s.own;
  const Opt<List<Str>> wanted = s.request.country ? s.request.country->biomes : Opt<List<Str>>();
  const double rain = climate.rain;
  const bool warm = climate.warmth > 21;
  List<Str> never = bones.never, has = bones.has;
  append(never, own.never), append(has, own.has);
  // (the dry hills of the south have gums where those of the north have olives, and dry islands of low latitudes dragon trees on their heights)
  const bool gums = !own.only && climate.latitude < -15 && climate.warmth > 11, dragons = !own.only && bones.beyond == "sea" && climate.warmth > 15 && rain < 0.45 && abs(climate.latitude) < 34;
  // (cactuses and Joshua trees are of one continent: scrub near the equator and south of it is thorn and aloe)
  const bool thorns = !own.only && climate.warmth > 15 && !includes(bones.never, "semidesert") && (climate.latitude < 22 || (rain < 0.35 && includes(own.never, "semidesert")));
  // The most rain there may be where a place has such country, unless its world has it anyhow. (A dry rise where it rains is a dry meadow and no desert.)
  if (!own.only) for (const auto& [id, most] : std::initializer_list<std::pair<const char*, double>>{{"semidesert", 0.25}, {"sagebrush", 0.3}, {"prairie", 0.36}, {"coldsteppe", 0.36}}) if (rain > most && !includes(has, id)) never.push_back(id);
  if (gums) never.push_back("drywood");
  if (thorns) never.push_back("semidesert");
  const Named<bool> made{
    {"gumwood", gums}, {"dragonheath", dragons}, {"thornland", thorns}, {"beach", waters.sea && !warm}, {"palmshore", waters.sea && warm}, {"riparian", rain > 0.12}, {"marsh", rain > 0.35}, {"mangrove", waters.sea && warm && rain > 0.35}, {"oasis", rain < 0.25 && climate.warmth > 14},
  };
  const auto natural = [&](const Str& id, const Opt<Str>& only) {
    // (nothing that lives by water lives by lava, or where nothing lives)
    if (includes({"riparian", "marsh", "swampwood", "mangrove", "oasis"}, id) && (waters.of != "water" || own.only)) return false;
    const bool here = includes(has, id) || made.get(id, false);
    if (own.only) return includes(*own.only, id) || (only && here);
    return !includes(never, id) && (!only || here);
  };
  List<const Biome*> all;
  for (const Biome& b : BIOMES()) if (wanted ? includes(*wanted, b.id) : natural(b.id, b.only)) all.push_back(&b);
  std::set<Str> ids;
  for (const Biome* b : all) ids.insert(b->id);
  // (where rivers have banks, those of every country a river could run through, as high as this place goes)
  if (ids.count("riparian")) {
    const List<const Biome*> wild = filter(all, [](const Biome* b) { return b->only != "made"; });
    const double top = topOf(bones.forms);
    for (double y = 0; y <= top; y += 25) ids.insert(bankOf(wild, climate.warmth, rain, y));
  }
  List<Kind> out;
  for (const Biome& b : BIOMES()) if (ids.count(b.id)) {
    Kind k{.biome = b.id, .stand = b.stand, .stone = stone};
    if (bones.stand) over(k.stand, *bones.stand);
    if (own.stand) over(k.stand, *own.stand);
    if (own.only && !includes(*own.only, b.id)) over(k.stand, BARE());
    if (s.request.country && s.request.country->stand) over(k.stand, *s.request.country->stand);
    out.push_back(std::move(k));
  }
  return out;
}
/** What a request says of the water, laid over the place's: each river and lake with a name, and a river with a depth. */
void watersOf(Waters& to, const WatersSaid& w) {
  lay(to.of, w.of), lay(to.clear, w.clear), lay(to.tint, w.tint), lay(to.rivers, w.rivers), lay(to.lakes, w.lakes);
  if (w.said) {
    to.said.clear();
    for (const auto& r : *w.said) to.said.push_back({.id = r.id ? *r.id : "said/" + std::to_string(to.said.size() + 1), .line = r.line, .width = r.width, .depth = r.depth ? *r.depth : tidy(clamp(0.35 * sqrt(r.width), 0.3, 8))});
  }
  if (w.held) {
    to.held.clear();
    for (const auto& l : *w.held) to.held.push_back({.id = l.id ? *l.id : "held/" + std::to_string(to.held.size() + 1), .at = l.at, .radius = l.radius, .level = l.level});
  }
}
/** Another country in a part of the place, off its middle. */
Region patchOf(const PlaceContext& c, const Str& biome) {
  Rng r = c.rng("patch");
  const double a = r() * TAU, R = c.least * r.range(0.16, 0.28), x = cos(a) * c.size[0] * 0.27, z = sin(a) * c.size[1] * 0.27, f = r() * TAU;
  const int n = 18;
  Region patch{.country = {.biomes = List<Str>{biome}}, .id = "place/patch", .outline = {}, .fade = 40};
  for (int i = 0; i < n; i++) {
    const double t = (double(i) / n) * TAU, q = R * (1 + 0.22 * sin(2 * t + f) + 0.13 * cos(3 * t - f));
    patch.outline.push_back({x + cos(t) * q, z + sin(t) * q});
  }
  round3(patch);
  return patch;
}
Opt<Use> useOf(const Settled& s, const Bones& bones, double seed) {
  const Opt<World::Use> w = s.world ? s.world->use : Opt<World::Use>();
  Rng r = stream(seed, "use");
  const auto* asked = s.request.use ? &*s.request.use : nullptr;
  if ((asked && std::holds_alternative<bool>(*asked)) || (!asked && (!w || bones.wild))) return {};
  Use use = FARMED();
  if (w) use = Use{.share = tidy(r.range(w->share[0], w->share[1])), .parcel = tidy(r.range(w->parcel[0], w->parcel[1])), .crops = w->crops, .bounds = r.pick(w->bounds), .lay = r.pick(w->lay)};
  if (asked) { const SomeUse& g = std::get<SomeUse>(*asked); lay(use.share, g.share), lay(use.parcel, g.parcel), lay(use.crops, g.crops), lay(use.bounds, g.bounds), lay(use.lay, g.lay); }
  return use;
}
/** The weather it is first seen in: of its world's, what can be where it is as it is. */
Str weatherOf(const World* world, const Climate& c, bool airless, double seed) {
  if (airless) return "clear";
  const Shares can = filter(world ? world->weather : Shares{}, [&](const auto& w) { return !((w.first == "snow" && c.warmth + c.swing > 4) || ((w.first == "dust" || w.first == "sandstorm") && c.rain > 0.35)); });
  return can.empty() ? "fair" : stream(seed, "weather").weighted(can);
}

Model modelOf(const Settled& settled, double seed, Chose& chose) {
  const Skies skies = skyOf(settled, seed);
  Settled s = settled;
  s.own = planning::under(settled.own, skies.name);
  const Request& request = s.request;
  const Own& own = s.own;
  const V2& size = s.size;
  const bool airless = skies.heavens && skies.heavens->air == 0, dry = own.dry && !request.waters;
  const Climate climate = climateOf(s, seed, airless);
  const Named<Param> params = paramsOf(s, seed);
  chose["place"] = s.place.id, chose["size"] = bySides(size);
  for (const auto& p : params) std::visit([&](const auto& v) { if constexpr (!std::is_same_v<std::decay_t<decltype(v)>, V2>) chose[p.first] = v; }, p.second);
  if (skies.name && !skies.name->empty()) chose["sky"] = *skies.name;
  const PlaceContext c{.size = size, .least = min(size[0], size[1]), .seed = seed, .climate = climate, .dry = dry, .params = params};
  Bones bones = s.place.bones(c);
  round3(bones.forms, bones.age, bones.waters, bones.stones, bones.stand, bones.zones, bones.things);
  static const Shares common{{"granite", 3}, {"limestone", 2}, {"sandstone", 1}, {"slate", 1}};
  const Str stone = request.country && request.country->stone ? *request.country->stone : stream(seed, "stone").weighted(own.stones ? *own.stones : bones.stones ? *bones.stones : common);
  const Liquid of = request.waters && request.waters->of ? *request.waters->of : own.of && !bones.waters.sea ? stream(seed, "liquid").weighted(*own.of) : bones.waters.of;
  Waters waters = bones.waters;
  if (own.water) waters.clear = own.water->clear, waters.tint = own.water->tint;
  if (dry) waters.rivers = 0, waters.lakes = 0, waters.said.clear(), waters.held.clear();
  waters.of = of;
  if (of != "water") { const planning::Plain& l = planning::LIQUIDS().at(of); waters.clear = l.clear, waters.tint = l.tint; }
  if (request.waters) watersOf(waters, *request.waters);

  List<Kind> kinds = kindsOf(s, bones, climate, waters, stone);
  const Opt<Shares> patches = own.patch ? own.patch : bones.wild || some(bones.forms, [](const Form& f) { return f.is<form::Range>(); }) || !s.world ? Opt<Shares>() : s.world->patch;
  const Str patch = patches && !(request.country && request.country->biomes) ? stream(seed, "patch").weighted(*patches) : Str();
  const List<Kind> wild = filter(kinds, [](const Kind& k) { return biomeOf(k.biome).only != "made"; });
  List<Region> regions;
  if (!patch.empty()) regions.push_back(patchOf(c, patch));
  append(regions, bones.zones);
  if (request.zones) append(regions, *request.zones);
  List<Zone> zones;
  for (const Region& q : regions) {
    zones.push_back({.id = q.id, .outline = q.outline, .fade = q.fade.value_or(24), .warmth = q.warmth, .rain = q.rain});
    // (a zone that names no country but changes something of it has the country of the place, changed)
    List<Kind> list;
    if (q.country.biomes) for (const Str& id : *q.country.biomes) {
      Kind k{.biome = id, .stand = biomeOf(id).stand, .stone = stone};
      if (own.only && !includes(*own.only, id) && id != patch) over(k.stand, BARE());
      list.push_back(std::move(k));
    } else if (q.country.stand || q.country.stone) list = wild;
    for (Kind& k : list) {
      if (q.country.stand) over(k.stand, *q.country.stand);
      lay(k.stone, q.country.stone), k.zone = q.id, kinds.push_back(std::move(k));
    }
  }
  List<Work> works;
  if (!bones.things.empty()) {
    for (std::size_t i = 0; i < bones.things.size(); i++) if (bones.things[i].id.empty()) bones.things[i].id = "place/" + bones.things[i].kind + "/" + std::to_string(i + 1);
    works.push_back({.id = "place", .is = work::Put{.things = bones.things}});
  }
  if (request.works) append(works, *request.works);
  const Opt<Use> use = useOf(s, bones, seed);
  chose["stone"] = stone;

  List<Str> tags;
  const auto tag = [&](const List<Str>& some) { for (const Str& t : some) if (!includes(tags, t)) tags.push_back(t); };
  if (s.world) tag(tagsOf(*s.world));
  if (request.tags) tag(*request.tags);
  LookSaid look{.id = "natural"};
  if (request.look) { if (const Str* id = std::get_if<Str>(&*request.look)) look.id = *id; else look = std::get<LookSaid>(*request.look); }
  Model m;
  m.rules = RULES, m.grid = s.grid, m.place = s.place.id, m.tags = tags, m.seed = seed, m.size = size, m.climate = climate, m.forms = bones.forms, m.age = bones.age, m.waters = waters;
  if (s.world) m.world = s.world->id;
  m.beyond = request.beyond ? *request.beyond : bones.beyond.value_or("same"), m.kinds = std::move(kinds), m.zones = std::move(zones), m.use = use, m.heavens = skies.heavens, m.works = std::move(works), m.look = look;
  if (request.gone) m.gone = *request.gone;
  // (a morning in the middle of summer, on whichever half of the globe)
  m.state = {.day = climate.latitude < -5 ? 355.0 : 172.0, .hour = 10.5, .weather = weatherOf(s.world, climate, airless, seed)};
  if (const auto& g = request.state) lay(m.state.day, g->day), lay(m.state.hour, g->hour), lay(m.state.weather, g->weather);
  return m;
}

/** A look as it was read. A slider set to a list or a record is told as any other that is set to what it does not take. */
LookSaid lookSaid(Json said) {
  const auto takesTruth = [](const Str& k) {
    try { return lookOf(LookSaid{.id = LOOKS()[0].id, .set = Named<Slider>{{k, true}}}), true; } catch (const Refused&) { return false; }
  };
  if (Json* set = said.names.find("set")) for (auto& entry : set->names) if (Json& v = entry.second; v.kind != Json::Number && v.kind != Json::Truth && v.kind != Json::Word) v = Json{.kind = takesTruth(entry.first) ? Json::Word : Json::Truth};
  return fromJson<LookSaid>(said);
}
/** A request as it was read is looked at; what is planned is the same request as what it is, once it is known to be one. */
Planned planned(const Json& said, const Request* typed) {
  List<Str> conflicts = planning::wrongWith(said);
  if (said.kind != Json::Object) throw PlanError(conflicts);
  const auto wordOf = [&](const char* key) { const Json* v = said.find(key); return v && v->kind == Json::Word ? &v->word : nullptr; };
  const auto recordOf = [&](const char* key) { const Json* v = said.find(key); return v && v->kind == Json::Object ? v : nullptr; };
  const bool whole = conflicts.empty();
  const Json* seeded = said.find("seed");
  const double seed = seeded && seeded->kind == Json::Number && std::isfinite(seeded->number) ? seeded->number : 1;
  const World* world = wordOf("world") ? worldOf(*wordOf("world")) : nullptr;
  const Opt<V2> sides = sidesOf(said.find("size"));
  const Found found = placeFor(said.find("place"), seed, world, sides);
  if (!found.place) {
    if (whole) conflicts.push_back(found.why);
    throw PlanError(conflicts);
  }
  const PlaceDef& place = *found.place;
  const V2 ask = sides ? *sides : V2{place.size.usual, place.size.usual};
  for (int k = 0; k < 2; k++) if (!(ask[k] >= place.size.least && ask[k] <= place.size.most) && !(k && ask[1] == ask[0])) conflicts.push_back(place.label + " is made from " + text(place.size.least) + " to " + text(place.size.most) + " m a side, not " + text(ask[k]) + " m");
  // a whole number of tiles a side, and a raster fine enough for the place and coarse enough for the machine
  const V2 size{max(64, round(ask[0] / 64) * 64), max(64, round(ask[1] / 64) * 64)};
  const double long_ = max(size[0], size[1]), cell = long_ <= 256 ? 1 : long_ <= 1024 ? 2 : long_ <= 2048 ? 4 : long_ <= 4096 ? 8 : 16;
  if (const Json* w = recordOf("waters")) append(conflicts, wrongWaters(*w, size));
  append(conflicts, planning::strayWorks(said.find("works"), size));
  if (const Json* p = recordOf("params")) append(conflicts, wrongParams(place, *p, size));
  if (const Json* look = said.find("look"); whole && look) try {
    if (look->kind == Json::Word) lookOf(look->word);
    else lookOf(lookSaid(*look));
  } catch (const Refused& e) {
    conflicts.push_back(e.what());
  }
  // (pins that make no sense by themselves are not held against one another)
  List<Constraint> pins;
  if (const Json* c = said.find("constraints"); c && !some(conflicts, [](const Str& s) { return s.find("constraints") != Str::npos; })) pins = fromJson<List<Constraint>>(*c);
  append(conflicts, planning::clashes(pins, size));
  if (!conflicts.empty()) throw PlanError(conflicts);

  Request read;
  if (!typed) read = fromJson<Request>(said);
  const Request& request = typed ? *typed : read;
  const Settled settled{request, seed, world, request.world ? planning::ownOf(request.world) : place.own ? *place.own : Own{}, place, size, {.cell = cell, .step = request.step ? *request.step : long_ <= 4096 ? 1.0 : 2.0}};
  Report report;
  report.attempts = 1;
  if (pins.empty()) {
    Model m = modelOf(settled, seed, report.chose);
    return {plain(std::move(m)), report};
  }
  // the best of the tries is kept for what is only wished for: what was pinned hard must hold in it
  struct Try { Model model; Chose chose; List<Opt<Str>> missed; int hard = 0, soft = 0; };
  Opt<Try> best;
  const auto softly = [&](std::size_t i) { return pins[i].visit([](const auto& p) { return p.soft.value_or(false); }); };
  for (int n = 0; n < TRIES; n++) {
    Try now;
    const Model bare = modelOf(settled, n ? hash(seed, "again/" + std::to_string(n)) : seed, now.chose);
    planning::Tried t = planning::tryPins(bare, pins, {.thirsty = n >= TRIES / 2 && !(request.waters && (request.waters->rivers || request.waters->lakes))});
    now.model = std::move(t.model), now.missed = std::move(t.missed);
    for (std::size_t i = 0; i < pins.size(); i++) if (now.missed[i]) (softly(i) ? now.soft : now.hard)++;
    report.attempts = n + 1;
    const bool held = !now.hard && !now.soft;
    if (!held) for (const Opt<Str>& w : now.missed) if (w) report.rolled.push_back(std::to_string(n + 1) + ": " + *w);
    if (!best || now.hard < best->hard || (now.hard == best->hard && now.soft < best->soft)) best = std::move(now);
    if (held) break;
  }
  if (best->hard) {
    List<Str> why;
    for (std::size_t i = 0; i < pins.size(); i++) if (best->missed[i] && !softly(i)) why.push_back(*best->missed[i] + " (" + std::to_string(TRIES) + " lands tried)");
    throw PlanError(why);
  }
  report.chose = best->chose;
  for (std::size_t i = 0; i < pins.size(); i++) if (softly(i)) report.soft.push_back({.constraint = pins[i], .met = !best->missed[i], .why = best->missed[i]});
  return {plain(std::move(best->model)), report};
}
}  // namespace

Planned plan(const Request& request) { return planned(planning::treeOf(request), &request); }
Planned plan(const Json& request) { return planned(request, nullptr); }

Opt<Ends> endsOf(const PlaceDef& place, std::string_view param, const V2& size) {
  const ParamDef* d = place.params.find(param);
  if (!d || !d->range) return {};
  const V2 &range = *d->range, pin = d->pin ? *d->pin : V2{range[0] / 2, range[1] * 2};
  const double k = d->grows ? pow(clamp(min(size[0], size[1]) / place.size.usual, 0.02, 50), d->grows) : 1, a = range[0] * k, b = range[1] * k, small = min(1, k * 1.25);
  return Ends{.drawn = {a, b}, .may = {tidy(min(pin[0] * small, a)), tidy(max(pin[1] * small, b))}};
}

}  // namespace env
