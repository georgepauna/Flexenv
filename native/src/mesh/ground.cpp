#include "ground.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../surface/ids.h"
#include "around.h"
#include "cut.h"

namespace env::mesh {
using land::cutAt;
using land::floorOf;
using land::LATTICE;
using land::RIMMED;

Rect tileRect(const Land& land, const Tile& t) {
  const double s = LATTICE * land::stepOf(land, t);
  return {t.i * s, t.j * s, (t.i + 1) * s, (t.j + 1) * s};
}
int topLevel(const Land& land, bool past) {
  int l = 0;
  while (LATTICE * land.step * (1 << (l + 1)) <= max(land.model->size[0], land.model->size[1]) / 2) l++;
  return past && land.beyond ? l + 1 : l;
}
V2 aroundOf(const Land& land) {
  const double hx = land.model->size[0] / 2, hz = land.model->size[1] / 2, side = LATTICE * land.step * (1 << topLevel(land, true));
  if (!land.beyond) return {hx, hz};
  const auto& b = *land.beyond;
  const auto to = [&](double half, double wide) { return min(ceil((half + 512) / side), max(ceil(half / side), floor(wide / side))) * side; };
  return {to(hx, ((b.nx - 1) * b.cell) / 2), to(hz, ((b.nz - 1) * b.cell) / 2)};
}
List<Tile> tilesFor(const Land& land, const P3& eye, double near, bool past) {
  const V2 half = past ? aroundOf(land) : V2{land.model->size[0] / 2, land.model->size[1] / 2};
  const double hx = half[0], hz = half[1], side = LATTICE * land.step, up = max(land.low - eye[1], 0, eye[1] - land.high);
  const int top = topLevel(land, past);
  TileSet put;
  const auto out = [&](int level, int i, int j) { return i * side * (1 << level) >= hx || j * side * (1 << level) >= hz || (i + 1) * side * (1 << level) <= -hx || (j + 1) * side * (1 << level) <= -hz; };
  const auto add = [&](const auto& add, int level, int i, int j) -> void {
    if (out(level, i, j)) return;
    const double s = side * (1 << level), dx = max(i * s - eye[0], 0, eye[0] - (i + 1) * s), dz = max(j * s - eye[2], 0, eye[2] - (j + 1) * s), far = near * (1 << level) * 0.5;
    if (level > 0 && dx * dx + up * up + dz * dz < far * far) for (int q = 0; q < 4; q++) add(add, level - 1, i * 2 + (q & 1), j * 2 + (q >> 1));
    else put.put({level, i, j});
  };
  const double s = side * (1 << top);
  for (int j = toInt(floor(-hz / s)); j * s < hz; j++) for (int i = toInt(floor(-hx / s)); i * s < hx; i++) add(add, top, i, j);
  // a tile beside one two levels finer is cut in four, and so on until none is
  List<Tile> work = put.list();
  while (!work.empty()) {
    const Tile t = work.back();
    work.pop_back();
    if (!put.has(t)) continue;
    for (int q = 0; q < 4; q++) {
      const int i = t.i + (q == 0 ? 1 : q == 1 ? -1 : 0), j = t.j + (q == 2 ? 1 : q == 3 ? -1 : 0);
      for (int l = t.level + 2; l <= top; l++) {
        const int a = i >> (l - t.level), b = j >> (l - t.level);
        if (!put.drop({l, a, b})) continue;
        for (int c = 0; c < 4; c++) {
          const Tile n{l - 1, a * 2 + (c & 1), b * 2 + (c >> 1)};
          if (!out(n.level, n.i, n.j)) put.put(n), work.push_back(n);
        }
        // (that may not have been enough for this one)
        work.push_back(t);
        break;
      }
    }
  }
  return put.list();
}

namespace {
/** Vertices past those of the lattice: cut edges, floors, skirts. Each of a skirt knows which it hangs from and has its cover; the others have their own. */
struct More { List<double> at, way, morph; List<int> from; };
/** What hangs at an edge of a tile against the levels it may lie beside: how much lower than this one's edge theirs runs. */
double crack(const Land& land, const Tile& t, const Shared<F32>& own, const Floats* over, int side) {
  const int m = LATTICE + 1, i0 = t.i * LATTICE, j0 = t.j * LATTICE, last = side & 1 ? LATTICE : 0;
  const bool down = side > 1;
  const auto mine = [&](int q) -> double { return own[down ? q * m + last : last * m + q]; };
  double most = 0;
  if (over) for (int q = 0; q < m; q++) most = max(most, mine(q) - (*over)[down ? q * m + last : last * m + q]);
  if (t.level) {
    const int n = 2 * LATTICE + 1;
    const Floats fine = down ? land::latticeOf(land, t.level - 1, 2 * (i0 + last), 2 * j0, 1, n) : land::latticeOf(land, t.level - 1, 2 * i0, 2 * (j0 + last), n, 1);
    for (int q = 0; q < n; q++) most = max(most, (q & 1 ? (mine(q >> 1) + mine((q >> 1) + 1)) / 2 : mine(q >> 1)) - fine[q]);
  }
  return most;
}
/** The height each point of a tile has on the triangles of the next level up. */
Floats above(const Land& land, const Tile& t) {
  const Shared<F32> f = land::rimmedOf(land, {t.level + 1, t.i >> 1, t.j >> 1});
  const int m = LATTICE + 1, a = (t.i & 1) * (LATTICE / 2) + 1, b = (t.j & 1) * (LATTICE / 2) + 1;
  Floats out(m * m);
  for (int j = 0, k = 0; j < m; j++)
    for (int i = 0; i < m; i++, k++) {
      const int q = (b + (j >> 1)) * RIMMED + a + (i >> 1);
      out[k] = i & 1 ? (j & 1 ? (f[q + 1] + f[q + RIMMED]) / 2 : (f[q] + f[q + 1]) / 2) : j & 1 ? (f[q] + f[q + RIMMED]) / 2 : double(f[q]);
    }
  return out;
}
/** The triangles of a tile nothing cuts. */
const List<uint32_t>& plain() {
  static const List<uint32_t> whole = [] {
    List<uint32_t> l;
    l.reserve(LATTICE * LATTICE * 6);
    const int m = LATTICE + 1;
    for (int j = 0; j < LATTICE; j++) for (int i = 0; i < LATTICE; i++) {
      const uint32_t a = j * m + i;
      append(l, std::array<uint32_t, 6>{a, a + m, a + 1, a + 1, a + m, a + m + 1});
    }
    return l;
  }();
  return whole;
}
bool onEdge(double a, double b, double side) { return abs(a - side) < 1e-6 && abs(b - side) < 1e-6; }
bool isPit(const Done& d) { return d.laid->work.is.is<work::Pit>(); }
const Str& wallOf(const Work& w) { const auto* l = w.as<work::Level>(); return l ? *l->wall : *w.as<work::Pool>()->wall; }

/** Metres along a ring from its first point to a place on it. */
double alongRing(const Doubles& r, double x, double z) {
  double best = INF, gone = 0, at = 0;
  for (std::size_t n = r.size(), i = 0; i < n; i += 2) {
    const double ax = r[i], az = r[i + 1], dx = r[(i + 2) % n] - ax, dz = r[(i + 3) % n] - az, l2 = dx * dx + dz * dz, l = sqrt(l2), t = l2 > 0 ? min(1, max(0, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < best - 1e-9) best = d, at = gone + l * t;
    gone += l;
  }
  return at;
}
/** Upright faces of one surface. */
class WallSink {
  List<double> position, normal, uv, morph;
  List<uint32_t> index;

 public:
  /** Between a floor at `y` and what lies past its edge from p to q (its height there, and at the next level up), seen from the lower side. */
  void face(const Doubles& ring, double px, double pz, double qx, double qz, double nx, double nz, double y, const V2& p, const V2& q) {
    const double dp = p[0] - y, dq = q[0] - y;
    if (abs(dp) < 1e-3 && abs(dq) < 1e-3) return;
    if (dp * dq < -1e-9) {
      // the ground goes through the floor's height here: two faces, each its own way
      const double t = dp / (dp - dq), mx = px + (qx - px) * t, mz = pz + (qz - pz) * t;
      const V2 mid{y, p[1] + (q[1] - p[1]) * t};
      face(ring, px, pz, mx, mz, nx, nz, y, p, mid), face(ring, mx, mz, qx, qz, nx, nz, y, mid, q);
      return;
    }
    const bool holds = dp + dq < 0;
    const double way = holds ? 1 : -1, SINK = 0.25;
    const uint32_t first = static_cast<uint32_t>(position.size() / 3);
    const auto side = [&](double x, double z, const V2& h) {
      const double u = alongRing(ring, x, z), top = holds ? y : h[0], foot = (holds ? h[0] : y) - SINK, topM = holds ? y : h[1], footM = (holds ? h[1] : y) - SINK;
      append(position, std::array{x, top, z, x, foot, z}), append(uv, std::array{u, top, u, foot}), append(morph, std::array{topM, footM});
      for (int e = 0; e < 2; e++) append(normal, P3{nx * way, 0, nz * way});
    };
    side(px, pz, p), side(qx, qz, q);
    // (p to q with the way out to the right)
    append(index, holds ? std::array<uint32_t, 6>{first, first + 1, first + 2, first + 2, first + 1, first + 3} : std::array<uint32_t, 6>{first, first + 2, first + 1, first + 2, first + 3, first + 1});
  }
  Buffers buffers() const {
    Buffers b;
    b.position = Floats(position.begin(), position.end()), b.normal = Floats(normal.begin(), normal.end()), b.color = Floats(position.size(), F32(1)), b.uv = Floats(uv.begin(), uv.end()), b.morph = Floats(morph.begin(), morph.end()), b.index = index;
    return b;
  }
};
/** How much light the country round a place lets come to it, as a tint: the foot of a gorge is darker than a down. */
Floats lit(const Land& land, const Floats& position) {
  Floats out(position.size());
  for (std::size_t k = 0; k < out.size(); k += 3) {
    const Land& on = landAt(land, position[k], position[k + 2]);
    const Shared<uint8_t>& open = on.open;
    const double u = min(on.nx - 1.001, max(0, (position[k] + on.model->size[0] / 2) / on.cell)), v = min(on.nz - 1.001, max(0, (position[k + 2] + on.model->size[1] / 2) / on.cell));
    const int i = toInt(u), j = toInt(v), q = j * on.nx + i;
    const double a = u - i, b = v - j, sky = (open[q] * (1 - a) + open[q + 1] * a) * (1 - b) + (open[q + on.nx] * (1 - a) + open[q + on.nx + 1] * a) * b;
    out[k] = out[k + 1] = out[k + 2] = 0.55 + (0.45 * sky) / 255;
  }
  return out;
}
/** Surfaces a place has at the most (`Cover`). */
constexpr int MOST = 4;
/** Surfaces that were laid somewhere in a box. */
std::set<int> builtIn(const Land& land, const Rect& box) {
  std::set<int> out;
  for (const auto& l : land.laid) {
    Str id;
    if (const auto* w = l->work.as<work::Way>()) id = w->surface;
    else if (const auto* w = l->work.as<work::Lay>()) id = w->surface;
    else if (const auto* w = l->work.as<work::Channel>()) id = w->surface ? *w->surface : "mud";
    if (!id.empty() && meets(l->box, box)) if (const int* at = surface::SURFACE_AT().find(id)) out.insert(*at);
  }
  return out;
}
/**
 * What lies at every vertex, as shares of eight surfaces: of what was `built` there, however little of the tile it is (a yard is not to be pasture from
 * afar), and those that matter most. The last vertices hang from others (`from`, -1 for none) and have what those have. `exact`: they lie on the ground as it is, and not pressed down round a brook.
 */
struct Shares8 { Bytes share; List<Str> palette; };
Shares8 shares(const Land& land, const Floats& position, const List<int>& from, double wide, bool exact, const std::set<int>& built, const Now* now) {
  const int n = static_cast<int>(position.size()) / 3, M = n - static_cast<int>(from.size()), S = static_cast<int>(surface::SURFACE_IDS().size());
  Doubles weight(S);
  land::CoverOptions o;
  o.wide = wide, o.now = now;
  Bytes ids(n * MOST);
  Floats much(n * MOST);
  for (int k = 0; k < n; k++) {
    const double x = position[k * 3], z = position[k * 3 + 2];
    const int at = k * MOST, hangs = k < M ? -1 : from[k - M];
    if (hangs >= 0) {
      for (int q = 0; q < MOST; q++) ids[at + q] = ids[hangs * MOST + q], much[at + q] = much[hangs * MOST + q];
      continue;
    }
    if (exact) o.y = double(position[k * 3 + 1]);
    const auto c = land::coverAt(landAt(land, x, z), x, z, o);
    // (by the square, so that a path across a field counts for more than a trace of everything everywhere)
    for (int q = 0; q < static_cast<int>(c.ids.size()); q++) ids[at + q] = static_cast<uint8_t>(c.ids[q]), much[at + q] = c.shares[q], weight[c.ids[q]] += c.shares[q] * c.shares[q];
  }
  using Heavy = std::pair<int, double>;
  const auto heavy = [](const Heavy& a, const Heavy& b) { return either(b.second - a.second, a.first - b.first); };
  List<Heavy> there;
  for (int id = 0; id < S; id++) if (weight[id] > 0) there.push_back({id, weight[id]});
  sort(there, heavy);
  const List<Heavy> first = slice(filter(there, [&](const Heavy& v) { return built.count(v.first) > 0; }), 0, 6);
  List<Heavy> top = first;
  append(top, slice(filter(there, [&](const Heavy& v) { return !includes(first, v); }), 0, 8 - static_cast<int>(first.size())));
  sort(top, heavy);
  List<int> slot(S, -1);
  for (std::size_t q = 0; q < top.size(); q++) slot[top[q].first] = static_cast<int>(q);
  Shares8 out;
  out.share = Bytes(n * 8);
  for (int k = 0; k < n; k++) {
    double all = 0, left = 255;
    int big = 0;
    std::array<double, 8> part{};
    for (int q = k * MOST; q < (k + 1) * MOST; q++) if (much[q] > 0 && slot[ids[q]] >= 0) part[slot[ids[q]]] += much[q], all += much[q];
    for (int q = 0; q < 8; q++) {
      const double b = all > 0 ? min(left, round((part[q] / all) * 255)) : 0;
      out.share[k * 8 + q] = toByte(b), left -= b;
      if (part[q] > part[big]) big = q;
    }
    out.share[k * 8 + big] = toByte(out.share[k * 8 + big] + left);
  }
  out.palette = map(top, [](const Heavy& v) { return surface::SURFACE_IDS()[v.first]; });
  return out;
}
}  // namespace

GroundLaid groundLaid(const Land& land, const Tile& tile, const GroundOptions& o) {
  const int m = LATTICE + 1, M = m * m;
  const double s = land::stepOf(land, tile);
  const Shared<F32> heights = land::tileOf(land, tile), rim = land::rimmedOf(land, tile);
  const Rect rect = tileRect(land, tile);
  const double x0 = rect[0], z0 = rect[1];
  Floats up;
  if (tile.level < topLevel(land, o.past)) up = above(land, tile);
  const Floats* over = up.empty() ? nullptr : &up;
  const V2 half = o.past ? aroundOf(land) : V2{land.model->size[0] / 2, land.model->size[1] / 2};
  const double hx = half[0], hz = half[1];
  More more;
  const List<const Done*> cuts = land::cutsIn(land, rect);
  Floats ways(M * 3);
  for (int j = 0, k = 0; j < m; j++)
    for (int i = 0; i < m; i++, k++) {
      const int q = (j + 1) * RIMMED + i + 1;
      const double dx = (rim[q + 1] - rim[q - 1]) / (2 * s), dz = (rim[q + RIMMED] - rim[q - RIMMED]) / (2 * s), l = sqrt(dx * dx + 1 + dz * dz);
      ways[k * 3] = -dx / l, ways[k * 3 + 1] = 1 / l, ways[k * 3 + 2] = -dz / l;
    }
  const bool outside = rect[0] < -hx || rect[1] < -hz || rect[2] > hx || rect[3] > hz;
  const auto gone = [&](int i, int j) { return outside && (abs(x0 + (i + 0.5) * s) > hx || abs(z0 + (j + 0.5) * s) > hz); };
  List<uint32_t> index;
  Named<WallSink> walls;
  List<int> edges;
  const auto add = [&](double x, double y, double z, double nx, double ny, double nz, double morph, int from = -1) {
    append(more.at, P3{x, y, z}), append(more.way, P3{nx, ny, nz}), more.morph.push_back(morph), more.from.push_back(from);
    return M + static_cast<int>(more.morph.size()) - 1;
  };
  /** The upright face along an edge of a floor, where what lies past it is higher or lower. The pieces go round to the left, so the way out of one is to the right. */
  const auto wall = [&](const Done& by, double y, double px, double pz, double qx, double qz, Call<V2(double, double)> ground) {
    const double l = sqrt((qx - px) * (qx - px) + (qz - pz) * (qz - pz));
    if (l < 1e-6) return;
    const double nx = -(qz - pz) / l, nz = (qx - px) / l;
    const Done* past = cutAt(cuts, (px + qx) / 2 + nx * 1e-4, (pz + qz) / 2 + nz * 1e-4);
    if (past == &by || (past && isPit(*past))) return;
    const double there = past ? floorOf(*past) : 0;
    const auto other = [&](double x, double z) { return past ? V2{there, there} : ground(x, z); };
    // (of two floors side by side the higher one has the wall)
    if (past && there >= y) return;
    const V2 p = other(px, pz), q = other(qx, qz);
    walls[wallOf(by.laid->work)].face(by.ring, px, pz, qx, qz, nx, nz, y, p, q);
  };
  // (0 as it lies, 1 an outline goes through it, 2 not there, 3 a floor)
  Bytes state;
  if (cuts.empty() && !outside) index = plain();
  else {
    state = Bytes(LATTICE * LATTICE);
    const auto list = [&](std::initializer_list<int> l) { for (const int v : l) index.push_back(static_cast<uint32_t>(v)); };
    for (const Done* d : cuts) squaresOn(d->ring, x0, z0, s, state);
    for (int j = 0; j < LATTICE; j++)
      for (int i = 0; i < LATTICE; i++) {
        const int q = j * LATTICE + i, a = j * m + i, b = a + 1, c = a + m, d = c + 1;
        if (gone(i, j)) {
          state[q] = 2;
          continue;
        }
        if (state[q] == 0) {
          const Done* by = cuts.empty() ? nullptr : cutAt(cuts, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s);
          if (!by) list({a, c, b, b, c, d});
          else if (isPit(*by)) state[q] = 2;
          else {
            const double y = floorOf(*by);
            int v[4];
            for (int e = 0; e < 4; e++) v[e] = add(x0 + (i + (e & 1)) * s, y, z0 + (j + (e >> 1)) * s, 0, 1, 0, y);
            list({v[0], v[2], v[1], v[1], v[2], v[3]}), state[q] = 3;
            // (a side of the tile that runs over a floor hangs from the floor)
            const auto edge = [&](int f, int g) { edges.push_back(v[f]), edges.push_back(v[g]); };
            if (i == 0) edge(0, 2);
            if (j == LATTICE - 1) edge(2, 3);
            if (i == LATTICE - 1) edge(3, 1);
            if (j == 0) edge(1, 0);
          }
          continue;
        }
        for (const auto& t : {std::array{a, c, b}, std::array{b, c, d}}) {
          V2 p[3];
          for (int e = 0; e < 3; e++) p[e] = {x0 + (t[e] % m) * s, z0 + (t[e] / m) * s};
          const double ax = p[0][0], az = p[0][1], ux = p[1][0] - ax, uz = p[1][1] - az, vx = p[2][0] - ax, vz = p[2][1] - az, det = ux * vz - uz * vx;
          const auto mix = [&](const Floats& f, int w, int c, double x, double z) {
            const double e = ((x - ax) * vz - (z - az) * vx) / det, g = ((z - az) * ux - (x - ax) * uz) / det, y = f[t[0] * w + c];
            return y + (f[t[1] * w + c] - y) * e + (f[t[2] * w + c] - y) * g;
          };
          for (const List<double>& poly : splitBy({p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1]}, cuts)) {
            const int n = static_cast<int>(poly.size()) / 2;
            double cx = 0, cz = 0;
            for (int e = 0; e < n; e++) cx += poly[e * 2] / n, cz += poly[e * 2 + 1] / n;
            const Done* by = cutAt(cuts, cx, cz);
            if (by && isPit(*by)) continue;
            const double y = by ? floorOf(*by) : 0;
            List<int> v;
            for (int e = 0; e < n; e++) {
              const double x = poly[e * 2], z = poly[e * 2 + 1];
              if (by) v.push_back(add(x, y, z, 0, 1, 0, y));
              else {
                const int corner = findIndex(p, [&](const V2& r) { return r[0] == x && r[1] == z; });
                v.push_back(corner >= 0 ? t[corner] : add(x, mix(heights, 1, 0, x, z), z, mix(ways, 3, 0, x, z), mix(ways, 3, 1, x, z), mix(ways, 3, 2, x, z), over ? mix(*over, 1, 0, x, z) : 0));
              }
            }
            for (int e = 1; e + 1 < n; e++) list({v[0], v[e], v[e + 1]});
            for (int e = 0; e < n; e++) {
              const int f = (e + 1) % n;
              const double px = poly[e * 2], pz = poly[e * 2 + 1], qx = poly[f * 2], qz = poly[f * 2 + 1];
              if (onEdge(px, qx, rect[0]) || onEdge(px, qx, rect[2]) || onEdge(pz, qz, rect[1]) || onEdge(pz, qz, rect[3])) edges.push_back(v[e]), edges.push_back(v[f]);
              if (by) wall(*by, y, px, pz, qx, qz, [&](double x, double z) { return V2{mix(heights, 1, 0, x, z), over ? mix(*over, 1, 0, x, z) : 0}; });
            }
          }
        }
      }
  }
  // the skirt: along each side of the tile, from the points that ground ends on
  List<uint32_t> hang, tris;
  if (!(o.skirt && *o.skirt == 0)) {
    const auto drop = [&](int k, double by) {
      if (k < M) return add(x0 + (k % m) * s, heights[k] - by, z0 + (k / m) * s, ways[k * 3], ways[k * 3 + 1], ways[k * 3 + 2], (over ? double((*over)[k]) : 0) - by, k);
      const int e = k * 3 - M * 3;
      return add(more.at[e], more.at[e + 1] - by, more.at[e + 2], more.way[e], more.way[e + 1], more.way[e + 2], more.morph[k - M] - by, k);
    };
    const auto six = [](List<uint32_t>& to, int a, int b, int c, int d, int e, int f) { for (const int v : {a, b, c, d, e, f}) to.push_back(static_cast<uint32_t>(v)); };
    double by[4];
    for (int side = 0; side < 4; side++) by[side] = o.skirt ? *o.skirt : 0.1 + 1.05 * crack(land, tile, heights, over, side);
    const double of[4] = {z0, z0 + LATTICE * s, x0, x0 + LATTICE * s};
    for (int side = 0; side < 4; side++) {
      const bool down = side > 1, flip = side == 1 || side == 2;
      const int last = side & 1 ? LATTICE : 0;
      const auto at = [&](int q) { return down ? q * m + last : last * m + q; };
      int was = -1;
      for (int q = 0; q < LATTICE; q++) {
        const int i = down ? min(last, LATTICE - 1) : q, j = down ? q : min(last, LATTICE - 1);
        if (!state.empty() && state[j * LATTICE + i] != 0) {
          was = -1;
          continue;
        }
        if (was < 0) was = drop(at(q), by[side]);
        const int a = at(q), b = at(q + 1), c = was, d = was = drop(b, by[side]);
        flip ? six(tris, a, c, b, b, c, d) : six(tris, a, b, c, b, d, c);
      }
      // (and where an outline comes to the side, from what is left there)
      for (std::size_t e = 0; e < edges.size(); e += 2) {
        const int a = edges[e], b = edges[e + 1];
        const auto value = [&](int k) { return k < M ? (down ? x0 + (k % m) * s : z0 + (k / m) * s) : more.at[(k - M) * 3 + (down ? 0 : 2)]; };
        if (abs(value(a) - of[side]) > 1e-6 || abs(value(b) - of[side]) > 1e-6) continue;
        const int c = drop(a, by[side]), d = drop(b, by[side]);
        six(hang, a, c, b, b, c, d);
      }
    }
  }
  const int E = static_cast<int>(more.morph.size()), total = M + E;
  Buffers b;
  b.position = Floats(total * 3), b.normal = std::move(ways), b.normal.resize(total * 3), b.uv = Floats(total * 2);
  Floats& position = b.position;
  for (int j = 0, k = 0; j < m; j++) for (int i = 0; i < m; i++, k++) position[k * 3] = x0 + i * s, position[k * 3 + 1] = heights[k], position[k * 3 + 2] = z0 + j * s;
  // (those on a cut edge are means of three)
  for (std::size_t k = 0; k < more.way.size(); k += 3) {
    const double l = sqrt(more.way[k] * more.way[k] + more.way[k + 1] * more.way[k + 1] + more.way[k + 2] * more.way[k + 2]);
    for (int c = 0; c < 3; c++) more.way[k + c] /= l;
  }
  for (int k = 0; k < E * 3; k++) position[M * 3 + k] = more.at[k], b.normal[M * 3 + k] = more.way[k];
  Floats morph = over ? *over : heights.list();
  morph.resize(total);
  for (int k = M; k < total; k++) morph[k] = over ? more.morph[k - M] : double(position[k * 3 + 1]);
  b.morph = std::move(morph);
  for (int k = 0; k < total; k++) b.uv[k * 2] = position[k * 3], b.uv[k * 2 + 1] = position[k * 3 + 2];
  append(index, tris), append(index, hang);
  Shares8 lies = shares(land, position, more.from, s, tile.level == 0, builtIn(land, rect), o.now);
  b.color = lit(land, position), b.share = std::move(lies.share);
  if (o.crown) {
    b.crown = Bytes(total * 2);
    for (int k = 0; k < total; k++) {
      const V2 c = o.crown(position[k * 3], position[k * 3 + 2]);
      (*b.crown)[k * 2] = toByte(min(255, max(0, round(c[0] * 255)))), (*b.crown)[k * 2 + 1] = toByte(min(255, max(0, round((c[1] / 40) * 255))));
    }
  }
  const Str name = std::to_string(tile.level) + "/" + std::to_string(tile.i) + "/" + std::to_string(tile.j);
  GroundLaid out;
  out.mesh.triangles = static_cast<int>(index.size() / 3), out.mesh.lod = tile.level;
  b.index = std::move(index);
  Paint ground;
  ground.color = lies.palette.empty() ? "#808080" : surface::surfaceInfo(lies.palette[0]).color, ground.kind = "ground";
  out.mesh.paints["ground"] = ground;
  Group g{"ground/" + name, "ground", {}, std::move(lies.palette)};
  g.parts["ground"] = std::move(b);
  out.mesh.groups.push_back(std::move(g));
  if (!walls.empty()) {
    Group w{"walls/" + name, "ground", {}, {}};
    for (const auto& [id, sink] : walls) {
      Paint p;
      p.color = surface::surfaceInfo(id).color, p.varies = surface::surfaceInfo(id).varies, p.kind = "matte", p.surface = id;
      Buffers part = sink.buffers();
      out.mesh.triangles += static_cast<int>(part.index->size() / 3), w.parts[id] = std::move(part), out.mesh.paints[id] = p;
    }
    out.mesh.groups.push_back(std::move(w));
  }
  out.from = std::move(more.from);
  return out;
}

}  // namespace env::mesh
