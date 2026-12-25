#include "growers.h"
// TEMPORARY: `low` and `ground` are being written; each comes in here when it is done (without them their plants are balls)
#include "trees/index.h"

namespace env {
namespace {
void add(Named<Grower>& all, const Str& form, const Grower& g) {
  if (all.has(form)) throw Refused("the form \"" + form + "\" has a grower already");
  all.push_back({form, g});
}
Named<Grower>& kept() {
  static Named<Grower> all = [] {
    Named<Grower> of;
    for (const Named<Grower>* folder : {&flora::trees::GROWERS()}) for (const auto& [form, g] : *folder) add(of, form, g);
    return of;
  }();
  return all;
}
}  // namespace

const Grower* growerOf(std::string_view form) { return kept().find(form); }
void registerGrower(const Str& form, const Grower& g) { add(kept(), form, g); }

}  // namespace env
