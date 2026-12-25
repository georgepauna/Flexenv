// Models as Node planned them (`port.py models`), so that whatever goes by a model can be held to its prints before the plan is there.
#include "makes.h"
#include <fstream>
#include <sstream>

namespace env::test {

Str contents(const Str& path) {
  std::ifstream f(path, std::ios::binary);
  if (!f) throw Refused("no file " + path);
  std::stringstream s;
  s << f.rdbuf();
  return s.str();
}
std::shared_ptr<const Model> modelOf(const Json& request) {
  static const Json all = parseJson(contents(std::getenv("FLEX_MODELS") ? std::getenv("FLEX_MODELS") : "models.json"));
  static std::map<Str, std::shared_ptr<const Model>> kept;
  const Str k = toJson(request);
  auto& m = kept[k];
  if (!m) {
    const Json* j = all.find(k);
    if (!j) throw Refused("Node wrote no model for " + k);
    m = std::make_shared<const Model>(fromJson<Model>(*j));
  }
  return m;
}

}  // namespace env::test
