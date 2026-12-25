// The paper a picture for a card is drawn on: leaves, stalks and petals laid one over another, each covering what is under it and throwing a
// little shade on it. What is not covered is cut away. Colours are told beside the paint that will be laid over them: 1 is the paint's own
// colour, less is darker. Places go from 0 to 1 across, and 0 to 1 up.
#pragma once
#include "../geom.h"
#include "../maths.h"
#include "types.h"

namespace env::surface {

/** Light in each of three colours beside the paint's own. */
using Tone = P3;
/** `Look.surface`, asked once: `real`, `painted`, `ink`, and anything else is `flat`. */
struct Manner {
  bool real, painted, ink, flat;
  Manner(std::string_view style) : real(style == "real"), painted(style == "painted"), ink(style == "ink"), flat(!real && !painted && !ink) {}
};
inline constexpr Tone INK{0.1, 0.095, 0.11};
constexpr Tone times(const Tone& c, double k) { return {c[0] * k, c[1] * k, c[2] * k}; }
constexpr Tone between(const Tone& a, const Tone& b, double t) { return {a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t}; }
/** Where every picture that has a stalk is white and whole: what is to be plain on the same paint (a trunk far off) is laid there. */
inline constexpr V2 PLAIN{0.5, 0.035};
/** A place beside that on the same white spot, for the dark hearts of crowns: so what is of wood and what is of leaves can still be told apart where both are of one paint. */
inline constexpr V2 HEART{PLAIN[0] + 0.006, PLAIN[1]};

/** How one leaf is cut. */
struct Leaf {
  /** Its width beside its length, and where along it it is widest. */
  double wide, belly;
  /** How its tip ends: 0.5 round, 1 a plain point, 1.6 drawn out. */
  double tip;
  /** How its foot begins: 0.4 round, 1 a wedge. */
  Opt<double> foot;
  /** Teeth to a side, and how deep, beside its half width. */
  V2 teeth{0, 0};
  /** Lobes to a side, and how deep they are cut. */
  V2 lobes{0, 0};
  /** Cut in at the foot like a heart, beside its length. */
  double heart = 0;
  /** Pairs of side veins, and how far forward they run. */
  double veins = 0, steep = 0.8;
  /** Veins that run along it, as in a blade. */
  double along = 0;
  /** How far its halves are folded up. */
  double fold = 0.35;
};
struct Drawn {
  double x, y, turn, long_;
  Leaf leaf;
  Tone tone;
  double bow = 0;
  /** How narrow it looks because it is turned away, 0 to 1. */
  double squash = 1;
  /** No shade on what is under it, and no line round it: a part of a greater leaf. */
  bool part = false;
  /** Without a rib: a petal. */
  bool petal = false;
  int seed;
};

class Card {
  Floats r, g, b, a, nx, ny;
  /** Half the width of leaves along their length, by what cuts them. */
  std::map<V2, Floats> cuts;
  /** The thickness of a pen's line, in the square's side. */
  const double line;

  const Floats& cutOf(const Leaf& l);
  void over(int i, double a, double r, double g, double b, double nx, double ny);
  void shade(int i, double k);
  template <class F> void trace(double x, double y, double dx, double dy, double w0, double w1, F&& put);

 public:
  const int n;
  const Manner manner;
  Card(int n, const Manner& manner);
  void leaf(const Drawn& o);
  /** A stalk or a blade along points, as wide as `wide` says from 0 at its foot to 1 at its tip. */
  void ribbon(const List<double>& p, Call<double(double)> wide, Call<Tone(double)> tone, bool outline = true);
  struct Turned { double turn = 0, grain = 0; };
  /** A round thing: a berry, a flower's eye, a bell. `high` is its height beside its width. */
  void ball(double x, double y, double r, const Tone& tone, double high = 1, const Turned& o = {0, 0});
  struct Spot { Tone tone; double nx, ny; };
  /** Any shape: `f` says how far inside it a place lies (in the square's side, below 0 outside), and what is there. */
  void shape(double x0, double y0, double x1, double y1, Call<double(double x, double y, Spot& put)> f);
  struct Pictures { Bytes color, ways; };
  /** The two pictures. What is cut away takes the colour of the nearest leaf, so that no dark rim shows when the picture is shrunk. `dull`: how little of it shines, 0 to 1. */
  Pictures finish(bool stalk, double dull);
};

// ---- pictures far off --------------------------------------------------------------------------------------
/** How much of a picture is left when all that is covered less than `cut` is thrown away, 0 to 1. */
double coverage(const LeafPicture& p, double cut = 0.4);
/** A picture and its halves down to one pixel, each as full of leaves as the first: a plain average grows thinner with each step, and trees far off go bald.
 * Where it is a crowd of small leaves its light and its holes are kept as well: as a plain mean it would run together to one smooth patch with a lobed rim, which the eye takes for one enormous leaf. */
List<LeafPicture> leafMips(const LeafPicture& p, double cut = 0.4);

}  // namespace env::surface
