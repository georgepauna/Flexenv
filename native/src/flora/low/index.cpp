#include "index.h"
#include "bush.h"
#include "canes.h"
#include "fleshy.h"
#include "fronds.h"
#include "lying.h"
#include "palms.h"

namespace env::flora::low {

const Named<Grower>& GROWERS() {
  static const Named<Grower> all{
    {"shrub", shrub()}, {"hedge", hedge()},
    {"bamboo", bamboo()}, {"horsetail", horsetail()}, {"tumbleweed", tumbleweed()},
    {"saguaro", saguaro()}, {"barrel", barrel()}, {"pads", pricklypear()}, {"rosette", rosette()}, {"yucca", yucca()}, {"joshua", joshua()},
    {"fern", fern()}, {"bracken", bracken()}, {"ear", ear()}, {"banana", banana()},
    {"log", log_()}, {"stump", stump()}, {"driftwood", driftwood()}, {"termites", termites()},
    {"palm", headed()},
  };
  return all;
}

}  // namespace env::flora::low
