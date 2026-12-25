// A tree before any look. First its frame: how tall and thick it is, the line of its trunk and the lumps its crown is made
// of. That costs next to nothing and gives all a game needs of it (`Plant`), so a wood is laid out without growing a
// twig. Then, when it is first drawn, limbs and leaves are grown into the frame. Every look and level draws this one tree.
#pragma once
#include "../types.h"

namespace env::flora::trees {

inline constexpr double GOLDEN = 2.399963229728653;

/** The numbers a species may set (`Species.p`), and what they are where it does not. Lengths beside the height or the crown, angles in degrees from upright. */
struct Numbers {
  // the crown: how many lumps it is made of, how wide one is beside the crown and how flat; where it is widest, 0 foot to 1 top; how square its shoulders and its underside are (1 a cone, 2 round, 4 a box)
  double lobes = 14, lump = 0.42, flat = 0.8, wide = 0.45, over = 2, below = 2.4;
  // limbs: how far up the trunk goes as one, how low the first leaves it, at what angle, whether it bows up and out (1) or out and up (-1), how crooked it is, how readily limbs share a way, how the thickness of a limb is shared out
  double lead = 0.6, fork = 0.7, angle = 55, arch = 0.2, crook = 0.5, share = 0.35, pipe = 2.35, lean = 0.03;
  // twigs, and how far they seek the light; how full of leaves it is and how large a spray is, metres
  double twigs = 520, rise = 0.12, full = 1, leaf = 0.75;
  // hanging twigs: how many, and how long beside the height
  double strands = 0, hang = 0;
  // the foot: how far it flares beside its radius, into how many roots; buttresses, how far out and how high beside the height; a belly; ridges of bark, knots; grooves that split it and how they wind; stilts, props and a hollow
  double flare = 0.5, roots = 6, buttress = 0, bottle = 0, ridge = 0.05, gnarl = 0.04, split = 0, twist = 0, stilts = 0, props = 0, hollow = 0, stems = 1;
  // tiers: how many, of how many boughs; angles at the foot and the top of the crown; sag and lift of a bough; sprays: how they hang, how long; how much of a bough is bare; round about the bough and not flat; a tuft at its end, how wide beside the crown
  double tiers = 0, each = 6, base = 95, top = 50, sag = 0.1, lift = 0, hangs = 0.3, spray = 0.45, bare = 0.15, about = 0, jag = 0.15, tuft = 0;
  // broken limbs, a trunk that ends in a break
  double broken = 0, snapped = 0, stubs = 0;
  // colours as whole numbers (-1 for none): bark, bark higher up, moss on what faces up, foot; fruit and how much of it
  double wood = 0x5e4a38, high = -1, moss = -1, foot = -1, fruit = 0, fruitsize = 0.04;
  // how whippy it is; how much of the crown lets the sky through, 0 to 1
  double whip = 1, airy = 0.3;
  // from afar: how many limbs show
  double arms = 0;
  // how much one that stood among others all its life is drawn up: a narrower crown that begins higher, on a trunk that goes on as one
  double close = 0;
};
FIELDS(Numbers, lobes, lump, flat, wide, over, below, lead, fork, angle, arch, crook, share, pipe, lean, twigs, rise, full, leaf, strands, hang, flare, roots, buttress, bottle, ridge, gnarl, split, twist, stilts, props, hollow, stems, tiers, each, base, top, sag, lift, hangs, spray, bare, about, jag, tuft, broken, snapped, stubs, wood, high, moss, foot, fruit, fruitsize, whip, airy, arms, close)

struct Lobe {
  P3 at{};
  double wide = 0, high = 0;
};
/** A skirt of a crown in tiers: its hem and its peak on the trunk. */
struct Skirt { double hem = 0, peak = 0, wide = 0; };
struct Root { double angle = 0, strong = 0; };
/** One stem of several: the way it leans out, and by how much to a metre. */
struct Stem { double angle = 0, out = 0; };
struct Frame {
  Species s;
  Numbers p;
  uint32_t seed = 0;
  double height = 0, trunk = 0, crown = 0, clear = 0;
  /** Where the trunk is at a height, and how high it goes as one. */
  Fn<P3(double y)> axis;
  double lead = 0;
  List<Lobe> lobes;
  List<Skirt> skirts;
  /** Ways its roots go, and how strong each is; feet of what props it. */
  List<Root> roots;
  List<V2> props;
  /** Where it has several stems: each of them. */
  List<Stem> stems;
  /** How wide the crown is at a height of it, 0 to 1 of `crown`. */
  Fn<double(double t)> outline;
};
/** How thick a trunk is at a height beside `trunk`, for as long as it carries the whole of the tree: it thins a little as it goes up, or swells to a bottle, and a pole runs out to its end. */
double taper(const Frame& f, double y);
/** Where the middle of a stem is at a height: of one alone that of the trunk, of several each its own. */
P3 stemAt(const Frame& f, int k, double y);
/** Where a spray of leaves sits: it grows along `way`, and light falls on it as on what faces `out`. */
struct Site {
  P3 at{}, way{}, out{};
  /** How much light reaches it, 0 to 1 and a little over. */
  double light = 0;
  double long_ = 0, sway = 0, phase = 0;
  /** A spray that lies one way and no other: what its upper side faces. */
  Opt<P3> face;
};
struct Limb { List<int> nodes; bool broken = false, root = false; };
struct Tree : Frame {
  List<double> x, y, z;
  List<int> up;
  List<double> r, sway, phase;
  /** Limbs as nodes from where each leaves its parent to its end, the trunk first, then the thickest. */
  List<Limb> limbs;
  /** So ordered that any number of the first of them is spread over the whole crown. */
  List<Site> sites;
  /** Square metres of crown the sites stand for. */
  double skin = 0;
  /** How far a gale moves its top, metres. */
  double bends = 0;
};
/** Both are kept, and stay where they are. */
const Frame& frameOf(const Species& s, int variant);
const Tree& treeOf(const Species& s, int variant);

}  // namespace env::flora::trees
