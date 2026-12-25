#include "forms.h"
#include "../maths.h"
#include "cut.h"

namespace env::rocks {
namespace {
/** The bones as a form gives them: what it does not say is filled in by `bonesOf`. */
struct Draft {
  List<Part> parts;
  Opt<P3> size;
  Opt<double> low;
  Opt<Rect> reach;
  Opt<double> unit;
  double bite = 0, turn = 0, melt = 0, wear = 0.5, round = 0, open = 1;
  bool loose = false;
  double swell = 0;
  List<Solid> solids;
  Opt<List<Rock::Top>> tops;
  double inset = 0.3, least = 0.25;
  Opt<List<Planes>> pieces;
  std::array<Opt<List<Planes>>, 2> fewer{};
};
using Make = Draft (*)(Rng& r, const P3& size, const RockForm& form, int variant);

// Whatever takes more than one number that may be drawn takes them as one thing in braces: what stands in braces is worked out from
// left to right, and the arguments of a call in any order.

/** Planes and lists of planes as one list. */
struct Some {
  Planes all;
  Some(const Plane& p) : all{p} {}
  Some(Planes p) : all(std::move(p)) {}
};
void add(Planes& to, std::initializer_list<Some> more) { for (const Some& s : more) append(to, s.all); }
Planes together(std::initializer_list<Some> all) { Planes out; add(out, all); return out; }
template <class L, class F> auto flat(const L& l, F f) { std::decay_t<decltype(f(*std::begin(l)))> out; for (const auto& x : l) append(out, f(x)); return out; }

// ---- parts cut by planes --------------------------------------------------------------------------------
constexpr std::array<double, 6> NOWHERE{-1e9, -1e9, -1e9, 1e9, 1e9, 1e9};
Part cutPart(const Planes& planes, double top, double thick) {
  Part p{.top = top, .thick = thick, .box = NOWHERE};
  for (const Plane& q : planes) (q[1] > 0.62 ? p.roof : p.walls).push_back(q);
  return p;
}
Planes planesOf(const Part& p) { Planes all = p.walls; append(all, p.roof); return all; }
struct From { P3 n, at; };
Plane through(const From& f) { return rocks::through(f.n, f.at); }
struct Round { Rng& r; int count; V2 at; double hx, hz; Call<double()> lean; double loose = 0.14, y = 0; };
/** Upright planes round a middle, each `lean` radians in from the upright: the sides of a stack, a floe, a ledge. */
Planes round(const Round& o) {
  Rng& r = o.r;
  Planes out;
  const double from = r() * TAU;
  for (int i = 0; i < o.count; i++) {
    const double a = from + ((i + (r() - 0.5) * 0.7) / o.count) * TAU, c = cos(a), s = sin(a), far = sqrt(c * c * o.hx * o.hx + s * s * o.hz * o.hz) * r.range(1 - o.loose, 1), b = o.lean();
    out.push_back(through({{c * cos(b), sin(b), s * cos(b)}, {o.at[0] + c * far, o.y, o.at[1] + s * far}}));
  }
  return out;
}
struct Block { Rng& r; V2 at; double hx, hz, yaw; Call<double()> lean; int cuts = 1; double y = 0; };
/** The four sides of a block turned by `yaw`, each `lean` in from upright, `cuts` of its corners off. */
Planes block(const Block& o) {
  Rng& r = o.r;
  const V2& at = o.at;
  const double yaw = o.yaw, y = o.y;
  Planes out;
  for (int i = 0; i < 4; i++) {
    const double a = yaw + (i * TAU) / 4 + (r() - 0.5) * 0.16, h = i & 1 ? o.hz : o.hx, b = o.lean();
    out.push_back(through({{cos(a) * cos(b), sin(b), sin(a) * cos(b)}, {at[0] + cos(a) * h, y, at[1] + sin(a) * h}}));
  }
  for (int i = 0; i < o.cuts; i++) {
    const double corner = yaw + ((r.int_(0, 3) + 0.5) * TAU) / 4, a = corner + (r() - 0.5) * 0.5, far = abs(cos(a - yaw)) * o.hx + abs(sin(a - yaw)) * o.hz, b = o.lean() * 1.5;
    out.push_back(through({{cos(a) * cos(b), sin(b), sin(a) * cos(b)}, {at[0] + cos(a) * far * r.range(0.72, 0.9), y, at[1] + sin(a) * far * r.range(0.72, 0.9)}}));
  }
  return out;
}
struct Fallen { Rng& r; double way, farX, farZ, w, y; };
/** A block that has come down and lies out from the middle one way, its middle `y` high. */
Part fallenBlock(const Fallen& o) {
  const double c = cos(o.way) * o.farX, s = sin(o.way) * o.farZ;
  return cutPart(map(ways(o.r, 9, 0.6), [&](const P3& n) { return plane(n, o.w * o.r.range(0.8, 1.3) + n[0] * c + n[1] * o.y + n[2] * s); }), INF, o.w);
}
struct Roof { double way, slope; P3 at; };
/** A plane over the top, falling by `slope` radians towards `way`. */
Plane roof(const Roof& o) { return through({{sin(o.slope) * cos(o.way), cos(o.slope), sin(o.slope) * sin(o.way)}, o.at}); }
Plane floorAt(double y) { return {0, -1, 0, -y}; }
Plane lidAt(double y) { return {0, 1, 0, y}; }
/** The planes of a part, down to a floor, and shut by its level top if it has one. */
Planes shut(const Part& p, double floor) {
  Planes all = planesOf(p);
  all.push_back(floorAt(floor));
  if (p.top < INF) all.push_back(lidAt(p.top));
  return all;
}

List<P3> cornersOf(const Planes& p) {
  const Cut c = cutBy(p);
  List<char> used(c.at.size());
  for (const auto& f : c.faces) for (const int i : f.ring) used[i] = 1;
  List<P3> out;
  for (std::size_t i = 0; i < c.at.size(); i++) if (used[i]) out.push_back(c.at[i]);
  return out;
}
std::array<double, 6> boxed(const Part& p, double low) {
  std::array<double, 6> b{INF, INF, INF, -INF, -INF, -INF};
  for (const P3& c : cornersOf(together({planesOf(p), floorAt(low), lidAt(min(p.top, 1e3))}))) for (int a = 0; a < 3; a++) b[a] = min(b[a], c[a]), b[a + 3] = max(b[a + 3], c[a]);
  return b;
}
/** Planes after their stone is made `k` times as great each way and moved. */
Planes drawnOut(const Planes& p, const P3& k, const P3& by) {
  return map(p, [&](const Plane& q) {
    const P3 n{q[0] / k[0], q[1] / k[1], q[2] / k[2]};
    return plane(n, q[3] + n[0] * by[0] + n[1] * by[1] + n[2] * by[2]);
  });
}
/** The box that parts cut by planes take up over the ground, and the same parts drawn out to fill the size they are to have. */
List<Part> fitted(const List<Part>& parts, const P3& size) {
  P3 lo{INF, 0, INF}, hi{-INF, 0, -INF};
  for (const Part& p : parts) {
    Planes over = planesOf(p);
    over.push_back({0, -1, 0, 0});
    if (p.top < INF) over.push_back(lidAt(p.top));
    for (const P3& q : cornersOf(over)) for (int a = 0; a < 3; a++) lo[a] = min(lo[a], q[a]), hi[a] = max(hi[a], q[a]);
  }
  const P3 k{size[0] / (hi[0] - lo[0]), size[1] / hi[1], size[2] / (hi[2] - lo[2])};
  const double cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  return map(parts, [&](const Part& p) { return cutPart(drawnOut(planesOf(p), k, {-cx * k[0], 0, -cz * k[2]}), p.top * k[1], p.thick * min(k[0], k[2])); });
}
double volumeOf(const Planes& p) {
  const Cut cut = cutBy(p);
  const auto& at = cut.at;
  double v = 0;
  for (const auto& f : cut.faces) for (std::size_t i = 1; i + 1 < f.ring.size(); i++) {
    const P3 &a = at[f.ring[0]], &b = at[f.ring[i]], &c = at[f.ring[i + 1]];
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}

// ---- what stops a body, and where it can stand --------------------------------------------------------------
Solid prism(const Ring& outline, double y, double thick) { return PrismSolid{.outline = MPoly{Poly{outline}}, .y = y, .thick = thick}; }
double highest(const Planes& p) { double h = -INF; for (const P3& q : cornersOf(p)) h = max(h, q[1]); return h; }
V2 middle(const Ring& ring) {
  double x = 0, z = 0;
  for (const V2& p : ring) x += p[0], z += p[1];
  return {x / static_cast<double>(ring.size()), z / static_cast<double>(ring.size())};
}
/** How high the skin stands over a place, as the planes that face up have it. */
double heightOver(const Planes& p, double x, double z, double top) {
  double y = top;
  for (const Plane& q : p) if (q[1] > 0.05) y = min(y, (q[3] - q[0] * x - q[2] * z) / q[1]);
  return y;
}
/** How far the sides of two outlines lie apart, at the most. */
double apart(const Ring& a, const Ring& b) {
  double far = 0;
  for (int i = 0; i < 12; i++) {
    const double c = cos((i * TAU) / 12), s = sin((i * TAU) / 12);
    const auto out = [&](const Ring& r) { double m = -INF; for (const V2& p : r) m = max(m, p[0] * c + p[1] * s); return m; };
    far = max(far, abs(out(a) - out(b)));
  }
  return far;
}
Planes moved(Planes p, double by) { for (Plane& q : p) q[3] += by; return p; }
/** A part as level slabs one on another, each the outline half way up its stretch: as tall as its sides stay upright, and where they slope no taller than `step`, so that what is seen is nowhere more than half of that from what stops one. */
List<Solid> solidsOf(const Part& p, double step) {
  // (a hand wider than it is, or a foot set on its very rim would come down beside it)
  const Planes planes = planesOf(p), wider = moved(planes, min(0.04, p.thick * 0.05));
  const double top = min(p.top, highest(planes));
  const int n = static_cast<int>(max(1, ceil(top / step - 0.2)));
  const double h = top / n;
  List<Solid> out;
  const auto at = [&](double y) { return sectionAt(wider, y); };
  for (int i = 0, j; i < n; i = j) {
    const Ring first = at(h * i);
    for (j = i + 1; j < n && apart(first, at(h * (j + 1))) < step;) j++;
    const Ring outline = at((h * (i + j)) / 2);
    // (what comes to a ridge or a point is met half way up to it)
    const double y = j < n || p.top < INF ? h * j : h * (j - (j - i > 1 ? 0.1 : 0.25));
    if (areaOf(outline) > 0.02) out.push_back(prism(outline, y, y - h * i));
  }
  return out;
}
List<Solid> solidsOf(const List<Part>& parts, double step) { return flat(parts, [&](const Part& p) { return solidsOf(p, step); }); }
/** How tall the slabs are that stop a body on a rock so high: what one can step up, where it is small enough to be climbed. */
double stepOf(double H) { return clamp(H * 0.075, 0.3, 1.2); }
/** The level tops of parts, in from their edges by as much as those may be worn, less what a higher part stands on. */
List<Rock::Top> topsOf(const List<Part>& parts, double inset, double least) {
  List<Rock::Top> out;
  for (const Part& p : parts) if (p.top < INF && !p.walls.empty()) {
    Ring ring = sectionAt(together({moved(p.walls, -insetOf(p, inset)), moved(p.roof, -0.05)}), p.top);
    for (const Part& q : parts) if (&q != &p && !q.walls.empty() && q.top > p.top && !ring.empty()) {
      const Planes planes = moved(planesOf(q), inset * 0.9);
      if (sectionAt(planes, p.top + 0.02).empty()) continue;
      // (cut along whichever side of the higher part leaves the most: all of it, if they do not meet)
      Ring best;
      for (const Plane& c : planes) if (abs(c[1]) < 0.97) {
        const Ring left = clipped(ring, -c[0], -c[2], c[1] * p.top - c[3]);
        if (areaOf(left) > areaOf(best)) best = left;
      }
      ring = best;
    }
    if (areaOf(ring) > least) out.push_back({ring, p.top});
  }
  return out;
}
/** A block of a pile: from its own foot to its own top, a little in from where its edges are worn. */
Solid blockSolid(const Part& p) {
  const auto all = map(cornersOf(together({planesOf(p), lidAt(min(p.top, 1e3))})), [](const P3& q) { return q[1]; });
  const double lo = minOf(all), hi = maxOf(all);
  return prism(sectionAt(moved(planesOf(p), -p.thick * 0.06), (lo + hi) / 2), hi, hi - max(0, lo));
}
/** The outline round a set of plan points. */
Ring hullOf(const Ring& points) {
  Ring p = points;
  sort(p, [](const V2& a, const V2& b) { return either(a[0] - b[0], a[1] - b[1]); });
  const auto half = [](const Ring& l) {
    Ring out;
    for (const V2& q : l) {
      while (out.size() > 1) {
        const V2 &e = out[out.size() - 1], &d = out[out.size() - 2];
        if (!((e[0] - d[0]) * (q[1] - d[1]) - (e[1] - d[1]) * (q[0] - d[0]) <= 0)) break;
        out.pop_back();
      }
      out.push_back(q);
    }
    return slice(out, 0, -1);
  };
  Ring out = half(p);
  append(out, half(reversed(p)));
  return out;
}
double len2(double x, double z) { return sqrt(x * x + z * z); }
/** Upright planes along a ring, once it has lost those of its corners that add least, down to six. */
Planes walled(const Ring& ring) {
  Ring left = ring;
  while (left.size() > 6) {
    const std::size_t n = left.size();
    List<double> adds;
    for (std::size_t k = 0; k < n; k++) adds.push_back(areaOf({left[(k + n - 1) % n], left[k], left[(k + 1) % n]}));
    left.erase(left.begin() + indexOf(adds, minOf(adds)));
  }
  Planes out;
  for (std::size_t k = 0; k < left.size(); k++) {
    const V2 &q = left[k], &n = left[(k + 1) % left.size()];
    out.push_back(through({{n[1] - q[1], 0, q[0] - n[0]}, {q[0], 0, q[1]}}));
  }
  return out;
}
/** Columns drawn together by threes: each with those next to it that are nearest its own height. */
List<Planes> bundled(const List<Ring>& outlines, const List<double>& high, int by, double near, double low) {
  const auto at = map(outlines, middle);
  const int n = static_cast<int>(at.size());
  List<char> left(n, 1);
  List<Planes> out;
  for (int i = 0; i < n; i++) if (left[i]) {
    List<int> set;
    for (int j = 0; j < n; j++) if (left[j] && len2(at[j][0] - at[i][0], at[j][1] - at[i][1]) < near) set.push_back(j);
    sort(set, [&](int a, int b) { return either(abs(high[a] - high[i]) - abs(high[b] - high[i]), a - b); });
    set = slice(set, 0, by);
    const Ring ring = hullOf(flat(set, [&](int j) { return outlines[j]; }));
    double h = high[0];
    if (i) {
      double s = 0;
      for (const int j : set) s += high[j];
      h = s / static_cast<double>(set.size());
    }
    for (const int j : set) left[j] = 0;
    out.push_back(together({floorAt(low), lidAt(h), walled(ring)}));
  }
  return out;
}
const List<Rock::Top> NONE;
Draft heap(const List<Planes>& list, const P3& size, const RockForm& form, double wear) {
  const List<Part> parts = fitted(map(list, [&](const Planes& p) { return cutPart(p, INF, size[0] * 0.1); }), size);
  List<std::pair<double, int>> order;
  for (std::size_t i = 0; i < parts.size(); i++) order.push_back({volumeOf(planesOf(parts[i])), static_cast<int>(i)});
  sort(order, [](const auto& a, const auto& b) { return b.first - a.first; });
  const double H = size[1];
  const auto over = [&](double t) { return hullOf(flat(parts, [&](const Part& p) { return sectionAt(planesOf(p), H * t); })); };
  List<Solid> solids;
  if (H > 0.2) solids = {prism(over(0.32), H * 0.45, H * 0.45), prism(over(0.66), H * 0.8, H * 0.35)};
  return {.parts = parts, .low = -H * form.sunk - 0.05, .unit = size[0], .wear = wear, .solids = solids, .tops = NONE, .pieces = map(order, [&](const auto& o) { return planesOf(parts[o.second]); })};
}

// ---- the forms ------------------------------------------------------------------------------------------------
Draft boulder(Rng& r, const P3& size, const RockForm& form, int variant) {
  const auto [X, H, Z] = size;
  // worn to a loaf; or a block still, its corners off; or split, sheer on one side and long on the other
  const int kind = variant % 3;
  const double deep = H * form.sunk, half = (H + deep) / 2;
  const bool flat = kind == 1 || r.chance(0.4);
  const double boxy = kind == 1 ? 0.6 : 0.15, way = r() * TAU;
  Planes planes{roof({way, kind == 2 ? r.range(0.3, 0.45) : r.range(0.03, 0.2), {0, H * (kind == 2 ? 0.86 : 0.95), 0}})};
  if (kind == 2) planes.push_back(through({{-cos(way), 0.12, -sin(way)}, {(-cos(way) * X) / 3.2, H / 2, (-sin(way) * Z) / 3.2}}));
  // (it lies on its broadest side: what faces down is kept out from under it)
  const int count = r.int_(10, 14);
  for (const P3& n : ways(r, count, 0.55)) planes.push_back(plane(n, lerp(sqrt(n[0] * n[0] * X * X * 0.27 + n[1] * n[1] * half * half * 1.05 + n[2] * n[2] * Z * Z * 0.27), (abs(n[0]) * X + abs(n[2]) * Z) * 0.42 + abs(n[1]) * half * 0.9, boxy) * r.range(0.82, 1.03) * (n[1] < 0 ? 1 - 0.35 * n[1] : 1) + n[1] * (H - half)));
  const double top = flat ? H * r.range(0.9, 0.97) : INF;
  const List<Part> parts = fitted({cutPart(planes, top, min(X, Z) / 2)}, size);
  return {.parts = parts, .low = -deep, .unit = min(X, Z) * 0.8, .bite = 0, .wear = 0.62, .round = 0.07, .open = 0, .loose = true, .swell = 0.04 * min(X, H, Z), .solids = solidsOf(parts[0], stepOf(H)), .inset = 0.13 * min(X, Z) + 0.04, .least = 0.12};
}
Draft cobble(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  const double deep = H * form.sunk, half = (H + deep) / 2;
  Planes planes;
  const int count = r.int_(12, 15);
  for (const P3& n : ways(r, count, 0.4)) planes.push_back(plane(n, sqrt(n[0] * n[0] * X * X * 0.26 + n[1] * n[1] * half * half + n[2] * n[2] * Z * Z * 0.26) * r.range(0.86, 1) + n[1] * (H - half)));
  const List<Part> parts = fitted({cutPart(planes, INF, min(X, Z) / 2)}, size);
  return {.parts = parts, .low = -deep, .unit = X, .bite = 0, .wear = 0.3, .round = 0.45, .loose = true, .swell = 0.035 * H, .solids = solidsOf(parts[0], H), .tops = NONE};
}
Draft slab(Rng& r, const P3& size, const RockForm&, int) {
  const auto [X, H, Z] = size;
  // a plate that lies on its low end, the other propped up on a lump of its own stone
  const double thick = H * r.range(0.4, 0.55), way = r.chance(0.5) ? 0 : TAU / 2, slope = (H - thick * 0.9) / X, tilt = slope / sqrt(1 + slope * slope);
  const P3 n{tilt * cos(way + TAU / 2), sqrt(1 - tilt * tilt), 0};
  Planes planes = round({r, r.int_(6, 8), {0, 0}, X * 0.52, Z * 0.52, [&] { return r.range(-0.12, 0.2); }, 0.18, H / 2});
  add(planes, {through({n, {0, H - (X / 2) * slope, 0}}), through({{-n[0] + (r() - 0.5) * 0.08, -n[1], (r() - 0.5) * 0.08}, {0, H - (X / 2) * slope - thick, 0}})});
  const double e = cos(way);
  const Planes prop = together({block({r, {e * X * r.range(0.16, 0.24), (r() - 0.5) * Z * 0.2}, X * 0.11, Z * r.range(0.2, 0.28), (r() - 0.5) * 0.6, [&] { return r.range(0.05, 0.25); }, 2}), roof({way + TAU / 2, slope, {e * X * 0.2, H * 0.62, 0}})});
  const List<Part> parts = fitted({cutPart(planes, INF, thick / 2), cutPart(prop, INF, X * 0.11)}, size);
  const Planes P = planesOf(parts[0]);
  List<Rock::Top> tops;
  const double wide = 0.13 / slope;
  if (wide > 0.35) {
    const double x = e * X * 0.22;
    const Ring part = clipped(clipped(sectionAt(moved(slice(P, 0, -2), -0.32), H * 0.8), 1, 0, x + wide / 2), -1, 0, -(x - wide / 2));
    if (areaOf(part) > 0.25) tops.push_back({part, heightOver(P, x, 0, H)});
  }
  return {.parts = parts, .low = -H * 0.35, .unit = Z * 0.5, .bite = thick * 0.12, .turn = 0, .wear = 0.4, .round = 0.02, .loose = true, .swell = 0.03 * H, .solids = solidsOf(parts, 0.3), .tops = tops};
}
Draft crag(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  const double yaw = (r() - 0.5) * 0.7;
  const int count = r.int_(3, 5);
  const double fall = r() * TAU, slope = r.range(0.12, 0.45), first = r.range(-0.14, 0.14), side = r.chance(0.5) ? 1 : -1;
  const auto lean = [&] { return r.range(-0.03, 0.13); };
  List<Part> parts;
  for (int i = 0; i < count; i++) {
    // the tallest off the middle; the others step down from it to either side
    const double s = i == 0 ? 0 : i & 1 ? side : -side, along = first + s * r.range(0.2, 0.3) * (i > 2 ? 1.15 : 1), out = i == 0 ? r.range(-0.08, 0.02) : r.range(-0.16, 0.18), h = i == 0 ? 1 : r.range(0.3, 0.8) * (i > 2 ? 0.7 : 1), hx = X * (i == 0 ? r.range(0.2, 0.26) : r.range(0.13, 0.22)), hz = Z * (i == 0 ? r.range(0.32, 0.4) : r.range(0.2, 0.36));
    const V2 at{along * X * cos(yaw) - out * Z * sin(yaw), along * X * sin(yaw) + out * Z * cos(yaw)};
    const bool level = i > 0 && r.chance(0.5);
    Planes planes = block({r, at, hx, hz, yaw + (r() - 0.5) * 0.2, lean, r.int_(1, 2)});
    if (!level) planes.push_back(roof({fall + (r() - 0.5) * 0.5, slope * r.range(0.7, 1.4), {at[0], H * h * 0.94, at[1]}}));
    if (i == 0) planes.push_back(roof({fall + TAU / 2 + (r() - 0.5), slope * r.range(1.5, 2.6), {at[0] - cos(fall) * hx * 0.5, H * h * 0.97, at[1] - sin(fall) * hz * 0.5}}));
    parts.push_back(cutPart(planes, level ? H * h : INF, min(hx, hz)));
  }
  // what has come down lies at its foot
  for (int i = r.int_(1, 3); i > 0; i--) {
    const double w = r.range(0.06, 0.1) * min(X, Z);
    parts.push_back(fallenBlock({r, r() * TAU, X * 0.42, Z * 0.42, w, w * 0.4}));
  }
  parts = fitted(parts, size);
  return {.parts = parts, .low = -H * form.sunk, .unit = clamp(H * 0.27, 0.7, 2), .bite = clamp(min(X, Z) * 0.05, 0.12, 0.35), .turn = -yaw, .wear = 0.35, .round = 0.01, .swell = 0.02 * H, .solids = solidsOf(parts, stepOf(H)), .inset = 0.45};
}
Draft outcrop(Rng& r, const P3& size, const RockForm& form, int variant) {
  const auto [X, H, Z] = size;
  // beds one on another, broken off along the side they face; behind it their backs go down into the turf, and in every other one they all dip that way
  const int n = H > 1.5 ? 3 : 2;
  const double yaw = (r() - 0.5) * 0.35;
  List<Part> parts;
  const double dip = variant & 1 ? r.range(0.14, 0.26) : 0, side = r.chance(0.5) ? 1 : -1;
  double hx = X * 0.5, hz = Z * 0.5, cx = 0, face = Z * 0.46;
  for (int i = 0; i < n; i++) {
    const double h = H * ((i + 1.0) / n + (i < n - 1 ? (r() - 0.5) * 0.16 : 0)), cz = face - hz;
    Planes planes = round({r, r.int_(6, 8), {cx, cz}, hx, hz, [&] { return r.range(0, 0.22); }, 0.14});
    const P3 p{cx * cos(yaw), 0, cx * sin(yaw)};
    add(planes, {through({{-sin(yaw), r.range(-0.1, 0.05), cos(yaw)}, {p[0], 0, p[2] + face}}), roof({-TAU / 4 + (r() - 0.5) * 0.5, r.range(0.16, 0.3), {cx, h, face - hz * r.range(0.7, 0.95)}})});
    if (r.chance(0.6)) planes.push_back(through({{(r() - 0.5) * 1.4, 0.1, 1}, {cx + (r.chance(0.5) ? 1 : -1) * hx * 0.6, 0, face - hz * 0.12}}));
    if (dip != 0) planes.push_back(roof({-TAU / 4 + yaw, dip, {cx, h, face}}));
    parts.push_back(cutPart(planes, dip != 0 ? INF : h, min(hx, hz)));
    // (each goes back from the one under it, and more at one end than at the other)
    const double less = r.range(0.5, 0.8);
    cx += side * hx * (1 - less) * r.range(0.4, 1.15);
    face -= Z * r.range(0.04, 0.17);
    hx *= less;
    hz *= r.range(0.62, 0.8);
  }
  parts = fitted(parts, size);
  return {.parts = parts, .low = -max(0.6, H * form.sunk), .unit = clamp(H * 0.8, 0.9, 2), .bite = clamp(H * 0.09, 0.08, 0.25), .turn = yaw - TAU / 4, .wear = 0.35, .round = 0.01, .swell = 0.012 * H, .solids = solidsOf(parts, 0.3), .inset = 0.45};
}
Draft tor(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  // piles of blocks between joints that weather has opened, each block worn round where it stands
  const int piles = X > H * 0.8 ? 2 : 1;
  const double yaw = (r() - 0.5) * 0.6;
  List<Part> parts;
  for (int p = 0; p < piles; p++) {
    const double wide = X / (piles == 2 ? 2.05 : 1.15);
    const int n = p ? r.int_(1, 2) : static_cast<int>(clamp(env::round(H / (wide * r.range(0.5, 0.75))), 3, 5));
    const double cx = piles == 2 ? (p ? 1 : -1) * X * 0.245 : 0;
    double y = -H * form.sunk, hx = wide * 0.52, hz = Z * 0.5;
    const double whole = H * (p ? r.range(0.42, 0.72) : 1), first = y;
    for (int i = 0; i < n; i++) {
      const double top = first + (whole - first) * ((i + 1 + (i < n - 1 ? (r() - 0.5) * 0.3 : 0)) / n);
      const V2 at{cx + (r() - 0.5) * hx * 0.3, (r() - 0.5) * hz * 0.3};
      const bool last = i == n - 1;
      Planes planes = block({r, at, hx, hz, yaw + (r() - 0.5) * 0.3, [&] { return r.range(-0.08, 0.1); }, 2, (y + top) / 2});
      // (each stands on the last with a little of a rock to it)
      planes.push_back(through({{(r() - 0.5) * 0.1, -1, (r() - 0.5) * 0.1}, {at[0], y, at[1]}}));
      if (!last) planes.push_back(through({{(r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08}, {at[0], top, at[1]}}));
      else if (r.chance(0.5)) planes.push_back(roof({r() * TAU, r.range(0.3, 0.5), {at[0], top + hx * 0.1, at[1]}}));
      parts.push_back(cutPart(planes, last ? top : INF, min(hx, hz, (top - y) / 2)));
      y = top - H * 0.008;
      hx *= r.range(0.78, 1.02);
      hz *= r.range(0.76, 1);
    }
  }
  parts = fitted(parts, size);
  return {.parts = parts, .low = -H * form.sunk, .unit = H * 0.42, .bite = H * 0.02, .turn = -yaw, .wear = 0.6, .round = 0.3, .swell = 0.012 * H, .solids = map(parts, blockSolid), .inset = 0.7};
}
Draft spire(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  // a bundle of pinnacles between upright joints, the tallest in the middle of it
  const double yaw = r() * TAU;
  const int count = r.int_(3, 5);
  List<Part> parts;
  for (int i = 0; i < count; i++) {
    const double a = yaw + (double(i) / (count - 1)) * TAU + (r() - 0.5) * 0.5, far = i ? r.range(0.2, 0.3) : 0.03;
    const V2 at{cos(a) * far * X, sin(a) * far * Z};
    const double h = i ? H * r.range(0.26, 0.74) : H, foot = i ? r.range(0.17, 0.24) : r.range(0.27, 0.33), tip = foot * (i ? r.range(0.3, 0.55) : r.range(0.2, 0.36)), lean = ((foot - tip) * X) / h;
    Planes planes = round({r, r.int_(5, 7), at, foot * X, foot * Z, [&] { return lean * r.range(0.7, 1.25); }, 0.12});
    add(planes, {roof({a + (r() - 0.5), r.range(0.5, 0.95), {at[0], h * 0.985, at[1]}}), roof({a + TAU / 2 + (r() - 0.5), r.range(0.7, 1.1), {at[0], h * 0.985, at[1]}})});
    parts.push_back(cutPart(planes, INF, foot * min(X, Z)));
  }
  // it stands in what has fallen from it
  parts.push_back(cutPart(together({round({r, 8, {0, 0}, X * 0.5, Z * 0.5, [&] { return r.range(0.6, 0.9); }, 0.16}), roof({r() * TAU, 0.12, {0, H * 0.07, 0}})}), INF, X * 0.3));
  for (int i = r.int_(3, 6); i > 0; i--) parts.push_back(fallenBlock({r, r() * TAU, X * 0.4, Z * 0.4, X * r.range(0.03, 0.075), X * 0.03}));
  parts = fitted(parts, size);
  return {.parts = parts, .low = -H * form.sunk, .unit = X * 0.26, .bite = X * 0.04, .turn = yaw, .wear = 0.3, .round = 0.01, .open = 0.35, .swell = X * 0.012, .solids = solidsOf(slice(parts, 0, count + 1), stepOf(H)), .tops = NONE};
}
Draft stack(Rng& r, const P3& size, const RockForm& form, int variant) {
  const auto [X, H, Z] = size;
  // a tower the sea has cut off: storeys of the cliff's own beds, each fallen back from the one under it and most on one side, the head broken aslant,
  // eaten in at its foot, on the shelf that is left of the cliff
  const int kind = variant % 3, storeys = kind == 1 ? 3 : 2;
  const double slim = kind == 1 ? 0.3 : kind == 2 ? 0.4 : 0.34, deep = kind == 2 ? 0.29 : slim, tilt = r() * TAU, back = r() * TAU;
  List<Planes> cuts;
  double hx = X * slim, hz = Z * deep, cx = 0, cz = 0;
  for (int i = 0; i < storeys; i++) {
    const bool last = i == storeys - 1;
    const double top = last ? H : H * ((i + r.range(0.75, 1.2)) / storeys), way = back + (r() - 0.5) * 1.6;
    Planes planes = round({r, r.int_(8, 10), {cx, cz}, hx, hz, [&] { return r.chance(0.3) ? r.range(0.14, 0.3) : r.range(-0.03, 0.12); }, 0.2, top * 0.6});
    // (a shoulder where a piece of it went down)
    for (int k = r.int_(1, 2); k > 0; k--) {
      const double a = way + (k == 1 ? 0 : r.range(1.6, 4.4)), b = r.range(0.45, 0.8), h = top * r.range(0.72, 0.92);
      planes.push_back(through({{cos(a) * cos(b), sin(b), sin(a) * cos(b)}, {cx + cos(a) * hx * 0.8, h, cz + sin(a) * hz * 0.8}}));
    }
    planes.push_back(roof({way, last ? r.range(0.2, 0.5) : r.range(0.05, 0.3), {cx, last ? top * 0.985 : top, cz}}));
    if (last) planes.push_back(roof({way + r.range(2, 4), r.range(0.4, 0.8), {cx, top, cz}}));
    cuts.push_back(planes);
    const double less = r.range(0.62, 0.84);
    cx -= cos(way) * hx * (1 - less) * 0.8;
    cz -= sin(way) * hz * (1 - less) * 0.8;
    hx *= less;
    hz *= r.range(0.66, 0.88);
  }
  if (kind != 1) {
    // what still leans on it, of the cliff that was
    const double a = tilt + 1 + r(), h = H * r.range(0.22, 0.55);
    cuts.push_back(together({round({r, r.int_(6, 7), {cos(a) * X * 0.25, sin(a) * Z * 0.25}, X * r.range(0.16, 0.22), Z * r.range(0.16, 0.22), [&] { return r.range(0.04, 0.2); }, 0.16}), roof({a + (r() - 0.5), r.range(0.4, 0.8), {cos(a) * X * 0.26, h, sin(a) * Z * 0.26}})}));
  }
  const Planes shelf = together({round({r, 8, {0, 0}, X * 0.5, Z * 0.5, [&] { return r.range(0.25, 0.5); }, 0.2}), roof({r() * TAU, 0.03, {0, H * 0.028, 0}})});
  List<Part> parts;
  const int towers = static_cast<int>(cuts.size());
  for (int i = 0; i < towers; i++) parts.push_back(cutPart(cuts[i], INF, min(X, Z) * (i ? 0.2 : min(slim, deep))));
  parts.push_back(cutPart(shelf, INF, X * 0.3));
  for (int i = r.int_(3, 5); i > 0; i--) parts.push_back(fallenBlock({r, r() * TAU, X * 0.42, Z * 0.42, X * r.range(0.035, 0.07), H * 0.03}));
  parts = fitted(parts, size);
  const double eaten = min(X, Z) * r.range(0.05, 0.085), up = H * r.range(0.13, 0.2);
  List<Solid> solids = solidsOf(slice(parts, 0, towers), stepOf(H));
  append(solids, solidsOf(parts[towers], 0.5));
  for (int i = 0; i < towers; i++) parts[i].eaten = [=](double, double y) { return eaten * (1 - smooth(up * 0.35, up, y)); };
  return {.parts = parts, .low = -H * form.sunk, .unit = clamp(H * 0.16, 1.8, 5.5), .bite = X * 0.03, .turn = tilt, .wear = 0.35, .round = 0.012, .open = 0.5, .swell = X * 0.014, .solids = solids, .inset = X * 0.07, .least = 1};
}
Draft serac(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  // fins of ice between crevasses, all leaning the way the glacier goes over its edge, on what they have not yet parted from
  const double yaw = (r() - 0.5) * 0.5;
  const int count = r.int_(2, 4);
  const double leans = r.range(0.05, 0.16), fall = leans * (r.chance(0.5) ? 1 : -1);
  List<Part> parts;
  const int tall = r.int_(0, count - 1);
  for (int i = 0; i < count; i++) {
    const double w = X / count;
    const V2 at{-X / 2 + w * (i + 0.5), (r() - 0.5) * Z * 0.2};
    const double h = H * (i == tall ? 1 : r.range(0.45, 0.88)), hx = w * r.range(0.5, 0.6), hz = Z * r.range(0.34, 0.48);
    Planes planes;
    for (int k = 0; k < 4; k++) {
      const double a = yaw + (k * TAU) / 4 + (r() - 0.5) * 0.24, c = cos(a), q = sin(a), b = r.range(0.01, 0.09) + fall * c;
      planes.push_back(through({{c, b, q}, {at[0] + c * (k & 1 ? hz : hx), 0, at[1] + q * (k & 1 ? hz : hx)}}));
    }
    const double x = at[0] - fall * h, way = r() * TAU;
    add(planes, {through({{cos(way) * 0.9, r.range(0.1, 0.35), sin(way) * 0.9}, {x + cos(way) * hx * 0.7, h * 0.62, at[1] + sin(way) * hz * 0.6}}), roof({way + r.range(2, 4), r.range(0.3, 0.8), {x, h * 0.95, at[1]}}), roof({way + (r() - 0.5), r.range(0.4, 1), {x, h * 0.97, at[1]}})});
    parts.push_back(cutPart(planes, INF, min(hx, hz)));
  }
  parts.push_back(cutPart(together({round({r, 7, {0, 0}, X * 0.5, Z * 0.46, [&] { return r.range(0.08, 0.3); }, 0.12}), roof({r() * TAU, 0.2, {0, H * 0.24, 0}})}), INF, min(X, Z) * 0.4));
  parts.push_back(fallenBlock({r, r() * TAU, X * 0.44, Z * 0.46, X * 0.07, H * 0.02}));
  parts.push_back(fallenBlock({r, r() * TAU, X * 0.44, Z * 0.46, X * 0.05, H * 0.02}));
  parts = fitted(parts, size);
  return {.parts = parts, .low = -H * form.sunk, .unit = X * 0.3, .bite = X * 0.025, .turn = -yaw, .wear = 0.25, .round = 0.01, .open = 0.5, .swell = 0.014 * X, .solids = solidsOf(slice(parts, 0, count + 1), stepOf(H)), .tops = NONE};
}
Draft iceblock(Rng& r, const P3& size, const RockForm& form, int) {
  const double X = size[0], H = size[1], Z = size[2], yaw = (r() - 0.5) * 0.6, tilt = r.range(0, 0.22), way = r() * TAU;
  const bool level = tilt < 0.11;
  Planes planes = block({r, {0, 0}, X * 0.45, Z * 0.45, yaw, [&] { return r.range(-0.12, 0.16); }, 2, H / 2});
  if (!level) planes.push_back(roof({way, tilt, {0, H * 0.94, 0}}));
  add(planes, {roof({r() * TAU, r.range(0.5, 0.9), {0, H * 1.18, 0}}), map(ways(r, 4, 0.8), [&](const P3& n) { return plane(n, sqrt(n[0] * n[0] * X * X * 0.25 + n[1] * n[1] * H * H * 0.36 + n[2] * n[2] * Z * Z * 0.25) * 1.12 + n[1] * H * 0.5); })});
  const List<Part> parts = fitted({cutPart(planes, level ? H : INF, min(X, Z) * 0.45)}, size);
  return {.parts = parts, .low = -H * form.sunk, .unit = X * 0.7, .bite = 0.05 * min(X, Z), .turn = -yaw, .wear = 0.35, .round = 0.03, .swell = 0.025 * X, .solids = solidsOf(parts[0], stepOf(H)), .inset = 0.08 * min(X, Z) + 0.08, .least = 0.2};
}
Draft iceberg(Rng& r, const P3& whole, const RockForm&, int variant) {
  // seven parts in eight are under water, whatever it looks like over it
  const bool table = variant % 3 == 1;
  const double X = whole[0], H = table ? min(whole[1], 9 + 0.05 * X) : whole[1], Z = whole[2], a = r() * TAU;
  List<Part> parts;
  if (table) parts.push_back(cutPart(round({r, r.int_(8, 10), {0, 0}, X / 2, Z / 2, [&] { return r.range(-0.02, 0.05); }, 0.24}), H, min(X, Z) / 2));
  else {
    const int n = r.int_(2, 4);
    for (int i = 0; i < n; i++) {
      // sheer on the side that broke last, and a long back on the other, that was once level with the sea
      const double b = a + (double(i) / n) * TAU + (r() - 0.5) * 0.6, far = i ? 0.24 : 0.1, h = i ? H * r.range(0.32, 0.74) : H;
      const V2 at{cos(b) * X * far, sin(b) * Z * far};
      const double hx = X * r.range(0.26, 0.35), hz = Z * r.range(0.26, 0.35), steep = b + (r() - 0.5) * 1.4;
      parts.push_back(cutPart(together({round({r, r.int_(6, 8), at, hx, hz, [&] { return r.range(0.02, 0.36); }, 0.2}), roof({steep + TAU / 2, r.range(0.35, 0.65), {at[0] + cos(steep) * hx * 0.45, h, at[1] + sin(steep) * hz * 0.45}}), roof({steep + r.range(1, 2), r.range(0.4, 0.9), {at[0], h * 0.98, at[1]}})}), INF, min(hx, hz)));
    }
    parts.push_back(cutPart(together({round({r, 9, {0, 0}, X * 0.46, Z * 0.46, [&] { return r.range(0.3, 0.8); }, 0.22}), roof({a + 1, 0.16, {0, H * 0.09, 0}})}), INF, X * 0.4));
  }
  parts = fitted(parts, {X, H, Z});
  double over = 0;
  for (const Part& p : parts) over += volumeOf(shut(p, 0));
  over *= table ? 1 : 0.82;
  // the foot: a little wider than what shows, drawn in as it goes down, and as deep as it has to be to carry it
  const Planes foot = round({r, 10, {0, 0}, X * 0.57, Z * 0.57, [&] { return r.range(-0.1, 0); }, 0.1});
  const auto under = [&](double y) {
    Planes all = foot;
    for (const double c : {0.4, 2.1, 4.2}) all.push_back(through({{cos(c), -1.1, sin(c)}, {cos(c) * X * 0.36, y, sin(c) * Z * 0.36}}));
    all.push_back(floorAt(y));
    return all;
  };
  double least = -H * 9, most = -H * 0.5;
  for (int i = 0; i < 12; i++) {
    const double y = (least + most) / 2;
    if (volumeOf(together({under(y), lidAt(0)})) > over * 6) least = y;
    else most = y;
  }
  const double low = most;
  const Part base = cutPart(together({under(low), roof({a, 0.02, {0, -H * 0.03 - X * 0.012, 0}})}), INF, X * 0.4);
  List<Solid> solids = solidsOf(parts, table ? H : H * 0.12);
  solids.push_back(prism(sectionAt(planesOf(base), low * 0.35), 0, -low));
  for (std::size_t i = 0; i < parts.size(); i++) if (table || i + 1 < parts.size()) parts[i].eaten = [=](double, double y) { return y > 0 ? H * 0.05 * (1 - smooth(H * 0.02, H * 0.1, y)) : 0; };
  parts.push_back(base);
  return {.parts = parts, .size = P3{X, H, Z}, .low = low, .reach = Rect{-X * 0.64, -Z * 0.64, X * 0.64, Z * 0.64}, .unit = X * 0.16, .bite = X * 0.014, .turn = a, .melt = X * 0.01, .wear = 0.2, .round = 0.005, .open = 0.4, .swell = X * 0.006, .solids = solids, .inset = X * 0.07, .least = 4};
}
Draft floe(Rng& r, const P3& size, const RockForm&, int) {
  const auto [X, H, Z] = size;
  const List<Part> parts = fitted({cutPart(round({r, r.int_(8, 11), {0, 0}, X / 2, Z / 2, [&] { return r.range(-0.05, 0.05); }, 0.26}), H, min(X, Z) * 0.12)}, size);
  const double low = -H * 6;
  return {.parts = parts, .low = low, .unit = X * 0.4, .bite = X * 0.02, .wear = 0.15, .round = 0.01, .swell = X * 0.008, .solids = {prism(sectionAt(planesOf(parts[0]), 0), H, H - low)}, .inset = X * 0.03 + 0.15};
}
Draft coralrock(Rng& r, const P3& size, const RockForm& form, int) {
  // an old reef the sea has let go of: gnawed in at its foot, a lid of spikes and holes
  const double X = size[0], H = size[1], Z = size[2];
  const auto lean = [&] { return r.range(-0.1, 0.12); };
  List<Part> parts;
  parts.push_back(cutPart(round({r, r.int_(8, 10), {0, 0}, X / 2, Z / 2, lean, 0.24, H * 0.6}), H * 0.97, min(X, Z) / 2));
  parts.push_back(cutPart(together({round({r, 8, {(r() - 0.5) * X * 0.2, (r() - 0.5) * Z * 0.2}, X * 0.3, Z * 0.3, lean, 0.2, H * 0.6}), roof({r() * TAU, 0.2, {0, H, 0}})}), INF, X * 0.3));
  parts = fitted(parts, size);
  const double eaten = min(X, Z) * r.range(0.1, 0.17);
  const Part& p = parts[0];
  List<Solid> solids{prism(sectionAt(planesOf(p), H * 0.7), p.top, p.top - H * 0.35), prism(sectionAt(moved(planesOf(p), -eaten), H * 0.2), H * 0.35, H * 0.35)};
  append(solids, slice(solidsOf(parts[1], 0.3), -1));
  parts[0].eaten = [=](double x, double y, double z) { return eaten * (1 - smooth(H * 0.18, H * 0.5, y)) * (0.75 + 0.5 * lump(x / X * 3, 3, z / Z * 3)); };
  return {.parts = parts, .low = -H * form.sunk, .unit = X * 0.3, .bite = 0, .wear = 0.3, .round = 0.02, .swell = 0.05 * min(X, H), .solids = solids, .inset = max(0.25, X * 0.08)};
}
Draft shard(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  const Planes planes = together({round({r, r.int_(4, 6), {0, 0}, X / 2, Z / 2, [&] { return r.range(-0.4, 0.5); }, 0.3, H * 0.4}), roof({r() * TAU, r.range(0.05, 0.3), {0, H * 0.9, 0}}), roof({r() * TAU, r.range(0.4, 0.9), {0, H * 0.95, 0}})});
  const List<Part> parts = fitted({cutPart(planes, INF, min(X, Z) / 2)}, size);
  return {.parts = parts, .low = -H * form.sunk, .unit = X * 0.4, .bite = H * 0.1, .wear = 0.08, .round = 0, .swell = 0.02 * H, .solids = solidsOf(parts[0], H), .tops = NONE};
}
Draft hoodoo(Rng& r, const P3& size, const RockForm&, int) {
  // soft beds worn to a neck under a lid of hard rock that keeps the rain off them
  const double X = size[0], H = size[1], Z = size[2];
  const double lid = H * r.range(0.13, 0.2), under = H - lid, lo = r.range(0.34, 0.46), hi = r.range(0.72, 0.82), foot = r.range(0.4, 0.47), waist = r.range(0.15, 0.19), head = r.range(0.24, 0.3), sway = X * 0.05, a0 = r() * TAU, seed = r() * 90;
  // how wide it is at a height, beside the whole: hard beds stand out of it as ledges, some all round, some on one side
  const auto wide = [=](double t) { return (t < lo ? lerp(foot, waist * 1.25, smoother(0, lo, t) * 0.75 + (t / lo) * 0.25) : t < hi ? lerp(waist * 1.25, waist, smooth(lo, hi, t)) : lerp(waist, head, smooth(hi, 1, t))) * (1 + 0.24 * (smooth(-0.12, 0.12, lump(seed, t * 10, 1)) - 0.5)); };
  const auto midX = [=](double y) { return sway * sin(a0 + (y / H) * 3); };
  const auto midZ = [=](double y) { return sway * cos(a0 * 1.7 + (y / H) * 2.6); };
  Part neck{.top = under + lid * 0.3, .thick = X * waist, .box = {-X * 0.56, -H, -Z * 0.56, X * 0.56, H, Z * 0.56}};
  neck.faces.push_back(Face{
      .d = [=](double x, double y, double z) {
        const double t = clamp(y / under, -0.2, 1), u = (x - midX(y)) / X, v = (z - midZ(y)) / Z, l = sqrt(u * u + v * v) + 1e-9, w = wide(clamp(t + 0.03 * lump((u / l) * 2 + seed, 3, (v / l) * 2))) * (1 + 0.3 * lump((u / l) * 1.1 + seed, y / H * 2, (v / l) * 1.1) + 0.12 * lump((u / l) * 3.2 + seed, y / H * 1.5, (v / l) * 3.2)) + max(0, -t) * 0.3;
        return (l - w) * min(X, Z) * 0.8;
      },
      .along = [=](double x, double y, double z) { return atan2(z - midZ(y), x - midX(y)) * X * waist; },
  });
  const double y = under + lid / 2, slope = r() * TAU, mx = midX(H), mz = midZ(H);
  const Planes planes = together({
      round({r, r.int_(5, 7), {mx, mz}, X * 0.46, Z * 0.46, [&] { return r.range(-0.3, 0.4); }, 0.24, y}), through({{(r() - 0.5) * 0.24, -1, (r() - 0.5) * 0.24}, {mx, under, mz}}), roof({slope, r.range(0.2, 0.45), {mx, H, mz}}),
      roof({slope + r.range(1.6, 4.4), r.range(0.4, 0.8), {mx + cos(slope + 3) * X * 0.12, H * 1.01, mz + sin(slope + 3) * Z * 0.12}}),
  });
  const Part top = fitted({cutPart(planes, H, lid / 2)}, {X * 0.98, H, Z * 0.98})[0];
  const auto tube = [&](double from, double to) -> Solid {
    const double m = under * ((from + to) / 2);
    return CylinderSolid{.at = {midX(m), under * from, midZ(m)}, .radius = ((wide(from + 0.03) + wide(to - 0.03) + 2 * wide((from + to) / 2)) / 4) * ((X + Z) / 2), .height = under * (to - from)};
  };
  return {.parts = {neck, top}, .low = -H * 0.08, .reach = Rect{-X * 0.56, -Z * 0.56, X * 0.56, Z * 0.56}, .unit = H * 0.13, .bite = X * 0.025, .turn = a0, .wear = 0.6, .round = 0.05, .open = 0, .swell = X * 0.012, .solids = {tube(0, 0.15), tube(0.15, lo), tube(lo, 1), prism(sectionAt(planesOf(top), y), H, lid)}, .inset = X * 0.09};
}
Draft arch(Rng& r, const P3& size, const RockForm&, int variant) {
  // a wall of rock with a hole worn through it: one leg stout, one lean, thinnest over the crown
  const double X = size[0], H = size[1], Z = size[2];
  const bool fin = variant % 3 == 1;
  const double cx = X * r.range(-0.08, 0.08), hole = H * (fin ? r.range(0.5, 0.6) : r.range(0.62, 0.72)), spring = hole * r.range(0.25, 0.5), tip = r.range(0.62, 0.8), bend = Z * 0.08, seed = r() * 90;
  double a_ = X * (fin ? r.range(0.2, 0.25) : r.range(0.27, 0.31)), lean_ = r.range(-0.1, 0.1), skew_ = r.range(-0.14, 0.14);
  // how far out from its middle the rock goes at a height, and how far the hole does
  const auto over = [=](double y) {
    const double t = clamp(y / (H * 1.06)), p = fin ? t * t * t * t * t : t * t * sqrt(t);
    return (X / 2) * (1 - 0.06 * smooth(0, H * 0.4, y)) * sqrt(max(0, 1 - p));
  };
  const auto inner = [&](double y, double s) { return cx + lean_ * y + s * a_ * sqrt(max(0, 1 - (y > spring ? ((y - spring) / (hole - spring)) * ((y - spring) / (hole - spring)) : 0))); };
  // neither leg may be so lean that weather would have had it down
  const auto leanest = [&] {
    double m = INF;
    for (const double t : {0.0, 0.2, 0.4, 0.6, 0.75}) for (const double s : {-1.0, 1.0}) m = min(m, over(hole * t) + s * (skew_ * hole * t - inner(hole * t, s)));
    return m;
  };
  for (int i = 0; i < 12 && leanest() < X * 0.17; i++) a_ *= 0.97, lean_ *= 0.7, skew_ *= 0.7;
  // (what is kept takes these as they are now)
  const double a = a_, lean = lean_, skew = skew_;
  const auto face = [=](double y) { return (Z / 2) * lerp(1, tip, smooth(0, H * 0.95, y)); };
  const auto opening = [=](double x, double y, double z) {
    // (wider towards both faces, as wind leaves it)
    const double flare = 1 + 0.16 * min(1.5, (z * z) / (Z * Z * 0.25)), u = (x - cx - lean * y) / (a * flare), v = y > spring ? (y - spring) / ((hole - spring) * (0.6 + 0.4 * flare)) : 0;
    return (sqrt(u * u + v * v) - 1) * min(a, hole - spring) * 0.9 + 0.05 * X * lump(x / X * 4 + seed, y / X * 4, 2) * 0.5;
  };
  const auto side = [=](double s) {
    return Face{.d = [=](double x, double y, double z) { return s * (z - bend * lump(x / X * 3 + seed, y / H, 9)) - face(y) * (1 - 0.24 * lump(x / X * 3.6, y / X * 3.6, seed * s)); }, .along = [](double x) { return x; }};
  };
  const Field deepIn = [](double, double, double z) { return z; };
  Part wall{.top = H, .thick = min(Z * tip * 0.5, H - hole), .box = {-X * 0.56, -H, -Z * 0.62, X * 0.56, H, Z * 0.62}};
  wall.faces.push_back(side(1));
  wall.faces.push_back(side(-1));
  wall.faces.push_back(Face{.d = [=](double x, double y) { return (x - skew * y - over(y)) * 0.8; }, .along = deepIn});
  wall.faces.push_back(Face{.d = [=](double x, double y) { return (skew * y - x - over(y)) * 0.8; }, .along = deepIn});
  wall.faces.push_back(Face{.d = [=](double x, double y, double z) { return -opening(x, y, z); }, .along = deepIn});
  List<Solid> solids;
  // each leg to where the hole starts to close, a step of it on either side over that, and the beam
  const auto box = [&](double x0, double x1, double y0, double y1) -> Solid { return BoxSolid{.at = {(x0 + x1) / 2, y0, 0}, .size = {x1 - x0, y1 - y0, 2 * face((y0 + y1) / 2) * 0.95}, .yaw = 0}; };
  const double y2 = lerp(spring, hole, 0.55);
  for (const double s : {-1.0, 1.0}) for (const auto& [y0, y1] : {V2{0, spring}, V2{spring, y2}, V2{y2, hole}}) {
    const double m = (y0 + y1) / 2, p = inner(m, s), q = skew * m + s * over(m) * 0.97;
    if (abs(q - p) > 0.3 && (q - p) * s > 0) solids.push_back(box(min(p, q), max(p, q), y0, y1));
  }
  const double m = lerp(hole, H, 0.6), mid = max(0.6, over(H) * 0.85 - Z * 0.17 - 0.3), deep = max(0.25, face(H) * 0.8 - Z * 0.2), shift = skew * H;
  solids.push_back(box(skew * m - over(m), skew * m + over(m), hole, H));
  List<Part> parts{wall};
  for (int i = r.int_(3, 6); i > 0; i--) {
    const double e = r.chance(0.5) ? 1 : -1, w = Z * r.range(0.07, 0.14);
    parts.push_back(fallenBlock({r, 0, e * X * r.range(0.38, 0.5), 0, w, w * 0.3}));
  }
  const Ring crown{{shift - mid, -deep}, {shift + mid, -deep}, {shift + mid, deep}, {shift - mid, deep}};
  return {.parts = parts, .low = -H * 0.1, .reach = Rect{-X * 0.56, -Z * 0.62, X * 0.56, Z * 0.62}, .unit = H * 0.2, .bite = Z * 0.085, .turn = 0, .wear = 0.5, .round = 0.06, .open = 0.15, .swell = Z * 0.05, .solids = solids, .tops = List<Rock::Top>{Rock::Top{crown, H}}};
}
/** How high a drift lies over a place. */
struct Drift {
  double X, H, Z, s, crest, curl, seed;
  // (it is asked for wider than it is, until it is known where it runs out)
  V2 mid{0, 0}, wide{1, 1};
  double operator()(double x0, double z0) const {
    const double x = mid[0] + x0 * wide[0], z = mid[1] + z0 * wide[1], v = z / (Z / 2), u = (s * x) / (X / 2), q = 1 - v * v;
    if (q <= 0 || u < -1 || u > 1) return -0.4 * H * max(1, abs(u), abs(v));
    const double c = crest - curl * v * v, up = u < c ? smooth(-1, c + 0.12, u) : 0, down = u >= c ? ((1 - smooth(c - 0.15, lerp(c, 1, 0.75), u)) / (1 - smooth(c - 0.15, lerp(c, 1, 0.75), c))) * smooth(-1, c + 0.12, c) : 0;
    const double h = H * 1.06 * q * sqrt(q) * (u < c ? up : down) * (1 + 0.1 * lump(x / X * 4 + seed, 1, z / Z * 3)) - 0.06 * H;
    // (where it runs out it goes into the ground, not along it)
    return h < 0 ? h * 6 : h;
  }
};
Draft drift(Rng& r, const P3& size, const RockForm&, int) {
  // what the wind let fall: a long back to it, a sharp crest, a hollow face behind
  const double X = size[0], H = size[1], Z = size[2];
  Drift high{X, H, Z, r.chance(0.5) ? 1.0 : -1.0, r.range(0.05, 0.3), r.range(0.25, 0.6), r() * 90};
  std::array<int, 4> box{};
  for (int j = -30; j <= 30; j++) for (int q = -30; q <= 30; q++) if (high((q * X) / 60, (j * Z) / 60) > 0) box = {min(box[0], q), max(box[1], q), min(box[2], j), max(box[3], j)};
  high.mid = {((box[0] + box[1]) * X) / 120, ((box[2] + box[3]) * Z) / 120}, high.wide = {(box[1] - box[0] + 1) / 60.0, (box[3] - box[2] + 1) / 60.0};
  List<Solid> solids;
  for (const double t : {0.25, 0.55, 0.85}) {
    // where it is higher than that, as an outline
    constexpr int n = 14;
    Ring ring;
    double mx = 0, mz = 0, k = 0;
    for (int j = -10; j <= 10; j++) for (int q = -10; q <= 10; q++) if (high((q * X) / 20, (j * Z) / 20) > t * H * 0.9) mx += (q * X) / 20, mz += (j * Z) / 20, k++;
    mx /= either(k, 1), mz /= either(k, 1);
    for (int j = 0; j < n; j++) {
      const double a = (double(j) / n) * TAU;
      double far = 0;
      for (double d = 0; d < 1; d += 0.02) if (high(mx + cos(a) * d * X, mz + sin(a) * d * Z) > (t - 0.15) * H) far = d;
      ring.push_back({mx + cos(a) * far * X, mz + sin(a) * far * Z});
    }
    const double thick = H * (solids.empty() ? 0.25 : 0.3);
    solids.push_back(prism(hullOf(ring), H * t, thick));
  }
  Part heap{.top = INF, .thick = H, .box = {-X, -H, -Z, X, H * 1.2, Z}};
  heap.faces.push_back(Face{.d = [high](double x, double y, double z) { return (y - high(x, z)) * 0.8; }, .along = [](double x) { return x; }});
  return {.parts = {heap}, .low = -0.25 * H - 0.05, .reach = Rect{-X * 0.52, -Z * 0.52, X * 0.52, Z * 0.52}, .unit = X, .bite = 0, .wear = 1, .round = 0, .swell = 0, .solids = solids, .tops = NONE};
}
Draft column(Rng& r, const P3& size, const RockForm& form, int) {
  // six-sided columns, as basalt parts when it cools, broken off at unequal heights that fall away from the tallest
  const double X = size[0], H = size[1], Z = size[2], wide = clamp(X * r.range(0.085, 0.115), 0.34, 0.62);
  const int n = static_cast<int>(ceil(max(X, Z) / wide)) + 2;
  const double seed = floor(r() * 1000), way = r() * TAU, off = r.range(0.1, 0.42), fall = r.range(0.75, 1.4), step = H * r.range(0.05, 0.08);
  const V2 peak{cos(way) * X * off, sin(way) * Z * off};
  List<V2> at;
  for (int j = -n; j <= n; j++) for (int i = -n; i <= n; i++) at.push_back({(i + 0.5 * (j & 1)) * wide + 0.16 * wide * lump(i * 0.77 + seed, j * 0.77, 0.5), j * wide * 0.866 + 0.16 * wide * lump(i * 0.77, j * 0.77 + seed, 7.5)});
  const auto inEdge = [&](const V2& p) { return len2(p[0] / (X / 2 - wide * 0.45), p[1] / (Z / 2 - wide * 0.45)) + 0.13 * lump(p[0] / X * 5 + seed, p[1] / X * 5, 3); };
  struct Piece { Planes planes; double h; };
  List<Piece> pieces;
  for (const V2& p : at) if (inEdge(p) < 1) {
    const int k = static_cast<int>(pieces.size());
    Planes planes;
    for (const V2& q : at) if (&q != &p && abs(q[0] - p[0]) < wide * 1.7 && abs(q[1] - p[1]) < wide * 1.7) planes.push_back(plane({q[0] - p[0], 0, q[1] - p[1]}, (q[0] * q[0] + q[1] * q[1] - p[0] * p[0] - p[1] * p[1]) / 2 - 0.022 * wide * sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]))));
    const double far = len2((p[0] - peak[0]) / X, (p[1] - peak[1]) / Z), h = max(step, env::round((H * (1 - fall * far - (inEdge(p) > 0.75 ? 0.12 : 0)) + H * 0.12 * lump(k * 1.7, seed, 3)) / step) * step + step * 0.3 * lump(k * 3.1, 2, seed));
    pieces.push_back(Piece{std::move(planes), h});
  }
  sort(pieces, [](const Piece& a, const Piece& b) { return b.h - a.h; });
  // (few break off level: all but the five that are to be stood on lean a little)
  List<Part> parts;
  for (const Piece& p : pieces) {
    if (parts.size() < 5) parts.push_back(cutPart(p.planes, p.h, wide / 2));
    else {
      const V2 m = middle(sectionAt(p.planes, 0));
      parts.push_back(cutPart(together({p.planes, roof({r() * TAU, r.range(0, 0.14), {m[0], p.h, m[1]}})}), INF, wide / 2));
    }
  }
  parts = fitted(parts, size);
  const List<double> high = map(pieces, [&](const Piece& p) { return (p.h * parts[0].top) / pieces[0].h; });
  const List<Ring> outlines = map(parts, [](const Part& p) { return sectionAt(planesOf(p), 0); });
  // (what stops a body is rings of like height: a shape for each column would be too many)
  List<Solid> solids;
  const List<Rock::Top> tops = map(slice(parts, 0, 5), [&](const Part& p) { return Rock::Top{sectionAt(moved(planesOf(p), -wide * 0.12), 0), p.top}; });
  const double low = -H * form.sunk;
  const auto over = [&](double t) {
    Ring all;
    for (std::size_t i = 0; i < outlines.size(); i++) if (high[i] >= H * t) append(all, outlines[i]);
    return hullOf(all);
  };
  double from = 0;
  const int rows = static_cast<int>(ceil(H / 0.55));
  for (int i = 1; i <= rows; i++) {
    const double t = double(i) / rows;
    const Ring ring = over(t - 0.5 / rows);
    if (ring.size() > 2) solids.push_back(prism(ring, H * t, H * t - from)), from = H * t;
  }
  for (const Rock::Top& t : tops) solids.push_back(prism(t.outline, t.y, min(t.y, H * 0.3)));
  List<Planes> far;
  for (const double t : {0.35, 0.66, 0.95}) far.push_back(together({walled(over(t)), floorAt(low), lidAt(H * min(1, t + 0.05))}));
  return {.parts = parts, .low = low, .unit = wide, .bite = 0, .wear = 0.1, .round = 0, .swell = 0, .solids = solids, .tops = tops, .pieces = map(parts, [&](const Part& p) { return shut(p, low); }), .fewer = {bundled(outlines, high, 3, wide * 1.4, low), far}};
}
Draft crystal(Rng& r, const P3& size, const RockForm& form, int) {
  // six-sided prisms from one root, each ended by six slants that do not quite meet
  const auto [X, H, Z] = size;
  const int n = r.int_(6, 10);
  const double a0 = r() * TAU, low = -H * form.sunk;
  List<Part> list;
  for (int i = 0; i < n; i++) {
    const double a = a0 + i * 2.4, splay = i ? r.range(0.25, 0.85) * min(1, 0.45 + i * 0.1) : r.range(0, 0.12), long_ = H * (i ? r.range(0.35, 0.8) * (1 - 0.04 * i) : 1), wide = H * (i ? r.range(0.06, 0.11) : r.range(0.11, 0.15));
    const P3 d{sin(splay) * cos(a), cos(splay), sin(splay) * sin(a)}, foot{cos(a) * X * 0.06 * (i ? 1 : 0), low * 0.6, sin(a) * Z * 0.06 * (i ? 1 : 0)};
    const P3 e{cos(splay) * cos(a), -sin(splay), cos(splay) * sin(a)}, g{-sin(a), 0, cos(a)};
    const double spin = r() * TAU;
    Planes planes{through({{-d[0], -d[1], -d[2]}, foot})};
    const P3 end{foot[0] + d[0] * (long_ - foot[1]), foot[1] + d[1] * (long_ - foot[1]), foot[2] + d[2] * (long_ - foot[1])};
    for (int k = 0; k < 6; k++) {
      const double b = spin + (k / 6.0) * TAU, c = cos(b), s = sin(b), w = wide * r.range(0.86, 1.08), slant = r.range(0.75, 0.95);
      const P3 o{e[0] * c + g[0] * s, e[1] * c + g[1] * s, e[2] * c + g[2] * s};
      add(planes, {through({o, {foot[0] + o[0] * w, foot[1] + o[1] * w, foot[2] + o[2] * w}}), through({{o[0] * slant + d[0], o[1] * slant + d[1], o[2] * slant + d[2]}, {end[0] - d[0] * wide * r.range(0, 0.35), end[1] - d[1] * wide * r.range(0, 0.35), end[2] - d[2] * wide * r.range(0, 0.35)}})});
    }
    list.push_back(cutPart(planes, INF, H * 0.08));
  }
  const List<Part> parts = fitted(list, size);
  return {.parts = parts, .low = low, .unit = H, .bite = 0, .wear = 0, .round = 0, .swell = 0, .solids = solidsOf(slice(parts, 0, 5), stepOf(H)), .tops = NONE, .pieces = map(parts, planesOf)};
}
Draft iceshard(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  const int n = r.int_(2, 4);
  const double a0 = r() * TAU, low = -H * form.sunk;
  List<Part> list;
  for (int i = 0; i < n; i++) {
    const double a = a0 + (i * TAU) / n + (r() - 0.5), far = i ? 0.24 : 0.04;
    const V2 at{cos(a) * far * X, sin(a) * far * Z};
    const double h = H * (i ? r.range(0.35, 0.75) : 1), w = r.range(0.16, 0.26);
    list.push_back(cutPart(together({round({r, r.int_(4, 5), at, X * w * (i ? 1 : 1.2), Z * w, [&] { return r.range(0.1, 0.4); }, 0.2}), roof({a, r.range(0.6, 1), {at[0], h * 0.9, at[1]}}), roof({a + r.range(2, 4), r.range(0.8, 1.2), {at[0], h * 0.95, at[1]}}), floorAt(low)}), INF, X * 0.2));
  }
  const List<Part> parts = fitted(list, size);
  List<Planes> pieces = map(parts, planesOf);
  sort(pieces, [](const Planes& a, const Planes& b) { return volumeOf(b) - volumeOf(a); });
  return {.parts = parts, .low = low, .unit = X, .bite = 0, .wear = 0, .round = 0, .swell = 0, .solids = solidsOf(parts, 0.3), .tops = NONE, .pieces = pieces, .fewer = {std::nullopt, slice(pieces, 0, 3)}};
}
Draft rubble(Rng& r, const P3& size, const RockForm& form, int) {
  const auto [X, H, Z] = size;
  // the greatest under the rest, and each a little into those it lies on
  const int n = r.int_(11, 16);
  List<Planes> list;
  for (int i = 0; i < n; i++) {
    const double a = i * 2.4 + r() * 0.7, far = i < 3 ? 0.13 + 0.1 * i : sqrt((i - 2.0) / (n - 2)) * r.range(0.62, 0.86);
    const V2 at{(cos(a) * far * X) / 2, (sin(a) * far * Z) / 2};
    const double w = min(X, Z) * (i < 3 ? r.range(0.17, 0.21) : r.range(0.075, 0.15)), h = max(w * 0.3, H * (i < 3 ? 0.62 : 0.85 * (1 - far)) * r.range(0.8, 1));
    const P3 sq{r.range(0.85, 1.25), r.range(0.6, 0.85), r.range(0.8, 1.15)};
    const int count = r.int_(8, 11);
    list.push_back(map(ways(r, count, 0.6), [&](const P3& k) { return plane(k, sqrt(k[0] * k[0] * sq[0] * sq[0] + k[1] * k[1] * sq[1] * sq[1] + k[2] * k[2] * sq[2] * sq[2]) * w * r.range(0.72, 1) + k[0] * at[0] + k[1] * (h - w * 0.25) + k[2] * at[1]); }));
  }
  return heap(list, size, form, 0.3);
}
Draft shingle(Rng& r, const P3& size, const RockForm& form, int) {
  const double X = size[0], H = size[1], Z = size[2];
  const int n = r.int_(26, 34);
  List<Planes> list, plain;
  for (int i = 0; i < n; i++) {
    const double far = sqrt((i + 0.5) / n) * 0.9, a = i * 2.399963 + r() * 0.5, w = min(X, Z) * r.range(0.055, 0.105) * (1.15 - far * 0.3);
    const V2 at{(cos(a) * far * X) / 2, (sin(a) * far * Z) / 2};
    const double turn = r() * TAU, long_ = r.range(1.05, 1.5), flat = H * r.range(0.3, 0.42), y = H * r.range(0.12, 0.5) * (1 - 0.5 * far * far), c = cos(turn), s = sin(turn), lx = (r() - 0.5) * 0.4, lz = (r() - 0.5) * 0.4;
    const auto pebble = [&](int count, double loose) {
      return map(ways(r, count, loose), [&](const P3& k) {
        const double u = k[0] * c + k[2] * s, v = -k[0] * s + k[2] * c, q = k[1] + lx * k[0] + lz * k[2];
        return plane(k, sqrt(u * u * w * w * long_ * long_ + q * q * flat * flat + v * v * w * w) * r.range(0.93, 1.02) + k[0] * at[0] + k[1] * y + k[2] * at[1]);
      });
    };
    list.push_back(pebble(13, 0.25));
    if (i % 2) plain.push_back(pebble(8, 0.1));
  }
  const Planes mound = map(ways(r, 12, 0.1), [&](const P3& k) { return plane(k, sqrt(k[0] * k[0] * X * X * 0.25 + k[1] * k[1] * H * H * 0.5 + k[2] * k[2] * Z * Z * 0.25)); });
  Draft d = heap(list, size, form, 1);
  d.fewer[0] = plain, d.fewer[1] = List<Planes>{mound};
  return d;
}
Draft drystone(Rng& r, const P3& size, const RockForm& form, int) {
  // courses of stones, each as deep as the wall, which draws in as it goes up; along its top a row of them on edge; and what is packed behind the joints
  const double X = size[0], H = size[1], Z = size[2], low = -H * form.sunk, draws = (0.26 * Z) / H;
  const auto off = [&](double by) { return (r() - 0.5) * by; };
  // a stone in its place, no side of it quite true, `into` the wall from its face, and a corner of it off
  const auto stone = [&](double x0, double x1, double y0, double y1, double into, double by) {
    const double x = (x0 + x1) / 2, y = (y0 + y1) / 2, deep = Z / 2 - (draws / 2) * y - into;
    const auto side = [&](double s) { return through({{off(by), draws / 2 + off(by), s}, {x, y, s * (deep - r() * by * 0.2)}}); };
    const double a = r.chance(0.5) ? 1 : -1, b = r.chance(0.5) ? 1 : -1;
    Planes all = together({through({{1, off(by), off(by)}, {x1, y, 0}}), through({{-1, off(by), off(by)}, {x0, y, 0}}), through({{off(by), 1, off(by)}, {x, y1, 0}}), through({{off(by), -1, off(by)}, {x, y0, 0}}), side(1), side(-1)});
    if (by != 0) all.push_back(through({{a, off(1.2), b}, {a > 0 ? x1 - (x1 - x0) * 0.12 : x0 + (x1 - x0) * 0.12, y, b * (deep - 0.02)}}));
    return all;
  };
  const auto laid = [&](int rows, double long_, double edge, double gap) {
    List<Planes> list;
    double y = low;
    const auto row = [&](double n, double from, Call<double()> top) {
      double x = 0;
      for (double k = from; x < 1; k++) {
        const double to = k + 1 < n - 0.3 ? (k + 1 + off(0.6)) / n : 1, high = top() - gap;
        list.push_back(stone((x - 0.5) * X + gap, (to - 0.5) * X - gap, y + gap, high, 0, 0.2)), x = to;
      }
    };
    for (int i = 1; i <= rows; i++) {
      const double to = H * 0.8 * ((i + (i < rows ? off(0.4) : 0)) / rows);
      row(env::round(X / (long_ * (1.25 - (0.45 * i) / rows))), i & 1 ? 0 : -0.5, [&] { return to; }), y = to;
    }
    row(env::round(X / edge), 0, [&] { return H * (1 - 0.08 * r()); });
    list.push_back(stone(0.05 - X / 2, X / 2 - 0.05, low, H * 0.86, 0.07, 0));
    return list;
  };
  const List<Part> parts = fitted(map(laid(4, 0.36, 0.17, 0.006), [&](const Planes& p) { return cutPart(p, INF, Z / 2); }), size);
  const List<Planes> fewer = laid(2, 0.7, 0.36, -0.02), one{stone(-X / 2, X / 2, low, H, 0, 0)};
  const Ring top{{-X * 0.48, -Z * 0.3}, {X * 0.48, -Z * 0.3}, {X * 0.48, Z * 0.3}, {-X * 0.48, Z * 0.3}};
  return {.parts = parts, .low = low, .unit = X, .wear = 0, .loose = true, .solids = {BoxSolid{.at = {0, 0, 0}, .size = {X, H, Z * 0.9}, .yaw = 0}}, .tops = List<Rock::Top>{Rock::Top{top, H}}, .pieces = map(parts, planesOf), .fewer = {fewer, one}};
}
const Named<Make>& FORMS() {
  static const Named<Make> all{{"boulder", boulder}, {"cobble", cobble}, {"slab", slab}, {"crag", crag}, {"outcrop", outcrop}, {"tor", tor}, {"spire", spire}, {"stack", stack}, {"serac", serac}, {"iceblock", iceblock}, {"iceberg", iceberg}, {"floe", floe}, {"coralrock", coralrock}, {"shard", shard}, {"hoodoo", hoodoo}, {"arch", arch}, {"drift", drift}, {"column", column}, {"crystal", crystal}, {"iceshard", iceshard}, {"rubble", rubble}, {"shingle", shingle}, {"drystone", drystone}};
  return all;
}

struct More { Opt<Str> of{}; Opt<bool> floats{}; };
RockForm f(Str id, Str label, Str says, Str layer, const std::array<V2, 3>& size, double sunk, const More& more = {}) { return {.id = id, .label = label, .says = says, .layer = layer, .size = size, .sunk = sunk, .of = more.of, .floats = more.floats, .like = {}}; }
std::deque<RockForm>& known() {
  static std::deque<RockForm> all{
      f("boulder", "Boulder", "A block worn round, a few of its faces still flat", "rocks", {{{1.2, 3.2}, {0.8, 2.2}, {1.1, 2.8}}}, 0.25),
      f("slab", "Slab", "A tilted plate, one end propped up", "rocks", {{{2, 4.5}, {0.7, 1.5}, {1.6, 3.2}}}, 0.35),
      f("crag", "Crag", "Broken rock: blocks between joints, stepping down from the tallest", "rocks", {{{4, 9}, {3, 8}, {3.5, 7}}}, 0.12),
      f("outcrop", "Outcrop", "Beds of rock that come out of the ground, a broken face on one side", "rocks", {{{5, 12}, {0.9, 2.8}, {4, 9}}}, 0.4),
      f("tor", "Tor", "Great worn blocks piled one on another", "rocks", {{{4, 9}, {4, 10}, {3.2, 6}}}, 0.06),
      f("hoodoo", "Hoodoo", "A neck of soft rock under a lid of hard", "rocks", {{{2.6, 6.5}, {5, 18}, {2.5, 6}}}, 0.08),
      f("spire", "Spire", "A bundle of pinnacles", "rocks", {{{7, 14}, {15, 40}, {6.5, 13}}}, 0.06),
      f("arch", "Arch", "A wall of rock worn through: one walks under it", "rocks", {{{11, 30}, {8, 21}, {3.4, 7.5}}}, 0.1),
      f("stack", "Sea stack", "A tower the sea has cut off from its cliff", "rocks", {{{9, 24}, {15, 45}, {8, 20}}}, 0.1),
      f("column", "Basalt columns", "Six-sided columns broken off at unequal heights", "rocks", {{{2.8, 6.5}, {1.5, 6}, {2.6, 5.5}}}, 0.1),
      f("crystal", "Crystals", "Six-sided prisms from one root", "rocks", {{{1.2, 4.5}, {1.4, 5.5}, {1.2, 4.2}}}, 0.15, {.of = "crystal"}),
      f("serac", "Serac", "Leaning fins of ice between crevasses", "rocks", {{{4, 11}, {4, 14}, {3.5, 8}}}, 0.1, {.of = "glacier"}),
      f("iceblock", "Block of ice", "A fallen block, its edges melted a little", "rocks", {{{1.2, 3.4}, {0.9, 2.4}, {1.1, 3}}}, 0.15, {.of = "glacier"}),
      f("iceberg", "Iceberg", "A table or a peak of ice, seven parts in eight of it under water", "rocks", {{{22, 85}, {9, 28}, {18, 65}}}, 4, {.of = "glacier", .floats = true}),
      f("floe", "Floe", "A plate of sea ice", "rocks", {{{4, 14}, {0.18, 0.5}, {3.5, 11}}}, 6, {.of = "ice", .floats = true}),
      f("drift", "Snow drift", "What the wind let fall: a long back, a sharp crest", "rocks", {{{3, 9}, {0.5, 1.7}, {4, 12}}}, 0.12, {.of = "snow"}),
      f("coralrock", "Coral rock", "An old reef the sea has let go of: pitted, gnawed in at its foot", "rocks", {{{1.8, 6}, {1, 3}, {1.6, 5}}}, 0.15, {.of = "reef"}),
      f("cobble", "Stone", "A loose stone, worn smooth", "stones", {{{0.18, 0.5}, {0.1, 0.32}, {0.16, 0.42}}}, 0.25),
      f("shard", "Shard", "A splinter with sharp edges", "stones", {{{0.22, 0.75}, {0.08, 0.3}, {0.16, 0.5}}}, 0.2),
      f("rubble", "Rubble", "A small heap of broken stone", "stones", {{{0.9, 2.2}, {0.28, 0.7}, {0.8, 2}}}, 0.15),
      f("shingle", "Shingle", "A patch of flat pebbles", "stones", {{{0.8, 1.7}, {0.06, 0.11}, {0.7, 1.5}}}, 0.4),
      f("drystone", "Dry-stone wall", "A length of the wall round a field, laid without mortar, stones on edge along its top", "stones", {{{1.36, 1.44}, {0.93, 0.98}, {0.62, 0.7}}}, 0.4),
      f("iceshard", "Splinters of ice", "Broken ice that stands on end", "stones", {{{0.4, 1.3}, {0.25, 0.95}, {0.35, 1.1}}}, 0.15, {.of = "ice"}),
  };
  return all;
}
/** The size of a variant: small and great ones by turns, each a little out of proportion in a way of its own. */
P3 sizeOf(const RockForm& form, int variant) {
  Rng r = stream(hash(variant, form.id), "size");
  const double t = variant * 0.6180339887 + 0.37, big = t - floor(t);
  P3 out;
  for (int k = 0; k < 3; k++) out[k] = lerp(form.size[k][0], form.size[k][1], clamp(0.68 * big + 0.32 * r()));
  return out;
}
}  // namespace

double insetOf(const Part& p, double inset) { return min(inset, p.thick * 0.6); }
const std::deque<RockForm>& ROCKS() { return known(); }
void addForm(const RockForm& f) { known().push_back(f); }
const RockForm& rockForm(std::string_view id) {
  if (const RockForm* it = find(ROCKS(), [&](const RockForm& x) { return x.id == id; })) return *it;
  throw Refused("no form of rock \"" + Str(id) + "\"");
}
const Bones& bonesOf(const Str& id, int variant) {
  static Once<std::pair<Str, int>, Bones> kept;
  return kept.of({id, variant}, [&] {
    const RockForm& form = rockForm(id);
    const P3 size = sizeOf(form, variant);
    const double X = size[0], H = size[1], Z = size[2];
    const Make* own = FORMS().find(form.like ? *form.like : id);
    Rng r = stream(hash(variant, id), "bones");
    Draft d = (own ? *own : boulder)(r, size, form, variant);
    Bones b;
    b.size = orElse(d.size, size), b.parts = std::move(d.parts), b.low = orElse(d.low, -H * form.sunk), b.reach = orElse(d.reach, Rect{-X * 0.56, -Z * 0.56, X * 0.56, Z * 0.56});
    b.unit = orElse(d.unit, X), b.bite = d.bite, b.turn = d.turn, b.melt = d.melt, b.wear = d.wear, b.round = d.round, b.open = d.open, b.loose = d.loose, b.swell = d.swell;
    b.solids = std::move(d.solids), b.tops = d.tops ? *d.tops : topsOf(b.parts, d.inset, d.least), b.inset = d.inset, b.least = d.least, b.pieces = std::move(d.pieces), b.fewer = std::move(d.fewer);
    for (Part& p : b.parts) if (p.box == NOWHERE) p.box = boxed(p, b.low);
    return b;
  });
}

}  // namespace env::rocks
