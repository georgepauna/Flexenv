#include "rock.h"

namespace env::surface {
namespace {
struct Blocks { Cells cells; Floats plane, tone; };
struct Parting { Opt<double> tall; double tip, step; int even = 0; Bend bend; double loose = 1; };
/** Blocks as rock parts into: each a plane tipped its own way, `step` metres in or out of its neighbours. */
Blocks blocks(Sheet& s, std::string_view name, double every, const Parting& o) {
  Blocks to{s.cells(name, every, {.tall = o.tall, .loose = o.loose, .even = o.even, .bend = o.bend}), Floats(s.count), {}};
  const Cells& cells = to.cells;
  Rng r = s.rng(name);
  to.tone.resize(cells.count);
  Floats tx(cells.count), ty(cells.count), up(cells.count);
  for (int c = 0; c < cells.count; c++) tx[c] = r.range(-o.tip, o.tip), ty[c] = r.range(-o.tip, o.tip), up[c] = r.range(-o.step, o.step), to.tone[c] = r.range(-1, 1);
  for (int j = 0, i = 0; j < s.n; j++) for (int p = 0; p < s.n; p++, i++) {
    const int c = cells.id[i];
    double dx = (p + 0.5) * s.px - cells.x[c], dy = (j + 0.5) * s.px - cells.y[c];
    dx -= round(dx / s.metres) * s.metres, dy -= round(dy / s.metres) * s.metres;
    to.plane[i] = up[c] + dx * tx[c] + dy * ty[c];
  }
  return to;
}
struct Beds { Floats out, tone, join; Ints which; Floats up; };
/** Beds laid one on another: how far each stands out, how light it is, and the way down to the nearest join. */
Beds beds(Sheet& s, std::string_view name, const V2& thick, Call<double(int)> bend) {
  Rng r = s.rng(name);
  const int n = s.n, count = s.count;
  List<double> cuts{0};
  while (cuts.back() < s.metres) cuts.push_back(cuts.back() + r.range(thick[0], thick[1]));
  const double k = s.metres / cuts.back();
  const int many = static_cast<int>(cuts.size()) - 1;
  Floats stand(many), light(many);
  for (F32& v : stand) v = r.range(-1, 1);
  for (F32& v : light) v = r.range(-1, 1);
  Beds to{Floats(count), Floats(count), Floats(count), Ints(count), Floats(count)};
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    double v = (((j + 0.5) / n) * s.metres + bend(i)) / k;
    v -= floor(v / cuts[many]) * cuts[many];
    int lo = 0, hi = many;
    while (hi - lo > 1) {
      const int m = (lo + hi) >> 1;
      (cuts[m] <= v ? lo : hi) = m;
    }
    const double a = v - cuts[lo], b = cuts[lo + 1] - v;
    to.which[i] = lo, to.out[i] = stand[lo], to.tone[i] = light[lo], to.join[i] = min(a, b) * k, to.up[i] = a / (a + b);
  }
  return to;
}
struct Parts {
  /** Which block each pixel is of, how far it is from the nearest side of that, from its foot and from its head, metres, and how far the block stands out there. */
  Ints id;
  Floats edge, foot, head, out;
  /** How far across its block a place is: 0 in the middle, 1 at either side. */
  Floats side;
  /** What tells a block from the next, -1 to 1, twice. */
  Floats tone, fresh;
};
struct Jointed {
  V2 wide, tall, least;
  double again, slip, miss = 0.2, upright = 1, tip, step;
  /** What bends it across and up, and how far each. */
  const Floats &bx, &by;
  double ax, ay;
};
/**
 * Rock as it parts along its beds and joints: upright joints cut it in stretches, in each of which the same beds lie a little higher
 * or lower than next door (so that no line runs right across), and what is left between is split again, now along and now across,
 * some of it often and some never. `bend` keeps every split from being ruled.
 */
Parts parts(Sheet& s, std::string_view name, const Jointed& o) {
  Rng r = s.rng(name);
  const int n = s.n, count = s.count;
  const double px = s.px, metres = s.metres;
  struct Box { double x, y, w, h; };
  List<Box> box;
  const auto cutsOf = [&](const V2& range) {
    List<double> list{0};
    while (list.back() < metres) {
      const double step = r.range(range[0], range[1]);
      list.push_back(list.back() + step * (r() < 0.25 ? 0.45 : 1));
    }
    const double all = list.back();
    for (double& v : list) v = (v / all) * metres;
    return list;
  };
  const auto split = [&](const auto& split, double x, double y, double w, double h, int left) -> void {
    const bool across = w > o.least[0] * 2, along = h > o.least[1] * 2;
    if (left <= 0 || (!across && !along) || r() > o.again) return void(box.push_back({x, y, w, h}));
    const double f = r.range(0.28, 0.72);
    if (across && (!along || r() < (w * o.upright) / (w * o.upright + h * 1.8))) split(split, x, y, w * f, h, left - 1), split(split, x + w * f, y, w * (1 - f), h, left - 1);
    else split(split, x, y, w, h * f, left - 1), split(split, x, y + h * f, w, h * (1 - f), left - 1);
  };
  const List<double> xs = cutsOf(o.wide), ys = cutsOf(o.tall);
  for (std::size_t c = 0; c + 1 < xs.size(); c++) {
    const double slip = r.range(-o.slip, o.slip);
    List<double> jig = filter(slice(ys, 0, -1), [&](double) { return r() > o.miss; });
    if (jig.empty()) jig.push_back(0);
    for (double& v : jig) v = v + slip + r.range(-0.12, 0.12) * o.tall[0];
    for (std::size_t b = 0; b < jig.size(); b++) split(split, xs[c], jig[b], xs[c + 1] - xs[c], (b + 1 < jig.size() ? jig[b + 1] : jig[0] + metres) - jig[b], 5);
  }
  // (which block is where, twice as fine as the picture, or their sides would come out in steps)
  const int N = n * 2, many = static_cast<int>(box.size());
  const double fine = px / 2, half = metres / 2;
  Ints map(N * N);
  const auto own = [&](double to) { Floats l(many); for (F32& v : l) v = r.range(-to, to); return l; };
  const Floats tx = own(o.tip), ty = own(o.tip), up = own(o.step);
  Parts to{Ints(count), Floats(count), Floats(count), Floats(count), Floats(count), Floats(count), own(1), own(1)};
  for (int q = 0; q < many; q++) {
    const Box& b = box[q];
    for (int j = toInt(ceil(b.y / fine - 0.5)); (j + 0.5) * fine < b.y + b.h; j++) for (int i = toInt(ceil(b.x / fine - 0.5)); (i + 0.5) * fine < b.x + b.w; i++) map[(j & (N - 1)) * N + (i & (N - 1))] = q;
  }
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double u = (p + 0.5) * px + o.bx[i] * o.ax, v = (j + 0.5) * px + o.by[i] * o.ay;
    const int q = map[(toInt(floor(v / fine)) & (N - 1)) * N + (toInt(floor(u / fine)) & (N - 1))];
    const Box& b = box[q];
    double dx = u - b.x - b.w / 2, dy = v - b.y - b.h / 2;
    dx -= floor((dx + half) / metres) * metres, dy -= floor((dy + half) / metres) * metres;
    const double a = max(0, dy + b.h / 2), c = max(0, b.h / 2 - dy);
    to.id[i] = q, to.foot[i] = a, to.head[i] = c, to.edge[i] = max(0, min(a, c, b.w / 2 - abs(dx))), to.out[i] = up[q] + dx * tx[q] + dy * ty[q], to.side[i] = min(1, (2 * abs(dx)) / b.w);
  }
  return to;
}
struct Split { double wide, deep, round; Rgb color; double dark, open = 0; };
/** The splits between blocks: open and dark in some places, in others no more than a step, and the blocks' edges worn round over `round` metres. */
void parted(Sheet& s, const Parts& b, const Split& o) {
  const Floats gape = s.noise("gape", 0.8, 4, 0.6);
  for (int i = 0; i < s.count; i++) {
    const double g = smooth(-0.1, 0.4, gape[i] + o.open + b.fresh[b.id[i]] * 0.12), w = o.wide * g, e = clamp(1 - b.edge[i] / o.round), f = smooth(w + s.px * 0.75, w * 0.3, b.edge[i]) * g;
    s.h[i] += b.out[i] - e * e * o.round * 0.4 - f * o.deep, s.over(i, f * o.dark, o.color);
  }
}
/** What water brings out of the joins and lets run down the face beneath them. */
void wept(Sheet& s, const Parts& b, const Rgb& c, double much, double long_ = 0.9, double every = 0.16) {
  const Floats run = s.noise("wept", every, 3, 0.6, every * 10), some = s.noise("spring", 1.4, 2);
  s.tint([&](int i) { return smooth(-0.05, 0.45, run[i]) * smooth(-0.25, 0.3, some[i]) * smooth(long_, 0, b.head[i]) * much; }, c);
}
struct Open { double wander, wide, deep; Rgb color; double dark; };
/** Joints: long splits right through the rock, open in some places and closed in others. Each is told as `Sheet::joint` takes it. */
void joints(Sheet& s, std::initializer_list<P3> list, const std::array<const Floats*, 2>& bend, const Open& o) {
  const Floats open = s.noise("open", 0.8, 3, 0.55);
  int q = 0;
  for (const P3& l : list) {
    const Floats d = s.joint(l[0], l[1], l[2], *bend[q % 2], o.wander);
    const int sign = q++ % 2 ? -1 : 1;
    for (int i = 0; i < s.count; i++) if (d[i] < o.wide * 3) {
      const double gape = smooth(-0.12, 0.3, open[i] * sign), f = smooth(o.wide * gape + s.px * 0.8, o.wide * gape * 0.35, d[i]) * gape;
      s.over(i, f * o.dark, o.color), s.h[i] -= f * o.deep + (1 - d[i] / (o.wide * 3)) * o.deep * 0.18 * gape;
    }
  }
}
/** Spots of lichen: ragged rounds, some within others. */
void lichens(Sheet& s, const Str& name, double every, const V2& size, const Row& colors, double much = 0.7) {
  const Floats rag = s.noise(name + "rag", size[1] * 0.5, 3, 0.6), patch = s.noise(name + "patch", 1.3, 2), &g = s.grain();
  s.scatter(name, every, [&](double x, double y, Rng& r) {
    if (patch[s.pixel(x, y)] < r.range(-0.2, 0.4)) return;
    const double q = r.range(size[0], size[1]);
    const Rgb c = near(r, colors, 0.06);
    s.spot(x, y, q * 1.5, [&](int i, double dx, double dy) {
      const double f = sqrt(dx * dx + dy * dy) / q + rag[i] * 0.7, a = clamp((1 - f) * q / s.px + 0.5) * (0.7 + 0.3 * g[i]) * lerp(0.75, 1, smooth(0.4, 0.95, f));
      if (a > 0) s.over(i, clamp(a * much), c, 1 + g[i] * 0.1);
    });
  });
}
/** Streaks where water runs down. */
void streaks(Sheet& s, const Rgb& c, double much, double every = 0.35) {
  const Floats a = s.noise("run", every, 3, 0.55, every * 9), b = s.noise("where", 1.6, 2);
  s.tint([&](int i) { return smooth(0.05, 0.6, a[i]) * smooth(-0.3, 0.4, b[i]) * much; }, c);
}

void fieldstone(Sheet& s) {
  const Floats a = s.noise("swell", 1.5, 5, 0.55), b = s.noise("dent", 0.3, 4, 0.55), pit = s.noise("pit", 0.05, 3, 0.7), &g = s.grain(), wx = s.noise("wx", 0.5, 4, 0.55), wy = s.noise("wy", 0.5, 4, 0.55), chip = s.flakes("chip", 0.85, {.tip = 0.4, .cup = 0.36, .bend = {&wy, &wx, 0.25}}), where = s.noise("where", 1.1, 3), run = s.noise("run", 0.22, 3, 0.6, 1.6);
  s.wash([&](int i) { return 0.5 + a[i] * 0.3 + b[i] * 0.2 + chip[i] * 0.4 + pit[i] * 0.16 + g[i] * 0.05; }, row({"#6c6862", "#85817a", "#99958d", "#b3aea4"}));
  s.raise([&](int i) { return chip[i] * 0.5 * smooth(-0.25, 0.25, where[i]) + a[i] * 0.08 + b[i] * 0.035 + pit[i] * 0.01 + g[i] * 0.002; });
  // its grains, pale and dark; a rind darker than the stone, and where the rain runs off it
  for (int i = 0; i < s.count; i++) s.over(i, smooth(0.55, 1, g[i]) * 0.4, {70, 68, 66}), s.over(i, smooth(0.55, 1, -g[i]) * 0.35, {198, 193, 184});
  s.tint([&](int i) { return smooth(0.05, 0.6, run[i] + where[i] * 0.4) * 0.26; }, {92, 89, 84});
  cracks(s, "crack", {.many = 3, .long_ = 0.8, .wide = 0.008, .deep = 0.01, .color = rgb("#55514b"), .dark = 0.65, .stray = 0.6});
  lichens(s, "lichen", 0.22, {0.02, 0.11}, row({"#a9ab98", "#949682", "#b7ae8c", "#73736a"}), 0.55);
  s.hollow = {0.03, 0.16};
}
void granite(Sheet& s) {
  const Floats wx = s.noise("wx", 2, 6, 0.48), wy = s.noise("wy", 2, 6, 0.48), a = s.noise("swell", 2, 5, 0.55), &g = s.grain(), d = s.noise("crystal", 0.05, 2, 0.9), chip = s.flakes("chip", 0.6, {.tip = 0.5, .cup = 0.36, .bend = {&wy, &wx, 0.12}}), where = s.noise("where", 1.3, 3), warm = s.noise("warm", 1.7, 3, 0.6);
  const Parts b = parts(s, "block", {.wide = {1.6, 3.6}, .tall = {1, 2.8}, .least = {0.4, 0.3}, .again = 0.5, .slip = 0.7, .miss = 0.1, .tip = 0.16, .step = 0.07, .bx = wx, .by = wy, .ax = 0.95, .ay = 0.9});
  s.wash([&](int i) { return 0.5 + a[i] * 0.5 + b.tone[b.id[i]] * 0.1 + chip[i] * 0.9 + d[i] * 0.14; }, row({"#5f5c58", "#79756f", "#918c84", "#aca69d"}));
  s.raise([&](int i) { return chip[i] * 0.62 * smooth(-0.2, 0.25, where[i]) + a[i] * 0.16 + d[i] * 0.004 + g[i] * 0.003; });
  // pale feldspar with some pink in it, and dark mica
  for (int i = 0; i < s.count; i++) s.over(i, smooth(0.05, 0.5, warm[i]) * 0.3, {168, 142, 122}), s.over(i, smooth(0.5, 1, g[i]) * 0.55, {54, 53, 54}), s.over(i, smooth(0.5, 1, -g[i]) * 0.4, {206, 198, 188});
  parted(s, b, {.wide = 0.022, .deep = 0.04, .round = 0.12, .color = rgb("#46413c"), .dark = 0.7, .open = -0.24}), wept(s, b, {66, 63, 59}, 0.6, 1.3);
  cracks(s, "crack", {.many = 5, .long_ = 1.2, .wide = 0.012, .deep = 0.014, .color = rgb("#4b4641"), .dark = 0.6, .stray = 0.6});
  lichens(s, "lichen", 0.3, {0.03, 0.17}, row({"#a5a792", "#8a8d7a", "#b3aa84", "#66665d"}), 0.55);
  s.hollow = {0.04, 0.24};
}
void limestone(Sheet& s) {
  const Floats wx = s.noise("wx", 0.9, 4, 0.55), wy = s.noise("wy", 1.6, 5, 0.5), a = s.noise("swell", 1.5, 5, 0.58), pit = s.noise("pit", 0.12, 3, 0.65), &g = s.grain(), chip = s.flakes("chip", 0.3, {.tall = 0.22, .tip = 0.5, .cup = 0.36, .bend = {&wy, &wx, 0.1}}), where = s.noise("where", 1.1, 3), run = s.noise("run", 0.12, 3, 0.55, 0.7), old = s.noise("old", 1.5, 5, 0.62);
  const Parts b = parts(s, "block", {.wide = {1.1, 3}, .tall = {0.35, 1.7}, .least = {0.3, 0.16}, .again = 0.6, .slip = 0.35, .tip = 0.15, .step = 0.075, .bx = wx, .by = wy, .ax = 0.65, .ay = 0.55});
  // grey where weather has long been at it, cream where a piece fell lately
  s.wash([&](int i) { return 0.52 + a[i] * 0.36 + b.tone[b.id[i]] * 0.09 + chip[i] * 0.9 + pit[i] * 0.12 + g[i] * 0.03; }, row({"#8b867a", "#aba593", "#c4bca8", "#dcd6c6"}));
  s.tint([&](int i) { return smooth(-0.05, 0.4, old[i] - b.fresh[b.id[i]] * 0.12) * 0.5; }, {128, 126, 118}), s.tint([&](int i) { return smooth(0.1, 0.5, b.fresh[b.id[i]] * 0.35 - old[i]) * 0.42; }, {214, 190, 144});
  for (int i = 0; i < s.count; i++) {
    const double hole = smooth(0.26, 0.6, pit[i]) * smooth(-0.1, 0.3, where[i]), groove = smooth(0.1, 0.5, run[i]) * smooth(0.05, 0.4, -where[i]);
    s.h[i] += chip[i] * 0.55 * smooth(-0.2, 0.25, where[i]) + a[i] * 0.09 - hole * 0.02 - groove * 0.02 + g[i] * 0.003;
    s.over(i, hole * 0.35, {120, 112, 96}), s.over(i, groove * 0.2, {132, 126, 112});
  }
  parted(s, b, {.wide = 0.026, .deep = 0.055, .round = 0.08, .color = rgb("#5a5347"), .dark = 0.62, .open = -0.28}), wept(s, b, {92, 90, 84}, 0.7);
  cracks(s, "crack", {.many = 5, .long_ = 0.9, .wide = 0.012, .deep = 0.014, .color = rgb("#6a6252"), .dark = 0.6, .stray = 0.6});
  lichens(s, "lichen", 0.36, {0.03, 0.13}, row({"#8f8e80", "#e2dfd2", "#c9ad66", "#77766c"}), 0.5);
  s.hollow = {0.04, 0.22};
}
struct Sands { Row tones; Rgb pale, dark, stain; double much; };
/** Beds of sand turned to stone: thick ones with hardly a mark on them and thin ones that crumble, their colours laid down in clouds and not in stripes. */
void sandstone(Sheet& s, const Sands& o) {
  const Floats wx = s.noise("wx", 1.2, 4, 0.5), wy = s.noise("wy", 1.9, 5, 0.5), a = s.noise("swell", 1.4, 5, 0.55), &g = s.grain(), cloud = s.noise("cloud", 3, 5, 0.55, 0.9), thin = s.noise("thin", 1.2, 4, 0.7, 0.07), soft = s.noise("soft", 1.5, 3), chip = s.flakes("chip", 0.5, {.tall = 0.3, .tip = 0.5, .cup = 0.36, .bend = {&wy, &wx, 0.12}}), rag = s.noise("rag", 0.3, 4, 0.6);
  const Parts b = parts(s, "bed", {.wide = {1.7, 3.8}, .tall = {0.3, 2.3}, .least = {0.5, 0.12}, .again = 0.55, .slip = 0.3, .miss = 0.2, .upright = 0.7, .tip = 0.1, .step = 0.085, .bx = wx, .by = wy, .ax = 0.8, .ay = 0.6});
  s.wash([&](int i) { return 0.5 + cloud[i] * 0.55 + b.tone[b.id[i]] * 0.12 + thin[i] * 0.22 * smooth(-0.2, 0.3, soft[i]) + chip[i] * 0.5 + a[i] * 0.15 + g[i] * 0.05; }, o.tones);
  s.tint([&](int i) { return smooth(0.25, 0.65, cloud[i] * 0.7 + b.fresh[b.id[i]] * 0.25 + thin[i] * 0.2) * 0.4; }, o.pale);
  for (int i = 0; i < s.count; i++) s.h[i] += chip[i] * 0.4 * smooth(0, 0.35, -soft[i]) + a[i] * 0.07 + thin[i] * 0.03 * smooth(-0.15, 0.3, soft[i]) + g[i] * 0.0022;
  parted(s, b, {.wide = 0.028, .deep = 0.06, .round = 0.1, .color = o.dark, .dark = 0.7, .open = -0.16});
  // holes that wind and salt have hollowed, many together where it is soft
  s.scatter("hollow", 0.24, [&](double x, double y, Rng& r) {
    if (soft[s.pixel(x, y)] < 0.18) return;
    const double q = r.range(0.025, 0.1);
    s.spot(x, y, q * 1.8, [&](int i, double dx, double dy) {
      const double f = sqrt((dx * dx) / 1.9 + dy * dy) / q + rag[i] * 0.6, d = clamp(1 - f * f);
      s.h[i] -= d * q * 0.6, s.over(i, d * 0.35, o.dark);
    });
  });
  cracks(s, "crack", {.many = 5, .long_ = 1.2, .wide = 0.012, .deep = 0.014, .color = o.dark, .dark = 0.7, .stray = 0.5});
  wept(s, b, o.stain, o.much, 1.6, 0.2), streaks(s, o.stain, o.much * 0.5, 0.3), s.hollow = {0.05, 0.28};
}
void goldstone(Sheet& s) { sandstone(s, {.tones = row({"#8c5a35", "#ab7145", "#c08655", "#d6a574"}), .pale = {226, 190, 142}, .dark = {92, 58, 38}, .stain = {106, 76, 56}, .much = 0.5}); }
void redrock(Sheet& s) { sandstone(s, {.tones = row({"#7a3820", "#97482a", "#ae5a36", "#c97b52"}), .pale = {216, 150, 108}, .dark = {74, 34, 24}, .stain = {66, 36, 32}, .much = 0.8}); }
void basalt(Sheet& s) {
  // it shrank as it cooled and parted in columns, which broke across, each at heights of its own
  const Floats wx = s.noise("wx", 1.2, 4, 0.5), wy = s.noise("wy", 0.7, 3), a = s.noise("swell", 1.1, 5, 0.55), &g = s.grain(), chip = s.flakes("chip", 0.2, {.tall = 0.28, .tip = 0.5, .cup = 0.36, .bend = {&wy, &wx, 0.08}}), where = s.noise("where", 0.9, 3), rust = s.noise("rust", 0.9, 4, 0.6);
  const Parts b = parts(s, "column", {.wide = {0.34, 0.95}, .tall = {0.7, 2.6}, .least = {0.22, 0.24}, .again = 0.5, .slip = 1.4, .miss = 0.1, .upright = 0.35, .tip = 0.12, .step = 0.06, .bx = wx, .by = wy, .ax = 0.13, .ay = 0.3});
  s.wash([&](int i) { return 0.48 + a[i] * 0.4 + b.tone[b.id[i]] * 0.14 + chip[i] * 1.6 + g[i] * 0.07; }, row({"#322f2e", "#474442", "#5e5b57", "#7d7972"}));
  s.tint([&](int i) { return smooth(0.08, 0.5, rust[i]) * 0.36; }, {104, 78, 60});
  for (int i = 0; i < s.count; i++) s.h[i] += chip[i] * 0.55 * smooth(-0.1, 0.3, where[i]) - b.side[i] * b.side[i] * 0.075 + a[i] * 0.04 + g[i] * 0.0025;
  parted(s, b, {.wide = 0.026, .deep = 0.055, .round = 0.06, .color = rgb("#232120"), .dark = 0.8, .open = -0.1});
  // the bubbles there were in it
  s.scatter("bubble", 0.075, [&](double x, double y, Rng& r) {
    const double q = r.range(0.005, 0.015);
    if (a[s.pixel(x, y)] > 0.08) s.spot(x, y, q * 1.4, [&](int i, double dx, double dy) {
      const double f = clamp((q - sqrt(dx * dx + dy * dy)) / s.px + 0.5) * 0.8;
      s.over(i, f * 0.7, {30, 28, 27}), s.h[i] -= f * q * 0.7;
    });
  });
  lichens(s, "lichen", 0.36, {0.03, 0.13}, row({"#85877a", "#6d6f5e", "#a59a5c", "#a2a298"}), 0.5);
  s.hollow = {0.04, 0.2};
}
void slate(Sheet& s) {
  // sheets that split away along their grain and leave ragged ends
  const Floats wx = s.noise("wx", 0.4, 4, 0.6), wy = s.noise("wy", 0.9, 3), a = s.noise("swell", 1.4, 4), g = s.noise("grain", 0.6, 3, 0.7, 0.035);
  const Blocks big = blocks(s, "sheet", 1.7, {.tall = 0.42, .tip = 0.05, .step = 0.075, .bend = {&wx, &wy, 0.16}}), thin = blocks(s, "flake", 0.8, {.tall = 0.13, .tip = 0.05, .step = 0.02, .bend = {&wx, &wy, 0.11}});
  s.wash([&](int i) { return 0.48 + a[i] * 0.3 + g[i] * 0.28 + big.tone[big.cells.id[i]] * 0.13 + thin.tone[thin.cells.id[i]] * 0.1; }, row({"#363b42", "#4a5057", "#5e656c", "#7d848a"}));
  for (int i = 0; i < s.count; i++) {
    const double e = smooth(0.022, 0.003, big.cells.edge[i]), f = smooth(0.012, 0.002, thin.cells.edge[i]);
    s.h[i] = big.plane[i] + thin.plane[i] + g[i] * 0.007 + a[i] * 0.05 - e * 0.03 - f * 0.01;
    s.over(i, e * 0.75, {34, 37, 42}), s.over(i, f * 0.45, {40, 44, 50}), s.over(i, smooth(0.25, 0.7, wy[i] + g[i] * 0.3) * 0.38, {128, 98, 70});
  }
  cracks(s, "quartz", {.many = 3, .long_ = 1.4, .wide = 0.03, .deep = -0.003, .color = rgb("#a4a8a8"), .dark = 0.6, .turn = 0.25, .stray = 0.55, .fork = 0.08}), lichens(s, "lichen", 0.5, {0.03, 0.12}, row({"#8f9487", "#a8a68c"}), 0.45);
  s.hollow = {0.035, 0.16};
}
void chalk(Sheet& s) {
  // soft and white, in level beds with a row of flints on many of them. It breaks in shells and wears smooth: a joint seldom stays open, or it would be a wall somebody laid
  const Floats wx = s.noise("wx", 1.6, 6, 0.5), wy = s.noise("wy", 2.6, 5, 0.5), a = s.noise("swell", 1.6, 5, 0.58), &g = s.grain(), shell = s.flakes("shell", 1.5, {.tall = 1.3, .tip = 0.3, .cup = 0.24, .bend = {&wx, &wy, 0.35}}), chip = s.flakes("chip", 0.26, {.tip = 0.5, .cup = 0.36, .bend = {&wy, &wx, 0.1}}), where = s.noise("where", 1.2, 3), old = s.noise("old", 1.6, 5, 0.6), run = s.noise("run", 0.3, 3, 0.55, 2.4);
  const Beds b = beds(s, "bed", {0.35, 1.5}, [&](int i) { return wy[i] * 0.3; });
  s.wash([&](int i) { return 0.62 + a[i] * 0.34 + b.tone[i] * 0.05 + shell[i] * 0.35 + chip[i] * 0.8 * smooth(-0.2, 0.3, where[i]); }, row({"#bfb9a6", "#d3cebd", "#e5e2d6", "#f5f3ec"}));
  s.tint([&](int i) { return smooth(0, 0.45, old[i]) * 0.36; }, {186, 182, 160}), s.tint([&](int i) { return smooth(0.05, 0.5, run[i]) * smooth(-0.1, 0.35, old[i]) * 0.4; }, {168, 162, 134});
  for (int i = 0; i < s.count; i++) {
    const double open = smooth(0.05, 0.4, where[i]), join = smooth(0.05, 0.006, b.join[i]) * (0.25 + 0.75 * open);
    s.h[i] += b.out[i] * 0.03 + shell[i] * 0.4 + chip[i] * 0.4 * smooth(-0.15, 0.25, where[i]) + a[i] * 0.08 + g[i] * 0.002 - join * 0.03, s.over(i, join * 0.35, {138, 130, 112});
  }
  cracks(s, "crack", {.many = 7, .long_ = 1.3, .wide = 0.012, .deep = 0.022, .color = rgb("#8a8270"), .dark = 0.55, .stray = 0.7});
  const Row flints = row({"#4a4b4d", "#5c5b58", "#3d3f43"});
  s.scatter("flint", 0.16, [&](double x, double y, Rng& r) {
    const int i = s.pixel(x, y);
    if (b.join[i] < 0.06 && b.which[i] % 3 != 0 && r() < 0.8) {
      const double q = r.range(0.018, 0.06), t = r.range(-0.3, 0.3);
      s.chip({.x = x, .y = y, .r = q * 1.25, .long_ = r.range(1.1, 1.9), .turn = t, .sides = 8, .lift = s.h[i] - 0.01, .high = q * 0.5, .color = {222, 218, 206}, .speck = 0.05}, r);
      s.chip({.x = x, .y = y, .r = q * 0.85, .long_ = r.range(1.1, 1.6), .turn = t, .sides = 7, .worn = false, .lift = s.h[i] - 0.004, .high = q * 0.35, .color = near(r, flints, 0.1), .speck = 0.06}, r);
    }
  });
  lichens(s, "moss", 0.6, {0.05, 0.16}, row({"#a3a67c", "#b9b58e"}), 0.4);
  s.hollow = {0.04, 0.22};
}
void lava(Sheet& s) {
  const int n = s.n;
  const double lines = round(s.metres / 0.17);
  const Floats wx = s.noise("wx", 0.8, 3), a = s.noise("swell", 1.1, 4), fine = s.noise("skin", 0.06, 3, 0.7), pull = s.noise("pull", 2.4, 2, 0.4), torn = s.noise("torn", 0.9, 3), red = s.noise("red", 1.2, 3), &g = s.grain();
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    // a skin that hardened first and was dragged into ropes by what still ran beneath
    const double f = ((j + 0.5) / n) * lines + pull[i] * 15 + wx[i] * 1.4, w = abs(f - floor(f) - 0.5) * 2, rope = sqrt(max(0, 1 - w * w)), some = smooth(0.42, -0.2, torn[i]);
    s.h[i] = rope * 0.05 * some + a[i] * 0.17 + fine[i] * (0.004 + 0.012 * (1 - some)) + g[i] * 0.0015;
    s.over(i, 1, mix({30, 27, 26}, mix({66, 60, 57}, {98, 74, 62}, smooth(0.05, 0.55, red[i])), clamp(0.22 + rope * 0.32 * some + (1 - some) * 0.2 + a[i] * 0.4 + fine[i] * 0.45 + g[i] * 0.1))), s.k[i] = 0.78 - 0.24 * rope * some + fine[i] * 0.2;
  }
  // plates of it that broke, with gas holes at the edges
  joints(s, {{1, 1, 0.3}, {2, -1, 0.75}, {1, -2, 0.1}}, {&wx, &a}, {.wander = 0.9, .wide = 0.05, .deep = 0.1, .color = rgb("#0f0d0d"), .dark = 0.9}), cracks(s, "crack", {.many = 12, .long_ = 0.8, .wide = 0.022, .deep = 0.03, .color = rgb("#0e0c0c"), .stray = 0.7});
  s.scatter("hole", 0.09, [&](double x, double y, Rng& r) {
    const double q = r.range(0.008, 0.026);
    if (torn[s.pixel(x, y)] > 0.12) s.spot(x, y, q * 1.4, [&](int i, double dx, double dy) {
      const double f = clamp((q - sqrt(dx * dx + dy * dy)) / s.px + 0.5);
      s.over(i, f * 0.7, {14, 12, 12}), s.h[i] -= f * q * 0.7;
    });
  });
  s.hollow = {0.03, 0.16};
}
void chitin(Sheet& s) {
  // plates that grew one from beneath the other, each with its rings of growth
  const int n = s.n, lines = 2 * max(2, toInt(round(s.metres / 1))), many = max(3, toInt(round(s.metres / 0.92)));
  const double px = s.px, tall = s.metres / lines, wide = s.metres / many, deep = 2.25 * tall;
  const Floats wx = s.noise("wx", 1.2, 2), wy = s.noise("wy", 1.2, 2), a = s.noise("swell", 0.8, 3), fine = s.noise("fine", 0.05, 2);
  Rng r = s.rng("plate");
  Floats tone(lines * many * 2);
  for (F32& v : tone) v = r.range(-1, 1);
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double x = (p + 0.5) * px + wx[i] * 0.42, y = (j + 0.5) * px + wy[i] * 0.42;
    // of the plates that reach here, that of the highest row lies on top: its free edge hangs over the next
    double f = 1;
    int who = 0;
    for (int l = toInt(floor((y + deep) / tall)); l * tall >= y; l--) {
      const double u = x / wide + (((l % 2) + 2) % 2) * 0.5, m = floor(u), du = (u - m - 0.5) * 1.72, dv = (l * tall - y) / deep, d = sqrt(du * du + dv * dv);
      if (d < 1) {
        f = d, who = (((l % lines) + lines) % lines) * many + (((toInt(m) % many) + many) % many);
        break;
      }
    }
    const double g = f * 7 + a[i] * 0.8, w = g - floor(g), rim = smooth(0.9, 0.985, f), ring = smooth(0, 0.25, w) * smooth(1, 0.6, w);
    s.h[i] = 0.1 * f * f + ring * 0.008 + fine[i] * 0.002 - rim * rim * 0.025;
    s.over(i, 1, lit(mix(mix({40, 34, 54}, {74, 60, 88}, clamp(0.35 + f * 0.6 + a[i] * 0.3 + tone[who] * 0.12)), {70, 104, 112}, smooth(0.35, 0.8, f + a[i] * 0.4) * 0.4), 0.86 + ring * 0.2));
    s.over(i, rim * 0.55, {150, 128, 146}), s.k[i] = 0.4 + 0.18 * (1 - ring) + 0.2 * rim;
  }
  s.hollow = {0.05, 0.2};
}

// ---- what is frozen
void snow(Sheet& s) {
  const Floats a = s.noise("swell", 1.6, 3, 0.4), w = s.noise("wind", 0.6, 3, 0.45, 0.3), d = s.noise("fine", 0.04, 2), &g = s.grain();
  s.raise([&](int i) { return a[i] * 0.07 + smooth(-0.35, 0.65, w[i]) * 0.02 + d[i] * 0.0012 + g[i] * 0.0006; });
  s.wash([&](int i) { return 0.6 + a[i] * 0.2 + w[i] * 0.14 + d[i] * 0.05 + g[i] * 0.07; }, row({"#cbd9ea", "#e0e9f4", "#f1f5fa", "#fdfeff"}));
  // flakes that lie so that they catch the sun
  for (int i = 0; i < s.count; i++) if (g[i] > 1.1) s.k[i] = 0.12, s.over(i, 0.8, {255, 255, 255});
  s.hollow = {0.06, 0.2}, s.bake = 0.2;
}
void firn(Sheet& s) {
  const Floats wx = s.noise("wx", 0.35, 3), wy = s.noise("wy", 0.35, 3), cup = s.flakes("cup", 0.4, {.tall = 0.3, .tip = 0.18, .cup = 0.6, .bend = {&wx, &wy, 0.1}}), a = s.noise("swell", 1.2, 4), d = s.noise("fine", 0.045, 3, 0.7), &g = s.grain();
  for (int i = 0; i < s.count; i++) {
    // the sun melts it into cups, and what dirt there was gathers on the edges between
    const double up = clamp(0.35 + cup[i] * 7);
    s.h[i] = cup[i] * 0.62 + a[i] * 0.05 + d[i] * 0.005 + g[i] * 0.0012;
    s.over(i, 1, mix({190, 208, 226}, {248, 251, 253}, clamp(0.5 + up * 0.3 + a[i] * 0.3 + d[i] * 0.25 + g[i] * 0.06))), s.over(i, smooth(0.55, 1, up) * smooth(-0.1, 0.5, wx[i]) * 0.28, {156, 152, 146});
    s.k[i] = 0.4 + 0.25 * up;
  }
  s.hollow = {0.04, 0.12}, s.bake = 0.25;
}
void glacier(Sheet& s) {
  const Floats wx = s.noise("wx", 1.2, 3), wy = s.noise("wy", 1.6, 3), a = s.noise("swell", 1.4, 4), d = s.noise("fine", 0.07, 3, 0.65), big = s.flakes("face", 1.6, {.tall = 1.1, .tip = 0.5, .cup = 0.35, .bend = {&wx, &wy, 0.3}}), small = s.flakes("scallop", 0.3, {.tall = 0.22, .tip = 0.25, .cup = 0.5, .bend = {&wy, &wx, 0.1}}), milk = s.noise("milk", 0.45, 4, 0.55);
  const Beds l = beds(s, "band", {0.05, 0.34}, [&](int i) { return wy[i] * 0.6 + wx[i] * 0.12; });
  for (int i = 0; i < s.count; i++) {
    // clear ice is blue and what is full of bubbles white; they lie in bands as the snow of each year did
    const double white = clamp(0.5 + l.tone[i] * 0.3 * smooth(0, 0.03, l.join[i]) + milk[i] * 0.42 + d[i] * 0.16 + small[i] * 0.9 + big[i] * 0.25);
    s.over(i, 1, white < 0.5 ? mix({92, 154, 186}, {164, 203, 219}, white * 2) : mix({164, 203, 219}, {232, 243, 247}, white * 2 - 1));
    s.h[i] = big[i] * 0.5 + small[i] * 0.3 + a[i] * 0.1 + d[i] * 0.005, s.k[i] = 0.12 + 0.35 * white;
  }
  // deep splits, that show how blue it is within, and white ones that have closed again
  joints(s, {{1, 2, 0.2}, {0, 1, 0.7}, {2, -1, 0.5}, {1, 3, 0.65}, {3, -1, 0.1}}, {&wx, &wy}, {.wander = 0.35, .wide = 0.02, .deep = 0.08, .color = rgb("#3a86b0"), .dark = 0.75});
  cracks(s, "crack", {.many = 16, .long_ = 1.5, .wide = 0.016, .deep = 0.004, .color = rgb("#eef7fa"), .dark = 0.8, .stray = 0.3});
  const Row grits = row({"#7a8082", "#8a8880", "#666b6f"});
  s.scatter("grit", 0.2, [&](double x, double y, Rng& r) {
    const int i = s.pixel(x, y);
    const double q = r.range(0.006, 0.018);
    if (l.tone[i] > 0.5) s.chip({.x = x, .y = y, .r = q, .long_ = 1.3, .turn = r() * TAU, .sides = 5, .worn = false, .lift = s.h[i], .high = q * 0.5, .color = near(r, grits, 0.1), .speck = 0.05}, r);
  });
  s.hollow = {0.06, 0.3}, s.bake = 0.3;
}
void ice(Sheet& s) {
  const Floats a = s.noise("deep", 1.4, 4, 0.55), dust = s.noise("dust", 0.9, 5, 0.6), wind = s.noise("wind", 0.7, 3, 0.5, 0.16), &g = s.grain();
  Rng r = s.rng("crack");
  s.wash([&](int i) { return 0.5 + a[i] * 0.7; }, row({"#4a7f97", "#6f9fb3", "#8db8c8", "#abcfd9"}));
  for (F32& k : s.k) k = 0.08;
  // cracks go down slantwise: a bright line, and a pale sheet fading away to one side of it
  for (int q = 0; q < 15; q++) {
    double x = r() * s.metres, y = r() * s.metres, t = r() * TAU;
    const int many = r.int_(3, 7), side = r() < 0.5 ? 1 : -1;
    const double sheet = r.range(0.05, 0.24), bright = r.range(0.5, 1);
    for (int p = 0; p < many; p++, t += r.range(-0.35, 0.35)) {
      const double long_ = r.range(0.25, 0.75), dx = COS(t) * long_, dy = SIN(t) * long_, way = abs(dx) > abs(dy) ? sign(dx) : -sign(dy);
      s.trace(x - dy / long_ * side * sheet * 0.5, y + dx / long_ * side * sheet * 0.5, dx, dy, 0, sheet, sheet, [&](int i, double c, double across, double) {
        const double f = clamp(0.5 - across * 0.5 * side * way);
        s.over(i, c * f * f * 0.34 * bright, {214, 234, 240});
      });
      s.trace(x, y, dx, dy, 0, 0.013, 0.01, [&](int i, double c, double, double) { s.over(i, c * 0.85 * bright, {242, 250, 252}), s.h[i] -= c * 0.0014; });
      x += dx, y += dy;
    }
  }
  // bubbles that froze on their way up
  s.scatter("bubble", 0.26, [&](double x, double y, Rng& r) {
    if (a[s.pixel(x, y)] > -0.15) return;
    for (int w = 0, many = r.int_(1, 5); w < many; w++) {
      const double z = r.range(0.01, 0.042), bx = x + r.range(-0.1, 0.1), by = y + r.range(-0.1, 0.1);
      s.spot(bx, by, z, [&](int i, double dx, double dy) {
        const double f = sqrt(dx * dx + dy * dy) / z;
        s.over(i, clamp(((1 - f) * z) / s.px + 0.4) * (0.25 + 0.5 * f * f), {226, 240, 244});
      });
    }
  });
  // a dusting of snow, blown into tails
  for (int i = 0; i < s.count; i++) {
    const double f = smooth(0.1, 0.45, dust[i] * 0.85 + wind[i] * 0.4 + g[i] * 0.05);
    s.over(i, f * 0.88, {238, 244, 249}), s.k[i] = lerp(s.k[i], 0.7, f), s.h[i] += f * 0.008 + g[i] * 0.0003 * f;
  }
  s.hollow = {0.05, 0.2}, s.bake = 0.15;
}
}  // namespace

const Named<Recipe>& ROCK() {
  static const Named<Recipe> all{{"fieldstone", fieldstone}, {"granite", granite}, {"limestone", limestone}, {"sandstone", goldstone}, {"redrock", redrock}, {"basalt", basalt}, {"slate", slate}, {"chalk", chalk}, {"lava", lava}, {"chitin", chitin}, {"snow", snow}, {"firn", firn}, {"glacier", glacier}, {"ice", ice}};
  return all;
}

}  // namespace env::surface
