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
    std::fprintf(out, "{\"game\":%s,\"ground\":%s,\"water\":%s,\"winter\":%s,\"wet\":%s,\"floors\":%s,\"colliders\":%s,\"ledges\":%s}\n", json(game).c_str(), list(ground).c_str(), list(must(waterOver(place, grid))).c_str(),
                list(must(waterOver(place, grid, winter))).c_str(), list(wet).c_str(), list(floors).c_str(), list(must(collidersIn(place, near))).c_str(), list(must(ledgesIn(place, near))).c_str());
    letGo(place);
  }
  return std::fclose(out) ? 2 : 0;
}
