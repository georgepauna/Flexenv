#include "bark.h"
#include "../../maths.h"
#include "../../noise.h"
#include "../../rng.h"
#include "../../surface/ids.h"

namespace env::flora::trees {

double footOf(const Frame& t) { return t.p.buttress != 0 ? t.height * 0.2 : min(t.clear * 0.8 + 0.3, t.trunk * 3.2); }
namespace {
double apart(double a, double b) { return abs(mod(mod(a - b, TAU) + TAU + TAU / 2, TAU) - TAU / 2); }
/** How far out the trunk stands beside its radius, at an angle and a height. `rough` is how much of its bark is in the shape; below 0 it is seen from so far that its buttresses are but a wide foot. */
struct TrunkShape {
  const Frame& t;
  double rough, foot = footOf(t);
  Gradient2 f = noise2(hash(t.seed, "bark"));
  double turn = roll2(t.seed, 3, 3) * TAU;
  double operator()(double a, double y) const {
    const Numbers& p = t.p;
    const double low = exp((-3.2 * max(0, y)) / foot);
    double k = 1;
    if (p.buttress != 0) {
      double fin = 0;
      for (const Root& r : t.roots) {
        const double d = apart(a, r.angle) / 0.5;
        fin = max(fin, r.strong * max(0, 1 - d * d));
      }
      k += p.flare * low * (0.2 + 0.8 * fin) * (rough < 0 ? 4 : 1);
    } else {
      double ridge = 0;
      for (const Root& r : t.roots) {
        const double d = (apart(a, r.angle) * double(t.roots.size())) / TAU;
        ridge = max(ridge, r.strong * max(0, 1 - d * d * 4));
      }
      k += p.flare * low * (0.35 + 1.05 * ridge) + p.flare * 0.16 * ridge * exp((-1.1 * max(0, y)) / foot);
    }
    if (p.split != 0) k -= p.split * smooth(0.25, 1, cos(a * 3 + turn + (y / t.height) * p.twist * 6) * 0.5 + 0.5) * smooth(t.height * 0.55, t.height * 0.1, y);
    // (knots and bulges, where limbs were once)
    if (p.gnarl != 0) k += p.gnarl * (f(cos(a) * 1.3 + 70, (y / t.trunk) * 0.42 + sin(a) * 1.3) * 0.9 + 0.35 * f(cos(a) * 3.1 + 20, (y / t.trunk) * 1.2 + sin(a) * 3.1)) * smooth(-0.2, 0.6, y);
    if (rough > 0) k += rough * p.ridge * (f(a * 5.1 + 40, y * 0.45) + 0.7 * f(cos(a) * 3.7 + 9, y * 0.8 + sin(a) * 3.7));
    // (a hollow opens to +Z, the way fronts face; an arch, deep enough to stand in)
    if (p.hollow != 0) {
      const double x = apart(a, -TAU / 4) / 0.5, h = y / (p.hollow * t.height);
      k = lerp(k, 0.24, smooth(1.05, 0.8, sqrt(x * x + max(0, h - 0.35) * max(0, h - 0.35) * 2.4)));
    }
    return k;
  }
};
/** How thick a look draws wood of a radius: a trunk (`main`) gets no more than a hand stouter in the fattest of them, or what stops a body would not be what it sees. */
double stout(double r, bool main, double chunk) { return r + min(r * (main ? 0.45 : 1.5), 0.09) * chunk * chunk; }
/** Which way a root goes at so much of its length, 0 to 1: it winds, a wall of a buttress less than the back of a root. */
double rootWay(const Frame& f, int i, double u, double most) { return f.roots[i].angle + (roll2(f.seed, i, 72) - 0.5) * 2 * most * u * u; }
/** Whether the backs of its roots show round its foot, and how far out they are at so much of their length. */
bool isRooted(const Numbers& p) { return p.flare >= 0.45 && p.stilts == 0 && p.buttress == 0; }
/** Whether a hollow opens there: it does so to +Z, the way fronts face. */
bool isOpen(const Numbers& p, double a) { return p.hollow > 0 && apart(a, -TAU / 4) < 0.8; }
double rootAt(const Frame& t, double s, double u) {
  const double from = t.trunk * (1 + t.p.flare * 0.75);
  return lerp(from * 0.6, from + (t.trunk * 1.3 + 0.35) * t.p.flare * (0.5 + s), u);
}
/** The foot of a second and a third stem: it flares less than that of the first. */
double besides(const Frame& t, double y) { return 1 + t.p.flare * 0.4 * exp((-3 * y) / footOf(t)); }
}  // namespace
List<double> girthOf(const Frame& f, int stem, double y, int ways) {
  const double n = double(f.stems.size()), r = stout(f.trunk * taper(f, y) * pow(1 / (n > 1 ? 0.7 * n : 1), 1 / f.p.pipe), true, 0.65);
  const TrunkShape shape{f, 0};
  List<double> out;
  for (int i = 0; i < ways; i++) out.push_back(r * (stem ? besides(f, y) : shape((double(i) / ways) * TAU, y)));
  return out;
}
List<Wall> wallsOf(const Frame& f) {
  const Numbers& p = f.p;
  const double trunk = f.trunk;
  const bool rooted = isRooted(p);
  List<Wall> out;
  for (int i = 0; i < static_cast<int>(f.roots.size()); i++) {
    const double s = f.roots[i].strong;
    if (p.buttress != 0) for (const double u : {0.45, 0.72}) out.push_back({.way = rootWay(f, i, u, 0.35), .far = lerp(trunk * 0.55, trunk * (1 + p.buttress * s), u), .high = footOf(f) * s * pow(1 - u, 1.7), .thick = trunk * 0.35});
    if (!rooted || isOpen(p, f.roots[i].angle)) continue;
    // (as far as the back of it is over a knee)
    const double back = trunk * 0.24 * s * 1.3 * 2.1, u = back > 0.6 ? pow(1 - 0.45 / back, 1.25) : 0;
    if (u != 0) out.push_back({.way = rootWay(f, i, u, 0.8), .far = rootAt(f, s, u), .high = 0.45 + (back - 0.45) * 0.4, .thick = trunk * 0.45 * s});
  }
  return out;
}
P3 Stilt::at(double s) const {
  const double w = lerp(a, b, s), d = far * (0.12 * s + 0.88 * sqrt(s * (2 - s)) * s);
  return {from[0] * (1 - s) + cos(w) * d, up * (1 - s * s * 1.03), from[2] * (1 - s) + sin(w) * d};
}
Stilt stiltOf(const Frame& f, int i) {
  const auto roll = [&](int k, double lo, double hi) { return lerp(lo, hi, roll2(f.seed, i, k)); };
  const double a = i * 2.399963 + roll(73, -0.2, 0.2), up = f.height * roll(71, 0.1, 0.3);
  return {.up = up, .thick = f.trunk * roll(76, 0.3, 0.45), .a = a, .b = a + roll(74, -0.35, 0.35), .far = up * roll(75, 0.65, 1.05) + f.trunk, .from = f.axis(up)};
}
double propDeep(const Frame& t, double x, double z) { return 0.3 + (sqrt(x * x + z * z) * sin((t.s.steep * TAU) / 360)) / cos((t.s.steep * TAU) / 360); }

namespace {
/** A line with the points left out that lie near enough to it: those that stay. */
List<int> thinned(const List<P3>& line, const List<double>& radii, double spare) {
  List<int> keep{0};
  const auto between = [&](const auto& between, int a, int b) -> void {
    double far = 0;
    int at = -1;
    const P3 d = less(line[b], line[a]);
    const double l2 = either(d[0] * d[0] + d[1] * d[1] + d[2] * d[2], 1);
    for (int i = a + 1; i < b; i++) {
      const P3 q = less(line[i], line[a]);
      const double k = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l2), e = long_(less(q, {d[0] * k, d[1] * k, d[2] * k})) + abs(radii[i] - lerp(radii[a], radii[b], k)) * 0.4;
      if (e > far) far = e, at = i;
    }
    if (at < 0 || far < spare * (0.35 * radii[a] + 0.03)) return keep.push_back(b);
    between(between, a, at), between(between, at, b);
  };
  between(between, 0, static_cast<int>(line.size()) - 1);
  return keep;
}
using Shade = Call<P3(const P3& at, double r, const P3& out)>;
/** Roots over the ground, stilts, and what a fig lets down from its limbs. */
void props(const Tree& t, Sink& to, const Look& look, const Wood& o, Shade shade) {
  const Numbers& p = t.p;
  const double trunk = t.trunk, fat = 1 + look.chunk * 0.5;
  const int sides = static_cast<int>(max(3, round(o.sides * 0.3)));
  const auto dim = [](double k) { return P3{k, k, k}; };
  const auto still = [](int) { return P3{0, 0, 0.5}; };
  Rng r = stream(t.seed, "props");
  for (int i = 0; i < p.stilts; i++) {
    // an arch from high on the trunk to the mud
    if (o.sides < 5 && i % 5) continue;
    const Stilt stilt = stiltOf(t, i);
    const int many = o.sides > 12 ? 6 : o.sides > 4 ? 3 : 2;
    List<P3> line;
    List<double> radii;
    for (int k = 0; k <= many; k++) {
      const P3 q = stilt.at(double(k) / many);
      line.push_back({q[0], q[1] - (k == many ? 0.25 : 0), q[2]}), radii.push_back(stilt.thick * fat * lerp(1, 0.62, double(k) / many));
    }
    pipe(to, line, radii, {.sides = sides, .tint = [&](int k) { return dim(lerp(0.75, 0.5, double(k) / many)); }, .moves = still});
  }
  const bool far = o.sides < 5;
  for (std::size_t i = 0; i < t.props.size() && !(far && i >= 4); i++) {
    const double x = t.props[i][0], z = t.props[i][1];
    // (each hangs from the nearest limb there is over it)
    int best = -1;
    double least = INF;
    for (std::size_t l = 1; l < min(t.limbs.size(), std::size_t{40}); l++) for (const int i : t.limbs[l].nodes) {
      const double d = (t.x[i] - x) * (t.x[i] - x) + (t.z[i] - z) * (t.z[i] - z) + (t.r[i] < 0.05 ? 4 : 0) + (t.y[i] < t.height * 0.25 ? 9 : 0);
      if (d < least) least = d, best = i;
    }
    if (best < 0) continue;
    const double R = min(trunk * r.range(0.13, 0.3), t.r[best] * 1.1) * fat;
    const P3 top{lerp(x, t.x[best], 0.3), t.y[best], lerp(z, t.z[best], 0.3)}, foot{x, -propDeep(t, x, z), z}, mid{x + r.range(-0.2, 0.2), top[1] * 0.5, z + r.range(-0.2, 0.2)};
    const List<P3> line = far ? List<P3>{foot, top} : List<P3>{foot, {x, 0.12, z}, mid, top};
    const int last = static_cast<int>(line.size()) - 1;
    pipe(to, line, far ? List<double>{R * 1.2, R} : List<double>{R * 1.9, R * 1.15, R * 0.8, R * 0.7}, {.sides = sides, .tint = [&](int k) { return dim(std::array{0.55, 0.7, 0.85, 0.7}[k]); }, .moves = [&](int k) { return P3{k == last ? t.sway[best] : 0, 0, 0.5}; }});
  }
  const int roots = static_cast<int>(t.roots.size());
  if (p.buttress != 0 && o.sides > 4) for (int i0 = 0; i0 < roots; i0++) {
    // a wall of wood from high on the trunk far out along the ground, thinner the higher
    const double s = t.roots[i0].strong, foot = footOf(t) * s, out = trunk * (1 + p.buttress * s), thick = trunk * 0.13 * fat;
    const int many = o.sides > 12 ? 8 : 4;
    List<List<P3>> rows;
    for (int i = 0; i <= many; i++) {
      const double u = double(i) / many, d = lerp(trunk * 0.55, out, u), w = rootWay(t, i0, u, 0.35), c = cos(w), z = -sin(w), top = foot * pow(1 - u, 1.7) + 0.02, h = thick * lerp(1, 0.7, u);
      rows.push_back(map(std::array<V2, 7>{{{-1.7, -0.3}, {-1.05, top * 0.3}, {-0.6, top * 0.85}, {0, top}, {0.6, top * 0.85}, {1.05, top * 0.3}, {1.7, -0.3}}}, [&](const V2& k) { return P3{c * d - z * h * k[0], k[1], z * d + c * h * k[0]}; }));
    }
    skin(to, rows, {.tint = [&](const P3& q, const P3& out) { return shade(q, trunk, out); }, .moves = P3{0, 0, 0.5}});
  }
  if (o.sides > 12 && isRooted(p)) for (int i = 0; i < roots; i++) {
    // the backs of roots, going under
    if (isOpen(p, t.roots[i].angle)) continue;
    const double s = t.roots[i].strong, R = trunk * 0.24 * s * fat;
    List<P3> line;
    List<double> radii;
    for (int k = 0; k <= 5; k++) {
      const double u = k / 5.0, w = rootWay(t, i, u, 0.8), d = rootAt(t, s, u), thick = R * lerp(1.4, 0.3, sqrt(u));
      line.push_back({cos(w) * d, max(-0.4, R * lerp(2.1, 0, pow(u, 0.8)) - thick * 1.05) + (k == 3 ? R * 0.15 * s : 0), -sin(w) * d}), radii.push_back(thick);
    }
    pipe(to, line, radii, {.sides = 6, .tint = [&](int k, const P3& out) { return times(shade(line[k], trunk, out), 1.1); }, .moves = still});
  }
}
/** The place on a line that is nearest to a point. */
P3 onto(const List<P3>& line, const P3& p) {
  P3 best = line[0];
  double far = INF;
  for (std::size_t i = 0; i + 1 < line.size(); i++) {
    const P3 d = less(line[i + 1], line[i]), q = plus(line[i], d, clamp(dot(less(p, line[i]), d) / max(dot(d, d), 1e-9))), e = less(p, q);
    if (const double l = dot(e, e); l < far) far = l, best = q;
  }
  return best;
}
}  // namespace
void drawWood(const Tree& t, Sink& to, const Look& look, const Wood& o) {
  const Numbers& p = t.p;
  const double height = t.height, trunk = t.trunk, clear = t.clear, fat = look.chunk, metres = surface::surfaceInfo(t.s.bark).metres;
  const Str wood = hexOf(p.wood);
  const auto toned = [&](double colour) { return colour < 0 ? Opt<P3>() : Opt<P3>(tintTo(wood, hexOf(colour))); };
  const bool leafy = !t.sites.empty(), skirted = !t.skirts.empty(), tiered = t.s.form == "tiers";
  const Opt<P3> high = toned(p.high), moss = toned(p.moss), base = toned(p.foot), green = skirted && t.s.leaves[1] ? Opt<P3>(tintTo(wood, *t.s.leaves[1])) : std::nullopt;
  const auto shade = [&](const P3& at, double r, const P3& out) {
    // (dark at the foot and among its own leaves, green or grey where its nature is)
    const double u = clamp((at[1] - clear) / max(1e-6, height - clear)), d = (0.62 + 0.38 * smooth(-0.1, trunk * 2.5, at[1])) * (leafy ? lerp(1, skirted ? 0.36 : 0.62, smooth(0, 0.25, u) * smooth(1.05, 0.6, u)) : 1) * (0.9 + 0.1 * out[1]);
    P3 c{1, 1, 1};
    if (high) c = mixed(c, *high, smooth(0.35, 0.62, at[1] / height));
    if (base) c = mixed(c, *base, smooth(0.09, 0.02, at[1] / height) * 0.85 + 0.85 * smooth(trunk * 0.42, trunk * 0.12, r));
    // (the boughs of a spruce or a fir carry needles all along)
    if (green) c = mixed(c, *green, 0.6 * smooth(trunk * 0.4, trunk * 0.15, r));
    if (moss) c = mixed(c, *moss, smooth(0.15, 0.7, out[1] + 0.55 * smooth(height * 0.12, 0, at[1])) * 0.85);
    return times(c, d);
  };
  const TrunkShape shape{t, o.rough};
  const double foot = shape.foot;
  const auto hidden = [&](int i) { return o.within && some(*o.within, [&](const Lobe& l) { return long_({(t.x[i] - l.at[0]) / l.wide, (t.y[i] - l.at[1]) / l.high, (t.z[i] - l.at[2]) / l.wide}) < 0.6; }); };
  // (a limb whose own limb is not drawn would hang in the air)
  Bytes drawn(t.x.size(), 0), sits(o.seated ? t.x.size() : 0, 0);
  List<P3> stem, seat(sits.size());
  const int main = static_cast<int>(filter(t.limbs, [](const Limb& l) { return l.root; }).size()), limbs = min(max(main, o.limbs), static_cast<int>(t.limbs.size()));
  for (int q = 0; q < limbs; q++) {
    const List<int>& all = t.limbs[q].nodes;
    const bool broken = t.limbs[q].broken, root = t.limbs[q].root;
    const auto draws = [&] { for (const int i : all) drawn[i] = 1; };
    if ((o.rough < 0 && root && q > 1) || (!root && (double(to.idx.size()) > o.most * 3 || !(o.seated ? sits : drawn)[all[0]]))) continue;
    int into = -1;
    if (!o.within) into = root || o.reach == 1 ? -1 : static_cast<int>(max(1, floor(double(all.size()) * o.reach) - 1));
    else if (root || o.falls) { for (std::size_t k = 0; k < all.size(); k++) if (hidden(all[k])) into = static_cast<int>(k); }
    else into = findIndex(all, hidden);
    const List<int> nodes = into < 0 ? all : slice(all, 0, max(into + 1, 2));
    if (into >= 0) draws();
    if (!root && o.within && into < (o.falls ? 1 : 2)) continue;
    List<P3> line = map(nodes, [&](int i) { return P3{t.x[i], t.y[i], t.z[i]}; }), move = map(nodes, [&](int i) { return P3{t.sway[i], 0, t.phase[i]}; });
    List<double> radii = map(nodes, [&](int i) { return t.r[i]; });
    if (!root) {
      if (radii[1] < o.least) continue;
      draws();
      // (a limb begins inside its parent, a little thicker than it goes on: a collar)
      radii[0] = min(radii[1] * 1.35, radii[0] * 0.92), move[0] = {t.sway[nodes[0]], 0, t.phase[nodes[1]]};
    }
    if (!broken && (nodes.size() == all.size() || (!root && (o.falls || o.reach < 1))) && (!root || tiered)) radii.back() = 0;
    List<int> keep = thinned(line, radii, o.spare * (1 + fat) * (root ? 0.4 : o.open && o.sides > 5 && t.p.fruit == 0 ? 0.35 : 1));
    // (seen from afar the trunk of a tree in leaf stops where it parts, but it does not lean the way its longest limb goes)
    if (root && o.rough < 0 && leafy) {
      const int last = static_cast<int>(line.size()) - 1;
      const auto over = [&](int from, double y) { while (from < last && line[from][1] < y) from++; return from; };
      const int lower = over(1, min(clear, t.lead)), upper = over(0, skirted ? clear * 1.6 : o.open ? clear + (height - clear) * 0.45 : max(t.lead * 0.98, clear * 1.3));
      keep = {0};
      if (lower > 0) keep.push_back(lower);
      if (upper > lower) keep.push_back(upper);
    }
    const List<P3> whole = std::exchange(line, map(keep, [&](int i) { return line[i]; }));
    const List<double> girths = std::exchange(radii, map(keep, [&](int i) { return radii[i] != 0 ? stout(radii[i], root, fat) : 0; }));
    move = map(keep, [&](int i) { return move[i]; });
    int level = 0;
    if (root) {
      draws();
      if (!q) append(stem, line);
      // the foot has rings of its own, and goes a little into the ground, which is never level
      const int above = findIndex(line, [&](const P3& c) { return c[1] > foot; }), upto = above < 1 ? 1 : above;
      const List<double> low = o.sides > 12 ? List<double>{0, 0.05, 0.12, 0.22, 0.36, 0.55, 0.78, 1} : o.sides > 6 ? List<double>{0, 0.12, 0.35, 1} : o.sides > 3 ? List<double>{0, 0.3} : List<double>{0};
      const P3 ground{0, 0, 0.5};
      List<P3> rings{{line[0][0], -min(0.6, trunk * 0.8), line[0][2]}}, moves{ground};
      List<double> wide{radii[0] * 1.04};
      for (const double k : low) if (k * foot < line.back()[1] * 0.98 && (above < 0 || k * foot < line[upto][1])) {
        // (each as thick as the trunk is there: from the ground straight to the next point that was kept it would be too thin for what stops a body)
        const double y = k * foot;
        const int i = max(1, findIndex(whole, [&](const P3& c) { return c[1] >= y; }));
        const double h = clamp((y - whole[i - 1][1]) / max(whole[i][1] - whole[i - 1][1], 1e-6));
        rings.push_back(mixed(whole[i - 1], whole[i], h)), wide.push_back(stout(lerp(girths[i - 1], girths[i], h), true, fat)), moves.push_back(ground);
      }
      level = static_cast<int>(rings.size());
      append(rings, slice(line, upto)), append(wide, slice(radii, upto)), append(moves, slice(move, upto));
      line = std::move(rings), radii = std::move(wide), move = std::move(moves);
    } else if (o.rough < 0) {
      // (a trunk of three points passes beside the place its limbs left it: they are put back on it)
      const double y = line[0][1];
      int k = 1;
      while (k < static_cast<int>(stem.size()) - 1 && stem[k][1] < y) k++;
      line[0] = mixed(stem[k - 1], stem[k], clamp((y - stem[k - 1][1]) / max(stem[k][1] - stem[k - 1][1], 1e-6)));
    } else if (o.seated && sits[all[0]]) line[0] = seat[all[0]];
    if (o.seated) for (std::size_t k = root ? 0 : 1; k < nodes.size(); k++) sits[nodes[k]] = 1, seat[nodes[k]] = onto(line, whole[k]);
    const double thick = maxOf(slice(radii, root ? 2 : 0));
    const int sides = root ? o.sides : static_cast<int>(max(3, round(lerp(3, o.sides * 0.62, clamp(sqrt(thick / trunk) * 1.15 - 0.2)))));
    const auto around = [&](double a, int i) { return t.p.stems > 1 && q ? besides(t, line[i][1]) : shape(a, line[i][1]); };
    const auto tint = [&](int i, const P3& out, double a) {
      const P3 c = shade(line[i], radii[i], out);
      const double y = line[i][1];
      return root && p.hollow > 0 && y < p.hollow * height && shape(a, y) < 0.6 ? P3{c[0] * 0.16, c[1] * 0.15, c[2] * 0.15} : c;
    };
    const auto moves = [&](int i) { return move[i]; };
    Bark bark{.sides = sides, .tint = tint, .moves = moves, .metres = thick > 0.07 ? metres : 0, .level = level};
    if (root) bark.shape = around;
    if (broken) bark.broken = min(thick * (root ? 1.6 : 1.2), 0.9);
    pipe(to, line, radii, bark);
  }
  props(t, to, look, o, shade);
}
void drawFruit(const Tree& t, Sink& to, int many, double size, const List<Lobe>& bulks) {
  // (where leaves are solid masses it sits on their skin: hung from a twig it would float beside them, or be shut in)
  const auto onto = [&](const P3& at) {
    const Lobe* near = nullptr;
    P3 way{};
    double least = INF;
    for (const Lobe& l : bulks) {
      const P3 d = less(at, l.at);
      const double high = l.high * (d[1] < 0 ? 0.72 : 1), r = long_({d[0] / l.wide, d[1] / high, d[2] / l.wide});
      if (r < least) near = &l, way = d, least = r;
    }
    return plus(near->at, way, 1 / max(least, 0.05));
  };
  for (int i = 0; i < min(many, static_cast<int>(t.sites.size())); i++) {
    const Site& s = t.sites[i];
    const P3 hung = plus(plus(s.at, s.out, s.long_ * 0.12), {0, -s.long_ * 0.3, 0}), at = bulks.empty() ? hung : onto(hung);
    const double w = size * lerp(0.8, 1.2, roll2(t.seed, i, 91)), l = clamp(s.light + 0.1);
    to.moves = {s.sway, s.long_ * 0.03, s.phase};
    lathe(to, {{plus(at, {0, -w, 0}), 0}, {plus(at, {0, -w * 0.2, 0}), w}, {plus(at, {0, w * 0.65, 0}), w * 0.75}, {plus(at, {0, w * 0.8, 0}), 0}}, {.sides = 5, .tint = [&] { return P3{l, l, l}; }});
  }
}

}  // namespace env::flora::trees
