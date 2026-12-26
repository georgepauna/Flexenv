#include "../../paint/index.h"
#include "../makes.h"

namespace env::test {
Given make_clouds(const Asked&) {
  Given g{true};
  g.add("map", paint::cloudPicture().data).add("block", paint::cloudBlock()).add("high", paint::highPicture()).add("stars", paint::starField());
  return g;
}
}  // namespace env::test
