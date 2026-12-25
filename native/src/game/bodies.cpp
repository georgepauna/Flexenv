#include "bodies.h"
#include "../clip.h"
#include "../flora/index.h"
#include "../land/sample.h"
#include "../rocks/cut.h"
#include "../rocks/index.h"
#include "../scatter/held.h"
#include "../scatter/index.h"
#include "../scatter/lie.h"
#include "../scatter/works.h"
#include "squares.h"

namespace env::game {
using scatter::LaidPtr, scatter::otherThan;

namespace {
/** How far under its edge the face of a pit ends: whoever comes up a stair out of it has the edge within reach two treads before the top, a little more than a step over them. */
constexpr double LIP = 0.1;

// ---- things ----
/** Rise over a leaned solid that is still told as one step. */
constexpr double TREAD = 0.3;
bool isRock(const Str& kind) {
  static Once<Str, bool> forms;
  return forms.of(kind, [&] { return some(rocks::ROCKS(), [&](const RockForm& f) { return f.id == kind; }); });
}
const List<Solid>& solidsOf(const Str& kind, int variant) { return isRock(kind) ? rocks::rockOf(kind, variant).solids : flora::plantOf(kind, variant).solids; }
Doubles flat(const Ring& r) {
  Doubles out;
  out.reserve(r.size() * 2);
  for (const V2& p : r) out.push_back(p[0]), out.push_back(p[1]);
  return out;
}
struct Tag { Str role, of; };
Body bodyOf(Solid solid, const Tag& tag, const Str& kind, bool bears, double foot, double top, const V2& at, const V2& slope, const Rect& box, Opt<List<double>> tops = {}) {
  Body b{.solid = {.solid = std::move(solid), .role = tag.role, .of = tag.of, .tops = std::move(tops)}, .kind = kind, .box = box, .foot = foot, .top = top, .x = at[0], .z = at[1], .gx = slope[0], .gz = slope[1], .bears = bears};
  if (const auto* p = b.solid.solid.as<PrismSolid>()) b.ring = flat(p->outline[0][0]);
  else if (const auto* q = b.solid.solid.as<BoxSolid>()) {
    b.s = sin(q->yaw), b.c = cos(q->yaw), b.ring.resize(8);
    for (int i = 0; i < 4; i++) {
      const double u = (i == 0 || i == 3 ? -0.5 : 0.5) * q->size[0], v = (i < 2 ? -0.5 : 0.5) * q->size[2];
      b.ring[i * 2] = b.x + u * b.c + v * b.s, b.ring[i * 2 + 1] = b.z - u * b.s + v * b.c;
    }
  }
  return b;
}
void put(List<BodyPtr>& out, Body b) { out.push_back(std::make_shared<const Body>(std::move(b))); }
/** How high the top and the foot of a solid are in its own frame. */
double topIn(const Solid& q) {
  if (const auto* p = q.as<PrismSolid>()) return p->y;
  if (const auto* b = q.as<BoxSolid>()) return b->at[1] + b->size[1];
  const auto* c = q.as<CylinderSolid>();
  return c->at[1] + c->height;
}
double footIn(const Solid& q) {
  if (const auto* p = q.as<PrismSolid>()) return p->y - p->thick;
  if (const auto* b = q.as<BoxSolid>()) return b->at[1];
  return q.as<CylinderSolid>()->at[1];
}
/** The solids of one thing where it stands. Each is told upright: a trunk where it is at the height of a chest, a broad thing on a slope in strips across it, each at the height it has in its middle. */
void standing(const Strewn& s, int i, List<BodyPtr>& out) {
  const Str& kind = s.kinds[s.kind[i]];
  const List<Solid>& solids = solidsOf(kind, s.variant[i]);
  if (solids.empty()) return;
  const bool rock = isRock(kind), loose = s.layer == "stones", hedge = kind == "hedgebush";
  const uint32_t n = s.number[i];
  const bool edge = hedge || (loose && n >= EDGES && n < PUT);
  const double k = s.scale[i], lx = s.lean[i * 2], lz = s.lean[i * 2 + 1], lean = len(lx, lz);
  const Pose pose = poseOf(s, i);
  const bool floats = rock && some(rocks::ROCKS(), [&](const RockForm& f) { return f.id == kind && f.floats.value_or(false); });
  // (what lies about and is no higher than a step is stepped over, but a wall of such stones is a wall)
  if (loose && !edge && every(solids, [&](const Solid& q) { return topIn(q) * k < STEP; })) return;
  const Opt<Str> stone = s.stones ? Opt<Str>((*s.stones)[(*s.stone)[i]]) : Opt<Str>();
  const auto add = [&](Body b) { b.stone = stone, put(out, std::move(b)); };
  Tag tag{"", idOf(s, i)};
  for (const Solid& q : solids) {
    const double y1 = topIn(q), y0 = footIn(q);
    const bool over = y0 * k > 1.6, bears = rock || (s.layer == "under" && !hedge);
    tag.role = edge ? "rail" : s.layer == "trees" ? "post" : over ? "floor" : "prop";
    const auto* post = q.as<CylinderSolid>();
    const auto* box = q.as<BoxSolid>();
    // (on a slope the ground falls away under the lower side of it)
    const double sunk = floats || y0 > 0.02 ? 0 : 0.2 + (post ? post->radius : box ? min(box->size[0], box->size[2]) : 0.6) * k * 0.4;
    if (post) {
      const P3 mid = pose(post->at[0], min(y0 + post->height / 2, y0 + 1.2 / k), post->at[2]);
      const double x = mid[0], z = mid[2], foot = pose(post->at[0], y0, post->at[2])[1] - sunk, top = pose(post->at[0], y1, post->at[2])[1], r = post->radius * k;
      add(bodyOf(CylinderSolid{.at = {x, foot, z}, .radius = r, .height = top - foot}, tag, kind, bears, foot, top, {x, z}, {0, 0}, {x - r, z - r, x + r, z + r}));
      continue;
    }
    Ring own;
    if (box) {
      const double hx = box->size[0] / 2, hz = box->size[2] / 2, c = cos(box->yaw), n2 = sin(box->yaw);
      for (const V2& p : Ring{{-hx, -hz}, {hx, -hz}, {hx, hz}, {-hx, hz}}) own.push_back({box->at[0] + p[0] * c + p[1] * n2, box->at[2] - p[0] * n2 + p[1] * c});
    } else own = q.as<PrismSolid>()->outline[0][0];
    const double mid = (y0 + y1) / 2;
    const Ring ring = map(own, [&](const V2& p) { const P3 to = pose(p[0], mid, p[1]); return V2{to[0], to[2]}; });
    double mx = 0, mz = 0;
    for (const V2& p : own) mx += p[0] / double(own.size()), mz += p[1] / double(own.size());
    const P3 t = pose(mx, y1, mz), b = pose(mx, y0, mz);
    const auto topAt = [&](double x, double z) { return t[1] - lx * (x - t[0]) - lz * (z - t[2]); };
    const auto footAt = [&](double x, double z) { return b[1] - lx * (x - b[0]) - lz * (z - b[2]); };
    const auto topsOf = [&](const Ring& r) { return map(r, [&](const V2& p) { return topAt(p[0], p[1]); }); };
    double lo = 0, hi = 0;
    if (lean > 1e-3) {
      lo = INF, hi = -INF;
      for (const V2& p : ring) lo = min(lo, p[0] * lx + p[1] * lz), hi = max(hi, p[0] * lx + p[1] * lz);
    }
    const int strips = static_cast<int>(clamp(ceil((hi - lo) / TREAD), 1, 8));
    if (strips == 1) {
      double sx = 0, sz = 0;
      for (const V2& p : ring) sx += p[0], sz += p[1];
      const V2 p{sx / double(ring.size()), sz / double(ring.size())};
      const double top = topAt(p[0], p[1]), foot = footAt(p[0], p[1]) - sunk - (hi - lo) / 2;
      if (box && lean < 0.01) add(bodyOf(BoxSolid{.at = {p[0], foot, p[1]}, .size = {box->size[0] * k, top - foot, box->size[2] * k}, .yaw = box->yaw + s.turn[i]}, tag, kind, bears, foot, top, p, {-lx, -lz}, boxOf(ring)));
      else add(bodyOf(PrismSolid{.outline = {{ring}}, .y = top, .thick = top - foot}, tag, kind, bears, foot, top, p, {-lx, -lz}, boxOf(ring), lean > 1e-3 ? Opt<List<double>>(topsOf(ring)) : Opt<List<double>>()));
      continue;
    }
    for (int e = 0; e < strips; e++) {
      const double from = lo + ((hi - lo) * e) / strips, to = lo + ((hi - lo) * (e + 1)) / strips;
      const Ring part = rocks::clipped(rocks::clipped(ring, lx, lz, to), -lx, -lz, -from);
      if (part.size() < 3) continue;
      const double m = (from + to) / 2 / (lean * lean);
      const V2 p{lx * m, lz * m};
      const double top = topAt(p[0], p[1]), foot = footAt(p[0], p[1]) - sunk - (to - from) / 2;
      add(bodyOf(PrismSolid{.outline = {{part}}, .y = top, .thick = top - foot}, tag, kind, bears, foot, top, p, {-lx, -lz}, boxOf(part), topsOf(part)));
    }
  }
}

// ---- works ----
constexpr Rect EVERYWHERE{-INF, -INF, INF, INF};
/** How thick a face of a work is told, metres: into what it holds. */
constexpr double FACE = 0.3;
void face(const Str& of, double x, double z, double long_, double foot, double top, double yaw, List<BodyPtr>& out) {
  const double r = len(long_, FACE) / 2;
  put(out, bodyOf(BoxSolid{.at = {x, foot, z}, .size = {long_, top - foot, FACE}, .yaw = yaw}, {"wall", of}, "", false, foot, top, {x, z}, {0, 0}, {x - r, z - r, x + r, z + r}));
}
/** Boxes along a wall, longer than its points are apart wherever it runs straight and level. */
void faces(const land::Wall& w, List<BodyPtr>& out) {
  const int last = static_cast<int>(w.line.size()) - 1, side = w.holds == "work" ? 1 : -1;
  for (int i = 0; i < last;) {
    const double ax = w.line[i][0], az = w.line[i][1], dx = w.line[i + 1][0] - ax, dz = w.line[i + 1][1] - az, l = either(len(dx, dz), 1), ux = dx / l, uz = dz / l;
    int j = i + 1;
    double top = min(w.top[i], w.top[j]), foot = min(w.foot[i], w.foot[j]);
    while (j < last) {
      const double ex = w.line[j + 1][0] - w.line[j][0], ez = w.line[j + 1][1] - w.line[j][1];
      if (abs(ux * ez - uz * ex) > 1e-3 * len(ex, ez) || ux * ex + uz * ez < 0 || abs(w.top[j + 1] - top) > 0.12) break;
      j++, top = min(top, w.top[j]), foot = min(foot, w.foot[j]);
    }
    const double bx = w.line[j][0], bz = w.line[j][1], long_ = len(bx - ax, bz - az);
    // (the work lies to the left of the line; the box stands in whatever is higher, its face on the line)
    const double x = (ax + bx) / 2 + uz * side * (FACE / 2), z = (az + bz) / 2 - ux * side * (FACE / 2);
    if (top - foot > 0.05) face(w.of, x, z, long_, foot - 0.3, top, atan2(-uz, ux), out);
    i = j;
  }
}
/** An outline without its holes, in pieces that go in nowhere, since few engines take any other: cut across at every corner, along its longest side. */
List<Ring> pieces(const MPoly& m) {
  List<Ring> rings, out;
  for (const Poly& p : m) append(rings, p);
  double most = 0, c = 1, n = 0;
  for (const Ring& r : rings) for (std::size_t i = 0; i < r.size(); i++) {
    const V2 &a = r[i], &b = r[(i + 1) % r.size()];
    const double l = len(b[0] - a[0], b[1] - a[1]);
    if (l > most) most = l, c = (b[0] - a[0]) / l, n = (b[1] - a[1]) / l;
  }
  const List<Ring> own = map(rings, [&](const Ring& r) { return map(r, [&](const V2& p) { return V2{p[0] * c + p[1] * n, p[1] * c - p[0] * n}; }); });
  std::set<double> levels;
  for (const Ring& r : own) for (const V2& p : r) levels.insert(round(p[1] * 1e4) / 1e4 + 0.0);
  const List<double> cuts(levels.begin(), levels.end());
  for (std::size_t q = 0; q + 1 < cuts.size(); q++) {
    const double v0 = cuts[q], v1 = cuts[q + 1], mid = (v0 + v1) / 2;
    if (v1 - v0 < 1e-3) continue;
    List<P3> over;
    for (const Ring& r : own) for (std::size_t i = 0; i < r.size(); i++) {
      const double au = r[i][0], av = r[i][1], bu = r[(i + 1) % r.size()][0], bv = r[(i + 1) % r.size()][1];
      if ((av > mid) == (bv > mid)) continue;
      const auto at = [&](double v) { return au + ((bu - au) * clamp((v - av) / (bv - av))); };
      over.push_back({at(mid), at(v0), at(v1)});
    }
    sort(over, [](const P3& a, const P3& b) { return a[0] - b[0]; });
    for (std::size_t i = 0; i + 1 < over.size(); i += 2) {
      const double a = over[i][1], d = over[i][2], b = over[i + 1][1], e = over[i + 1][2];
      if (!(b - a + e - d > 2e-3)) continue;
      const Ring l{{a, v0}, {b, v0}, {e, v1}, {d, v1}};
      Ring piece;
      for (int k = 0; k < 4; k++) if (abs(l[k][0] - l[(k + 1) % 4][0]) > 1e-4 || k % 2 == 1) piece.push_back({l[k][0] * c - l[k][1] * n, l[k][0] * n + l[k][1] * c});
      out.push_back(std::move(piece));
    }
  }
  return out;
}
/** The solids of each work of the land asked about last, of those that differ in works alone. */
struct Lasts { LaidList laid; std::unordered_map<Str, List<BodyPtr>> by; };
/** Everything that stops a body or bears one of what was built: faces, and a floor for each place a heightfield has an upright step or a hole. */
List<BodyPtr> built(const Land& land) {
  const Lasts* last = land.height.side().find<Lasts>();
  const Opt<List<LaidPtr>> other = last ? otherThan(last->laid, land.laid) : Opt<List<LaidPtr>>();
  Lasts now{land.laid, {}};
  auto& by = now.by;
  List<const Ring*> pits;
  for (const auto& l : land.laid) if (const auto* p = l->work.as<work::Pit>()) pits.push_back(&p->outline);
  // (one more house in a town changes the walls and floors of those it comes near, and to work out all of them would be seen)
  std::unordered_set<Str> named, stays;
  if (other) {
    const List<Rect> near = map(*other, [](const LaidPtr& l) { return grown(l->box, 1); });
    for (const LaidPtr& l : *other) named.insert(l->work.id);
    for (const auto& l : land.laid) if (last->by.count(l->work.id) && !named.count(l->work.id) && !some(near, [&](const Rect& b) { return meets(b, l->box); })) stays.insert(l->work.id);
  }
  const auto anew = [&](const Laid& l) { return !stays.count(l.work.id); };
  std::unordered_map<Str, double> lowest;
  for (const auto& l : land.laid) by[l->work.id] = anew(*l) ? List<BodyPtr>() : last->by.at(l->work.id);
  for (const land::Wall& w : land::wallsOf(land, anew)) {
    faces(w, by.at(w.of));
    double& low = lowest.try_emplace(w.of, INF).first->second;
    low = min(low, minOf(w.foot));
  }
  for (const Brim& e : brims(land, anew)) face(e.of, (e.a[0] + e.b[0]) / 2 + e.out[0] * (FACE / 2), (e.a[1] + e.b[1]) / 2 + e.out[1] * (FACE / 2), len(e.b[0] - e.a[0], e.b[1] - e.a[1]), e.floor - 0.3, max(e.top - LIP, min(e.top, e.floor + STEP + 0.01)), atan2(e.out[0], e.out[1]), by.at(e.of));
  for (const land::Done* d : land::cutsIn(land, EVERYWHERE)) {
    const Work& w = d->laid->work;
    const Ring* outline = floorRing(w);
    if (!outline || stays.count(w.id)) continue;
    const auto foot = lowest.find(w.id);
    const double y = land::floorOf(*d), thick = max(0.3, y - (foot == lowest.end() ? y : foot->second) + 0.3);
    List<MPoly> holes;
    if (!w.as<work::Pit>()) for (const Ring* p : pits) if (meets(boxOf(*p), boxOf(*outline))) holes.push_back({{*p}});
    for (Ring& ring : pieces(holes.empty() ? MPoly{{*outline}} : clip::difference(MPoly{{*outline}}, holes))) {
      const Rect box = boxOf(ring);
      put(by.at(w.id), bodyOf(PrismSolid{.outline = {{std::move(ring)}}, .y = y, .thick = thick}, {"floor", w.id}, "", false, y - thick, y, {(box[0] + box[2]) / 2, (box[1] + box[3]) / 2}, {0, 0}, box));
    }
  }
  List<BodyPtr> out;
  std::unordered_set<Str> gone;
  for (const auto& l : land.laid) if (gone.insert(l->work.id).second) append(out, by.at(l->work.id));
  land.height.side().put(std::move(now));
  return out;
}

// ---- kept, and found ----
constexpr int CELLS = 16000;
struct Index {
  scatter::Plots<Bodies> plots;
  Squares<Bodies> cells;
  Opt<List<BodyPtr>> works;
  double reach = 0;
};
/** The solids of what was strewn in a plot, by layer: what is strewn is the same list on every land that has the same there. */
struct Stood { List<BodyPtr> of; };
struct Reaches {
  std::mutex shut;
  std::unordered_map<Str, double> of;
  Opt<double> find(const Str& kind) { const std::lock_guard in(shut); const auto it = of.find(kind); return it == of.end() ? Opt<double>() : it->second; }
  void put(const Str& kind, double r) { const std::lock_guard in(shut); of[kind] = r; }
};
Reaches& reaches() { static Reaches r; return r; }
/** How far from its foot the solids of a kind go at scale 1. */
double reachOf(const Str& kind) {
  if (const auto had = reaches().find(kind)) return *had;
  double r = 0;
  for (int v = isRock(kind) ? ROCK_VARIANTS : VARIANTS; v--;)
    for (const Solid& q : solidsOf(kind, v)) {
      if (const auto* b = q.as<BoxSolid>()) r = max(r, len(b->at[0], b->at[2]) + len(b->size[0], b->size[2]) / 2);
      else if (const auto* c = q.as<CylinderSolid>()) r = max(r, len(c->at[0], c->at[2]) + c->radius);
      else for (const V2& p : q.as<PrismSolid>()->outline[0][0]) r = max(r, len(p[0], p[1]));
    }
  reaches().put(kind, r);
  return r;
}
Index& indexOf(const Land& land) {
  return land.side.keep<Index>([&] {
    const scatter::Lie& l = scatter::lieOf(land);
    Index x;
    x.reach = 2;
    // (nothing the rules strew is made more than half as large again)
    const auto of = [&](const scatter::Country& c) {
      const Stand& s = c.kind.stand;
      for (const Shares* list : {&s.trees, &s.under, &s.rocks.of, &s.stones.of}) for (const auto& [id, share] : *list) x.reach = max(x.reach, reachOf(id) * 1.5);
    };
    for (const auto& c : l.countries) of(c);
    of(l.sea);
    for (const auto& laid : land.laid) if (const auto* w = laid->work.as<work::Put>()) for (const Thing& t : w->things) x.reach = max(x.reach, reachOf(t.kind) * t.scale.value_or(1) * 1.05);
    return x;
  });
}
}  // namespace

Pose::Pose(const Strewn& s, int i) : X(s.at[i * 3]), Y(s.at[i * 3 + 1]), Z(s.at[i * 3 + 2]), k(s.scale[i]), c(cos(s.turn[i]) * k), n(sin(s.turn[i]) * k) {
  const double lx = s.lean[i * 2], lz = s.lean[i * 2 + 1];
  leans = !(lx == 0 && lz == 0);
  if (!leans) return;
  // (the least turn that takes the upright to the way it leans)
  const double l = len(lx, 1, lz);
  a = lx / l, b = 1 / l, d = lz / l, q = 1 / (1 + b);
}
List<BodyPtr> bodiesFrom(const Solid& solid) {
  List<BodyPtr> out;
  const Tag tag{"prop", ""};
  if (const auto* p = solid.as<PrismSolid>()) {
    for (const Poly& piece : p->outline) {
      Body b = bodyOf(solid, tag, "", false, p->y - p->thick, p->y, piece[0][0], {0, 0}, boxOf(piece[0]));
      b.ring = flat(piece[0]), put(out, std::move(b));
    }
    return out;
  }
  const auto* c = solid.as<CylinderSolid>();
  const auto* q = solid.as<BoxSolid>();
  const P3 at = c ? c->at : q->at;
  const double r = c ? c->radius : len(q->size[0], q->size[2]) / 2;
  put(out, bodyOf(solid, tag, "", false, at[1], at[1] + (c ? c->height : q->size[1]), {at[0], at[2]}, {0, 0}, {at[0] - r, at[2] - r, at[0] + r, at[2] + r}));
  return out;
}
List<Brim> brims(const Land& land, Call<bool(const Laid&)> wanted) {
  List<Brim> all;
  if (!some(land.laid, [](const auto& l) { return l->work.template as<work::Pit>() != nullptr; })) return all;
  for (const land::Done* d : land::cutsIn(land, EVERYWHERE)) {
    const auto* w = d->laid->work.as<work::Pit>();
    if (!w || (wanted && !wanted(*d->laid))) continue;
    const double floor = land::floorOf(*d);
    double area = 0;
    for (std::size_t i = 0; i < w->outline.size(); i++) {
      const V2 &a = w->outline[i], &b = w->outline[(i + 1) % w->outline.size()];
      area += a[0] * b[1] - b[0] * a[1];
    }
    Ring ring = area > 0 ? reversed(w->outline) : w->outline;
    ring.push_back(V2(ring[0]));
    const Ring line = land::evenly(ring, 2);
    for (std::size_t i = 0; i + 1 < line.size(); i++) {
      const double ax = line[i][0], az = line[i][1], bx = line[i + 1][0], bz = line[i + 1][1], l = len(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, ox = -(bz - az) / either(l, 1), oz = (bx - ax) / either(l, 1);
      if (l < 1e-6 || land::openAt(land, mx + ox * 0.2, mz + oz * 0.2)) continue;
      // (at a corner that goes into it the ground beside the end of a length is open itself)
      double top = INF;
      for (const V2& p : {V2{ax, az}, V2{mx, mz}, V2{bx, bz}}) if (!land::openAt(land, p[0] + ox * 0.05, p[1] + oz * 0.05)) top = min(top, land::groundAt(land, p[0] + ox * 0.05, p[1] + oz * 0.05));
      if (top < INF && top - floor > 0.05) all.push_back({.of = d->laid->work.id, .a = line[i], .b = line[i + 1], .out = {ox, oz}, .top = top, .floor = floor});
    }
  }
  return all;
}

bool isMeasured(const Str& kind) { return reaches().find(kind).has_value(); }
double reachIn(const Land& land) { return indexOf(land).reach; }
const List<BodyPtr>& worksIn(const Land& land) {
  static const List<BodyPtr> nothing;
  if (land.laid.empty()) return nothing;
  Index& x = indexOf(land);
  if (!x.works) x.works = built(land);
  return *x.works;
}
bool isTold(const Land& land, int px, int pz) {
  auto& plots = indexOf(land).plots;
  const int64_t k = scatter::plotKey(px, pz);
  return plots.find(k) && (plots.again(k), true);
}
bool worksTold(const Land& land) {
  if (land.laid.empty() || indexOf(land).works) return true;
  const Lasts* last = land.height.side().find<Lasts>();
  const auto other = otherThan(last ? last->laid.list() : List<LaidPtr>(), land.laid);
  return other && other->size() < 4;
}
bool isKnown(const Land& land, int px, int pz) {
  return every(SOLID, [&](const char* layer) { const StrewnPtr s = scatter::strewnIn(land, layer, px, pz); return s && s->side.find<Stood>(); });
}
Bodies bodiesOf(const Land& land, int px, int pz) {
  Index& x = indexOf(land);
  const int64_t k = scatter::plotKey(px, pz);
  if (const Bodies* had = x.plots.find(k)) return *had;
  // (a house laid or a tree felled while a game runs makes a new land, and nobody is to wait until all that stands about him has been worked out again)
  List<BodyPtr> list;
  for (const char* layer : SOLID) {
    const StrewnPtr s = scatter::strew(land, layer, px, pz);
    append(list, s->side.keep<Stood>([&] {
      Stood of;
      for (int i = 0; i < s->count; i++) standing(*s, i, of.of);
      return of;
    }).of);
  }
  const Bodies out = std::make_shared<const List<BodyPtr>>(std::move(list));
  x.plots.put(k, out, PLOTS);
  return out;
}
Bodies bodiesAt(const Land& land, double px, double pz) {
  Index& x = indexOf(land);
  const int i = static_cast<int>(floor(px / CELL)), j = static_cast<int>(floor(pz / CELL));
  const int64_t k = squareKey(i, j);
  if (const Bodies* had = x.cells.find(k)) return *had;
  static const Bodies nothing = std::make_shared<const List<BodyPtr>>();
  const Rect box = grown({double(i * CELL), double(j * CELL), double((i + 1) * CELL), double((j + 1) * CELL)}, CLOSE);
  const double r = x.reach;
  List<BodyPtr> out;
  for (int b = static_cast<int>(floor((box[1] - r) / PLOT)); b <= floor((box[3] + r) / PLOT); b++)
    for (int a = static_cast<int>(floor((box[0] - r) / PLOT)); a <= floor((box[2] + r) / PLOT); a++)
      for (const BodyPtr& q : *bodiesOf(land, a, b)) if (meets(q->box, box)) out.push_back(q);
  for (const BodyPtr& q : worksIn(land)) if (meets(q->box, box)) out.push_back(q);
  return x.cells.put(k, out.empty() ? nothing : std::make_shared<const List<BodyPtr>>(std::move(out)), CELLS);
}
List<BodyPtr> bodiesIn(const Land& land, const Rect& r) {
  const double by = reachIn(land);
  List<BodyPtr> out;
  for (int pz = static_cast<int>(floor((r[1] - by) / PLOT)); pz <= floor((r[3] + by) / PLOT); pz++)
    for (int px = static_cast<int>(floor((r[0] - by) / PLOT)); px <= floor((r[2] + by) / PLOT); px++)
      for (const BodyPtr& b : *bodiesOf(land, px, pz)) if (meets(b->box, r)) out.push_back(b);
  for (const BodyPtr& b : worksIn(land)) if (meets(b->box, r)) out.push_back(b);
  return out;
}

// ---- one of them ----
namespace {
bool insideFlat(const Doubles& r, double x, double z) {
  bool c = false;
  const int n = static_cast<int>(r.size());
  for (int i = 0, j = n - 2; i < n; j = i, i += 2) if ((r[i + 1] > z) != (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  return c;
}
}  // namespace
bool over(const Body& b, double x, double z) {
  if (x < b.box[0] || x > b.box[2] || z < b.box[1] || z > b.box[3]) return false;
  const double dx = x - b.x, dz = z - b.z;
  if (const auto* q = b.solid.solid.as<CylinderSolid>()) return dx * dx + dz * dz <= q->radius * q->radius;
  if (const auto* q = b.solid.solid.as<BoxSolid>()) return abs(dx * b.c - dz * b.s) <= q->size[0] / 2 && abs(dx * b.s + dz * b.c) <= q->size[2] / 2;
  return insideFlat(b.ring, x, z);
}
Off offBody(const Body& b, double x, double z) {
  const double dx = x - b.x, dz = z - b.z;
  if (const auto* q = b.solid.solid.as<CylinderSolid>()) {
    const double d = sqrt(dx * dx + dz * dz);
    return {.far = d - q->radius, .x = d > 1e-9 ? dx / d : 1, .z = d > 1e-9 ? dz / d : 0};
  }
  if (const auto* q = b.solid.solid.as<BoxSolid>()) {
    const double u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, eu = abs(u) - q->size[0] / 2, ev = abs(v) - q->size[2] / 2;
    double nu = 0, nv = 0, far;
    if (eu > 0 || ev > 0) {
      const double a = max(eu, 0), c = max(ev, 0), l = sqrt(a * a + c * c);
      nu = (u < 0 ? -a : a) / l, nv = (v < 0 ? -c : c) / l, far = l;
    } else if (eu > ev) nu = u < 0 ? -1 : 1, far = eu;
    else nv = v < 0 ? -1 : 1, far = ev;
    return {.far = far, .x = nu * b.c + nv * b.s, .z = nv * b.c - nu * b.s};
  }
  const Doubles& r = b.ring;
  double best = INF, nx = 1, nz = 0, ex = 1, ez = 0;
  const int n = static_cast<int>(r.size());
  for (int i = 0, j = n - 2; i < n; j = i, i += 2) {
    const double ax = r[j], az = r[j + 1], wx = r[i] - ax, wz = r[i + 1] - az, l2 = either(wx * wx + wz * wz, 1e-12), t = clamp(((x - ax) * wx + (z - az) * wz) / l2), px = x - ax - wx * t, pz = z - az - wz * t, d = px * px + pz * pz;
    if (d < best) best = d, nx = px, nz = pz, ex = wz, ez = -wx;
  }
  const double d = sqrt(best);
  const bool within = insideFlat(r, x, z);
  // (on the edge itself the way out is square to it)
  if (d < 1e-9) nx = ex, nz = ez;
  const double l = either(sqrt(nx * nx + nz * nz), 1);
  const int k = d < 1e-9 ? (insideFlat(r, x + (ex / l) * 1e-4, z + (ez / l) * 1e-4) ? -1 : 1) : within ? -1 : 1;
  return {.far = within ? -d : d, .x = (nx / l) * k, .z = (nz / l) * k};
}

}  // namespace env::game
