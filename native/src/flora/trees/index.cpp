#include "index.h"
#include "../../maths.h"
#include "../../rng.h"
#include "../seen.h"
#include "bark.h"
#include "crown.h"
#include "foliage.h"

namespace env::flora::trees {
namespace {
/** The height a post is as thick at as the trunk that is drawn, metres: a body is stopped by the widest of it between its ankles and its head, and what spreads does so towards the ground. */
constexpr double MET = 0.5;
/** Over this nothing stops a man, metres. */
constexpr double HEAD = 1.9;
/** Ways round a trunk that it is measured in. */
constexpr int WAYS = 24;
double mean(const List<double>& r) {
  double sum = 0;
  for (const double l : r) sum += l;
  return sum / double(r.size());
}
/** How thick it is drawn there, and all its stems together. */
double thickOf(const Frame& f) { return (f.stems.empty() ? 0 : f.trunk * 0.5) + mean(girthOf(f, 0, MET, WAYS)); }
double dist(const V2& a, const V2& b) { return sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
/** The least ring about a trunk with ribs as deep as a man: its outermost points, and no more of them than show. */
Ring hullOf(const List<double>& r) {
  const std::size_t n = r.size();
  Ring at(n), out;
  for (std::size_t i = 0; i < n; i++) at[n - 1 - i] = {cos((double(i) / double(n)) * TAU) * r[i], -sin((double(i) / double(n)) * TAU) * r[i]};
  std::size_t first = 0;
  for (std::size_t i = 0; i < n; i++) if (at[i][0] > at[first][0]) first = i;
  for (std::size_t i = 0; i <= n; i++) {
    const V2& c = at[(first + i) % n];
    while (out.size() > 1) {
      const V2 &a = out[out.size() - 2], &b = out.back();
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0.02 * dist(a, c)) break;
      out.pop_back();
    }
    out.push_back(c);
  }
  out.pop_back();
  return out;
}
/** A post for one of its stems: as thick as that is drawn, and where it is at a man's chest if it leans. */
CylinderSolid postOf(const Frame& f, int stem, double height) {
  const P3 at = stemAt(f, stem, 1);
  return {.at = {at[0], 0, at[2]}, .radius = mean(girthOf(f, stem, MET, WAYS)), .height = height};
}
/** What stops a body: a post as thick as the trunk is drawn, or one to each stem, and what stands round it. */
List<Solid> solidsOf(const Frame& f) {
  const Numbers& p = f.p;
  const double trunk = f.trunk, height = f.height, clear = f.clear, high = max(min(height * 0.9, clear + (height - clear) * 0.35), 2), inner = trunk * 0.6;
  const List<double> ring = girthOf(f, 0, MET, WAYS);
  CylinderSolid post = postOf(f, 0, high);
  List<Solid> out;
  const auto walls = [&] { for (const Wall& w : wallsOf(f)) out.push_back(BoxSolid{.at = {(cos(w.way) * (w.far + inner)) / 2, 0, (-sin(w.way) * (w.far + inner)) / 2}, .size = {w.far - inner, w.high, w.thick}, .yaw = w.way}); };
  if (p.hollow != 0) {
    // (a ring with a gap where the hollow opens, so that one can step in)
    walls();
    const double top = p.hollow * height, within = trunk * 0.53;
    post.at[1] = top, post.height = high - top, out.push_back(post);
    for (int k = 0; k < 8; k++) {
      const double a = -TAU / 4 + 0.72 + ((k + 0.5) / 8) * (TAU - 1.44), far = ring[static_cast<int>(round((a / TAU + 1) * WAYS)) % WAYS];
      out.push_back(BoxSolid{.at = {(cos(a) * (far + within)) / 2, 0, (-sin(a) * (far + within)) / 2}, .size = {far - within, top, far * 0.6}, .yaw = a});
    }
  } else if (p.stilts != 0) {
    out.push_back(post);
    for (int i = 0; i < p.stilts; i++) {
      // (a wall under each arch, out from where it is over a man's head)
      const Stilt s = stiltOf(f, i);
      const P3 a = s.at(s.up > HEAD ? sqrt((1 - HEAD / s.up) / 1.03) : 0), b = s.at(1);
      const double x = b[0] - a[0], z = b[2] - a[2];
      out.push_back(BoxSolid{.at = {(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2}, .size = {sqrt(x * x + z * z) + s.thick, min(s.up, HEAD), s.thick * 2}, .yaw = atan2(-z, x)});
    }
  } else if (p.props != 0) {
    out.push_back(post);
    for (const V2& at : f.props) {
      const double deep = propDeep(f, at[0], at[1]);
      out.push_back(CylinderSolid{.at = {at[0], -deep, at[1]}, .radius = trunk * 0.24, .height = clear + deep});
    }
  } else if (!f.stems.empty()) for (int k = 0; k < static_cast<int>(f.stems.size()); k++) out.push_back(postOf(f, k, high));
  else if (p.snapped > 0.1) post.height = height, out.push_back(post);
  else {
    if (maxOf(ring) - post.radius > 0.15 && p.buttress == 0) out.push_back(PrismSolid{.outline = {{hullOf(ring)}}, .y = high, .thick = high});
    else out.push_back(post);
    walls();
  }
  return out;
}
Plant plantOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Plant> kept;
  return kept.of({s.id, variant}, [&] {
    const Frame& f = frameOf(s, variant);
    return Plant{.species = s.id, .variant = variant, .height = f.height, .trunk = thickOf(f), .crown = f.crown, .clear = f.clear, .solids = solidsOf(f)};
  });
}

/** Draws every part to exactly the height and the width the tree is said to have: no look or level is a head taller than another. */
void fit(const Tree& t, std::initializer_list<Sink*> sinks, const Sink* cards) {
  double high = 0, wide = 0;
  const auto see = [&](double x, double y, double z) { high = max(high, y), wide = max(wide, x * x + z * z); };
  for (const Sink* s : sinks) {
    if (s == cards) seen(*s, see);
    else for (std::size_t i = 0; i < s->pos.size(); i += 3) see(s->pos[i], s->pos[i + 1], s->pos[i + 2]);
  }
  if (high == 0) return;
  // (the trunk keeps the thickness that stops a body: only what stands well out from it is moved)
  const double up = t.height / high, out = clamp(t.crown / sqrt(wide), 0.7, 1.4), near = min(t.trunk * 1.5, t.crown * 0.3), far = min(t.trunk * 4, t.crown * 0.75);
  for (Sink* s : sinks) for (std::size_t i = 0; i < s->pos.size(); i += 3) {
    double* const at = &s->pos[i];
    const double k = lerp(1, out, smooth(near, far, sqrt(at[0] * at[0] + at[2] * at[2])));
    at[0] *= k, at[2] *= k;
    if (at[1] > 0) at[1] *= up;
  }
}
/** Flat facets, each of one tint a little its own. */
Buffers cut(const Buffers& b, uint32_t seed) {
  Buffers f = mesh::faceted(b);
  for (std::size_t t = 0; t < f.color.size(); t += 9) {
    const double k = lerp(0.9, 1.1, roll2(seed, t, 1));
    for (std::size_t c = t; c < t + 3; c++) f.color[c] = f.color[c + 3] = f.color[c + 6] = ((f.color[c] + f.color[c + 3] + f.color[c + 6]) / 3) * k;
  }
  return f;
}

/** The most triangles a tree may have, by level: with every leaf, and in the looks of few shapes. */
const std::array<int, 3>& MOST(std::string_view leaves) {
  static const Named<std::array<int, 3>> all{{"cards", {22000, 3900, 186}}, {"clumps", {8400, 1900, 186}}, {"blobs", {3200, 900, 118}}, {"facets", {2200, 700, 118}}, {"shards", {2200, 460, 118}}};
  return all.at(leaves);
}
bool bareSome(const Species& s) { return some(s.leaves, [](const Opt<Str>& c) { return !c; }); }
Wood woodOf(const Tree& t, const PlantOptions& o, const List<Lobe>* within) {
  const Look& look = o.look;
  const int lod = o.lod;
  const double chunk = look.chunk;
  const Crown is = crownOf(t);
  const bool cards = look.leaves == "cards", blobs = look.leaves == "blobs", cut = look.leaves == "shards", bare = t.sites.empty();
  // (what a close crown hides is not made, but if it is bare for a season there must be something to see then)
  const bool falls = bareSome(t.s) && (blobs || look.leaves == "facets" || look.leaves == "shards") && lod < 2, closed = (is.tiers && !cards) || (is.column && (lod > 0 || !cards));
  const int few = falls ? (blobs ? 34 : cut ? 60 : 22) - (cut ? 24 : 10) * lod : 1;
  Wood w{.most = MOST(look.leaves)[lod] * (bare ? 0.9 : 0.36), .within = within, .falls = falls, .reach = falls && closed ? (is.tiers ? 0.5 : 0.7) : 1, .seated = cut && lod < 2};
  if (lod == 0) {
    w.limbs = (within ? falls : closed) ? few : is.column ? 40 : static_cast<int>(bare ? round(lerp(1000, 60, min(1, chunk * 1.15))) : chunk < 0.5 ? 1000 : round(lerp(90, 14, clamp((chunk - 0.5) / 0.35))));
    w.sides = static_cast<int>(round((cut ? 7 : lerp(24, 9, chunk)) * (t.trunk > 1.2 ? 1.6 : 1))), w.least = falls ? 0 : within ? t.trunk * 0.17 : chunk * 0.055 * min(1, t.trunk * 3), w.spare = lerp(2.2, 3.4, chunk), w.rough = look.rough;
  } else if (lod == 1) w.limbs = falls ? few : closed && !within ? 1 : cards || bare ? 34 : 9, w.sides = cards ? 8 : cut && !bare ? 5 : 7, w.least = falls ? 0 : within ? t.trunk * 0.17 : 0.012, w.spare = 3, w.rough = 0;
  else w.limbs = bare ? 24 : static_cast<int>(min(3, t.p.arms)), w.sides = 3, w.least = 0, w.spare = bare ? 5 : 14, w.rough = -1;
  return w;
}
/** The colour that a tree of a kind may lean to beside its fellows: lighter and a little warmer, and never that of another season. */
Str cousin(const Str& colour) { return tinted(colour, {1.7, 1.45, 1.25}); }
/** How much lighter the picture of a leaf is than most of them, where that is much: a crown without a picture has it from its paint. */
double paleOf(const Str& leaf) { return leaf == "willow" ? 1.4 : leaf == "cypress" ? 1.28 : leaf == "hazel" ? 1.1 : 1; }
/**
 * Leaves as a look would paint them. Where they are one mass and not many with shade between them they are fresh and light, as in a picture book: what is green all the year stays the deeper and cooler of the two, and what is not
 * green keeps its hue. A look that lays on more colour takes the blue out of a dark green, and what is left is yellow: it is given more of it to begin with.
 */
std::array<Opt<Str>, 4> drawnAs(const Species& s, const Look& look) {
  if (look.leaves == "cards") return s.leaves;
  const bool cut = look.leaves == "shards", solid = cut || look.leaves == "blobs" || look.leaves == "facets", always = s.leaves[3].has_value();
  const P3 by = !solid ? P3{0.94, 1.02, 1 + (look.saturation - 1) * (always ? 2 : 4)} : always ? P3{0.9, 1.25, 1.5} : P3{1.2, 1.42, 2};
  const double k = paleOf(s.leaf);
  std::array<Opt<Str>, 4> out = s.leaves;
  for (Opt<Str>& c : out) if (c) {
    const P3 l = linearOf(*c);
    // (in flat pieces it is olive, as leaves are with the sun on them, but no farther than it is green yet)
    if (cut && l[1] > l[0] && l[1] > l[2]) c = tinted(*c, {min(1.22, (0.84 * 1.12 * l[1]) / l[0]) * k, 1.12 * k, 1.2 * k});
    else if (l[1] > l[0] && l[1] > l[2]) c = between(tinted(*c, by), always ? "#3f9a62" : "#5fae44", solid ? 0.25 : 0);
    else if (solid) c = tinted(*c, {1.1, 1.6, 1.5});
  }
  return out;
}

static bool opens(const Tree& t, const Look& look) { return look.leaves == "shards" && !t.sites.empty() && !openOf(t, 2).up.empty(); }
Mesh meshOf(const Species& s, int variant, const PlantOptions& o) {
  const Tree& t = treeOf(s, variant);
  const Look& look = o.look;
  const int lod = o.lod;
  const Numbers& p = t.p;
  Sink wood, leaf, twigs, fruit;
  const bool leafy = !t.sites.empty(), cards = look.leaves == "cards", drawn = cards || look.leaves == "clumps", picture = leafy && drawn, falls = bareSome(s);
  const auto own = drawnAs(s, look);
  List<Lobe> bulks;
  int low = -1;
  if (look.leaves == "shards" && leafy && !o.shade) if (Opened open = openOf(t, lod); !open.up.empty()) bulks = std::move(open.up), low = static_cast<int>(open.low.size()), append(bulks, open.low);
  if (bulks.empty() && leafy && !drawn) bulks = bulksOf(t, lod);
  Wood has = woodOf(t, o, bulks.empty() ? nullptr : &bulks);
  has.open = low >= 0;
  drawWood(t, wood, look, has);
  if (p.fruit != 0 && lod == 0) drawFruit(t, fruit, static_cast<int>(round(p.fruit * lerp(1, 0.35, look.chunk))), p.fruitsize * (1 + 1.6 * look.chunk), bulks);
  if (falls && picture && lod < 2) brush(t, twigs, lod ? 110 : static_cast<int>(round(lerp(340, 150, look.chunk))));
  const double most = MOST(look.leaves)[lod] * (cards && !lod ? 1 - 0.75 * look.chunk * look.chunk - 0.38 * look.chunk : 1);
  const auto left = [&] { return static_cast<int>(max(lod < 2 ? 8 : 3, floor((most - double(wood.idx.size() + leaf.idx.size() + twigs.idx.size() + fruit.idx.size()) / 3) / 2))); };
  if (leafy) foliage(t, leaf, {.look = look, .lod = lod, .picture = drawn, .bulks = bulks, .low = low, .left = left});
  fit(t, {&wood, &leaf, &twigs, &fruit}, drawn && lod == 2 ? &leaf : nullptr);
  const Str brown = hexOf(p.wood);
  const auto make = [&](const Sink& k) { return look.facet ? cut(k.buffers(), t.seed) : k.buffers(); };
  // (a tree of blossom is told near by from its leaves, which come when that has gone; farther off one picture is both)
  const bool blooms = s.leaf == "blossom" && cards && lod == 0;
  Mesh m;
  Group group{.name = s.id, .layer = "plant", .parts = {}, .palette = {}};
  const auto put = [&](const char* name, Buffers b, Paint paint) {
    m.triangles += static_cast<int>(b.index ? b.index->size() : b.position.size() / 3) / 3;
    group.parts[name] = std::move(b), m.paints[name] = std::move(paint);
  };
  const auto bark = [&] { put("bark", make(wood), {.color = brown, .varies = between(brown, "#8a8478", 0.25), .turns = {}, .kind = "matte", .surface = s.bark, .picture = {}, .both = {}}); };
  if (!leafy) bark();
  else {
    const Str summer = *own[1];
    Paint leaves{.color = summer, .varies = cousin(summer), .turns = own, .kind = "leaf", .surface = {}, .picture = {}, .both = {}};
    if (blooms) (*leaves.turns)[0].reset();
    if (picture) leaves.picture = blooms ? "beech" : s.leaf, leaves.both = true, leaves.surface = "leaf";
    // what is bare for a season keeps its twigs apart from its leaves; what never is needs but one paint as soon as its bark is too far off to be looked at
    if (lod == 2 || (lod == 1 && !falls)) {
      // (right in summer: whoever turns the leaves with the year leaves out what is laid at the stalk)
      pour(wood, leaf, STALK, tintTo(summer, brown));
      leaves.turns = {own[0], own[1], orElse(own[2], HAZE), orElse(own[3], HAZE)};
      put("leaves", make(leaf), leaves);
    } else {
      const Paint fine{.color = between(brown, "#33261f", 0.82), .varies = {}, .turns = {}, .kind = "matte", .surface = {}, .picture = "bare", .both = true};
      if (lod == 1 && twigs.count()) pour(wood, twigs, STALK, tintTo(fine.color, brown));
      else bark();
      if (twigs.count()) put("twigs", make(twigs), fine);
      const Buffers shape = make(leaf);
      put("leaves", shape, leaves);
      // (on the same twigs; `color` is for whoever has no year, and to them it is one with the leaves)
      if (blooms) {
        Paint blossom = leaves;
        blossom.picture = s.leaf, blossom.turns = {own[0], {}, {}, {}};
        put("blossom", shape, blossom);
      }
      if (fruit.count()) put("fruit", make(fruit), {.color = "#b9352a", .varies = {}, .turns = std::array<Opt<Str>, 4>{Opt<Str>(), "#a8963c", "#b9352a", Opt<Str>()}, .kind = "matte", .surface = {}, .picture = {}, .both = {}});
    }
  }
  m.groups.push_back(std::move(group)), m.lod = lod;
  return m;
}
}  // namespace

bool showsBoughs(const Species& s, int variant, const Look& look) { return GROWERS().find(s.form) && opens(treeOf(s, variant), look); }
const Named<Grower>& GROWERS() {
  static const Grower grower{.plant = plantOf, .mesh = meshOf};
  static const Named<Grower> all{{"boughs", grower}, {"tiers", grower}, {"forks", grower}, {"stubs", grower}};
  return all;
}

}  // namespace env::flora::trees
