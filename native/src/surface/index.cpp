#include "index.h"
#include "../own.h"
#include "../rng.h"
#include "drawn.h"
#include "leaves.h"
#include "painted.h"
#include "rock.h"
#include "thing.h"

namespace env::surface {

const List<Str>& LEAF_SHAPES() {
  static const List<Str> all{
    // twigs with their leaves on
    "oak", "beech", "birch", "maple", "ash", "willow", "poplar", "olive", "holly", "hazel", "round", "small", "acacia", "fig", "jungle", "eucalyptus", "blossom", "ginkgo", "spruce", "pine", "fir", "larch", "cypress", "cedar", "yew", "araucaria", "heather", "gorse", "broom", "sage", "lavender", "bare",
    // one great leaf
    "palm", "datepalm", "fern", "bracken", "treefern", "cycad", "banana", "elephantear", "bamboo",
    // blades and ears
    "grass", "drygrass", "sedge", "reed", "cattail", "wheat", "rice", "maize", "papyrus", "cottongrass", "kelp", "seagrass",
    // flowers
    "daisy", "poppy", "buttercup", "bluebell", "foxglove", "clover", "fireweed", "edelweiss", "yarrow", "lupin", "sunflower", "desertbloom", "lilypad", "petal",
    // of no world of ours
    "glowbud", "coil", "veil", "chitin",
  };
  return all;
}

namespace {
const Named<Recipe>& REAL() {
  static const Named<Recipe> all = [] { Named<Recipe> l = EARTH(); l.take(ROCK()), l.take(THING()); return l; }();
  return all;
}
/** Wrapping and halving both count on it, and any other size would come out as a patchwork with no word said. */
void sized(int size) {
  if (!(size >= 8) || (size & (size - 1)) != 0) throw Refused("a picture's side is a power of two from 8 up, not " + text(size));
}
/** A picture of a project's own, if it is as large as was asked: one of another size would be drawn as stripes. */
void whole(const Bytes& b, int size, const Str& what, const char* k) {
  if (b.size() != static_cast<std::size_t>(size) * size * 4) throw Refused(what + " was asked for " + text(size) + " pixels a side, four numbers each, and its `" + k + "` has " + text(static_cast<double>(b.size())));
}
}  // namespace

SurfaceMaps surfaceMaps(const Str& id, const MapOptions& o) {
  sized(o.size);
  const SurfaceInfo& info = surfaceInfo(id);
  if (const auto* draw = ownArt().surfaces.find(id)) if (auto own = (*draw)(o)) {
    const Str what = "the surface \"" + id + "\"";
    whole(own->color, o.size, what, "color"), whole(own->detail, o.size, what, "detail");
    return {o.size, own->metres.value_or(info.metres), own->deep.value_or(0.05 * info.metres), std::move(own->color), std::move(own->detail)};
  }
  Sheet s(o.size, info.metres, hash(1, id), info.rough);
  if (o.style == "real") REAL().at(id)(s);
  else if (o.style == "painted") painted(id, REAL().at(id), s, info.rough);
  else drawn(id, s, o.style == "ink");
  Sheet::Pictures p = s.finish(meanOf(id));
  return {o.size, info.metres, p.deep, std::move(p.color), std::move(p.detail)};
}
LeafPicture leafPicture(const Str& shape, const MapOptions& o) {
  sized(o.size);
  if (const auto* draw = ownArt().leaves.find(shape)) if (auto own = (*draw)(o)) {
    const Str what = "the leaf \"" + shape + "\"";
    // (it may say a size of its own, and is held to that)
    if (own->size == 0) own->size = o.size;
    whole(own->color, own->size, what, "color"), whole(own->ways, own->size, what, "ways");
    return std::move(*own);
  }
  return drawLeaf(shape, o.size, Manner(o.style));
}

}  // namespace env::surface
