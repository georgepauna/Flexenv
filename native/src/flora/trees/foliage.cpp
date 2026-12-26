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
    if (sharp && !is.tiers && !is.column && !(lod == 2 && p.flat < 0.3)) {
      // (a dim heart, that no sky shows through)
      const List<Lobe> heart = lod == 2 ? masses(t, is.weeps ? 1 : 2) : bulks;
      for (int i = 0; i < static_cast<int>(heart.size()); i++) lump(t, to, heart[i], 0, {.rough = 0.2, .under = 0.66, .grow = 0.84, .tint = [&](const P3& w, const P3& at) { return tint((at[1] - t.clear) / (t.height - t.clear), w[1] - 0.5, 0.8); }, .seed = hash(t.seed, "heart" + std::to_string(i))});
      shards(t, to, bulks, {.most = Three{1000, 260, 30}[lod], .size = std::array{0.62, 1.15, 2.0}[lod], .fill = std::array{1.5, 1.45, 1.6}[lod], .reach = std::array{1.14, 1.06, 1.0}[lod], .tint = [&](const P3& w, const P3& at, int i, double tone) { return tint((at[1] - t.clear) / (t.height - t.clear), w[1], (0.8 + 0.4 * tone) * (1 - 0.35 * shut(bulks[i], at))); }});
    } else if (is.tiers && sharp) skirts(t, to, {.sides = Three{14, 10, 6}[lod], .grow = grow, .wave = 0, .tint = [&](double h, int i) { return tint(h, std::array{-1.2, -0.5, 0.4, 1.0}[i]); }, .many = Three{7, 5, 3}[lod], .droop = 0.12 + p.hangs * 0.14, .plain = lod == 2, .star = lod == 2 ? 0 : 0.2});
    else if (is.tiers) skirts(t, to, {.sides = (flat ? Three{8, 6, 5} : Three{22, 12, 6})[lod], .grow = grow, .wave = flat ? 0.12 : 0.06, .tint = [&](double h, int i) { return tint(h, std::array{-1.2, -0.5, 0.4, 1.0}[i]); }, .many = lod == 2 ? 4 : 5, .droop = 0.12 + p.hangs * 0.14, .plain = lod == 2});
    else if (is.column) flame(t, to, {.sides = (flat ? Three{8, 6, 5} : Three{18, 10, 5})[lod], .rings = (flat ? Three{6, 5, 4} : Three{14, 8, 4})[lod], .grow = grow, .rough = flat ? 0.2 : 0.18, .tint = [&](double h, const P3& out) { return tint(h, out[1]); }});
    else for (int i = 0; i < static_cast<int>(bulks.size()); i++) {
      const Lobe& l = bulks[i];
      const auto own = [&](const P3& w, const P3& at) { return tint((at[1] - t.clear) / (t.height - t.clear), w[1], (0.93 + 0.14 * roll2(t.seed, i, 61)) * (1 - 0.4 * shut(l, at))); };
      lump(t, to, l, lod == 2 ? 0 : flat || lod || bulks.size() > 12 ? 1 : 2, {.rough = flat ? 0.3 : lod == 2 ? 0.16 : 0.07, .under = 0.72, .grow = grow, .tint = own, .seed = hash(t.seed, "mass" + std::to_string(i))});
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
