// What every grower of this folder draws with: parts of a plant that grow together into one from level 1 up, colours as
// light, and the few shapes that `Sink` has not: a skin over rows of points, an egg, a bent blade, a rosette.
#pragma once
#include "../../mesh/build.h"
#include "../../rng.h"
#include "../../surface/index.h"
#include "../types.h"

namespace env::flora::low {

using mesh::ball, mesh::cross, mesh::Sink, mesh::unit;

/** A trunk of a radius as a look has it: up to `most` stouter than it is (0 to 1), and by no more than a hand, for one post stops a body in every look. */
inline double stout(double r, double most, double chunk) { return r + min(r * most, max(0.08, r * 0.2)) * chunk; }
/** The radius of that post: midway between the finest and the fattest. */
inline double postOf(double r, double most) { return stout(r, most, 0.45); }
/** The height it is as thick at as what it stands for, metres: a body is stopped by the widest of a trunk between its ankles and its head, and what spreads does so towards the ground. */
inline constexpr double MET = 0.6;
/** The turn from one leaf to the next that never comes round to the same place. */
inline constexpr double GOLD = 2.399963229728653;
inline constexpr P3 UP{0, 1, 0}, NONE{0, 0, 0};
inline P3 add(const P3& a, const P3& b, double k = 1) { return {a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k}; }
inline P3 between(const P3& a, const P3& b, double t) { return {a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t}; }
inline double dot(const P3& a, const P3& b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
inline double long_(const P3& a) { return sqrt(dot(a, a)); }
inline double apart(const P3& a, const P3& b) { return long_(add(a, b, -1)); }
/** The way out at a turn round the upright (as `rotation.y` turns +X), rising so much. */
P3 way(double turn, double rise = 0);
/** A way turned about an axis of length 1. */
P3 about(const P3& v, const P3& axis, double angle);
/** Any way square to one. */
inline P3 square(const P3& v) { return unit(abs(v[1]) < 0.94 ? cross(v, UP) : cross(v, {0, 0, 1})); }

// ---- colour ----------------------------------------------------------------------------------------------
/** An sRGB colour as light. */
P3 light(std::string_view hex);
/** A colour so far from one to another. */
Str blend(std::string_view a, std::string_view b, double t);
/** The tint that makes paint `on` look like `c`. */
P3 ratio(std::string_view c, std::string_view on);
inline P3 grey(double v) { return {v, v, v}; }
inline P3 dyed(const P3& a, double v) { return {a[0] * v, a[1] * v, a[2] * v}; }

// ---- parts -----------------------------------------------------------------------------------------------
struct PartPaint : Paint {
  /** From level 1 up, when it is one with the leaves: how much of the whole it colours, season by season. Left out, it keeps its own summer colour by its tint. */
  Opt<double> share;
};
struct Part { Str name; Sink sink; PartPaint paint; };
/** Where the picture of a twig or a frond is plain: what has no picture of its own takes its colour there when all is one paint. */
inline constexpr V2 STALK{surface::PLAIN[0], surface::PLAIN[1]};
/** What a finished plant is drawn out to. */
struct Extent {
  double height = 0;
  Opt<double> crown;
  /** Its leaves are cards, from afar as large as boughs: it is measured by what their pictures cover, at every level alike, and that reaches so much of the way to the rim of a card. */
  Opt<double> boughs;
};
class Kit {
  std::deque<Part> parts;

 public:
  const Species& s;
  const int variant;
  const Look& look;
  const int lod;
  /** Leaves are pictures on cards; else they are shapes. */
  const bool drawn;
  /** How few and thick its shapes are, 0 to 1. */
  const double chunk;
  const uint32_t seed;

  Kit(const Species& s, int variant, const Look& look, int lod) : s(s), variant(variant), look(look), lod(lod), drawn(look.leaves == "cards" || look.leaves == "clumps"), chunk(look.chunk), seed(hash(variant, s.id)) {}
  Rng dice(std::string_view what) const { return stream(seed, what); }
  /** One of three, by level. */
  template <class A, class B, class C> std::common_type_t<A, B, C> at(A near, B mid, C far) const { if (lod == 0) return near; if (lod == 1) return mid; return far; }
  /** A number for a look: `fine` where every twig is drawn, `fat` where all is chunk. */
  double by(double fine, double fat) const { return lerp(fine, fat, chunk); }
  /** Triangles so far. */
  int spent() const;
  /** A new part, which stays where it is. */
  Sink& part(const Str& name, PartPaint paint);
  /** The leaves' part: the species' colours through the year, and its picture where leaves are pictures. */
  Sink& leaves(const Opt<Str>& surface = {});
  /** The finished plant, drawn out by what little it is off the height and the reach it is said to have, so that no look or level is a different size. */
  Mesh mesh(const Extent& to);
  Mesh mesh(const Plant& p, const Opt<double>& boughs = {}) { return mesh(Extent{.height = p.height, .crown = p.crown, .boughs = boughs}); }
};

// ---- shapes ----------------------------------------------------------------------------------------------
struct Skin {
  /** A row comes round to where it began (its last point is its first again). */
  bool round = false;
  Call<V2(int row, int i)> uv;
  Call<P3(int row, int i)> tint, moves;
};
/** A skin over rows of points, as many in each: rows go up (or along), and along a row the points go anticlockwise as seen from the end the rows go to; the skin faces outward. */
void skin(Sink& out, const List<List<P3>>& rows, const Skin& o = {});
/** A round of points about a middle, in the plane square to the upright unless other ways are given; the last is the first again. */
List<P3> hoop(const P3& at, int n, Call<double(int i, double turn)> r, const P3& x = {1, 0, 0}, const P3& y = {0, 0, -1});
struct Mass {
  Call<double(const P3& w)> lump;
  Call<P3(const P3& p, const P3& n)> tint;
  Call<P3(const P3& p)> moves;
};
/** An egg: a ball cut `cuts` times, drawn out along three ways square to one another, each point put out by `lump` (1: not at all). */
void mass(Sink& out, const P3& at, const P3& x, const P3& y, const P3& z, int cuts, const Mass& o = {});
/** A button: a low cone of so many sides that looks `out`. A flower's head, a berry, a knot, seen from any distance. */
void button(Sink& out, const P3& at, const P3& face, double r, int sides, double high = 0.6, const Opt<P3>& rim = {});

/** A line that rises from a place and bends under its own weight, with the way across it at every point (level, so that a leaf along it lies flat). */
struct Arc {
  List<P3> line, side;
  /** The way out of its upper face. */
  List<P3> up;
  /** How far along it each point is, metres. */
  List<double> gone;
};
struct Bent {
  P3 at{};
  /** Its turn round the upright and how it rises from the foot, radians. */
  double turn = 0, rise = 0;
  /** How far it has turned over by its tip, radians, and how late it does so (1 evenly, 2 mostly near the tip). */
  double bend = 0, late = 1;
  double long_ = 0;
  /** How far it swings aside by its tip. */
  double veer = 0;
};
Arc arc(const Bent& b, int n);
/** A leaf along an arc: its two halves rise from the rib by `fold` (radians) or hang from it by `hang` (0 to 1 of the way down), and its picture, if it has one, runs from foot to tip. */
struct Along {
  Fn<double(double t)> wide, fold, hang;
  /** Strips to each half: 2 lets the half itself bend; 0 is one flat strip with no rib. */
  int strips = 1;
  Fn<P3(double t, double off)> tint;
  Fn<P3(double t)> moves;
  /** The stretch of the picture it takes, from foot to tip. */
  double from = 0, to = 1;
  /** The same leaf of another outline. */
  Along as(Fn<double(double t)> outline) const { Along o = *this; o.wide = std::move(outline); return o; }
};
void leafAlong(Sink& out, const Arc& a, const Along& o);
/** A leaf along an arc as a shape and not a picture: a rib with a blade to each side cut into points, as a cartoonist draws a palm's. `cut` is how deep, 0 to 1. */
void combAlong(Sink& out, const Arc& a, int teeth, const Along& o, double cut);
/** Leaves drawn in or out about an upright line until they reach just so far. */
void reach(Sink& out, const P3& mid, double to, int from = 0);
/** What a whorl of leaves is: `n` of them, from the youngest, which stands, to the oldest, which hangs. */
struct Whorl {
  V2 rise{}, bend{}, long_{};
  double late = 1;
};
struct OfWhorl {
  /** 0 the youngest, 1 the oldest. */
  double age = 0;
  /** Where it grows from is not told. */
  Bent bent;
  /** 0 to 1, its own. */
  double roll = 0;
  /** The leaf where it grows: from a place, as long as `long_` of itself, swinging aside by its own or not at all. */
  Bent from(const P3& at, double long_ = 1) const { Bent b = bent; b.at = at, b.long_ = bent.long_ * long_; return b; }
  Bent straight() const { Bent b = bent; b.veer = 0; return b; }
};
List<OfWhorl> whorl(uint32_t seed, int n, const Whorl& w);
/** A stem or a limb far off, one flat triangle: `r` to either side at its foot, and nothing at its end; as light as is said at both. */
void sliver(Sink& out, const P3& foot, const P3& end, double r, const V2& light, const P3& moved);
/** A card for a picture: its foot at `at`, along `up`, its face turned to the side `out` is on and lit as if it faced there. Darker at the foot than at the tip, as a twig is that comes out of the shade. */
void spray(Sink& out, const P3& at, const P3& up, const P3& side, double high, double wide, const P3& normal, const P3& foot, const P3& tip, const P3& still, const P3& moved, double bend = 0);

}  // namespace env::flora::low
