#include "water.h"
#include "../land/sample.h"
#include "cut.h"

namespace env::mesh {
using land::cutAt;
using land::DUG;
using land::LATTICE;
using land::RIMMED;
using land::RIVER;
using land::Stream;
using land::streamsOf;
namespace {
/** Numbers a vertex has here: place, level, depth, flow in x and z, whose. */
constexpr int W = 7;
/** How far over its level the ground may be and a square still have water under it, so that waves and tide find it there: by whose it is. */
constexpr double RISE[4] = {1.2, 0.35, 0.15, 0.1}, SAME = 0.02, TIED = 0.25;
/** Where `nx x + nz z <= c`. */
using Edge = std::array<double, 3>;

double waterIn(const Done& d) { return *d.laid->work.as<work::Pit>()->water; }
double depthOf(const Done& d) { const auto* p = d.laid->work.as<work::Pool>(); return p ? p->depth : d.laid->work.as<work::Pit>()->depth; }
bool isPit(const Done& d) { return d.laid->work.is.is<work::Pit>(); }
/** Whether two are the same river's, above and below a fall. */
bool fallen(int a, int b) { return a != b && a >= RIVER && b >= RIVER && a < DUG && b < DUG && (a - RIVER) >> 5 == (b - RIVER) >> 5; }
/** The line a leg of a river ends on, above a fall near a place or below one: what of a square is past it is the other leg's. */
Opt<Edge> lipOf(const Land& land, int who, double x, double z) {
  const Stream& r = streamsOf(land)[(who - RIVER) >> 5];
  const int leg = (who - RIVER) & 31;
  double best = INF;
  Opt<Edge> out;
  for (const auto& f : r.river->falls) {
    const int at = f.at;
    const bool above = r.leg[at] == leg + 1;
    if (!above && r.leg[at] != leg) continue;
    const int i = max(1, at);
    const double ax = r.x[at], az = r.z[at], d = len(ax - x, az - z), dx = r.x[i] - r.x[i - 1], dz = r.z[i] - r.z[i - 1], l = either(len(dx, dz), 1), k = (above ? 1 : -1) / l;
    if (d < best) best = d, out = Edge{dx * k, dz * k, (dx * ax + dz * az) * k};
  }
  return out;
}
/** Where a river stops being a ribbon at a level, as the side of a line its squares lie on. */
Opt<Edge> startOf(const Land& land, int who, double step) {
  const Stream& r = streamsOf(land)[(who - RIVER) >> 5];
  const int i = land::slimTo(r, step);
  if (i <= 0 || i + 1 >= static_cast<int>(r.x.size())) return {};
  const double dx = r.x[i + 1] - r.x[i - 1], dz = r.z[i + 1] - r.z[i - 1], l = either(len(dx, dz), 1);
  return Edge{-dx / l, -dz / l, -(dx * r.x[i] + dz * r.z[i]) / l};
}

struct Sink {
  List<double> at;
  List<uint32_t> index;
  /** Falls only: their own way out and where on the sheet. */
  List<double> way, uv;
  int count() const { return static_cast<int>(at.size()) / W; }
  int vertex(double x, double z, double y, double depth, double fx, double fz, double whose) { append(at, std::array{x, z, y, depth, fx, fz, whose}); return count() - 1; }
  void tri(int a, int b, int c) { append(index, std::array{uint32_t(a), uint32_t(b), uint32_t(c)}); }
  void fan(const List<double>& p) {
    const int n = static_cast<int>(p.size()) / W, first = count();
    if (n < 3) return;
    append(at, p);
    for (int e = 1; e + 1 < n; e++) tri(first, first + e, first + e + 1);
  }
  /** Those pieces of a triangle that lie in one of the things that cut the ground, or in none of them. */
  void cut(const List<double>& p, const List<const Done*>& cuts, const Done* into) {
    const int n = static_cast<int>(p.size()) / W;
    // (a clipped triangle may have more than three corners)
    for (int c = 1; c + 1 < n; c++) {
      const double *a = &p[0], *b = &p[c * W], *d = &p[(c + 1) * W], ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - a[0], vz = d[1] - a[1], det = ux * vz - uz * vx;
      if (abs(det) < 1e-9) continue;
      for (const List<double>& q : splitBy({a[0], a[1], b[0], b[1], d[0], d[1]}, cuts)) {
        double cx = 0, cz = 0;
        for (std::size_t e = 0; e < q.size(); e += 2) cx += (q[e] * 2) / q.size(), cz += (q[e + 1] * 2) / q.size();
        if (cutAt(cuts, cx, cz) != into) continue;
        List<double> out;
        for (std::size_t e = 0; e < q.size(); e += 2) {
          const double x = q[e] - a[0], z = q[e + 1] - a[1], s = (x * vz - z * vx) / det, t = (z * ux - x * uz) / det;
          out.push_back(q[e]), out.push_back(q[e + 1]);
          for (int k = 2; k < W; k++) out.push_back(a[k] + (b[k] - a[k]) * s + (d[k] - a[k]) * t);
        }
        fan(out);
      }
    }
  }
  Buffers buffers() const {
    const int n = count();
    const bool sheet = !way.empty();
    Buffers b;
    b.position = Floats(n * 3), b.normal = Floats(n * 3), b.color = Floats(n * 3, F32(1)), b.uv = Floats(n * 2), b.depth = Floats(n), b.flow = Floats(n * 2), b.whose = Bytes(n), b.index = index;
    for (int k = 0; k < n; k++) {
      const double* q = &at[k * W];
      b.position[k * 3] = q[0], b.position[k * 3 + 1] = q[2], b.position[k * 3 + 2] = q[1];
      b.normal[k * 3] = sheet ? way[k * 3] : 0, b.normal[k * 3 + 1] = sheet ? way[k * 3 + 1] : 1, b.normal[k * 3 + 2] = sheet ? way[k * 3 + 2] : 0;
      b.uv[k * 2] = sheet ? uv[k * 2] : q[0], b.uv[k * 2 + 1] = sheet ? uv[k * 2 + 1] : q[1];
      (*b.depth)[k] = q[3], (*b.flow)[k * 2] = q[4], (*b.flow)[k * 2 + 1] = q[5], (*b.whose)[k] = toByte(q[6]);
    }
    return b;
  }
};

/** A river too narrow for the squares of a level, along its line: three points across, cut off at the sides of the tile. */
void ribbon(const Land& land, const Stream& r, double s, const Rect& rect, double flood, Sink& sink) {
  const River& river = *r.river;
  const int n = static_cast<int>(r.x.size()), end = min(n - 1, land::slimTo(r, s));
  const Stream* into = r.into >= 0 ? &streamsOf(land)[r.into] : nullptr;
  const double last = r.at[n - 1];
  if (end < 1) return;
  const auto near = [&](int i) { return r.x[i] > rect[0] - 4 * s && r.x[i] < rect[2] + 4 * s && r.z[i] > rect[1] - 4 * s && r.z[i] < rect[3] + 4 * s; };
  // a point where nothing of it shows: under a lake or the sea, in the river it comes to, or under what was laid over it
  const auto hidden = [&](int i) {
    if (into && last - r.at[i] < into->half.back()) return true;
    const int b = land::bodyAt(land, r.x[i], r.z[i]);
    const double still = b == NONE ? DRY : b == SEA ? 0 : land.lakes[b - LAKE].level;
    return (still > DRY / 2 && river.level[i] <= still + 0.02 && land::groundAt(land, r.x[i], r.z[i]) < still - r.depth[i] * 1.05) || land::buried(land, r, i);
  };
  using Across = std::array<std::array<double, W>, 3>;
  struct Was { Across p; int i; };
  Opt<Was> was;
  for (int i = 0; i <= end; i++) {
    // (points closer together than the level can show are passed over, the same ones in every tile)
    const bool lip = r.leg[i] != (i ? r.leg[i - 1] : 0), foot = i > 0 && r.leg[i - 1] != (i > 1 ? r.leg[i - 2] : 0);
    if (i && i != end && !lip && !foot && !(floor(r.at[i] / s) > floor(r.at[i - 1] / s))) continue;
    if (!near(i)) {
      was.reset();
      continue;
    }
    const int a = max(0, i - 1), b = min(n - 1, i + 1);
    const double dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = either(len(dx, dz), 1), half = max(river.width[i] / 2, s * 0.14), v = river.speed[i], y = river.level[i] + flood;
    Across p;
    for (int e = 0; e < 3; e++) { const int side = e - 1; p[e] = {r.x[i] - (dz / l) * half * side, r.z[i] + (dx / l) * half * side, y, side ? 0 : double(r.depth[i]), (dx / l) * v * (side ? 0.2 : 1), (dz / l) * v * (side ? 0.2 : 1), 2}; }
    const Opt<Was> from = was;
    if (lip && i) was.reset(); else was = Was{p, i};
    if (from && !(hidden(from->i) && hidden(i))) for (int q = 0; q < 2; q++) {
      // (seen from above, left of the way is the lesser side)
      List<double> piece;
      append(piece, from->p[q]), append(piece, from->p[q + 1]), append(piece, p[q + 1]), append(piece, p[q]);
      sink.fan(clipped(clipped(clipped(clipped(piece, 1, 0, rect[2], W), -1, 0, -rect[0], W), 0, 1, rect[3], W), 0, -1, -rect[1], W));
    }
    // the lip ends one leg and the foot begins the next
    if (lip && i) was.reset();
  }
}
void fall(const Land& land, const Stream& r, const River::Fall& f, double s, Sink& sink) {
  const int cols = toInt(min(24, max(4, ceil((r.half[f.at] * 2) / max(0.8, s * 0.8))))), rows = toInt(min(20, max(4, ceil((f.top - f.foot) / max(0.8, s * 0.8))))), first = sink.count();
  const Strands o = strandsOf(land, r, f, cols);
  for (int c = 0; c <= cols; c++) {
    const Strand& a = o.strands[c];
    for (const Step& p : stepsOn(a.path, rows)) {
      sink.vertex(a.x + o.way[0] * p.e, a.z + o.way[1] * p.e, p.y, 0.35 * (1 - a.u * a.u) + 0.05, o.way[0] * o.v, o.way[1] * o.v, 2);
      append(sink.way, P3{(o.way[0] * -p.up) / p.dist, p.out / p.dist, (o.way[1] * -p.up) / p.dist}), append(sink.uv, V2{(double(c) / cols) * o.half * 2, p.at});
    }
  }
  for (int c = 0; c < cols; c++) for (int q = 0; q < rows; q++) {
    const int a = first + c * (rows + 1) + q, b = a + rows + 1;
    sink.tri(a, b, a + 1), sink.tri(a + 1, b, b + 1);
  }
}
}  // namespace

Strands strandsOf(const Land& land, const Stream& r, const River::Fall& f, int cols) {
  const int i = f.at;
  const double x = r.x[i], z = r.z[i], dx = r.x[i + 1] - x, dz = r.z[i + 1] - z, run = either(len(dx, dz), 1), STEP = 0.12;
  Strands o{.way = {dx / run, dz / run}, .v = clamp(r.river->speed[i], 0.6, 6), .half = r.half[i]};
  const V2 way = o.way;
  for (int c = 0; c <= cols; c++) {
    const double u = (double(c) / cols) * 2 - 1, ax = x - way[1] * o.half * u, az = z + way[0] * o.half * u, fast = o.v * (1 - 0.45 * u * u);
    Ring path{{0, f.top}};
    // how far out it is at each height, taken as it goes: falling free, or lying on what it falls over
    double y = f.top;
    for (double e = STEP; y > f.foot && e < run + 12; e += STEP) {
      const double t = e / fast, free = f.top - 4.905 * t * t, rock = land::groundAt(land, ax + way[0] * e, az + way[1] * e) + 0.1;
      y = max(f.foot, min(y, max(free, rock))), path.push_back({e, y});
    }
    path.push_back({path.back()[0] + 0.02, f.foot - 0.05});
    o.strands.push_back({ax, az, u, std::move(path)});
  }
  return o;
}
List<Step> stepsOn(const Ring& path, int rows) {
  const int n = static_cast<int>(path.size());
  Doubles l(n);
  List<Step> out;
  for (int q = 1; q < n; q++) l[q] = l[q - 1] + len(path[q][0] - path[q - 1][0], path[q][1] - path[q - 1][1]);
  for (int q = 0, k = 0; q <= rows; q++) {
    const double at = (l[n - 1] * q) / rows;
    while (k + 2 < n && l[k + 1] < at) k++;
    const double t = clamp((at - l[k]) / either(l[k + 1] - l[k], 1)), e = lerp(path[k][0], path[k + 1][0], t), y = lerp(path[k][1], path[k + 1][1], t), de = path[k + 1][0] - path[k][0], dy = path[k + 1][1] - path[k][1];
    out.push_back({e, y, de, dy, either(len(de, dy), 1), at});
  }
  return out;
}
List<River::Fall> fallsOf(const River& r) {
  List<River::Fall> out;
  for (int n = 0; n < r.falls.size(); n = lastOf(r, n) + 1) { River::Fall f = r.falls[n]; f.foot = r.falls[lastOf(r, n)].foot; out.push_back(f); }
  return out;
}
double reachOf(const River& r, const River::Fall& f, double y) { return max(len(r.line[f.at + 1][0] - r.line[f.at][0], r.line[f.at + 1][1] - r.line[f.at][1]), sqrt((f.top - y) / 4.905) * clamp(r.speed[f.at], 0.6, 6) * 0.8); }
int lastOf(const River& r, int n) {
  const River::Fall& f = r.falls[n];
  const double x = r.line[f.at][0], z = r.line[f.at][1];
  int last = n;
  for (int k = n + 1; k < static_cast<int>(r.falls.size()) && r.falls[k].at > f.at && len(r.line[r.falls[k].at][0] - x, r.line[r.falls[k].at][1] - z) < reachOf(r, f, r.falls[last].foot); k++) last = k;
  return last;
}

Opt<Mesh> waterMesh(const Land& land, const Tile& tile, const WaterOptions& o) {
  const int m = LATTICE + 1, M = m * m;
  const double s = land::stepOf(land, tile), x0 = tile.i * LATTICE * s, z0 = tile.j * LATTICE * s, hx = land.model->size[0] / 2, hz = land.model->size[1] / 2, slim = tile.level ? s : 0;
  const Shared<F32> rim = land::rimmedOf(land, tile);
  const Rect rect{x0, z0, x0 + LATTICE * s, z0 + LATTICE * s};
  Sink sink;
  Ints who(M);
  Floats level(M), flow(M * 2);
  const List<const Done*> cuts = filter(land::cutsIn(land, rect), [&](const Done* d) { return !land::drowned(land, *d) && !land::flooded(land, *d, o.now); });
  bool any = false;
  for (int k = 0; k < M; k++) {
    const double x = x0 + (k % m) * s, z = z0 + (k / m) * s;
    const auto wet = land::wetAt(land, x, z, o.now, slim);
    if (wet.who == NONE || (wet.dug && wet.dug->cuts)) continue;
    any = true, who[k] = wet.who, level[k] = wet.level;
    if (wet.hit) {
      const auto& h = *wet.hit;
      const Stream& r = *h.s;
      const int i = h.i;
      const double dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], l = either(len(dx, dz), 1), v = lerp(r.river->speed[i], r.river->speed[i + 1], h.t) * clamp(1 - (h.far / h.half) * (h.far / h.half), 0.1, 1);
      flow[k * 2] = (dx / l) * v, flow[k * 2 + 1] = (dz / l) * v;
    } else if (wet.way) flow[k * 2] = (*wet.way)[0], flow[k * 2 + 1] = (*wet.way)[1];
  }
  const auto ground = [&](int k) -> double { return rim[(k / m + 1) * RIMMED + (k % m) + 1]; };
  const auto flat = [](int w) { return w >= DUG ? 3 : w >= RIVER ? 2 : w == SEA ? 0 : 1; };
  Bytes mark;
  if (!cuts.empty()) mark = Bytes(LATTICE * LATTICE);
  for (const Done* d : cuts) squaresOn(d->ring, x0, z0, s, mark);
  if (any) {
    Ints own(M, -1);
    std::unordered_map<int64_t, int> beyond;
    int at[4] = {0, 0, 0, 0};
    const int corner[4] = {0, 1, m, m + 1};
    for (int j = 0; j < LATTICE; j++)
      for (int i = 0; i < LATTICE; i++) {
        const int a = j * m + i;
        if (!(who[a] || who[a + 1] || who[a + m] || who[a + m + 1]) || abs(x0 + (i + 0.5) * s) > hx || abs(z0 + (j + 0.5) * s) > hz) continue;
        bool done[4] = {}, has[4] = {}, hangs[4] = {};
        const auto under = [&](int q) { return who[q] != 0 && ground(q) < level[q]; };
        const bool some = under(a) || under(a + 1) || under(a + m) || under(a + m + 1);
        for (int c = 0; c < 4; c++) {
          const int k = a + corner[c], w = who[k];
          if (!w || done[c]) continue;
          // the corners that are of one water with this one: a river and what it comes to, but never two sides of a fall
          bool wetted = false, split = false;
          for (int e = 0; e < 4; e++) {
            const int q = a + corner[e], v = who[q];
            has[e] = v != 0 && (v == w || (!fallen(v, w) && abs(level[q] - level[k]) <= (v >= RIVER || w >= RIVER ? TIED : SAME)));
            // (what is only there for waves to come up to gives way to water that is there)
            if (has[e]) done[e] = true, wetted = wetted || under(q) || (!some && ground(q) < level[q] + RISE[flat(v)]);
            else if (fallen(v, w)) split = true;
          }
          if (!wetted) continue;
          const bool river = w >= RIVER && w < DUG;
          for (int e = 0; e < 4; e++) {
            // (a corner that is not this water's own has a point of its own there, as this one would go on under the bank)
            const int q = a + corner[e];
            const int64_t name = int64_t(w) * 8192 + q;
            // (in the wide squares of what is far off a lake by a drop would stand out over it)
            hangs[e] = slim > 0 && w < RIVER && w != SEA && !has[e] && ground(q) < level[k] - 1;
            const auto other = beyond.find(name);
            const int was = has[e] ? own[q] : other == beyond.end() ? -1 : other->second;
            if (was >= 0) {
              at[e] = was;
              continue;
            }
            const double x = x0 + (q % m) * s, z = z0 + (q / m) * s, beside = has[e] ? double(level[q]) : river ? land::levelBeside(land, w, x, z) : double(level[k]), y = beside == beside ? beside : double(level[k]);
            const int f = has[e] ? q : k;
            at[e] = sink.vertex(x, z, y, y - ground(q), flow[f * 2], flow[f * 2 + 1], flat(has[e] ? who[q] : w));
            if (has[e]) own[q] = at[e];
            else beyond[name] = at[e];
          }
          const Opt<Edge> ends = slim && river ? startOf(land, w, s) : std::nullopt, edge = split && river ? lipOf(land, w, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s) : std::nullopt;
          const bool cut = !mark.empty() && mark[j * LATTICE + i] == 1;
          if (!cut && !mark.empty() && cutAt(cuts, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s)) continue;
          const bool one = !(hangs[0] || hangs[1] || hangs[2]), two = !(hangs[1] || hangs[2] || hangs[3]);
          if (!cut && !edge && !ends) {
            if (one) sink.tri(at[0], at[2], at[1]);
            if (two) sink.tri(at[1], at[2], at[3]);
            continue;
          }
          const auto part = [&](int f, int g, int h) {
            List<double> p;
            for (const int v : {f, g, h}) p.insert(p.end(), sink.at.begin() + v * W, sink.at.begin() + v * W + W);
            if (edge) p = clipped(p, (*edge)[0], (*edge)[1], (*edge)[2], W);
            if (ends) p = clipped(p, (*ends)[0], (*ends)[1], (*ends)[2], W);
            if (cut) sink.cut(p, cuts, nullptr);
            else sink.fan(p);
          };
          if (one) part(at[0], at[2], at[1]);
          if (two) part(at[1], at[2], at[3]);
        }
      }
  }
  // what stands in walls, or in a pit, ends at their outline
  for (const Done* d : cuts) {
    if (!d->wets || (isPit(*d) && !o.pits)) continue;
    const double y = isPit(*d) ? d->y - waterIn(*d) : land::standsAt(land, *d, o.now), deep = y - d->y + depthOf(*d);
    const Rect& b = d->laid->box;
    Bytes own(LATTICE * LATTICE);
    squaresOn(d->ring, x0, z0, s, own);
    for (int j = toInt(max(0, floor((b[1] - z0) / s))); j < min(LATTICE, ceil((b[3] - z0) / s)); j++)
      for (int i = toInt(max(0, floor((b[0] - x0) / s))); i < min(LATTICE, ceil((b[2] - x0) / s)); i++) {
        const double x = x0 + i * s, z = z0 + j * s;
        if (own[j * LATTICE + i] == 0 && cutAt(cuts, x + s / 2, z + s / 2) != d) continue;
        const auto part = [&](std::initializer_list<V2> corners) {
          List<double> p;
          for (const V2& c : corners) append(p, std::array{x + c[0] * s, z + c[1] * s, y, deep, 0.0, 0.0, 3.0});
          if (mark[j * LATTICE + i]) sink.cut(p, cuts, d); else sink.fan(p);
        };
        part({{0, 0}, {0, 1}, {1, 0}}), part({{1, 0}, {0, 1}, {1, 1}});
      }
  }
  Sink falls;
  for (const Stream& r : streamsOf(land)) {
    if (slim) ribbon(land, r, s, rect, o.now && o.now->state.flood ? *o.now->state.flood : 0, sink);
    for (const River::Fall& f : fallsOf(*r.river)) {
      const double x = r.x[f.at], z = r.z[f.at];
      if (x >= rect[0] && x < rect[2] && z >= rect[1] && z < rect[3]) fall(land, r, f, s, falls);
    }
  }
  if (sink.index.empty() && falls.index.empty()) return {};
  Mesh out;
  out.triangles = static_cast<int>((sink.index.size() + falls.index.size()) / 3), out.lod = tile.level;
  Group g{"water/" + std::to_string(tile.level) + "/" + std::to_string(tile.i) + "/" + std::to_string(tile.j), "water", {}, {}};
  Paint p;
  p.color = land.model->waters.tint, p.kind = "water", out.paints["water"] = p, g.parts["water"] = sink.buffers();
  if (!falls.index.empty()) p.color = "#dfe9ea", p.both = true, out.paints["fall"] = p, g.parts["fall"] = falls.buffers();
  out.groups.push_back(std::move(g));
  return out;
}

}  // namespace env::mesh
