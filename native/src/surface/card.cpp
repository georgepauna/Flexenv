#include "card.h"
#include "../rng.h"
#include "sheet.h"

namespace env::surface {

/** Half the width of a leaf along its length, 65 steps, 1 at the widest. */
const Floats& Card::cutOf(const Leaf& l) {
  const double q = l.tip, p = l.foot ? *l.foot : clamp((q * l.belly) / (1 - l.belly), 0.3, 2);
  Floats& t = cuts[{p, q}];
  if (t.empty()) {
    const double top = pow(p / (p + q), p) * pow(q / (p + q), q);
    for (int i = 0; i < 66; i++) t.push_back(i >= 64 ? 0 : (pow(i / 64.0, p) * pow(1 - i / 64.0, q)) / top);
  }
  return t;
}
Card::Card(int n, const Manner& manner) : r(n * n), g(n * n), b(n * n), a(n * n), nx(n * n), ny(n * n), line(max(0.0085, 1.3 / n)), n(n), manner(manner) {}
/** Laid over what is there. */
inline void Card::over(int i, double a, double r, double g, double b, double nx, double ny) {
  const double k = 1 - a;
  this->r[i] = this->r[i] * k + r * a, this->g[i] = this->g[i] * k + g * a, this->b[i] = this->b[i] * k + b * a, this->nx[i] = this->nx[i] * k + nx * a, this->ny[i] = this->ny[i] * k + ny * a, this->a[i] = this->a[i] * k + a;
}
inline void Card::shade(int i, double k) { r[i] *= k, g[i] *= k * 1.01 > 1 ? 1 : k * 1.01, b[i] *= k; }

void Card::leaf(const Drawn& o) {
  const auto [real, painted, ink, flat] = manner;
  const Leaf& l = o.leaf;
  const Tone& tone = o.tone;
  const bool part = o.part, petal = o.petal;
  const Floats& cut = cutOf(l);
  const double L = o.long_ * n, W = (l.wide * L * o.squash) / 2, x0 = o.x * n - 0.5, y0 = o.y * n - 0.5, ca = COS(o.turn), sa = SIN(o.turn), bow = o.bow * L, pen = line * n, thin = min(pen, W * 0.3);
  const double halo = part || ink ? 0 : min(n * (real ? 0.016 : painted ? 0.02 : 0.012), W * 0.45);
  const double ex = x0 + ca * L, ey = y0 + sa * L, pad = W + abs(bow) + halo + 2;
  const int i0 = max(0, toInt(floor(min(x0, ex) - pad))), i1 = min(n - 1, toInt(ceil(max(x0, ex) + pad))), j0 = max(0, toInt(floor(min(y0, ey) - pad))), j1 = min(n - 1, toInt(ceil(max(y0, ey) + pad)));
  const double lobes = l.lobes[0], lobeDeep = l.lobes[1], teeth = l.teeth[0], toothDeep = l.teeth[1], heart = l.heart, veins = l.veins, steep = l.steep, along = l.along, fold = l.fold, seen = clamp(L / 26 - 0.4);
  const double tiltA = (roll2(o.seed, 1, 2) - 0.5) * 0.5, tiltB = (roll2(o.seed, 3, 4) - 0.5) * 0.6, dusk = 1 + (roll2(o.seed, 5, 6) - 0.5) * 0.06, penned = min(6, ceil(veins * 0.6));
  const uint32_t streak = hash(o.seed, "streak");
  const int flip = -sa * 0.5 + ca * 0.6 > 0 ? 1 : -1;
  for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
    const double dx = i - x0, dy = j - y0, u = dx * ca + dy * sa, t = u / L;
    if (t < -0.04 || t > 1.04) continue;
    const double tc = clamp(t), v = -dx * sa + dy * ca - bow * 4 * tc * (1 - tc), s = abs(v), q = tc * 64;
    const int e = static_cast<int>(q);
    double w = (cut[e] + (cut[e + 1] - cut[e]) * (q - e)) * W, lean = 1.16, front = 1e9;
    if (s > w + halo + 2) continue;
    const double near = s / L;
    if (lobes != 0) {
      // (how steep the edge is here, so that a line along it is of one width)
      const double f = lobes * (tc - near * 0.55) + 0.35, c = 0.5 - 0.5 * COS(f * TAU), cutIn = lobeDeep * smooth(0.02, 0.2, tc) * smooth(1, 0.86, tc), g = (-w * cutIn * c * SIN(f * TAU) * TAU * lobes) / L, h = 1 - 0.55 * g;
      w *= 1 - cutIn * c * c, lean = sqrt(g * g + h * h);
    }
    if (teeth != 0) {
      // each tooth widens towards the tip, and ends at once
      const double f = teeth * (tc - near * 0.7), left = 1 - f + floor(f), deep = toothDeep * smooth(0, 0.1, tc) * smooth(1.02, 0.9, tc);
      if (s > w * (1 - deep)) front = (left / teeth) * L * 0.82;
      w *= 1 - deep * left;
    }
    double d = min((w - s) / lean, front);
    if (heart != 0 && t < heart) d = min(d, (s - (heart - tc) * L * 0.5) * 0.8);
    d = min(d, u + 0.5, L - u + 0.5);
    const double a = clamp(d + 0.5);
    const int at = j * n + i;
    if (a <= 0) {
      // what lies beneath is in its shade
      if (d > -halo && this->a[at] > 0) shade(at, 1 - (flat ? 0.1 : 0.3) * (1 + d / halo) * (dy * 0.4 - dx * 0.2 < w ? 1 : 0.6));
      continue;
    }
    const int side = v * flip > 0 ? 1 : -1;
    const double z = w > 0.5 ? s / w : 1;
    double k = 1, nl = 0, na = (tc - 0.45) * 0.5;
    if (real) {
      const double rib = petal ? 0 : clamp(1.15 - s / max(0.75, L * 0.011)) * smooth(1, 0.75, tc), g = along != 0 ? (v / max(W, 1)) * along + 9 : veins * (tc - near * steep), f = g - floor(g);
      const double vein = along != 0 ? (f < 0.3 ? 0.4 * seen : 0) : veins != 0 ? clamp(1 - (min(f, 1 - f) / veins) * L * 0.75 / 0.8) * seen * smooth(1.05, 0.7, z) : 0;
      k = (0.8 + 0.16 * tc + 0.06 * z) * (1 + 0.035 * side) * (1 + (f - 0.5) * 0.09 * seen * (veins != 0 ? 1 : 0)) * dusk;
      k += petal ? -vein * 0.05 : (rib * 0.16 * seen + vein * 0.1) * k;
      nl = (v > 0 ? 1 : -1) * -fold * (0.4 + 0.6 * (1 - z)) + (v / max(W, 1)) * 0.55 + (f - 0.5) * 0.22 * seen * (v > 0 ? 1 : -1) + tiltB;
    } else if (painted) {
      // laid on in a few strokes that run the way the leaf does
      const double lane = floor((v / max(W, 1)) * 3.5 + 20 + tc * 1.2), hair = roll2(streak, lane, 0), rib = petal ? 0 : clamp(1.2 - s / max(0.8, L * 0.016)) * smooth(0.95, 0.6, tc) * 0.12;
      k = 0.76 + 0.14 * tc + 0.1 * side * (petal ? 0.4 : 1) + (hair - 0.5) * 0.14 + rib;
      nl = (v / max(W, 1)) * 0.5 + tiltB * 0.6, na *= 0.8;
    } else k = side > 0 || petal ? 1 : ink ? 0.8 : 0.88;
    double r = tone[0] * k, g = tone[1] * k, b = tone[2] * k;
    // a leaf is a little yellower where it is thin and light comes through
    if (real && !petal) r *= 1 + 0.05 * z, b *= 1 - 0.08 * z;
    if (painted && !petal) r *= 0.97 + 0.08 * (k - 0.6), b *= 1.12 - 0.3 * (k - 0.6);
    if (ink) {
      const double heavy = thin * (v * flip < 0 ? 1.25 : 0.8), out = part ? 0 : clamp(heavy - d + 0.5) * min(1, heavy * 1.4), rib = petal || W < pen * 2 ? 0 : clamp(pen * 0.42 * (1 - tc * 0.6) - s + 0.5) * smooth(0.96, 0.86, tc);
      const double f = penned * (tc - near * steep), c = f - floor(f), vein = veins != 0 && !petal && L > n * 0.13 ? clamp(0.75 - (min(c, 1 - c) / penned) * L * 0.8) * smooth(0.72, 0.5, z) * smooth(0, 0.12, tc) * 0.75 : 0, m = max(out, rib, vein);
      r += (INK[0] - r) * m, g += (INK[1] - g) * m, b += (INK[2] - b) * m;
    }
    over(at, a, r, g, b, clamp(ca * (na + tiltA) - sa * nl, -0.9, 0.9), clamp(sa * (na + tiltA) + ca * nl, -0.9, 0.9));
  }
}
/** Along a straight line: how much of each pixel is covered, how far across and along, and the way across. */
template <class F> void Card::trace(double x, double y, double dx, double dy, double w0, double w1, F&& put) {
  const bool flat = abs(dx) > abs(dy);
  const double a0 = (flat ? x : y) * n - 0.5, b0 = (flat ? y : x) * n - 0.5, da = (flat ? dx : dy) * n, db = (flat ? dy : dx) * n, l = sqrt(da * da + db * db);
  if (l < 1e-6) return;
  const double slope = abs(da) < 1e-9 ? 0 : db / da, lean = sqrt(1 + slope * slope), px = (flat ? -slope : 1) / lean, py = (flat ? 1 : -slope) / lean;
  const int first = toInt(ceil(min(a0, a0 + da))), last = toInt(ceil(max(a0, a0 + da))) - 1;
  for (int q = max(0, first); q <= min(n - 1, max(last, first)); q++) {
    const double t = clamp((q - a0) / da), mid = b0 + db * t, w = (w0 + (w1 - w0) * t) * n * 0.5 * lean, hw = w < 0.5 ? 0.5 : w, a = w < 0.5 ? w * 2 : 1, end = min(n, mid + hw + 0.5);
    for (int p = max(0, toInt(ceil(mid - hw - 0.5))); p < end; p++) {
      const double c = min(p + 0.5, mid + hw) - max(p - 0.5, mid - hw);
      if (c > 0) put(flat ? p * n + q : q * n + p, c > 1 ? a : c * a, clamp((p - mid) / hw, -1, 1), t, px, py);
    }
  }
}
void Card::ribbon(const List<double>& p, Call<double(double)> wide, Call<Tone(double)> tone, bool outline) {
  const auto [real, painted, ink, flat] = manner;
  const int m = static_cast<int>(p.size()) / 2 - 1;
  const double shaded = real ? 0.16 : 0.12;
  const auto grow = [&](double w) { return w + min(line * 1.5, w * 0.75); };
  for (int pass = ink && outline ? 0 : 1; pass < 2; pass++) for (int q = 0; q < m; q++) {
    const double x = p[q * 2], y = p[q * 2 + 1], w0 = wide(double(q) / m), w1 = wide((q + 1.0) / m);
    trace(x, y, p[q * 2 + 2] - x, p[q * 2 + 3] - y, pass ? w0 : grow(w0), pass ? w1 : grow(w1), [&, plain = ink || flat, real = real](int i, double a, double across, double t, double px, double py) {
      if (!pass) return over(i, a, INK[0], INK[1], INK[2], 0, 0);
      const Tone c = tone((q + t) / m);
      const double k = plain ? 1 : 1 - shaded * (real ? across : sign(across)) * (px > 0 ? 1 : -1), z = 0.55 * across;
      over(i, a, c[0] * k, c[1] * k, c[2] * k, px * z, py * z);
    });
  }
}
void Card::ball(double x, double y, double r, const Tone& tone, double high, const Turned& o) {
  const auto [real, painted, ink, flat] = manner;
  const double cx = x * n - 0.5, cy = y * n - 0.5, R = r * n, reach = R * max(1, high) + 2, ca = COS(o.turn), sa = SIN(o.turn), pen = min(line * n * 0.9, R * 0.35), halo = ink ? 0 : n * 0.01;
  const double i1 = min(n - 1, cx + reach + halo), j1 = min(n - 1, cy + reach + halo);
  for (int j = max(0, toInt(floor(cy - reach - halo))); j <= j1; j++) for (int i = max(0, toInt(floor(cx - reach - halo))); i <= i1; i++) {
    const double dx = i - cx, dy = j - cy, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / high, f = sqrt(u * u + v * v), d = (R - f) * min(1, high), a = clamp(d + 0.5);
    const int at = j * n + i;
    if (a <= 0) {
      if (d > -halo && this->a[at] > 0) shade(at, 1 - 0.25 * (1 + d / halo));
      continue;
    }
    const double z = f / R, up = (-dx * 0.5 + dy * 0.6) / reach;
    double k = flat ? (up > -0.12 ? 1 : 0.86) : ink ? 1 : 0.86 + up * 0.32 - z * z * 0.08;
    if (o.grain != 0 && !flat) k *= 1 + o.grain * (roll2(7, floor(i / 1.6), floor(j / 1.6)) - 0.5);
    const double m = ink ? clamp(pen - d + 0.5) : 0, s = z * 0.75 / max(1, reach / R);
    over(at, a, tone[0] * k * (1 - m) + INK[0] * m, tone[1] * k * (1 - m) + INK[1] * m, tone[2] * k * (1 - m) + INK[2] * m, (dx / R) * s, (dy / R) * s);
  }
}
void Card::shape(double x0, double y0, double x1, double y1, Call<double(double, double, Spot&)> f) {
  Spot put{{1, 1, 1}, 0, 0};
  const double pen = line * n, i1 = min(n, x1 * n), j1 = min(n, y1 * n);
  for (int j = max(0, toInt(floor(y0 * n))); j < j1; j++) for (int i = max(0, toInt(floor(x0 * n))); i < i1; i++) {
    const double d = f((i + 0.5) / n, (j + 0.5) / n, put) * n, a = clamp(d + 0.5);
    if (a <= 0) continue;
    const double m = manner.ink ? clamp(pen - d + 0.5) : 0;
    const Tone& c = put.tone;
    over(j * n + i, a, c[0] + (INK[0] - c[0]) * m, c[1] + (INK[1] - c[1]) * m, c[2] + (INK[2] - c[2]) * m, put.nx, put.ny);
  }
}
Card::Pictures Card::finish(bool stalk, double dull) {
  const int c = n * n;
  if (stalk) {
    const double cx = PLAIN[0] * n - 0.5, cy = PLAIN[1] * n - 0.5, half = max(1.5, n * 0.0095), top = min(n, n * 0.06 + 2);
    for (int j = 0; j < top; j++) for (int i = toInt(floor(cx - half - 1)); i <= cx + half + 1; i++) {
      const double e = clamp(half - abs(i - cx) + 0.5) * clamp(cy + n * 0.03 - j < 0 ? 0 : (cy + n * 0.03 - j) / (n * 0.02));
      if (e > 0) over(j * n + i, min(1, e), 1, 1, 1, 0, 0);
    }
  }
  // coarser and coarser pictures, each the mean of what is covered; then back down, filling what is not
  struct Set { int n; std::array<Floats, 3> f; Floats a; };
  List<Set> sets{{n, {r, g, b}, a}};
  for (int m = n >> 1; m >= 1; m >>= 1) {
    const Set& last = sets.back();
    Set o{m, {Floats(m * m), Floats(m * m), Floats(m * m)}, Floats(m * m)};
    for (int j = 0; j < m; j++) for (int i = 0; i < m; i++) {
      const int p = j * 2 * last.n + i * 2, q = p + last.n, k = j * m + i;
      const double s = last.a[p] + last.a[p + 1] + last.a[q] + last.a[q + 1], w = s > 1 ? 1 / s : 1;
      o.a[k] = s * w;
      for (int e = 0; e < 3; e++) o.f[e][k] = (last.f[e][p] + last.f[e][p + 1] + last.f[e][q] + last.f[e][q + 1]) * w;
    }
    sets.push_back(std::move(o));
  }
  for (int q = static_cast<int>(sets.size()) - 2; q >= 0; q--) {
    Set& o = sets[q];
    const Set& up = sets[q + 1];
    for (int j = 0; j < o.n; j++) for (int i = 0; i < o.n; i++) {
      const int k = j * o.n + i, p = (j >> 1) * up.n + (i >> 1);
      const double w = 1 - o.a[k];
      if (w > 0) for (int e = 0; e < 3; e++) o.f[e][k] += up.f[e][p] * w;
    }
  }
  Pictures to{Bytes(c * 4), Bytes(c * 4)};
  Bytes &color = to.color, &ways = to.ways;
  for (int i = 0; i < c; i++) {
    for (int e = 0; e < 3; e++) color[i * 4 + e] = toByte(clamp(sets[0].f[e][i]) * 255 + 0.5);
    const double s = a[i] > 0.02 ? 1 / a[i] : 0, x = nx[i] * s, y = ny[i] * s, l = 127 / sqrt(1 + x * x + y * y);
    color[i * 4 + 3] = toByte(clamp(a[i]) * 255 + 0.5), ways[i * 4] = toByte(128.5 + x * l), ways[i * 4 + 1] = toByte(128.5 + y * l), ways[i * 4 + 2] = toByte(dull * 255), ways[i * 4 + 3] = 255;
  }
  return to;
}

double coverage(const LeafPicture& p, double cut) {
  const double least = cut * 255;
  int s = 0;
  for (std::size_t i = 3; i < p.color.size(); i += 4) if (p.color[i] >= least) s++;
  return s * 4.0 / p.color.size();
}
List<LeafPicture> leafMips(const LeafPicture& p, double cut) {
  const auto& light = LIGHT();
  const double want = coverage(p, cut), rough = p.rough.value_or(0);
  List<LeafPicture> out{p};
  Floats last(p.size * p.size);
  for (std::size_t i = 0; i < last.size(); i++) last[i] = p.color[i * 4 + 3];
  for (int n = p.size >> 1; n >= 1; n >>= 1) {
    const LeafPicture& from = out.back();
    const int w = from.size, many = n * n;
    LeafPicture to{n, Bytes(many * 4), Bytes(many * 4), p.rough};
    Floats a(many);
    const double holes = rough * (n > 100 ? 0 : n > 50 ? 0.6 : 1.1), keep = rough * (n > 100 ? 0.3 : 0.65);
    for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
      const int o = j * 2 * w + i * 2, k = j * n + i, at[4]{o, o + 1, o + w, o + w + 1};
      double sum = 0;
      for (const int q : at) sum += last[q];
      a[k] = sum / 4;
      // (one of the four, by lot, has more of a say than the rest)
      const int one = at[static_cast<int>(roll2(n, k, 1) * 4)];
      for (int c = 0; c < 3; c++) {
        double s = 0;
        int d = 0;
        for (const int q : at) s += light[from.color[q * 4 + c]] * (last[q] + 1), d += from.ways[q * 4 + c];
        to.color[k * 4 + c] = toByte(shown(lerp(s / (sum + 4), light[from.color[one * 4 + c]], keep)) + 0.5), to.ways[k * 4 + c] = toByte(d / 4.0 + 0.5);
      }
      to.ways[k * 4 + 3] = 255;
    }
    // the covering that leaves as much standing as there was
    Floats score = a;
    if (holes != 0) for (int k = 0; k < many; k++) score[k] = a[k] * (1 + (roll2(n, k, 3) - 0.5) * holes);
    Floats order = score;
    const auto mark = order.begin() + min(many - 1, max(0, toInt(round(many * (1 - want)))));
    std::nth_element(order.begin(), mark, order.end());
    const double line = *mark, gain = line > 0 ? min(8, (cut * 255 + 0.5) / line) : 1;
    // (between two pixels it is told by both: a hole must be as far below the cut as a leaf is above it, or it closes)
    for (int k = 0; k < many; k++) to.color[k * 4 + 3] = toByte(holes != 0 ? clamp(cut + ((score[k] - line) / 255) * 3) * 255 + 0.5 : min(255, a[k] * gain + 0.5));
    out.push_back(std::move(to)), last = std::move(a);
  }
  return out;
}

}  // namespace env::surface
