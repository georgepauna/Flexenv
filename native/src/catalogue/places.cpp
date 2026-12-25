#include "places.h"
#include "places/country.h"
#include "places/mountain.h"
#include "places/rock.h"
#include "places/shore.h"
#include "places/water.h"
#include "worlds.h"

namespace env::catalogue {
namespace {
/** Filled the first time it is asked for: those of the library stand before what a project registers. */
std::deque<PlaceDef>& all() {
  static std::deque<PlaceDef> places = [] {
    std::deque<PlaceDef> out;
    for (const List<PlaceDef>* some : {&COUNTRY(), &WATER(), &SHORE(), &MOUNTAIN(), &ROCK()}) out.insert(out.end(), some->begin(), some->end());
    return out;
  }();
  return places;
}
const PlaceDef* found(std::string_view id) {
  for (const PlaceDef& p : all()) if (p.id == id) return &p;
  return nullptr;
}
}  // namespace

const std::deque<PlaceDef>& PLACES() { return all(); }
const PlaceDef& placeOf(std::string_view id) {
  if (const PlaceDef* p = found(id)) return *p;
  Str ids;
  for (const PlaceDef& p : all()) ids += (ids.empty() ? "" : ", ") + p.id;
  throw Refused("no place \"" + Str(id) + "\": there are " + ids);
}
void registerPlace(PlaceDef p) {
  if (found(p.id)) throw Refused("the place \"" + p.id + "\" is registered twice");
  all().push_back(std::move(p));
}
List<std::pair<const PlaceDef*, double>> placesFor(const Opt<Str>& world) {
  const World* w = world ? worldOf(*world) : nullptr;
  if (world && !w) throw Refused("there is no world \"" + *world + "\"");
  List<std::pair<const PlaceDef*, double>> out;
  if (!w) for (const PlaceDef& p : all()) out.push_back({&p, 1.0});
  else for (const auto& [id, share] : w->places) if (const PlaceDef* p = found(id)) out.push_back({p, share});
  return out;
}

}  // namespace env::catalogue
