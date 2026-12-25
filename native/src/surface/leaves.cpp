#include "leaves.h"
#include "../noise.h"
#include "../rng.h"
#include "sheet.h"

namespace env::surface {
namespace {
using Path = List<double>;
constexpr double Q = TAU / 4;
constexpr double sq(double v) { return v * v; }
constexpr Tone WHITE{1, 1, 1}, WOOD{0.6, 0.47, 0.37}, GREEN{0.47, 0.63, 0.32}, YOUNG{0.68, 0.8, 0.46}, YOLK{1, 0.76, 0.16}, STRAW{0.86, 0.72, 0.44};

/** How each manner simplifies: how many leaves of those there are, how much larger, and how thick a stalk is. */
struct Hand { double few, big, thick; };
Hand handOf(const Manner& m) { return m.real ? Hand{1, 1, 1} : m.painted ? Hand{0.62, 1.5, 1.5} : m.ink ? Hand{0.46, 1.85, 1.7} : Hand{0.36, 2.3, 2.2}; }

/** What is said of a leaf beside where it lies, as `Drawn` has it. */
struct Touch { Tone tone = WHITE; double squash = 1, bow = 0; bool part = false, petal = false; Opt<int> seed; };
struct Laid { Leaf leaf; double x, y, turn, long_, z; Touch o = {}; };
enum class As { straight, blade, club };
struct Line { Path p; double w0, w1, z; Tone tone = WOOD; Opt<Tone> tip = {}; bool plain = false; As as = As::straight; };
struct Ball { double x, y, r, z; Tone tone; double high = 1, turn = 0, grain = 0; };
struct Item { double z; OneOf<Drawn, Line, Ball> is; };
/** A plant in units of its own, its foot at 0, 0 and up along y. What is put on it is told in one pair of braces, whose numbers are drawn in the order they stand in. */
class Sprig {
 public:
  List<Item> items;
  const Manner manner;
  const double few, big, thick;
  /** Told with a few strokes, by a pen or in flat colour. */
  const bool drawn;
  Rng r;
  Sprig(const Manner& manner, Rng r) : manner(manner), few(handOf(manner).few), big(handOf(manner).big), thick(handOf(manner).thick), drawn(manner.ink || manner.flat), r(std::move(r)) {}
  /** One number as it is, one for a painter and one for a pen. */
  template <class T> T by(T real, T painted, T other) const { return manner.real ? real : manner.painted ? painted : other; }
  void leaf(const Laid& l) {
    const Touch& o = l.o;
    const int seed = o.seed ? *o.seed : r.int_(0, 1e9);
    items.push_back({l.z, Drawn{.x = l.x, .y = l.y, .turn = l.turn, .long_ = l.long_, .leaf = l.leaf, .tone = o.tone, .bow = o.bow, .squash = o.squash, .part = o.part, .petal = o.petal, .seed = seed}});
  }
  void line(Line l) { l.w0 *= thick, l.w1 *= thick, items.push_back({l.z, std::move(l)}); }
  void ball(const Ball& b) { items.push_back({b.z, b}); }
  /** Drawn so that it fills the square. `most`: how much more one way may be stretched than the other. */
  void put(Card& card, double most = 1.3) {
    double wide = 1e-6, high = 1e-6;
    const auto see = [&](double x, double y, double w) { wide = max(wide, abs(x) + w), high = max(high, y + w); };
    for (const Item& i : items) {
      if (const Ball* b = i.is.as<Ball>()) see(b->x, b->y, b->r * max(1, b->high));
      else if (const Line* l = i.is.as<Line>()) for (std::size_t q = 0; q < l->p.size(); q += 2) see(l->p[q], l->p[q + 1], l->w1 / 2);
      else if (const Drawn* o = i.is.as<Drawn>()) {
        const double w = (o->leaf.wide * o->squash * o->long_) / 2;
        for (const double t : {0.35, 0.65, 0.85, 1.0}) see(o->x + COS(o->turn) * o->long_ * t - SIN(o->turn) * o->bow * o->long_ * 4 * t * (1 - t), o->y + SIN(o->turn) * o->long_ * t + COS(o->turn) * o->bow * o->long_ * 4 * t * (1 - t), w * (t == 1 ? 0 : t > 0.8 && o->leaf.tip < 0.6 ? 0.9 : 0.75));
      }
    }
    const double kx0 = 0.488 / wide, ky0 = 0.985 / high, kx = min(kx0, ky0 * most), ky = min(ky0, kx0 * most), k = sqrt(kx * ky);
    sort(items, [](const Item& a, const Item& b) { return a.z - b.z; });
    const auto X = [&](double x) { return 0.5 + x * kx; };
    const auto Y = [&](double y) { return y * ky; };
    for (const Item& i : items) {
      if (const Ball* b = i.is.as<Ball>()) card.ball(X(b->x), Y(b->y), b->r * k, b->tone, b->high, {b->turn, b->grain});
      else if (const Line* l = i.is.as<Line>()) {
        Path p = l->p;
        for (std::size_t q = 0; q < p.size(); q += 2) p[q] = X(p[q]), p[q + 1] = Y(p[q + 1]);
        const double w0 = l->w0, w1 = l->w1;
        const As as = l->as;
        card.ribbon(p, [&](double t) { return (as == As::blade ? w0 * (0.72 + 0.28 * smooth(0, 0.3, t)) * sqrt(1 - t) : as == As::club ? w0 * sqrt(1 - sq(sq(2 * t - 1))) : lerp(w0, w1, t)) * k; }, [&](double t) { return l->tip ? between(l->tone, *l->tip, t) : l->tone; }, !l->plain);
      } else if (const Drawn* o = i.is.as<Drawn>()) {
        // (stretched with the rest, so that it still ends where it did)
        const double dx = COS(o->turn) * o->long_ * kx, dy = SIN(o->turn) * o->long_ * ky, l = sqrt(dx * dx + dy * dy);
        Drawn d = *o;
        d.x = X(o->x), d.y = Y(o->y), d.turn = atan2(dy, dx), d.long_ = l, d.squash = (o->squash * o->long_ * k) / l;
        card.leaf(d);
      }
    }
  }
};

// ---- twigs ---------------------------------------------------------------------------------------------------
struct Twig {
  Leaf leaf;
  /** A leaf's length beside the twig's, how far apart they stand along it, and how many side twigs there are. */
  double size, every;
  int sides;
  /** How often its side twigs part again: 1 for a sprig in the hand, 2 for the end of a bough. */
  int deep = 1;
  /** Several leaves from one place at the ends. */
  int tuft = 1;
  bool pairs = false;
  /** How far side twigs and leaves stand off, radians. */
  double open = 0.85, out = 0.95;
  /** The leaf's own stalk, beside its length. */
  double stalk = 0.12;
  /** How far everything hangs, 0 to 1. */
  double hang = 0;
  double crook = 0.1, long_ = 1;
  Tone wood = WOOD;
  Fn<Tone(Rng&)> tone;
  /** In place of one leaf: what is put there. */
  Fn<void(Sprig& s, double x, double y, double turn, double long_, double z, double open)> each;
};
struct Way { double x, y, turn, long_, bend, crook; };
/** Walks a twig: calls at each step with where it is and which way it goes, and gives its points back. */
Path walk(const Way& o, Rng& r, int steps, Call<void(double x, double y, double turn, double t)> at = {}) {
  double x = o.x, y = o.y, turn = o.turn;
  Path p{x, y};
  for (int q = 0; q < steps; q++) {
    turn += o.bend / steps + (r() - 0.5) * o.crook, x += (COS(turn) * o.long_) / steps, y += (SIN(turn) * o.long_) / steps, p.push_back(x), p.push_back(y);
    if (at) at(x, y, turn, (q + 1.0) / steps);
  }
  return p;
}
double turnTo(double turn, double to, double by) {
  double d = to - turn;
  d -= round(d / TAU) * TAU;
  return turn + d * by;
}
/** No two leaves of a tree are of one green. */
Tone hue(Rng& r) {
  const double a = r.range(-0.05, 0.05), l = r.range(0.93, 1.02);
  return {l * (1 + a), l, l * (0.97 - a * 1.4)};
}
/** And so much lighter or darker. */
Tone hue(Rng& r, double lo, double hi) {
  const Tone c = hue(r);
  return times(c, r.range(lo, hi));
}
/** Leaves far down in a spray are dim, and what light they have is blue; those on top are bright, and yellower. `open`: how far from the rim of its spray one is, 0 to 1. */
Tone inDepth(const Tone& c, double z, const Manner& manner, double open = 1) {
  const double k = (manner.real || manner.painted ? 0.48 + 0.66 * z : 0.84 + 0.18 * z) * (manner.real ? lerp(0.58, 1.12, open) : manner.painted ? lerp(0.76, 1.06, open) : 1);
  return {c[0] * k * (0.86 + 0.1 * z), c[1] * k, c[2] * k * ((manner.real ? 1 : 1.1) - 0.16 * z)};
}
void twig(Sprig& s, const Twig& o) {
  Rng& r = s.r;
  const double open = o.open, out = o.out, stalk = o.stalk, hang = o.hang, long_ = o.long_;
  const int deep = o.deep, tuft = o.tuft, depth = s.drawn ? 1 : deep;
  // (the end of a bough is a crowd of small leaves: a pen or a brush says it with some of them, larger)
  const double bold = deep < 2 || s.manner.real ? 1 : s.drawn ? 1.55 : 1.2, every = (o.every * (depth > 1 ? 0.72 : 0.86) * bold) / sqrt(s.few), size = o.size * 1.14 * (s.drawn && bold > 1 ? 1.75 : bold) * sqrt(s.big);
  const int sides = max(2, toInt(round((o.sides / (s.drawn ? bold : 1)) * sqrt(s.few))));
  // (and there is sky between its sprays, each of which is dim at its rim: from ten steps away that is what tells it from one great leaf)
  const auto gaps = depth > 1 ? Opt<Gradient2>(noise2(r.int_(0, 1e9))) : Opt<Gradient2>();
  const auto one = [&](double x, double y, double turn, double k) {
    const double full = gaps ? (*gaps)(x * 5.2, y * 5.2) : 1;
    if (full < -0.2) return;
    const double l = size * k * r.range(0.82, 1.1), way = hang != 0 ? turnTo(turn, -Q, hang * r.range(0.5, 1)) : turn, z = r(), px = x + COS(way) * l * stalk, py = y + SIN(way) * l * stalk, lit = gaps ? smooth(-0.3, 0.35, full) : 1;
    if (stalk > 0.04) s.line({{x, y, px, py}, min(0.008, l * 0.05), min(0.006, l * 0.04), 0.9 + z, o.wood, {}, true});
    if (o.each) o.each(s, px, py, way, l, 1 + z, lit);
    else s.leaf({o.leaf, px, py, way, l, 1 + z, {.tone = inDepth(o.tone ? o.tone(r) : hue(r), z, s.manner, lit), .squash = r.range(0.55, 1), .bow = r.range(-0.1, 0.1)}});
  };
  const auto axis = [&](const auto& axis, double x, double y, double turn, double len, int level, double bend) -> void {
    const int steps = max(level > 1 ? 2 : 3, toInt(round(len / every))), many = level >= depth ? 0 : level ? max(1, toInt(round((sides * len) / long_ * 0.8))) : sides;
    List<int> sideAt;
    for (int q = 0; q < many; q++) sideAt.push_back(max(1, toInt(round((level || deep < 2 ? ((q + 0.6) / (many + 0.35)) * 0.86 : 0.17 + (0.72 * (q + 0.5)) / many) * steps))));
    int flip = r() < 0.5 ? 1 : -1, arm = flip;
    const Path p = walk({x, y, turn, len, bend, o.crook}, r, steps, [&](double ax, double ay, double a, double t) {
      const int q = toInt(round(t * steps)), branch = static_cast<int>(std::count(sideAt.begin(), sideAt.end(), q));
      for (int w = 0; w < branch; w++) {
        arm = -arm;
        const double way = a + arm * open * r.range(0.85, 1.15);
        axis(axis, ax, ay, way, len * lerp(0.66, 0.34, t) * r.range(0.88, 1.1), level + 1, -arm * 0.3 - hang * arm * 0.5);
      }
      if (q >= steps) {
        for (int w = 0; w < tuft; w++) one(ax, ay, a + (w - (tuft - 1) / 2.0) * 0.75 + r.range(-0.12, 0.12), 1.05);
        return;
      }
      if (branch || (level < depth && t < (deep > 1 && !level ? 0.42 : 0.16))) return;
      if (o.pairs) one(ax, ay, a + out * r.range(0.85, 1.1), 0.78 + 0.22 * t), one(ax, ay, a - out * r.range(0.85, 1.1), 0.78 + 0.22 * t);
      else flip = -flip, one(ax, ay, a + flip * out * r.range(0.8, 1.15), 0.8 + 0.2 * t);
    });
    s.line({p, level == 0 ? 0.026 : level == 1 ? 0.014 : level == 2 ? 0.008 : 0.007, level ? 0.006 : 0.01, 0.5 - level * 0.1, o.wood});
  };
  const double lean = r.range(-0.04, 0.04);
  axis(axis, 0, 0, Q + lean, long_, 0, r.range(-0.1, 0.1));
}

constexpr struct {
  Leaf oak{.wide = 0.56, .belly = 0.62, .tip = 0.55, .foot = 0.75, .lobes = {4, 0.42}, .veins = 5, .steep = 0.75};
  Leaf beech{.wide = 0.62, .belly = 0.48, .tip = 0.95, .foot = 0.7, .veins = 7, .steep = 0.7};
  Leaf birch{.wide = 0.76, .belly = 0.33, .tip = 1.25, .foot = 0.45, .teeth = {9, 0.17}, .veins = 6, .steep = 0.75};
  Leaf lobe{.wide = 0.54, .belly = 0.5, .tip = 1, .foot = 0.8, .teeth = {3, 0.36}, .veins = 4, .steep = 0.6};
  Leaf leaflet{.wide = 0.38, .belly = 0.45, .tip = 1.05, .foot = 0.7, .teeth = {8, 0.12}, .veins = 6, .steep = 0.7};
  Leaf willow{.wide = 0.17, .belly = 0.42, .tip = 1.25, .foot = 0.7, .veins = 9, .steep = 0.9};
  Leaf poplar{.wide = 0.95, .belly = 0.3, .tip = 1.3, .foot = 0.35, .teeth = {8, 0.1}, .veins = 5, .steep = 0.75};
  Leaf olive{.wide = 0.22, .belly = 0.5, .tip = 0.7, .foot = 0.6};
  Leaf holly{.wide = 0.6, .belly = 0.5, .tip = 0.8, .foot = 0.7, .teeth = {4, 0.42}, .veins = 4, .steep = 0.6, .fold = 0.6};
  Leaf hazel{.wide = 0.86, .belly = 0.55, .tip = 0.72, .foot = 0.4, .teeth = {11, 0.14}, .heart = 0.1, .veins = 6, .steep = 0.75};
  Leaf round{.wide = 0.92, .belly = 0.46, .tip = 0.62, .foot = 0.42, .veins = 4, .steep = 0.7};
  Leaf small{.wide = 0.62, .belly = 0.5, .tip = 0.65, .foot = 0.55, .veins = 3, .steep = 0.7};
  Leaf pinna{.wide = 0.36, .belly = 0.5, .tip = 0.5, .foot = 0.5};
  Leaf fig{.wide = 0.6, .belly = 0.46, .tip = 0.72, .foot = 0.45, .veins = 6, .steep = 0.6, .fold = 0.4};
  Leaf jungle{.wide = 0.44, .belly = 0.52, .tip = 0.95, .foot = 0.7, .veins = 8, .steep = 0.5, .fold = 0.45};
  Leaf gum{.wide = 0.2, .belly = 0.36, .tip = 1.5, .foot = 0.7, .veins = 8, .steep = 0.6};
  Leaf petal{.wide = 0.86, .belly = 0.62, .tip = 0.5, .foot = 0.8, .along = 5, .fold = 0.2};
  Leaf ray{.wide = 0.27, .belly = 0.62, .tip = 0.45, .foot = 0.4, .along = 3, .fold = 0.1};
  Leaf sepal{.wide = 0.34, .belly = 0.42, .tip = 1, .foot = 0.5, .along = 3};
  Leaf blade{.wide = 0.1, .belly = 0.4, .tip = 1.2, .foot = 0.35, .along = 3, .fold = 0.5};
  Leaf frond{.wide = 0.085, .belly = 0.35, .tip = 1.1, .foot = 0.4, .fold = 0.6};
  Leaf fernleaf{.wide = 0.3, .belly = 0.2, .tip = 1.05, .foot = 0.3, .lobes = {10, 0.72}, .veins = 10, .steep = 0.55};
  Leaf feather{.wide = 0.46, .belly = 0.3, .tip = 0.8, .foot = 0.4, .teeth = {10, 0.52}};
  Leaf spray{.wide = 0.4, .belly = 0.4, .tip = 0.7, .foot = 0.6, .lobes = {8, 0.62}};
  Leaf scale{.wide = 0.62, .belly = 0.35, .tip = 1, .foot = 0.4, .along = 3, .fold = 0.5};
  Leaf strap{.wide = 0.12, .belly = 0.5, .tip = 0.8, .foot = 0.45, .along = 4, .fold = 0.5};
  Leaf fan{.wide = 0.36, .belly = 0.8, .tip = 0.3, .foot = 1.1, .along = 5, .fold = 0.05};
} LEAF;
/** A leaf that differs in a few things from another: `but(LEAF.petal, [](Leaf& l) { l.wide = 1.1; })`. */
template <class F> Leaf but(Leaf l, F&& change) { change(l); return l; }
Leaf wider(const Leaf& l, double wide) { return but(l, [&](Leaf& l) { l.wide = wide; }); }
Leaf wider(const Leaf& l, double wide, double tip) { return but(l, [&](Leaf& l) { l.wide = wide, l.tip = tip; }); }

/** Lobes that spread from one place, as fingers do. */
void hand(Sprig& s, double x, double y, double turn, double long_, double z, const Leaf& leaf, const List<V2>& fingers, const Tone& tone) {
  const int seed = s.r.int_(0, 1e9), last = static_cast<int>(fingers.size()) - 1;
  const double q = s.r.range(0.75, 1);
  // (lines round each finger and not round the whole: the great one goes last, and hides where they begin)
  for (int e = 0; e <= last; e++) s.leaf({leaf, x, y, turn + fingers[e][0], long_ * fingers[e][1], z + e * 1e-5, {.tone = tone, .squash = q, .part = e < last && !s.manner.ink, .seed = seed + e}});
}
const List<V2>& MAPLE() { static const List<V2> all{{2.1, 0.45}, {-2.1, 0.45}, {0.98, 0.84}, {-0.98, 0.84}, {0, 1}}; return all; }
struct Pinnate {
  int pairs;
  Leaf leaf;
  double size, out;
  Fn<double(double t)> rise;
  double from = 0.2;
  Tone tone = WHITE, rib{0.74, 0.76, 0.5};
  /** Some way or other where nothing is said. */
  Opt<double> bend;
  double thick = 0.016, hang = 0;
};
/** Leaflets in rows on both sides of a rib. */
void pinnate(Sprig& s, double x, double y, double turn, double long_, double z, const Pinnate& o) {
  Rng& r = s.r;
  const double bend = o.bend ? *o.bend : r.range(-0.25, 0.25);
  const int steps = max(3, toInt(round(o.pairs * pow(s.few, s.manner.real ? 1 : 0.8))));
  const double size = o.size * pow(double(o.pairs) / steps, 0.75);
  const Path p = walk({x, y, turn, long_, bend, 0}, r, steps, [&](double ax, double ay, double a, double t) {
    if (t < o.from) return;
    const double l = size * long_ * (o.rise ? o.rise(t) : 1);
    for (const int side : {1, -1}) {
      const double way = a + side * o.out * lerp(1.08, 0.72, t) * r.range(0.94, 1.06), w = o.hang != 0 ? turnTo(way, -Q, o.hang * r.range(0.6, 1.1)) : way;
      s.leaf({o.leaf, ax, ay, w, l * r.range(0.92, 1.05), z + t * 0.02 + r() * 0.01, {.tone = times(o.tone, r.range(0.86, 1)), .squash = r.range(0.8, 1), .bow = -side * 0.05}});
    }
    if (t >= 1) s.leaf({o.leaf, ax, ay, a, l * 1.05, z + 0.03, {.tone = times(o.tone, 0.97)}});
  });
  s.line({p, long_ * o.thick, long_ * o.thick * 0.4, z + 0.05, o.rib});
}
struct Needles { double every, long_, wide, out, toward = 0.35, from = 0; };
/** Needles along a twig, on both sides of it and towards the eye. */
void needles(Sprig& s, const Path& p, const Needles& o, double z) {
  // (a twig is one of many: one is in the light and the next beneath it)
  Rng& r = s.r;
  const double light = s.manner.real ? r.range(0.6, 1.1) : r.range(0.84, 1.04);
  const int parts = static_cast<int>(p.size()) / 2 - 1;
  double left = 0;
  for (int q = 0; q < parts; q++) {
    const double x = p[q * 2], y = p[q * 2 + 1], dx = p[q * 2 + 2] - x, dy = p[q * 2 + 3] - y, l = sqrt(dx * dx + dy * dy), a = atan2(dy, dx);
    for (; left < l; left += o.every / s.few) {
      const double f = left / l, t = (q + f) / parts;
      if (t < o.from) continue;
      for (const int side : {1, -1}) {
        const double up = r() < o.toward ? r.range(0.35, 0.8) : 1, way = a + side * o.out * up * r.range(0.85, 1.15) * lerp(1, 0.6, smooth(0.85, 1, t)), long_ = o.long_ * lerp(1, 0.75, t) * (up < 1 ? 0.8 : 1) * r.range(0.85, 1.1), g = r.range(0.72, 1) * lerp(0.84, 1.06, t) * light;
        const Tone c{g * 0.98, g, g * 0.94};
        s.line({{x + dx * f, y + dy * f, x + dx * f + COS(way) * long_, y + dy * f + SIN(way) * long_}, o.wide * sqrt(s.big) / s.thick, (o.wide * 0.35) / s.thick, z + (up < 1 ? 0.3 : 0.1) + r() * 0.1, times(c, 0.78), c, true});
      }
    }
    left -= l;
  }
}
struct Conifer {
  int sides;
  double open, reach;
  Needles needle;
  double taper = 1, droop = 0;
  /** Twigs on its side twigs, a side of each. */
  int again = 0;
};
/** A spray of a tree that keeps its needles: a twig, side twigs in a plane, and needles on them all. A pen draws each twig as one feather. */
void conifer(Sprig& s, const Conifer& o) {
  Rng& r = s.r;
  const int sides = max(4, toInt(round(o.sides * s.by(1.0, 0.85, 0.8))));
  const Path main = walk({0, 0, Q, 1, r.range(-0.12, 0.12), 0.02}, r, 24);
  const auto spray = [&](const Path& p, double z, double w) {
    if (s.drawn) {
      const std::size_t m = p.size();
      const double dx = p[m - 2] - p[0], dy = p[m - 1] - p[1], needle = o.needle.long_ * (o.again ? 1.9 : 1), l = sqrt(dx * dx + dy * dy) + needle * 0.8;
      return s.leaf({LEAF.feather, p[0], p[1], atan2(dy, dx), l, z, {.tone = times(WHITE, r.range(0.84, 1)), .squash = min(1, ((needle * 1.8) / l) * 2.2)}});
    }
    s.line({p, w, w * 0.4, z, WOOD}), needles(s, p, o.needle, z);
  };
  for (int q = 0; q < sides; q++) {
    const double t = lerp(0.1, 0.93, (q + 0.5) / sides), long_ = o.reach * lerp(1, 0.3, pow(max(0, t - 0.1), o.taper)) * r.range(0.9, 1.08);
    const int side = q % 2 ? 1 : -1, e = static_cast<int>(t * 24);
    const Path p = walk({main[e * 2], main[e * 2 + 1], Q + side * o.open * r.range(0.9, 1.1), long_, -side * 0.35 + side * o.droop, 0.05}, r, 8);
    // (what lies under is dim, and the young ends are the brightest)
    if (!s.drawn) for (int w = 0; w < o.again * 2; w++) {
      const double f = (w + 1.2) / (o.again * 2 + 1);
      const int k = min(7, static_cast<int>(f * 8));
      const double way = atan2(p[k * 2 + 3] - p[k * 2 + 1], p[k * 2 + 2] - p[k * 2]), l = long_ * lerp(0.42, 0.16, f) * r.range(0.8, 1.15);
      if (l <= o.needle.long_) continue;
      const Path small = walk({p[k * 2], p[k * 2 + 1], way + (w % 2 ? 1 : -1) * 0.72, l, 0, 0.05}, r, 4);
      spray(small, 0.9 + t + r() * 0.35, 0.007);
    }
    spray(p, 1 + t + r() * 0.2, 0.013);
  }
  if (s.drawn) s.leaf({LEAF.feather, main[24], main[25], Q, 0.55, 2.4, {.squash = 0.62}}), s.line({slice(main, 0, 28), 0.024, 0.014, 0.6, WOOD});
  else {
    Needles needle = o.needle;
    needle.from = 0.14;
    s.line({main, 0.026, 0.01, 2.05, WOOD}), needles(s, main, needle, 2.1);
  }
}
struct Bunch {
  int many;
  double long_, wide, fan;
  Tone tone{0.98, 1, 0.93};
  /** How much shorter than the rest some are, 0 to 1: a brush that ends in points and not in a round rim. */
  double ragged = 0;
};
/** Bunches of needles that start from one place. */
void bunch(Sprig& s, double x, double y, double turn, double z, const Bunch& o) {
  Rng& r = s.r;
  const int many = max(5, toInt(round(o.many * s.few)));
  for (int q = 0; q < many; q++) {
    const double f = ((q + r.range(0.2, 0.8)) / many - 0.5) * 2, a = turn + f * o.fan, l = o.long_ * (1 - abs(f) * 0.22) * r.range(0.82 - o.ragged, 1.06), k = r.range(0.72, 1), b = f * 0.12 * l;
    const Tone c = times(o.tone, k);
    s.line({{x, y, x + COS(a) * l * 0.5 - SIN(a) * b, y + SIN(a) * l * 0.5 + COS(a) * b, x + COS(a) * l, y + SIN(a) * l}, (o.wide * 1.25 * s.big) / s.thick, (o.wide * 0.5) / s.thick, z + k * 0.4, times(c, 0.75), c, !s.manner.ink});
  }
}
struct Bunches { int sides; double open, reach, along; Bunch one; double out = 0.9; };
/** A twig whose ends and joints carry bunches. */
void bunches(Sprig& s, const Bunches& o) {
  Rng& r = s.r;
  const int sides = max(2, toInt(round(o.sides * (s.manner.real ? 1 : 0.8))));
  const auto tuft = [&](double x, double y, double t, double z, Bunch one) {
    const double d = r();
    one.tone = times({0.96, 1, 0.94}, s.manner.real ? lerp(0.55, 1.12, d) : lerp(0.82, 1.04, d));
    bunch(s, x, y, t, z + d * 0.7, one);
  };
  Bunch less = o.one;
  less.long_ *= 0.85, less.fan *= 0.8;
  const auto arm = [&](double x, double y, double a, double long_, double w, double z) {
    const int n = max(1, toInt(round((long_ / o.along) * (s.manner.real ? 1 : 0.72))));
    int side = 1;
    s.line({walk({x, y, a, long_, r.range(-0.2, 0.2), 0.06}, r, n * 2, [&](double ax, double ay, double t, double f) {
      const int q = toInt(round(f * n * 2));
      if (q == n * 2) tuft(ax, ay, t, z + 0.6, o.one);
      else if (q % 2 && (f > 0.25 || w < 0.02)) side = -side, tuft(ax, ay, t + side * o.out, z + 0.3 * f, less);
    }), w, w * 0.45, z, WOOD});
  };
  arm(0, 0, Q, 1, 0.03, 0.5);
  for (int q = 0; q < sides; q++) {
    const int side = q % 2 ? 1 : -1;
    const double t = lerp(0.2, 0.75, (q + 0.5) / sides), way = Q + side * o.open * r.range(0.85, 1.12);
    arm(0, t, way, o.reach * lerp(1, 0.6, t), 0.018, 0.3 + r() * 0.3);
  }
}

// ---- blades ---------------------------------------------------------------------------------------------------
struct Tuft {
  double many, wide;
  /** How far the outermost lean, radians, and how much each bends over. */
  double lean, bend;
  double foot = 0.09, least = 0.5;
  Tone tone{0.62, 0.64, 0.56}, tip = WHITE;
};
/** Where a blade ends and which way it points. */
struct End { double x, y, turn, z; };
/** Blades from one foot, the outer ones shorter and bent farther over. */
List<End> blades(Sprig& s, const Tuft& o) {
  Rng& r = s.r;
  const int many = max(4, toInt(round(o.many * s.few)));
  List<End> out;
  for (int q = 0; q < many; q++) {
    const double f = ((q + 0.5) / many - 0.5) * 2 + r.range(-0.12, 0.12), a = Q - f * o.lean, long_ = lerp(1, o.least, abs(f)) * r.range(0.76, 1.04), x = f * o.foot * r.range(0.4, 1), z = r(), k = 0.78 + 0.22 * z, w = o.wide * s.big * 1.1 * r.range(0.8, 1.15);
    End e{x, 0, a, z};
    const Path p = walk({x, 0, a, long_, -sign(f == 0 ? 1 : f) * o.bend * (0.35 + abs(f)) * r.range(0.6, 1.3), 0}, r, 9, [&](double px, double py, double t) { e.x = px, e.y = py, e.turn = t; });
    s.line({p, w / s.thick, 0, z, times(o.tone, k), times(o.tip, k), false, As::blade}), out.push_back(e);
  }
  return out;
}
struct Ear { double grain, beard; Tone tone = WHITE; };
/** An ear: grains in two rows with a beard, or a loose one that hangs. */
void ear(Sprig& s, double x, double y, double turn, double long_, double z, const Ear& o) {
  Rng& r = s.r;
  const int many = max(4, toInt(round((long_ / o.grain) * 1.5 * (s.manner.real ? 1 : 0.7))));
  const double size = o.grain * (s.manner.real ? 1 : 1.35);
  for (int q = 0; q < many; q++) {
    const int side = q % 2 ? 1 : -1;
    const double t = double(q) / many, px = x + COS(turn) * long_ * t, py = y + SIN(turn) * long_ * t, a = turn + side * 0.42, k = r.range(0.84, 1);
    if (o.beard != 0) s.line({{px, py, px + COS(turn + side * 0.3) * o.beard, py + SIN(turn + side * 0.3) * o.beard}, 0.006 / s.thick, 0.003 / s.thick, z + t * 0.1, times(o.tone, 0.9), times(o.tone, 0.98), true});
    s.leaf({LEAF.small, px, py, a, size * lerp(1.7, 1.25, t), z + 0.1 + t * 0.1, {.tone = times(o.tone, k), .squash = 0.85}});
  }
}

// ---- flowers ---------------------------------------------------------------------------------------------------
struct Head { int petals; Leaf leaf; double eye; Tone eyeTone = YOLK; double tilt = 0.85; int rows = 1; };
/** Petals round an eye, seen a little from the side: `tilt` 1 straight on, less leaning back. */
void head(Sprig& s, double x, double y, double size, double z, const Head& o) {
  Rng& r = s.r;
  const int many = max(4, toInt(round(o.petals * s.by(1.0, 0.85, 0.7))));
  const double fat = double(o.petals) / many, first = r() * TAU;
  for (int w = 0; w < o.rows; w++) for (int q = 0; q < many; q++) {
    const double a = first + ((q + w * 0.5) / many) * TAU, dx = COS(a), dy = SIN(a) * o.tilt, l = size * (1 - w * 0.22) * sqrt(dx * dx + dy * dy) * r.range(0.94, 1.05);
    s.leaf({o.leaf, x + dx * size * o.eye * 0.4, y + dy * size * o.eye * 0.4, atan2(dy, dx), l, z + w * 0.02 + (q % 2) * 0.004, {.tone = times(WHITE, r.range(0.9, 1) * (dy < 0 ? 1 : 0.95)), .squash = fat, .bow = r.range(-0.05, 0.05), .petal = true}});
  }
  if (o.eye != 0) s.ball({x, y, size * o.eye, z + 0.05, o.eyeTone, o.tilt, 0, 0.35});
}
struct Posy {
  int heads;
  double lean, from = 0.62;
  Leaf leaf = LEAF.sepal;
  int leaves = 0;
  double leafSize = 0.3, up = 0.5;
  Tone leafTone = GREEN;
  double stalk = 0.012;
  Call<void(double x, double y, double turn, double z, double k)> head;
};
/** Stalks from one foot, each with a head, and leaves low down. */
void posy(Sprig& s, const Posy& o) {
  Rng& r = s.r;
  const int many = max(1, toInt(round(o.heads * s.by(1.0, 0.8, 0.62)))), n = toInt(round(o.leaves * sqrt(s.few)));
  for (int q = 0; q < many; q++) {
    const double f = many > 1 ? (double(q) / (many - 1) - 0.5) * 2 : 0, a = Q - f * o.lean, long_ = lerp(1, o.from, abs(f) * 0.6 + r() * 0.4), z = 1 + r() * 0.8;
    P3 e{0, 0, Q};
    s.line({walk({f * 0.03, 0, a, long_, f * 0.28, 0.02}, r, 8, [&](double x, double y, double t) { e = {x, y, t}; }), o.stalk, o.stalk * 0.75, 0.3 + z * 0.1, times(GREEN, 0.95), GREEN}), o.head(e[0], e[1], e[2], z, 1 - abs(f) * 0.12);
  }
  for (int q = 0; q < n; q++) {
    const double f = ((q + 0.5) / n - 0.5) * 2, high = r() * o.up * (1 - abs(f) * 0.6);
    s.leaf({o.leaf, f * high * o.lean * 0.7, high, Q - f * 1.25 + r.range(-0.2, 0.2), o.leafSize * sqrt(s.big) * r.range(0.75, 1.1), 0.5 + r() * 0.3, {.tone = times(o.leafTone, r.range(0.8, 1.05)), .bow = f * 0.12}});
  }
}
struct Spike { int rows; double size; Leaf leaf; };
/** Flowers up a stalk, thick below and small above, the last of them still green. */
void spike(Sprig& s, double x, double y, double turn, double long_, double z, const Spike& o) {
  Rng& r = s.r;
  const int rows = max(5, toInt(round(o.rows * s.by(1.0, 0.8, 0.62))));
  const double size = o.size * pow(double(o.rows) / rows, 0.8);
  s.line({{x, y, x + COS(turn) * long_, y + SIN(turn) * long_}, 0.014, 0.006, z - 0.05, GREEN});
  for (int q = 0; q < rows; q++) for (const int side : {1, 0, -1}) {
    const double t = double(q) / rows, px = x + COS(turn) * long_ * t, py = y + SIN(turn) * long_ * t;
    const Tone white = times(WHITE, r.range(0.88, 1) * lerp(1, 0.86, t)), tone = t > 0.82 ? between(white, YOUNG, 0.4) : white;
    const double l = size * lerp(1, 0.32, pow(t, 1.2)) * (side ? 1 : 0.8);
    if (side) s.leaf({o.leaf, px, py, turn - side * lerp(1.45, 0.7, t), l, z + t * 0.3, {.tone = tone, .squash = 0.9, .petal = true}});
    else s.leaf({o.leaf, px, py - l * 0.3, turn + r.range(-0.3, 0.3), l, z + 0.2 + t * 0.3, {.tone = tone, .petal = true}});
  }
}
struct Feathered { int pairs; double size, out, hang; Leaf leaf; double thick; bool low = false; };
/** A frond with narrow leaflets close along it. */
void feathered(Sprig& s, const Feathered& o) {
  pinnate(s, 0, 0, Q, 1, 1, {.pairs = o.pairs, .leaf = o.leaf, .size = o.size, .out = o.out, .rise = [low = o.low](double t) { return low ? smooth(-0.12, 0.3, t) * (1.08 - 0.98 * smooth(0.25, 1.05, t)) : smooth(-0.15, 0.34, t) * (1.05 - 0.62 * smooth(0.45, 1.05, t)); }, .from = o.low ? 0.1 : 0.16, .rib = {0.8, 0.8, 0.56}, .bend = s.r.range(-0.1, 0.1), .thick = o.thick, .hang = o.hang});
}

// ---- every one of them -------------------------------------------------------------------------------------------
using Maker = Fn<void(Sprig& s, Card& card)>;
Maker of(const Twig& o, double most = 1.3) { return [o, most](Sprig& s, Card& card) { twig(s, o), s.put(card, most); }; }

void blossom(Sprig& s, Card& card) {
  Rng& r = s.r;
  twig(s, {.leaf = LEAF.small, .size = 0.095, .every = 0.06, .sides = 7, .deep = 2, .open = 0.75, .out = 0.9, .stalk = 0.1, .tone = [](Rng& r) { return times(YOUNG, r.range(0.85, 1.1)); }});
  List<V2> at;
  for (const Item& i : s.items) if (const Line* l = i.is.as<Line>(); l && l->p.size() > 6) for (std::size_t q = 2; q < l->p.size(); q += 2) at.push_back({l->p[q], l->p[q + 1]});
  for (const V2& p : at) for (int w = 0, m = s.manner.real ? 2 : 1; w < m; w++) if (p[1] > 0.12 && r() < 0.8) {
    const double x = p[0] + r.range(-0.035, 0.035), y = p[1] + r.range(-0.03, 0.035), size = 0.036 * sqrt(s.big) * r.range(0.8, 1.15), z = 2 + r();
    head(s, x, y, size, z, {.petals = 5, .leaf = LEAF.petal, .eye = 0.22, .eyeTone = {0.96, 0.8, 0.5}, .tilt = r.range(0.6, 1)});
  }
  s.put(card);
}
/** A fan: the veins all start at its stalk. */
void fan(Sprig& s, double x, double y, double t, double l, double z, double open) {
  const Tone tone = inDepth(hue(s.r), z - 1, s.manner, open);
  const int seed = s.r.int_(0, 1e9), n = 7, half = (n - 1) / 2;
  for (int q = 0; q < n; q++) {
    const int side = q % 2 ? 1 : -1;
    const double f = abs(q - half) / double(half), a = side * (((n - q) / 2) / double(half)) * 0.82;
    s.leaf({LEAF.fan, x, y, t + a, l * (abs(a) < 0.1 ? 0.9 : 1.02 - 0.08 * f), z + q * 1e-5, {.tone = tone, .part = q < n - 1, .seed = seed}});
  }
}
void cypress(Sprig& s, Card& card) {
  // cords of scales that part and part again, all in one plane
  Rng& r = s.r;
  const bool drawn = s.drawn;
  const auto cord = [&](const auto& cord, double x, double y, double a, double long_, int level, double z) -> void {
    const int n = max(3, toInt(round((long_ / (level > 1 ? 0.021 : 0.044)) * s.by(1.0, 0.7, 0.66))));
    int side = r() < 0.5 ? 1 : -1;
    const Path p = walk({x, y, a, long_, r.range(-0.25, 0.25), 0.05}, r, n, [&](double ax, double ay, double t, double f) {
      side = -side;
      if (level < (drawn ? 1 : 2) && f > 0.08 && f < 0.96) {
        const double way = t + side * r.range(0.55, 0.85);
        cord(cord, ax, ay, way, long_ * lerp(level ? 0.42 : 0.56, 0.2, f), level + 1, z + 0.1 + r() * 0.3);
      } else if (!drawn) for (const int w : {1, -1}) s.leaf({LEAF.scale, ax - COS(t) * 0.012, ay - SIN(t) * 0.012, t + w * 0.36, 0.034 * sqrt(s.big), z + 0.2 + f * 0.1, {.tone = times({0.98, 1, 0.92}, r.range(0.8, 1)), .part = w > 0}});
    });
    const std::size_t m = p.size();
    if (drawn && level) s.leaf({LEAF.spray, x, y, atan2(p[m - 1] - y, p[m - 2] - x), long_ * 1.1, z + r() * 0.2, {.tone = times(WHITE, r.range(0.8, 1)), .squash = 0.9}});
    else if (drawn) s.line({p, 0.024, 0.01, 0.5, WOOD}), s.leaf({LEAF.spray, p[m - 6], p[m - 5], a, 0.4, 2});
    else s.line({p, level ? 0.018 : 0.026, 0.013, z, level ? Tone{0.74, 0.78, 0.64} : WOOD, Tone{0.9, 0.94, 0.84}});
  };
  cord(cord, 0, 0, Q, 1, 0, 1), s.put(card);
}
void araucaria(Sprig& s, Card& card) {
  // ropes thick with scales like little knives
  Rng& r = s.r;
  const auto rope = [&](double x, double y, double a, double long_, double z, double w) {
    const int n = max(5, toInt(round((long_ / 0.026) * s.few)));
    s.line({walk({x, y, a, long_, r.range(-0.3, 0.3), 0.02}, r, n, [&](double ax, double ay, double t, double f) {
      for (const int side : {1, 0, -1}) s.leaf({LEAF.scale, ax, ay, t + side * r.range(0.6, 0.85), w * lerp(1, 0.6, f * f * f) * sqrt(s.big), z + (side ? 0 : 0.02) + f * 0.4, {.tone = times({0.97, 1, 0.9}, (side ? 0.84 : 0.98) * r.range(0.88, 1.02))}});
    }), 0.02, 0.012, z - 0.1, WOOD});
  };
  for (int q = 0, m = s.manner.real ? 6 : 5; q < m; q++) {
    const double way = Q + (q % 2 ? 1 : -1) * r.range(0.72, 0.95);
    rope(0, 0.12 + q * 0.12, way, lerp(0.66, 0.36, double(q) / m), 1 + r() * 0.4, 0.095);
  }
  rope(0, 0.04, Q, 0.96, 1.6, 0.1), s.put(card);
}
void heather(Sprig& s, Card& card) {
  Rng& r = s.r;
  const int stems = max(4, toInt(round(9 * sqrt(s.few)))), n = max(12, toInt(round(40 * s.few)));
  for (int q = 0; q < stems; q++) {
    const double f = ((q + 0.5) / stems - 0.5) * 2, long_ = lerp(1, 0.72, abs(f)) * r.range(0.85, 1), z = 1 + r() * 0.6;
    s.line({walk({f * 0.03, 0, Q - f * 0.62, long_, f * 0.3, 0.05}, r, n, [&](double x, double y, double a, double t) {
      if (t < 0.12) return;
      const bool bloom = t > 0.42 && t < 0.96;
      for (const int side : {1, -1}) {
        if (bloom) {
          const double bx = x - SIN(a) * side * r.range(0.008, 0.026), by = y + COS(a) * side * r.range(0.008, 0.026);
          s.ball({bx, by - r.range(0, 0.014), 0.0175 * sqrt(s.big) * lerp(1, 0.66, t) * r.range(0.8, 1.15), z + 0.1 + r() * 0.1, times({1, 0.98, 1}, r.range(0.84, 1)), 1.25, a + side * 0.7});
        }
        if (!bloom || r() < 0.4) s.leaf({LEAF.scale, x, y, a + side * 0.75, 0.042 * sqrt(s.big), z + r() * 0.1, {.tone = times({0.72, 0.8, 0.58}, r.range(0.85, 1.1))}});
      }
    }), 0.013, 0.007, z - 0.2, WOOD, Tone{0.68, 0.62, 0.46}});
  }
  s.put(card);
}
/** More thorn than leaf. */
void thorns(Sprig& s, double x, double y, double t, double l, double z) {
  Rng& r = s.r;
  for (int w = 0; w < 5; w++) {
    const double a = t + (w - 2) * 0.5 + r.range(-0.12, 0.12), k = r.range(0.76, 1);
    s.line({{x, y, x + COS(a) * l, y + SIN(a) * l}, 0.0125 / s.thick * sqrt(s.big), 0.003 / s.thick, z + r() * 0.1, times({0.94, 1, 0.84}, k * 0.85), times({1, 1, 0.92}, k), true});
  }
}
void broom(Sprig& s, Card& card) {
  Rng& r = s.r;
  const int many = max(6, toInt(round(17 * sqrt(s.few))));
  for (int q = 0; q < many; q++) {
    const double f = ((q + 0.5) / many - 0.5) * 2, k = r.range(0.76, 1), z = r();
    s.line({walk({f * 0.04, 0, Q - f * 0.55, lerp(1, 0.78, abs(f)) * r.range(0.8, 1.02), f * 0.45, 0.02}, r, 14, [&](double x, double y, double a, double t) {
      if (t < 0.2 || r() < 0.25) return;
      const int side = r() < 0.5 ? 1 : -1;
      s.leaf({LEAF.small, x, y, a + side * 0.7, 0.058 * sqrt(s.big) * r.range(0.7, 1.1), 1 + z + r() * 0.2, {.tone = times(hue(r), k)}});
    }), 0.016, 0.006, 0.8 + z, times({0.82, 0.88, 0.68}, k), times(WHITE, k)});
  }
  s.put(card);
}
void lavender(Sprig& s, Card& card) {
  Rng& r = s.r;
  const int stems = max(4, toInt(round(10 * sqrt(s.few)))), n = max(4, toInt(round(9 * sqrt(s.few)))), low = toInt(round(16 * sqrt(s.few)));
  for (int q = 0; q < stems; q++) {
    const double f = ((q + 0.5) / stems - 0.5) * 2, z = 1 + r(), long_ = 0.3;
    P3 e{0, 0, Q};
    s.line({walk({f * 0.05, 0, Q - f * 0.5, lerp(0.74, 0.56, abs(f)) * r.range(0.85, 1.06), f * 0.12, 0.02}, r, 6, [&](double x, double y, double a) { e = {x, y, a}; }), 0.011, 0.008, z - 0.6, GREEN, times(GREEN, 1.1)});
    for (int w = 0; w < n; w++) for (const int side : {1, -1, 0}) {
      const double t = double(w) / n, x = e[0] + COS(e[2]) * long_ * t, y = e[1] + SIN(e[2]) * long_ * t, k = lerp(0.066, 0.036, t) * (s.manner.real ? 1 : 1.35);
      s.leaf({LEAF.small, x, y, e[2] + side * 0.75, k, z + t * 0.2 + (side ? 0 : 0.03), {.tone = times({0.98, 0.97, 1}, r.range(0.8, 1)), .petal = true}});
    }
  }
  for (int q = 0; q < low; q++) s.leaf({LEAF.olive, r.range(-0.1, 0.1), r() * 0.14, Q + r.range(-1.15, 1.15), 0.24 * r.range(0.7, 1.1), 0.2 + r() * 0.5, {.tone = times({0.62, 0.72, 0.56}, r.range(0.8, 1.1))}});
  s.put(card);
}
void bare(Sprig& s, Card& card) {
  Rng& r = s.r;
  const auto limb = [&](const auto& limb, double x, double y, double a, double long_, double w, int level) -> void {
    int side = r() < 0.5 ? 1 : -1;
    s.line({walk({x, y, a, long_, r.range(-0.3, 0.3), 0.22}, r, level > 1 ? 5 : 9, [&](double ax, double ay, double t, double f) {
      if (level < (s.manner.flat ? 2 : 3) && f > 0.15 && f < 0.95 && r() < 0.86) {
        side = -side;
        const double way = t + side * r.range(0.45, 0.85);
        limb(limb, ax, ay, way, long_ * lerp(0.62, 0.36, f) * r.range(0.8, 1.1), w * lerp(0.62, 0.42, f), level + 1);
      }
    }), max(w, 0.008), max(w * 0.34, 0.0055), 1 - level * 0.2 + r() * 0.1, times(WHITE, r.range(0.8, 0.98))});
  };
  limb(limb, 0, 0, Q, 1, 0.04, 0), s.put(card);
}

void bracken(Sprig& s, Card& card) {
  // three times divided: fronds on a frond
  Rng& r = s.r;
  const Path p = walk({0, 0, Q, 1, r.range(-0.1, 0.1), 0}, r, (s.manner.real ? 7 : 5) + 2, [&](double x, double y, double a, double t) {
    if (t < 0.22) return;
    const double l = 0.56 * lerp(1, 0.2, (t - 0.22) / 0.78);
    for (const int side : {1, -1}) {
      const double z = 1 + t * 0.3 + r() * 0.1;
      pinnate(s, x, y, a + side * lerp(1.2, 0.8, t), l, z, {.pairs = 9, .leaf = LEAF.fernleaf, .size = 0.38, .out = 1.2, .rise = [](double q) { return 1.1 - q * 0.8; }, .from = 0.1, .tone = hue(r, 0.86, 1), .bend = -side * 0.2});
    }
    if (t >= 1) s.leaf({LEAF.fernleaf, x, y, a, 0.14, 1.6});
  });
  s.line({p, 0.024, 0.008, 1.5, {0.78, 0.74, 0.5}}), s.put(card);
}
void banana(Sprig& s, Card& card) {
  // a great leaf that the wind has torn along its veins
  Rng& r = s.r;
  const double bow = 0.045, seen = clamp(card.n / 160.0);
  const int n = s.by(15, 11, 8), veins = s.manner.real ? 58 : 0;
  List<P3> tears;
  for (int q = 0; q < n * 2; q++) tears.push_back(P3{r() < 0.4 ? r.range(0.3, 0.75) : 1, r.range(0.94, 1.03), r.range(-0.05, 0.05)});
  card.shape(0.02, 0.05, 0.98, 1, [&](double x, double y, Card::Spot& put) {
    const double t = (y - 0.06) / 0.925, mid = 0.5 + bow * 4 * t * (1 - t), v = x - mid, w = 0.335 * sqrt(clamp(1 - (2 * t - 1) * (2 * t - 1))) * (0.92 + 0.16 * (1 - t)), f = (t - abs(v) * 0.55) * n, q = floor(f), c = f - q, off = abs(v) / max(w, 1e-6);
    const int side = v > 0 ? 1 : 0;
    const P3& tear = tears[(((toInt(q) % n) + n) % n) * 2 + side];
    const double vein = (t - abs(v) * 0.55) * veins, line = vein - floor(vein), rib = clamp(1.2 - abs(v) / (0.012 * (1.2 - t)));
    const double lightness = (0.82 + 0.12 * t + tear[2] + (side ? 0.02 : -0.05)) * (1 + (veins ? (line - 0.5) * 0.11 * seen : 0)) * (s.manner.painted ? 0.94 + 0.12 * abs(c - 0.5) : 1);
    const Tone tone{lightness, lightness, lightness * 0.93};
    put.tone = rib > 0 ? between(tone, {1, 1, 0.86}, rib) : tone, put.nx = clamp(v * 1.7 + (side ? -0.3 : 0.3), -0.7, 0.7), put.ny = (0.4 - t) * 0.35 + tear[2] * 3;
    const double gap = off > tear[0] ? min(c, 1 - c) / n - 0.0085 * smooth(tear[0], 1, off) * 1.6 : 1;
    return min((w * tear[1] - abs(v)) * 0.8, gap, 0.985 - y, y - 0.055);
  });
  card.ribbon({0.5, 0, 0.5, 0.05, 0.5 + bow * 0.4, 0.14}, [&](double) { return 0.034 * (s.manner.flat ? 1.4 : 1); }, [](double) { return Tone{0.92, 0.95, 0.76}; });
}
void elephantear(Sprig& s, Card& card) {
  const Manner& manner = s.manner;
  const double veins = 7, seed = s.r.range(0, 6), joint = 0.3;
  card.shape(0, 0, 1, 1, [&](double x, double y, Card::Spot& put) {
    const double u = x - 0.5, m = abs(u), t = (y - 0.035) / 0.95, wave = 0.007 * SIN(t * 26 + seed + (u > 0 ? 1.7 : 0));
    // a long heart: a point above, and two round lobes that hang behind the stalk
    const double top = t > 0.27 ? 0.477 * pow(clamp(1 - sq((t - 0.27) / 0.735)), 0.5 + 0.55 * smooth(0.27, 0.95, t)) - m : -1, lx = (m - 0.225) / 0.252, ly = (t - 0.27) / 0.262, low = t > 0.27 ? -1 : (1 - sqrt(lx * lx + ly * ly)) * 0.24, cleft = t < joint ? m - (joint - t) * 0.17 - 0.004 : 1;
    const double a = t > joint ? (t - joint) * 1.1 - m * 0.55 : -1, f = a * veins * 1.45, c = abs(f - round(f)), rib = clamp(1.3 - m / 0.0085) * smooth(joint - 0.02, joint, t), side = a > 0 && f > 0.4 ? clamp(1.2 - (c / veins) * 105) : 0, far = abs(m * 0.78 - (joint - t) - 0.01), back = t < joint + 0.04 ? clamp(1.2 - far / 0.0055) * smooth(0.42, 0.3, m) : 0, vein = max(rib, side * 0.8, back * 0.75);
    const double k = (0.84 + 0.12 * t + (u > 0 ? 0.02 : -0.05)) * (1 - 0.05 * COS(f * TAU) * (a > 0 ? 1 : 0)), flat = u > 0 ? 1 : manner.ink ? 0.82 : 0.9;
    put.tone = manner.ink ? (vein > 0.6 ? INK : Tone{flat, flat, flat}) : manner.flat ? Tone{flat, flat, flat} : between({k, k, k * 0.94}, {1, 1, 0.88}, vein * 0.8), put.nx = clamp(u * 1.5 - (u > 0 ? 0.25 : -0.25), -0.7, 0.7), put.ny = (0.45 - t) * 0.5;
    return min(max(top * 0.8, low) + wave, cleft);
  });
  card.ribbon({0.5, 0, 0.5, 0.33}, [](double t) { return lerp(0.03, 0.018, t); }, [](double) { return Tone{0.9, 0.95, 0.78}; });
}

void drygrass(Sprig& s, Card& card) {
  for (const End& e : blades(s, {.many = 46, .wide = 0.026, .lean = 0.72, .bend = 0.85, .foot = 0.12, .tone = {0.7, 0.64, 0.54}, .tip = {1, 0.98, 0.92}})) if (e.z > 0.72) ear(s, e.x, e.y, e.turn, 0.12, 2, {.grain = 0.02, .beard = 0, .tone = {0.98, 0.92, 0.82}});
  s.put(card, 1.6);
}
void reed(Sprig& s, Card& card) {
  Rng& r = s.r;
  const int stems = 2 * toInt(round(4 * sqrt(s.few))) + 1, n = toInt(round(12 * s.few + 3));
  for (int q = 0; q < stems; q++) {
    const double f = ((q + 0.5) / stems - 0.5) * 2, long_ = lerp(1, 0.78, abs(f)) * r.range(0.86, 1), z = r(), k = 0.8 + 0.2 * z;
    P3 e{0, 0, Q};
    int side = r() < 0.5 ? 1 : -1;
    s.line({walk({f * 0.22, 0, Q - f * 0.12, long_, -f * 0.12, 0.02}, r, 6 + (q % 3), [&](double x, double y, double a, double t) {
      e = {x, y, a}, side = r() < 0.8 ? -side : side;
      if (t > 0.12 && t < 0.92 && r() < 0.85) s.leaf({LEAF.blade, x, y, a + side * r.range(0.3, 0.62), 0.38 * r.range(0.65, 1.15), z + 0.2 + r() * 0.3, {.tone = times(WHITE, k * r.range(0.82, 1)), .squash = 0.85 * sqrt(s.big), .bow = -side * r.range(0.06, 0.2)}});
    }), 0.013, 0.008, z, times({0.8, 0.8, 0.62}, k), times({0.96, 0.94, 0.78}, k)});
    // the plume, brown and leaning
    for (int w = 0; w < n; w++) s.leaf({LEAF.sepal, e[0] + COS(e[2]) * 0.14 * (double(w) / n), e[1] + SIN(e[2]) * 0.14 * (double(w) / n), e[2] + r.range(-0.45, 0.45), 0.085, 1.4 + z + w * 0.01, {.tone = times({0.86, 0.66, 0.5}, r.range(0.8, 1.1))}});
  }
  s.put(card, 1.7);
}
void cattail(Sprig& s, Card& card) {
  Rng& r = s.r;
  blades(s, {.many = 21, .wide = 0.031, .lean = 0.36, .bend = 0.4, .foot = 0.17, .least = 0.7});
  for (int q = 0, n = s.manner.real ? 4 : 3; q < n; q++) {
    const double f = ((q + 0.5) / n - 0.5) * 2, x = f * 0.13, long_ = r.range(0.8, 0.98), a = Q - f * 0.2, tx = x + COS(a) * long_, ty = SIN(a) * long_;
    s.line({{x, 0, tx, ty}, 0.012, 0.007, 0.8, {0.82, 0.86, 0.62}});
    Path p;
    for (int e = 0; e < 17; e++) p.push_back(tx - COS(a) * (0.25 - e * 0.0115)), p.push_back(ty - SIN(a) * (0.25 - e * 0.0115));
    s.line({p, (0.05 / s.thick) * (s.manner.real ? 1 : 1.3), 0, 1.4, {0.62, 0.36, 0.2}, Tone{0.74, 0.46, 0.27}, false, As::club});
  }
  s.put(card, 1.8);
}
void wheat(Sprig& s, Card& card) {
  Rng& r = s.r;
  for (const End& e : blades(s, {.many = 21, .wide = 0.0135, .lean = 0.34, .bend = 0.34, .foot = 0.26, .least = 0.82, .tone = {0.7, 0.66, 0.5}, .tip = {0.94, 0.9, 0.74}})) ear(s, e.x, e.y, e.turn, 0.23, 1 + e.z, {.grain = 0.036, .beard = 0.14, .tone = times({1, 0.95, 0.82}, 0.86 + 0.14 * e.z)});
  for (int q = 0, n = toInt(round(18 * sqrt(s.few))); q < n; q++) s.leaf({LEAF.blade, r.range(-0.22, 0.22), r.range(0.06, 0.5), Q + r.range(-0.95, 0.95), 0.4 * sqrt(s.big), r() * 0.8, {.tone = times({0.86, 0.84, 0.68}, r.range(0.8, 1.05)), .bow = r.range(-0.2, 0.2)}});
  s.put(card, 1.6);
}
void rice(Sprig& s, Card& card) {
  blades(s, {.many = 28, .wide = 0.022, .lean = 0.55, .bend = 0.5, .foot = 0.12, .least = 0.75});
  for (const End& e : blades(s, {.many = 8, .wide = 0.01, .lean = 0.4, .bend = 0.75, .foot = 0.08, .least = 0.86, .tone = {0.7, 0.7, 0.5}, .tip = {0.95, 0.92, 0.7}})) for (int w = 0; w < 4; w++) ear(s, e.x, e.y, turnTo(e.turn, -Q, 0.35 + w * 0.17), 0.19 - w * 0.02, 1.2 + e.z, {.grain = 0.024, .beard = 0, .tone = {1, 0.94, 0.74}});
  s.put(card, 1.5);
}
void maize(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf leaf{.wide = 0.13, .belly = 0.35, .tip = 1.2, .foot = 0.4, .along = 4, .fold = 0.6}, husk{.wide = 0.3, .belly = 0.4, .tip = 0.8, .foot = 0.4, .along = 4};
  int side = 1;
  P3 top{0, 0, Q};
  s.line({walk({0, 0, Q, 0.92, r.range(-0.05, 0.05), 0.02}, r, s.by(11, 9, 7) + 1, [&](double x, double y, double a, double t) {
    side = -side, top = {x, y, a};
    if (t < 0.99) s.leaf({leaf, x, y, a + side * lerp(1, 0.5, t), 0.56 * lerp(1, 0.66, t) * r.range(0.9, 1.08), 1 + r() * 0.6, {.tone = hue(r, 0.8, 1), .bow = -side * 0.2}});
  }), 0.032, 0.014, 0.9, {0.78, 0.84, 0.58}, Tone{0.92, 0.95, 0.7}});
  for (int q = 0; q < 7; q++) ear(s, top[0], top[1], top[2] + (q - 3) * 0.24, 0.2, 2, {.grain = 0.018, .beard = 0, .tone = STRAW});
  for (int w = 1; w >= (s.manner.flat ? 1 : -1); w -= 2) s.leaf({husk, w * 0.012, 0.36 + w * 0.07, Q - w * 0.36, 0.27, 2.2, {.tone = {0.95, 0.96, 0.66}}}), bunch(s, w * 0.1, 0.6 + w * 0.07, Q - w * 0.36, 2.3, {.many = 8, .long_ = 0.07, .wide = 0.006, .fan = 0.5, .tone = {0.8, 0.46, 0.26}});
  s.put(card, 1.5);
}
void papyrus(Sprig& s, Card& card) {
  Rng& r = s.r;
  const int n = toInt(round(46 * s.few + 6));
  for (const End& e : blades(s, {.many = s.by(6, 5, 4) / s.few, .wide = 0.018, .lean = 0.42, .bend = 0.25, .foot = 0.07, .least = 0.72, .tone = {0.7, 0.78, 0.5}, .tip = {0.9, 0.96, 0.7}})) {
    // a mop of threads
    for (int q = 0; q < n; q++) {
      const double a = e.turn + ((q + 0.5) / n - 0.5) * 4.6, l = 0.2 * r.range(0.75, 1.1), k = r.range(0.76, 1), dx = COS(a) * l, dy = SIN(a) * l;
      s.line({{e.x, e.y, e.x + dx * 0.55, e.y + dy * 0.55 + 0.012, e.x + dx, e.y + dy - 0.02}, 0.0072 * sqrt(s.big) / s.thick * 1.2, 0.004 / s.thick, 1 + e.z + r() * 0.1, times({0.86, 0.92, 0.7}, k), times(WHITE, k), true});
    }
  }
  s.put(card, 1.3);
}
void cottongrass(Sprig& s, Card& card) {
  Rng& r = s.r;
  const List<End> tips = blades(s, {.many = 8, .wide = 0.0115, .lean = 0.4, .bend = 0.4, .foot = 0.12, .least = 0.75, .tone = times(GREEN, 0.9), .tip = GREEN});
  blades(s, {.many = 13, .wide = 0.012, .lean = 0.8, .bend = 0.8, .foot = 0.12, .least = 0.4, .tone = times(GREEN, 0.8), .tip = times(GREEN, 1.1)});
  for (const End& e : tips) {
    const double q = 0.085 * sqrt(s.big), way = turnTo(e.turn, -Q, 0.35);
    if (s.drawn) for (int w = 0; w < 7; w++) s.leaf({LEAF.small, e.x, e.y, way + (((w * 5) % 7) - 3) * 0.42, q * (1.5 - abs(((w * 5) % 7) - 3) * 0.12), 1.5 + e.z + w * 0.01, {.tone = times(WHITE, r.range(0.9, 1)), .petal = true}});
    else {
      s.ball({e.x + COS(way) * q * 0.25, e.y + SIN(way) * q * 0.25, q * 0.6, 1.5 + e.z, {0.96, 0.96, 0.94}, 0.85, way});
      for (int w = 0, n = toInt(round(70 * s.few)); w < n; w++) {
        // threads that hang out of it, longest downwards
        const double a = r() * TAU, down = 0.5 - 0.5 * SIN(a), l = q * lerp(0.7, 1.5, down) * r.range(0.8, 1.1), dx = COS(a) * l * 0.8, dy = SIN(a) * l * 0.8;
        s.line({{e.x + dx * 0.15, e.y + dy * 0.15, e.x + dx * 0.7, e.y + dy * 0.6, e.x + dx, e.y + dy - l * 0.18}, 0.012 / s.thick, 0.003 / s.thick, 1.6 + e.z + r() * 0.1, times(WHITE, r.range(0.86, 0.98)), WHITE, true});
      }
    }
  }
  s.put(card, 1.6);
}
void kelp(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf leaf{.wide = 0.23, .belly = 0.4, .tip = 0.85, .foot = 0.5, .teeth = {7, 0.13}, .along = 3, .fold = 0.2};
  const int stems = s.manner.real ? 3 : 2;
  for (int q = 0; q < stems; q++) {
    const double f = (double(q) / (stems - 1) - 0.5) * 2, z = 1 + r();
    int side = 1;
    s.line({walk({f * 0.008, 0, Q - f * 0.24, lerp(1, 0.86, abs(f)), f * 0.22, 0.07}, r, toInt(round(15 * sqrt(s.few))), [&](double x, double y, double a, double t) {
      side = -side;
      if (t < 0.1) return;
      const double l = 0.29 * lerp(1, 0.62, t) * sqrt(s.big) * r.range(0.88, 1.08), w = turnTo(a + side * 0.85, Q, 0.2);
      s.ball({x + COS(w) * 0.024, y + SIN(w) * 0.024, 0.0165, z + 0.12, {0.98, 0.93, 0.78}, 1.35, w}), s.leaf({leaf, x + COS(w) * 0.03, y + SIN(w) * 0.03, w, l, z + r() * 0.1, {.tone = hue(r, 0.8, 1), .bow = side * 0.13}});
    }), 0.017, 0.01, z - 0.1, {0.74, 0.7, 0.5}});
  }
  s.put(card, 1.5);
}
void seagrass(Sprig& s, Card& card) {
  Rng& r = s.r;
  const int many = max(6, toInt(round(24 * s.few)));
  for (int q = 0; q < many; q++) {
    const double f = ((q + 0.5) / many - 0.5) * 2, k = r.range(0.76, 1), w = 0.024 * sqrt(s.big) / s.thick * 1.2;
    s.line({walk({f * 0.2, 0, Q - f * 0.26 + r.range(-0.1, 0.1), lerp(1, 0.7, r()), r.range(-0.5, 0.8), 0.13}, r, 12), w * 1.15, 0, r(), times({0.62, 0.66, 0.52}, k), times(WHITE, k), false, As::blade});
  }
  s.put(card, 1.7);
}

void daisy(Sprig& s, Card& card) {
  posy(s, {.heads = 5, .lean = 0.55, .from = 0.55, .leaf = but(LEAF.small, [](Leaf& l) { l.wide = 0.36, l.teeth = {5, 0.2}; }), .leaves = 13, .leafSize = 0.2, .up = 0.3, .head = [&](double x, double y, double, double z, double k) { head(s, x, y, 0.15 * k * sqrt(s.big), z, {.petals = 17, .leaf = LEAF.ray, .eye = 0.34, .tilt = s.r.range(0.7, 0.95)}); }}), s.put(card);
}
void poppy(Sprig& s, Card& card) {
  const Leaf petal = but(LEAF.petal, [](Leaf& l) { l.wide = 1.18, l.belly = 0.66, l.tip = 0.36; });
  posy(s, {.heads = 3, .lean = 0.42, .from = 0.6, .leaf = {.wide = 0.46, .belly = 0.45, .tip = 1, .foot = 0.8, .lobes = {4, 0.62}, .veins = 4, .steep = 0.7}, .leaves = 9, .leafSize = 0.32, .up = 0.35, .stalk = 0.011, .head = [&](double x, double y, double, double z, double k) {
    const double q = 0.19 * k * sqrt(s.big) * 0.92;
    for (const auto& [a, l, e] : {P3{Q + 0.75, 0.95, 0}, P3{Q - 0.75, 0.95, 0}, P3{Q + 1.95, 0.9, 1}, P3{Q - 1.95, 0.9, 1}, P3{-Q, 0.78, 2}}) s.leaf({petal, x, y - q * 0.1, a, q * l, z + e * 0.02, {.tone = times(WHITE, e != 0 ? 1 : 0.86), .petal = true}});
    s.ball({x, y + q * 0.04, q * 0.24, z + 0.06, {0.2, 0.18, 0.2}, 0.8, 0, 0.6}), s.ball({x, y + q * 0.07, q * 0.11, z + 0.07, {0.5, 0.62, 0.36}, 0.8});
  }}), s.put(card);
}
void buttercup(Sprig& s, Card& card) {
  posy(s, {.heads = 5, .lean = 0.6, .from = 0.5, .leaf = {.wide = 0.7, .belly = 0.6, .tip = 0.7, .foot = 0.8, .lobes = {2, 0.6}, .veins = 3}, .leaves = 11, .leafSize = 0.23, .up = 0.4, .stalk = 0.009, .head = [&](double x, double y, double, double z, double k) { head(s, x, y, 0.115 * k * sqrt(s.big), z, {.petals = 5, .leaf = wider(LEAF.petal, 1.1, 0.38), .eye = 0.27, .eyeTone = {0.92, 0.72, 0.2}, .tilt = s.r.range(0.65, 0.95)}); }}), s.put(card);
}
void bluebell(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf bell{.wide = 0.52, .belly = 0.4, .tip = 0.38, .foot = 0.4, .along = 3, .fold = 0.1};
  for (int q = 0, n = toInt(round(13 * sqrt(s.few))); q < n; q++) s.leaf({LEAF.strap, 0, 0, Q - ((q + 0.5) / n - 0.5) * 1.7, r.range(0.55, 0.85), r() * 0.5, {.tone = times(GREEN, r.range(0.8, 1.1)), .bow = ((q + 0.5) / n - 0.5) * 0.4}});
  for (const double f : s.drawn ? List<double>{-0.35, 0.5} : List<double>{-0.6, 0.05, 0.7}) {
    int side = 1;
    const int hang = f < 0 ? -1 : 1;
    const double z = 1 + r() * 0.5;
    s.line({walk({0, 0, Q - f * 0.16, 1.1 - abs(f) * 0.16, -hang * 1.05, 0}, r, 14, [&](double x, double y, double a, double t) {
      if (t < 0.5) return;
      side = -side;
      const double w = turnTo(a - hang * (side > 0 ? 0.9 : 1.7), -Q, 0.55), l = 0.185 * lerp(1.05, 0.62, (t - 0.5) * 2) * sqrt(s.big) * 0.95, bx = x + COS(w) * 0.03, by = y + SIN(w) * 0.03;
      s.line({{x, y, bx, by}, 0.006, 0.006, z, GREEN, {}, true}), s.leaf({bell, bx, by, w, l * 0.86, z + 0.1 + t * 0.1, {.tone = times({0.97, 0.97, 1}, r.range(0.84, 1)), .petal = true}});
      for (const int e : {-1, 1}) s.leaf({LEAF.sepal, bx + COS(w) * l * 0.72, by + SIN(w) * l * 0.72, w + e * 0.95, l * 0.36, z + 0.1 + t * 0.1, {.petal = true}});
    }), 0.013, 0.008, z - 0.2, GREEN});
  }
  s.put(card);
}
void foxglove(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf leaf{.wide = 0.42, .belly = 0.45, .tip = 0.9, .foot = 0.7, .veins = 6, .steep = 0.6}, bell{.wide = 0.62, .belly = 0.74, .tip = 0.3, .foot = 0.62, .along = 3, .fold = 0.1};
  for (int q = 0; q < 9; q++) s.leaf({leaf, 0, r() * 0.1, Q - ((q + 0.5) / 9 - 0.5) * 2.7, r.range(0.26, 0.36), r() * 0.5, {.tone = times(GREEN, r.range(0.8, 1.1))}});
  s.line({{0, 0, 0, 0.3}, 0.02, 0.016, 0.4, GREEN}), s.line({{0, 0.28, 0, 1}, 0.015, 0.005, 0.5, GREEN});
  // bells that hang to one side and the other, the lowest open and the highest still shut
  for (int q = 0, n = s.by(17, 14, 9); q < n; q++) {
    const int side = q % 3 == 2 ? 0 : q % 3 ? 1 : -1;
    const double t = double(q) / n, y = 0.36 + t * 0.62, l = lerp(0.19, 0.05, pow(t, 1.3)) * (s.manner.real ? 1 : 1.25), a = -Q + side * lerp(1, 0.72, t) + r.range(-0.1, 0.1), z = 1 + t, g = r.range(0.9, 1), ex = COS(a) * l, ey = SIN(a) * l;
    s.leaf({bell, side * 0.012, y, a, l, z, {.tone = t > 0.74 ? between(times(WHITE, g), YOUNG, 0.45) : times(WHITE, g), .petal = true}});
    if (t < 0.7) s.ball({side * 0.012 + ex * 0.9, y + ey * 0.9, l * 0.25, z + 0.01, {0.94, 0.9, 0.92}, 0.62, a + Q}), s.ball({side * 0.012 + ex * 0.9, y + ey * 0.9, l * 0.175, z + 0.02, {0.62, 0.46, 0.54}, 0.6, a + Q});
    s.leaf({LEAF.sepal, side * 0.006, y, a, l * 0.3, z + 0.03, {.tone = times(GREEN, 1.05)}});
  }
  s.put(card, 1.7);
}
void clover(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf leaf{.wide = 0.88, .belly = 0.6, .tip = 0.42, .foot = 0.8, .veins = 5, .steep = 0.6};
  for (int q = 0, low = s.manner.real ? 11 : 7; q < low; q++) {
    const double f = ((q + 0.5) / low - 0.5) * 2, a = Q - f * 1.05, l = r.range(0.32, 0.6), x = COS(a) * l, y = SIN(a) * l, z = r() * 0.5;
    const int seed = r.int_(0, 1e9);
    s.line({{0, 0, x, y}, 0.007, 0.006, z, GREEN});
    for (int w = 0; w < 3; w++) s.leaf({leaf, x, y, a + (w - 1) * 1.75, 0.13 * sqrt(s.big), z + 0.1 + w * 1e-4, {.tone = times({0.52, 0.7, 0.38}, r.range(0.85, 1.1)), .seed = seed + w}});
  }
  posy(s, {.heads = 4, .lean = 0.55, .from = 0.62, .stalk = 0.009, .head = [&](double x, double y, double t, double z, double k) {
    const double q = 0.085 * k * sqrt(s.big);
    for (int w = 0, n = s.manner.real ? 40 : 18; w < n; w++) {
      const double f = double(w) / n, a = t + (w % 2 ? 1 : -1) * (1 - f) * 2.1 + r.range(-0.1, 0.1), e = q * lerp(1, 0.75, f);
      s.leaf({LEAF.sepal, x, y, a, e * 1.15, z + f * 0.1, {.tone = between({0.94, 0.8, 0.82}, WHITE, f), .petal = true}});
    }
  }}), s.put(card);
}
void fireweed(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf petal = wider(LEAF.petal, 0.92);
  int side = 1;
  s.line({walk({0, 0, Q, 0.55, 0, 0.01}, r, toInt(round(17 * sqrt(s.few))), [&](double x, double y, double a, double t) { side = -side, s.leaf({LEAF.willow, x, y, a + side * r.range(0.9, 1.2), 0.3 * lerp(1, 0.75, t) * sqrt(s.big), r(), {.tone = times(GREEN, r.range(0.85, 1.12))}}); }), 0.017, 0.012, 0.6, {0.7, 0.44, 0.36}});
  s.line({{0, 0.54, 0, 1.08}, 0.012, 0.005, 0.6, {0.7, 0.44, 0.36}});
  // open flowers of four petals below, buds that hang above them
  for (int q = 0, n = s.by(26, 18, 12); q < n; q++) {
    const int way = q % 3 == 2 ? 0 : q % 3 ? 1 : -1;
    const double t = double(q) / n, y = 0.56 + t * 0.5;
    const bool open_ = t < 0.62;
    const double l = open_ ? lerp(0.13, 0.085, t) : lerp(0.075, 0.03, (t - 0.62) / 0.38), a = way ? Q - way * lerp(1.35, 0.9, t) : Q, x = way ? COS(a) * l : r.range(-0.02, 0.02), hy = y + (way ? SIN(a) * l * 0.7 : -0.01);
    s.line({{0, y - 0.02, x, hy}, 0.0065, 0.005, 0.7, {0.78, 0.5, 0.5}, {}, true});
    if (open_) {
      const double z = 1 + r();
      head(s, x, hy, lerp(0.078, 0.055, t) * sqrt(s.big), z, {.petals = 4, .leaf = petal, .eye = 0.16, .eyeTone = {0.9, 0.86, 0.8}, .tilt = r.range(0.75, 1)});
    } else s.leaf({LEAF.sepal, x, hy, way ? turnTo(a, -Q, 0.35) : Q, l * 1.1 * sqrt(s.big), 1.4, {.tone = {0.92, 0.8, 0.84}, .petal = true}});
  }
  s.put(card, 1.5);
}
void edelweiss(Sprig& s, Card& card) {
  posy(s, {.heads = 3, .lean = 0.55, .from = 0.6, .leaf = LEAF.olive, .leaves = 15, .leafSize = 0.28, .up = 0.35, .leafTone = {0.72, 0.8, 0.66}, .stalk = 0.013, .head = [&](double x, double y, double, double z, double k) {
    const double q = 0.2 * k * sqrt(s.big) * 0.92, tilt = s.r.range(0.7, 0.95);
    head(s, x, y, q, z, {.petals = 9, .leaf = wider(LEAF.sepal, 0.36, 0.8), .eye = 0, .tilt = tilt, .rows = 2});
    for (int w = 0; w < 7; w++) s.ball({x + (w ? COS((w / 6.0) * TAU) * q * 0.19 : 0), y + (w ? SIN((w / 6.0) * TAU) * q * 0.19 * tilt : 0), q * 0.105, z + 0.1, {0.98, 0.84, 0.42}, 1, 0, 0.5});
  }}), s.put(card);
}
void yarrow(Sprig& s, Card& card) {
  Rng& r = s.r;
  posy(s, {.heads = 3, .lean = 0.34, .from = 0.7, .leaf = LEAF.fernleaf, .leaves = 9, .leafSize = 0.34, .up = 0.55, .stalk = 0.013, .head = [&](double x, double y, double, double z, double k) {
    // a flat plate of small heads, each on its own ray
    const int n = s.by(34, 22, 13);
    const double w = 0.2 * k;
    for (int q = 0; q < n; q++) {
      const double f = (double(q) / (n - 1) - 0.5) * 2, hx = x + f * w + r.range(-0.012, 0.012), hy = y + 0.07 - f * f * 0.035 + r.range(-0.022, 0.022);
      if (q % 3 == 0) s.line({{x, y - 0.05, hx, hy}, 0.006, 0.005, z - 0.1, GREEN, {}, true});
      head(s, hx, hy, 0.034 * sqrt(s.big) * (s.manner.real ? 1 : 1.15), z + r() * 0.2, {.petals = 5, .leaf = LEAF.petal, .eye = 0.36, .eyeTone = {0.96, 0.88, 0.6}, .tilt = 0.7});
    }
  }}), s.put(card);
}
void lupin(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf finger = wider(LEAF.olive, 0.26);
  for (int q = 0, low = s.manner.real ? 6 : 4; q < low; q++) {
    const double f = ((q + 0.5) / low - 0.5) * 2, a = Q - f * 1.15, l = r.range(0.25, 0.4), x = COS(a) * l, y = SIN(a) * l;
    s.line({{0, 0, x, y}, 0.009, 0.008, 0.2, GREEN});
    for (int w = 0; w < 9; w++) s.leaf({finger, x, y, (w / 9.0) * TAU + f, 0.16 * sqrt(s.big), 0.3 + r() * 0.3, {.tone = times(GREEN, r.range(0.85, 1.12))}});
  }
  for (const auto& [x, a, l] : s.drawn ? List<P3>{{0, Q + 0.12, 0.72}, {0.05, Q - 0.34, 0.5}} : List<P3>{{0.01, Q, 0.7}, {-0.06, Q + 0.3, 0.5}, {0.07, Q - 0.32, 0.54}}) s.line({{0, 0, x * 2, 0.32}, 0.013, 0.012, 0.6, GREEN}), spike(s, x * 2, 0.3, a, l, 1 + x * x, {.rows = 17, .size = 0.085, .leaf = wider(LEAF.petal, 0.95, 0.4)});
  s.put(card, 1.4);
}
void sunflower(Sprig& s, Card& card) {
  Rng& r = s.r;
  const Leaf leaf = wider(LEAF.poplar, 0.82);
  int side = 1;
  s.line({walk({0, 0, Q, 0.76, 0.06, 0.01}, r, s.manner.real ? 7 : 5, [&](double x, double y, double a, double t) {
    side = -side;
    if (t < 0.86) s.leaf({leaf, x + side * 0.05, y, a + side * 1.02, 0.31 * lerp(1.05, 0.8, t), 1 + r() * 0.3, {.tone = times(GREEN, r.range(0.9, 1.15))}}), s.line({{x, y, x + side * 0.055, y + 0.004}, 0.01, 0.01, 0.9, GREEN});
  }), 0.026, 0.02, 0.8, times(GREEN, 1.05)});
  head(s, 0, 0.8, 0.27, 2, {.petals = 19, .leaf = wider(LEAF.sepal, 0.33), .eye = 0.47, .eyeTone = {0.4, 0.26, 0.14}, .tilt = 0.95, .rows = 2}), s.put(card, 1.25);
}
void desertbloom(Sprig& s, Card& card) {
  posy(s, {.heads = 6, .lean = 0.85, .from = 0.45, .leaf = LEAF.olive, .leaves = 16, .leafSize = 0.24, .up = 0.35, .leafTone = {0.62, 0.72, 0.5}, .stalk = 0.009, .head = [&](double x, double y, double, double z, double k) { head(s, x, y, 0.15 * k * sqrt(s.big), z, {.petals = 7, .leaf = wider(LEAF.petal, 0.62, 0.6), .eye = 0.23, .eyeTone = {0.98, 0.72, 0.24}, .tilt = s.r.range(0.65, 0.95)}); }}), s.put(card);
}
// (seen from above, and round its own middle: a pad lies flat on the water)
void lilypad(Sprig& s, Card& card) {
  const Manner& manner = s.manner;
  const double turn = -Q + 0.2, seed = s.r.range(0, 6);
  const int veins = manner.flat ? 0 : manner.real ? 19 : 11;
  card.shape(0, 0, 1, 1, [&](double x, double y, Card::Spot& put) {
    const double u = x - 0.5, v = y - 0.5, d = sqrt(u * u + v * v), a = atan2(v, u), edge = 0.485 + 0.006 * SIN(a * 5 + seed), off = abs((mod((a - turn) / TAU + 1.5, 1) - 0.5) * TAU), notch = d * SIN(min(off, Q)) - 0.012 - 0.05 * d;
    const double f = ((a - turn) / TAU + 1) * veins, c = min(f - floor(f), 1 - f + floor(f)), vein = veins ? clamp(1.1 - (c * d * 26) / 1.5 * (24.0 / veins)) * smooth(0.47, 0.3, d) : 0, rim = smooth(0.455, 0.475, d), k = 0.88 + 0.08 * SIN(a * 2 + 1) + 0.05 * d;
    put.tone = manner.ink ? (vein > 0.55 ? INK : Tone{k + 0.06, k + 0.06, k + 0.02}) : between({k, k, k * 0.94}, {0.99, 0.94, 0.78}, max(vein * 0.55, rim * 0.6)), put.nx = u * 0.5 * rim, put.ny = v * 0.5 * rim;
    return min(edge - d, off < Q ? notch : 1);
  });
}
void petal(Sprig& s, Card& card) {
  const Manner& manner = s.manner;
  card.shape(0, 0, 1, 1, [&](double x, double y, Card::Spot& put) {
    const double u = x - 0.5, t = y / 0.985, w = 0.47 * pow(clamp(1 - sq((t - 0.64) / (t > 0.64 ? 0.36 : 0.66))), t > 0.64 ? 0.5 : 0.68) + 0.018, f = (u / max(w, 0.02)) * 6.5, c = abs(f - round(f)), vein = manner.real ? clamp(1 - c * 7) * smooth(1, 0.35, t) * 0.09 : 0, dent = 0.02 * smooth(0.1, 0, abs(u)) * smooth(0.8, 1, t), k = (manner.flat ? 1 : 0.9 + 0.1 * smooth(0, 0.5, t)) - vein - (manner.painted ? 0.05 * abs(mod(floor(f), 2)) : 0), low = smooth(0.24, 0.02, t);
    put.tone = {k, k * (1 - 0.06 * low), k * (1 - 0.35 * low)}, put.nx = clamp(u * 1.1, -0.6, 0.6), put.ny = (t - 0.4) * 0.5;
    return min((w - abs(u)) * 0.85, 0.985 - y - dent);
  });
}

// ---- of no world of ours: one kin, that grows in spirals and hangs out skins
void glowbud(Sprig& s, Card& card) {
  Rng& r = s.r;
  for (int q = 0, many = s.manner.real ? 7 : 5; q < many; q++) {
    const double f = ((q + 0.5) / many - 0.5) * 2, long_ = lerp(0.95, 0.45, abs(f) * 0.7 + r() * 0.3), z = 1 + r() * 0.8, size = 0.085 * sqrt(s.big) * lerp(1.1, 0.75, abs(f)) * r.range(0.85, 1.15);
    P3 e{0, 0, Q};
    s.line({walk({f * 0.05, 0, Q - f * 0.75, long_, f * 0.9, 0.02}, r, 9, [&](double x, double y, double a) { e = {x, y, a}; }), 0.017, 0.009, z - 0.5, {0.42, 0.36, 0.5}, Tone{0.66, 0.6, 0.72}});
    const double way = turnTo(e[2], -Q, 0.15), cx = e[0] + COS(way) * size * 0.7, cy = e[1] + SIN(way) * size * 0.7;
    s.ball({cx, cy, size, z, {0.8, 0.84, 0.86}, 1.25, way}), s.ball({cx, cy, size * 0.66, z + 0.01, {0.93, 0.96, 0.95}, 1.3, way}), s.ball({cx + size * 0.05, cy + size * 0.1, size * 0.36, z + 0.02, WHITE, 1.3, way});
    // the husk it broke out of
    for (const int w : {-1, 0, 1}) s.leaf({LEAF.sepal, e[0], e[1], way + w * 0.72, size * 1.5, z + 0.05 + (w ? 0 : 0.01), {.tone = times({0.5, 0.44, 0.58}, r.range(0.85, 1.1)), .bow = -w * 0.16}});
  }
  s.put(card);
}
void coil(Sprig& s, Card& card) {
  // a frond still rolled up, with its leaflets on the outer side
  Rng& r = s.r;
  const auto frond = [&](double a, double long_, int dir, double z) {
    const int n = toInt(round(46 * (s.manner.real ? 1 : 0.62)));
    double x = 0, y = 0, turn = a;
    Path p{x, y};
    for (int q = 0; q < n; q++) {
      const double t = double(q) / n, step = (long_ / n) * lerp(1.5, 0.4, t);
      turn += dir * (t < 0.45 ? 0.35 / n : lerp(4, 26, (t - 0.45) / 0.55) / n), x += COS(turn) * step, y += SIN(turn) * step, p.push_back(x), p.push_back(y);
      if (t > 0.1) s.leaf({LEAF.pinna, x, y, turn - dir * 1.25, 0.11 * lerp(1, 0.32, t) * long_ * sqrt(s.big), z + t * 0.1, {.tone = hue(r, 0.8, 1)}});
      if (t > 0.1 && t < 0.6) s.leaf({LEAF.pinna, x, y, turn + dir * 1.25, 0.085 * lerp(1, 0.4, t) * long_ * sqrt(s.big), z + t * 0.1, {.tone = hue(r, 0.74, 0.9)}});
    }
    s.line({p, 0.034 * long_, 0.012 * long_, z + 0.2, {0.7, 0.72, 0.62}, Tone{0.96, 0.98, 0.9}});
  };
  frond(Q + 0.12, 1.15, -1, 1.5), frond(Q + 0.55, 0.8, 1, 1), frond(Q - 0.62, 0.72, -1, 0.8), s.put(card);
}
void veil(Sprig& s, Card& card) {
  // a skin hung between ribs, thin, and holed at its hem
  const Manner& manner = s.manner;
  Rng& r = s.r;
  const int ribs = manner.real ? 7 : 5;
  const double seed = r.range(0, 6);
  List<P3> holes;
  for (int q = 0; q < (manner.real ? 46 : 20); q++) holes.push_back(P3{r.range(-0.96, 0.96), 0.24 + 0.62 * r(), r.range(0.4, 1)});
  card.shape(0, 0, 1, 1, [&](double x, double y, Card::Spot& put) {
    const double u = x - 0.5, d = sqrt(u * u + y * y * 0.98), a = u / max(d, 1e-6), f = (a / 0.48) * (ribs / 2.0) + 0.5, c = abs(f - round(f)), scallop = 0.045 * (1 - (2 * c) * (2 * c)), rim = 0.965 - scallop - 0.02 * SIN(a * 7 + seed), wide = 0.46 * smooth(0, 0.4, d) + 0.035, rib = clamp(1.15 - (c * d * 2.4) / ribs / 0.0095 * (0.55 + d)) * (0.5 + 0.5 * smooth(1, 0.4, d));
    const double ring = d * 13 + SIN(a * 5) * 0.8, e = abs(ring - round(ring)), net = manner.real ? clamp(1 - e * 9) * smooth(0.3, 0.6, d) * 0.4 : 0, k = 0.74 + 0.16 * d + 0.08 * COS(f * TAU);
    double hole = 1;
    for (const auto& [hu, hd, hr] : holes) {
      const double q = hd * 0.9, dx = u - hu * wide * q, dy = y - sqrt(max(0, 1 - sq(hu * wide))) * q, l = sqrt(dx * dx + dy * dy * 0.55) - 0.024 * hr * (0.3 + hd);
      if (l < hole) hole = l;
    }
    const double line = max(rib, net, clamp(1 - abs(hole - 0.006) / 0.006) * 0.6, clamp(1 - (rim - d) / 0.018) * 0.8);
    put.tone = manner.ink ? (rib > 0.6 ? INK : Tone{k + 0.14, k + 0.14, k + 0.16}) : between({k * 0.92, k * 0.95, k}, WHITE, line), put.nx = clamp(a * 0.6 + SIN(f * TAU) * 0.28, -0.7, 0.7), put.ny = 0.1;
    return min(rim - d, (wide - abs(a)) * d * 0.9, hole);
  });
  card.ribbon({0.5, 0, 0.5, 0.13}, [](double t) { return lerp(0.04, 0.024, t); }, [](double) { return Tone{0.72, 0.68, 0.76}; });
}
void chitin(Sprig& s, Card& card) {
  // a blade built of plates, each out of the one below
  Rng& r = s.r;
  const Leaf wing{.wide = 0.62, .belly = 0.4, .tip = 0.8, .foot = 0.45, .along = 6, .fold = 0.6}, plate{.wide = 0.9, .belly = 0.45, .tip = 0.8, .foot = 0.4, .along = 5, .fold = 0.5};
  s.line({walk({0, 0, Q + 0.06, 0.92, -0.12, 0}, r, s.by(11, 9, 6), [&](double x, double y, double a, double t) {
    const double w = 0.4 * sqrt(clamp(1.08 - t)) * (0.55 + 0.55 * smooth(0, 0.3, t)), z = 2 - t, g = 0.78 + 0.2 * t;
    for (const int side : {1, -1}) s.leaf({wing, x - COS(a) * 0.05, y - SIN(a) * 0.05, a - side * lerp(1, 0.55, t), w, z, {.tone = times({0.96, 0.95, 1}, g * r.range(0.93, 1.04)), .bow = side * 0.16}});
    s.leaf({plate, x - COS(a) * 0.06, y - SIN(a) * 0.06, a, w * 0.62, z + 0.03, {.tone = times({1, 0.98, 1}, g)}});
  }), 0.05, 0.02, 0.5, {0.6, 0.55, 0.66}}), s.put(card, 1.4);
}

const Named<Maker>& MAKERS() {
  static const Named<Maker> all{
    {"oak", of({.leaf = LEAF.oak, .size = 0.115, .every = 0.05, .sides = 7, .deep = 2, .tuft = 4, .open = 0.8, .stalk = 0.05, .crook = 0.2})},
    {"beech", of({.leaf = LEAF.beech, .size = 0.092, .every = 0.034, .sides = 8, .deep = 2, .open = 0.8, .crook = 0.14})},
    {"birch", of({.leaf = LEAF.birch, .size = 0.108, .every = 0.046, .sides = 8, .deep = 2, .open = 0.66, .stalk = 0.35, .hang = 0.3})},
    {"maple", of({.leaf = LEAF.lobe, .size = 0.115, .every = 0.1, .sides = 6, .deep = 2, .pairs = true, .open = 0.8, .out = 1, .stalk = 0.5, .each = [](Sprig& s, double x, double y, double t, double l, double z, double open) { hand(s, x, y, t, l, z, LEAF.lobe, MAPLE(), inDepth(hue(s.r), z - 1, s.manner, open)); }})},
    {"ash", of({.leaf = LEAF.leaflet, .size = 0.27, .every = 0.105, .sides = 4, .deep = 2, .pairs = true, .open = 0.75, .out = 0.85, .stalk = 0.04, .each = [](Sprig& s, double x, double y, double t, double l, double z, double open) { pinnate(s, x, y, t, l, z, {.pairs = 5, .leaf = LEAF.leaflet, .size = 0.36, .out = 1.05, .tone = inDepth(hue(s.r), z - 1, s.manner, open)}); }})},
    {"willow", of({.leaf = wider(LEAF.willow, 0.2), .size = 0.16, .every = 0.034, .sides = 11, .open = 0.42, .out = 0.4, .stalk = 0.05}, 1.9)},
    {"poplar", of({.leaf = LEAF.poplar, .size = 0.08, .every = 0.036, .sides = 8, .deep = 2, .open = 0.55, .out = 1, .stalk = 0.42})},
    {"olive", of({.leaf = LEAF.olive, .size = 0.13, .every = 0.037, .sides = 6, .deep = 2, .pairs = true, .open = 0.6, .out = 0.8, .stalk = 0.05, .tone = [](Rng& r) { return r() < 0.32 ? Tone{1, 1.03, 1.04} : Tone{0.82, 0.85, 0.8}; }})},
    {"holly", of({.leaf = LEAF.holly, .size = 0.26, .every = 0.095, .sides = 5, .open = 0.8, .out = 1, .stalk = 0.08})},
    {"hazel", of({.leaf = LEAF.hazel, .size = 0.12, .every = 0.054, .sides = 7, .deep = 2, .open = 0.8, .out = 1, .stalk = 0.12, .crook = 0.16})},
    {"round", of({.leaf = LEAF.round, .size = 0.095, .every = 0.042, .sides = 7, .deep = 2, .open = 0.75, .out = 1, .stalk = 0.25})},
    {"small", of({.leaf = LEAF.small, .size = 0.125, .every = 0.048, .sides = 9, .open = 0.8, .out = 0.95, .stalk = 0.08, .crook = 0.14})},
    {"acacia", of({.leaf = LEAF.pinna, .size = 0.19, .every = 0.066, .sides = 6, .deep = 2, .open = 0.75, .out = 1, .stalk = 0.04, .crook = 0.22, .each = [](Sprig& s, double x, double y, double t, double l, double z, double open) { pinnate(s, x, y, t, l, z, {.pairs = 9, .leaf = LEAF.pinna, .size = 0.26, .out = 1.25, .from = 0.1, .tone = inDepth(hue(s.r), z - 1, s.manner, open), .thick = 0.022}); }})},
    {"fig", of({.leaf = LEAF.fig, .size = 0.165, .every = 0.085, .sides = 5, .deep = 2, .tuft = 3, .open = 0.8, .out = 1, .stalk = 0.18})},
    {"jungle", of({.leaf = LEAF.jungle, .size = 0.2, .every = 0.075, .sides = 5, .deep = 2, .tuft = 4, .open = 0.75, .out = 0.95, .stalk = 0.08})},
    {"eucalyptus", of({.leaf = LEAF.gum, .size = 0.155, .every = 0.035, .sides = 7, .deep = 2, .open = 0.75, .out = 0.8, .stalk = 0.12, .hang = 0.78, .wood = {0.78, 0.6, 0.48}})},
    {"blossom", blossom},
    {"ginkgo", of({.leaf = LEAF.round, .size = 0.105, .every = 0.075, .sides = 6, .deep = 2, .tuft = 3, .open = 0.85, .out = 1, .stalk = 0.4, .each = fan})},

    {"spruce", [](Sprig& s, Card& card) { conifer(s, {.sides = 16, .open = 0.9, .reach = 0.64, .needle = {.every = 0.0105, .long_ = 0.036, .wide = 0.0076, .out = 0.8}, .taper = 0.85, .again = 3}), s.put(card); }},
    {"fir", [](Sprig& s, Card& card) { conifer(s, {.sides = 13, .open = 1.05, .reach = 0.6, .needle = {.every = 0.0102, .long_ = 0.042, .wide = 0.0082, .out = 1.15, .toward = 0.15}, .taper = 0.8, .again = 3}), s.put(card); }},
    {"yew", [](Sprig& s, Card& card) { conifer(s, {.sides = 11, .open = 0.85, .reach = 0.62, .needle = {.every = 0.0135, .long_ = 0.052, .wide = 0.0105, .out = 1.1, .toward = 0.1}, .taper = 0.7, .droop = 0.1, .again = 3}), s.put(card); }},
    {"pine", [](Sprig& s, Card& card) { bunches(s, {.sides = 9, .open = 0.85, .reach = 0.6, .along = 0.12, .one = {.many = 23, .long_ = 0.215, .wide = 0.0104, .fan = 1.75, .ragged = 0.3}, .out = 1.1}), s.put(card); }},
    {"larch", [](Sprig& s, Card& card) { bunches(s, {.sides = 10, .open = 0.9, .reach = 0.64, .along = 0.068, .one = {.many = 21, .long_ = 0.1, .wide = 0.0092, .fan = 1.35}, .out = 1.45}), s.put(card); }},
    {"cedar", [](Sprig& s, Card& card) { bunches(s, {.sides = 12, .open = 1.02, .reach = 0.62, .along = 0.058, .one = {.many = 18, .long_ = 0.082, .wide = 0.0102, .fan = 1.4}, .out = 1.4}), s.put(card); }},
    {"cypress", cypress},
    {"araucaria", araucaria},
    {"heather", heather},
    {"gorse", of({.leaf = LEAF.scale, .size = 0.115, .every = 0.037, .sides = 11, .open = 0.78, .out = 0.9, .stalk = 0.02, .crook = 0.14, .wood = {0.72, 0.74, 0.54}, .each = thorns})},
    {"broom", broom},
    {"sage", of({.leaf = {.wide = 0.34, .belly = 0.5, .tip = 0.6, .foot = 0.7, .veins = 5, .steep = 0.7}, .size = 0.2, .every = 0.07, .sides = 5, .pairs = true, .open = 0.6, .out = 0.8, .stalk = 0.08, .tone = [](Rng& r) { return times({0.98, 1, 1}, r.range(0.88, 1.02)); }})},
    {"lavender", lavender},
    {"bare", bare},

    {"palm", [](Sprig& s, Card& card) { feathered(s, {.pairs = 34, .size = 0.4, .out = 0.95, .hang = 0.16, .leaf = LEAF.frond, .thick = 0.022}), s.put(card, 1.4); }},
    {"datepalm", [](Sprig& s, Card& card) { feathered(s, {.pairs = 40, .size = 0.29, .out = 0.72, .hang = 0, .leaf = LEAF.frond, .thick = 0.03}), s.put(card, 1.7); }},
    {"cycad", [](Sprig& s, Card& card) { feathered(s, {.pairs = 32, .size = 0.27, .out = 1.15, .hang = 0, .leaf = wider(LEAF.frond, 0.12, 0.9), .thick = 0.024}), s.put(card, 1.7); }},
    {"fern", [](Sprig& s, Card& card) { feathered(s, {.pairs = 21, .size = 0.36, .out = 1.18, .hang = 0, .leaf = LEAF.fernleaf, .thick = 0.014, .low = true}), s.put(card); }},
    {"treefern", [](Sprig& s, Card& card) { feathered(s, {.pairs = 24, .size = 0.38, .out = 1.1, .hang = 0.08, .leaf = but(LEAF.fernleaf, [](Leaf& l) { l.wide = 0.24, l.lobes = {14, 0.72}, l.veins = 14; }), .thick = 0.02}), s.put(card); }},
    {"bracken", bracken},
    {"banana", banana},
    {"elephantear", elephantear},
    {"bamboo", of({.leaf = {.wide = 0.17, .belly = 0.3, .tip = 1.3, .foot = 0.45, .along = 5, .fold = 0.3}, .size = 0.42, .every = 0.12, .sides = 5, .tuft = 3, .open = 0.6, .out = 0.6, .stalk = 0.03, .hang = 0.22, .wood = {0.84, 0.86, 0.6}})},

    {"grass", [](Sprig& s, Card& card) { blades(s, {.many = 42, .wide = 0.034, .lean = 0.62, .bend = 0.75, .foot = 0.13}), s.put(card, 1.6); }},
    {"drygrass", drygrass},
    {"sedge", [](Sprig& s, Card& card) { blades(s, {.many = 52, .wide = 0.028, .lean = 0.78, .bend = 0.85, .foot = 0.08, .least = 0.75}), s.put(card, 1.6); }},
    {"reed", reed}, {"cattail", cattail}, {"wheat", wheat}, {"rice", rice}, {"maize", maize}, {"papyrus", papyrus}, {"cottongrass", cottongrass}, {"kelp", kelp}, {"seagrass", seagrass},

    {"daisy", daisy}, {"poppy", poppy}, {"buttercup", buttercup}, {"bluebell", bluebell}, {"foxglove", foxglove}, {"clover", clover}, {"fireweed", fireweed}, {"edelweiss", edelweiss}, {"yarrow", yarrow}, {"lupin", lupin}, {"sunflower", sunflower}, {"desertbloom", desertbloom}, {"lilypad", lilypad}, {"petal", petal},

    {"glowbud", glowbud}, {"coil", coil}, {"veil", veil}, {"chitin", chitin},
  };
  return all;
}
}  // namespace

LeafPicture drawLeaf(std::string_view shape, int size, const Manner& manner) {
  const auto& all = MAKERS();
  const Maker* make = all.find(shape);
  if (!make) throw Refused("no picture of a leaf called \"" + Str(shape) + "\"");
  Card card(size, manner);
  Sprig sprig(manner, stream(hash(3, shape), "sprig"));
  (*make)(sprig, card);
  // (a crowd of leaves shines less than one of them: they lie every way. The twigs are crowds: what comes after them in the list is one leaf, a blade or a flower, whose rim is its own)
  const double crowd = std::less<>()(make, all.find("bare")) ? smooth(60, 160, static_cast<double>(sprig.items.size())) : 0;
  Card::Pictures p = card.finish(shape != "lilypad" && shape != "petal", lerp(0.72, 0.87, crowd));
  return {size, std::move(p.color), std::move(p.ways), crowd * (manner.real ? 1 : manner.painted ? 0.6 : 0)};
}

}  // namespace env::surface
