// Models as this library plans them.
#include "../plan.h"
#include "makes.h"

namespace env::test {

std::shared_ptr<const Model> modelOf(const Json& request) {
  static std::map<Str, std::shared_ptr<const Model>> kept;
  auto& m = kept[toJson(request)];
  if (!m) m = plan(fromJson<Request>(request)).model;
  return m;
}

}  // namespace env::test
