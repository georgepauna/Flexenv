#include "foliage.h"
#include "../../maths.h"
#include "../../rng.h"
#include "../../surface/index.h"
#include "crown.h"
#include "wood.h"

namespace env::flora::trees {

Crown crownOf(const Tree& t) {
  const Numbers& p = t.p;
  const bool tiers = !t.skirts.empty(), column = p.about > 0 && p.tuft == 0;
  return {.tiers = tiers, .column = column, .weeps = p.hang > 0.3, .plates = p.flat < 0.45 && !tiers && !column};
}
List<Lobe> bulksOf(const Tree& t, int lod) {
  const Numbers& p = t.p;
  const Crown c = crownOf(t);
  if (c.tiers || c.column) return {};
  const double squat = p.flat < 0.6 ? p.flat * 1.1 : clamp((0.3 * (t.height - t.clear)) / t.crown, 0.74, 1.25);
  const auto by = [&](int near, int across) { return lod ? across : near; };
  const int many = lod == 2 ? (c.weeps ? 1 : p.arms > 2 || p.stilts != 0 || p.props != 0 || p.stems > 1 ? 3 : c.plates ? 5 : 4) : p.tuft != 0 && p.about != 0 ? by(18, 11) : c.plates ? by(11, 9) : p.flat < 0.6 ? by(8, 7) : c.weeps ? by(6, 3) : t.height - t.clear > t.crown * 2.6 ? by(7, 5) : by(10, 7);
  List<Lobe> all = masses(t, many, squat);
  for (Lobe& l : all) l.wide *= lerp(1.04, 0.84, p.airy), l.high *= lerp(1.04, 0.86, p.airy);
  if (!c.plates) all = joined(all, lod == 2 ? 0.72 : 0.86);
  if (c.weeps) append(all, drapes(t, 9 - 3 * lod));
  return all;
}
Opened openOf(const Tree& t, int lod) {
  const Crown is = crownOf(t);
  if (is.tiers || is.column || is.plates || is.weeps || t.p.tuft != 0) return {};
  Tree over = t;
  over.lobes.clear();
  List<Lobe> low;
  for (const Lobe& l : t.lobes) {
    const P3 c = t.axis(l.at[1]);
    if (l.at[1] - l.high > t.clear + (t.height - t.clear) * 0.2) over.lobes.push_back(l);
    else if (long_({l.at[0] - c[0], 0, l.at[2] - c[2]}) > 0.4 * t.crown) low.push_back({l.at, l.wide * 0.85, l.high * 0.8});
  }
  if (over.lobes.size() < 4) return {};
  if (lod == 2) append(over.lobes, low);
  return {bulksOf(over, lod), lod < 2 ? low : List<Lobe>()};
}
void foliage(const Tree& t, Sink& leaf, const Foliage& o) {
  const Numbers& p = t.p;
  const Look& look = o.look;
  const List<Lobe>& bulks = o.bulks;
  const int lod = o.lod;
  const Crown is = crownOf(t);
  const bool ink = look.surface == "ink", clumps = look.leaves == "clumps";
  std::size_t plain = 0;
  // (the dark heart of a crown, that stops the sky from showing through all of it; flat beneath, where one who stands under it would see it bare)
  const auto heart = [&](int many, int cuts, double size, double dark, double rough = 0.2) {
    Sink core;
    const auto tint = [&](const P3& w) { const double l = dark * (0.8 + 0.3 * w[1]); return P3{l * 0.92, l, l * 1.06}; };
    if (is.column) flame(t, core, {.sides = lod == 2 ? 4 : 8, .rings = lod == 2 ? 4 : 6, .grow = size, .rough = 0.1, .tint = [&](double h) { return tint({0, h, 0}); }});
    else {
      int i = 0;
      for (const Lobe& l : masses(t, many)) lump(t, core, l, cuts, {.rough = rough, .under = 0.3, .grow = size * (p.tuft != 0 ? 0.7 : 1), .tint = tint, .seed = hash(t.seed, "heart" + std::to_string(i++))});
    }
    pour(core, leaf, o.picture ? Opt<V2>(surface::HEART) : std::nullopt), plain = leaf.col.size();
  };
  const auto lights = [](double h, double up, double by) { const double l = clamp(0.68 + 0.16 * h + 0.3 * up, 0.42, 1.12) * by; return P3{l * (1 + (l - 0.8) * 0.35), l, l * (1 + (0.8 - l) * 0.7)}; };
  // (dim in the clefts between two masses: what makes a heap of clouds of them and not one slab)
  const auto shut = [&](const Lobe& own, const P3& at) {
    double most = 0;
    for (const Lobe& l : bulks) if (&l != &own) most = max(most, smooth(1.3, 0.92, long_({(at[0] - l.at[0]) / l.wide, (at[1] - l.at[1]) / l.high, (at[2] - l.at[2]) / l.wide})));
    return most;
  };
  const auto solid = [&](Sink& to, double grow, double dim) {
    using Three = std::array<int, 3>;
    const bool sharp = look.leaves == "shards", flat = sharp || look.leaves == "facets";
    const auto tint = [&](double h, double up, double by = 1) { return times(lights(h, up, by), dim); };
    if (sharp && !is.tiers && !is.column && !is.plates) {
      const auto own = [&](const P3& w, const P3& at) { return tint((at[1] - t.clear) / (t.height - t.clear), w[1]); };
      // (a clump is of 80 triangles, or of 20: from the fifth on, on a tree with fruit and from farther off)
      const bool open = o.low >= 0;
      const int over = static_cast<int>(bulks.size()) - max(o.low, 0);
      for (int i = over; i < static_cast<int>(bulks.size()); i++) lump(t, to, bulks[i], lod || i - over > 3 || p.fruit != 0 ? 0 : 1, {.rough = 0.5, .under = 0.7, .grow = 1, .tint = own, .seed = hash(t.seed, "low" + std::to_string(i - over))});
      hull(t, to, List<Lobe>(bulks.begin(), bulks.begin() + over), {.cuts = 3 - lod, .rough = std::array{0.085, 0.11, 0.1}[lod], .leaves = Three{54, 17, 0}[lod] - (lod < 2 ? max(o.low, 0) : 0), .leaf = t.crown * (lod ? 0.2 : 0.14), .hangs = open ? 0 : std::array{0.0, 0.0, 0.7}[lod], .roof = open ? 0.3 : 0, .tint = own});
    } else if (is.tiers && sharp) skirts(t, to, {.sides = Three{14, 10, 6}[lod], .grow = grow, .wave = 0, .tint = [&](double h, int i) { return tint(h, std::array{-1.2, -0.5, 0.4, 1.0}[i]); }, .many = Three{7, 5, 3}[lod], .droop = 0.12 + p.hangs * 0.14, .plain = lod == 2, .star = lod == 2 ? 0 : 0.2});
    else if (is.tiers) skirts(t, to, {.sides = (flat ? Three{8, 6, 5} : Three{22, 12, 6})[lod], .grow = grow, .wave = flat ? 0.12 : 0.06, .tint = [&](double h, int i) { return tint(h, std::array{-1.2, -0.5, 0.4, 1.0}[i]); }, .many = lod == 2 ? 4 : 5, .droop = 0.12 + p.hangs * 0.14, .plain = lod == 2});
    else if (is.column) flame(t, to, {.sides = (flat ? Three{8, 6, 5} : Three{18, 10, 5})[lod], .rings = (flat ? Three{6, 5, 4} : Three{14, 8, 4})[lod], .grow = grow, .rough = flat ? 0.2 : 0.18, .tint = [&](double h, const P3& out) { return tint(h, out[1]); }});
    else for (int i = 0; i < static_cast<int>(bulks.size()); i++) {
      const Lobe& l = bulks[i];
      const auto own = [&](const P3& w, const P3& at) { return tint((at[1] - t.clear) / (t.height - t.clear), w[1], (0.93 + 0.14 * roll2(t.seed, i, 61)) * (1 - 0.4 * shut(l, at))); };
      lump(t, to, l, lod == 2 || (sharp && lod && bulks.size() > 6) ? 0 : flat || lod || bulks.size() > 12 ? 1 : 2, {.rough = flat ? 0.3 : lod == 2 ? 0.16 : 0.07, .under = 0.72, .grow = grow, .tint = own, .seed = hash(t.seed, "mass" + std::to_string(i))});
    }
  };
  if (o.picture && lod == 2) {
    // from afar: large cards all round, over a dim heart that keeps the sky out
    const double paint = clumps ? 1 : 0;
    const auto many = [&](double each) { return static_cast<int>(max(1, floor(o.left() / each))); };
    if (is.tiers) shingles(t, leaf, o.left(), paint);
    else if (is.column) {
      heart(1, 0, 0.6, 0.36);
      const List<Lobe> all = beads(t, many(4));
      puffs(t, leaf, all, o.left(), {.paint = paint, .dim = 0.86, .way = [](const Lobe&) { return P3{0, 1, 0}; }});
    } else if (is.weeps) {
      heart(1, 0, 0.6, 0.36);
      const int n = many(2.4);
      puffs(t, leaf, masses(t, n / 2), n, {.paint = paint, .dim = 0.93});
      const List<Lobe> all = drapes(t, many(3));
      puffs(t, leaf, all, o.left(), {.paint = paint, .dim = 0.93, .way = [&](const Lobe& l) { const P3 c = t.axis(l.at[1]); return unit({(l.at[0] - c[0]) * 0.1, -t.crown, (l.at[2] - c[2]) * 0.1}); }});
    } else {
      if (p.airy < 0.6 && !is.plates) heart(1, 0, 0.5, 0.36);
      const List<Lobe> all = masses(t, many(2));
      puffs(t, leaf, all, o.left(), {.paint = paint, .dim = 0.93});
    }
  } else if (look.leaves == "cards") {
    if (lod == 0) sprays(t, leaf, o.left(), look);
    else {
      if (p.airy < 0.6 && !is.tiers) heart(10, 0, 0.5, 0.36);
      if (is.tiers) roofs(t, leaf, min(420, o.left()), look);
      else sprays(t, leaf, min(850, o.left()), look);
    }
  } else if (clumps) {
    const int k = lod && !is.plates ? 7 : static_cast<int>(clamp(round(double(t.lobes.size()) * 0.75), 5, 20));
    const bool tufts = p.tuft > 0 && p.about > 0;
    if (!tufts && !is.tiers && !(is.weeps && !lod)) heart(k, lod ? 0 : 1, is.column || is.weeps ? 0.6 : 0.56, ink ? 0.32 : 0.42, 0.25);
    const int many = static_cast<int>(min(o.left(), round((lod ? 420 : 1700) * (1 - 0.45 * (look.chunk - 0.5)))));
    if (is.tiers) shingles(t, leaf, min(o.left(), lod ? 260 : 900), 1);
    else if (is.column || is.weeps || tufts) sprays(t, leaf, many, look);
    else dabs(t, leaf, masses(t, lod && !is.plates ? 14 : k), many, {.paint = 1, .fill = 3.1, .most = 0.8, .inset = 0.8});
  } else solid(leaf, 1, 1);
  // (lines take near half of the light from a drawn leaf: what is between them is given it back)
  if (o.picture && ink) for (std::size_t i = plain; i < leaf.col.size(); i++) leaf.col[i] *= 1.75;
}

}  // namespace env::flora::trees
