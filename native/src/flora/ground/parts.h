// What everything that grows low is put together from: stalks, ribbons, petals and skins, and how the parts of a plant
// become one farther off. A plant's sizes and where each of its stalks stands are drawn before any look is asked for; a look
// that draws fewer of them draws the first ones, fatter, so it is the same plant.
#pragma once
#include "../../maths.h"
#include "../../mesh/build.h"
#include "../../rng.h"
#include "../types.h"

namespace env::flora::ground {

using mesh::cross, mesh::Sink, mesh::unit;

/**
 * The numbers a species may set (`Species.p`), those of all the forms together: each form says by how it uses them what they are. One that a
 * species does not set is 0 and asks for nothing. Most lengths are beside the plant's height; colours are 0xrrggbb.
 */
struct Numbers {
  // wind; the seasons it is in bloom (`Bunch::leaves`); how much fatter its flowers are where a look is all chunk
  double bend = 0, blooms = 0, fat = 1.9;
  // blades, how they stand and lean, and the seed heads over them
  double blades = 0, wide = 0, foot = 0, from = 0, to = 0, lean = 0, ease = 0, least = 0, sward = 0, seeds = 0, ear = 0, kind = 0, long_ = 0, nod = 0;
  // stalks, leaves and flowers
  double stems = 0, stem = 0, leaves = 0, leaf = 0, leafwide = 0, petals = 0, r = 0, broad = 0, broadest = 0, cup = 0, droop = 0, loose = 0;
  double lobes = 0, deep = 0, cut = 0, bud = 0, knob = 0, low = 0, bow = 0, bells = 0, keep = 0, palm = 0, round = 0, warts = 0, skirt = 0, floats = 0, pads = 0, rim = 0;
  // colours
  double head = 0, disc = 0, eye = 0, seed = 0, tip = 0, inside = 0, other = 0, cap = 0, brim = 0, gill = 0, stipe = 0, wart = 0, under = 0;
  // crops
  double sheaf = 0, stoop = 0, sprout = 0, arch = 0, awn = 0, bunches = 0, tassel = 0, husk = 0, silk = 0, heart = 0, wood = 0, stake = 0;
  // in water
  double thick = 0, plume = 0, club = 0, groove = 0;
  // of no world of ours
  double curl = 0, turns = 0, stalk = 0, glow = 0, glow2 = 0, root = 0;
};
FIELDS(Numbers, bend, blooms, fat, blades, wide, foot, from, to, lean, ease, least, sward, seeds, ear, kind, long_, nod, stems, stem, leaves, leaf, leafwide, petals, r, broad, broadest, cup, droop, loose, lobes, deep, cut, bud, knob, low, bow, bells, keep, palm, round, warts, skirt, floats, pads, rim, head, disc, eye, seed, tip, inside, other, cap, brim, gill, stipe, wart, under, sheaf, stoop, sprout, arch, awn, bunches, tassel, husk, silk, heart, wood, stake, thick, plume, club, groove, curl, turns, stalk, glow, glow2, root)

// ---- colour ----------------------------------------------------------------------------------------------
/** Colours are kept among a species' numbers (`Species.p`), as 0xrrggbb. */
Str hex(double n);
P3 linear(double color);
P3 linear(std::string_view color);
inline P3 mix(const P3& a, const P3& b, double t) { return {lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)}; }
inline P3 dim(const P3& a, double k) { return {a[0] * k, a[1] * k, a[2] * k}; }
inline P3 tone(double k) { return {k, k, k}; }
/** What to tint one paint by to show another. */
inline P3 over(const P3& color, const P3& paint) { return {color[0] / max(paint[0], 0.004), color[1] / max(paint[1], 0.004), color[2] / max(paint[2], 0.004)}; }

// ---- wind ------------------------------------------------------------------------------------------------
/** How far wind moves what is so high up a stalk: all that hangs on one stalk asks the same `Give`, so nothing comes off it. */
using Give = Call<P3(double y, double flutter)>;
/** The way of a stalk. */
struct Bending {
  double bend = 0, high = 1, phase = 0;
  P3 operator()(double y, double flutter = 0) const {
    const double t = clamp(y / high, 0, 1.2);
    return {bend * t * t, y > 0 ? flutter : 0, phase};
  }
};
inline Bending give(double bend, double high, double phase) { return {bend, high, phase}; }

// ---- points ----------------------------------------------------------------------------------------------
inline P3 add(const P3& a, const P3& b, double k = 1) { return {a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k}; }
inline P3 between(const P3& a, const P3& b, double t) { return {lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)}; }
/** Which way is out at a turn of `a`, leaning `up` from level, radians. */
P3 way(double a, double up = 0);
/** Two ways across an axis and across one another, the second a quarter turn from the first as a skin goes round. */
std::array<P3, 2> across(const P3& axis);
/** How large a line is: `long_` from end to end; or, with `high`, as long as it must be to stand that high. */
struct Size { Opt<double> long_; double high = 0; };
/** The line of what bends as it grows, from a place and going out by `yaw`: it sets out `from` radians off upright and ends at `to`; past a quarter turn it hangs. `ease` over 1 keeps it straight for longer. */
List<P3> arc(const P3& at, double yaw, const Size& size, double from, double to, int n, double ease = 1);
P3 sideOf(double yaw);
struct Spot { P3 at, to; };
/** A place part of the way along a line, and the way the line goes there. */
Spot along(const List<P3>& line, double t);

/** One stalk of a plant: where its foot is, which way it leans and how high it stands. */
struct Stalk {
  P3 at{};
  double yaw = 0, high = 0;
  /** 0 in the middle of the plant to 1 at its edge. */
  double out = 0;
  double phase = 0;
  /** Three numbers of its own, 0 to 1. */
  P3 own{};
};
struct Grown;
/** `n` stalks in a round of radius `foot`. The first is the tallest and as high as the plant; however few are taken, from the first on, they fill the round. */
List<Stalk> stalks(const Grown& b, int n, double foot, double least, std::string_view name = "stalks");

/** What a part of a plant is put into. */
struct Put : Sink {
  /** How much broader than it is told everything in it is drawn: so that few of a thing cover as much as many. */
  double fat = 1;
};

// ---- shapes ----------------------------------------------------------------------------------------------
struct Strip {
  /** How wide it is at each point of its line; 0 closes it to a point. */
  List<double> wide;
  /** What of its picture's width each point of the line shows, about the middle; left out, all of it. Less at the foot than at the top opens out what is drawn as a bunch. */
  List<double> shows{};
  /** By how far along it is, 0 to 1. */
  Call<P3(double t)> tint{};
  Give give{};
  double flutter = 0;
  /** How deep the crease down its middle is, beside half its width; 0 has none, and half the triangles. */
  double fold = 0;
  /** How far its light is turned to the sky, 0 to 1: a blade among a hundred is lit as the ground is. */
  double up = 0;
  /** Darker down the middle, or lighter: what the crease is tinted by beside the edges. */
  double rib = 1;
};
/** A thin leaf along a line, its upper side the front. `u` goes across it 0 to 1 and `v` from its foot to its tip, so it can carry a picture. */
void ribbon(Put& k, const List<P3>& line, const P3& side, const Strip& o);
struct Skin {
  Give give{};
  double flutter = 0;
  /** By row and by place in the row, each 0 to 1. */
  Call<P3(double t, double u)> tint{};
  /** The rows do not close to a ring: a sheet. */
  bool open = false;
  /** Lay `uv` 0 to 1 over it, for a picture, in place of metres. */
  bool picture = false;
  /** Its light turned to the sky, 0 to 1. */
  double up = 0;
};
/** A skin over rows of points, from the foot on, each row going round as `across` does: whatever is round, of any section. A row whose points are all one place closes it. */
void skin(Sink& k, const List<List<P3>>& rows, const Skin& o);
/** A round row about an axis; `r` may go by the turn. */
List<P3> ring(const P3& at, const P3& axis, double r, int sides, double turn = 0);
List<P3> ring(const P3& at, const P3& axis, Call<double(double a)> r, int sides, double turn = 0);
/** What is turned on a lathe: `profile` gives a radius and how far along the axis it is, foot first. */
void lathe(Put& k, const P3& at, const P3& axis, const List<V2>& profile, int sides, const Skin& o, double turn = 0);
/** Rows round a line, each carried on from the last so that the pipe has no kink in it. The radius may go by the point and the turn; `twist` turns a row on, radians, and what is told by the turn turns with it. */
List<List<P3>> rows(const List<P3>& line, Call<double(int i, double a)> radius, int sides, Call<double(int i)> twist = nullptr);
/** A stalk of three sides or more along a line; its last width 0 closes it. */
void stem(Put& k, const List<P3>& line, const List<double>& radii, int sides, const Skin& o);

struct Petals {
  double far = 0, wide = 0;
  /** How far they stand up from the plane across the axis, radians, and how much of that is lost by their tips. */
  double cup = 0, droop = 0;
  /** Where they begin, metres from the axis. */
  double from = 0;
  double turn = 0;
  /** How their ends are: a `point`, or cut off (`blunt`); and where along them they are broadest, 0 to 1. One triangle each is a `wedge` with its broad end out, or a `spike`. */
  std::string_view end = "point";
  double broadest = 0.6;
  Call<P3(double t, int i)> tint{};
  Give give{};
  /** Their light turned to the sky, 0 to 1. */
  double up = 0;
  /** Uneven, by this chance. */
  Rng* loose = nullptr;
};
/** Petals round an axis: two triangles each to a point, three cut off, one as a wedge or a spike. */
void petals(Put& k, const P3& at, const P3& axis, int n, const Petals& o);
/** A low dome on an axis: the middle of a flower, a button, a cap seen from far off. */
void dome(Put& k, const P3& at, const P3& axis, double r, double high, int sides, int rings, const Skin& o);

// ---- a plant put together --------------------------------------------------------------------------------
/** The tint of a card by how far up it is. Pictures are drawn at a little over half of white, with their own shade at the foot; a card is given that light back, so that a tuft stands in the colour of its ground and is lighter only at its tips. */
struct Printed {
  P3 straw{1, 1, 1};
  Opt<V2> bladed;
  double k = 1;
  P3 operator()(double t) const { return dim(straw, bladed ? (lerp(0.88, 1.2, t) * k) / lerp((*bladed)[0], (*bladed)[1], t) : lerp(1, 1.6, t) * k); }
};
Printed printed(std::string_view leaf, bool inked = false);
/** So many of what there are `many` of in the real, by how chunky a look is; never fewer than `least`. */
inline int few(double many, double least, double chunk) { return static_cast<int>(round(lerp(many, min(many, least), chunk))); }
/** A plant of its size before any look. */
struct Grown {
  const Species& s;
  int variant;
  Plant size;
  Numbers p;
  /** How thick its stalk is at the foot, in no look: metres of radius. */
  double stem;
  Grown(const Species& s, int variant, const Plant& size);
  /** Chance for one group of its decisions, the same in every look and at every level. */
  Rng dice(std::string_view name) const;
};
/** What a part covers of a picture of the plant, and its colour there. */
struct Seen { double cover = 0; P3 light{0, 0, 0}; };
using Shown = Named<Seen>;
class Bunch : public Grown {
  struct Part { Str name; Paint paint; Put sink; bool smooth; };
  /** (a deque: whoever has a sink keeps it while more parts come) */
  std::deque<Part> parts;
  /** How much broader than told each part is drawn, by its name. */
  Named<double> fat;
  Put* had(std::string_view name);
  Opt<std::array<Opt<Str>, 4>> season(const Str& color) const;

 public:
  /** From level 1 up its parts are one, on the `first` one's paint, whose seasons all of it then follows; or, where a plant's colours have little to do with one another, on a `white` one that is there in the seasons it blooms. */
  Str whole = "white";
  /** Wood of its own that stays when the leaves are down: what colour the whole of it then has. */
  Opt<Str> bare;
  const Look& look;
  const int lod;
  /** `Look.chunk`. */
  const double c;
  /** Whether its look draws leaves as pictures at all, or as shapes. */
  const bool pictured;
  Bunch(const Grown& of, const Look& look, int lod, const Named<double>& fat = {});
  /** The sink for one paint. `smooth`: not cut into facets in a look that has them. */
  Put& part(std::string_view name, const Paint& paint, bool smooth = false);
  /** Its leaves, by the species' own colours through the year. */
  Put& leaves(bool smooth = false);
  /** Its flowers: there only in the seasons `Species.p.blooms` says (1 spring, 4 autumn, 8 winter, added up, and always summer; left out, all the year). */
  Put& heads(double color);
  /** Its picture, on its leaves' paint. */
  Put& card();
  /** What each of its parts covers of a picture of it as one who walks up to it sees it, in places of a grid, and its colour there, on the mean; nothing where it wears pictures. */
  Opt<Shown> shown() const;
  /** Tints a part anew, draws the whole out to its height, and takes in what has grown too broad for it. */
  void settle(const Named<P3>& tints);
  Mesh mesh() const;
};
/** The whole plant on so many crossed cards: what stands in a crowd, from a step back. */
void cards(Bunch& b, int n, double wide = 1.8);
using Form = std::pair<Str, Grower>;
/** A form by its name, with what draws its plants. `solids`: what stops a body, for the few that do. */
Form form(const char* name, void (*draw)(Bunch&), const Fn<List<Solid>(const Grown&)>& solids = nullptr);

}  // namespace env::flora::ground
