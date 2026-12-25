#include "wood.h"
#include "../../maths.h"
#include "../../rng.h"

namespace env::flora::trees {

P3 square(const P3& a, const P3& n) {
  const P3 s = plus(a, n, -dot(a, n));
  return dot(s, s) > 1e-8 ? unit(s) : unit(abs(n[1]) < 0.9 ? cross(n, {0, 1, 0}) : cross(n, {0, 0, 1}));
}
P3 swung(const P3& a, const P3& axis, double by) {
  const double c = cos(by), s = sin(by), k = dot(axis, a) * (1 - c);
  const P3 x = cross(axis, a);
  return {a[0] * c + x[0] * s + axis[0] * k, a[1] * c + x[1] * s + axis[1] * k, a[2] * c + x[2] * s + axis[2] * k};
}

namespace {
double curve(double v) { return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); }
double back(double v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055; }
Str shown(const P3& c) {
  double n = 0;
  for (const double v : c) n = n * 256 + round(clamp(back(v)) * 255);
  return hexOf(n);
}
}  // namespace
P3 linearOf(std::string_view colour) {
  const auto part = [&](int k) { return curve(parseHex(colour.substr(static_cast<std::size_t>(k), 2)) / 255.0); };
  return {part(1), part(3), part(5)};
}
Str hexOf(double n) { return "#" + hex(toUint(n), 6); }
P3 tintTo(std::string_view paint, std::string_view wanted) {
  const P3 a = linearOf(paint), b = linearOf(wanted);
  return {b[0] / max(a[0], 1e-3), b[1] / max(a[1], 1e-3), b[2] / max(a[2], 1e-3)};
}
Str between(std::string_view a, std::string_view b, double t) { return shown(mixed(linearOf(a), linearOf(b), t)); }
Str tinted(std::string_view colour, const P3& by) {
  const P3 c = linearOf(colour);
  return shown({c[0] * by[0], c[1] * by[1], c[2] * by[2]});
}

namespace {
/** How high a corner of a break stands: every other one a splinter, no two alike. */
double jag(int k, double thick) { return (k & 1 ? 0.45 : -0.2) + roll2(round(thick * 1000), k, 7) * 0.6; }
}  // namespace
void pipe(Sink& to, const List<P3>& line, const List<double>& radii, const Bark& o) {
  const int n = static_cast<int>(line.size()), sides = o.sides, w = sides + 1, first = to.count();
  const bool tip = radii[n - 1] == 0;
  double v = 0, thick = 0;
  for (const double r : radii) thick = max(thick, r);
  const double about = o.metres != 0 ? max(1, round((TAU * thick) / o.metres)) * o.metres : TAU * thick, breaks = tip ? 0 : orElse(o.broken, 0);
  P3 side{1, 0, 0};
  List<P3> at, outs;
  List<double> vs;
  for (int i = 0; i < n; i++) {
    const P3 t = i < o.level ? P3{0, 1, 0} : unit(less(line[min(n - 1, i + 1)], line[max(0, i - 1)]));
    side = square(side, t);
    const P3 other = cross(t, side);
    if (i) v += long_(less(line[i], line[i - 1]));
    vs.push_back(v);
    for (int k = 0; k <= sides; k++) {
      const double a = (double(k % sides) / sides) * TAU, c = cos(a), z = sin(a);
      const P3 out{side[0] * c + other[0] * z, side[1] * c + other[1] * z, side[2] * c + other[2] * z}, p = plus(line[i], out, radii[i] * (o.shape ? o.shape(a, i) : 1));
      outs.push_back(out), at.push_back(breaks != 0 && i == n - 1 ? plus(p, t, breaks * jag(k % sides, thick)) : p);
    }
  }
  for (int i = 0; i < n; i++) for (int k = 0; k <= sides; k++) {
    const int q = k % sides, j = i * w;
    const P3 r = less(at[j + (q + 1) % sides], at[j + (q + sides - 1) % sides]), up = less(at[min(n - 1, i + 1) * w + q], at[max(0, i - 1) * w + q]);
    // (at a tip a ring has no width: it takes the way out it would have had)
    const P3 f = cross(r, up), nor = dot(f, f) > 1e-14 && !(tip && i == n - 1) ? unit(f) : unit(plus(outs[j + q], unit(up), 0.3));
    const P3 facing = dot(nor, outs[j + q]) < 0 ? times(nor, -1) : nor;
    to.vertex(at[j + k], facing, {(double(k) / sides) * about, vs[i]}, o.tint ? Opt<P3>(o.tint(i, facing, (double(q) / sides) * TAU)) : std::nullopt, o.moves ? Opt<P3>(o.moves(i)) : std::nullopt);
  }
  for (int i = 0; i + 1 < n; i++) for (int k = 0; k < sides; k++) {
    const int a = first + i * w + k;
    to.tri(a, a + 1, a + w);
    if (!(tip && i == n - 2)) to.tri(a + 1, a + w + 1, a + w);
  }
  if (!o.broken || tip) return;
  const int e = (n - 1) * w;
  const P3 up = unit(less(line[n - 1], line[max(0, n - 2)]));
  const Opt<P3> moves = o.moves ? Opt<P3>(o.moves(n - 1)) : std::nullopt;
  const int heart = to.vertex(plus(line[n - 1], up, -breaks * 0.35), up, {about / 2, v}, P3{1.25, 1.1, 0.9}, moves), rim = heart + 1;
  for (int k = 0; k <= sides; k++) to.vertex(at[e + k], up, {(double(k) / sides) * about, v}, P3{1.35, 1.2, 1}, moves);
  for (int k = 0; k < sides; k++) to.tri(heart, rim + k, rim + k + 1);
}
void lathe(Sink& to, const List<Hoop>& rings, const Turned& o) {
  const int n = static_cast<int>(rings.size()), sides = o.sides, w = sides + 1, first = to.count();
  List<P3> at;
  for (int i = 0; i < n; i++) for (int k = 0; k <= sides; k++) {
    const double a = (double(k % sides) / sides) * TAU;
    const V2 by = o.shape ? o.shape(a, i) : V2{1, 0};
    const Hoop& c = rings[i];
    at.push_back({c.at[0] + cos(a) * c.wide * by[0], c.at[1] + (c.wide != 0 ? by[1] : 0), c.at[2] - sin(a) * c.wide * by[0]});
  }
  for (int i = 0; i < n; i++) for (int k = 0; k <= sides; k++) {
    const int q = k % sides, j = i * w;
    const double a = (double(q) / sides) * TAU;
    const P3 up = less(at[min(n - 1, i + 1) * w + q], at[max(0, i - 1) * w + q]), f = cross(less(at[j + (q + 1) % sides], at[j + (q + sides - 1) % sides]), up);
    const P3 nor = rings[i].wide != 0 ? unit(f) : unit({cos(a) * 0.45, i ? 1.0 : -1.0, -sin(a) * 0.45});
    to.vertex(at[j + k], nor, {(double(k) / sides) * 4, at[j + k][1]}, o.tint ? Opt<P3>(o.tint(i, nor)) : std::nullopt, o.moves ? Opt<P3>(o.moves(i)) : std::nullopt);
  }
  for (int i = 0; i + 1 < n; i++) for (int k = 0; k < sides; k++) {
    const int a = first + i * w + k;
    if (rings[i].wide != 0) to.tri(a, a + 1, a + w);
    if (rings[i + 1].wide != 0) to.tri(a + 1, a + w + 1, a + w);
  }
}
void skin(Sink& to, const List<List<P3>>& rows, const Skinned& o) {
  const int n = static_cast<int>(rows.size()), w = static_cast<int>(rows[0].size()), first = to.count();
  List<P3> nor;
  double sense = 0;
  const List<P3> mids = map(rows, [&](const List<P3>& r) {
    P3 s{0, 0, 0};
    for (const P3& p : r) s = plus(s, p);
    return times(s, 1.0 / w);
  });
  for (int i = 0; i < n; i++) for (int j = 0; j < w; j++) {
    const P3 f = unit(cross(less(rows[i][min(w - 1, j + 1)], rows[i][max(0, j - 1)]), less(rows[min(n - 1, i + 1)][j], rows[max(0, i - 1)][j])));
    nor.push_back(f), sense += dot(f, less(rows[i][j], mids[i]));
  }
  double u = 0;
  for (int i = 0; i < n; i++) {
    double v = 0;
    if (i) u += long_(less(mids[i], mids[i - 1]));
    for (int j = 0; j < w; j++) {
      if (j) v += long_(less(rows[i][j], rows[i][j - 1]));
      const P3 f = sense < 0 ? times(nor[i * w + j], -1) : nor[i * w + j];
      to.vertex(rows[i][j], f, {u, v}, o.tint ? Opt<P3>(o.tint(rows[i][j], f)) : std::nullopt, o.moves);
    }
  }
  for (int i = 0; i + 1 < n; i++) for (int j = 0; j + 1 < w; j++) {
    const int a = first + i * w + j, b = a + 1, c = a + w, d = c + 1;
    if (sense < 0) to.tri(a, c, b), to.tri(b, c, d);
    else to.tri(a, b, c), to.tri(b, d, c);
  }
}
void pour(const Sink& from, Sink& into, const Opt<V2>& at, const P3& tint) {
  const int first = into.count();
  for (int i = 0; i < from.count(); i++) {
    const int p = i * 3;
    into.vertex({from.pos[p], from.pos[p + 1], from.pos[p + 2]}, {from.nor[p], from.nor[p + 1], from.nor[p + 2]}, at ? *at : V2{from.uv[i * 2], from.uv[i * 2 + 1]}, P3{from.col[p] * tint[0], from.col[p + 1] * tint[1], from.col[p + 2] * tint[2]}, P3{from.sway[p], from.sway[p + 1], from.sway[p + 2]});
  }
  for (const int i : from.idx) into.idx.push_back(first + i);
}

}  // namespace env::flora::trees
