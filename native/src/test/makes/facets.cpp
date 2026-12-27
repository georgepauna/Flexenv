#include "../../facet/dome.h"
#include "../../facet/shards.h"
#include "../../facet/things.h"
#include "../../flora/index.h"
#include "../../rng.h"
#include "../../rocks/index.h"
#include "../makes.h"

namespace env::test {
Given make_facets(const Asked& q) {
  const Str of = q.get<Str>("of");
  if (of == "sky") return apart(facet::skyFacets(q.get<bool>("shut", false)));
  if (of == "cloth") return apart(facet::shardCloth(q.get<int>("side")));
  const int variant = q.get<int>("variant"), lod = q.get<int>("lod");
  const Str id = q.get<Str>("id");
  const Look& look = lookOf(q.get<Str>("look"));
  const Mesh m = of == "rock" ? rocks::rockMesh(id, variant, q.get<Str>("stone"), {.look = look, .lod = std::min(lod, 2)}) : flora::plantMesh(id, variant, {.look = look, .lod = std::min(lod, 2), .shade = q.get<bool>("shade", false)});
  return apart(lod >= facet::LEAST ? facet::farFacets(m, hash(variant, id)) : facet::thingFacets(m, of == "rock"));
}
}  // namespace env::test
