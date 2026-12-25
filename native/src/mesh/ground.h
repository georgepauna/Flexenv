// The ground of a tile as triangles. At level 0 it is the lattice that is walked, point for point; each level above it has
// squares twice as wide. Pits and walls are cut along their own outlines at every level, so no edge of one is a saw's. A
// skirt hangs from the edges, as deep as the greatest crack there can be against the levels beside it.
#pragma once
#include "../land/types.h"
#include "../sky/types.h"
#include "types.h"
#include "water.h"

namespace env::mesh {

struct GroundOptions {
  /** How deep the skirt hangs, metres; 0 for none. Left out, as deep as it must. */
  Opt<double> skirt;
  /** The moment the snow, the wet and the ice on it are of. */
  const Now* now = nullptr;
  /** How much of the sky the trees over a place shut out, 0 to 1, and how high they are, metres: for painting far woods. */
  Fn<V2(double x, double z)> crown;
  /** The tile goes on over the edge of the place (`aroundOf`), and what lies on it there is the country's. */
  bool past = false;
};
/** Tiles by what they are, in the order they came, for taking some out again and putting others in. */
class TileSet {
  List<Opt<Tile>> all;
  std::unordered_map<int64_t, int> at;
  static int64_t keyOf(const Tile& t) { return ((int64_t(t.i) + 32768) * 65536 + t.j + 32768) * 32 + t.level + 8; }

 public:
  void put(const Tile& t) { const auto [it, fresh] = at.try_emplace(keyOf(t), static_cast<int>(all.size())); if (fresh) all.push_back(t); else all[it->second] = t; }
  bool has(const Tile& t) const { return at.count(keyOf(t)) > 0; }
  /** Whether it was there. */
  bool drop(const Tile& t) { const auto it = at.find(keyOf(t)); if (it == at.end()) return false; all[it->second].reset(), at.erase(it); return true; }
  List<Tile> list() const { List<Tile> out; for (const auto& t : all) if (t) out.push_back(*t); return out; }
};
/** Where a tile lies in plan. */
Rect tileRect(const Land& land, const Tile& t);
/** The highest level of tile there is any use for: one that holds a quarter of the place; with what lies round it (`past`), one more. */
int topLevel(const Land& land, bool past = false);
/**
 * Half of how far what is the place's own goes, in x and in z: its ground to the last point, its plants and stones. Past its edge
 * that is half a kilometre at the least, or as far as the raster of the country goes, and always whole tiles.
 */
V2 aroundOf(const Land& land);
/**
 * The tiles that cover the place, each at the level its distance from the eye asks for: at the finest within `near` metres, and
 * at each level above twice as far. They cover it once and without a hole, and two that touch are never more than one level apart.
 * With `past` they go on over its edge, as far as `aroundOf` says.
 */
List<Tile> tilesFor(const Land& land, const P3& eye, double near, bool past = false);
/** The mesh, and of each vertex past those of the lattice the one it hangs from, or -1. */
struct GroundLaid { Mesh mesh; List<int> from; };
GroundLaid groundLaid(const Land& land, const Tile& tile, const GroundOptions& o = {});
inline Mesh groundMesh(const Land& land, const Tile& tile, const GroundOptions& o = {}) { return groundLaid(land, tile, o).mesh; }

}  // namespace env::mesh
