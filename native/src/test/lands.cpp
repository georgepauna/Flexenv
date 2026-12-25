#include "../land/index.h"
#include "makes.h"

namespace env::test {

LandPtr landOf(const Json& ask) {
  static std::map<Str, LandPtr> kept;
  auto& l = kept[toJson(ask)];
  if (!l) {
    Model m = *modelOf(*ask.find("request"));
    if (const Json* cell = ask.find("cell")) m.grid.cell = cell->number;
    if (const Json* beyond = ask.find("beyond")) m.beyond = beyond->word;
    l = land::shape(std::make_shared<const Model>(std::move(m)));
  }
  return l;
}

}  // namespace env::test
