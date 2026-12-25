#include "sites.h"
#include "../land/sample.h"
#include "../rng.h"
#include "../scatter/index.h"
#include "going.h"
#include "reach.h"

namespace env::game {

namespace {
struct Try {
  double x = 0, z = 0, worth = 0;
  Opt<double> turn;
  /** The level of the water before it. */
  Opt<double> over;
};
/** How high over the water beside it a floor lies at the least, metres. */
constexpr double FREE = 1;
bool byWater(const SiteOptions& o) { return o.byWater && (std::holds_alternative<bool>(*o.byWater) ? std::get<bool>(*o.byWater) : !std::get<Str>(*o.byWater).empty()); }
/** The best of a list, none within `apart` of another, and each the less liked the nearer it is to one that is taken already, out to `crowd` metres: so they are found all over a land and not all in its best valley. */
template <class T> List<T> spread(const List<T>& list, double apart, int count, double crowd) {
  List<T> out;
  List<double> near(list.size(), INF);
  while (static_cast<int>(out.size()) < count) {
    int best = -1;
    double most = -INF;
    for (std::size_t i = 0; i < list.size(); i++) {
      if (near[i] < apart) continue;
      const double w = list[i].worth - 0.3 * smooth(crowd, apart, near[i]);
      if (w > most) most = w, best = static_cast<int>(i);
    }
    if (best < 0) break;
    const T& t = list[best];
    out.push_back(t);
    for (std::size_t i = 0; i < list.size(); i++) near[i] = min(near[i], len(list[i].x - t.x, list[i].z - t.z));
  }
  return out;
}
/** Whether a place may be thought of at all, and how it stands to what it is to be near to or away from, 0 to 1. */
double placed(const SiteOptions& o, double x, double z) {
  if (o.away && some(*o.away, [&](const auto& a) { return len(x - a.at[0], z - a.at[1]) < a.by; })) return -1;
  if (!o.near) return 1;
  const double d = len(x - o.near->at[0], z - o.near->at[1]) / max(1, o.near->within);
  return d > 1 ? -1 : 1 - d;
}
/** Ground of the raster under a rectangle, as a plane through it: its height, how it falls, and how far the worst of it is off the plane. */
struct Plane { V2 fall{}; double off = 0; bool free = true; };
Plane planeOf(const Going& g, double x, double z, double r) {
  static constexpr int at[9][2] = {{-1, -1}, {0, -1}, {1, -1}, {-1, 0}, {0, 0}, {1, 0}, {-1, 1}, {0, 1}, {1, 1}};
  std::array<double, 9> h{};
  double mean = 0, a = 0, b = 0;
  Plane p;
  for (int q = 0; q < 9; q++) {
    const int i = at[q][0], j = at[q][1], k = pointAt(g, x + i * r, z + j * r);
    const double y = g.high[k];
    if (g.deep[k] > DAMP || g.built[k]) p.free = false;
    h[q] = y, mean += y / 9, a += (i * y) / 6, b += (j * y) / 6;
  }
  p.fall = {a / r, b / r};
  for (int q = 0; q < 9; q++) p.off = max(p.off, abs(h[q] - mean - a * at[q][0] - b * at[q][1]));
  return p;
}
List<Try> openTries(const Land& land, const Going& g, const SiteOptions& o) {
  const V2& size = land.model->size;
  const double width = o.width, depth = o.depth, half = len(width, depth) / 2, hx = size[0] / 2 - half - 4, hz = size[1] / 2 - half - 4, steep = tan((clamp(o.slope.value_or(12), 0.5, 60) * PI) / 180), r = max(g.cell, half * 0.72);
  const uint32_t seed = hash(o.seed.value_or(0), "sites");
  const double step = max(g.cell, ceil((min(width, depth) * 0.5) / g.cell) * g.cell, ceil(sqrt((hx * hz * 4) / 14000) / g.cell) * g.cell), floor = land.model->waters.sea ? max(0, land.low) : land.low, relief = max(1, land.high - floor), alp = 0.22 * smooth(40, 260, relief);
  const int sun = land.model->climate.latitude < 0 ? -1 : 1;
  List<Try> out;
  for (int j = static_cast<int>(ceil(-hz / step)); j * step <= hz; j++) for (int i = static_cast<int>(ceil(-hx / step)); i * step <= hx; i++) {
    const double x = i * step, z = j * step, near = placed(o, x, z);
    if (near < 0) continue;
    const int k = pointAt(g, x, z);
    if (g.built[k] || g.shore[k] < half + 3) continue;
    const Plane p = planeOf(g, x, z, r);
    const double s = len(p.fall[0], p.fall[1]);
    if (!p.free || s > steep) continue;
    const double wet = g.shore[k] - half, trees = o.clearOfTrees || o.seed || s < steep * 0.6 ? scatter::treesOver(land, x, z)[0] : 0.5;
    if (o.clearOfTrees && trees > 0.12) continue;
    // level and even first; then water not far, open sky, dry earth, a slope to the sun, no wood to clear, and among mountains the low ground
    const double worth = 0.42 * (1 - s / steep) + 0.16 * (1 - clamp(p.off / (0.6 + half * 0.08))) + 0.12 * smooth(900, 120, wet) * smooth(4, 18, wet) + 0.08 * (land.open[k] / 255.0) - 0.25 * smooth(195, 240, land.damp[k]) + 0.04 * clamp((-p.fall[1] * sun) / 0.1, -1, 1) - 0.07 * trees - alp * smooth(0.1, 0.6, (g.high[k] - floor) / relief) + (o.near ? 0.3 * near : 0) + 0.1 * roll2(seed, i, j) * (o.seed ? 1 : 0.2);
    out.push_back({.x = x, .z = z, .worth = worth});
  }
  return out;
}
List<Try> shoreTries(const Land& land, const Going& g, const SiteOptions& o) {
  const V2& size = land.model->size;
  const double width = o.width, depth = o.depth, half = len(width, depth) / 2, hx = size[0] / 2 - half - 4, hz = size[1] / 2 - half - 4, steep = tan((clamp(o.slope.value_or(20), 0.5, 60) * PI) / 180);
  const uint32_t seed = hash(o.seed.value_or(0), "sites");
  const int skip = static_cast<int>(max(1, floor((width * 0.35) / g.cell)));
  const Str* of = std::get_if<Str>(&*o.byWater);
  const Floats& deep = g.deep;
  List<Try> out;
  for (int j = 2; j < g.nz - 2; j++) for (int i = 2; i < g.nx - 2; i++) {
    const int k = j * g.nx + i;
    if ((i + j * 3) % skip || deep[k] > DAMP || !(deep[k - 1] > DAMP || deep[k + 1] > DAMP || deep[k - g.nx] > DAMP || deep[k + g.nx] > DAMP)) continue;
    // the way out over the water, as the shore runs over some length of it
    double nx = 0, nz = 0;
    const int w = static_cast<int>(clamp(round(width / 2 / g.cell), 1, 8));
    for (int b = -w; b <= w; b++) for (int a = -w; a <= w; a++) if (i + a >= 0 && j + b >= 0 && i + a < g.nx && j + b < g.nz && deep[k + b * g.nx + a] > DAMP) nx += a, nz += b;
    const double l = len(nx, nz);
    if (l < 1) continue;
    nx /= l, nz /= l;
    double x = g.x0 + i * g.cell, z = g.z0 + j * g.cell;
    const Opt<Water> water = land::waterAt(land, x + nx * g.cell, z + nz * g.cell);
    if (!water || water->kind == "pool" || (of && water->kind != *of)) continue;
    if (water->kind == "river") if (const auto r = land::riverAt(land, x + nx * g.cell, z + nz * g.cell); (r ? r->width : 0) < 3) continue;
    const double back = depth / 2 + 1.5;
    x -= nx * back, z -= nz * back;
    if (abs(x) > hx || abs(z) > hz) continue;
    const double near = placed(o, x, z);
    if (near < 0) continue;
    const Plane p = planeOf(g, x, z, max(g.cell, min(width, depth) * 0.42));
    const int m = pointAt(g, x, z);
    const double up = g.high[m] - water->level, s = len(p.fall[0], p.fall[1]);
    if (!p.free || s > steep || up > 6 + depth * 0.1 || up < 0.1) continue;
    const double off = deep[pointAt(g, x + nx * (back + 14), z + nz * (back + 14))];
    out.push_back({.x = x, .z = z, .worth = 0.4 * (1 - s / steep) + 0.2 * smooth(5, 1.2, up) + 0.14 * smooth(0.3, 2.2, off) + 0.1 * smooth(0, 3, g.shore[m] < 0 ? 0 : 3) - 0.1 * clamp(p.off / 2) + (o.near ? 0.3 * near : 0) + 0.1 * roll2(seed, i, j) * (o.seed ? 1 : 0.2), .turn = atan2(nx, nz), .over = water->level});
  }
  return out;
}

bool touches(const Work& w, const Rect& box, const Rect& mine, const Ring& ring, double x, double z, double half) {
  if (!meets(box, mine)) return false;
  const auto* way = w.as<work::Way>();
  const auto* channel = w.as<work::Channel>();
  if (!way && !channel) return true;
  const Ring& line = way ? way->line : channel->line;
  const double width = way ? way->width : channel->width;
  for (std::size_t i = 0; i + 1 < line.size(); i++) {
    const double dx = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1], u = clamp(((x - line[i][0]) * dx + (z - line[i][1]) * dz) / either(dx * dx + dz * dz, 1));
    if (len(line[i][0] + dx * u - x, line[i][1] + dz * u - z) < half + width / 2 + 1) return true;
  }
  return some(ring, [&](const V2& a) { return some(line, [&](const V2& c) { return len(a[0] - c[0], a[1] - c[1]) < width; }); });
}
/** The way it is easiest come to by: the gentlest and driest of sixteen, its front before any other as good. */
V2 accessOf(const Going& g, const V2& at, double y, double turn, double width, double depth) {
  double best = INF;
  V2 way = turned({0, 1}, turn);
  for (int q = 0; q < 16; q++) {
    const double a = (q * TAU) / 16;
    const V2 own = turned({0, 1}, a), v = turned({0, 1}, turn + a);
    const double edge = min(abs(own[0]) > 1e-6 ? width / 2 / abs(own[0]) : INF, abs(own[1]) > 1e-6 ? depth / 2 / abs(own[1]) : INF);
    double most = 0, wet = 0, last = y;
    for (int d = 6; d <= 48; d += 6) {
      const int k = pointAt(g, at[0] + v[0] * (edge + d), at[1] + v[1] * (edge + d));
      most = max(most, abs(g.high[k] - last) / 6), last = g.high[k];
      if (g.deep[k] > DAMP) wet = max(wet, 1 - d / 60.0);
    }
    const double cost = most + wet * 2 + 0.12 * (1 - own[1]);
    if (cost < best - 1e-9) best = cost, way = v;
  }
  return way;
}
/** A place tried on the ground itself: turned to where the least earth is moved, nudged about, and reckoned up; nothing if it will not do. */
Opt<Site> settled(const Land& land, const Going& g, const Try& t, const SiteOptions& o) {
  constexpr int N = 5;
  const bool water = byWater(o);
  const double width = o.width, depth = o.depth, steep = o.slope.value_or(water ? 20 : 12), sun = land.model->climate.latitude < 0 ? PI : 0;
  struct Moved { double y = 0, cut = 0, fill = 0, slope = 0; };
  const auto under = [&](double x, double z, double turn) {
    std::array<double, N * N> h{};
    double sum = 0;
    for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
      const V2 p = turned({(i / double(N - 1) - 0.5) * width, (j / double(N - 1) - 0.5) * depth}, turn);
      sum += h[j * N + i] = land::heightAt(land, x + p[0], z + p[1]);
    }
    const double mean = sum / (N * N), y = !t.over ? mean : max(mean, *t.over + FREE), each = (width * depth) / (N * N);
    Moved m{.y = y};
    double most = 0;
    for (int q = 0; q < N * N; q++) {
      const double v = h[q];
      if (v > y) m.cut += (v - y) * each; else m.fill += (y - v) * each;
      if (q % N) most = max(most, abs(v - h[q - 1]) / (width / (N - 1)));
      if (q >= N) most = max(most, abs(v - h[q - N]) / (depth / (N - 1)));
    }
    m.slope = (atan2(most, 1) * 180) / PI;
    return m;
  };
  double x = t.x, z = t.z;
  const Plane p = planeOf(g, x, z, max(g.cell, min(width, depth) * 0.42));
  const double s = len(p.fall[0], p.fall[1]), down = s > 0.03 ? land::turnTo({-p.fall[0], -p.fall[1]}) : sun;
  const Opt<double> fixed = o.turn ? o.turn : t.turn;
  List<double> turns{fixed ? *fixed : down};
  if (!fixed) for (int q = 1; q < 8; q++) turns.push_back(down + (q * TAU) / 8);
  double best = INF, turn = turns[0];
  Moved is = under(x, z, turn);
  for (int q = 0; q < static_cast<int>(turns.size()); q++) {
    const Moved u = q ? under(x, z, turns[q]) : is;
    const double cost = (u.cut + u.fill) / (width * depth) + 0.1 * min(q, 8 - q);
    if (cost < best) best = cost, turn = turns[q], is = u;
  }
  if (!water) for (const V2& a : {V2{1, 0}, V2{-1, 0}, V2{0, 1}, V2{0, -1}}) {
    const double nx = x + a[0] * width * 0.25, nz = z + a[1] * width * 0.25;
    const Moved u = under(nx, nz, turn);
    if ((u.cut + u.fill) * 1.1 < is.cut + is.fill && placed(o, nx, nz) >= 0) {
      x = nx, z = nz, is = u;
      break;
    }
  }
  if (is.slope > steep * 1.6) return {};
  // nothing of it stands in water, nor so low by a river that a flood would come in, nor on what was built
  const Ring ring = rectangle({x, z}, width + 1, depth + 1, turn);
  const Rect box = boxOf(ring);
  for (int i = 0; i < 4; i++) for (int q = 0; q < 4; q++) {
    const V2 &a = ring[i], &b = ring[(i + 1) % 4];
    const double ex = a[0] + ((b[0] - a[0]) * q) / 4, ez = a[1] + ((b[1] - a[1]) * q) / 4;
    const auto r = land::riverAt(land, ex, ez);
    const auto w = land::waterAt(land, ex, ez);
    if ((w && !(water && w->depth < 0.8)) || (r && !water && is.y < r->level + 0.6)) return {};
  }
  if (some(land.laid, [&](const auto& l) { return !includes({"clear", "lay", "put", "cover"}, l->work.kind()) && touches(l->work, l->box, box, ring, x, z, len(width, depth) / 2); })) return {};
  const int k = pointAt(g, x, z);
  const double y = is.y;
  return Site{.at = {x, y, z}, .turn = turn > PI ? turn - TAU : turn, .width = width, .depth = depth, .cut = is.cut, .fill = is.fill, .slope = is.slope, .toWater = max(0, g.shore[k] - (water ? depth / 2 : 0)), .access = accessOf(g, {x, z}, y, turn, width, depth), .worth = clamp(t.worth - 0.12 * best + 0.1)};
}
}  // namespace

List<Site> sitesFor(const Land& land, const SiteOptions& o) {
  const Going& g = goingOf(land);
  const int count = o.count.value_or(1);
  const double half = len(o.width, o.depth) / 2, apart = o.apart.value_or(max(o.width, o.depth)) + half * 2;
  List<Try> tries = byWater(o) ? shoreTries(land, g, o) : openTries(land, g, o);
  if (o.from) { const Reached come = reach(land, *o.from); tries = filter(tries, [&](const Try& t) { return come.has(t.x, t.z); }); }
  // the best that lie well apart, more of them than were asked for, since some will not do on a closer look
  const double crowd = max(apart * 2, o.near ? 0 : minOf(land.model->size) * 0.3);
  struct Good { Site s; double x, z, worth; };
  List<Good> sites;
  for (const Try& t : spread(tries, apart * 0.6, max(14, count * 4), crowd)) if (const auto s = settled(land, g, t, o)) sites.push_back({*s, s->at[0], s->at[2], s->worth});
  List<Site> out = map(spread(sites, apart, count, crowd), [](const Good& q) { return q.s; });
  sort(out, [](const Site& a, const Site& b) { return b.worth - a.worth; });
  return out;
}
List<Work> workFor(const Site& s, const Str& id) {
  const Ring outline = rectangle({s.at[0], s.at[2]}, s.width, s.depth, s.turn);
  return {{.id = id + "/level", .of = id, .is = work::Level{.outline = outline, .y = s.at[1], .skirt = Slope{28}}}, {.id = id + "/clear", .of = id, .is = work::Clear{.outline = {{outline}}, .margin = 2}}};
}

}  // namespace env::game
