#include "rng.h"

namespace env::few {
uint32_t hashed(uint32_t seed, std::string_view name) {
  uint32_t h = seed ^ 0x9e3779b9u;
  units(name, [&](uint32_t c) { h = imul(h ^ c, 0x85ebca6bu); });
  return mixed(h);
}
}  // namespace env::few
