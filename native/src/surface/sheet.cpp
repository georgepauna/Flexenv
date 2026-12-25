#include "sheet.h"

namespace env::surface {
namespace {
double fade(double t) { return t * t * t * (t * (t * 6 - 15) + 10); }
/** One octave of gradient noise added to `out`, `fx` by `fy` swells to the square, which meets itself at the edges. */
void swells(Floats& out, int n, int fx, int fy, uint32_t seed, double amp) {
  constexpr double a = 0.9238795325112867, b = 0.3826834323650898, c = 0.7071067811865476;
  static constexpr F32 DIR[32]{1, 0, a, b, c, c, b, a, 0, 1, -b, a, -c, c, -a, b, -1, 0, -a, -b, -c, -c, -b, -a, 0, -1, b, -a, c, -c, a, -b};
  Floats gx(fx * fy), gy(fx * fy), u(n), s(n);
  Ints at(n), to(n);
  for (int j = 0; j < fy; j++) for (int i = 0; i < fx; i++) {
    const int d = static_cast<int>(hash2(seed, i, j) & 15) * 2;
    gx[j * fx + i] = DIR[d] * amp * 1.5, gy[j * fx + i] = DIR[d + 1] * amp * 1.5;
  }
  // (each octave starts somewhere else, or the lattices of all would fall on one another and show)
  const double sx = roll2(seed, 71, 3), sy = roll2(seed, 5, 113);
  for (int i = 0; i < n; i++) {
    const double x = ((i + 0.5) * fx) / n + sx;
    const int q = static_cast<int>(x);
    at[i] = q % fx, to[i] = (q + 1) % fx, u[i] = x - q, s[i] = fade(x - q);
  }
  for (int j = 0, k = 0; j < n; j++) {
    const double y = ((j + 0.5) * fy) / n + sy;
    const int q = static_cast<int>(y), a = (q % fy) * fx, b = ((q + 1) % fy) * fx;
    const double v = y - q, t = fade(v);
    for (int i = 0; i < n; i++, k++) {
      const int p = at[i], o = to[i];
      const double w = u[i], m = s[i];
      const double c = gx[a + p] * w + gy[a + p] * v, d = gx[a + o] * (w - 1) + gy[a + o] * v, e = gx[b + p] * w + gy[b + p] * (v - 1), f = gx[b + o] * (w - 1) + gy[b + o] * (v - 1);
      const double g = c + (d - c) * m;
      out[k] += g + (e + (f - e) * m - g) * t;
    }
  }
}
/** What to multiply a channel by so that its light comes to that of `mean`. */
double gainTo(const Floats& f, double mean) {
  const auto& light = LIGHT();
  const double size = static_cast<double>(f.size()), want = light[toInt(round(mean))];
  Ints many(1024);
  for (const double v : f) many[min(1023, max(0, toInt(floor(v * 2))))]++;
  const auto lightAt = [&](double gain) {
    double s = 0;
    for (int i = 0; i < 1024; i++) if (many[i]) {
      const double v = min(255, (i + 0.5) * 0.5 * gain);
      const int a = static_cast<int>(v), c = min(255, a + 1);
      s += many[i] * (light[a] + (light[c] - light[a]) * (v - a));
    }
    return s / size;
  };
  double lo = 0.02, hi = 50;
  for (int i = 0; i < 26; i++) {
    const double mid = sqrt(lo * hi);
    (lightAt(mid) < want ? lo : hi) = mid;
  }
  return sqrt(lo * hi);
}
}  // namespace

const std::array<F32, 1025>& TURN() {
  static const auto all = [] { std::array<F32, 1025> t; for (int i = 0; i <= 1024; i++) t[i] = sin((i / 1024.0) * TAU); return t; }();
  return all;
}

Sheet::Sheet(int n, double metres, uint32_t seed, double rough)
    : n(n), metres(metres), seed(seed), m(n - 1), count(n * n), px(metres / n), h(count), r(count), g(count), b(count), k(count, F32(rough)), hollow{metres / 90, metres / 24} {}
Floats Sheet::noise(std::string_view name, double every, int octaves, double gain, Opt<double> tall) const {
  Floats out(count);
  const uint32_t from = hash(seed, name);
  int fx = max(1, toInt(round(metres / every))), fy = max(1, toInt(round(metres / tall.value_or(every))));
  double total = 0, a = 1;
  for (int i = 0; i < octaves; i++, a *= gain) total += a;
  a = 1 / total;
  for (int i = 0; i < octaves && (i == 0 || (fx <= n / 2 && fy <= n / 2)); i++, a *= gain, fx *= 2, fy *= 2) swells(out, n, min(fx, n), min(fy, n), from + i * 7919, a);
  return out;
}
const Floats& Sheet::grain() {
  if (!grainy.empty()) return grainy;
  Floats raw(count), out(count);
  uint32_t a = hash(seed, "grain") | 1;
  for (F32& v : raw) {
    a ^= a << 13, a ^= a >> 17, a ^= a << 5;
    v = static_cast<int32_t>(a) / 2147483648.0;
  }
  for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) out[j * n + i] = raw[j * n + i] * 0.8 + (raw[j * n + ((i + 1) & m)] + raw[((j + 1) & m) * n + i]) * 0.35;
  return grainy = std::move(out);
}
Floats Sheet::blur(const Floats& f, double reach, int times) const {
  const int w = min((n >> 1) - 1, max(1, toInt(round(reach / px))));
  const double one = 1.0 / (2 * w + 1);
  Floats a, b(count), c(count);
  for (int t = 0; t < times; t++) {
    const Floats& from = t ? a : f;
    for (int j = 0; j < n; j++) {
      const int o = j * n;
      double s = 0;
      for (int i = -w; i <= w; i++) s += from[o + (i & m)];
      for (int i = 0; i < n; i++) b[o + i] = s * one, s += from[o + ((i + w + 1) & m)] - from[o + ((i - w) & m)];
    }
    for (int i = 0; i < n; i++) {
      double s = 0;
      for (int j = -w; j <= w; j++) s += b[(j & m) * n + i];
      for (int j = 0; j < n; j++) c[j * n + i] = s * one, s += b[((j + w + 1) & m) * n + i] - b[((j - w) & m) * n + i];
    }
    if (!t) a.resize(count);
    std::swap(a, c);
  }
  return a;
}
Cells Sheet::cells(std::string_view name, double every, const Lattice& o) const {
  const int gx = max(3, toInt(round(metres / every))), gy = max(3, toInt(round(metres / o.tall.value_or(every)))), many = gx * gy;
  const uint32_t from = hash(seed, name);
  Cells of{Ints(count), Floats(count), Floats(many), Floats(many), many};
  Floats &x = of.x, &y = of.y;
  const auto wrap = [](double v, double by) { return v - round(v / by) * by; };
  for (int j = 0; j < gy; j++) for (int i = 0; i < gx; i++) {
    const uint32_t h = hash2(from, i, j);
    x[j * gx + i] = i + 0.5 + ((h & 0xffff) / 65536.0 - 0.5) * o.loose, y[j * gx + i] = j + 0.5 + ((h >> 16) / 65536.0 - 0.5) * o.loose;
  }
  for (int t = 0; t < o.even; t++) {
    const Floats x0 = x, y0 = y;
    for (int j = 0; j < gy; j++) for (int i = 0; i < gx; i++) {
      const int c = j * gx + i;
      double sx = 0, sy = 0;
      for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) {
        const int d = ((j + q + gy) % gy) * gx + ((i + p + gx) % gx);
        if (d == c) continue;
        const double ux = wrap(x0[c] - x0[d], gx), uy = wrap(y0[c] - y0[d], gy), l = ux * ux + uy * uy + 0.05, f = 0.09 / l;
        sx += ux * f, sy += uy * f;
      }
      x[c] += clamp(sx, -0.25, 0.25), y[c] += clamp(sy, -0.25, 0.25);
    }
  }
  const double sx = gx / metres, sy = gy / metres;
  std::array<int, 25> at;
  std::array<double, 25> ax, ay;
  std::array<double, 625> one;
  double li = NaN, lj = NaN;
  for (int j = 0, k = 0; j < n; j++) for (int i = 0; i < n; i++, k++) {
    double u = (i + 0.5) * px * sx, v = (j + 0.5) * px * sy;
    if (o.bend.x) u += (*o.bend.x)[k] * o.bend.by * sx, v += (*o.bend.y)[k] * o.bend.by * sy;
    const int ci = toInt(floor(u)), cj = toInt(floor(v));
    if (ci != li || cj != lj) {
      // the 25 that may be nearest are the same all over a square of the lattice
      li = ci, lj = cj, one.fill(-1);
      for (int q = -2, w = 0; q <= 2; q++) for (int p = -2; p <= 2; p++, w++) {
        const int ii = ((ci + p) % gx + gx) % gx, jj = ((cj + q) % gy + gy) % gy, c = jj * gx + ii;
        at[w] = c, ax[w] = x[c] + ci + p - ii, ay[w] = y[c] + cj + q - jj;
      }
    }
    double best = 1e9, e = 1e9;
    int who = 0;
    for (int w = 0; w < 25; w++) {
      const double dx = ax[w] - u, dy = ay[w] - v, d = dx * dx + dy * dy;
      if (d < best) best = d, who = w;
    }
    for (int q = 0; q < 25; q++) {
      if (q == who) continue;
      const double wx = ax[q] - ax[who], wy = ay[q] - ay[who];
      // one over how far apart the two are, in metres
      double& f = one[who * 25 + q];
      if (f < 0) f = sqrt((wx * sx) * (wx * sx) + (wy * sy) * (wy * sy)), f = f < 1e-6 ? 0 : 1 / f;
      if (f == 0) continue;
      const double d = ((ax[q] + ax[who] - u - u) * wx + (ay[q] + ay[who] - v - v) * wy) * 0.5 * f;
      if (d < e) e = d;
    }
    of.id[k] = at[who], of.edge[k] = max(0, e);
  }
  for (int c = 0; c < many; c++) x[c] /= sx, y[c] /= sy;
  return of;
}
Floats Sheet::flakes(std::string_view name, double every, const Broken& o) const {
  const int gx = max(3, toInt(round(metres / every))), gy = max(3, toInt(round(metres / o.tall.value_or(every)))), many = gx * gy;
  const uint32_t from = hash(seed, name);
  Rng r = rng(name);
  Floats out(count), x(many), y(many), a(many), tx(many), ty(many);
  const double k = abs(o.cup), sign = o.cup < 0 ? -1 : 1, sx = gx / metres, sy = gy / metres;
  for (int c = 0; c < many; c++) {
    const uint32_t h = hash2(from, c % gx, c / gx);
    x[c] = 0.5 + ((h & 0xffff) / 65536.0 - 0.5) * 0.9, y[c] = 0.5 + ((h >> 16) / 65536.0 - 0.5) * 0.9, a[c] = r.range(-0.18, 0.18), tx[c] = r.range(-o.tip, o.tip), ty[c] = r.range(-o.tip, o.tip);
  }
  double sum = 0;
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    double u = (p + 0.5) * px * sx, v = (j + 0.5) * px * sy;
    if (o.bend.x) u += (*o.bend.x)[i] * o.bend.by * sx, v += (*o.bend.y)[i] * o.bend.by * sy;
    const int ci = toInt(floor(u)), cj = toInt(floor(v));
    const double fu = u - ci, fv = v - cj;
    int at[5], up[5];
    for (int q = 0; q < 5; q++) at[q] = (((ci + q - 2) % gx) + gx) % gx, up[q] = ((((cj + q - 2) % gy) + gy) % gy) * gx;
    double best = 1e9;
    for (int w = 0; w < 5; w++) for (int q = 0; q < 5; q++) {
      const int c = up[w] + at[q];
      const double dx = fu - (x[c] + q - 2), dy = fv - (y[c] + w - 2), h = a[c] + tx[c] * dx + ty[c] * dy + k * (dx * dx + dy * dy);
      if (h < best) best = h;
    }
    const double high = best * sign * every;
    out[i] = high, sum += high;
  }
  sum /= count;
  for (F32& v : out) v -= sum;
  return out;
}
Floats Sheet::joint(double a, double b, double off, const Floats& wander, double by) const {
  Floats out(count);
  const double k = metres / sqrt(a * a + b * b);
  for (int j = 0, i = 0; j < n; j++) for (int p = 0; p < n; p++, i++) {
    const double f = (a * p + b * j) / n + off + (wander[i] * by) / k;
    out[i] = abs(f - round(f)) * k;
  }
  return out;
}
void Sheet::scatter(std::string_view name, double every, Call<void(double, double, Rng&)> put, double loose) const {
  const int c = max(1, toInt(round(metres / every)));
  const double step = metres / c;
  Rng r = rng(name);
  Ints order(c * c);
  for (int i = 0; i < c * c; i++) order[i] = i;
  for (int i = c * c - 1; i > 0; i--) std::swap(order[i], order[static_cast<int>(r() * (i + 1))]);
  for (const int q : order) {
    const double x = ((q % c) + 0.5 + (r() - 0.5) * loose) * step, y = (q / c + 0.5 + (r() - 0.5) * loose) * step;
    put(x, y, r);
  }
}
List<Sheet::Round> Sheet::pack(std::string_view name, double great, double small, const Packing& o) const {
  Rng r = rng(name);
  List<Round> out;
  const int g = max(1, toInt(floor(metres / (great * 2))));
  const double step = metres / g;
  List<List<int>> bins(g * g);
  for (double s = great; s >= small; s *= o.grow) for (int t = toInt(round(((metres * metres) / (4 * s * s)) * o.tries)); t > 0; t--) {
    const double x = r() * metres, y = r() * metres, q = s * (0.92 + 0.16 * r());
    const int ci = toInt(floor(x / step)), cj = toInt(floor(y / step));
    bool free = true;
    for (int dj = -1; dj <= 1 && free; dj++) for (int di = -1; di <= 1 && free; di++) free = !some(bins[((cj + dj + g) % g) * g + ((ci + di + g) % g)], [&](int w) {
      double dx = abs(out[w].x - x), dy = abs(out[w].y - y);
      if (dx > metres / 2) dx = metres - dx;
      if (dy > metres / 2) dy = metres - dy;
      const double need = (out[w].r + q) * o.close;
      return dx * dx + dy * dy < need * need;
    });
    if (free) bins[min(g - 1, cj) * g + min(g - 1, ci)].push_back(static_cast<int>(out.size())), out.push_back({x, y, q});
  }
  return out;
}

void Sheet::blade(const Blade& o) {
  const Rgb &foot = o.foot, &top = o.top;
  const double hump = o.wide * 0.35;
  trace(o.x, o.y, o.dx, o.dy, o.bend, o.wide, o.wide * o.tip, [&](int i, double a, double s, double t) {
    const double e = 1 + o.fold * s;
    r[i] += ((foot[0] + (top[0] - foot[0]) * t) * e - r[i]) * a, g[i] += ((foot[1] + (top[1] - foot[1]) * t) * e - g[i]) * a, b[i] += ((foot[2] + (top[2] - foot[2]) * t) * e - b[i]) * a;
    h[i] += (o.h0 + (o.h1 - o.h0) * (2 * t - t * t) + hump * (1 - s * s) - h[i]) * a;
  });
}
void Sheet::chip(const Chip& c, Rng& rnd) {
  if (c.r < px * 0.9 && !c.vein) return crumb(c);
  const Floats& grain = this->grain();
  const int sides = c.sides, slide = rnd.int_(0, count - 1);
  const double ca = COS(c.turn), sa = SIN(c.turn), reach = c.r * max(1, c.long_) * 1.12 + px;
  const double veinAt = rnd.range(-0.4, 0.4), veinX = rnd.range(-1, 1), tx = rnd.range(-0.35, 0.35), ty = rnd.range(-0.35, 0.35);
  double nx[12], ny[12], nd[12], ns[12];
  for (int s = 0; s < sides; s++) {
    const double a = ((s + rnd.range(-0.3, 0.3)) / sides) * 6.2831853;
    nx[s] = COS(a), ny[s] = SIN(a), nd[s] = rnd.range(c.worn ? 0.84 : 0.66, 1.04), ns[s] = rnd.range(0.5, 2.2);
  }
  spot(c.x, c.y, reach, [&](int i, double dx, double dy) {
    const double u = (dx * ca + dy * sa) / (c.r * c.long_), v = (-dx * sa + dy * ca) / c.r;
    double f = 0, up = 1e9;
    if (c.worn) {
      for (int s = 0; s < sides; s++) {
        const double q = (u * nx[s] + v * ny[s]) / nd[s];
        if (q > 0) f += q * q * q * q;
      }
      f = sqrt(sqrt(f)) * 0.93;
    } else for (int s = 0; s < sides; s++) {
      const double q = u * nx[s] + v * ny[s], e = (nd[s] - q) * ns[s];
      if (q / nd[s] > f) f = q / nd[s];
      if (e < up) up = e;
    }
    const double a = clamp(((1 - f) * c.r) / px + 0.5);
    if (a <= 0) return;
    const double top = c.worn ? sqrt(max(0, 1 - f * f * f)) : min(0.8 + tx * u + ty * v, max(0, up)), z = c.lift + c.high * top, w = grain[(i + slide) & (count - 1)], lightness = 1 + w * c.speck;
    Rgb of = c.color;
    if (c.vein && abs(v + u * veinX - veinAt + w * 0.03) < 0.09) of = mix(of, *c.vein, 0.75);
    r[i] += (of[0] * lightness - r[i]) * a, g[i] += (of[1] * lightness - g[i]) * a, b[i] += (of[2] * lightness - b[i]) * a, h[i] += (z - h[i]) * a;
  });
}
/** A stone too small for its sides to be seen: thousands of them lie on some ground, and all that shows is where. */
void Sheet::crumb(const Chip& c) {
  const double ca = COS(c.turn), sa = SIN(c.turn);
  spot(c.x, c.y, c.r * max(1, c.long_) + px, [&](int i, double dx, double dy) {
    const double u = (dx * ca + dy * sa) / c.long_, v = -dx * sa + dy * ca, f = sqrt(u * u + v * v), a = clamp((c.r - f) / px + 0.5);
    if (a > 0) r[i] += (c.color[0] - r[i]) * a, g[i] += (c.color[1] - g[i]) * a, b[i] += (c.color[2] - b[i]) * a, h[i] += (c.lift + c.high * 0.8 - h[i]) * a;
  });
}
void Sheet::slab(const Slab& o, Rng& rnd) {
  const Floats& grain = this->grain();
  const double hw = o.wide / 2, hh = o.tall / 2, round = o.round, wear = o.wear.value_or(round);
  const int64_t slide = rnd.int_(0, count - 1);
  const double sx = rnd.range(-o.tilt, o.tilt), sy = rnd.range(-o.tilt, o.tilt), skew = rnd.range(-0.03, 0.03), lean = rnd.range(-0.03, 0.03);
  spot(o.x, o.y, max(hw, hh) + px, [&](int i, double dx, double dy) {
    const double u = abs(dx + dy * skew) - hw + round, v = abs(dy + dx * lean) - hh + round;
    if (u > round + px || v > round + px) return;
    const double a = u > 0 ? u : 0, b = v > 0 ? v : 0, in = round - sqrt(a * a + b * b) - min(0, max(u, v)) - grain[(i + slide * 3) % count] * wear * 0.12, c = clamp(in / px + 0.5);
    if (c <= 0) return;
    const double e = clamp(in / max(wear, 1e-6)), z = o.lift + o.high * sqrt(1 - (1 - e) * (1 - e)) + dx * sx + dy * sy + o.dome * (1 - (dx * dx) / (hw * hw)) * (1 - (dy * dy) / (hh * hh));
    over(i, c, o.color, 1 + grain[(i + slide) % count] * o.speck), h[i] += (z - h[i]) * c;
  });
}

Floats Sheet::open(double strength) const {
  Floats out(count, F32(1));
  for (const double reach : hollow) {
    const Floats soft = blur(h, reach);
    const double k = (1.25 * strength) / max(reach, px * 1.5);
    for (int i = 0; i < count; i++) if (const double d = (soft[i] - h[i]) * k; d > 0) out[i] *= 1 / (1 + d);
  }
  return out;
}
void Sheet::level(double by) {
  if (by <= 0) return;
  Floats l(count);
  double all = 0;
  for (int i = 0; i < count; i++) {
    const double v = r[i] * 0.3 + g[i] * 0.59 + b[i] * 0.11;
    l[i] = v, all += v;
  }
  const Floats broad = blur(l, metres / 9);
  all /= count;
  for (int i = 0; i < count; i++) {
    const double q = 1 + (all / max(broad[i], 1e-3) - 1) * by;
    r[i] *= q, g[i] *= q, b[i] *= q;
  }
}
Sheet::Pictures Sheet::finish(const Rgb& mean) {
  Pictures to{Bytes(count * 4), Bytes(count * 4), 0};
  Bytes &color = to.color, &detail = to.detail;
  const Floats light = open();
  if (bake > 0) for (int i = 0; i < count; i++) {
    // (what is shut in is lit by its neighbours: darker, and a little warmer)
    const double q = 1 - (1 - light[i]) * bake;
    r[i] *= q, g[i] *= q * 0.995 + 0.005 * q * q, b[i] *= q * (0.94 + 0.06 * q);
  }
  level(even);
  int c = 0;
  for (const Floats* f : {&r, &g, &b}) {
    const double gain = gainTo(*f, mean[c]);
    for (int i = 0; i < count; i++) color[i * 4 + c] = toByte(clamp((*f)[i] * gain + 0.5, 0, 255));
    c++;
  }
  const double lo = minOf(h), hi = maxOf(h), up = hi - lo > 1e-9 ? 255 / (hi - lo) : 0, q = 0.5 / px;
  to.deep = hi - lo;
  for (int j = 0, i = 0; j < n; j++) {
    const int a = ((j + 1) & m) * n, d = ((j - 1) & m) * n, o = j * n;
    for (int p = 0; p < n; p++, i++) {
      const double x = (h[o + ((p - 1) & m)] - h[o + ((p + 1) & m)]) * q, y = (h[d + p] - h[a + p]) * q, l = 127 / sqrt(1 + x * x + y * y);
      color[i * 4 + 3] = toByte((h[i] - lo) * up + 0.5);
      detail[i * 4] = toByte(128.5 + x * l), detail[i * 4 + 1] = toByte(128.5 + y * l), detail[i * 4 + 2] = toByte(clamp(k[i], 0.04, 1) * 255), detail[i * 4 + 3] = toByte(light[i] * 255);
    }
  }
  return to;
}

}  // namespace env::surface
