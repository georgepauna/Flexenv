#include "habits.h"

namespace env::scatter {
namespace {
struct More { Opt<std::array<double, 2>> brink; bool lies = false, wood = false; Opt<double> mat; };
Habit h(double shade, double drift, double tight = 0.8, const More& more = {}) { return {.shade = shade, .drift = drift, .brink = more.brink, .lies = more.lies, .wood = more.wood, .tight = tight, .mat = more.mat}; }
More mat(double wide) { return {.mat = wide}; }
More brink(double from, double to) { return {.brink = std::array<double, 2>{from, to}}; }
const std::map<Str, Habit, std::less<>>& HABITS() {
  static const std::map<Str, Habit, std::less<>> all{
    // shrubs and ferns
    {"hazel", h(0.25, 34)}, {"hawthorn", h(-0.4, 26)}, {"holly", h(0.5, 24)}, {"juniper", h(-0.3, 26)}, {"gorse", h(-0.9, 34, 0.7)}, {"broom", h(-0.7, 30, 0.75)}, {"sage", h(-0.8, 50, 1)}, {"heather", h(-0.7, 40, 0.58, mat(1.4))}, {"bilberry", h(0.4, 30, 0.56, mat(1.25))}, {"dwarfbirch", h(-0.6, 36, 0.62)}, {"dwarfwillow", h(-0.6, 30, 0.6, mat(1.1))}, {"lavender", h(-0.8, 18, 0.7, mat(1.2))}, {"creosote", h(-0.9, 70, 1.5)},
    {"bramble", h(0.1, 24, 0.65)}, {"fern", h(0.8, 24, 0.6, mat(1.3))}, {"bracken", h(0.15, 36, 0.58, mat(1.15))}, {"banana", h(0.1, 22)}, {"elephantear", h(0.6, 20, 0.7)}, {"cycadlow", h(0.4, 26)}, {"thornbush", h(-0.6, 50, 1)}, {"seagrape", h(-0.5, 22, 0.7)}, {"oleander", h(-0.4, 18)},
    {"log", h(0.5, 0, 1.6, {.lies = true, .wood = true})}, {"stump", h(0.35, 0, 2, {.wood = true})}, {"driftwood", h(-1, 40, 1.4, {.brink = std::array<double, 2>{0.25, 1.8}, .lies = true})}, {"termites", h(-0.5, 0, 6)}, {"baobab", h(0, 0)}, {"cherry", h(-0.3, 44)}, {"tumbleweed", h(-1, 40, 1.4)},
    // with their feet in water
    {"reeds", h(-0.7, 22, 0.55, brink(-0.75, 0.35))}, {"cattails", h(-0.7, 14, 0.6, brink(-0.5, 0.3))}, {"papyrus", h(-0.7, 18, 0.6, brink(-0.8, 0.3))}, {"sedgeclump", h(-0.4, 18, 0.7, brink(-0.12, 0.8))}, {"marramclump", h(-1, 26, 0.7)}, {"lilypads", h(-0.6, 14, 0.8, brink(-1.6, -0.25))}, {"mangrove", h(0, 40, 0.8, brink(-1.1, 0.6))},
    // under it
    {"kelp", h(0, 40, 0.8)}, {"seagrass", h(0, 30, 0.55)}, {"coralbranch", h(0, 12, 0.6)}, {"coralhead", h(0, 16, 0.7)}, {"coralfan", h(0, 9, 0.7)},
    // small things
    {"daisies", h(-0.8, 14)}, {"poppies", h(-0.9, 20)}, {"buttercups", h(-0.7, 18)}, {"bluebells", h(0.8, 30)}, {"foxglove", h(0.1, 9)}, {"clover", h(-0.6, 9)}, {"fireweed", h(-0.5, 22)}, {"mushrooms", h(0.9, 5)}, {"toadstools", h(0.8, 5)}, {"clubmoss", h(0.5, 10)}, {"cottongrass", h(-0.9, 18)}, {"edelweiss", h(-0.9, 6)}, {"yarrow", h(-0.7, 12)}, {"lupin", h(-0.7, 16)}, {"sunflowers", h(-1, 24)}, {"desertbloom", h(-1, 26)}, {"glowbuds", h(0.3, 10)},
  };
  return all;
}
}  // namespace

const Habit& habitOf(std::string_view species) {
  static const Habit PLAIN = h(0, 30);
  const auto it = HABITS().find(species);
  return it == HABITS().end() ? PLAIN : it->second;
}
const Bed& bedOf(std::string_view form) {
  static const Named<Bed> BEDS{
    {"tor", {.on = "top", .lone = true}}, {"hoodoo", {.lone = true}}, {"spire", {.lone = true}}, {"arch", {.lone = true}}, {"stack", {.on = "sea", .lone = true}}, {"outcrop", {.on = "steep"}}, {"crag", {.on = "steep"}}, {"serac", {.on = "steep"}},
    {"iceberg", {.on = "afloat", .deep = 14, .lone = true}}, {"floe", {.on = "afloat", .deep = 1.5}},
  };
  static const Bed LOOSE;
  const Bed* b = BEDS.find(form);
  return b ? *b : LOOSE;
}

const Named<Tuft>& TUFTS() {
  static const Named<Tuft> all{
    {"grass", {{"turf", "meadowgrass", "sedge"}, 1}}, {"meadow", {{"meadowgrass", "turf", "sedge"}, 1}}, {"pasture", {{"turf"}, 1}}, {"drygrass", {{"drytuft", "tussock", "marram", "meadowgrass"}, 1}}, {"heath", {{"tussock", "sedge", "turf"}, 0.7}}, {"lichen", {{"sedge", "tussock"}, 0.35}},
    {"jungle", {{"meadowgrass", "sedge"}, 0.4}}, {"moss", {{"sedge", "turf"}, 0.3}}, {"litter", {{"turf", "meadowgrass"}, 0.12}}, {"needles", {{"sedge", "turf"}, 0.06}}, {"dirt", {{"turf", "drytuft"}, 0.12}}, {"redearth", {{"drytuft", "meadowgrass"}, 0.18}}, {"gravel", {{"drytuft", "sedge"}, 0.06}}, {"peat", {{"sedge", "tussock"}, 0.3}}, {"mud", {{"sedge"}, 0.18}},
    {"sand", {{"marram"}, 0.5}}, {"coral", {{"marram"}, 0.4}}, {"dune", {{"marram", "drytuft"}, 0.6}}, {"blacksand", {{"tussock"}, 0.4}}, {"ash", {{"drytuft"}, 0.25}}, {"cracked", {{"drytuft"}, 0.2}}, {"wheat", {{"wheat"}, 1}}, {"paddy", {{"rice"}, 1}},
  };
  return all;
}
const List<Str>& SOWN() {
  static const List<Str> all{"wheat", "paddy", "plough"};
  return all;
}

}  // namespace env::scatter
