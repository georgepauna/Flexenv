// What each kind of stone does when weather has it: how its joints run and how far apart they are, how its beds wear, how
// round it goes, how it pits. A form says where there is stone (`forms.cpp`); this says how it is broken, and never by more
// than the form allows, so that a rock takes up the same room whatever it is of.
#pragma once
#include "field.h"

namespace env::rocks {

struct Nature {
  /** How it breaks: in `blocks` between joints; in six-sided `columns`; along no plane of its own (`none`). */
  Str breaks;
  /** How far apart its joints are beside the form's own block: upright ones along a face, and those between its beds. */
  V2 apart{};
  /** How its beds lie from level, radians. */
  double dip = 0;
  /** How far one block stands back from the next, and how open the joints are, beside the block. */
  double bite = 0, gap = 0;
  /** How round its edges go: 0 as broken, 1 as a pebble. */
  double wear = 0;
  /** How much more its soft beds wear than its hard ones, 0 to 1. */
  double beds = 0;
  /** Swells and flat chips on its faces, and holes in them, 0 to 1 each. */
  double lumps = 0, chips = 0, pits = 0;
  /** How much lighter and darker its beds are by turns. */
  double stripes = 0;
};
/** The nature of a surface: of its own, of what it is like, or granite's. */
const Nature& natureOf(std::string_view stone);

/** One side of a stone as its joints see it: which way along it runs level, and whether its beds come out in it or lie flat along it. */
struct Side { int salt = 0; V2 along{}; bool beds = false; };
/** The joints of one stone. They remember which place is spoken of, so they belong to one thread. */
class Joints {
  static constexpr int LINES = 256;
  struct Lines { std::array<double, LINES> at, gape; };
  double unit, bite, round, cell, beds, across, upright, far, deep, ox, oz;
  int A, B;
  P3 up;
  bool blocks, columns;
  Lines T, V;
  std::array<double, LINES> soft;
  // the cell a place is in along one way, and the next one if that is near: which they are, and how far off (below 0 within)
  std::array<int, 4> which{};
  std::array<double, 4> away{};
  double warp = 0, v = 0;
  int nv = 1;
  int cells(double p, double size, const Lines& l, int o);
  double setBack(int salt, int i, int j) const;
  void lay(double x, double y, double z);
 public:
  Joints(const Nature& k, double unit, double turn, uint32_t seed, double bite, double round, double cell, double open);
  /** Says which place is spoken of. */
  void at(double x, double y, double z) { lay(x, y, z), nv = cells(v, upright, V, 0); }
  /**
   * How far that place is from the skin of a side which, whole, would be `s` metres off: the side is parted in blocks, each set back
   * by a throw of its own, some with a crack between them. `t` is how far along the side the place is; `share` how much of all
   * that there is, 0 to 1: where stone is thin, little of it, or it would come apart.
   */
  double broken(double s, const Side& side, double t, double share);
  Side sideOf(int salt, const P3& n) const;
  /** Which bed a place is in, as a number of its own from -1 to 1. */
  double bed(double x, double y, double z);
};
/**
 * The joints of a stone whose blocks are about `unit` metres. `turn` is which way its beds dip; `bite` the most metres
 * anything is set back; `round` rounds the blocks' edges; what is under a `cell` or so is left out, as no skin of that grain could show it.
 */
inline Joints jointsOf(const Nature& k, double unit, double turn, uint32_t seed, double bite, double round, double cell, double open) { return Joints(k, unit, turn, seed, bite, round, cell, open); }

}  // namespace env::rocks
