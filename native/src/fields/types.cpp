#include "types.h"

namespace env {
namespace {
Crop row(const char* surface, const char* layer, const char* of, double across, double along, double steep, double wet, double scale = 1) { return {surface, "dirt", Crop::Rows{layer, of, across, along, scale}, steep, wet}; }
}  // namespace

Crop cropOf(const Str& word) {
  static const Named<Crop> CROPS{
    {"wheat", {"wheat", "dirt", {}, -0.6, -0.4}}, {"plough", {"plough", "dirt", {}, -0.6, -0.3}}, {"pasture", {"pasture", "meadow", {}, 0.9, 0.5}}, {"meadow", {"meadow", "grass", {}, 0.4, 0.6}}, {"paddy", {"paddy", "mud", {}, -0.5, 0.9}},
    {"barley", row("plough", "grass", "barley", 0.45, 0.4, -0.3, -0.4)}, {"maize", row("plough", "grass", "maize", 0.8, 0.45, -0.6, 0)}, {"cabbages", row("plough", "small", "cabbages", 0.8, 0.7, -0.6, 0.2)},
    {"vines", row("dirt", "under", "vines", 2.4, 1.6, 0.8, -0.6)}, {"apple", row("pasture", "trees", "apple", 7, 6, 0.2, 0, 0.85)}, {"cherry", row("pasture", "trees", "cherry", 7, 6, 0.3, 0, 0.8)}, {"olive", row("drygrass", "trees", "olive", 8, 7.5, 0.8, -0.8, 0.85)}, {"fig", row("dirt", "trees", "fig", 10, 10, 0, 0, 0.45)}, {"datepalm", row("dirt", "trees", "datepalm", 8, 8, -0.4, 0.4, 0.85)},
  };
  const Crop* c = CROPS.find(word);
  return c ? *c : Crop{word, word, {}, 0, 0};
}

}  // namespace env
