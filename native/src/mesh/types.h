// Geometry as plain arrays, in the shape Flexitect gives it: groups, and in each a set of buffers to a paint. What a landscape needs
// more is optional: an index, how far wind moves a vertex, and how much of each surface lies on the ground at it.
#pragma once
#include "../geom.h"

namespace env {

struct Buffers {
  Floats position, normal;
  /** A tint a vertex, linear, multiplied into the paint's colour. */
  Floats color;
  /** In metres, laid so that grain runs the way the thing does; on a leaf card 0 to 1 over its picture. */
  Floats uv;
  Opt<List<uint32_t>> index;
  /** Three numbers a vertex: how far wind moves it (metres at a gale, of the whole bough and of the leaf alone) and when in the gust (0 to 1). */
  Opt<Floats> sway;
  /** Ground: how much of each of the group's surfaces (`Group.palette`, in its order) lies at a vertex: eight numbers a vertex, adding to 255. */
  Opt<Bytes> share;
  /** Ground: the height each vertex has at the next level up, so that a change of level slides and does not jump. */
  Opt<Floats> morph;
  /** Ground: how much of the sky over a vertex is shut out by the trees that stand there, and how high they are (255: 40 m): what a far wood is painted by. */
  Opt<Bytes> crown;
  /** Water: how deep it is, and how it runs in plan, m/s. */
  Opt<Floats> depth, flow;
  /** Water: whose it is: 0 the sea's, which tide moves; 1 a lake's, 2 a river's, 3 what was dug. */
  Opt<Bytes> whose;
};
FIELDS(Buffers, position, normal, color, uv, index, sway, share, morph, crown, depth, flow, whose)
struct Paint {
  Str color;
  /** Another it varies towards from one plant to the next (`Strewn.tint`). */
  Opt<Str> varies;
  /** Its colour in spring, summer, autumn and winter in place of `color`; nothing where it is not there. */
  Opt<std::array<Opt<Str>, 4>> turns;
  /** `matte`, `leaf`, `glass`, `ice`, `water`, `glow`, `metal` or `ground`. */
  Str kind;
  /** What it is made of: an id of `SURFACE_IDS`. */
  Opt<Str> surface;
  /** A picture cut out of it: a name of `LEAF_SHAPES`; `uv` is then 0 to 1 over the picture. */
  Opt<Str> picture;
  /** Seen from both sides. */
  Opt<bool> both;
};
FIELDS(Paint, color, varies, turns, kind, surface, picture, both)
struct Group {
  Str name;
  /** `ground`, `water`, `plant`, `rock`, `ice` or `backdrop`. */
  Str layer;
  Named<Buffers> parts;
  /** Of ground: the surfaces its `share` speaks of, eight at the most, the commonest first. */
  Opt<List<Str>> palette;
};
FIELDS(Group, name, layer, parts, palette)
struct Mesh {
  List<Group> groups;
  Named<Paint> paints;
  int triangles = 0;
  /** The level it was made for. */
  int lod = 0;
};
FIELDS(Mesh, groups, paints, triangles, lod)

}  // namespace env
