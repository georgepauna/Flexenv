#include "kit.h"

namespace env::catalogue {

Lay layOf(const PlaceContext& c, bool long_) {
  Rng r = c.rng("lay");
  const double w = c.size[0], d = c.size[1];
  const int flat = w > d * 1.2 ? 1 : d > w * 1.2 ? 0 : -1;
  double a;
  if (long_ && flat >= 0) {
    const double end = r.chance(0.5) ? TAU / 2 : 0;
    a = (flat * TAU) / 4 + end + r.range(-0.12, 0.12);
  } else a = r() * TAU;
  const double hand = r.chance(0.5) ? 1 : -1, s = sin(a), k = cos(a);
  const auto reach = [&](double x, double z) { return min(abs(x) > 1e-9 ? w / 2 / abs(x) : INF, abs(z) > 1e-9 ? d / 2 / abs(z) : INF); };
  return {.U = reach(k, s), .V = reach(s, k), .out = len(w, d) / 2, .hand = hand, .s = s, .k = k};
}

List<V2> curve(const List<V2>& p, int n) {
  List<V2> out;
  const int last = static_cast<int>(p.size()) - 1;
  for (int i = 0; i <= last; i++) {
    const V2& b = p[i];
    if (i == last) { out.push_back(b); break; }
    const V2 &a = p[max(0, i - 1)], &c = p[i + 1], &d = p[min(last, i + 2)];
    for (int k = 0; k < n; k++) {
      const double t = double(k) / n, w[4] = {((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t};
      out.push_back({a[0] * w[0] + b[0] * w[1] + c[0] * w[2] + d[0] * w[3], a[1] * w[0] + b[1] * w[1] + c[1] * w[2] + d[1] * w[3]});
    }
  }
  return out;
}
List<V2> winding(Rng& r, const Winding& o) {
  const V2 &a = o.a, &b = o.b;
  const double n = max(1.0, round(o.bends)), dx = b[0] - a[0], dz = b[1] - a[1], l = either(len(dx, dz), 1), side = r.chance(0.5) ? 1 : -1;
  List<V2> out{a};
  for (int i = 0; i < n; i++) {
    const double t = (i + 1 + r.range(-0.24, 0.24)) / (n + 1), q = o.swing * side * (i % 2 ? -1 : 1) * r.range(0.45, 1.25);
    out.push_back({lerp(a[0], b[0], t) - (dz / l) * q, lerp(a[1], b[1], t) + (dx / l) * q});
  }
  out.push_back(b);
  return out;
}
namespace {
double lengthOf(const List<V2>& line) {
  double s = 0;
  for (std::size_t i = 1; i < line.size(); i++) s = s + len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return s;
}
}  // namespace
List<V2> snake(Rng& r, const Snake& o) {
  const List<V2>& line = o.line;
  const double swing = o.swing, total = lengthOf(line), step = max(o.long_ / 13, total / 500);
  List<V2> out;
  double s = 0, off = 0, f = r() * TAU, bold = r.range(0.7, 1.3), fast = 1;
  for (int i = 0; i < 1600 && s < total; i++) {
    const V2 p = along(line, s / total), a = along(line, (s - step) / total), b = along(line, (s + step) / total);
    const double dx = b[0] - a[0], dz = b[1] - a[1], l = either(len(dx, dz), 1);
    out.push_back({p[0] - (dz / l) * off, p[1] + (dx / l) * off});
    if (i % 7 == 0) bold = lerp(bold, r.range(0.25, 1.55), 0.5), fast = r.range(0.7, 1.4);
    const double way = clamp(bold * sin(f) - 0.75 * clamp(off / swing, -2, 2), -1.75, 1.75), ahead = cos(way);
    s += step * max(ahead, -0.2), off = clamp(off + step * sin(way), -swing * 1.2, swing * 1.2), f += (TAU / 16) * fast;
  }
  out.push_back(line.back());
  return out;
}
V2 along(const List<V2>& line, double t) {
  const auto one = [&](std::size_t i) { return len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); };
  double s = clamp(t) * lengthOf(line);
  std::size_t i = 1;
  while (i < line.size() - 1 && s > one(i)) s -= one(i++);
  const double l = one(i), k = l > 0 ? min(1.0, s / l) : 0;
  return {lerp(line[i - 1][0], line[i][0], k), lerp(line[i - 1][1], line[i][1], k)};
}
List<V2> shortOf(const List<V2>& line, const List<V2>& other, double room) {
  const int n = findIndex(line, [&](const V2& p) { return offLine(other, p) < room; });
  return n < 0 ? line : slice(line, 0, max(2, n));
}
V2 nearest(const List<V2>& line, const V2& p) {
  const Along on = alongLine(line, p[0], p[1]);
  return {lerp(line[on.at][0], line[on.at + 1][0], on.t), lerp(line[on.at][1], line[on.at + 1][1], on.t)};
}

Ring blob(Rng& r, const Blob& o) {
  struct Wave { double k, m, f; };
  const int n = o.points;
  List<Wave> waves;
  double total = 0;
  for (const double k : {2.0, 3.0, 4.0, 5.0, 7.0}) waves.push_back({k, r.range(0.4, 1) / sqrt(k), r() * TAU});
  for (const Wave& w : waves) total += w.m;
  const double turn = o.turn ? *o.turn : r() * TAU, l = sqrt(o.long_.value_or(1)), c = cos(turn), s = sin(turn);
  Ring out;
  for (int i = 0; i < n; i++) {
    const double a = (double(i) / n) * TAU;
    double t = 0;
    for (const Wave& w : waves) t = t + w.m * cos(w.k * a + w.f);
    const double q = o.radius * (1 + (o.wild * 1.7 * t) / total), x = cos(a) * q * l, z = (sin(a) * q) / l;
    out.push_back({o.at[0] + x * c + z * s, o.at[1] - x * s + z * c});
  }
  return out;
}
List<V2> farther(const List<V2>& line) {
  const std::size_t n = line.size() - 1;
  const auto on = [](const V2& a, const V2& b) {
    const double k = 20000 / either(len(a[0] - b[0], a[1] - b[1]), 1);
    return V2{a[0] + (a[0] - b[0]) * k, a[1] + (a[1] - b[1]) * k};
  };
  List<V2> out{on(line[0], line[1])};
  append(out, line), out.push_back(on(line[n], line[n - 1]));
  return out;
}
Ring strip(const List<V2>& line, Call<double(double)> half) {
  const int n = static_cast<int>(line.size());
  List<V2> left, right;
  for (int i = 0; i < n; i++) {
    const V2 &p = line[i], &a = line[max(0, i - 1)], &b = line[min(n - 1, i + 1)];
    const double dx = b[0] - a[0], dz = b[1] - a[1], l = either(len(dx, dz), 1), h = half(double(i) / (n - 1));
    left.push_back({p[0] - (dz / l) * h, p[1] + (dx / l) * h}), right.push_back({p[0] + (dz / l) * h, p[1] - (dx / l) * h});
  }
  append(left, reversed(std::move(right)));
  return left;
}
Ring strip(const List<V2>& line, double half) { return strip(line, [half](double) { return half; }); }
Ring landward(const Lay& lay, const List<V2>& shore, int to) {
  const double far = lay.out * 9;
  const V2 &a = shore.front(), &b = shore.back();
  List<V2> all{{-far, a[1]}};
  append(all, shore), append(all, List<V2>{{far, b[1]}, {far, to * far}, {-far, to * far}});
  return lay.line(all);
}
Ring around(const PlaceContext& c, const List<Ring>& holes) {
  const double far = max(c.size[0], c.size[1]) * 4;
  const auto side = [&](double s) {
    auto on = filter(holes, [&](const Ring& h) { return (h[0][0] < 0 ? -1 : 1) == s; });
    sort(on, [&](const Ring& a, const Ring& b) { return s * (a[0][1] - b[0][1]); });
    Ring out;
    for (const Ring& h : on) out.push_back({s * far, h[0][1]}), append(out, h), out.push_back(h[0]), out.push_back({s * far, h[0][1]});
    return out;
  };
  Ring out{{far, -far}};
  append(out, side(1)), out.push_back({far, far}), out.push_back({-far, far}), append(out, side(-1)), out.push_back({-far, -far});
  return out;
}
List<V2> armOf(const List<V2>& line, double from, double to, double off) {
  const V2 a = along(line, from), b = along(line, to);
  const double dx = b[0] - a[0], dz = b[1] - a[1], l = either(len(dx, dz), 1);
  List<V2> out{a};
  for (const double t : {0.25, 0.5, 0.75}) {
    const V2 p = along(line, lerp(from, to, t));
    const double q = off * (t == 0.5 ? 1 : 0.8);
    out.push_back({p[0] - (dz / l) * q, p[1] + (dx / l) * q});
  }
  out.push_back(b);
  return curve(out, 4);
}
List<V2> apart(double many, Call<V2()> pick, double gap, Call<bool(const V2&)> ok) {
  List<V2> out;
  for (int t = 0; t < many * 30 && static_cast<double>(out.size()) < many; t++) {
    const V2 p = pick();
    if ((!ok || ok(p)) && every(out, [&](const V2& q) { return len(p[0] - q[0], p[1] - q[1]) >= gap; })) out.push_back(p);
  }
  return out;
}

Waters water(const SomeWaters& more) {
  return {.sea = false, .rivers = more.rivers, .lakes = more.lakes, .said = more.said, .held = more.held, .of = "water", .clear = more.clear.value_or(4), .tint = more.tint.value_or("#1d4a52")};
}
Waters seaIn(const PlaceContext& c, const SomeWaters& more) {
  const double warmth = c.climate.warmth;
  Waters w = water(more);
  w.sea = true;
  w.clear = more.clear.value_or(warmth > 21 ? 20 : warmth > 13 ? 12 : 7), w.tint = more.tint.value_or(warmth > 21 ? "#0c5a74" : warmth > 13 ? "#134f70" : "#1a4552");
  return w;
}
const List<Str>& notSand() { static const List<Str> all{"semidesert", "savanna", "prairie", "drywood", "coldsteppe", "heathland", "grassland", "sagebrush", "thornland"}; return all; }
Waters::Said said(const Run& o) { return {.id = o.id, .line = o.line, .width = o.width, .depth = o.depth ? *o.depth : clamp(0.35 * sqrt(o.width), 0.3, 8)}; }

List<Form> hill(Rng& r, const Hill& o) {
  const double a = r() * TAU;
  const int n = r.int_(2, 3);
  List<Form> out;
  for (int i = 0; i < n; i++) {
    const double d = i ? o.radius * r.range(0.45, 0.8) * (i % 2 ? 1 : -1) : 0, b = a + r.range(-0.5, 0.5);
    out.push_back(form::Peak{.at = {o.at[0] + sin(b) * d, o.at[1] + cos(b) * d}, .radius = o.radius * (i ? r.range(0.55, 0.85) : 1), .height = o.height * (i ? r.range(0.45, 0.8) : 1), .shape = "dome", .rough = o.rough});
  }
  return out;
}

}  // namespace env::catalogue
