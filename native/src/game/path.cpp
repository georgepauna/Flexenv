#include "path.h"
#include "../land/sample.h"
#include "bodies.h"
#include "footing.h"
#include "going.h"
#include "heap.h"
#include "reach.h"
#include "squares.h"

namespace env::game {
using land::groundAt, land::openAt, land::waterAt;

namespace {
/** Points of the ground to a metre and along the side of a square; how tall a body is taken to be; how far a point is moved to be clear, and what is kept clear beside the radius. */
constexpr int PER = 2, SIDE = CELL * PER, POINTS = SIDE * SIDE;
constexpr double HEAD = 1.8, ASIDE = 0.3, SPARE = 0.04;
/** Within so many metres of the nearest solid it is looked at closely; and nobody goes so near to where the ground falls off sheer. */
constexpr double NEAR = 0.45, EDGE = 0.15;
/** A body that was stopped by something stands as near to it as it is wide, by rounding a hair nearer. */
constexpr double HAIR = 0.01, ANKLE = 0.15;
constexpr double SIDES[2] = {-1, 1};
constexpr V2 AROUND[8] = {{1, 0}, {0, 1}, {-1, 0}, {0, -1}, {0.71, 0.71}, {-0.71, 0.71}, {-0.71, -0.71}, {0.71, -0.71}};
/** Sixteen ways round, near enough. */
constexpr V2 WAYS[16] = {{1, 0}, {0, 1}, {-1, 0}, {0, -1}, {0.71, 0.71}, {-0.71, 0.71}, {-0.71, -0.71}, {0.71, -0.71}, {0.92, 0.38}, {0.38, 0.92}, {-0.38, 0.92}, {-0.92, 0.38}, {-0.92, -0.38}, {-0.38, -0.92}, {0.38, -0.92}, {0.92, -0.38}};
/** Thirty-two ways round. */
const std::array<V2, 32>& FINE() {
  static const std::array<V2, 32> all = [] {
    std::array<V2, 32> of{};
    for (int i = 0; i < 32; i++) of[i] = {cos((i * PI) / 16), sin((i * PI) / 16)};
    return of;
  }();
  return all;
}
/** Ground no steeper than one climbs over a few metres is so much steeper in places over half a one, and more so across the way one goes. */
constexpr double ROUGH = 1.05, ASLANT = 1.5;
/** What is just a step high is a step from one side and not from the other: only so much less is counted on. */
constexpr double SURE = 0.03;
/** How much rather a way is gone on with than another begun: what that leaves crooked is pulled tight. */
constexpr double EAGER = 1.15;
/** How far the ground may rise in the last half metre and more of a line that is gone over. */
constexpr double LEAP = 0.5;

/** A square of ground as a body of one width finds it. */
struct Square {
  /** Where one stands at each point, moved clear of what is near, and how high. */
  Floats x, z, y, slope;
  /** How deep water feels there, and how high it stands. */
  Floats deep, level;
  /** 0 nothing is near, 1 something is, 2 no body can stand here. */
  Bytes tight;
  Bodies solids;
  /** The faces of pits and walls: from above there is a drop past them. */
  List<BodyPtr> drops;
};
using SquarePtr = std::shared_ptr<const Square>;
/** The ground for one width of body, square by square as it is come to; and for the solids that were handed over with it. */
struct Field {
  double radius = 0;
  Shared<Collider> solids;
  Squares<SquarePtr> squares;
};
constexpr std::size_t FIELDS_KEPT = 3, SQUARES = 2000;
struct Alone { List<std::shared_ptr<Field>> list; };
struct Furnished { List<std::shared_ptr<Field>> list; };
std::shared_ptr<Field> fieldOf(const Land& land, double radius, const Shared<Collider>& solids) {
  auto& list = solids.empty() ? land.side.keep<Alone>([] { return Alone{}; }).list : land.side.keep<Furnished>([] { return Furnished{}; }).list;
  if (const auto* f = find(list, [&](const auto& q) { return q->radius == radius && q->solids.same(solids); })) return *f;
  auto f = std::make_shared<Field>();
  f->radius = radius, f->solids = solids, list.push_back(f);
  if (list.size() > FIELDS_KEPT) list.erase(list.begin());
  return f;
}
/** The game's own solids by the squares they come near. */
struct Sorted { std::unordered_map<int64_t, List<BodyPtr>> by; };
const Sorted& sortedOf(const Shared<Collider>& solids) {
  return solids.side().keep<Sorted>([&] {
    Sorted m;
    for (const Collider& c : solids) if (c.role != "floor" && c.role != "step") for (const BodyPtr& b : bodiesFrom(c.solid)) {
      const Rect& box = b->box;
      for (int i = static_cast<int>(floor((box[0] - CLOSE) / CELL)); i <= floor((box[2] + CLOSE) / CELL); i++) for (int j = static_cast<int>(floor((box[1] - CLOSE) / CELL)); j <= floor((box[3] + CLOSE) / CELL); j++) m.by[squareKey(i, j)].push_back(b);
    }
    return m;
  });
}
/** How far the nearest is of what stands in the way of a body whose feet are at `y`, and the way out of that. */
Off clearOf(const List<BodyPtr>& solids, double x, double z, double y, double by, double step, double head) {
  Off best{INF, 0, 0};
  for (const BodyPtr& p : solids) {
    const Body& b = *p;
    if (x < b.box[0] - by || x > b.box[2] + by || z < b.box[1] - by || z > b.box[3] + by || b.foot >= head || topOf(b, x, z) <= y + step) continue;
    if (const Off off = offBody(b, x, z); off.far < best.far) best = off;
  }
  return best;
}
Off clearOf(const List<BodyPtr>& solids, double x, double z, double y, double by, double step = STEP - SURE) { return clearOf(solids, x, z, y, by, step, y + HEAD); }
/** Moves a place out of what is nearer to it than `need`, and gives where that is and how far off the nearest still is. */
struct Spot { double x = 0, z = 0, y = 0, far = 0; };
Spot aside(const List<BodyPtr>& solids, double x, double z, double y, double need, Call<double(double x, double z)> floor) {
  Off off = clearOf(solids, x, z, y, need + NEAR);
  for (int pass = 0; off.far < need && pass < 4; pass++) {
    x += off.x * (need - off.far + 0.005), z += off.z * (need - off.far + 0.005), y = floor(x, z);
    off = clearOf(solids, x, z, y, need + NEAR);
  }
  return {x, z, y, off.far};
}
Square survey(const Land& land, double radius, int i, int j, const List<BodyPtr>* more) {
  Square s{.x = Floats(POINTS), .z = Floats(POINTS), .y = Floats(POINTS), .slope = Floats(POINTS), .deep = Floats(POINTS), .level = Floats(POINTS), .tight = Bytes(POINTS), .solids = bodiesAt(land, (i + 0.5) * CELL, (j + 0.5) * CELL)};
  s.drops = filter(*s.solids, [](const BodyPtr& b) { return b->solid.role == "wall" && b->top - b->foot > STEP; });
  if (more) { List<BodyPtr> all = *s.solids; append(all, *more), s.solids = std::make_shared<const List<BodyPtr>>(std::move(all)); }
  const List<BodyPtr>& solids = *s.solids;
  const auto at = [](int a, int of) { return of * CELL + (a + 0.5) / PER; };
  const Going& g = goingOf(land);
  const bool wet = g.shore[pointAt(g, (i + 0.5) * CELL, (j + 0.5) * CELL)] < CELL + g.cell * 2;
  const double need = radius + SPARE;
  constexpr int W = SIDE + 2;
  std::array<double, W * W> rows{};
  for (int b = 0; b < W; b++) for (int a = 0; a < W; a++) rows[b * W + a] = groundAt(land, at(a - 1, i), at(b - 1, j));
  // (down into a pit it goes by its edge, which is looked at by itself: it makes no slope of the ground beside a stair that comes up out of it)
  const bool pits = some(land.laid, [&](const auto& l) { return l->work.template as<work::Pit>() && meets(l->box, {double(i * CELL - 1), double(j * CELL - 1), double((i + 1) * CELL + 1), double((j + 1) * CELL + 1)}); });
  const auto step = [&](int q, double h, int a, int b) { return pits && openAt(land, at(a, i), at(b, j)) ? 0 : abs(rows[q] - h) * PER; };
  for (int b = 0; b < SIDE; b++) for (int a = 0; a < SIDE; a++) {
    const int k = b * SIDE + a, q = (b + 1) * W + a + 1;
    const double h = rows[q], x0 = at(a, i), z0 = at(b, j);
    const bool open = pits && openAt(land, x0, z0);
    const double dx = open ? 0 : min(step(q - 1, h, a - 1, b), step(q + 1, h, a + 1, b)), dz = open ? 0 : min(step(q - W, h, a, b - 1), step(q + W, h, a, b + 1));
    double x = x0, z = z0, y = !solids.empty() ? floorAt(land, x, z, h) : h;
    // (how steep it is by the gentler of two sides, so that the foot and the brow of a ledge are the level ground they are)
    s.slope[k] = sqrt(dx * dx + dz * dz);
    if (!solids.empty()) {
      if (clearOf(solids, x, z, h, need + NEAR, 0).far < need + NEAR) {
        const Spot p = aside(solids, x, z, y, need, [&](double u, double v) { return floorAt(land, u, v, groundAt(land, u, v)); });
        x = p.x, z = p.z, y = p.y, s.tight[k] = p.far < need || len(x - x0, z - z0) > ASIDE ? 2 : 1;
      } else if (some(s.drops, [&](const BodyPtr& d) { return offBody(*d, x, z).far < NEAR; })) s.tight[k] = 1;
    }
    // (on the low side of a slope the floor of a pit stands over the ground beside it, with no face to it)
    if (pits && !s.tight[k]) s.tight[k] = 1;
    if (wet) if (const Opt<Water> w = waterAt(land, x, z)) s.level[k] = w->level, s.deep[k] = felt(max(0, w->level - y), len(w->flow[0], w->flow[1]));
    s.x[k] = x, s.z[k] = z, s.y[k] = y;
  }
  return s;
}

/** The floors one could come to at a place: a height for one of the game's own, none for the ground. */
struct Storeys {
  std::array<Opt<double>, 2> all;
  int n = 1;
  const Opt<double>* begin() const { return all.data(); }
  const Opt<double>* end() const { return all.data() + n; }
};
/** One question: what may be gone over by whom. */
class Walk {
  std::shared_ptr<Field> field;
  const Sorted* solids;
  /** The square that was asked for last. */
  int64_t lastKey = -1;
  SquarePtr last;
  /** How high somebody has come who goes a hand's breadth to each side of a line. */
  std::array<double, 2> lanes{};

 public:
  const Land& land;
  const double radius, steepest, wade;
  const Floors& own;
  /** It goes on the water where it cannot stand, whatever the bed is like. */
  const bool swims;
  /** What the last question about a place found: how high one stands there and how deep in water, and whether something is near or it is steep, and whether that is a floor of the game's own. */
  double y = 0, deep = 0;
  bool close = false, laid = false;
  /** The straight way, if it is to go no farther aside of that than so much. */
  Opt<Ring> straight;
  double most = INF;
  V2 goal;

  Walk(const Land& land, const PathOptions& o, const V2& goal) : land(land), radius(min(1, o.radius.value_or(0.3))), steepest(o.steepest.value_or(0.84)), wade(o.wade.value_or(WADE)), own(o.own), swims(wade > WADE), goal(goal) {
    field = fieldOf(land, radius, o.solids), solids = o.solids.empty() ? nullptr : &sortedOf(o.solids);
  }
  /** It stays what it is until another is asked for. */
  const SquarePtr& square(int i, int j) {
    const int64_t k = squareKey(i, j);
    if (k == lastKey) return last;
    if (const SquarePtr* s = field->squares.find(k)) last = *s;
    else {
      const List<BodyPtr>* more = nullptr;
      if (solids) if (const auto it = solids->by.find(k); it != solids->by.end()) more = &it->second;
      last = field->squares.put(k, std::make_shared<const Square>(survey(land, radius, i, j, more)), SQUARES);
    }
    lastKey = k;
    return last;
  }
  /** How high a floor of the game's own is at a place for a foot that comes from height `from`. */
  Opt<double> floorOf(double x, double z, double from) const {
    if (own) if (const Opt<Floor> f = own(x, z, from)) return f->y;
    return {};
  }
  /** The floors of the game's own that one could come to at a place from height `y` in half a metre, a stair being steeper than a step; none for the ground. */
  Storeys floors(double x, double z, double y) const {
    if (!own) return {};
    const Opt<double> a = floorOf(x, z, y), b = floorOf(x, z, y + LEAP);
    return {{a, b}, a == b ? 1 : 2};
  }
  /** Where one stands at the points of a square: on the ground, or on what floors the game has over it at about `y`. */
  void places(const Square& s, int i, int j, const Opt<double>& y, Floats& x, Floats& z) const {
    x = s.x, z = s.z;
    if (!own || !y || s.solids->empty()) return;
    for (int k = 0; k < POINTS; k++) {
      const double u = i * CELL + ((k % SIDE) + 0.5) / PER, v = j * CELL + ((k / SIDE) + 0.5) / PER;
      const Opt<double> f = floorOf(u, v, *y);
      // (by what is in the way of whoever comes up to it: on a stair from the tread below)
      if (!f || abs(*f - s.y[k]) <= STEP) continue;
      const Spot p = aside(*s.solids, u, v, *f - 0.2, radius + SPARE, [&](double a, double b) { return floorOf(a, b, *y).value_or(*f) - 0.2; });
      x[k] = p.x, z[k] = p.z;
    }
  }
  /** Whether a place is as near to the straight way as was asked, or no more than `more` farther. */
  bool within(double x, double z, double more = 0) const { return !straight || alongLine(*straight, x, z).far <= most + more; }

 private:
  /** Whether nothing is nearer to a place than the body is wide. */
  bool free(const Square& s, double x, double z, double y, double head) const { return clearOf(*s.solids, x, z, y, radius, STEP - SURE, head).far >= radius - HAIR; }
  /** Whether it stands so near to a drop that to one side of it there is none of the ground it stands on. */
  bool brink(const Square& s, double x, double z) const {
    return some(s.drops, [&](const BodyPtr& b) { return topOf(*b, x, z) <= y + STEP && offBody(*b, x, z).far < EDGE; }) && some(AROUND, [&](const V2& w) { return floorAt(land, x + w[0] * EDGE, z + w[1] * EDGE, y, nullptr, own) < y - STEP; });
  }
  /** Whether he meets a floor there that is too high to step onto, or goes under a stair that the body is on: nobody walks to the centimetre, but for where it is to go. */
  bool missed(double x, double z, double h, double u, double v) {
    if (len(x - goal[0], z - goal[1]) < 0.3) return false;
    for (int k = 0; k < 2; k++) {
      const double px = x + u * SIDES[k], pz = z + v * SIDES[k];
      const Opt<double> top = floorOf(px, pz, y);
      // (off the side of a stair he is down on the floor beside it, and of no more account until he is on it again)
      const double from = lanes[k] >= h - STEP ? lanes[k] : top.value_or(y);
      const Opt<double> a = from == y || (!top && !laid) ? top : floorOf(px, pz, from);
      const double now = a.value_or(laid ? from : y);
      if (now > from + STEP || (top && *top <= y + STEP && *top > now + STEP)) return true;
      // (nor so near to an open edge that he falls off)
      if (laid && lanes[k] >= h - STEP && (a ? *a : groundAt(land, px, pz)) < y - STEP) return true;
      lanes[k] = now;
    }
    return false;
  }

 public:
  /** Whether the body can stand at a place it comes to with its feet at `from`: before it is up on the low side of a rock, the high side may hold it off. */
  bool at(double x, double z, double from) {
    const int i = static_cast<int>(floor(x / CELL)), j = static_cast<int>(floor(z / CELL)), k = min(SIDE - 1, static_cast<int>(floor((z - j * CELL) * PER))) * SIDE + min(SIDE - 1, static_cast<int>(floor((x - i * CELL) * PER)));
    const Square& s = *square(i, j);
    // (its head is where the higher of two treads has it, and a tread over that, for who turns a little sooner: or it meets the wall over the opening of a cellar. Nor does it go where a stair comes down on its head: its next step might be up on that)
    if (const Opt<double> f = floorOf(x, z, from)) {
      laid = true, y = *f, deep = 0, close = true;
      return free(s, x, z, min(from, *f), max(from, *f) + HEAD + (abs(from - *f) > HAIR ? 0.2 : 0)) && !(floorOf(x, z, *f + HEAD - STEP * 2).value_or(-INF) > *f + STEP);
    }
    laid = false;
    const double h = groundAt(land, x, z);
    y = s.tight[k] ? floorAt(land, x, z, h) : h, deep = s.deep[k], close = s.tight[k] > 0 || s.slope[k] > steepest * 0.6;
    const bool floats = swims && deep > STEP;
    if (floats) y = max(y, s.level[k] - STEP);
    if (!((floats || s.slope[k] <= steepest * ASLANT) && s.deep[k] <= wade && abs(x) <= land.model->size[0] / 2 && abs(z) <= land.model->size[1] / 2)) return false;
    const double low = min(from, y);
    return !s.tight[k] || (free(s, x, z, low, low + HEAD) && !brink(s, x, z));
  }
  /** Whether it can go straight from one place to another, with its feet at `y` to begin with, and in no more than ankle-deep water unless it is to wade. */
  bool clear(double ax, double az, double y, double bx, double bz, bool wades) {
    const double l = len(bx - ax, bz - az);
    const int n = static_cast<int>(max(1, ceil(l * 4)));
    const double rise = max((steepest * ROUGH * 2 * l) / n, STEP), u = ((az - bz) / either(l, 1)) * 0.1, v = ((bx - ax) / either(l, 1)) * 0.1;
    double one = y, two = y, stairs = 0;
    bool near = true;
    /** The heights over the last half metre and more of the line. */
    std::array<double, 8> past;
    past.fill(y);
    if (own) for (int k = 0; k < 2; k++) {
      const double f = floorOf(ax + u * SIDES[k], az + v * SIDES[k], y).value_or(y);
      lanes[k] = f > y + STEP ? y : f;
    }
    for (int i = 1; i <= n; i++) {
      double h = one + stairs;
      // (where something is near, a stone that slopes may come to be more than a step high between two places that are looked at)
      for (int q = near ? 1 : 3; q <= 3; q++) {
        const double t = (i - 1 + q / 3.0) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!at(x, z, h) || abs(this->y - h) > STEP || (!wades && deep > ANKLE)) return false;
        if (!near && close) {
          near = true, q = 0;
          continue;
        }
        const int m = i * 3 + q;
        const double was = past[(m + 2) % 8];
        // (what the game itself has laid goes up as steep as it was built, step by step)
        for (int e = near ? 0 : 2; own && l != 0 && e >= 0; e--) if (missed(x - ((bx - ax) * e) / n / 3, z - ((bz - az) * e) / n / 3, h, u, v)) return false;
        if (laid) stairs += this->y - h;
        h = past[m % 8] = this->y;
        if (!near) past[(m - 1) % 8] = past[(m - 2) % 8] = one + stairs;
        // (whoever walks looks half a metre on, from wherever he is: there it may be the floor under a stair that he sees)
        if (h - was > max(rise, LEAP) && !(laid && floorAt(land, x, z, was, nullptr, own) - was <= LEAP + 0.08)) return false;
      }
      if (abs(h - stairs - two) > rise) return false;
      two = one, one = h - stairs, near = close;
    }
    return abs(one - y) <= max(steepest * ROUGH * l, STEP);
  }
  /** Whether a body that something is too near to, or that stands up on something, gets out of there to a place: as `keepOut` lets it, no nearer to anything than it is. */
  bool leaves(double ax, double az, double y, double bx, double bz) {
    const int n = static_cast<int>(ceil(len(bx - ax, bz - az) * 10));
    const double low = y;
    double free = -INF;
    for (int i = 0; i <= n; i++) {
      const double x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, h = floorAt(land, x, z, y, nullptr, own), far = min(radius, clearOf(*square(static_cast<int>(floor(x / CELL)), static_cast<int>(floor(z / CELL)))->solids, x, z, y, radius).far);
      if (h - y > STEP || h - low > LEAP || far < free - HAIR) return false;
      // (off the edge of what it stood on it is beside that)
      free = h < y - SURE ? -INF : far, y = h;
    }
    return true;
  }
};

using Points = std::unordered_set<int>;
/** The way about over the raster, as `reach` goes, or nothing; `shut` are points that turned out to let nobody through. */
Opt<Ring> about(const Walk& walk, const V2& from, const V2& to, const List<int>& starts, const Points& ends, const Points& shut) {
  const Land& land = walk.land;
  const Going &g = goingOf(land), &wild = wildGoing(land);
  const Bytes &bars = barsOf(land, g), &built = g.built;
  const Floats& high = g.high;
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, wade = walk.wade, rise = max(walk.steepest, STEP / cell);
  Floats cost(N, INF);
  Ints came(N, -1);
  Bytes done(N), holes(walk.own ? N : 0);
  Heap heap;
  const auto left = [&](int k) { return len(g.x0 + (k % nx) * cell - to[0], g.z0 + (k / nx) * cell - to[1]); };
  // (over a cellar goes a floor, and down into it a stair: there it is for the ground itself to say, close by)
  const auto over = [&](int k) {
    if (built[k] != BUILT || !walk.own) return false;
    if (!holes[k]) { const V2 p = spotOf(g, k); holes[k] = openAt(land, p[0], p[1]) && walk.floorOf(p[0], p[1], INF) ? 2 : 1; }
    return holes[k] == 2;
  };
  // (a bridge that is only taken to stand is none, unless the game has one there)
  const auto deep = [&](int k, double y) -> double {
    if (built[k] != BRIDGE && g.deep[k] <= wade) return 0;
    const V2 p = spotOf(g, k);
    return walk.floorOf(p[0], p[1], y) ? 0.0 : double(built[k] == BRIDGE ? wild.deep[k] : g.deep[k]);
  };
  for (const int k : starts) { const V2 p = spotOf(g, k); cost[k] = len(p[0] - from[0], p[1] - from[1]), heap.push(cost[k] + left(k), k); }
  while (heap.size()) {
    const int k = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    if (ends.count(k)) {
      Ring line;
      for (int q = k; q >= 0; q = came[q]) line.push_back(spotOf(g, q));
      std::reverse(line.begin(), line.end());
      return line;
    }
    const int i = k % nx, j = k / nx;
    for (int b = j > 0 ? -1 : 0; b <= (j < nz - 1 ? 1 : 0); b++) for (int a = i > 0 ? -1 : 0; a <= (i < nx - 1 ? 1 : 0); a++) {
      const int q = k + b * nx + a;
      const double d = a && b ? cell * 1.4142 : cell;
      if (done[q] || shut.count(q)) continue;
      const bool cellar = over(q) || over(k);
      const double up = cellar ? 0 : abs(high[q] - high[k]);
      if (up > rise * d || (!cellar && (b == 0 ? bars[a > 0 ? k : q] & 1 : a == 0 ? bars[b > 0 ? k : q] & 2 : a == b ? bars[a > 0 ? k : q] & 4 : bars[b > 0 ? k - 1 : k - nx] & 8))) continue;
      const double wet = deep(q, high[k]), steep = stands(g, q);
      // (what is nearly too steep over two metres is too steep in places over half a metre: rather by gentler ground)
      const double all = cost[k] + d * (1 + (0.6 * up) / d + (wet > ANKLE ? 1.5 : 0) + 6 * max(0, max(steep, up / d) / walk.steepest - 0.7));
      if (wet > wade || all >= cost[q] - 1e-3 || steep > walk.steepest) continue;
      const V2 p = spotOf(g, q);
      if (!walk.within(p[0], p[1], cell)) continue;
      cost[q] = all, came[q] = k, heap.push(all + left(q) * EAGER, q);
    }
  }
  return {};
}

/** What is known of the points of a square while one way is looked for. */
struct Visit {
  SquarePtr s;
  int i = 0, j = 0;
  /** Where one stands at each point: of the square, unless it is a floor of the game's own over that. */
  Floats x, z, cost, y;
  Ints came;
  /** Which stretch of the way about each is by, and how far on that still goes from there: -1 not asked yet, infinite too far from it. */
  std::vector<uint16_t> by;
  Floats left;
  Bytes done;
};
struct Stand { double x = 0, z = 0, y = 0; bool wet = false; };
/** What of the game's own floors is so much higher than another is gone over by itself, metres: no two treads of a stair are one, nor what is under them. */
constexpr double STOREY = 0.3;
/** From the first of a row of places to the last over the ground itself, no farther than `wide` from the row. Of a house every storey is gone over by itself. */
Opt<List<Stand>> over(Walk& walk, const List<Stand>& way, double wide) {
  const Stand &a = way.front(), &b = way.back();
  const int last = static_cast<int>(way.size()) - 1;
  // (each stays where it is when more are come to)
  std::deque<Visit> visits;
  std::unordered_map<int64_t, int> byKey;
  Heap heap;
  Floats rest(way.size());
  for (int i = last - 1; i >= 0; i--) rest[i] = rest[i + 1] + len(way[i + 1].x - way[i].x, way[i + 1].z - way[i].z);
  const auto visit = [&](int i, int j, const Opt<double>& y) {
    const int64_t key = (y ? static_cast<int64_t>(round(*y / STOREY)) * 2 + 1 : 0) * 4294967296 + squareKey(i, j);
    const auto [at, fresh] = byKey.try_emplace(key, static_cast<int>(visits.size()));
    if (fresh) {
      Visit v{.s = walk.square(i, j), .i = i, .j = j, .cost = Floats(POINTS, INF), .y = Floats(POINTS), .came = Ints(POINTS, -1), .by = std::vector<uint16_t>(POINTS), .left = Floats(POINTS, -1), .done = Bytes(POINTS)};
      walk.places(*v.s, i, j, y, v.x, v.z), visits.push_back(std::move(v));
    }
    return at->second;
  };
  /** Finds by which stretch of it a point is, one of those next to `by`. */
  const auto beside = [&](Visit& v, int k, int by) {
    const double x = v.x[k], z = v.z[k];
    int at = by;
    double far = INF, left = 0;
    for (int i = max(0, by - 3); i <= min(last - 1, by + 4); i++) {
      const double px = way[i].x, pz = way[i].z, ex = way[i + 1].x - px, ez = way[i + 1].z - pz, t = max(0, min(1, ((x - px) * ex + (z - pz) * ez) / either(ex * ex + ez * ez, 1))), d = (px + ex * t - x) * (px + ex * t - x) + (pz + ez * t - z) * (pz + ez * t - z);
      if (d < far) far = d, at = i, left = rest[i + 1] + (rest[i] - rest[i + 1]) * (1 - t);
    }
    v.by[k] = static_cast<uint16_t>(at), v.left[k] = far <= wide * wide && walk.within(x, z) ? left : INF;
  };
  const auto put = [&](int v, int k, double cost, double y, int came) {
    Visit& q = visits[v];
    q.cost[k] = cost, q.y[k] = y, q.came[k] = came, heap.push(cost + q.left[k] * EAGER, v * POINTS + k);
  };
  /** Whether the floor it has just come to is the one it was looked for on, or the next tread of it: a point that was moved off a wall may lie on that. */
  const auto there = [&](const Opt<double>& floor) { return floor ? walk.laid && abs(walk.y - *floor) < STEP : !walk.laid; };
  // (from every point about where it stands that it can go straight to)
  for (int e = -2; e <= 2; e++) for (int d = -2; d <= 2; d++) {
    const double x = a.x + double(d) / PER, z = a.z + double(e) / PER;
    const int i = static_cast<int>(floor(x / CELL)), j = static_cast<int>(floor(z / CELL)), k = min(SIDE - 1, static_cast<int>(floor((z - j * CELL) * PER))) * SIDE + min(SIDE - 1, static_cast<int>(floor((x - i * CELL) * PER)));
    for (const Opt<double>& floor : walk.floors(x, z, a.y)) {
      const int v = visit(i, j, floor);
      Visit& t = visits[v];
      if ((t.s->tight[k] < 2 || walk.own) && walk.clear(a.x, a.z, a.y, t.x[k], t.z[k], true) && there(floor)) beside(t, k, 0), put(v, k, len(t.x[k] - a.x, t.z[k] - a.z), walk.y, -1);
    }
  }
  while (heap.size()) {
    const int m = heap.pop(), v = m / POINTS, k = m % POINTS, c = k % SIDE, r = k / SIDE;
    Visit& here = visits[v];
    const Square& s = *here.s;
    const double x = here.x[k], z = here.z[k], y = here.y[k];
    if (here.done[k]) continue;
    here.done[k] = 1;
    if (len(x - b.x, z - b.z) < 1.2 && walk.clear(x, z, y, b.x, b.z, true) && abs(walk.y - b.y) < STEP) {
      List<Stand> out{b};
      for (int q = m; q >= 0;) {
        const Visit& t = visits[q / POINTS];
        const int e = q % POINTS;
        out.push_back({t.x[e], t.z[e], t.y[e], t.s->deep[e] > ANKLE}), q = t.came[e];
      }
      out.push_back(a), std::reverse(out.begin(), out.end());
      return out;
    }
    for (int e = -1; e <= 1; e++) for (int d = -1; d <= 1; d++) {
      if (!d && !e) continue;
      const int p = c + d, o = r + e, q = (o & (SIDE - 1)) * SIDE + (p & (SIDE - 1)), ni = here.i + (p < 0 ? -1 : p >= SIDE ? 1 : 0), nj = here.j + (o < 0 ? -1 : o >= SIDE ? 1 : 0);
      for (const Opt<double>& floor : walk.floors(ni * CELL + ((q % SIDE) + 0.5) / PER, nj * CELL + ((q / SIDE) + 0.5) / PER, y)) {
        const int w = visit(ni, nj, floor);
        Visit& t = visits[w];
        const Square& u = *t.s;
        if (t.done[q] || t.left[q] == INF) continue;
        if (t.left[q] < 0) {
          beside(t, q, here.by[k]);
          if (t.left[q] == INF) continue;
        }
        const double tx = t.x[q], tz = t.z[q], slope = u.slope[q], l = len(tx - x, tz - z), all = here.cost[k] + l * (1 + 0.6 * min(1, slope) + (u.deep[q] > ANKLE ? 1.5 : 0));
        if (all >= t.cost[q] - 1e-3) continue;
        double h = u.y[q];
        // (between two of these points it may be steeper than from one to the other)
        if (walk.own || walk.swims || u.tight[q] || s.tight[k] || slope > walk.steepest * 0.8 || abs(h - y) > walk.steepest * 0.8 * l) {
          if (!walk.clear(x, z, y, tx, tz, true) || !there(floor)) continue;
          h = walk.y;
        } else if (u.deep[q] > walk.wade || abs(tx) > walk.land.model->size[0] / 2 || abs(tz) > walk.land.model->size[1] / 2) continue;
        put(w, q, all, h, m);
      }
    }
  }
  return {};
}
/** The last of a row of places that can be gone to straight from one of them, or that one itself: twice as far on each time, then by halves. */
int ahead(Walk& walk, const List<Stand>& row, int i) {
  const Stand& p = row[i];
  const auto sees = [&](int j) {
    bool wades = false;
    for (int k = i; k <= j && !wades; k++) wades = row[k].wet;
    return walk.clear(p.x, p.z, p.y, row[j].x, row[j].z, wades) && abs(walk.y - row[j].y) < STEP;
  };
  int good = i, bad = static_cast<int>(row.size());
  for (int by = 1; good + 1 < bad; by *= 2) {
    const int j = min(bad - 1, i + by);
    if (j <= good) break;
    if (sees(j)) good = j;
    // (what stands at the very next may be gone by to the one after)
    else if (good > i || by > 2) bad = j;
  }
  if (good == i) return i;
  while (bad - good > 1) {
    const int j = (good + bad) >> 1;
    (sees(j) ? good : bad) = j;
  }
  return good;
}
/** Where something is in the way: to a place how far on it is looked for how one gets by, and how far aside, metres: a trunk, a hedge, a house or a crag. And how often another way about is tried. */
constexpr double LOOKS[3][2] = {{4, 6}, {14, 10}, {36, 24}};
constexpr int TRIES = 7;
/** Goes along a way as straight as it can, over the ground itself where something is in the way; or tells at which of its places nobody gets on (`held`). */
struct Gone { List<Stand> row; int held = -1; };
Gone along(Walk& walk, const List<Stand>& row) {
  Gone out{{row[0]}};
  const int n = static_cast<int>(row.size());
  for (int i = 0; i < n - 1;) {
    int j = ahead(walk, row, i);
    if (j > i) out.row.push_back(row[j]);
    else {
      Opt<List<Stand>> found;
      for (const auto& look : LOOKS) {
        for (j = i + 1; j < n - 1 && len(row[j].x - row[i].x, row[j].z - row[i].z) < look[0];) j++;
        if ((found = over(walk, slice(row, i, j + 1), look[1]))) break;
      }
      if (!found) return {{}, i};
      append(out.row, slice(*found, 1));
    }
    i = j;
  }
  return out;
}
/** Takes out of a way what it does not need, and goes across its corners. */
List<Stand> tight(Walk& walk, const List<Stand>& row) {
  List<Stand> few, out{row[0]};
  for (int i = 0;; i = max(i + 1, ahead(walk, row, i))) {
    few.push_back(row[i]);
    if (i == static_cast<int>(row.size()) - 1) break;
  }
  for (std::size_t i = 1; i < few.size(); i++) {
    const Stand& p = few[i];
    if (i + 1 < few.size()) {
      const Stand a = out.back(), &b = few[i + 1];
      const double la = len(a.x - p.x, a.z - p.z), lb = len(b.x - p.x, b.z - p.z);
      const auto to = [&](const Stand& q, double t) -> Opt<Stand> {
        const double x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
        // (it goes there: evenly from corner to corner is lower than the treads of a stair, and under those there may be a floor as well)
        if (!walk.clear(p.x, p.z, p.y, x, z, true)) return {};
        return Stand{x, z, walk.y, walk.deep > ANKLE};
      };
      bool cut = false;
      for (double d = min(la, lb); d > 0.5 && !cut; d /= 2) {
        const Opt<Stand> q = to(a, d / la), r = to(b, d / lb);
        if (!q || !r) continue;
        if (2 * d - len(r->x - q->x, r->z - q->z) < 0.05) break;
        if (walk.clear(q->x, q->z, q->y, r->x, r->z, q->wet && r->wet) && abs(walk.y - r->y) < STEP) cut = true, out.push_back(*q), out.push_back(*r);
      }
      if (cut) continue;
    }
    out.push_back(p);
  }
  return out;
}
}  // namespace

Opt<Path> pathFor(const Land& land, const PathEnd& from, const PathEnd& to, const PathOptions& o) {
  const V2 &start = from.at, &goal = to.at, &size = land.model->size;
  for (const V2& p : {start, goal}) if (abs(p[0]) > size[0] / 2 || abs(p[1]) > size[1] / 2) return {};
  Walk walk(land, o, goal);
  const auto here = [&](double x, double z) { return Stand{x, z, walk.y, walk.deep > ANKLE}; };
  /** Whether there is a step from a place, or to it: from a pocket between stones or on a slope there may be none. */
  const auto steps = [&](const Stand& s, bool out, const auto& ways) {
    return some(ways, [&](const V2& w) {
      const double x = s.x + w[0] * 0.7, z = s.z + w[1] * 0.7;
      return out ? walk.clear(s.x, s.z, s.y, x, z, true) : walk.at(x, z, s.y) && walk.clear(x, z, walk.y, s.x, s.z, true);
    });
  };
  /** The nearest place to one where the body can stand with its feet on what is there, a metre and a half off at the most; on a stone that it might not get up on only if there is no other. */
  const auto stand = [&](const PathEnd& p, bool out) -> Opt<Stand> {
    const double x = p.at[0], z = p.at[1];
    const auto foot = [&](double u, double v) { return !p.y ? groundAt(land, u, v) : walk.floorOf(u, v, *p.y) ? *p.y : max(*p.y, groundAt(land, u, v)); };
    Opt<Stand> first;
    if (walk.at(x, z, foot(x, z)) || (!p.y && walk.floorOf(x, z, INF) && !walk.floorOf(x, z, foot(x, z)) && walk.at(x, z, INF))) {
      first = here(x, z);
      // (in a passage hardly wider than the body there is one or two of them)
      if (steps(*first, out, AROUND) || steps(*first, out, FINE())) return first;
    }
    const double floor = floorAt(land, x, z, foot(x, z), nullptr, walk.own);
    for (int top = 0; top < (out ? 1 : 2); top++) for (double r = 0.25; r <= (out ? 3 : 1.5); r += 0.25) for (const V2& w : WAYS) {
      const double u = x + r * w[0], v = z + r * w[1];
      if (!walk.at(u, v, top ? INF : foot(u, v)) || abs(walk.y - floor) >= HEAD) continue;
      const Stand s = here(u, v);
      if (out && !walk.leaves(x, z, floor, u, v)) continue;
      if (steps(s, out, AROUND)) return s;
      if (!first) first = s;
    }
    return first;
  };
  const Opt<Stand> a = stand(from, true), b = stand(to, false);
  if (!a || !b) return {};
  walk.goal = {b->x, b->z};
  if (o.within) walk.straight = Ring{{a->x, a->z}, {b->x, b->z}}, walk.most = *o.within;
  const auto told = [&](const List<Stand>& row) {
    Path p;
    for (std::size_t i = 0; i < row.size(); i++) if (!i || row[i].x != row[i - 1].x || row[i].z != row[i - 1].z) p.line.push_back({row[i].x, row[i].z});
    if (p.line[0] != start) p.line.insert(p.line.begin(), start);
    for (std::size_t i = 1; i < p.line.size(); i++) p.long_ += len(p.line[i][0] - p.line[i - 1][0], p.line[i][1] - p.line[i - 1][1]);
    return p;
  };
  if (ahead(walk, {*a, *b}, 0)) return told({*a, *b});
  const Going& g = goingOf(land);
  const auto round = [&](const Stand& p, bool out) {
    // (those points of the raster it can go straight to: the nearest of all may lie over the hedge)
    const int k = pointAt(g, p.x, p.z);
    List<int> list;
    for (int e = -2; e <= 2; e++) for (int d = -2; d <= 2; d++) {
      const int i = (k % g.nx) + d, j = (k / g.nx) + e, q = j * g.nx + i;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
      const V2 s = spotOf(g, q);
      if (out ? walk.clear(p.x, p.z, p.y, s[0], s[1], true) : walk.at(s[0], s[1], p.y) && walk.clear(s[0], s[1], walk.y, p.x, p.z, true)) list.push_back(q);
    }
    if (list.empty()) list.push_back(footOn(g, p.x, p.z, walk.wade));
    return list;
  };
  const List<int> starts = round(*a, true), last = round(*b, false);
  const Points ends(last.begin(), last.end());
  Points shut;
  for (int t = 0; t < TRIES; t++) {
    const Opt<Ring> way = about(walk, {a->x, a->z}, {b->x, b->z}, starts, ends, shut);
    if (!way) return {};
    // (a point of the raster where nobody can stand is gone by)
    List<Stand> row{*a};
    for (const V2& p : *way) {
      const double x = p[0], z = p[1], y = row.back().y;
      if (walk.within(x, z) && (walk.at(x, z, walk.floorOf(x, z, y) ? y : groundAt(land, x, z)) || (walk.own && walk.at(x, z, INF)))) row.push_back(here(x, z));
    }
    row.push_back(*b);
    const Gone found = along(walk, row);
    if (found.held < 0) return told(tight(walk, found.row));
    // (there the raster was wrong: a ledge, or rocks side by side)
    int held = -1;
    for (std::size_t i = 0; i < way->size() && held < 0; i++) if ((*way)[i][0] == row[found.held].x && (*way)[i][1] == row[found.held].z) held = static_cast<int>(i);
    // (and each time more about it, or it is tried a pace aside until there are no more tries)
    for (int i = held + 1; i < min(static_cast<int>(way->size()), held + 4); i++) for (int e = -t; e <= t; e++) for (int d = -t; d <= t; d++) {
      const int k = pointAt(g, (*way)[i][0] + d * g.cell, (*way)[i][1] + e * g.cell);
      if (!ends.count(k)) shut.insert(k);
    }
  }
  return {};
}

}  // namespace env::game
