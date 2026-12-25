#include "placeholder.h"
#include "../mesh/build.h"
#include "../rng.h"

namespace env::flora {
using mesh::Sink;

Species unwritten(std::string_view id) { return {.id = Str(id), .label = Str(id), .says = "", .tags = {}, .layer = "trees", .form = "ball", .height = {6, 12}, .spread = 0.6, .girth = 0.05, .clear = 0.3, .warmth = {-10, 30}, .rain = {0, 1}, .damp = {0, 1}, .steep = 40, .under = {}, .bark = "bark", .leaves = {"#6f8a3c", "#4f7030", "#b07a2c", std::nullopt}, .leaf = "oval", .p = {}}; }
namespace {
Plant plant(const Species& s, int variant) {
  const double height = stream(hash(variant, s.id), "size").range(s.height[0], s.height[1]), trunk = (height * s.girth) / 2;
  Plant p{.species = s.id, .variant = variant, .height = height, .trunk = trunk, .crown = (height * s.spread) / 2, .clear = height * s.clear};
  if (s.layer == "trees") p.solids.push_back(CylinderSolid{.at = {0, 0, 0}, .radius = trunk, .height = height * 0.7});
  return p;
}
Mesh mesh(const Species& s, int variant, const PlantOptions& o) {
  const Plant p = plant(s, variant);
  Sink bark, leaf;
  const int sides = o.lod ? 5 : 8;
  for (int j = 0; j < 2; j++) for (int i = 0; i <= sides; i++) {
    const double a = (double(i) / sides) * TAU;
    bark.vertex({cos(a) * p.trunk * (j ? 0.6 : 1), j * p.height * 0.7, sin(a) * p.trunk * (j ? 0.6 : 1)}, {cos(a), 0, sin(a)}, {double(i) / sides, j * p.height * 0.7});
  }
  for (int i = 0; i < sides; i++) bark.tri(i, i + sides + 1, i + 1), bark.tri(i + 1, i + sides + 1, i + sides + 2);
  const double cy = (p.height + p.clear) / 2, ry = (p.height - p.clear) / 2;
  const int rings = o.lod ? 4 : 7;
  leaf.moves = {0.3, 0.05, 0.5};
  for (int j = 0; j <= rings; j++) for (int i = 0; i <= sides; i++) {
    const double a = (double(i) / sides) * TAU, b = (double(j) / rings) * (TAU / 2);
    const P3 n{cos(a) * sin(b), cos(b), sin(a) * sin(b)};
    leaf.vertex({n[0] * p.crown, cy + n[1] * ry, n[2] * p.crown}, n, {double(i) / sides, double(j) / rings});
  }
  for (int j = 0; j < rings; j++) for (int i = 0; i < sides; i++) {
    const int a = j * (sides + 1) + i;
    leaf.tri(a, a + 1, a + sides + 1), leaf.tri(a + 1, a + sides + 2, a + sides + 1);
  }
  const auto f = [&](const Sink& k) { return o.look.facet ? mesh::faceted(k.buffers()) : k.buffers(); };
  Mesh m;
  m.groups.push_back({.name = s.id, .layer = "plant", .parts = {{"bark", f(bark)}, {"leaves", f(leaf)}}});
  m.paints = {{"bark", {.color = "#5e4a38", .kind = "matte", .surface = s.bark}}, {"leaves", {.color = *s.leaves[1], .kind = "matte"}}};
  m.triangles = static_cast<int>((bark.idx.size() + leaf.idx.size()) / 3), m.lod = o.lod;
  return m;
}
}  // namespace
const Grower& ball() { static const Grower g{plant, mesh}; return g; }

}  // namespace env::flora
