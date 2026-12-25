#include "drawn.h"
#include "ids.h"

namespace env::surface {
namespace {
/** What a surface is made up of, for a pen. Sizes are fractions of the square's side. `is` names the stream its numbers come from. */
namespace mark {
struct Tufts { static constexpr const char* is = "tufts"; double every, size; int blades = 5; double bend = 0.18; };
struct Leaves { static constexpr const char* is = "leaves"; double every, size; bool lobed = false; };
struct Stones { static constexpr const char* is = "stones"; double great, small; bool sharp = false; double share = 0.6; List<Rgb> colors; };
struct Plates { static constexpr const char* is = "plates"; double every; Opt<double> tall; double bend = 0.03, gap = 0.2, round = 0; };
/** Lines that run on across the square (`up`: up it), and swell and break off. */
struct Lines { static constexpr const char* is = "lines"; double every, wave; bool up = false; double keep, hatch = 0, wide = 1; };
struct Dots { static constexpr const char* is = "dots"; double every, size, keep = 0.5; bool ring = false; };
struct Dashes { static constexpr const char* is = "dashes"; double every, long_; Opt<double> turn; double keep = 0.5; };
struct Cracks { static constexpr const char* is = "cracks"; int many; double long_, wide = 1; };
struct Bricks { static constexpr const char* is = "bricks"; int rows, many; double round; };
struct Pits { static constexpr const char* is = "pits"; double every, size; };
struct Stars { static constexpr const char* is = "stars"; double every, size; int points; };
struct Scales { static constexpr const char* is = "scales"; double every; };
/** Rock in its beds, `rows` of them up the square, cut by `many` upright joints at which they slip: no line of it runs right across. */
struct Beds { static constexpr const char* is = "beds"; double rows; int many; double slip = 0.4, hatch = 0.4; };
/** Round heads that stand up out of the rest. */
struct Humps { static constexpr const char* is = "humps"; double every, size; };
}  // namespace mark
using Mark = OneOf<mark::Tufts, mark::Leaves, mark::Stones, mark::Plates, mark::Lines, mark::Dots, mark::Dashes, mark::Cracks, mark::Bricks, mark::Pits, mark::Stars, mark::Scales, mark::Beds, mark::Humps>;

List<Mark> GRASS() { return {mark::Tufts{.every = 0.17, .size = 0.075}, mark::Dashes{.every = 0.12, .long_ = 0.025, .keep = 0.35}}; }
List<Mark> ROCKS() { return {mark::Plates{.every = 0.34, .bend = 0.06, .gap = 0.45}, mark::Cracks{.many = 5, .long_ = 0.3}}; }
const Named<List<Mark>>& MADE() {
  static const Named<List<Mark>> all{
    {"grass", GRASS()}, {"pasture", {mark::Tufts{.every = 0.2, .size = 0.055}, mark::Dots{.every = 0.13, .size = 0.007, .keep = 0.4}}}, {"meadow", {mark::Tufts{.every = 0.18, .size = 0.115, .bend = 0.4}}}, {"drygrass", {mark::Tufts{.every = 0.18, .size = 0.1, .bend = 0.35}, mark::Dashes{.every = 0.14, .long_ = 0.04, .keep = 0.4}}},
    {"litter", {mark::Leaves{.every = 0.15, .size = 0.12, .lobed = true}}}, {"needles", {mark::Dashes{.every = 0.052, .long_ = 0.07, .keep = 0.62}}}, {"moss", {mark::Humps{.every = 0.105, .size = 0.062}, mark::Dots{.every = 0.045, .size = 0.0045, .keep = 0.5}}},
    {"heath", {mark::Tufts{.every = 0.16, .size = 0.065, .blades = 7}, mark::Dots{.every = 0.05, .size = 0.011, .keep = 0.45}}}, {"lichen", {mark::Dots{.every = 0.045, .size = 0.008, .keep = 0.4}, mark::Stones{.great = 0.045, .small = 0.02, .share = 0.12}}}, {"jungle", {mark::Leaves{.every = 0.17, .size = 0.17}, mark::Tufts{.every = 0.4, .size = 0.08}}},
    {"dirt", {mark::Stones{.great = 0.018, .small = 0.008, .share = 0.14}, mark::Dashes{.every = 0.11, .long_ = 0.028, .keep = 0.4}, mark::Dots{.every = 0.06, .size = 0.0045, .keep = 0.4}}}, {"redearth", {mark::Cracks{.many = 5, .long_ = 0.28}, mark::Dots{.every = 0.05, .size = 0.006, .keep = 0.45}, mark::Stones{.great = 0.02, .small = 0.012, .share = 0.1}}},
    {"mud", {mark::Lines{.every = 0.2, .wave = 0.07, .keep = 0.42}, mark::Pits{.every = 0.4, .size = 0.05}}}, {"cracked", {mark::Plates{.every = 0.21, .bend = 0.03, .gap = 0.08}, mark::Cracks{.many = 9, .long_ = 0.12, .wide = 0.6}}}, {"peat", {mark::Dashes{.every = 0.07, .long_ = 0.045, .keep = 0.5}, mark::Lines{.every = 0.33, .wave = 0.1, .keep = 0.4}}},
    {"sand", {mark::Lines{.every = 0.125, .wave = 0.035, .keep = 0.5}, mark::Dots{.every = 0.05, .size = 0.004, .keep = 0.45}}}, {"wetsand", {mark::Lines{.every = 0.11, .wave = 0.03, .keep = 0.42}, mark::Pits{.every = 0.4, .size = 0.022}}}, {"dune", {mark::Lines{.every = 0.09, .wave = 0.04, .keep = 0.62}}},
    {"coral", {mark::Dots{.every = 0.05, .size = 0.005, .keep = 0.5}, mark::Dashes{.every = 0.13, .long_ = 0.03, .keep = 0.4}, mark::Stones{.great = 0.016, .small = 0.01, .share = 0.1}}}, {"blacksand", {mark::Dots{.every = 0.042, .size = 0.005, .keep = 0.6}, mark::Lines{.every = 0.17, .wave = 0.04, .keep = 0.4}}},
    {"gravel", {mark::Stones{.great = 0.042, .small = 0.014, .share = 0.62}}}, {"pebbles", {mark::Stones{.great = 0.07, .small = 0.022, .share = 0.85, .colors = {rgb("#8b8880"), rgb("#77695a"), rgb("#a39c8c"), rgb("#6c6a66"), rgb("#94806c"), rgb("#6f7672")}}}}, {"scree", {mark::Stones{.great = 0.09, .small = 0.026, .sharp = true, .share = 0.75}}},
    {"granite", {mark::Cracks{.many = 6, .long_ = 0.42}, mark::Dots{.every = 0.045, .size = 0.005, .keep = 0.4}, mark::Plates{.every = 0.45, .bend = 0.07, .gap = 0.6}}}, {"limestone", {mark::Beds{.rows = 5, .many = 3}, mark::Cracks{.many = 5, .long_ = 0.14}, mark::Pits{.every = 0.36, .size = 0.013}}},
    {"sandstone", {mark::Beds{.rows = 5, .many = 2, .slip = 0.25}, mark::Cracks{.many = 3, .long_ = 0.12}}}, {"redrock", {mark::Beds{.rows = 6, .many = 2, .slip = 0.25, .hatch = 0.6}, mark::Cracks{.many = 4, .long_ = 0.14}}},
    {"basalt", {mark::Beds{.rows = 2.4, .many = 7, .slip = 1, .hatch = 0}}}, {"slate", {mark::Beds{.rows = 11, .many = 2, .slip = 0.5, .hatch = 0.25}, mark::Cracks{.many = 5, .long_ = 0.1}}}, {"chalk", {mark::Lines{.every = 0.17, .wave = 0.03, .keep = 0.6}, mark::Cracks{.many = 5, .long_ = 0.16}}}, {"fieldstone", {mark::Cracks{.many = 4, .long_ = 0.22}, mark::Dots{.every = 0.07, .size = 0.006, .keep = 0.35}}}, {"lava", {mark::Lines{.every = 0.075, .wave = 0.13, .keep = 0.66}, mark::Cracks{.many = 5, .long_ = 0.3, .wide = 1.8}}},
    {"snow", {mark::Lines{.every = 0.34, .wave = 0.07, .keep = 0.34}, mark::Stars{.every = 0.3, .size = 0.013, .points = 4}}}, {"firn", {mark::Plates{.every = 0.2, .tall = 0.15, .bend = 0.03, .gap = 0.78}}}, {"glacier", {mark::Cracks{.many = 8, .long_ = 0.36}, mark::Lines{.every = 0.22, .wave = 0.08, .keep = 0.5, .hatch = 0.25}}}, {"ice", {mark::Cracks{.many = 7, .long_ = 0.5}, mark::Dots{.every = 0.12, .size = 0.011, .keep = 0.35, .ring = true}, mark::Dashes{.every = 0.17, .long_ = 0.06, .turn = 0.9, .keep = 0.45}}},
    {"ash", {mark::Dots{.every = 0.05, .size = 0.006, .keep = 0.45}, mark::Dashes{.every = 0.2, .long_ = 0.04, .keep = 0.4}}}, {"salt", {mark::Plates{.every = 0.24, .bend = 0.03, .gap = 0.12}, mark::Dots{.every = 0.08, .size = 0.004, .keep = 0.4}}}, {"regolith", {mark::Pits{.every = 0.22, .size = 0.045}, mark::Dots{.every = 0.06, .size = 0.0045, .keep = 0.4}}}, {"rust", {mark::Lines{.every = 0.17, .wave = 0.05, .keep = 0.45}, mark::Stones{.great = 0.026, .small = 0.012, .sharp = true, .share = 0.14}}},
    {"mycelium", {mark::Plates{.every = 0.25, .bend = 0.08, .gap = 0.15}, mark::Dots{.every = 0.12, .size = 0.016, .keep = 0.45, .ring = true}}}, {"chitin", {mark::Scales{.every = 0.2}}},
    {"wheat", {mark::Tufts{.every = 0.13, .size = 0.11, .blades = 4, .bend = 0.3}, mark::Dots{.every = 0.055, .size = 0.008, .keep = 0.4}}}, {"plough", {mark::Lines{.every = 0.1, .wave = 0.008, .keep = 0.86, .hatch = 0.35}, mark::Stones{.great = 0.02, .small = 0.012, .share = 0.16}}}, {"paddy", {mark::Tufts{.every = 0.143, .size = 0.07, .blades = 6}}},
    {"track", {mark::Stones{.great = 0.022, .small = 0.01, .share = 0.18}, mark::Dashes{.every = 0.14, .long_ = 0.045, .keep = 0.4}}}, {"cobbles", {mark::Bricks{.rows = 9, .many = 8, .round = 0.4}}}, {"asphalt", {mark::Dots{.every = 0.045, .size = 0.0045, .keep = 0.42}, mark::Cracks{.many = 2, .long_ = 0.6}}}, {"paving", {mark::Bricks{.rows = 5, .many = 3, .round = 0.08}, mark::Cracks{.many = 4, .long_ = 0.12, .wide = 0.6}}},
    {"bark", {mark::Lines{.every = 0.12, .wave = 0.045, .up = true, .keep = 0.72, .hatch = 0.25, .wide = 1.4}, mark::Dashes{.every = 0.13, .long_ = 0.035, .turn = 1.4, .keep = 0.4}}}, {"pinebark", {mark::Plates{.every = 0.17, .tall = 0.3, .bend = 0.03, .gap = 0.12}}}, {"birchbark", {mark::Dashes{.every = 0.085, .long_ = 0.075, .turn = 0, .keep = 0.5}, mark::Pits{.every = 0.5, .size = 0.035}}}, {"smoothbark", {mark::Dashes{.every = 0.16, .long_ = 0.09, .turn = 0, .keep = 0.45}, mark::Pits{.every = 0.5, .size = 0.03}}},
    {"palmbark", {mark::Lines{.every = 0.125, .wave = 0.02, .keep = 0.94, .hatch = 0.4, .wide = 1.3}}}, {"deadwood", {mark::Lines{.every = 0.085, .wave = 0.025, .up = true, .keep = 0.66}, mark::Pits{.every = 0.5, .size = 0.032}}}, {"bamboo", {mark::Lines{.every = 0.5, .wave = 0.002, .keep = 1, .wide = 1.5}, mark::Dashes{.every = 0.15, .long_ = 0.12, .turn = TAU / 4, .keep = 0.4}}},
    {"succulent", {mark::Stars{.every = 0.17, .size = 0.034, .points = 5}}}, {"fungus", {mark::Dots{.every = 0.16, .size = 0.032, .keep = 0.6, .ring = true}}}, {"leaf", {mark::Leaves{.every = 0.17, .size = 0.17}}},
    {"seabed", {mark::Lines{.every = 0.16, .wave = 0.05, .keep = 0.5}, mark::Tufts{.every = 0.34, .size = 0.09, .bend = 0.5}, mark::Dots{.every = 0.08, .size = 0.005, .keep = 0.35}}}, {"reef", {mark::Stones{.great = 0.1, .small = 0.03, .share = 0.7, .colors = {rgb("#a88462"), rgb("#b8705e"), rgb("#968560"), rgb("#c29a72"), rgb("#94727a"), rgb("#86876a")}}, mark::Dots{.every = 0.05, .size = 0.007, .keep = 0.4}}}, {"streambed", {mark::Stones{.great = 0.075, .small = 0.024, .share = 0.6}}},
  };
  return all;
}

using Path = List<double>;
/** The hand that draws: every line wanders a little, and presses harder in some places. */
class Hand {
  Sheet& s;
  const Rgb ink;

 public:
  /** The thickness of a middling line, metres. */
  const double line;
  Hand(Sheet& s, const Rgb& ink) : s(s), ink(ink), line(max(s.metres * 0.0058, s.px * 1.15)) {}
  void stroke(const Path& p, double w0, double w1, double a = 1) { stroke(p, w0, w1, a, ink); }
  void stroke(const Path& p, double w0, double w1, double a, const Rgb& color) {
    const int m = static_cast<int>(p.size()) / 2 - 1;
    for (int q = 0; q < m; q++) {
      const double x = p[q * 2], y = p[q * 2 + 1];
      s.trace(x, y, p[q * 2 + 2] - x, p[q * 2 + 3] - y, 0, lerp(w0, w1, double(q) / m) * line, lerp(w0, w1, (q + 1.0) / m) * line, [&](int i, double c, double, double) { s.over(i, c * a, color); });
    }
  }
  /** A closed shape filled: four rows to a pixel, so that its edge is clean. */
  void fill(const Path& p, const Rgb& color, double a = 1) {
    const int n = s.n, m = s.m, many = static_cast<int>(p.size()) / 2;
    const double px = s.px;
    double lo = INF, hi = -INF, left = INF, right = -INF;
    for (int q = 0; q < many; q++) lo = min(lo, p[q * 2 + 1]), hi = max(hi, p[q * 2 + 1]), left = min(left, p[q * 2]), right = max(right, p[q * 2]);
    const int i0 = toInt(floor(left / px)), wide = toInt(ceil(right / px)) - i0 + 2;
    Floats row(wide);
    List<double> cuts;
    for (int j = toInt(floor(lo / px)); j <= hi / px; j++) {
      std::fill(row.begin(), row.end(), 0);
      for (int w = 0; w < 4; w++) {
        const double y = (j + (w + 0.5) / 4) * px;
        cuts.clear();
        for (int q = 0; q < many; q++) {
          const int o = (q + 1) % many;
          const double ya = p[q * 2 + 1], yb = p[o * 2 + 1];
          if ((ya <= y) != (yb <= y)) cuts.push_back((p[q * 2] + ((y - ya) / (yb - ya)) * (p[o * 2] - p[q * 2])) / px - i0);
        }
        std::sort(cuts.begin(), cuts.end());
        for (std::size_t q = 0; q + 1 < cuts.size(); q += 2) for (int i = toInt(floor(cuts[q])); i < cuts[q + 1]; i++) row[i] += 0.25 * (min(i + 1, cuts[q + 1]) - max(i, cuts[q]));
      }
      for (int i = 0; i < wide; i++) if (row[i] > 0) s.over((j & m) * n + ((i + i0) & m), min(1, row[i]) * a, color);
    }
  }
  /** Round a shape: heavy on the side away from the light, thin on the side to it. */
  void outline(const Path& p, double weight, double gap, Rng& r) {
    const int many = static_cast<int>(p.size()) / 2;
    double cx = 0, cy = 0, far = 0;
    for (int q = 0; q < many; q++) cx += p[q * 2] / many, cy += p[q * 2 + 1] / many;
    for (int q = 0; q < many; q++) far = max(far, abs(p[q * 2] - cx) + abs(p[q * 2 + 1] - cy));
    if (far == 0) far = 1;
    const auto press = [&](int q) {
      const double v = ((p[(q % many) * 2] - cx) * 0.6 - (p[(q % many) * 2 + 1] - cy) * 0.75) / far;
      return weight * clamp(0.85 + v * 1.1, 0.3, 1.9);
    };
    const int skip = static_cast<int>(r() * many);
    for (int q = 0; q < many; q++) {
      const int o = (q + 1) % many;
      // (a line that never lifts is a machine's: it breaks off once, on the light side)
      if (press(q) < weight * 0.72 && (q + skip) % many < many * gap) continue;
      stroke({p[q * 2], p[q * 2 + 1], p[o * 2], p[o * 2 + 1]}, press(q), press(q + 1));
    }
  }
  /** Short strokes side by side, one way over everything as a hand does it. */
  void hatch(double x, double y, double long_, int many, Rng& r) {
    const double step = line * 2.9, dx = 0.62, dy = 0.78;
    for (int q = 0; q < many; q++) {
      const double o = (q - (many - 1) / 2.0) * step, l = long_ * (1 - abs(q / max(1.0, many - 1) - 0.45) * 0.9) * r.range(0.8, 1.1), ox = x + dy * o, oy = y - dx * o;
      stroke({ox - dx * l * 0.5, oy - dy * l * 0.5, ox + dx * l * 0.5, oy + dy * l * 0.5}, 0.85, 0.35, 0.9);
    }
  }
};

Path rounded(double x, double y, double r, double long_, double turn, double rough, bool sharp, Rng& rnd) {
  const int many = sharp ? rnd.int_(5, 7) : 16;
  const double p = rnd() * TAU, q = rnd() * TAU, ca = COS(turn), sa = SIN(turn);
  Path out;
  for (int i = 0; i < many; i++) {
    const double a = ((i + (sharp ? rnd.range(-0.28, 0.28) : 0)) / many) * TAU, f = r * (sharp ? rnd.range(0.8, 1.1) : 1 + rough * (0.6 * SIN(a * 2 + p) + 0.4 * SIN(a * 3 + q))), u = COS(a) * f * long_, v = SIN(a) * f;
    out.push_back(x + u * ca - v * sa), out.push_back(y + u * sa + v * ca);
  }
  return out;
}
Path leafLine(double x, double y, double long_, double turn, bool lobed, Rng& r) {
  Path out;
  const double ca = COS(turn), sa = SIN(turn), bow = r.range(-0.12, 0.12);
  const int many = lobed ? 28 : 8;
  const auto put = [&](double t, double w) {
    const double u = (t - 0.5) * long_, v = w * long_ + bow * long_ * 4 * t * (1 - t);
    out.push_back(x + u * ca - v * sa), out.push_back(y + u * sa + v * ca);
  };
  const auto w = [&](double t) { return lobed ? (0.15 + 0.17 * t) * (1 + 0.36 * SIN(t * 20 - 1)) * sqrt(max(0, 1 - t * t * t * t)) + 0.015 : 0.62 * sqrt(t) * (1 - t) * (1.15 - 0.3 * t); };
  for (int q = 0; q <= many; q++) put(double(q) / many, w(double(q) / many));
  for (int q = many - 1; q > 0; q--) put(double(q) / many, -w(double(q) / many));
  return out;
}
/** A path with each place in it moved: `f(v, across)`, first across and then up. */
template <class F> Path moved(Path p, F&& f) { for (std::size_t i = 0; i < p.size(); i++) p[i] = f(p[i], i % 2 == 0); return p; }
/** One number along a line that closes on itself after `round_` steps, -1 to 1. */
double lineNoise(uint32_t seed, double x, int round_) {
  const int i = toInt(floor(x));
  const double t = x - i, f = t * t * (3 - 2 * t), a = roll2(seed, i % round_, 17), b = roll2(seed, (i + 1) % round_, 17);
  return (a + (b - a) * f) * 2 - 1;
}
}  // namespace

void drawn(const Str& id, Sheet& s, bool inked) {
  const Str plain = uncoloured(id);
  const Rgb grey = meanOf(plain), mean = meanOf(id);
  const auto tones = tonesOf(id);
  const Rgb base = tones[3], light = inked ? tones[4] : mix(tones[3], tones[4], 0.62), dark = inked ? tones[2] : mix(tones[3], tones[2], 0.5), ink = mix({22, 19, 16}, lit(tones[0], 0.45), 0.35);
  Hand hand(s, ink);
  const double M = s.metres;
  // black hardly shows on what is nearly black: what is only a line there is scratched in light
  const Rgb loose = luma(mean) < 74 ? mix(tones[5], tones[6], 0.6) : ink;
  // ---- the ground coat: two flat tones with a clean edge between
  const Floats patch = s.noise("patch", M / 2.6, 3, 0.35);
  const double edge = max(inked ? 0.012 : 0.05, (s.px / M) * 6);
  const Rgb under = mix(base, tones[2], inked ? 0.42 : 0.24);
  for (int i = 0; i < s.count; i++) s.over(i, 1, mix(base, under, smooth(0.13 - edge, 0.13 + edge, patch[i])));
  if (!inked) for (int i = 0; i < s.count; i++) s.over(i, smooth(0.16 - edge, 0.16 + edge, -patch[i]) * 0.3, tones[4]);
  const Floats crowd = s.noise("crowd", M / 3, 2);
  const auto few = [&](double x, double y) { return 0.55 + 0.9 * crowd[s.pixel(x, y)]; };
  // (a cartoon has fewer marks, and larger)
  const double wide = inked ? 1 : 1.55;
  const List<Mark>* made = MADE().find(plain);
  const List<Mark> marks = made ? *made : ROCKS();
  for (std::size_t at = 0; at < marks.size(); at++) {
    const Mark& what = marks[at];
    if (!inked && at > 0 && !what.is<mark::Tufts>() && !what.is<mark::Stones>()) continue;
    const Str name = what.visit([](const auto& k) { return Str(k.is); }) + std::to_string(at);
    Rng r = s.rng(name);
    if (const auto* k = what.as<mark::Tufts>()) s.scatter(name, k->every * M * wide, [&](double x, double y) {
      if (r() > few(x, y) + 0.35) return;
      const double size = k->size * M * wide * r.range(0.75, 1.2), turn = r() * TAU;
      const int many = k->blades;
      Path tips;
      for (int q = 0; q < many; q++) {
        const double f = many > 1 ? double(q) / (many - 1) - 0.5 : 0, a = turn + f * 1.7 + r.range(-0.1, 0.1), l = size * (1 - abs(f) * 0.7), fx = x + COS(turn + TAU / 4) * f * size * 0.3, fy = y + SIN(turn + TAU / 4) * f * size * 0.3, b = k->bend * f * 2;
        const double ex = fx + COS(a) * l, ey = fy + SIN(a) * l, mx = (fx + ex) / 2 - SIN(a) * l * b * 0.4, my = (fy + ey) / 2 + COS(a) * l * b * 0.4;
        for (const double v : {fx, fy, mx, my, ex, ey}) tips.push_back(v);
      }
      for (int q = 0; q < many; q++) {
        const double* p = &tips[q * 6];
        const Path line{p[0], p[1], (p[0] + p[2]) / 2, (p[1] + p[3]) / 2, p[2], p[3], (p[2] + p[4]) / 2, (p[3] + p[5]) / 2, p[4], p[5]};
        if (inked) hand.stroke(line, 3.4, 0.9, 1, q % 2 ? tones[5] : tones[4]), hand.stroke(line, 1.5, 0.35);
        else hand.stroke(line, 5.2, 0.8, 0.9, q % 2 ? light : mix(base, light, 0.45));
      }
    });
    else if (const auto* k = what.as<mark::Leaves>()) for (int l = 0; l < (inked ? 2 : 1); l++) s.scatter(name + std::to_string(l), k->every * M * wide, [&](double x, double y) {
      if (r() > few(x, y) + (l ? 0.2 : 0.5)) return;
      const double long_ = k->size * M * wide * r.range(0.8, 1.2), turn = r() * TAU;
      const Path p = leafLine(x, y, long_, turn, k->lobed && r() < 0.6, r);
      hand.fill(p, r.pick(inked ? List<Rgb>{tones[4], tones[5], tones[2], mix(tones[4], mean, 0.5)} : List<Rgb>{light, dark, mix(tones[4], tones[5], 0.5), mix(base, dark, 0.5)}));
      if (!inked) return;
      hand.outline(p, 1.05, 0.2, r);
      const double ca = COS(turn), sa = SIN(turn);
      hand.stroke({x - ca * long_ * 0.6, y - sa * long_ * 0.6, x, y, x + ca * long_ * 0.42, y + sa * long_ * 0.42}, 0.95, 0.4);
      for (int q = -1; q <= 1; q++) for (const int d : {-1, 1}) {
        const double u = q * 0.2 * long_, v = 0.13 * long_;
        hand.stroke({x + ca * u, y + sa * u, x + ca * (u + v) - sa * v * d, y + sa * (u + v) + ca * v * d}, 0.55, 0.3);
      }
    });
    else if (const auto* k = what.as<mark::Stones>()) {
      const List<Rgb> set = map(k->colors, [&](const Rgb& c) { return mix(mean, {(c[0] * mean[0]) / grey[0], (c[1] * mean[1]) / grey[1], (c[2] * mean[2]) / grey[2]}, inked ? 1 : 0.45); });
      const List<Rgb> usual = inked ? List<Rgb>{tones[4], tones[5], mix(tones[3], tones[4], 0.5)} : List<Rgb>{light, mix(base, light, 0.5), dark};
      for (const Sheet::Round& c : s.pack(name, k->great * M * wide, k->small * M * wide, {.grow = 0.62, .close = 1.12, .tries = 1.6})) {
        if (r() > k->share * (0.45 + few(c.x, c.y))) continue;
        const double long_ = r.range(1, 1.3), turn = r() * TAU;
        const Path p = rounded(c.x, c.y, c.r, long_, turn, 0.07, k->sharp, r);
        Rgb q = r.pick(set.empty() ? usual : set);
        if (!set.empty()) q = lit(q, r.range(0.92, 1.12));
        if (!inked) hand.fill(moved(p, [&](double v, bool across) { return v + (across ? 0.6 : -1) * c.r * 0.16; }), dark, 0.8);
        hand.fill(p, q);
        if (!inked) continue;
        hand.outline(p, clamp(c.r / M / 0.035, 0.6, 1.35), 0.22, r);
        if (c.r > M * 0.03) hand.hatch(c.x + c.r * 0.4, c.y - c.r * 0.42, c.r * 0.62, toInt(round(clamp(c.r / hand.line / 3.4, 2, 5))), r);
        else if (c.r > M * 0.018) hand.hatch(c.x + c.r * 0.35, c.y - c.r * 0.4, c.r * 0.6, 2, r);
      }
    } else if (const auto* k = what.as<mark::Plates>()) {
      const double large = inked ? 1 : 1.3;
      const Floats wx = s.noise("wx", M / 6, 3), wy = s.noise("wy", M / 6, 3);
      const Cells c = s.cells(name, k->every * M * large, {.tall = k->tall.value_or(k->every) * M * large, .even = 2, .bend = {&wx, &wy, k->bend * M}});
      Floats tone(c.count);
      for (F32& v : tone) v = r();
      const Floats press = s.noise("press", M / 5, 2);
      for (int i = 0; i < s.count; i++) {
        const double t = tone[c.id[i]], e = c.edge[i];
        if (inked) {
          s.over(i, t > 0.66 ? 0.5 : t < 0.2 ? 0.45 : 0, t > 0.66 ? tones[5] : tones[2]);
          const double w = hand.line * (0.8 + 1.1 * press[i] + (k->round != 0 ? 0.2 : 0)) * 0.95, lift = smooth(k->gap - 0.5 - 0.06, k->gap - 0.5 + 0.06, press[i] + 0.12);
          if (w > 0) s.over(i, clamp((w * 0.62 - e) / s.px + 0.5) * lift, ink);
        } else s.over(i, clamp((e - M * 0.008) / s.px + 0.5), t > 0.5 ? mix(base, light, (t - 0.5) * 2) : mix(base, dark, (0.5 - t) * 0.9)), s.over(i, clamp((M * 0.011 - e) / s.px + 0.5) * 0.7, dark);
      }
      // the shade in the corner of a few
      if (inked) for (int q = 0; q < c.count; q++) if (tone[q] < 0.42) hand.hatch(c.x[q] + k->every * M * 0.14, c.y[q] - k->every * M * 0.14, k->every * M * 0.26, 4, r);
    } else if (const auto* k = what.as<mark::Lines>()) {
      const int many = max(1, toInt(round(1 / (k->every * (inked ? 1 : 1.5)))));
      const Floats wave = s.noise(name + "wave", M / 3, 2, 0.4), fine = s.noise(name + "fine", M / 9, 2);
      const double step = M / 40;
      const uint32_t seed = hash(s.seed, name);
      for (int q = 0; q < many; q++) {
        const double y0 = ((q + 0.5 + r.range(-0.2, 0.2)) / many) * M;
        const auto at_ = [&](double u) -> V2 {
          const int i = k->up ? s.pixel(y0, u) : s.pixel(u, y0);
          const double v = y0 + (wave[i] * 1.7 + fine[i] * 0.35) * k->wave * M;
          return k->up ? V2{v, u} : V2{u, v};
        };
        const auto press = [&](int w) { return clamp(1.25 * smooth(1 - k->keep - 0.16, 1 - k->keep + 0.2, 0.5 + 0.5 * lineNoise(seed + q, (((w % 40) + 40) % 40) / 4.0, 10)), 0, 1.25); };
        for (int w = 0; w < 40; w++) {
          const V2 a = at_(w * step), b = at_((w + 1) * step);
          const double p0 = press(w), p1 = press(w + 1);
          if (inked) {
            if (max(p0, p1) > 0.12) hand.stroke({a[0], a[1], b[0], b[1]}, p0 * 1.1 * k->wide, p1 * 1.1 * k->wide, 1, loose);
            if (k->hatch != 0 && roll2(seed, q, w / 5) < k->hatch && p0 > 0.5) {
              const double long_ = (M / many) * 0.5 * (0.35 + 0.65 * SIN((((w % 5) + 0.5) / 5) * 3.1)) * (0.75 + 0.5 * roll2(seed, w, q));
              for (const double f : {0.25, 0.75}) {
                const double hx = lerp(a[0], b[0], f), hy = lerp(a[1], b[1], f);
                hand.stroke(k->up ? Path{hx, hy, hx + long_ * 0.8, hy - long_ * 0.35} : Path{hx, hy, hx - long_ * 0.35, hy - long_}, 0.8, 0.3, 1, loose);
              }
            }
          } else if (p0 + p1 > 0) hand.stroke({a[0], a[1], b[0], b[1]}, p0 * 4.4, p1 * 4.4, 0.85, q % 2 ? dark : light);
        }
      }
    } else if (const auto* k = what.as<mark::Dots>()) s.scatter(name, k->every * M * wide, [&](double x, double y) {
      if (r() > k->keep * (0.2 + 1.5 * few(x, y))) return;
      const double z = k->size * M * wide * r.range(0.6, 1.35), long_ = r.range(1, 1.3), turn = r() * TAU;
      const Path p = rounded(x, y, z, long_, turn, 0.08, false, r);
      if (!inked) hand.fill(moved(p, [&](double v, bool across) { return across ? x + (v - x) * 1.9 : y + (v - y) * 1.9; }), r() < 0.5 ? light : dark, 0.8);
      else if (k->ring) hand.fill(p, tones[6]), hand.outline(p, 0.95, 0.2, r);
      else hand.fill(p, r() < 0.7 ? loose : tones[5]);
    });
    else if (const auto* k = what.as<mark::Dashes>()) s.scatter(name, k->every * M * wide, [&](double x, double y) {
      if (r() > k->keep * (0.3 + 1.3 * few(x, y))) return;
      const double turn = k->turn ? *k->turn : r() * TAU, a = turn + r.range(-0.12, 0.12), l = k->long_ * M * wide * r.range(0.6, 1.3), b = r.range(-0.12, 0.12) * l, dx = COS(a) * l * 0.5, dy = SIN(a) * l * 0.5;
      const Path p{x - dx, y - dy, x - (dy / l) * 2 * b, y + (dx / l) * 2 * b, x + dx, y + dy};
      if (inked) hand.stroke(p, r.range(0.7, 1.4), 0.4, 1, loose);
      else hand.stroke(p, 4, 1.5, 0.8, r() < 0.5 ? light : dark);
    });
    else if (const auto* k = what.as<mark::Cracks>()) {
      const auto run = [&](const auto& run, double x, double y, double a, double long_, double w, int left) -> void {
        const double parts = max(3, round(long_ / (M * 0.045)));
        Path p{x, y};
        for (int e = 0; e < parts; e++) {
          a += r.range(-0.55, 0.55), x += (COS(a) * long_) / parts, y += (SIN(a) * long_) / parts, p.push_back(x), p.push_back(y);
          if (left > 0 && r() < 0.3) {
            const int side = r() < 0.5 ? 1 : -1;
            const double way = a + side * r.range(0.6, 1.1);
            run(run, x, y, way, long_ * r.range(0.25, 0.45), w * 0.7, left - 1);
          }
        }
        if (inked) hand.stroke(p, w, w * 0.25, 1, loose);
        else hand.stroke(p, w * 3.4, w, 0.8, dark);
      };
      for (int q = 0; q < k->many * (inked ? 1 : 0.6); q++) {
        const double x = r() * M, y = r() * M, a = r() * TAU, long_ = k->long_ * M * r.range(0.6, 1.2);
        run(run, x, y, a, long_, k->wide * r.range(1, 1.7), 2);
      }
    } else if (const auto* k = what.as<mark::Bricks>()) {
      const int lines = inked ? k->rows : max(3, toInt(round(k->rows / 1.5))), many = inked ? k->many : max(2, toInt(round(k->many / 1.5)));
      const double tall = M / lines;
      for (int j = 0; j < lines; j++) {
        List<double> cuts(many);
        double total = 0;
        for (double& c : cuts) c = r.range(0.75, 1.25), total += c;
        double x = (j % 2 ? 0.5 / many : 0) * M + r() * M * 0.03;
        for (const double cut : cuts) {
          const double w = (cut / total) * M, hw = w / 2 - M * 0.007, hh = tall / 2 - M * 0.007, rr = min(hw, hh) * k->round, cx = x + w / 2, cy = (j + 0.5) * tall;
          Path p;
          for (const auto& [sx, sy, a0] : {P3{1, 1, 0}, P3{-1, 1, 0.25}, P3{-1, -1, 0.5}, P3{1, -1, 0.75}}) for (int e = 0; e <= 3; e++) {
            const double a = (a0 + e / 12.0) * TAU, jig = r.range(-0.02, 0.02) * tall;
            p.push_back(cx + sx * (hw - rr) + COS(a) * rr + jig), p.push_back(cy + sy * (hh - rr) + SIN(a) * rr - jig);
          }
          hand.fill(p, r.pick(inked ? List<Rgb>{tones[4], tones[3], tones[5], mix(tones[3], tones[2], 0.5)} : List<Rgb>{light, base, mix(base, dark, 0.5)}));
          if (inked) {
            hand.outline(p, 1.1, 0.12, r);
            if (r() < 0.4) hand.hatch(cx + hw * 0.55, cy - hh * 0.4, tall * 0.4, 4, r);
          }
          x += w;
        }
      }
    } else if (const auto* k = what.as<mark::Beds>()) {
      const bool upright = k->many > k->rows;
      const Floats sx = s.noise("bedx", M / 2.4, 4, 0.5), sy = s.noise("bedy", M / 2.4, 4, 0.5);
      const double wx = M * (upright ? 0.06 : 0.2), wy = M * 0.13;
      const auto cutsOf = [&](int many) {
        List<double> list{0};
        for (int q = 0; q < many; q++) list.push_back(list[q] + (r() < 0.3 ? 0.4 : r.range(0.75, 1.5)));
        const double all = list.back();
        for (double& v : list) v = (v / all) * M;
        return list;
      };
      const auto side = [&](double x0, double y0, double x1, double y1) {
        Path out;
        for (int e = 0; e < 9; e++) {
          const double x = lerp(x0, x1, e / 8.0), y = lerp(y0, y1, e / 8.0);
          const int i = s.pixel(x, y);
          out.push_back(x + sx[i] * wx), out.push_back(y + sy[i] * wy);
        }
        return out;
      };
      const List<double> xs = cutsOf(inked ? k->many : max(2, toInt(round(k->many / 1.4)))), ys = slice(cutsOf(max(2, toInt(round(k->rows / (inked ? 1 : 1.4))))), 0, -1);
      const double high = M / ys.size(), off = r() * M;
      for (std::size_t c = 0; c + 1 < xs.size(); c++) {
        const List<double> own = filter(ys, [&](double) { return r() > 0.18; });
        const double slip = r.range(-1, 1) * high * k->slip;
        const List<double> up = map(own.empty() ? ys : own, [&](double v) { return v + slip; });
        for (std::size_t q = 0; q < up.size(); q++) {
          const double x0 = off + xs[c], x1 = off + xs[c + 1], y0 = up[q], y1 = q + 1 < up.size() ? up[q + 1] : up[0] + M;
          const Path foot = side(x0, y0, x1, y0), right = side(x1, y0, x1, y1), head = side(x1, y1, x0, y1), left = side(x0, y1, x0, y0);
          Path p = foot;
          for (const Path* one : {&right, &head, &left}) p.insert(p.end(), one->begin(), one->end());
          const double t = r();
          if (inked) {
            if (t > 0.72 || t < 0.2) hand.fill(p, t > 0.72 ? mix(base, tones[4], 0.7) : mix(base, tones[2], 0.4));
            // (a pen says where one stands out over the next, and leaves the rest to be guessed)
            const int from = r() < 0.5 ? 0 : r.int_(0, 4) * 2;
            const double w = r.range(0.8, 1.9);
            hand.stroke(slice(foot, from, from + 10 + r.int_(0, 4) * 2), w, w * 0.45, 1, loose);
            if (r() < 0.7) hand.stroke(slice(right, 0, 6 + r.int_(0, 6) * 2), 0.6, 1.3, 1, loose);
            if (r() < k->hatch) for (int e = from / 2, m = min(8, e + r.int_(3, 6)); e < m; e++) for (const double f : {0.1, 0.43, 0.77}) {
              const double hx = lerp(foot[e * 2], foot[e * 2 + 2], f), hy = lerp(foot[e * 2 + 1], foot[e * 2 + 3], f), l = min(high, y1 - y0) * r.range(0.22, 0.4);
              hand.stroke({hx, hy, hx - l * 0.35, hy - l}, 0.75, 0.25, 1, loose);
            }
          } else {
            hand.fill(p, t > 0.5 ? mix(base, light, (t - 0.5) * 2) : mix(base, dark, (0.5 - t) * 1.6)), hand.stroke(foot, 5, 2.5, 0.85, dark), hand.stroke(right, 3, 1.5, 0.6, dark);
            hand.stroke(moved(head, [&](double v, bool across) { return v - (across ? 0 : hand.line * 3); }), 1.5, 4, 0.55, tones[4]);
          }
        }
      }
    } else if (const auto* k = what.as<mark::Pits>()) s.scatter(name, k->every * M * wide, [&](double x, double y) {
      if (r() < 0.35) return;
      const double z = k->size * M * wide * r.range(0.45, 1.3);
      const Path p = rounded(x, y, z, 1.15, r.range(-0.3, 0.3), 0.06, false, r);
      hand.fill(p, dark, inked ? 1 : 0.9);
      if (!inked) return;
      const Path q = rounded(x - z * 0.12, y + z * 0.14, z * 1.02, 1.15, 0, 0.05, false, r);
      hand.stroke(slice(q, 0, 18), 1.2, 0.8), hand.stroke(slice(p, 16, 32), 0.5, 0.9), hand.hatch(x - z * 0.3, y + z * 0.35, z * 0.8, toInt(round(clamp(z / hand.line / 2.6, 2, 6))), r);
    });
    else if (const auto* k = what.as<mark::Stars>()) s.scatter(name, k->every * M * wide, [&](double x, double y) {
      const double z = k->size * M * wide * r.range(0.7, 1.3), t = k->points == 4 ? 0 : r() * TAU;
      for (int q = 0; q < k->points; q++) {
        const double a = t + (double(q) / k->points) * TAU, l = k->points == 4 && q % 2 ? z * 0.6 : z;
        const Path p{x, y, x + COS(a) * l, y + SIN(a) * l};
        if (inked) hand.stroke(p, 1.25, 0.35);
        else hand.stroke(p, 3.6, 0.8, 0.9, light);
      }
    });
    else if (const auto* k = what.as<mark::Humps>()) s.scatter(name, k->every * M * wide, [&](double x, double y) {
      if (r() > few(x, y) + 0.4) return;
      const double z = k->size * M * wide * r.range(0.6, 1.15);
      const Path p = rounded(x, y, z, 1.1, r() * TAU, 0.13, false, r);
      hand.fill(moved(p, [&](double v, bool across) { return v + (across ? 0.7 : -1) * z * 0.14; }), dark, 0.85), hand.fill(p, r.pick(inked ? List<Rgb>{tones[3], tones[4], mix(tones[3], tones[2], 0.5)} : List<Rgb>{light, mix(base, light, 0.5), base}));
      if (inked) hand.outline(p, 0.95, 0.75, r), hand.hatch(x + z * 0.3, y - z * 0.4, z * 0.5, 3, r);
      else hand.fill(rounded(x - z * 0.25, y + z * 0.3, z * 0.4, 1.2, 0.6, 0.1, false, r), tones[4], 0.6);
    });
    else if (const auto* k = what.as<mark::Scales>()) {
      const int n = s.n, lines = 2 * max(1, toInt(round(1 / (k->every * wide * 1.1)))), many = max(2, toInt(round(1 / (k->every * wide * 1.15))));
      const double px = s.px, tall = M / lines, w = M / many, deep = 2.2 * tall;
      const std::array<Rgb, 4> of = inked ? std::array<Rgb, 4>{tones[4], tones[3], tones[2], tones[3]} : std::array<Rgb, 4>{light, base, dark, mix(base, light, 0.5)};
      for (int j = 0, i = 0; j < n; j++) for (int q = 0; q < n; q++, i++) {
        const double x = (q + 0.5) * px, y = (j + 0.5) * px;
        // of the scales that reach here that of the highest row lies on top
        for (int l = toInt(floor((y + deep) / tall)); l * tall >= y; l--) {
          const double u = x / w + (l & 1) * 0.5, c = floor(u), du = (u - c - 0.5) * 1.78, dv = (l * tall - y) / deep, d = sqrt(du * du + dv * dv);
          if (d >= 1) continue;
          const int who = ((toInt(c) % many) + many) % many * 7 + (l % lines) * 5;
          const double off = ((1 - d) * w) / 1.78;
          s.over(i, 1, of[who % 4]);
          if (inked) s.over(i, clamp((hand.line * 1.25 * (0.75 + 0.5 * d * abs(dv)) - off) / px + 0.5), ink), s.over(i, clamp((hand.line * 0.28 - abs(off - w * 0.13)) / px + 0.5) * smooth(0.15, 0.5, du + 0.3), ink);
          else s.over(i, clamp((M * 0.012 - off) / px + 0.5) * 0.6, tones[5]);
          break;
        }
      }
    }
  }
  s.bake = 0, s.even = 0, s.hollow = {};
}

}  // namespace env::surface
