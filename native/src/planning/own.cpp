#include "own.h"

namespace env::planning {

const List<Str>& NEW_WORLD() { static const List<Str> all{"prairie", "sagebrush", "semidesert"}; return all; }
namespace {
List<Str> and_(List<Str> a, const List<Str>& b) { append(a, b); return a; }
const Named<Own>& OWN() {
  static const Named<Own> all = [] {
    const Own old{.never = NEW_WORLD()};
    Named<Own> out;
    for (const char* w : {"classical", "nile", "firstcities", "ironage", "medieval", "norse", "caravan", "steppe", "southasia", "africa", "renaissance", "sail"}) out[w] = old;
    out["stoneage"] = {.has = {"coldsteppe"}, .never = NEW_WORLD()};
    out["fantasy"] = {.has = {"elderwood"}, .never = and_({"rainwood"}, NEW_WORLD())};
    out["eastasia"] = {.has = {"cherrywood"}, .never = and_({"rainwood", "drywood"}, NEW_WORLD())};
    out["southseas"] = {.has = {"islandwood"}, .never = and_({"jungle"}, NEW_WORLD())};
    out["gothic"] = {.has = {"gloomwood"}, .never = and_({"woodland", "boreal", "rainwood", "grassland"}, NEW_WORLD()), .water = Plain{1.2, "#1a2020"}};
    out["gaslight"] = {.never = NEW_WORLD(), .water = Plain{1, "#3a3426"}};
    out["scifi"] = {.sky = Shares{{"rust", 4}, {"airless", 2}, {"ringed", 1.5}, {"locked", 1}, {"twins", 1}}, .dry = true, .only = List<Str>{"barren", "icecap"}, .patch = Shares{{"", 3}, {"crystalwaste", 1}}, .stones = Shares{{"redrock", 3}, {"basalt", 2}, {"granite", 1}}};
    out["wasteland"] = {.only = List<Str>{"deadland"}, .patch = Shares{{"", 2}, {"burnt", 1}}, .of = Shares{{"water", 5}, {"acid", 2}, {"tar", 1}}, .water = Plain{0.5, "#4a4a22"}};
    out["alien"] = {.sky = Shares{{"twins", 2}, {"ringed", 3}, {"violet", 3}, {"locked", 1}}, .only = List<Str>{"otherworld"}, .patch = Shares{{"", 2}, {"crystalwaste", 1}}, .stones = Shares{{"slate", 2}, {"basalt", 2}, {"granite", 1}}, .water = Plain{9, "#2a3f7a"}};
    return out;
  }();
  return all;
}
}  // namespace

const Own& ownOf(const Opt<Str>& world) {
  static const Own none;
  const Own* own = world ? OWN().find(*world) : nullptr;
  return own ? *own : none;
}
Own under(const Own& own, const Opt<Str>& sky) {
  Own out = own;
  if (out.only && sky == "rust") for (Str& id : *out.only) if (id == "barren") id = "redwaste";
  return out;
}

const Named<Plain>& LIQUIDS() {
  static const Named<Plain> all{{"lava", {0.05, "#ff5a1c"}}, {"tar", {0.05, "#0d0b0a"}}, {"acid", {2.5, "#8fae2a"}}, {"methane", {6, "#6b4a26"}}};
  return all;
}

}  // namespace env::planning
