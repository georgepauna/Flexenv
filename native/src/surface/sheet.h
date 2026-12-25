// The paper a surface is drawn on: a square whose right edge is its left and whose top is its foot. All that is drawn is said in metres and
// wraps round, so a picture meets itself without a seam however many pixels it has. It keeps heights in metres as well as colours, and what
// light does to it (the way it faces, what lies in hollows) is worked out from those.
#pragma once
#include "../rng.h"
#include "colour.h"

namespace env::surface {

/** Sine and cosine as pictures need them: from a table, to a thousandth. */
const std::array<F32, 1025>& TURN();
inline double SIN(double a) {
  static const auto& turn = TURN();
  const double t = (a / TAU - floor(a / TAU)) * 1024;
  const int i = static_cast<int>(t);
  return turn[i] + (turn[min(1024, i + 1)] - turn[i]) * (t - i);
}
inline double COS(double a) { return SIN(a + TAU / 4); }

/** What pushes borders about: a field for each way, and how far, metres. */
struct Bend { const Floats *x = nullptr, *y = nullptr; double by = 0; };
struct Cells {
  /** Which cell each pixel lies in, and how far it is from that cell's border, metres. */
  Ints id;
  Floats edge;
  /** The middle of each cell, metres. */
  Floats x, y;
  int count;
};
struct Chip {
  double x, y;
  /** Half its width, and its length beside that. */
  double r, long_ = 1;
  double turn;
  /** Corners, and whether it is worn round or broken into faces. */
  int sides = 6;
  bool worn = true;
  /** How high its foot lies, and how thick it is. */
  double lift, high;
  Rgb color;
  /** Speckle: how strongly the sheet's grain shows on it. */
  double speck = 0.1;
  /** A vein of another colour across it. */
  Opt<Rgb> vein;
};

class Sheet {
  Floats grainy;
  void crumb(const Chip& c);

 public:
  const int n;
  const double metres;
  const uint32_t seed;
  const int m, count;
  /** Metres to a pixel. */
  const double px;
  Floats h, r, g, b;
  /** How dull, 0 to 1. */
  Floats k;
  /** How far off light is shut out by what stands beside, metres, and how much of that is painted into the colour. */
  List<double> hollow;
  double bake = 0.45;
  /** How far what is broad in its colour is evened out, so that a repeat does not show, 0 to 1. */
  double even = 0.75;

  Sheet(int n, double metres, uint32_t seed, double rough);
  Rng rng(std::string_view name) const { return stream(seed, name); }
  /** The pixel a place lies in. */
  int pixel(double x, double y) const { return (toInt(floor(y / px)) & m) * n + (toInt(floor(x / px)) & m); }
  /** Swells about `every` metres wide and `tall` high, -1 to 1, each octave half the size of the last. */
  Floats noise(std::string_view name, double every, int octaves = 1, double gain = 0.5, Opt<double> tall = {}) const;
  /** Grain: a number to a pixel, -1 to 1, with a little of it shared by neighbours so that it holds at a distance. */
  const Floats& grain();
  /** A field looked up between its pixels, at a place in pixels. */
  double at(const Floats& f, double x, double y) const {
    const double x0 = floor(x), y0 = floor(y), u = x - x0, v = y - y0;
    const int i = toInt(x0), j = toInt(y0), a = (j & m) * n, b = ((j + 1) & m) * n, p = i & m, q = (i + 1) & m;
    const double c = f[a + p] + (f[a + q] - f[a + p]) * u, d = f[b + p] + (f[b + q] - f[b + p]) * u;
    return c + (d - c) * v;
  }
  /** A field spread over `reach` metres about each place. */
  Floats blur(const Floats& f, double reach, int times = 2) const;
  struct Lattice { Opt<double> tall; double loose = 1; int even = 1; Bend bend; };
  /** Parcels about `every` metres across that fill the square: plates of mud, blocks of rock. `even` 0 wild to 4 like tiles; `bend` pushes their borders about. */
  Cells cells(std::string_view name, double every, const Lattice& o) const;
  struct Broken { Opt<double> tall; double tip = 0.35, cup = 0.5; Bend bend; };
  /** A face as stone breaks: hollow or flat flakes about `every` metres across that meet in sharp edges, with no step anywhere. In metres, about 0 in the mean.
   * `tip`: how far the flakes lean; `cup`: how hollow they are; above 0 the edges stand out, below 0 the flakes bulge and the edges lie deep. */
  Floats flakes(std::string_view name, double every, const Broken& o) const;
  /** How far each place is from a line that runs across the square and meets itself: `a` times across while `b` times up, metres. */
  Floats joint(double a, double b, double off, const Floats& wander, double by) const;
  /** Places about `every` metres apart, in no order, each with random numbers of its own. */
  void scatter(std::string_view name, double every, Call<void(double x, double y, Rng& r)> put, double loose = 1) const;
  struct Round { double x, y, r; };
  struct Packing { double grow = 0.8, close = 0.92, tries = 2.2; };
  /** Round things packed as they lie in a stream: the great ones first, then ever smaller ones in what is left. Sizes are half widths. */
  List<Round> pack(std::string_view name, double great, double small, const Packing& o) const;

  // ---- what is drawn piece by piece
  /** Every pixel within `reach` metres of a place, with how far off it lies: `put(i, dx, dy)`. */
  template <class F> void spot(double x, double y, double reach, F&& put) const {
    const double cx = x / px - 0.5, cy = y / px - 0.5, q = reach / px;
    const int i0 = toInt(ceil(cx - q)), i1 = toInt(floor(cx + q)), j0 = toInt(ceil(cy - q)), j1 = toInt(floor(cy + q));
    for (int j = j0; j <= j1; j++) {
      const int o = (j & m) * n;
      const double dy = (j - cy) * px;
      for (int i = i0; i <= i1; i++) put(o + (i & m), (i - cx) * px, dy);
    }
  }
  /** Paint over a pixel. */
  void over(int i, double a, const Rgb& c, double light = 1) { r[i] += (c[0] * light - r[i]) * a, g[i] += (c[1] * light - g[i]) * a, b[i] += (c[2] * light - b[i]) * a; }
  /** Along a line that bends to one side (`bend`, of its length): `put(i, a, s, t)` with the pixel, how much of it is covered, how far across (-1 to 1) and along (0 to 1). */
  template <class F> void trace(double x, double y, double dx, double dy, double bend, double w0, double w1, F&& put) const {
    const bool flat = abs(dx) > abs(dy);
    const double a0 = (flat ? x : y) / px - 0.5, b0 = (flat ? y : x) / px - 0.5, da = (flat ? dx : dy) / px, db = (flat ? dy : dx) / px, l = sqrt(da * da + db * db);
    if (l < 1e-6) return;
    const double slope = db / da, lean = sqrt(1 + slope * slope), side = (bend * l * l) / abs(da) * (flat ? 1 : -1), hi = max(a0, a0 + da);
    for (int q = toInt(ceil(min(a0, a0 + da) - 0.25)); q <= hi + 0.25; q++) {
      const double t = clamp((q - a0) / da), mid = b0 + db * t + side * 4 * t * (1 - t), w = ((w0 + (w1 - w0) * t) / px) * 0.5 * lean, hw = w < 0.5 ? 0.5 : w, a = w < 0.5 ? w * 2 : 1;
      for (int p = toInt(ceil(mid - hw - 0.5)); p < mid + hw + 0.5; p++) {
        const double c = min(p + 0.5, mid + hw) - max(p - 0.5, mid - hw);
        if (c > 0) put(flat ? (p & m) * n + (q & m) : (q & m) * n + (p & m), c > 1 ? a : c * a, clamp((p - mid) / hw, -1, 1), t);
      }
    }
  }
  /** A blade, a stalk or a needle from its foot to its tip: `h0`, `h1` its height from and to in metres, `fold` one half lighter than the other. */
  struct Blade { double x, y, dx, dy, bend, wide, tip, h0, h1; Rgb foot, top; double fold = 0.12; };
  void blade(const Blade& o);
  /** A stone, worn or broken. */
  void chip(const Chip& c, Rng& rnd);
  struct Slab { double x, y, wide, tall, round, lift, high, dome = 0; Rgb color; double speck = 0.08; Opt<double> wear; double tilt = 0.02; };
  /** A cut stone or a plank: a rectangle, a little out of true, round at its corners and worn at its edges. */
  void slab(const Slab& o, Rng& rnd);

  // ---- the whole square at once
  /** Colour from a field, 0 to 1, over a row of colours. */
  template <class F> void wash(F&& f, const List<Rgb>& row) {
    const int last = static_cast<int>(row.size()) - 1;
    for (int i = 0; i < count; i++) {
      const double v = clamp(f(i)) * last;
      const int a = min(last - 1, static_cast<int>(v));
      const double t = v - a;
      const Rgb &c = row[a], &d = row[a + 1];
      r[i] = c[0] + (d[0] - c[0]) * t, g[i] = c[1] + (d[1] - c[1]) * t, b[i] = c[2] + (d[2] - c[2]) * t;
    }
  }
  /** Another colour mixed in, by a field 0 to 1. */
  template <class F> void tint(F&& f, const Rgb& c) { for (int i = 0; i < count; i++) if (const double a = f(i); a > 0) over(i, a > 1 ? 1 : a, c); }
  /** Lighter and darker, by a field about 1. */
  template <class F> void shade(F&& f) { for (int i = 0; i < count; i++) { const double a = f(i); r[i] *= a, g[i] *= a, b[i] *= a; } }
  /** Raised or dug, metres. */
  template <class F> void raise(F&& f) { for (int i = 0; i < count; i++) h[i] += f(i); }
  /** How much light reaches each place among what stands round it, 0 to 1. */
  Floats open(double strength = 1) const;
  /** What is broad in the lightness of the picture evened out. */
  void level(double by);
  struct Pictures { Bytes color, detail; double deep; };
  /** The two pictures of it: its colours brought to `mean`, its heights to the 256 steps there are. */
  Pictures finish(const Rgb& mean);
};

}  // namespace env::surface
