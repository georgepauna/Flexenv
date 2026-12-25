#include "earth.h"

namespace env::surface {
namespace {
struct Soil { double lumps = 0.012, crumbs = 1, stones = 0; Row stone; double rough = 0.6; };
/** Bare earth under whatever lies on it: crumbs of every size in a finer dust. */
void soil(Sheet& s, const Row& c, const Soil& o = {}) {
  const Floats a = s.noise("soil", 0.45, 5, 0.6), d = s.noise("crumb", 0.06, 3, 0.7), &g = s.grain();
  s.wash([&](int i) { return 0.5 + a[i] * 0.55 + d[i] * 0.35 * o.rough + g[i] * 0.1; }, c);
  s.raise([&](int i) { return a[i] * o.lumps + d[i] * o.lumps * 0.5 * o.rough + g[i] * 0.0006; });
  const auto crumbs = [&](const char* name, double every, double size) {
    s.scatter(name, every / sqrt(o.crumbs), [&](double x, double y, Rng& r) {
      const int i = s.pixel(x, y);
      const double q = size * r.range(0.5, 1.5);
      s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1, 1.5), .turn = r() * TAU, .sides = 5, .lift = s.h[i] - q * 0.4, .high = q * 1.1, .color = lit({s.r[i], s.g[i], s.b[i]}, r.range(0.86, 1.22)), .speck = 0.08}, r);
    });
  };
  if (o.crumbs != 0) crumbs("fine", 0.035, 0.006), crumbs("coarse", 0.09, 0.013);
  if (o.stones != 0) s.scatter("stones", 0.22 / sqrt(o.stones), [&](double x, double y, Rng& r) {
    if (r() < 0.35) return;
    const double q = r.range(0.01, 0.03);
    s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1, 1.5), .turn = r() * TAU, .sides = 6, .lift = s.h[s.pixel(x, y)] - q * 0.5, .high = q, .color = near(r, o.stone.empty() ? c : o.stone, 0.14), .speck = 0.1}, r);
  });
}

struct Sward {
  /** Metres: a blade's length and width, and how far apart the tufts stand. */
  double long_, wide, tuft;
  /** Blades to a tuft, and how many layers lie over one another. */
  int blades, layers;
  /** From the shade at the foot to the light at the tips. */
  Row tones;
  /** Blades gone dry, and how many. */
  Row dry;
  double dead;
  Row ground;
  /** How far all lean one way, 0 to 1, and how much each blade bends. */
  double lean = 0.25, bend = 0.22;
};
/** Grass: tufts of single blades, the lowest layer dark and the highest light. */
void sward(Sheet& s, const Sward& o) {
  const Floats clump = s.noise("clump", 0.5, 2), way = s.noise("way", 0.9, 1), hue = s.noise("hue", 0.35, 2);
  const int last = static_cast<int>(o.tones.size()) - 1;
  soil(s, o.ground, {.crumbs = 0.6});
  s.hollow = {o.tuft * 0.18, o.tuft * 0.7};
  for (int l = 0; l < o.layers; l++) {
    const double up = double(l) / max(1, o.layers - 1);
    s.scatter("tuft" + std::to_string(l), o.tuft, [&](double x, double y, Rng& r) {
      const int i = s.pixel(x, y);
      const double full = 0.85 + clump[i] * 0.35, turn = way[i] * 1.3 + 0.8, wx = COS(turn) * o.lean, wy = SIN(turn) * o.lean, warm = hue[i] * 0.12;
      for (int q = 0; q < o.blades; q++) {
        const double a = r() * TAU, long_ = o.long_ * r.range(0.45, 1.1) * full, dx = (COS(a) + wx * 2) * long_, dy = (SIN(a) + wy * 2) * long_, f = r() * o.tuft * 0.45, t = clamp(up * 0.62 + r() * 0.38 + clump[i] * 0.1) * last;
        const int e = min(last - 1, static_cast<int>(t));
        const bool gone = r() < o.dead;
        Rgb c;
        if (gone) c = near(r, o.dry, 0.12);
        else {
          const double k = r.range(0.9, 1.1), w = warm + r.range(-0.06, 0.06);
          c = lit(mix(o.tones[e], o.tones[e + 1], t - e), k, w);
        }
        const double b = r.range(-o.bend, o.bend), z = up * o.long_ * 0.35, wide = o.wide * r.range(0.7, 1.25), side = r() < 0.5 ? 0.16 : -0.16;
        s.blade({x + COS(a) * f, y + SIN(a) * f, dx, dy, b, wide, 0.25, z, z + o.long_ * r.range(0.15, 0.4), lit(c, gone ? 0.75 : 0.62), c, side});
      }
    });
  }
}

/** Half the width of a leaf along its length, 0 at the foot to 1 at the tip, by its form. */
const std::array<Floats, 3>& WIDTHS() {
  static const auto all = [] {
    std::array<Floats, 3> w;
    for (int i = 0; i < 66; i++) {
      const double t = min(1, i / 64.0);
      w[0].push_back(max(0, sqrt(max(0, t)) * (1 - t) * 2.6 * (0.75 + 0.25 * (1 - t))));
      w[1].push_back(max(0, ((0.74 + 0.3 * SIN(t * 20 - 1.2)) * smooth(0.02, 0.24, t) * (0.62 + 0.55 * t) + 0.1) * sqrt(max(0, smooth(1.02, 0.8, t)))));
      w[2].push_back(max(0, sqrt(max(0, t * (1 - t))) * 1.9));
    }
    return w;
  }();
  return all;
}
}  // namespace

void leaf(Sheet& s, double x, double y, Rng& r, const LeafLying& o) {
  const double turn = r() * TAU, ca = COS(turn), sa = SIN(turn), half = o.wide / 2, px = s.px, bow = r.range(-0.12, 0.12), tiltX = r.range(-0.12, 0.12), tiltY = r.range(-0.22, 0.22), spoiled = r.range(0.6, 1), seen = clamp(o.wide / px / 7);
  const Floats &w = WIDTHS()[o.form], &blot = s.grain();
  const Rgb dark = lit(o.color, 0.62), pale = mix(lit(o.color, 1.2), {226, 200, 150}, 0.25);
  const int slide = r.int_(0, s.count - 1);
  s.spot(x, y, o.long_ * 0.5 + half * 0.4 + px, [&](int i, double dx, double dy) {
    const double u = dx * ca + dy * sa, t = u / o.long_ + 0.5;
    if (t < -0.02 || t > 1.02) return;
    const double v = -dx * sa + dy * ca - bow * o.long_ * 4 * t * (1 - t), q = clamp(t) * 64;
    const int e = static_cast<int>(q);
    const double across = (w[e] + (w[e + 1] - w[e]) * (q - e)) * half, off = abs(v), a = clamp((across - off) / px + 0.5);
    if (a <= 0) return;
    const double edge = off / max(across, px * 0.5), rib = clamp(1.1 - off / max(px * 0.8, o.wide * 0.022)), vein = mod(t * 8.5 + (off / half) * 1.9, 1), line = vein < 0.16 ? 0.4 * seen : 0, spot = blot[(i + slide) % s.count];
    const Rgb c = mix(mix(o.color, dark, clamp(edge * edge * 0.55 * spoiled + spot * 0.14)), pale, max(rib * 0.6 * (0.4 + 0.6 * seen), line * (1 - edge) * 0.7));
    s.over(i, a, c, 1 + v / half * tiltY + (vein - 0.5) * 0.14 * seen), s.k[i] += (0.82 - s.k[i]) * a * 0.6;
    s.h[i] += (o.lift + o.long_ * (tiltX * (t - 0.5)) + v * tiltY + o.curl * half * edge * edge - rib * o.wide * 0.02 + (vein - 0.5) * o.wide * 0.012 - s.h[i]) * a;
  });
}
void fallen(Sheet& s, const Fallen& o) {
  s.hollow = {o.wide[0] * 0.25, o.wide[1] * 0.7};
  for (int l = 0; l < o.layers; l++) s.scatter("leaf" + std::to_string(l), o.every, [&](double x, double y, Rng& r) {
    const double up = (l + r() * 0.8) / o.layers, long_ = r.range(o.long_[0], o.long_[1]);
    leaf(s, x, y, r, {.long_ = long_, .wide = long_ * r.range(o.wide[0], o.wide[1]) / o.long_[1] * 1.6, .form = r.pick(o.forms), .color = lit(near(r, o.colors, 0.16), 0.62 + 0.45 * up), .lift = 0.004 + up * 0.03, .curl = o.curl * r()});
  });
}

namespace {
struct Straws { V2 long_; double wide; Row colors; int layers; bool pairs = false; double lift = 0.012; };
/** Needles or straws thrown down any way they fell. */
void straws(Sheet& s, const Str& name, double every, const Straws& o) {
  for (int l = 0; l < o.layers; l++) s.scatter(name + std::to_string(l), every, [&](double x, double y, Rng& r) {
    const double a = r() * TAU, long_ = r.range(o.long_[0], o.long_[1]), up = (l + r()) / o.layers;
    const Rgb c = lit(near(r, o.colors, 0.16), 0.6 + 0.5 * up);
    const double bend = r.range(-0.12, 0.12), z = o.lift * up, h1 = z + r.range(-0.002, 0.005);
    for (int q = 0; q < (o.pairs ? 2 : 1); q++) s.blade({x, y, COS(a + q * 0.22) * long_, SIN(a + q * 0.22) * long_, bend + q * 0.03, o.wide, 0.5, z, h1, lit(c, 0.8), c, 0.1});
  });
}
}  // namespace

void sand(Sheet& s, const Sand& o) {
  const int n = s.n, lines = max(1, toInt(round(s.metres / o.every)));
  const double wander = o.wander, grain = o.grain;
  const Floats bend = s.noise("bend", 0.9, 2, 0.45, 0.6), fine = s.noise("fine", 0.18, 2), swell = s.noise("swell", 1.1, 3), amp = s.noise("amp", 0.7, 2), &g = s.grain(), dust = s.noise("dust", 0.03, 2, 0.8);
  Floats ripple(s.count);
  if (o.high > 0) for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double t = ((j + 0.5) / n) * lines + double(p) / n + (bend[i] * wander + fine[i] * 0.07 * wander) * (0.9 / o.every) * 0.35, f = t - floor(t);
    // a long slope up, a short one down, and round at the top
    const double up = f < 0.68 ? smooth(0, 0.68, f) : 1 - smooth(0.68, 1, f);
    ripple[i] = (up - 0.5) * clamp(0.75 + amp[i] * 0.9, 0.12, 1.3);
  }
  s.wash([&](int i) { return 0.5 + ripple[i] * 0.34 + swell[i] * 0.3 + dust[i] * 0.16 * grain + g[i] * 0.2 * grain; }, o.tones);
  s.raise([&](int i) { return ripple[i] * o.high + swell[i] * (0.01 + o.soft) + dust[i] * 0.0008 * grain + g[i] * 0.0006 * grain; });
  s.hollow = {0.02, 0.06}, s.bake = 0.35;
  if (!o.specks.empty()) s.scatter("speck", 0.07 / sqrt(o.many), [&](double x, double y, Rng& r) {
    double q = r.range(0.002, 0.007);
    if (r() < 0.06) q *= 2.4;
    s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1, 1.8), .turn = r() * TAU, .sides = 5, .lift = s.h[s.pixel(x, y)] - q * 0.3, .high = q, .color = near(r, o.specks, 0.15), .speck = 0.05}, r);
  });
}

void stones(Sheet& s, const Stones& o) {
  const Floats wave = s.noise("lie", 0.6, 2);
  soil(s, o.bed, {.lumps = 0.006, .crumbs = 1.4});
  s.hollow = {o.great * 0.16, o.great * 0.75};
  for (int l = 0; l < o.layers; l++) {
    const auto list = s.pack("stones" + std::to_string(l), o.great, o.small, o.pack);
    Rng r = s.rng("stone" + std::to_string(l));
    // (the small ones lie between and beneath)
    for (std::size_t q = list.size(); q-- > 0;) {
      const Sheet::Round& c = list[q];
      const double size = c.r, lift = (l - o.layers + 1) * o.great * 0.3 + wave[s.pixel(c.x, c.y)] * o.great * 0.25 - size * 0.35 * o.flat;
      s.chip({.x = c.x, .y = c.y, .r = size * (o.worn ? 1 : 1.12), .long_ = r.range(1, o.worn ? 1.28 : 1.5), .turn = r() * TAU, .sides = o.sides + r.int_(-1, 1), .worn = o.worn, .lift = lift, .high = size * o.flat * r.range(0.8, 1.25), .color = near(r, o.colors, 0.15), .speck = o.speck, .vein = o.vein && r() < 0.07 ? o.vein : Opt<Rgb>()}, r);
    }
  }
}

void cracks(Sheet& s, std::string_view name, const Cracks& o) {
  Rng r = s.rng(name);
  const auto run = [&](const auto& run, double x, double y, double a, double long_, double wide, int left) -> void {
    const double step = max(o.long_ / 14, s.px * 2);
    for (double q = 0; q < long_; q += step) {
      a += (r() - 0.5) * o.stray;
      const double dx = COS(a) * step, dy = SIN(a) * step, w0 = wide * (1 - q / long_), w1 = wide * (1 - min(1, (q + step) / long_));
      s.trace(x, y, dx, dy, 0, w0, w1, [&](int i, double c, double across, double) {
        const double f = c * (1 - across * across * 0.6);
        s.over(i, f * o.dark, o.color), s.h[i] -= o.deep * f * 0.6;
      });
      x += dx, y += dy;
      if (left > 0 && r() < o.fork) {
        const int side = r() < 0.5 ? 1 : -1;
        const double way = a + side * r.range(0.5, 1.2);
        run(run, x, y, way, (long_ - q) * r.range(0.3, 0.7), wide * 0.7, left - 1);
      }
    }
  };
  for (int q = 0; q < o.many; q++) {
    const double x = r() * s.metres, y = r() * s.metres, a = o.turn ? *o.turn + r.range(-0.35, 0.35) : r() * TAU, long_ = o.long_ * r.range(0.5, 1.2);
    run(run, x, y, a, long_, o.wide * r.range(0.6, 1.2), 2);
  }
}

namespace {
/** A boot's print, pressed in with its treads, and mud pushed up round it; `rag`: how ragged its rim is. */
void print(Sheet& s, const Floats& rag, double x, double y, double turn, double size, double deep) {
  const double ca = COS(turn), sa = SIN(turn);
  s.spot(x, y, size * 1.5, [&](int i, double dx, double dy) {
    const double u = (dx * ca + dy * sa) / size, v = abs(-dx * sa + dy * ca) / size, w = u > -0.2 ? 0.27 + 0.13 * SIN(clamp((u + 0.2) / 1.2) * 3) : 0.27 + 0.05 * SIN(clamp((-0.2 - u) / 0.8) * 3), end = abs(u) - 1 + w, off = end > 0 ? sqrt(end * end + v * v) - w : v - w, d = off + rag[i] * 0.05;
    const double tread = u * 5.5 - floor(u * 5.5), bar = abs(u + 0.2) > 0.1 ? smooth(0.55, 0.7, tread) * smooth(1, 0.85, tread) : 0;
    s.h[i] += deep * (0.5 * smooth(0.28, 0.02, d) * smooth(-0.06, 0.04, d) - smooth(0.03, -0.05, d) * (1 - bar * 0.4));
  });
}

struct Wet { double dark = 0.72, rough = 0.08, flat = 0.9, even = 0.02, damp = 0.6; };
/** Hollows filled to one level with water or wet: dark, flat and shining. `at` is how much of the square is wet, 0 to 1. */
void wet(Sheet& s, double at, const Wet& o = {}) {
  const Floats soft = s.blur(s.h, o.even);
  Floats some(512);
  for (int i = 0; i < 512; i++) some[i] = soft[(i * 127 * 131) % s.count];
  sort(some, [](double a, double b) { return a - b; });
  const double line = some[static_cast<int>(at * 511)], span = max(1e-4, some[500] - some[10]), left = 1 - o.dark;
  for (int i = 0; i < s.count; i++) {
    const double a = smooth(line + span * 0.07, line - span * 0.02, soft[i]), damp = smooth(line + span * 0.4, line, soft[i]);
    s.r[i] *= 1 - left * max(a, damp * 0.7), s.g[i] *= 1 - left * max(a, damp * 0.66), s.b[i] *= 1 - left * max(a, damp * 0.6);
    s.k[i] = lerp(lerp(s.k[i], s.k[i] * o.damp, damp), o.rough, a), s.h[i] = lerp(s.h[i], line, a * o.flat);
  }
}
/** Rows of tufts, as a crop is planted. */
void rows(Sheet& s, std::string_view name, double every, Call<void(double x, double y, Rng& r)> put, double loose = 0.25) {
  Rng r = s.rng(name);
  const int c = max(1, toInt(round(s.metres / every)));
  const double step = s.metres / c;
  for (int q = 0; q < c * c; q++) {
    const double x = ((q % c) + 0.5 + (r() - 0.5) * loose) * step, y = (q / c + 0.5 + (r() - 0.5) * loose) * step;
    put(x, y, r);
  }
}
struct Tufted { int blades; double long_, wide; Row tones; double lift = 0, spread = 0.12; };
/** One tuft: blades from a foot outward. */
void tuft(Sheet& s, double x, double y, Rng& r, const Tufted& o) {
  const int last = static_cast<int>(o.tones.size()) - 1;
  for (int q = 0; q < o.blades; q++) {
    const double a = r() * TAU, long_ = o.long_ * r.range(0.5, 1.1), f = r() * o.long_ * o.spread, t = (double(q) / o.blades) * last;
    const int e = min(last - 1, static_cast<int>(t));
    const double k = r.range(0.88, 1.12), warm = r.range(-0.05, 0.05), z = o.lift;
    const Rgb c = lit(mix(o.tones[e], o.tones[e + 1], t - e), k, warm);
    s.blade({x + COS(a) * f, y + SIN(a) * f, COS(a) * long_, SIN(a) * long_, r.range(-0.25, 0.25), o.wide * r.range(0.8, 1.2), 0.25, z + (double(q) / o.blades) * o.long_ * 0.2, z + o.long_ * r.range(0.2, 0.5), lit(c, 0.55), c, r() < 0.5 ? 0.16 : -0.16});
  }
}
/** Lengths drawn one after another, and what they come to. */
struct Cuts { List<double> of; double total = 0; };
Cuts cutsOf(Rng& r, int many, double lo, double hi) {
  Cuts c;
  for (int i = 0; i < many; i++) c.of.push_back(r.range(lo, hi)), c.total += c.of.back();
  return c;
}

struct Broken { const char* hue; Row stone, worn; Rgb vein; Row bed; };
/** Loose stone by what it broke from: fresh, worn by water (which brings some from elsewhere), and the finer stuff it lies in. */
List<Broken> BROKEN() {
  return {
    {"", row({"#857f73", "#968f82", "#726c62", "#a69e8f", "#645f57", "#8b7e6c", "#7f7970"}), row({"#8b8880", "#6c6a66", "#a39c8c", "#77695a", "#94806c", "#5a5c5c", "#b3aca0", "#7f7466", "#6f7672"}), {172, 166, 154}, row({"#3a3630", "#514a40", "#6a6152"})},
    {"red", row({"#8e4e34", "#a7664a", "#7a4230", "#b57c5c", "#6c3c2e", "#9a5f48", "#bd8c6e"}), row({"#945a42", "#7a4c3c", "#ae7c60", "#86685a", "#a4694c", "#66504a", "#bd9a80", "#8f7a6c"}), {206, 170, 146}, row({"#4a2a1e", "#633a28", "#7a4c35"})},
    {"gold", row({"#a98456", "#c29c6c", "#8f6d48", "#d0b184", "#7d5f42", "#b38d62", "#9c7a54"}), row({"#a88a62", "#8d7454", "#c4a982", "#94806a", "#b59468", "#7c6c58", "#d2bf9e", "#9c8a70"}), {224, 206, 174}, row({"#5c4630", "#77603f", "#927650"})},
    {"pale", row({"#b8b19e", "#cbc5b4", "#a39c88", "#d9d4c6", "#918a78", "#bfb6a0", "#aca592"}), row({"#b4ae9e", "#9a9484", "#cec8ba", "#a89c86", "#c0b49c", "#8a8880", "#dedace", "#a6a094"}), {236, 232, 222}, row({"#6a6353", "#857d6a", "#a0977f"})},
    {"dark", row({"#54514e", "#65615c", "#43413f", "#75706a", "#393735", "#5e574f", "#4d4b4a"}), row({"#565452", "#434242", "#6e6a65", "#5c5248", "#67605a", "#3b3d3f", "#807a72", "#4e4b48"}), {150, 146, 138}, row({"#262422", "#33302d", "#423e39"})},
  };
}
Row GREEN() { return row({"#2e4b20", "#46692c", "#60863c", "#789c4b", "#98b565"}); }
Row STRAW() { return row({"#a89a62", "#8f7f4c", "#c0b27c", "#7a6a42"}); }
Row LOAM() { return row({"#2c2418", "#3d3222", "#54462f"}); }

// ---- what grows
void grass(Sheet& s) { sward(s, {.long_ = 0.1, .wide = 0.0085, .tuft = 0.075, .blades = 11, .layers = 3, .tones = GREEN(), .dry = STRAW(), .dead = 0.09, .ground = LOAM()}); }
void meadow(Sheet& s) { sward(s, {.long_ = 0.2, .wide = 0.0095, .tuft = 0.12, .blades = 16, .layers = 4, .tones = row({"#354c1f", "#4f6b2d", "#6c8d41", "#88a150", "#acb468"}), .dry = STRAW(), .dead = 0.2, .ground = LOAM(), .lean = 0.4, .bend = 0.3}); }
void drygrass(Sheet& s) { sward(s, {.long_ = 0.17, .wide = 0.0085, .tuft = 0.12, .blades = 14, .layers = 3, .tones = row({"#6f5e36", "#98834c", "#b8a264", "#d2bd7e", "#e6d69e"}), .dry = row({"#8e8a50", "#a09a5c", "#7f6a42", "#eadcae"}), .dead = 0.25, .ground = row({"#6a5638", "#806848", "#9a8058"}), .lean = 0.3, .bend = 0.25}); }
void pasture(Sheet& s) {
  sward(s, {.long_ = 0.055, .wide = 0.0075, .tuft = 0.055, .blades = 9, .layers = 3, .tones = row({"#3e5e26", "#567f34", "#6f9945", "#85ab53", "#a0bf68"}), .dry = STRAW(), .dead = 0.07, .ground = LOAM(), .lean = 0.12});
  // clover among it: three round leaves with a pale mark
  const Floats patch = s.noise("clover", 0.28, 2);
  s.scatter("leaves", 0.05, [&](double x, double y, Rng& r) {
    if (patch[s.pixel(x, y)] < r.range(0, 0.35)) return;
    const double a = r() * TAU, q = r.range(0.007, 0.011);
    const Rgb c = lit(rgb("#6c8c48"), r.range(0.8, 1.1));
    for (int l = 0; l < 3; l++) s.chip({.x = x + COS(a + (l * TAU) / 3) * q, .y = y + SIN(a + (l * TAU) / 3) * q, .r = q, .turn = a, .sides = 6, .lift = 0.03, .high = 0.003, .color = c, .speck = 0.05}, r);
  });
}
void litter(Sheet& s) {
  soil(s, LOAM(), {.crumbs = 0.5});
  straws(s, "twig", 0.3, {.long_ = {0.1, 0.3}, .wide = 0.006, .colors = row({"#4a3a2a", "#6a5842", "#3a2c20"}), .layers = 1});
  fallen(s, {.every = 0.092, .long_ = {0.085, 0.14}, .wide = {0.042, 0.075}, .forms = {0, 0, 1, 1, 0, 2}, .colors = row({"#8a5a2e", "#6b4526", "#a3763f", "#7d4a24", "#94683c", "#5c4430", "#b08a52", "#7a5c40", "#9a5228"}), .layers = 4});
  // (wet and rotting where they lie deep, bleached where they are dry: what is left of them from a few paces off)
  const Floats damp = s.noise("damp", 0.9, 3);
  s.tint([&](int i) { return smooth(0, 0.45, damp[i]) * 0.55; }, {52, 38, 27}), s.tint([&](int i) { return smooth(-0.05, -0.5, damp[i]) * 0.3; }, {176, 146, 102});
}
void needles(Sheet& s) {
  soil(s, row({"#2a1d12", "#3d2b1c", "#513a26"}), {.crumbs = 0.6});
  s.hollow = {0.008, 0.03}, s.bake = 0.6;
  straws(s, "needle", 0.024, {.long_ = {0.06, 0.1}, .wide = 0.0048, .colors = row({"#7a5232", "#8f6540", "#5a3c26", "#a87e54", "#6f4a2e", "#46301f", "#8a6a4a", "#94582e"}), .layers = 3, .pairs = true});
  straws(s, "twig", 0.3, {.long_ = {0.08, 0.28}, .wide = 0.0085, .colors = row({"#6a5644", "#7f6b56", "#94826c"}), .layers = 1, .lift = 0.045});
  const Floats thin = s.noise("thin", 0.7, 3), green = s.noise("green", 0.5, 3);
  s.tint([&](int i) { return smooth(0, 0.45, thin[i]) * 0.55; }, {40, 28, 19}), s.tint([&](int i) { return smooth(-0.05, -0.5, thin[i]) * 0.35; }, {168, 124, 84}), s.tint([&](int i) { return smooth(0.2, 0.5, green[i]) * 0.55; }, {70, 84, 34});
}
void moss(Sheet& s) {
  const Floats a = s.noise("swell", 0.5, 3), wx = s.noise("wx", 0.14, 3), wy = s.noise("wy", 0.14, 3), big = s.flakes("cushion", 0.2, {.tip = 0.2, .cup = -0.6, .bend = {&wx, &wy, 0.06}}), small = s.flakes("head", 0.055, {.tip = 0.25, .cup = -0.6, .bend = {&wy, &wx, 0.02}}), f = s.noise("fuzz", 0.02, 2, 0.7), dry = s.noise("dry", 0.4, 3);
  s.raise([&](int i) { return max(-0.02, big[i]) * 0.4 + small[i] * 0.5 + a[i] * 0.012 + f[i] * 0.004; });
  s.wash([&](int i) { return max(0.26, 0.54 + big[i] * 3.4 + small[i] * 9 + a[i] * 0.2) + f[i] * 0.25; }, row({"#2f3c14", "#42541e", "#556b28", "#6f8436", "#929c4c"}));
  s.tint([&](int i) { return smooth(0.05, 0.5, dry[i]) * 0.5; }, {140, 124, 60});
  // each stem a small star of leaves
  s.scatter("star", 0.016, [&](double x, double y, Rng& r) {
    const int i = s.pixel(x, y);
    const double t = r() * TAU, z = s.h[i];
    const Rgb c = lit({s.r[i], s.g[i], s.b[i]}, r.range(0.9, 1.5), 0.03);
    for (int q = 0; q < 4; q++) s.blade({x, y, COS(t + q * 1.6) * 0.01, SIN(t + q * 1.6) * 0.01, 0.1, 0.0036, 0.3, z + 0.002, z + 0.005, lit(c, 0.8), c});
  });
  s.hollow = {0.01, 0.045}, s.bake = 0.3;
}
void heath(Sheet& s) {
  sward(s, {.long_ = 0.09, .wide = 0.007, .tuft = 0.09, .blades = 9, .layers = 2, .tones = row({"#3a3220", "#5a4c2e", "#74683c", "#8a7f4c"}), .dry = row({"#a08c5c", "#7a5c3a"}), .dead = 0.25, .ground = row({"#2a2118", "#3c3022", "#4e3f2c"})});
  // heather: stems with scales of leaves, and here and there its flowers
  const Floats patch = s.noise("heather", 0.36, 5, 0.75);
  const Row flowers = row({"#94607c", "#a87490", "#7c4a68"}), scales = row({"#5f5c34", "#6e6a3c", "#4a4626"});
  for (int l = 0; l < 2; l++) s.scatter("heather" + std::to_string(l), 0.055, [&](double x, double y, Rng& r) {
    const double p = patch[s.pixel(x, y)];
    if (p < r.range(-0.4, 0)) return;
    const double t = r() * TAU;
    const bool bloom = r() < 0.16 + p * 1.1;
    for (int q = 0; q < 5; q++) {
      const double a = t + (q / 5.0) * TAU + r.range(-0.4, 0.4), long_ = r.range(0.03, 0.06);
      const Rgb c = lit(rgb("#4c4a2a"), r.range(0.8, 1.3));
      s.blade({x, y, COS(a) * long_, SIN(a) * long_, r.range(-0.2, 0.2), 0.009, 0.6, 0.03, 0.055, lit(c, 0.6), c});
      for (int w = 0; w < 3; w++) s.chip({.x = x + COS(a) * long_ * (0.5 + w * 0.22), .y = y + SIN(a) * long_ * (0.5 + w * 0.22), .r = r.range(0.0045, 0.0075), .turn = a, .sides = 5, .lift = 0.052, .high = 0.006, .color = near(r, bloom ? flowers : scales, 0.12), .speck = 0.05}, r);
    }
  });
}
void lichen(Sheet& s) {
  sward(s, {.long_ = 0.05, .wide = 0.007, .tuft = 0.07, .blades = 8, .layers = 2, .tones = row({"#5a5e38", "#7f824c", "#9c9c60", "#b2ae74"}), .dry = row({"#a0683e", "#8c5432", "#b0a068"}), .dead = 0.3, .ground = row({"#3e3524", "#55492f", "#6b5d40"}), .lean = 0.1});
  const Floats patch = s.noise("patch", 0.3, 3), red = s.noise("red", 0.34, 3), &g = s.grain();
  const Row shrubs = row({"#8c4230", "#a5583a", "#6e4a2c", "#7a6a34"}), cushions = row({"#b8b890", "#a6a67e", "#c6c49c"}), stone = row({"#7c7568", "#8a8272", "#6c665a", "#958a78"}), crusts = row({"#9c9a80", "#858568", "#a88d4c", "#5a564a"});
  // the leaves of dwarf shrubs, red already, and reindeer lichen in pale cushions
  s.scatter("shrub", 0.026, [&](double x, double y, Rng& r) {
    if (red[s.pixel(x, y)] < r.range(0, 0.3)) return;
    s.chip({.x = x, .y = y, .r = r.range(0.006, 0.011), .long_ = 1.4, .turn = r() * TAU, .sides = 6, .lift = 0.03, .high = 0.004, .color = near(r, shrubs, 0.15), .speck = 0.04}, r);
  });
  s.scatter("cushion", 0.036, [&](double x, double y, Rng& r) {
    if (patch[s.pixel(x, y)] < r.range(0, 0.22)) return;
    const Rgb c = near(r, cushions, 0.08);
    const double t = r() * TAU;
    for (int q = 0; q < 9; q++) {
      const double a = t + q * 2.4, f = 0.02 * sqrt(q / 9.0);
      s.blade({x + COS(a) * f, y + SIN(a) * f, COS(a) * 0.012, SIN(a) * 0.012, r.range(-0.3, 0.3), 0.005, 0.8, 0.03, 0.045 - f * 0.6, lit(c, 0.62), lit(c, r.range(0.9, 1.1))});
    }
  });
  s.scatter("stone", 0.42, [&](double x, double y, Rng& r) {
    if (r() < 0.45) return;
    const double q = r.range(0.03, 0.085);
    const Rgb c = near(r, stone, 0.06);
    s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1, 1.4), .turn = r() * TAU, .sides = 7, .lift = 0, .high = q * 0.75, .color = c, .speck = 0.14}, r);
    for (int w = 0; w < 7; w++) {
      const double a = r() * TAU, f = q * 0.7 * sqrt(r()), px = x + COS(a) * f, py = y + SIN(a) * f, z = r.range(0.006, 0.02);
      const Rgb lc = near(r, crusts, 0.06);
      s.spot(px, py, z, [&](int i, double dx, double dy) { s.over(i, clamp((z - sqrt(dx * dx + dy * dy)) / s.px + 0.3 + g[i] * 0.4) * 0.55, lc, 1 + g[i] * 0.1); });
    }
  });
}
void jungle(Sheet& s) {
  soil(s, row({"#211a10", "#33291a", "#463a24"}), {.crumbs = 0.8});
  straws(s, "root", 0.42, {.long_ = {0.3, 0.7}, .wide = 0.016, .colors = row({"#4a3a26", "#3a2e1e", "#5c4a32"}), .layers = 1});
  fallen(s, {.every = 0.15, .long_ = {0.13, 0.25}, .wide = {0.06, 0.11}, .forms = {0, 0, 2, 0}, .colors = row({"#5c4526", "#44351f", "#6e5430", "#3a3420", "#7c6238", "#4c4a26", "#4a3622"}), .layers = 3, .curl = 0.5});
  const Floats green = s.noise("green", 0.7, 2);
  const Row fresh = row({"#48602c", "#3a5022", "#5c6e34"});
  s.scatter("green", 0.12, [&](double x, double y, Rng& r) {
    if (green[s.pixel(x, y)] > r.range(0, 0.5)) leaf(s, x, y, r, {.long_ = r.range(0.08, 0.17), .wide = 0.07, .form = 0, .color = near(r, fresh, 0.14), .lift = 0.05, .curl = 0.3});
  });
  for (F32& k : s.k) k = 0.5 + k * 0.4;
}

// ---- bare earth, and what is worked
void dirt(Sheet& s) {
  soil(s, row({"#4c3a26", "#64502f", "#75603f", "#8a7452"}), {.crumbs = 1.3, .stones = 1, .stone = row({"#8a7d68", "#7a6a54", "#9a8c74", "#6a6050"})});
  straws(s, "straw", 0.24, {.long_ = {0.03, 0.09}, .wide = 0.004, .colors = row({"#a4916a", "#5a4630", "#8a7550"}), .layers = 1, .lift = 0.01});
  cracks(s, "crack", {.many = 5, .long_ = 0.6, .wide = 0.007, .deep = 0.006, .color = rgb("#3a2b1c"), .dark = 0.6});
}
void redearth(Sheet& s) {
  soil(s, row({"#6e3520", "#8a4729", "#a25a35", "#b87248"}), {.crumbs = 1.6, .stones = 1.4, .stone = row({"#7a3c24", "#a0603c", "#5e2f20", "#b88058"})});
  cracks(s, "crack", {.many = 9, .long_ = 0.7, .wide = 0.008, .deep = 0.008, .color = rgb("#4a2114"), .dark = 0.7});
}
void mud(Sheet& s) {
  const Floats a = s.noise("swell", 0.55, 3, 0.45), d = s.noise("fine", 0.05, 3, 0.6), c = s.noise("clot", 0.13, 3, 0.6);
  s.wash([&](int i) { return 0.5 + a[i] * 0.16 + c[i] * 0.3 + d[i] * 0.4; }, row({"#352820", "#4a3a2a", "#5c4936", "#705c45"}));
  s.raise([&](int i) { return a[i] * 0.026 + c[i] * 0.011 + d[i] * 0.005; });
  // trodden while it was soft: slots of every size, with what they pushed out standing round them
  s.scatter("slot", 0.13, [&](double x, double y, Rng& r) {
    const int at = s.pixel(x, y);
    if (a[at] + c[at] * 0.6 > r.range(-0.25, 0.3)) return;
    const double q = 0.03 + 0.07 * r(), t = r() * TAU, ca = COS(t), sa = SIN(t), long_ = r.range(1, 1.8), deep = q * r.range(0.1, 0.2);
    s.spot(x, y, q * long_ * 2, [&](int i, double dx, double dy) {
      const double u = (dx * ca + dy * sa) / long_, v = -dx * sa + dy * ca, f = sqrt(u * u + v * v) / q + c[i] * 0.5 + d[i] * 0.3;
      s.h[i] += deep * (0.5 * smooth(1.9, 1.15, f) * smooth(0.8, 1.15, f) - smooth(1.1, 0.35, f));
    });
  });
  s.scatter("grit", 0.1, [&](double x, double y, Rng& r) {
    const double q = r.range(0.003, 0.008);
    const int i = s.pixel(x, y);
    s.chip({.x = x, .y = y, .r = q, .turn = r() * TAU, .sides = 5, .lift = s.h[i] - q * 0.4, .high = q, .color = lit({s.r[i], s.g[i], s.b[i]}, r.range(1, 1.5)), .speck = 0.05}, r);
  });
  s.hollow = {0.02, 0.08}, wet(s, 0.24, {.dark = 0.7, .even = 0.012});
}
void cracked(Sheet& s) {
  const Floats wx = s.noise("wx", 0.16, 3), wy = s.noise("wy", 0.16, 3), a = s.noise("dust", 0.3, 4, 0.6), f = s.noise("fine", 0.03, 2), &gr = s.grain();
  const Cells c = s.cells("plate", 0.33, {.even = 2, .bend = {&wx, &wy, 0.05}}), d = s.cells("split", 0.15, {.even = 1, .bend = {&wy, &wx, 0.035}});
  Rng tone = s.rng("tone");
  Floats t(c.count), split(c.count);
  for (F32& v : t) v = tone.range(-0.13, 0.13);
  for (F32& v : split) v = tone.range(-0.3, 1);
  s.wash([&](int i) { return 0.5 + a[i] * 0.4 + f[i] * 0.16 + gr[i] * 0.07 + t[c.id[i]] + 0.2 * clamp(1 - c.edge[i] / 0.05); }, row({"#7a6549", "#94795a", "#a68c6b", "#bfa886"}));
  const Rgb dark = rgb("#3f3122");
  for (int i = 0; i < s.count; i++) {
    const double e = c.edge[i], w = 0.0085 + 0.005 * a[i], g = d.edge[i], fine = split[c.id[i]] * smooth(0.0065, 0.0005, g), deep = max(smooth(w + 0.004, w * 0.45, e), fine * 0.75 * smooth(0.004, 0.02, e));
    s.h[i] = 0.008 * a[i] + 0.0012 * f[i] + 0.016 * clamp(1 - e / 0.06) * clamp(1 - e / 0.06) + 0.003 * clamp(1 - g / 0.03) - deep * 0.034;
    s.over(i, deep * 0.92, dark), s.k[i] = 0.9;
  }
  s.hollow = {0.012, 0.03}, s.bake = 0.3;
}
void peat(Sheet& s) {
  soil(s, row({"#1c1410", "#2c2017", "#3d2e20", "#524030"}), {.lumps = 0.022, .crumbs = 1.6});
  straws(s, "fibre", 0.045, {.long_ = {0.03, 0.1}, .wide = 0.004, .colors = row({"#4c3826", "#6a5238", "#33261a", "#7d6748"}), .layers = 2});
  for (F32& k : s.k) k = 0.92;
  s.hollow = {0.012, 0.05}, wet(s, 0.2, {.dark = 0.78, .rough = 0.12, .flat = 0.8, .even = 0.05, .damp = 0.95});
}
void track(Sheet& s) {
  soil(s, row({"#6b573d", "#7f6a4c", "#927b5a", "#a68f6c"}), {.lumps = 0.007, .crumbs = 0.7, .stones = 2.2, .stone = row({"#9a8c74", "#857760", "#a89a82", "#766a58"}), .rough = 0.45});
  Rng r = s.rng("prints");
  const Floats rag = s.noise("press", 0.07, 2);
  for (int q = 0; q < 9; q++) {
    const double x = r() * s.metres, y = r() * s.metres, turn = r() * TAU;
    print(s, rag, x, y, turn, r.range(0.12, 0.145), 0.004);
  }
  straws(s, "straw", 0.3, {.long_ = {0.03, 0.08}, .wide = 0.004, .colors = row({"#b3a27a", "#6a5638"}), .layers = 1, .lift = 0.006});
}
void plough(Sheet& s) {
  const int n = s.n, lines = max(2, toInt(round(s.metres / 0.3)));
  const Floats wob = s.noise("wob", 0.5, 3), lump = s.noise("lump", 0.09, 4, 0.6);
  Floats prof(s.count);
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double t = ((j + 0.5) / n) * lines + wob[i] * 0.16, f = t - floor(t);
    // the slice the share turned over lies up to one side
    prof[i] = f < 0.62 ? smooth(0, 0.62, f) : smooth(1, 0.62, f);
  }
  s.wash([&](int i) { return prof[i] * 0.55 + lump[i] * 0.4 + 0.2; }, row({"#33241a", "#4a3523", "#604630", "#785b40"}));
  s.raise([&](int i) { return prof[i] * 0.075 + lump[i] * 0.022; });
  const auto clods = [&](const char* name, double every, double size) {
    s.scatter(name, every, [&](double x, double y, Rng& r) {
      const int i = s.pixel(x, y);
      const double q = size * r.range(0.6, 1.5);
      if (prof[i] > r() * 0.8) s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1, 1.5), .turn = r() * TAU, .sides = 6, .worn = r() < 0.5, .lift = s.h[i] - q * 0.4, .high = q * 1.1, .color = lit({s.r[i], s.g[i], s.b[i]}, r.range(0.9, 1.3)), .speck = 0.12}, r);
    });
  };
  clods("clod", 0.075, 0.02), clods("crumb", 0.036, 0.009);
  straws(s, "stubble", 0.16, {.long_ = {0.04, 0.11}, .wide = 0.005, .colors = row({"#b09a68", "#8c7850"}), .layers = 1, .lift = 0.08});
  s.hollow = {0.015, 0.09};
}
void wheat(Sheet& s) {
  sward(s, {.long_ = 0.16, .wide = 0.007, .tuft = 0.1, .blades = 10, .layers = 2, .tones = row({"#a5893f", "#b89c4a", "#c8ac55", "#d6bf6c"}), .dry = row({"#d8c67e", "#a69c48"}), .dead = 0.2, .ground = row({"#6f5830", "#84693a"}), .lean = 0.6});
  const Floats gust = s.noise("gust", 0.9, 2);
  const Row ripe = row({"#cdac50", "#d8bd66", "#bd9b43", "#c7a957"});
  for (int l = 0; l < 2; l++) s.scatter("ear" + std::to_string(l), 0.07, [&](double x, double y, Rng& r) {
    // an ear: two rows of grains, and the beard that stands out from them
    const double a = 0.9 + gust[s.pixel(x, y)] * 0.9 + r.range(-0.4, 0.4), dx = COS(a), dy = SIN(a), long_ = r.range(0.085, 0.115), z = 0.07 + l * 0.02;
    const Rgb c = lit(near(r, ripe, 0.1), 0.88 + l * 0.13);
    for (int q = 0; q < 8; q++) {
      const double f = (q / 7.0) * long_;
      const int d = q % 2 ? 1 : -1;
      s.blade({x + dx * f, y + dy * f, (dx + dy * d * 0.55) * 0.05, (dy - dx * d * 0.55) * 0.05, 0.05 * d, 0.0026, 0.3, z, z + 0.012, c, lit(c, 1.2)});
    }
    for (int q = 0; q < 8; q++) {
      const double f = (q / 7.0) * long_, w = 0.0098 * (1 - (q / 9.0) * 0.5);
      const int d = q % 2 ? 1 : -1;
      s.chip({.x = x + dx * f - dy * d * w * 0.6, .y = y + dy * f + dx * d * w * 0.6, .r = w, .long_ = 1.7, .turn = a - d * 0.35, .sides = 6, .lift = z, .high = 0.007, .color = lit(c, r.range(0.85, 1.1)), .speck = 0.04}, r);
    }
  });
  s.hollow = {0.02, 0.05}, s.bake = 0.12;
}
void paddy(Sheet& s) {
  const Floats a = s.noise("swell", 0.6, 3), d = s.noise("fine", 0.05, 2);
  s.wash([&](int i) { return 0.5 + a[i] * 0.5 + d[i] * 0.2; }, row({"#3f4a2a", "#525c34", "#666a42"}));
  s.raise([&](int i) { return a[i] * 0.012 + d[i] * 0.002; }), wet(s, 0.8, {.dark = 0.9, .rough = 0.05});
  const Tufted hill{.blades = 46, .long_ = 0.165, .wide = 0.0105, .tones = row({"#4c702e", "#628c38", "#7ba44a", "#9abb64"}), .lift = 0.03};
  rows(s, "hill", 0.2, [&](double x, double y, Rng& r) { tuft(s, x, y, r, hill); }, 0.4);
  s.hollow = {0.012, 0.05};
}

// ---- sand and loose stone
void sandy(Sheet& s) { sand(s, {.tones = row({"#a8905f", "#c1a878", "#d4be94", "#e6d5b2"}), .every = 0.16, .high = 0.006, .wander = 0.65, .specks = row({"#e9dfc8", "#8a7455", "#f2ece0", "#a58a62", "#6b5a48"}), .many = 1.2}); }
void dune(Sheet& s) { sand(s, {.tones = row({"#b0793f", "#cc985a", "#dcb177", "#edcb98"}), .every = 0.125, .high = 0.011, .wander = 0.55, .grain = 0.7}); }
void coral(Sheet& s) {
  sand(s, {.tones = row({"#d0c19c", "#e4d7b8", "#f0e7d0", "#faf5e8"}), .every = 0.2, .high = 0.004, .wander = 1, .specks = row({"#fbf6ec", "#e8c9b0", "#d9b0a0", "#cbbd9a", "#fffdf6"}), .many = 3});
  const Row bits = row({"#f4ece0", "#e6d6c6", "#eccfc2"});
  s.scatter("bit", 0.16, [&](double x, double y, Rng& r) {
    // broken sticks of coral, and a shell now and then
    const double a = r() * TAU, long_ = r.range(0.012, 0.045), z = s.h[s.pixel(x, y)];
    const Rgb c = near(r, bits, 0.05);
    s.blade({x, y, COS(a) * long_, SIN(a) * long_, r.range(-0.2, 0.2), r.range(0.006, 0.011), 0.8, z + 0.003, z + 0.004, c, lit(c, 1.05)});
    if (r() < 0.4) s.blade({x + COS(a) * long_ * 0.5, y + SIN(a) * long_ * 0.5, COS(a + 0.9) * long_ * 0.5, SIN(a + 0.9) * long_ * 0.5, 0, 0.006, 0.8, z + 0.003, z + 0.004, c, c});
  });
}
void blacksand(Sheet& s) {
  sand(s, {.tones = row({"#232120", "#343130", "#454140", "#5c5754"}), .every = 0.18, .high = 0.005, .wander = 0.9, .grain = 1.5, .specks = row({"#6a6460", "#2a2624", "#8a827a", "#4a3a34", "#1c1a1a"}), .many = 3});
  // glass in it that catches the light
  const Floats& g = s.grain();
  for (int i = 0; i < s.count; i++) if (g[i] > 1.02) s.over(i, 0.5, {150, 148, 150}), s.k[i] = 0.25;
}
void wetsand(Sheet& s) {
  sand(s, {.tones = row({"#746347", "#8a7654", "#9a8663", "#ac9976"}), .every = 0.11, .high = 0.0055, .wander = 0.8, .grain = 0.7, .specks = row({"#d9ccb0", "#5c4c38", "#efe6d4", "#7a684c"}), .many = 0.8, .soft = 0.012});
  // casts that worms leave
  s.scatter("worm", 0.55, [&](double x, double y, Rng& r) {
    const int i = s.pixel(x, y);
    const Rgb c = lit({s.r[i], s.g[i], s.b[i]}, 1.08);
    const double z = s.h[i];
    for (int q = 0; q < 9; q++) {
      const double a = r() * TAU, f = r() * 0.016;
      s.blade({x + COS(a) * f, y + SIN(a) * f, COS(a + 1.7) * 0.02, SIN(a + 1.7) * 0.02, 0.35, 0.0055, 0.9, z + 0.002 + q * 0.0008, z + 0.003 + q * 0.0008, lit(c, 0.85), c});
    }
  });
  wet(s, 0.42, {.dark = 0.8, .rough = 0.07, .flat = 0.75});
}
void streambed(Sheet& s) {
  stones(s, {.great = 0.085, .small = 0.012, .colors = row({"#77705e", "#5f5b4e", "#8a8270", "#6b6048", "#4f5046", "#948a74"}), .bed = row({"#3a362b", "#4f4a3a", "#665f4a"}), .flat = 0.55, .pack = {.close = 0.95}, .layers = 1, .sides = 7});
  const Floats silt = s.noise("silt", 0.4, 3), slime = s.noise("slime", 0.3, 3), top = s.blur(s.h, 0.05), &g = s.grain();
  for (int i = 0; i < s.count; i++) {
    const double low = smooth(0.012, -0.012, s.h[i] - top[i] - silt[i] * 0.022);
    s.over(i, low * 0.8, {112, 103, 80}, 1 + g[i] * 0.09), s.h[i] += (top[i] - 0.004 - s.h[i]) * low * 0.75;
    s.over(i, smooth(0, 0.5, slime[i]) * 0.55 * (1 - low * 0.6), {84, 92, 52}, 1 + g[i] * 0.1);
  }
}

// ---- burnt, dried, and of no world of ours
void ash(Sheet& s) {
  // it falls as snow does, soft and in drifts, pale where it burnt out and dark where it did not
  const Floats a = s.noise("drift", 0.6, 3, 0.5, 0.26), d = s.noise("down", 0.06, 4, 0.66), w = s.noise("white", 0.42, 5, 0.62), &g = s.grain(), f = s.flakes("crust", 0.05, {.tip = 0.35, .cup = 0.2});
  s.wash([&](int i) { return 0.5 + a[i] * 0.42 + d[i] * 0.34 + g[i] * 0.06; }, row({"#54504d", "#64605d", "#75716d", "#87837e"}));
  s.raise([&](int i) { return a[i] * 0.034 + d[i] * 0.009 + f[i] * 0.012 * smooth(-0.1, 0.3, w[i]) + g[i] * 0.0004; });
  s.tint([&](int i) { return smooth(0.05, 0.5, w[i] + d[i] * 0.2) * 0.55; }, rgb("#a09b96")), s.tint([&](int i) { return smooth(-0.12, -0.5, w[i] + d[i] * 0.25) * 0.72; }, rgb("#383432"));
  const Row coals = row({"#2a2625", "#3b3533", "#1f1c1c", "#4b4643"});
  s.scatter("coal", 0.06, [&](double x, double y, Rng& r) {
    // what is left of the wood lies where it burnt
    const int i = s.pixel(x, y);
    double q = r.range(0.004, 0.02);
    q *= 0.5 + r();
    if (w[i] > r.range(-0.62, -0.02)) return;
    s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1.1, 2.4), .turn = r() * TAU, .sides = 6, .lift = s.h[i] - q * 0.55, .high = q * 0.9, .color = near(r, coals, 0.12), .speck = 0.14}, r);
  });
  straws(s, "char", 0.75, {.long_ = {0.06, 0.22}, .wide = 0.01, .colors = row({"#26211f", "#342d2a"}), .layers = 1, .lift = 0.012}), s.bake = 0.3;
}
void salt(Sheet& s) {
  const Floats wx = s.noise("wx", 0.3, 3), wy = s.noise("wy", 0.3, 3), a = s.noise("swell", 0.4, 4, 0.6), d = s.noise("crystal", 0.045, 3, 0.75), dirt = s.noise("dirt", 0.8, 2), &g = s.grain();
  const Cells c = s.cells("plate", 0.62, {.even = 3, .bend = {&wx, &wy, 0.1}});
  for (int i = 0; i < s.count; i++) {
    const double e = c.edge[i], w = 0.028 * (1 + a[i] * 0.9), up = smooth(w * 1.9, w * 0.35, e), split = smooth(0.007, 0.001, e);
    s.h[i] = up * 0.024 * (1 + d[i] * 0.9) + d[i] * 0.004 + a[i] * 0.005 - split * 0.012;
    s.over(i, 1, mix({196, 184, 160}, {250, 246, 238}, clamp(0.5 + a[i] * 0.45 + d[i] * 0.4 + up * 0.35 + g[i] * 0.07 - max(0, dirt[i]) * 0.35))), s.over(i, split * 0.5, {150, 132, 108});
    s.k[i] = 0.75 - 0.25 * up;
  }
  s.hollow = {0.015, 0.05}, s.bake = 0.3;
}
void regolith(Sheet& s) {
  soil(s, row({"#665c56", "#7d726b", "#90857d", "#a59a91"}), {.lumps = 0.012, .crumbs = 1.2, .stones = 1.6, .stone = row({"#8f857c", "#a59b92", "#6c625c", "#7d746c"}), .rough = 0.5});
  // small falls from the sky: a bowl with a rim
  s.scatter("pit", 0.36, [&](double x, double y, Rng& r) {
    const double w = r(), q = 0.016 + 0.13 * w * w * w * w;
    s.spot(x, y, q * 1.9, [&](int i, double dx, double dy) {
      const double f = sqrt(dx * dx + dy * dy) / q, bowl = f < 1 ? -(1 - f * f) * 0.32 : 0, rim = 0.12 * smooth(1.9, 1.02, f) * smooth(0.7, 1, f);
      s.h[i] += q * (bowl + rim), s.over(i, clamp(rim * 3), {172, 162, 152}, 1), s.over(i, clamp(-bowl) * 0.5, {100, 90, 84});
    });
  });
  s.hollow = {0.012, 0.06};
}
void rust(Sheet& s) {
  sand(s, {.tones = row({"#7c4228", "#974f30", "#b06a45", "#c98a62"}), .every = 0.24, .high = 0.007, .wander = 1.2, .specks = row({"#5c3022", "#8a4a30", "#c08a68", "#46281f"}), .many = 2.2});
  const Row broken = row({"#6e3c2a", "#8a5238", "#54302a", "#9a6a50"});
  s.scatter("stone", 0.3, [&](double x, double y, Rng& r) {
    const double q = r.range(0.012, 0.05);
    if (r() < 0.75) s.chip({.x = x, .y = y, .r = q, .long_ = r.range(1, 1.5), .turn = r() * TAU, .sides = 6, .worn = false, .lift = s.h[s.pixel(x, y)] - q * 0.35, .high = q * 0.8, .color = near(r, broken, 0.12), .speck = 0.1}, r);
  });
  s.hollow = {0.02, 0.06};
}
void seabed(Sheet& s) {
  sand(s, {.tones = row({"#746e54", "#8c8668", "#a09a7c", "#b8b294"}), .every = 0.22, .high = 0.014, .wander = 1, .specks = row({"#c9c2a8", "#5a5644", "#e2dac6", "#6e664e"}), .many = 1.5, .soft = 0.01});
  const Floats patch = s.noise("weed", 1, 2);
  const Tufted weed{.blades = 7, .long_ = 0.13, .wide = 0.009, .tones = row({"#39452a", "#52603a", "#6d7a48", "#808a54"}), .lift = 0.01, .spread = 0.2};
  s.scatter("weed", 0.1, [&](double x, double y, Rng& r) { if (patch[s.pixel(x, y)] > 0.1) tuft(s, x, y, r, weed); });
  s.hollow = {0.02, 0.07};
}
void reef(Sheet& s) {
  const int count = s.count;
  const double px = s.px;
  const Floats a = s.noise("swell", 0.3, 4, 0.55), maze = s.noise("maze", 0.075, 2, 0.35), crust = s.noise("crust", 0.6, 3), b = s.noise("bump", 0.06, 3, 0.65);
  const Cells knob = s.cells("knob", 0.045, {.even = 1});
  soil(s, row({"#7c6c58", "#9a8a70", "#b6a588", "#cbbd9f"}), {.crumbs = 1.4});
  s.raise([&](int i) { return a[i] * 0.05 + b[i] * 0.012; }), s.tint([&](int i) { return smooth(0.05, 0.5, crust[i]) * 0.55; }, {158, 104, 104}), s.tint([&](int i) { return smooth(-0.1, -0.5, crust[i]) * 0.5; }, {112, 112, 76});
  const auto list = s.pack("heads", 0.3, 0.05, {.close = 0.98, .tries = 1.4});
  Rng r = s.rng("heads");
  const Row kinds = row({"#a88462", "#ac7a68", "#968560", "#b99a78", "#94727a", "#ab8f84", "#86876a", "#c0a88c"});
  for (std::size_t q = list.size(); q-- > 0;) {
    const Sheet::Round& c = list[q];
    const int kind = r.int_(0, 3);
    const Rgb col = near(r, kinds, 0.08);
    const double z = r() * 0.05;
    const int slide = r.int_(0, count - 1);
    const double turn = r() * TAU, long_ = r.range(0.7, 1), ca = COS(turn), sa = SIN(turn);
    if (kind == 3) {
      // staghorn: sticks that fork outward, pale at the tips
      const Rgb foot = lit(col, 0.6), tip = lit(mix(col, {236, 222, 196}, 0.45), 1.05);
      for (int w = 0, many = toInt(round(9 + c.r * 60)); w < many; w++) {
        const double t = r() * TAU, f = sqrt(r()) * c.r * 0.6, l = r.range(0.04, 0.09), x = c.x + COS(t) * f, y = c.y + SIN(t) * f, u = t + r.range(-0.7, 0.7);
        s.blade({x, y, COS(u) * l, SIN(u) * l, r.range(-0.15, 0.15), 0.017, 0.65, z + 0.03, z + 0.09, foot, tip, 0.12});
      }
      continue;
    }
    s.spot(c.x, c.y, c.r * 1.5, [&](int i, double dx, double dy) {
      const int w = (i + slide) % count;
      const double u = (dx * ca + dy * sa) / long_, v = -dx * sa + dy * ca, f = sqrt(u * u + v * v) / c.r + a[w] * 0.75 + b[w] * 0.16, e = clamp(((1 - f) * c.r) / px + 0.5);
      if (e <= 0) return;
      const double dome = sqrt(max(0, 1 - max(0, f) * max(0, f))), t = abs(maze[w]), up = kind == 0 ? smooth(0.02, 0.2, t) : kind == 1 ? clamp(knob.edge[w] / 0.016) : clamp(0.55 + b[w] * 0.7);
      s.over(i, e, col, 0.62 + 0.26 * dome + 0.3 * up + a[w] * 0.15), s.h[i] += (z + dome * c.r * 0.5 + up * 0.011 + b[w] * 0.008 - s.h[i]) * e;
    });
  }
  s.hollow = {0.015, 0.1};
}
void mycelium(Sheet& s) {
  const Floats a = s.noise("swell", 0.45, 3), d = s.noise("pore", 0.05, 2, 0.6), wx = s.noise("wx", 0.35, 2), wy = s.noise("wy", 0.35, 2);
  const Cells c = s.cells("net", 0.42, {.even = 1, .bend = {&wx, &wy, 0.14}}), f = s.cells("fine", 0.13, {.even = 1, .bend = {&wy, &wx, 0.06}});
  s.wash([&](int i) { return 0.45 + a[i] * 0.5 + d[i] * 0.35; }, row({"#3e2442", "#5e3860", "#7d4e7c", "#926a90"}));
  s.raise([&](int i) { return a[i] * 0.03 + max(0, d[i]) * 0.01; });
  // threads that run together into cords, and at the knots something that shines a little
  for (int i = 0; i < s.count; i++) {
    const double cord = smooth(0.02 + a[i] * 0.01, 0.003, c.edge[i]), thread = smooth(0.0075, 0.001, f.edge[i]) * clamp(0.65 + a[i]);
    s.over(i, thread * 0.75, {176, 140, 178}), s.over(i, cord * 0.85, {206, 178, 200}, 0.8 + 0.25 * cord), s.h[i] += max(cord * 0.02, thread * 0.006), s.k[i] = 0.8 - 0.4 * cord;
  }
  const Row shining = row({"#4e8f92", "#5fb0a8", "#3f7a88"});
  s.scatter("bud", 0.17, [&](double x, double y, Rng& r) {
    const double q = r.range(0.006, 0.02);
    const Rgb c = near(r, shining, 0.12);
    s.chip({.x = x, .y = y, .r = q, .turn = r() * TAU, .sides = 8, .lift = s.h[s.pixel(x, y)], .high = q * 0.9, .color = c, .speck = 0.04}, r);
    s.spot(x, y, q * 0.45, [&](int i, double dx, double dy) { s.over(i, clamp(1 - sqrt(dx * dx + dy * dy) / (q * 0.45)) * 0.7, {190, 236, 220}); });
  });
  s.hollow = {0.015, 0.07};
}

// ---- what is laid by hand
void asphalt(Sheet& s) {
  const Floats a = s.noise("wear", 0.9, 3), d = s.noise("fine", 0.05, 3, 0.8), &g = s.grain();
  s.wash([&](int i) { return 0.5 + a[i] * 0.22 + d[i] * 0.2 + g[i] * 0.3; }, row({"#2f2f32", "#414144", "#4e4e51", "#66655f"}));
  s.raise([&](int i) { return a[i] * 0.004 + d[i] * 0.0022 + g[i] * 0.0022; });
  const Row chips = row({"#6d6a66", "#5a5856", "#807b74", "#3a3a3d", "#77706a"});
  s.scatter("stone", 0.05, [&](double x, double y, Rng& r) {
    const double q = r.range(0.004, 0.009);
    s.chip({.x = x, .y = y, .r = q, .turn = r() * TAU, .sides = 5, .lift = s.h[s.pixel(x, y)], .high = 0.002, .color = near(r, chips, 0.12), .speck = 0.03}, r);
  });
  cracks(s, "crack", {.many = 4, .long_ = 1.6, .wide = 0.014, .deep = 0.012, .color = rgb("#1c1c1e"), .stray = 0.7});
  // a crack somebody ran tar along
  cracks(s, "tar", {.many = 1, .long_ = 2.4, .wide = 0.05, .deep = -0.003, .color = rgb("#242427"), .stray = 0.45, .fork = 0});
  s.hollow = {0.02, 0.05};
}
void cobbles(Sheet& s) {
  soil(s, row({"#352f28", "#484137", "#5c5446"}), {.lumps = 0.004, .crumbs = 1});
  Rng r = s.rng("setts");
  const int lines = max(4, toInt(round(s.metres / 0.125))), many = max(4, toInt(round(s.metres / 0.145)));
  const double tall = s.metres / lines;
  const Row colors = row({"#7a746d", "#8a847b", "#6a655f", "#96908a", "#746a5e", "#5f5d5c", "#857a6e"});
  const Floats moss = s.noise("moss", 0.35, 3), &g = s.grain();
  for (int j = 0; j < lines; j++) {
    const Cuts cuts = cutsOf(r, many, 0.75, 1.25);
    double x = (j % 2 ? 0.07 : 0) + r() * 0.02;
    for (const double c : cuts.of) {
      const double w = (c / cuts.total) * s.metres;
      s.slab({.x = x + w / 2, .y = (j + 0.5) * tall + r.range(-0.004, 0.004), .wide = w - 0.013, .tall = tall - 0.012, .round = 0.034, .lift = 0.004 + r() * 0.006, .high = 0.02, .dome = 0.008, .color = near(r, colors, 0.12), .speck = 0.13, .wear = 0.05}, r), x += w;
    }
  }
  const Floats top = s.blur(s.h, 0.05);
  for (int i = 0; i < s.count; i++) s.over(i, smooth(-0.004, -0.014, s.h[i] - top[i]) * smooth(-0.1, 0.35, moss[i]) * 0.75, {78, 88, 46}, 1 + g[i] * 0.15);
  s.hollow = {0.014, 0.035};
}
void paving(Sheet& s) {
  soil(s, row({"#4a4236", "#5e5546", "#736956"}), {.lumps = 0.003, .crumbs = 0.8});
  Rng r = s.rng("slabs");
  const Cuts sizes = cutsOf(r, max(2, toInt(round(s.metres / 0.5))), 0.8, 1.2);
  const Row colors = row({"#a59c8c", "#968c7c", "#b0a898", "#a3937e", "#8f897e", "#b5ab96"});
  const Floats stain = s.noise("stain", 0.5, 4, 0.55), pit = s.noise("pit", 0.035, 2, 0.6), moss = s.noise("moss", 0.5, 3), under = s.h, &g = s.grain();
  double y = 0;
  for (const double q : sizes.of) {
    const double tall = (q / sizes.total) * s.metres;
    const Cuts cuts = cutsOf(r, max(2, toInt(round(s.metres / 0.72))), 0.65, 1.35);
    double x = r() * s.metres;
    for (const double c : cuts.of) {
      const double w = (c / cuts.total) * s.metres;
      s.slab({.x = x + w / 2, .y = y + tall / 2, .wide = w - 0.014, .tall = tall - 0.014, .round = 0.018, .lift = 0.004 + r() * 0.004, .high = 0.012, .color = near(r, colors, 0.07), .speck = 0.05, .wear = 0.016, .tilt = 0.008}, r), x += w;
    }
    y += tall;
  }
  for (int i = 0; i < s.count; i++) {
    const double k = pit[i] > 0.35 ? (pit[i] - 0.35) * 2 : 0;
    if (s.h[i] - under[i] > 0.006) s.over(i, clamp(0.25 + stain[i] * 0.6) * 0.35, {112, 104, 90}), s.h[i] += stain[i] * 0.0025 - k * 0.004, s.over(i, k * 0.4, {90, 82, 70});
    else s.over(i, smooth(0, 0.4, moss[i]) * 0.8, {84, 94, 50}, 1 + g[i] * 0.15);
  }
  s.hollow = {0.012, 0.03};
}
}  // namespace

const Named<Recipe>& EARTH() {
  static const Named<Recipe> all = [] {
    Named<Recipe> l{
      {"grass", grass}, {"meadow", meadow}, {"drygrass", drygrass}, {"pasture", pasture}, {"litter", litter}, {"needles", needles}, {"moss", moss}, {"heath", heath}, {"lichen", lichen}, {"jungle", jungle},
      {"dirt", dirt}, {"redearth", redearth}, {"mud", mud}, {"cracked", cracked}, {"peat", peat}, {"track", track}, {"plough", plough}, {"wheat", wheat}, {"paddy", paddy},
      {"sand", sandy}, {"dune", dune}, {"coral", coral}, {"blacksand", blacksand}, {"wetsand", wetsand}, {"streambed", streambed},
      {"ash", ash}, {"salt", salt}, {"regolith", regolith}, {"rust", rust}, {"seabed", seabed}, {"reef", reef}, {"mycelium", mycelium}, {"asphalt", asphalt}, {"cobbles", cobbles}, {"paving", paving},
    };
    for (const Broken& c : BROKEN()) {
      l[c.hue + Str("gravel")] = [c](Sheet& s) { stones(s, {.great = 0.034, .small = 0.008, .colors = c.stone, .bed = c.bed, .flat = 0.8, .layers = 2, .sides = 6}); };
      l[c.hue + Str("pebbles")] = [c](Sheet& s) { stones(s, {.great = 0.062, .small = 0.011, .colors = c.worn, .bed = c.bed, .flat = 0.62, .pack = {.close = 0.9}, .vein = c.vein, .layers = 2, .sides = 7}); };
      l[c.hue + Str("scree")] = [c](Sheet& s) { stones(s, {.great = 0.2, .small = 0.028, .colors = c.stone, .bed = c.bed, .worn = false, .flat = 0.62, .pack = {.close = 0.8}, .layers = 2, .speck = 0.1, .sides = 6}); };
    }
    return l;
  }();
  return all;
}

}  // namespace env::surface
