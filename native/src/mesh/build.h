// A sink for triangles of one paint, for whatever is drawn piece by piece: a trunk, a bough, a boulder.
#pragma once
#include "types.h"

namespace env::mesh {

inline P3 cross(const P3& a, const P3& b) { return {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
inline P3 unit(const P3& a) { const double l = either(std::sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), 1); return {a[0] / l, a[1] / l, a[2] / l}; }

struct Ball { List<P3> ways; List<std::array<int, 3>> faces; };
/** The points and faces of a ball: an icosahedron whose faces are cut in four so many times. */
const Ball& ball(int cuts);

struct Sink {
  List<double> pos, nor, col, uv, sway;
  List<int> idx;
  /** What is added next is tinted so, and moves so in the wind. */
  P3 tint{1, 1, 1}, moves{0, 0, 0};
  int count() const { return static_cast<int>(pos.size() / 3); }
  /** Left out, `tint` and `moves` are the sink's. */
  int vertex(const P3& p, const P3& n, const V2& u = {0, 0}, const Opt<P3>& tint = {}, const Opt<P3>& moves = {});
  /** Three vertices already put, the front the side they go anticlockwise on. */
  void tri(int a, int b, int c) { idx.push_back(a), idx.push_back(b), idx.push_back(c); }
  /**
   * A bent pipe along a line, with a radius at each point: a trunk, a bough, a stalk. `u` runs round it in metres at its foot and `v` along
   * it, so bark keeps its size. A point's `moves` may be given; the last ring closes to a tip if its radius is 0.
   */
  void tube(const List<P3>& line, const List<double>& radii, int sides, Call<P3(int)> moves = nullptr, Call<P3(int)> tint = nullptr);
  /**
   * A card for a picture: its foot at `at`, going `up` for `high` metres and `wide` across along `side`. The picture's lower edge is at the foot.
   * `normal` (left out, the way it faces) bends its light: give the way out of the crown and a card is lit as part of a round mass. `bend` curls its tip that way.
   */
  void card(const P3& at, const P3& up, const P3& side, double high, double wide, const Opt<P3>& normal = {}, double bend = 0, const Opt<P3>& foot = {}, const Opt<P3>& tip = {});
  /** A round mass: a ball cut from an icosahedron `cuts` times, each point put out by what `shape` gives for its way out of the middle (metres). Normals follow the shape. */
  void blob(const P3& at, int cuts, Call<double(const P3&)> shape, Call<P3(const P3&)> tint = nullptr, Call<P3(const P3&)> moves = nullptr);
  Buffers buffers() const;
};
/** The same triangles with no vertex shared and each facing its own way: flat facets. */
Buffers faceted(const Buffers& b);

}  // namespace env::mesh
