#include "water.h"
#include "../land/index.h"
#include "../maths.h"
#include "../rng.h"
#include "../sky/tint.h"
#include "../sky/waves.h"
#include "../sky/year.h"
#include "../surface/ids.h"
#include "clouds.h"

namespace env::paint {
using sky::lightOf, sky::TRAINS;

// ---- foam ----------------------------------------------------------------------------------------------
namespace {
double cube(double v) { return v * v * v; }
/** Soft blots over the unit square, `p` across and `r` down, that come round at its edges. */
class Blots {
  Floats v;
  int p, r;

 public:
  Blots(double seed, int p, int r) : v(p * r), p(p), r(r) {
    for (int i = 0; i < p * r; i++) v[i] = hash2(seed, i % p, i / p) / 4294967296.0;
  }
  Blots(double seed, int p) : Blots(seed, p, p) {}
  double operator()(double x, double y) const {
    const auto fade = [](double t) { return t * t * (3 - 2 * t); };
    const double u = (x - floor(x)) * p, w = (y - floor(y)) * r;
    const int i = static_cast<int>(u), j = static_cast<int>(w), a = i % p, b = (i + 1) % p, c = (j % r) * p, d = ((j + 1) % r) * p;
    const double s = fade(u - i), t = fade(w - j);
    return (v[c + a] * (1 - s) + v[c + b] * s) * (1 - t) + (v[d + a] * (1 - s) + v[d + b] * s) * t;
  }
};
/** Bubbles side by side, `p` across: 1 on the wall between two of them, falling to 0 in their middles. */
class Walls {
  Floats g;
  int p;

 public:
  Walls(double seed, int p) : g(p * p * 2), p(p) {
    for (int i = 0; i < p * p * 2; i++) g[i] = hash2(seed, i, p) / 4294967296.0;
  }
  double operator()(double x, double y) const {
    const double u = (x - floor(x)) * p, w = (y - floor(y)) * p;
    const int i = static_cast<int>(u), j = static_cast<int>(w);
    double one = 9, two = 9;
    for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
      const int q = (((j + b + p) % p) * p + ((i + a + p) % p)) * 2;
      const double d = len(i + a + g[q] - u, j + b + g[q + 1] - w);
      if (d < one) two = one, one = d;
      else if (d < two) two = d;
    }
    return 1 - min(1, (two - one) * 1.6);
  }
};
}  // namespace
Bytes foamPicture() {
  constexpr int N = FOAM;
  const Walls big(1, 6), mid(2, 13), small(3, 31), tiny(4, 53);
  const Blots soft[3] = {{5, 4}, {6, 9}, {7, 19}}, bend[4] = {{9, 5}, {10, 5}, {15, 14}, {16, 14}}, thread[4] = {{11, 23, 2}, {12, 61, 3}, {13, 9, 3}, {14, 97, 9}};
  std::array<Floats, 4> f;
  for (Floats& q : f) q.resize(N * N);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    const double x = double(i) / N, y = double(j) / N, u = x + 0.09 * bend[0](x, y) + 0.03 * bend[2](x, y), w = y + 0.09 * bend[1](x, y) + 0.03 * bend[3](x, y);
    const double blot = soft[0](x, y) * 0.5 + soft[1](x, y) * 0.32 + soft[2](x, y) * 0.18, s = small(u, w);
    const int k = j * N + i;
    f[0][k] = cube(big(u, w)) * 0.5 + cube(mid(u, w)) * 0.42 + s * s * 0.2 + blot * 0.85;
    f[1][k] = s * s * 0.5 + tiny(x, y) * 0.5 + soft[2](x, y) * 0.2;
    f[2][k] = blot;
    f[3][k] = thread[0](x, y) * 0.5 + thread[1](x, y) * 0.4 + thread[2](x, y) * 0.35 + thread[3](x, y) * 0.22;
  }
  Bytes data(N * N * 4);
  for (int q = 0; q < 4; q++) {
    const Floats all = evened(f[q]);
    for (int k = 0; k < N * N; k++) data[k * 4 + q] = static_cast<uint8_t>(round(all[k] * 255));
  }
  return data;
}

// ---- the shore -----------------------------------------------------------------------------------------
Window windowOf(const Land& l, const Rect& box, double round) {
  const double x = l.model->size[0] / 2, z = l.model->size[1] / 2;
  return {static_cast<int>(max(0, floor((box[0] - round + x) / l.cell))), static_cast<int>(max(0, floor((box[1] - round + z) / l.cell))), static_cast<int>(min(l.nx, ceil((box[2] + round + x) / l.cell) + 1)), static_cast<int>(min(l.nz, ceil((box[3] + round + z) / l.cell) + 1))};
}
void standing(const Land& land, const Window& w, Floats& out) {
  const int nx = land.nx;
  for (int j = w.j0; j < w.j1; j++) for (int i = w.i0; i < w.i1; i++) out[j * nx + i] = land.height[j * nx + i] + land.ice[j * nx + i];
  for (const auto& l : land.laid) {
    const Window o = windowOf(land, l->box, 0);
    for (int j = max(o.j0, w.j0); j < min(o.j1, w.j1); j++) for (int i = max(o.i0, w.i0); i < min(o.i1, w.i1); i++) out[j * nx + i] = land::groundAt(land, i * land.cell - land.model->size[0] / 2, j * land.cell - land.model->size[1] / 2);
  }
}
namespace {
/** `whole`: what is asked, which reaches so far that every shore that counts for what is told (`part`) is in it. */
void shoreOf(const Land& land, const Floats& up, const Window& whole, const Window& part, Floats& out) {
  const int nx = land.nx, i0 = whole.i0, j0 = whole.j0, w = whole.i1 - i0, h = whole.j1 - j0;
  const auto levelOf = [&](int b) { return b == NONE ? DRY : b == SEA ? 0.0 : b - LAKE < static_cast<int>(land.lakes.size()) ? land.lakes[b - LAKE].level : DRY; };
  Floats sx(w * h, 1e6), sz(w * h, 1e6), wet(w * h);
  const auto upAt = [&](int k) -> double { return up[(k / w + j0) * nx + k % w + i0]; };
  for (int j = 0, k = 0; j < h; j++) for (int i = 0; i < w; i++, k++) wet[k] = levelOf(land.body[(j + j0) * nx + i + i0]) - up[(j + j0) * nx + i + i0];
  // the shore goes through between a wet point and a dry one, as far along as the ground's fall has it
  const auto gap = [&](int k, double x, double z) { return (sx[k] - x) * (sx[k] - x) + (sz[k] - z) * (sz[k] - z); };
  const auto nearer = [&](int k, double i, double j, double x, double z) { if (gap(k, i, j) > (x - i) * (x - i) + (z - j) * (z - j)) sx[k] = x, sz[k] = z; };
  const auto meet = [&](int a, int b, double ax, double az, double bx, double bz) {
    if ((wet[a] > 0) == (wet[b] > 0)) return;
    const int q = wet[a] > 0 ? a : b, d = wet[a] > 0 ? b : a;
    const double over = max(1e-3, upAt(d) - upAt(q) - wet[q]), t = wet[q] / (wet[q] + over), s = wet[a] > 0 ? t : 1 - t, x = ax + (bx - ax) * s, z = az + (bz - az) * s;
    nearer(a, ax, az, x, z), nearer(b, bx, bz, x, z);
  };
  for (int j = 0, k = 0; j < h; j++) for (int i = 0; i < w; i++, k++) {
    if (i + 1 < w) meet(k, k + 1, i, j, i + 1, j);
    if (j + 1 < h) meet(k, k + w, i, j, i, j + 1);
  }
  // each point asks those before it which shore they know (Danielsson), once from each corner
  const auto ask = [&](int k, int q, int i, int j) {
    const double x = sx[q], z = sz[q], ax = sx[k] - i, az = sz[k] - j, bx = x - i, bz = z - j;
    if (bx * bx + bz * bz < ax * ax + az * az) sx[k] = x, sz[k] = z;
  };
  for (const bool down : {true, false}) for (int r = 0; r < h; r++) {
    const int j = down ? r : h - 1 - r, prior = down ? -w : w;
    for (int i = 0, k = j * w; i < w; i++, k++) {
      if (r) {
        ask(k, k + prior, i, j);
        if (i) ask(k, k + prior - 1, i, j);
        if (i + 1 < w) ask(k, k + prior + 1, i, j);
      }
      if (i) ask(k, k - 1, i, j);
    }
    for (int i = w - 2, k = j * w + w - 2; i >= 0; i--, k--) ask(k, k + 1, i, j);
  }
  for (int j = part.j0; j < part.j1; j++) for (int i = part.i0; i < part.i1; i++) {
    const int k = (j - j0) * w + i - i0;
    out[j * nx + i] = min(OFFING, len(sx[k] - i + i0, sz[k] - j + j0) * land.cell) * (wet[k] > 0 ? 1 : -1);
  }
}
}  // namespace
Floats shoreFar(const Land& land, const Floats& high) {
  Floats out(land.nx * land.nz);
  const Window all{0, 0, land.nx, land.nz};
  shoreOf(land, high, all, all, out);
  return out;
}
void shoreFar(const Land& land, Floats& into, const Rect& box) {
  const Window whole = windowOf(land, box, OFFING * 2);
  Floats high(land.nx * land.nz);
  standing(land, whole, high), shoreOf(land, high, whole, windowOf(land, box, OFFING), into);
}
List<double> treesOf(const Model& model) { return map(model.kinds, [](const Kind& k) { return k.stand.close * TREES; }); }
double countryHigh(const Land& land, const List<double>& trees, int k) {
  const Land::Beyond& b = *land.beyond;
  const double h = b.height[k];
  const std::size_t kind = b.kind[k];
  return h + ((h > 0.5 || !land.model->waters.sea) && kind < trees.size() ? trees[kind] : 0);
}
double highest(const Land& land) {
  double high = land.high;
  if (land.beyond) for (const double h : land.beyond->height) high = max(high, h);
  return high + TREES;
}
std::array<P3, 2> bedsOf(const Land& land) {
  const int nx = land.nx, nz = land.nz;
  const uint32_t pick = hash(land.model->seed, "beds");
  std::array<std::array<double, 4>, 2> sums{};
  for (int i = 0, found = 0; i < 600 && found < 60; i++) {
    const int k = static_cast<int>(floor(roll2(pick, i, 0) * nx * nz)), b = land.body[k];
    const double deep = b == NONE ? 0 : (b == SEA ? 0 : b - LAKE < static_cast<int>(land.lakes.size()) ? land.lakes[b - LAKE].level : DRY) - land.height[k];
    if (deep < 0.3 || deep > 24) continue;
    found++;
    const land::Cover at = land::coverAt(land, (k % nx) * land.cell - land.model->size[0] / 2, (k / nx) * land.cell - land.model->size[1] / 2, {.wide = 8});
    auto& sum = sums[deep > 4 ? 1 : 0];
    for (std::size_t q = 0; q < at.ids.size(); q++) {
      const P3 c = lightOf(surface::SURFACE_INFO()[at.ids[q]].color);
      const double much = at.shares[q];
      sum[0] += c[0] * much, sum[1] += c[1] * much, sum[2] += c[2] * much, sum[3] += much;
    }
  }
  const auto mean = [](const std::array<double, 4>& s) { return s[3] != 0 ? Opt<P3>(P3{s[0] / s[3], s[1] / s[3], s[2] / s[3]}) : Opt<P3>(); };
  const Opt<P3> a = mean(sums[0]), b = mean(sums[1]);
  const P3 plain{0.3, 0.27, 0.19};
  return {a ? *a : b.value_or(plain), b ? *b : a.value_or(plain)};
}

// ---- waves ---------------------------------------------------------------------------------------------
namespace {
constexpr double LONG = 5, SHORT = 92;
/** Seconds back at which it is asked whether a crest broke where foam lies now. */
constexpr double AGO[2] = {0.7, 1.9};
/** How many deviations over its mean a bell curve has only so much of itself left (after Hastings). */
double over(double share) {
  const double t = sqrt(-2 * log(min(share, 0.499)));
  return t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
}
}  // namespace
Floats trainsOf(const Model& model, double wide, std::string_view name) {
  Rng r = stream(model.seed, name);
  Floats out(MANY * 4);
  const double along = atan2(model.climate.wind.to[1], model.climate.wind.to[0]), g = model.heavens ? model.heavens->gravity : 9.81;
  double all = 0;
  for (int i = 0; i < MANY; i++) {
    const double n = LONG * pow(SHORT / LONG, (i + r.range(0, 1)) / MANY), r0 = r(), r1 = r(), r2 = r(), a = along + (r0 + r1 + r2 - 1.5) * 1.5 + (i % 7 == 6 ? PI : 0);
    const double m = round(cos(a) * n), across = round(sin(a) * n), q = across != 0 ? across : m != 0 ? 0 : 1;
    const double k = (len(m, q) * TAU) / wide, w = sqrt(g * k + 7.4e-5 * k * k * k), steep = r.range(0.7, 1.3) * (i % 7 == 6 ? 0.5 : 1);
    out[i * 4] = m * TAU, out[i * 4 + 1] = q * TAU, out[i * 4 + 2] = (round((w * sky::WAVE_LOOP) / TAU) * TAU) / sky::WAVE_LOOP, out[i * 4 + 3] = steep, all += steep * steep * 0.5;
  }
  for (int i = 0; i < MANY; i++) out[i * 4 + 3] = out[i * 4 + 3] / sqrt(all);
  return out;
}
SwellTold swellTold(const Now& n, int few) {
  SwellTold out{.table = sky::waveTable(n.swell), .ago = Floats(TRAINS * 4)};
  double steep = 0, left = 0;
  for (int i = 0; i < TRAINS; i++) {
    const double w = out.table[i * 4 + 2], s = out.table[i * 4 + 3] * len(out.table[i * 4], out.table[i * 4 + 1]);
    steep += 0.5 * s * s;
    if (i >= few) left += 0.5 * s * s;
    for (int q = 0; q < 2; q++) out.ago[i * 4 + q * 2] = cos(w * AGO[q]), out.ago[i * 4 + q * 2 + 1] = sin(w * AGO[q]);
  }
  // (as much of the sea is white as Monahan found, and twice that, since foam that is thin is seen at sea and not on a screen)
  const double speed = n.wind.speed, white = min(0.55, 6.5e-6 * pow(max(speed, 0), 3.41)), dev = sqrt(steep - left);
  out.foam = {(white < 1e-4 ? 9 : over(white)) * dev, 1 / max(dev * 0.75, 1e-4), white, smooth(12, 24, speed)};
  out.surf = clamp(sky::waveHeight(speed) * 0.7 + 0.12, 0.16, 2.6), out.steep = {steep, left};
  return out;
}
Wash reachOf(const Now& n) {
  double swell = 0;
  for (const double h : n.swell.high) swell += h * h;
  const double reach = 0.2 + 1.4 * sqrt(swell);
  return {n.state.tide.value_or(0) + reach, reach};
}

// ---- what it is ----------------------------------------------------------------------------------------
LiquidTold liquidTold(const Model& model) {
  const env::Waters& w = model.waters;
  const double dense = 3 / max(1, w.clear);
  const bool water = w.of == "water";
  LiquidTold out{.shade = {0.02, 1, 0, 0}, .tint = lightOf(w.tint)};
  if (w.of == "acid") out.shade = {0.03, 0.9, 0.35, 0.14};
  if (w.of == "methane") out.shade = {0.012, 0.7, 0.1, 0};
  // (what is clear hides little by itself; what is thick with mud hides all)
  out.takes = {water ? 0.3 : 0, water ? 0.048 : 0, water ? 0.016 : 0, dense * (0.3 + 0.5 * smooth(0.25, 1.5, dense))};
  return out;
}
double weedOf(const Model& model, const Now& n) {
  const env::Waters& w = model.waters;
  return w.of != "water" || n.lying.frozen > 0 ? 0 : smooth(8, 17, sky::warmthOn(model, n.state.day)) * (1 - smooth(0.8, 1.7, w.clear)) * (1 - smooth(0.06, 0.12, sky::lumen(lightOf(w.tint))));
}
Floats icesOf(const Model& model, const Now& n, int count) {
  const double day = n.state.day + n.state.hour / 24, frozen = n.lying.frozen, first = n.state.ice ? sky::iceOn(model, day, 0) : frozen;
  Floats out(count);
  if (model.waters.of == "water") for (int i = 0; i < count; i++) out[i] = i ? frozen + sky::iceOn(model, day, i * 300) - first : frozen;
  return out;
}
double dropsOf(const Now& n) { return n.state.weather.falls == "rain" || n.state.weather.falls == "hail" ? n.state.weather.hard : 0; }

}  // namespace env::paint
