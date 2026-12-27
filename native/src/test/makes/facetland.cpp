#include "../../facet/ground.h"
#include "../../facet/things.h"
#include "../../facet/water.h"
#include "../../mesh/around.h"
#include "../makes.h"

namespace env::test {
Given make_facetland(const Asked& q) {
  const Tile t = q.get<Tile>("tile");
  Given g{true};
  g.add("ground", facet::groundFacets(q.land(), t)), g.add("water", facet::waterFacets(q.land(), t));
  for (const char* layer : {"trees", "rocks"}) g.add(Str("about ") + layer, facet::aboutOf(q.land(), *mesh::strewAround(q.land(), layer, t.i, t.j)));
  return g;
}
}  // namespace env::test
