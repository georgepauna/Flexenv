#include "index.h"
#include "crops.h"
#include "flowers.h"
#include "grass.h"
#include "strange.h"
#include "wet.h"

namespace env::flora::ground {

const Named<Grower>& GROWERS() {
  static const Named<Grower> all = [] {
    Named<Grower> of;
    for (const List<Form>* file : {&grass::FORMS(), &flowers::FORMS(), &crops::FORMS(), &wet::FORMS(), &strange::FORMS()}) for (const Form& f : *file) of.push_back(f);
    return of;
  }();
  return all;
}

}  // namespace env::flora::ground
