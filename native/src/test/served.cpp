// What a server that draws nothing writes down of places, by `flexenv.h` alone: `served <file> [<file to write>]`. A line of the file is a request
// as JSON and, after a tab, the works that are asked for with it; a line that comes out is what there is of that place. scripts/served.ts holds
// it to what the TypeScript says of the same, and the same file comes out of it on every system.
#include "../../include/flexenv.h"
#include <cmath>
#include <cstdio>
#include <fstream>

using namespace flexenv;

static std::string text(double x) { char s[32]; std::snprintf(s, sizeof s, "%.17g", x); return s; }
static std::string text(const std::optional<double>& x) { return x ? text(*x) : "null"; }
static std::string text(const std::string& s) { return s; }
template <class T> std::string list(const std::vector<T>& all) {
  std::string s = "[";
  for (const T& x : all) {
    if (s.size() > 1) s += ',';
    if constexpr (requires { json(x); }) s += json(x);
    else s += text(x);
  }
  return s + "]";
}
/** What was asked for, or the end of it all with the reason. */
template <class T> T must(Answer<T> a) {
  if (!a) std::fprintf(stderr, "%s\n", a.why.c_str()), std::exit(2);
  return std::move(*a);
}

/** The nearest tree to the middle is felled, a stump is put there, and then all is as it was: what stands within 30 m each time, and what stops a body there. */
static std::string things(double place, const std::string& works) {
  const std::vector<Standing> trees = must(thingsNear(place, 0, 0, 250, {"trees"}));
  if (trees.empty()) std::fprintf(stderr, "no tree to fell\n"), std::exit(2);
  const Standing& tree = trees[0];
  const double x = tree.at[0], z = tree.at[2];
  const auto here = [&] {
    const auto is = must(thingOf(place, tree.id));
    return "{\"near\":" + list(must(thingsNear(place, x, z, 30))) + ",\"tree\":" + (is ? json(*is) : "null") + ",\"solid\":" + list(must(collidersIn(place, {x - 30, z - 30, x + 30, z + 30}))) + "}";
  };
  const auto boxes = [](const Dirty& d) {
    std::string s = "[";
    for (const auto& b : d) s += (s.size() > 1 ? ",[" : "[") + text(b[0]) + "," + text(b[1]) + "," + text(b[2]) + "," + text(b[3]) + "]";
    return s + "]";
  };
  const std::string stump = "{\"id\":\"felled\",\"kind\":\"put\",\"things\":[{\"id\":\"felled/1\",\"kind\":\"stump\",\"at\":[" + text(x) + "," + text(z) + "]}]}";
  const std::string before = here();
  // (the same works again change nothing of the land; but the model says from then on at what height they came to lie)
  if (!must(setWorks(place, works)).empty()) std::fprintf(stderr, "the same works made the land another\n"), std::exit(2);
  const std::string model = must(modelOf(place));
  const Dirty fell = must(setGone(place, {{tree.layer, {x, z}}}));
  const std::string felled = here();
  const Dirty put = must(setWorks(place, works.size() > 2 ? works.substr(0, works.size() - 1) + "," + stump + "]" : "[" + stump + "]"));
  const std::string cut = here(), saved = must(modelOf(place));
  // (one who loads what was stored has the same)
  const double again = must(hold(saved, true));
  if (list(must(thingsNear(again, x, z, 30))) != list(must(thingsNear(place, x, z, 30)))) std::fprintf(stderr, "a stored place is other than it was\n"), std::exit(2);
  letGo(again);
  must(setWorks(place, works)), must(setGone(place, {}));
  if (here() != before || must(modelOf(place)) != model) std::fprintf(stderr, "what was brought back is other than it was\n"), std::exit(2);
  if (setWorks(place, "[{\"id\":\"a\",\"kind\":\"heap\"}]") || setGone(place, {{"bushes", {x, z}}}) || thingsNear(place, x, z, -1) || must(modelOf(place)) != model) std::fprintf(stderr, "something wrong was taken for right\n"), std::exit(2);
  return "{\"before\":" + before + ",\"fell\":" + boxes(fell) + ",\"felled\":" + felled + ",\"put\":" + boxes(put) + ",\"cut\":" + cut + ",\"saved\":" + saved + "}";
}

int main(int argc, char** argv) {
  std::ifstream in(argc > 1 ? argv[1] : "");
  std::FILE* out = argc > 2 ? std::fopen(argv[2], "wb") : stdout;
  if (!in || !out) return std::fprintf(stderr, "served <file of requests> [<file to write>]\n"), 2;
  for (std::string line; std::getline(in, line);) {
    if (!line.empty() && line.back() == '\r') line.pop_back();
    const std::size_t tab = line.find('\t');
    Asked ask;
    if (!read(line.substr(0, tab), ask)) return std::fprintf(stderr, "no request: %s\n", line.c_str()), 2;
    if (tab != std::string::npos) ask.works = line.substr(tab + 1);
    const double place = must(hold(must(planned(ask)).model, true));
    const State winter = must(stateAt(place, {.day = 15, .hour = 9, .weather = "clear"}));
    const GameData game = must(derive(place));
    const auto& [x0, z0, x1, z1] = game.bounds.rect;
    const GroundGrid grid{.x = x0, .z = z0, .step = (x1 - x0) / 96, .nx = 97, .nz = std::floor((z1 - z0) / (x1 - x0) * 96) + 1};
    const std::vector<double> ground = must(groundOver(place, grid));
    const Floors deck = [](double x, double z, double from) { return std::abs(x) < 20 && std::abs(z) < 20 && from > 40 ? std::optional(Floor{.y = 40.5, .on = "deck"}) : std::nullopt; };
    std::vector<double> floors;
    std::vector<std::string> wet;
    for (std::size_t k = 0; k < ground.size(); k += 7) {
      const double x = grid.x + double(k % 97) * grid.step, z = grid.z + double(k / 97) * grid.step;
      // (one that asks for a point by itself is told what the grid has)
      if (must(groundAt(place, x, z)) != ground[k]) return std::fprintf(stderr, "a grid of heights is other than its points\n"), 2;
      floors.push_back(must(floorAt(place, x, z))), floors.push_back(must(floorAt(place, x, z, ground[k] + 0.4, winter)));
      floors.push_back(must(floorAt(place, x, z, 41, {}, deck)));
      const auto w = must(waterAt(place, x, z, winter));
      wet.push_back(w ? json(*w) : "null");
    }
    const std::array<double, 4> near{-90, -90, 90, 90};
    std::fprintf(out, "{\"game\":%s,\"ground\":%s,\"water\":%s,\"winter\":%s,\"wet\":%s,\"floors\":%s,\"colliders\":%s,\"ledges\":%s,\"things\":%s}\n", json(game).c_str(), list(ground).c_str(), list(must(waterOver(place, grid))).c_str(),
                list(must(waterOver(place, grid, winter))).c_str(), list(wet).c_str(), list(floors).c_str(), list(must(collidersIn(place, near))).c_str(), list(must(ledgesIn(place, near))).c_str(), things(place, ask.works.value_or("[]")).c_str());
    letGo(place);
  }
  return std::fclose(out) ? 2 : 0;
}
