#include "parts.h"

namespace env::flora::ground {
namespace {
Numbers numbersOf(const Species& s) {
  Numbers p;
  eachField([&](std::string_view name, double& v) { v = s.p.get(name, v); }, p);
  return p;
}
}  // namespace

// ---- colour ----------------------------------------------------------------------------------------------
Str hex(double n) { return "#" + env::hex(toUint(n), 6); }
P3 linear(double color) {
  const auto part = [n = toInt(color)](int k) {
    const double v = ((n >> k) & 255) / 255.0;
    return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4);
  };
  return {part(16), part(8), part(0)};
}
P3 linear(std::string_view color) { return linear(double(parseHex(color.substr(1)))); }
namespace {
/** One colour in the light another lets through. */
Str through(std::string_view color, std::string_view by) {
  const P3 a = linear(color), b = linear(by);
  double n = 0;
  for (int i = 0; i < 3; i++) {
    const double v = a[i] * b[i];
    n = n * 256 + round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055));
  }
  return hex(n);
}
}  // namespace

// ---- points ----------------------------------------------------------------------------------------------
P3 way(double a, double up) { return {cos(a) * cos(up), sin(up), sin(a) * cos(up)}; }
std::array<P3, 2> across(const P3& axis) {
  const P3 u = unit(cross(abs(axis[1]) > 0.95 ? P3{0, 0, 1} : P3{0, 1, 0}, axis));
  return {u, cross(axis, u)};
}
namespace {
struct Bent { List<double> out, up; double top; };
/** The line of what bends as it grows, a metre long. */
Bent bent(double from, double to, int n, double ease) {
  Bent b{{0}, {0}, 0};
  for (int k = 0; k < n; k++) {
    const double a = from + (to - from) * pow((k + 0.5) / n, ease);
    b.out.push_back(b.out[k] + sin(a) / n), b.up.push_back(b.up[k] + cos(a) / n), b.top = max(b.top, b.up[k + 1]);
  }
  return b;
}
}  // namespace
List<P3> arc(const P3& at, double yaw, const Size& size, double from, double to, int n, double ease) {
  const Bent b = bent(from, to, n, ease);
  const double l = size.long_ ? *size.long_ : size.high / b.top, x = cos(yaw), z = sin(yaw);
  List<P3> line;
  for (std::size_t i = 0; i < b.out.size(); i++) line.push_back({at[0] + x * b.out[i] * l, at[1] + b.up[i] * l, at[2] + z * b.out[i] * l});
  return line;
}
P3 sideOf(double yaw) { return {-sin(yaw), 0, cos(yaw)}; }
Spot along(const List<P3>& line, double t) {
  const int n = static_cast<int>(line.size());
  const double f = clamp(t) * (n - 1);
  const int i = min(n - 2, static_cast<int>(floor(f)));
  return {between(line[i], line[i + 1], f - i), unit(add(line[i + 1], line[i], -1))};
}

namespace {
double halves(int i) {
  double v = 0;
  for (double f = 0.5; i > 0; i >>= 1, f /= 2) if (i & 1) v += f;
  return v;
}
}  // namespace
List<Stalk> stalks(const Grown& b, int n, double foot, double least, std::string_view name) {
  Rng r = b.dice(name);
  const double turn = r() * TAU;
  List<Stalk> all;
  for (int i = 0; i < n; i++) {
    const double out = sqrt(halves(i)), a = turn + i * 2.39996323;
    const P3 own{r(), r(), r()};
    const double d = foot * out * lerp(0.85, 1.1, own[0]);
    all.push_back({.at = {cos(a) * d, 0, sin(a) * d}, .yaw = a + (own[1] - 0.5) * (i ? 1.1 : 6), .high = b.size.height * (i ? lerp(1, least, clamp(0.12 + 0.55 * own[2] + 0.4 * out)) : 1), .out = out, .phase = r(), .own = own});
  }
  return all;
}

// ---- shapes ----------------------------------------------------------------------------------------------
void ribbon(Put& k, const List<P3>& line, const P3& side, const Strip& o) {
  const int n = static_cast<int>(line.size()) - 1;
  const double fold = o.fold, up = o.up;
  List<int> first, count;
  for (int i = 0; i <= n; i++) {
    const P3 &a = line[max(0, i - 1)], &b = line[min(n, i + 1)];
    const double t = double(i) / n, half = (o.shows.empty() ? 1 : o.shows[i]) / 2, w = (o.wide[i] / 2) * k.fat;
    const P3 face = unit(cross(side, add(b, a, -1))), c = o.tint(t), m = o.give(line[i][1], o.flutter * t);
    const auto lit = [&](double s) { return unit({lerp(face[0] - side[0] * s * fold, 0, up), lerp(face[1] - side[1] * s * fold, 1, up), lerp(face[2] - side[2] * s * fold, 0, up)}); };
    first.push_back(k.count());
    if (w <= 0) k.vertex(line[i], lit(0), {0.5, t}, c, m);
    else {
      k.vertex(add(line[i], side, -w), lit(-1), {0.5 - half, t}, c, m);
      if (fold != 0) k.vertex(add(line[i], face, -w * fold), lit(0), {0.5, t}, dim(c, o.rib), m);
      k.vertex(add(line[i], side, w), lit(1), {0.5 + half, t}, c, m);
    }
    count.push_back(k.count() - first[i]);
  }
  for (int i = 0; i < n; i++) {
    const int a = first[i], b = first[i + 1], ca = count[i], cb = count[i + 1];
    for (int j = 0; j + 1 < max(ca, cb); j++) {
      if (ca > 1) k.tri(a + j, a + j + 1, cb > 1 ? b + j : b);
      if (cb > 1) k.tri(ca > 1 ? a + j + 1 : a, b + j + 1, b + j);
    }
  }
}
namespace {
double sq(const P3& a, const P3& b) { return (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]); }
}  // namespace
void skin(Sink& k, const List<List<P3>>& rows, const Skin& o) {
  const int n = static_cast<int>(rows.size()), m = static_cast<int>(rows[0].size()), w = o.open ? m : m + 1, first = k.count();
  const auto at = [&](int i, int j) -> const P3& { return rows[i][o.open ? clamp(j, 0, m - 1) : (j % m + m) % m]; };
  const List<P3> middle = map(rows, [&](const List<P3>& r) {
    P3 a{0, 0, 0};
    for (const P3& p : r) a = add(a, p);
    return dim(a, 1.0 / m);
  });
  const List<char> shut = map(rows, [](const List<P3>& r) { return char(every(r, [&](const P3& p) { return sq(p, r[0]) < 1e-12; })); });
  double v = 0;
  for (int i = 0; i < n; i++) {
    if (i) v += sqrt(sq(at(i, 0), at(i - 1, 0)));
    double u = 0;
    for (int j = 0; j < w; j++) {
      const P3& p = at(i, j);
      const int lo = max(0, i - 1), hi = min(n - 1, i + 1);
      if (j) u += sqrt(sq(p, at(i, j - 1)));
      P3 f = cross(add(at(i, j + 1), at(i, j - 1), -1), add(at(hi, j), at(lo, j), -1));
      if (shut[i]) f = i ? add(p, middle[i - 1], -1) : add(p, middle[1], -1);
      f = unit(f);
      if (o.up != 0) f = unit({f[0] * (1 - o.up), lerp(f[1], 1, o.up), f[2] * (1 - o.up)});
      k.vertex(p, f, o.picture ? V2{double(j) / (w - 1), double(i) / (n - 1)} : V2{u, v}, o.tint(double(i) / max(1, n - 1), double(j) / (w - 1)), o.give(p[1], o.flutter));
    }
  }
  for (int i = 0; i + 1 < n; i++) for (int j = 0; j + 1 < w; j++) {
    const int a = first + i * w + j;
    if (!shut[i]) k.tri(a, a + 1, a + w);
    if (!shut[i + 1]) k.tri(a + 1, a + w + 1, a + w);
  }
}
List<P3> ring(const P3& at, const P3& axis, double r, int sides, double turn) {
  return ring(at, axis, [&](double) { return r; }, sides, turn);
}
List<P3> ring(const P3& at, const P3& axis, Call<double(double)> r, int sides, double turn) {
  const auto [u, v] = across(axis);
  List<P3> row;
  for (int j = 0; j < sides; j++) {
    const double a = turn + (double(j) / sides) * TAU, d = r(a);
    row.push_back(add(add(at, u, cos(a) * d), v, sin(a) * d));
  }
  return row;
}
void lathe(Put& k, const P3& at, const P3& axis, const List<V2>& profile, int sides, const Skin& o, double turn) {
  skin(k, map(profile, [&](const V2& p) { return ring(add(at, axis, p[1]), axis, p[0] * k.fat, sides, turn); }), o);
}
List<List<P3>> rows(const List<P3>& line, Call<double(int, double)> radius, int sides, Call<double(int)> twist) {
  const int n = static_cast<int>(line.size());
  P3 u{1, 0, 0};
  List<List<P3>> all;
  for (int i = 0; i < n; i++) {
    const P3 to = unit(add(line[min(n - 1, i + 1)], line[max(0, i - 1)], -1));
    const double d = u[0] * to[0] + u[1] * to[1] + u[2] * to[2];
    u = abs(d) > 0.999 ? across(to)[0] : unit(add(u, to, -d));
    const P3 v = cross(to, u);
    const double on = twist ? twist(i) : 0;
    List<P3> row;
    for (int j = 0; j < sides; j++) {
      const double a = (double(j) / sides) * TAU, r = radius(i, a);
      row.push_back(add(add(line[i], u, cos(a + on) * r), v, sin(a + on) * r));
    }
    all.push_back(std::move(row));
  }
  return all;
}
void stem(Put& k, const List<P3>& line, const List<double>& radii, int sides, const Skin& o) {
  skin(k, rows(line, [&](int i) { return radii[i] * k.fat; }, sides), o);
}

void petals(Put& k, const P3& at, const P3& axis, int n, const Petals& o) {
  const auto ways = across(axis);
  const P3 &u = ways[0], &v = ways[1];
  const double from = o.from, belly = o.broadest, up = o.up;
  const bool wedge = o.end == "wedge", spike = o.end == "spike", point = o.end == "point";
  for (int i = 0; i < n; i++) {
    const double a = o.turn + ((i + (o.loose ? ((*o.loose)() - 0.5) * 0.6 : 0)) / n) * TAU;
    const P3 out = add(dim(u, cos(a)), v, sin(a)), side = cross(axis, out);
    const double far = o.far * k.fat * (o.loose ? lerp(0.82, 1.05, (*o.loose)()) : 1);
    const auto high = [&](double t) { return far * t * sin(o.cup - o.droop * t); };
    const auto p = [&](double t, double s) { return add(add(add(at, out, from + far * t * cos(o.cup - o.droop * t)), axis, high(t)), side, (s * o.wide * k.fat) / 2); };
    const P3 face = add(axis, out, -0.5 * sin(o.cup)), lit = unit({face[0] * (1 - up), lerp(face[1], 1, up), face[2] * (1 - up)});
    const auto put = [&](double t, double s) {
      const P3 q = p(t, s);
      return k.vertex(q, lit, {0.5 + s / 2, t}, o.tint(t, i), o.give(q[1], 0));
    };
    // (`side` is the way a skin goes round, so the front is where the axis points)
    if (wedge) { const int b = put(0, 0), l = put(1, -1), r = put(1, 1); k.tri(b, l, r); }
    else if (spike) { const int l = put(0, -1), e = put(1, 0), r = put(0, 1); k.tri(l, e, r); }
    else {
      const int b = put(0, 0), l = put(belly, -1), r = put(belly, 1);
      k.tri(b, l, r);
      if (point) k.tri(l, put(1, 0), r);
      else {
        const int x = put(1, -0.62), y = put(1, 0.62);
        k.tri(l, x, r), k.tri(x, y, r);
      }
    }
  }
}
void dome(Put& k, const P3& at, const P3& axis, double r, double high, int sides, int rings, const Skin& o) {
  List<V2> profile;
  for (int i = 0; i < rings; i++) profile.push_back({r * cos((double(i) / rings) * (TAU / 4)), high * sin((double(i) / rings) * (TAU / 4))});
  profile.push_back({0, high});
  lathe(k, at, axis, profile, sides, o);
}

// ---- a plant put together --------------------------------------------------------------------------------
namespace {
/** What takes the straw out of pictures that are drawn with ears and dead leaves in their own colour, or a card would be browner than the same plant in blades. */
const Named<P3>& STRAW() {
  static const Named<P3> all{{"drygrass", {0.9, 1.02, 1.22}}, {"wheat", {0.88, 1.02, 1.5}}, {"rice", {0.92, 1.02, 1.32}}, {"reed", {0.88, 1.03, 1.22}}, {"papyrus", {1, 0.92, 1.2}}};
  return all;
}
/** Pictures that are all blade: how light each is at its foot and at its tip beside white, as it is drawn. */
const Named<V2>& BLADED() {
  static const Named<V2> all{{"grass", {0.44, 0.74}}, {"drygrass", {0.5, 0.68}}, {"sedge", {0.47, 0.65}}, {"seagrass", {0.36, 0.67}}, {"wheat", {0.44, 0.6}}, {"rice", {0.41, 0.66}}, {"reed", {0.6, 0.66}}};
  return all;
}
}  // namespace
Printed printed(std::string_view leaf, bool inked) {
  const V2* bladed = BLADED().find(leaf);
  return {.straw = STRAW().get(leaf, {1, 1, 1}), .bladed = bladed ? Opt<V2>(*bladed) : std::nullopt, .k = inked ? 1.3 : 1};
}
namespace {
constexpr const char *WHITE = "#ffffff", *BUD = "#a9c884";
double stemOf(const Species& s, double height) { return (height * s.girth) / 2; }
}  // namespace
Grown::Grown(const Species& s, int variant, const Plant& size) : s(s), variant(variant), size(size), p(numbersOf(s)), stem(stemOf(s, size.height)) {}
Rng Grown::dice(std::string_view name) const { return stream(hash(variant, s.id), name); }

Bunch::Bunch(const Grown& of, const Look& look, int lod, const Named<double>& fat) : Grown(of), fat(fat), look(look), lod(lod), c(look.chunk), pictured(look.leaves == "cards" || look.leaves == "clumps") {}
Put* Bunch::had(std::string_view name) {
  for (Part& p : parts) if (p.name == name) return &p.sink;
  return nullptr;
}
Put& Bunch::part(std::string_view name, const Paint& paint, bool smooth) {
  if (Put* sink = had(name)) return *sink;
  parts.push_back({Str(name), paint, {}, smooth});
  Put& sink = parts.back().sink;
  sink.fat = fat.get(name, 1);
  return sink;
}
Put& Bunch::leaves(bool smooth) {
  if (Put* sink = had("leaves")) return *sink;
  const auto turns = season(*s.leaves[1]);
  return part("leaves", {.color = *s.leaves[1], .turns = turns ? turns : s.leaves, .kind = "leaf", .both = true}, smooth);
}
Put& Bunch::heads(double color) {
  if (Put* sink = had("heads")) return *sink;
  return part("heads", {.color = hex(color), .turns = season(hex(color)), .kind = "leaf", .both = true});
}
Put& Bunch::card() {
  if (Put* sink = had("card")) return *sink;
  return part("card", {.color = *s.leaves[1], .turns = s.leaves, .kind = "leaf", .picture = s.leaf, .both = true});
}
/** What has not opened yet in spring is greener; what is over is gone, leaves and all. The same for every part and for the whole on one paint, or a meadow would be of two colours. */
Opt<std::array<Opt<Str>, 4>> Bunch::season(const Str& color) const {
  const int b = toInt(p.blooms);
  if (!b) return {};
  const auto then = [&](int when) { return b & when ? Opt<Str>(color) : std::nullopt; };
  return std::array<Opt<Str>, 4>{b & 1 ? color : through(color, BUD), color, then(4), then(8)};
}
Opt<Shown> Bunch::shown() const {
  if (some(parts, [](const Part& p) { return p.paint.picture.has_value(); })) return {};
  constexpr int n = 44;
  const double side = max(size.height, size.crown * 2) * 1.1;
  List<Seen> all(parts.size());
  for (const V2& turn : {V2{0.8, 0.6}, V2{-0.6, 0.8}}) {
    const double c = turn[0], s = turn[1];
    List<double> near(n * n, -INF), light(n * n * 3);
    List<int> whose(n * n, -1);
    for (int who = 0; who < static_cast<int>(parts.size()); who++) {
      const auto &pos = parts[who].sink.pos, &col = parts[who].sink.col;
      const auto& idx = parts[who].sink.idx;
      for (std::size_t t = 0; t < idx.size(); t += 3) {
        const int i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3;
        const double za = pos[i + 2] * c - pos[i] * s, zb = pos[j + 2] * c - pos[j] * s, zd = pos[k + 2] * c - pos[k] * s;
        const double ax = ((pos[i] * c + pos[i + 2] * s) / side + 0.5) * n, bx = ((pos[j] * c + pos[j + 2] * s) / side + 0.5) * n, dx = ((pos[k] * c + pos[k + 2] * s) / side + 0.5) * n;
        const double ay = ((pos[i + 1] - za * 0.12) / side + 0.1) * n, by = ((pos[j + 1] - zb * 0.12) / side + 0.1) * n, dy = ((pos[k + 1] - zd * 0.12) / side + 0.1) * n, area = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
        if (abs(area) < 1e-9) continue;
        const int x0 = static_cast<int>(max(0, ceil(min(ax, bx, dx) - 0.5))), x1 = static_cast<int>(min(n - 1, floor(max(ax, bx, dx) - 0.5))), y0 = static_cast<int>(max(0, ceil(min(ay, by, dy) - 0.5))), y1 = static_cast<int>(min(n - 1, floor(max(ay, by, dy) - 0.5)));
        for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
          const double u = ((x + 0.5 - ax) * (dy - ay) - (dx - ax) * (y + 0.5 - ay)) / area, v = ((bx - ax) * (y + 0.5 - ay) - (x + 0.5 - ax) * (by - ay)) / area, w = 1 - u - v, z = w * za + u * zb + v * zd;
          const int at = y * n + x;
          if (u < 0 || v < 0 || w < 0 || z <= near[at]) continue;
          near[at] = z, whose[at] = who;
          for (int q = 0; q < 3; q++) light[at * 3 + q] = w * col[i + q] + u * col[j + q] + v * col[k + q];
        }
      }
    }
    for (int i = 0; i < n * n; i++) if (whose[i] >= 0) {
      Seen& p = all[whose[i]];
      p.cover++, p.light[0] += light[i * 3], p.light[1] += light[i * 3 + 1], p.light[2] += light[i * 3 + 2];
    }
  }
  Shown by;
  for (std::size_t i = 0; i < parts.size(); i++) {
    const P3 &light = all[i].light, own = linear(parts[i].paint.color);
    const double cover = max(1, all[i].cover);
    by.push_back({parts[i].name, {all[i].cover, {(light[0] * own[0]) / cover, (light[1] * own[1]) / cover, (light[2] * own[2]) / cover}}});
  }
  return by;
}
void Bunch::settle(const Named<P3>& tints) {
  double top = 1e-6;
  for (const Part& p : parts) for (const int i : p.sink.idx) top = max(top, p.sink.pos[i * 3 + 1]);
  const double up = size.height / top;
  for (Part& p : parts) {
    const P3 t = tints.get(p.name, {1, 1, 1});
    auto &pos = p.sink.pos, &col = p.sink.col;
    double far = 0;
    for (const int i : p.sink.idx) far = max(far, sqrt(pos[i * 3] * pos[i * 3] + pos[i * 3 + 2] * pos[i * 3 + 2]));
    const double k = min(1, (size.crown * 1.25) / max(far, 1e-6));
    if (k < 1) for (std::size_t i = 0; i < pos.size(); i += 3) pos[i] *= k, pos[i + 2] *= k;
    for (std::size_t i = 0; i < col.size(); i++) col[i] *= t[i % 3];
    if (up > 0.7 && up < 1.4) for (std::size_t i = 1; i < pos.size(); i += 3) pos[i] *= pos[i] > 0 ? up : 1;
  }
}
Mesh Bunch::mesh() const {
  Mesh m;
  Group group{.name = s.id, .layer = "plant", .parts = {}, .palette = {}};
  const auto alone = [](const Paint& p) { return p.picture || p.kind == "glow" || p.kind == "ice"; };
  const auto put = [&](const Str& name, const Paint& paint, Buffers b, bool smooth) {
    if (look.facet && !smooth && !paint.picture) {
      b = mesh::faceted(b);
      // (a thin leaf in facets is still lit from the sky, or half of them would be black)
      Floats& nor = b.normal;
      if (orElse(paint.both, false)) for (std::size_t i = 0; i < nor.size(); i += 3) {
        const P3 f = unit({nor[i] * 0.6, nor[i + 1] * 0.6 + 0.45, nor[i + 2] * 0.6});
        nor[i] = f[0], nor[i + 1] = f[1], nor[i + 2] = f[2];
      }
    }
    m.triangles += static_cast<int>((b.index ? b.index->size() : b.position.size() / 3) / 3);
    group.parts[name] = std::move(b), m.paints[name] = paint;
  };
  List<const Part*> one, others;
  for (const Part& p : parts) if (!p.sink.idx.empty()) (lod && !alone(p.paint) ? one : others).push_back(&p);
  const bool white = whole == "white";
  if (one.size() > 1 || (one.size() && white)) {
    Sink all;
    const Paint& its = one[0]->paint;
    const P3 base = white ? P3{1, 1, 1} : linear(its.color);
    for (const Part* p : one) {
      const Sink& sink = p->sink;
      const P3 c = over(linear(p->paint.color), base);
      const int first = all.count();
      append(all.pos, sink.pos), append(all.nor, sink.nor), append(all.uv, sink.uv), append(all.sway, sink.sway);
      for (std::size_t i = 0; i < sink.col.size(); i++) all.col.push_back(sink.col[i] * c[i % 3]);
      for (const int i : sink.idx) all.idx.push_back(first + i);
    }
    Paint paint = its;
    if (white) {
      const bool leafy = some(one, [](const Part* p) { return p->paint.kind == "leaf"; }), both = some(one, [](const Part* p) { return orElse(p->paint.both, false); });
      paint = {.color = WHITE, .varies = "#efe6d2", .turns = season(WHITE), .kind = leafy ? "leaf" : "matte", .both = both ? Opt<bool>(true) : std::nullopt};
    } else {
      paint.both = true;
      if (bare && paint.turns) for (Opt<Str>& t : *paint.turns) if (!t) t = bare;
    }
    put("plant", paint, all.buffers(), every(one, [](const Part* p) { return p->smooth; }));
  } else for (const Part* p : one) put(p->name, p->paint, p->sink.buffers(), p->smooth);
  for (const Part* p : others) put(p->name, p->paint, p->sink.buffers(), p->smooth);
  if (!group.parts.empty()) m.groups.push_back(std::move(group));
  m.lod = lod;
  return m;
}
void cards(Bunch& b, int n, double wide) {
  Put& k = b.card();
  const double h = b.size.height, w = b.size.crown * wide;
  for (int i = 0; i < n; i++) ribbon(k, {{0, 0, 0}, {0, h, 0}}, sideOf(b.variant * 0.7 + (i * TAU) / 2 / n), {.wide = {w, w}, .tint = printed(b.s.leaf, b.look.surface == "ink"), .give = give(b.p.bend * h, h, 0.3 + i * 0.3), .up = 0.85});
}

namespace {
/** What of a look a plant's shape hangs on, and which plant: `leaves`, `chunk`, `facet`, `rough`, `grass`, `surface` and `grain`, then species and variant. */
using Near = std::tuple<Str, double, bool, double, Str, Str, double, Str, int>;
/** What was seen of plants near by, in each look: both levels farther off ask for it, and to grow a plant is most of the work. */
const Opt<Shown>& nearOf(const Look& l, const Grown& g, Call<Opt<Shown>()> see) {
  static Once<Near, Opt<Shown>> nears;
  return nears.of({l.leaves, l.chunk, l.facet, l.rough, l.grass, l.surface, l.grain, g.s.id, g.variant}, [&] { return see(); });
}
/** All that is seen of those parts that there are in the other too. */
Seen sum(const Shown& of, const Shown& there) {
  Seen all;
  for (const auto& [name, p] : of) if (const Seen* t = there.find(name); t && t->cover != 0) all.cover += p.cover, all.light = add(all.light, p.light, p.cover);
  all.light = dim(all.light, 1 / max(1, all.cover));
  return all;
}
}  // namespace
Form form(const char* name, void (*draw)(Bunch&), const Fn<List<Solid>(const Grown&)>& solids) {
  const auto plant = [solids](const Species& s, int variant) {
    const double height = stream(hash(variant, s.id), "size").range(s.height[0], s.height[1]);
    Plant p{.species = s.id, .variant = variant, .height = height, .trunk = stemOf(s, height), .crown = (height * s.spread) / 2, .clear = height * s.clear, .solids = {}};
    if (!solids) return p;
    p.solids = solids(Grown(s, variant, p));
    if (const auto* post = p.solids.empty() ? nullptr : p.solids[0].as<CylinderSolid>()) p.trunk = post->radius;
    return p;
  };
  const auto mesh = [plant, draw](const Species& s, int variant, const PlantOptions& o) {
    const Grown of(s, variant, plant(s, variant));
    const auto drawn = [&](int lod, const Named<double>& fat = {}) { auto b = std::make_unique<Bunch>(of, o.look, lod, fat); draw(*b); return b; };
    auto b = drawn(o.lod);
    if (!o.lod) return b->mesh();
    const Opt<Shown>& there = nearOf(o.look, of, [&] { return drawn(0)->shown(); });
    if (!there) return b->mesh();
    Opt<Shown> here = b->shown();
    if (!here) return b->mesh();
    // (what is too small to be drawn from here on is given to what still is)
    const Shown& near = *there;
    Shown& seen = *here;
    const Seen all = sum(near, near), kept = sum(near, seen);
    const double more = all.cover / max(1, kept.cover);
    // (a level farther off has fewer of everything: each part is drawn so much broader that it covers what it does near by, and is as light, or a meadow would change as one walks through it)
    Named<double> fat;
    double off = 1;
    for (int turn = 0; turn < 5 && off > 0.06; turn++) {
      off = 0;
      for (const auto& [name, p] : seen) {
        const Seen* had = near.find(name);
        const double was = (had ? had->cover : 0) * more;
        if (was != 0 && p.cover != 0) off = max(off, abs(was / p.cover - 1)), fat[name] = clamp(fat.get(name, 1) * sqrt(was / p.cover), 0.15, 5);
      }
      if (off > 0.06) b = drawn(o.lod, fat), seen = *b->shown();
    }
    Named<P3> tints;
    for (const auto& [name, p] : seen) if (const Seen* was = near.find(name); was && was->cover != 0 && p.cover != 0) {
      P3& t = tints[name];
      for (int k = 0; k < 3; k++) t[k] = clamp(((was->light[k] / max(p.light[k], 1e-3)) * all.light[k]) / max(kept.light[k], 1e-3), 0.3, 3);
    }
    b->settle(tints);
    return b->mesh();
  };
  return {name, {.plant = plant, .mesh = mesh}};
}

}  // namespace env::flora::ground
