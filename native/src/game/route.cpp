#include "route.h"
#include "../fields/index.h"
#include "../land/raster.h"
#include "../land/sample.h"
#include "../noise.h"
#include "going.h"
#include "heap.h"
#include "marks.h"
#include "reach.h"

namespace env::game {
using land::riverAt, land::waterAt;

namespace {
/** How steep a way is, is reckoned over so many metres and a few more. */
constexpr double REACH = 12;
/** Dry ground between two bridges, metres: with less than that they are one, and as long as both. */
constexpr double BANK = 30;
/** The ways on a lattice: to the eight points round one, and the eight a knight goes to. */
constexpr int MOVES[16][2] = {{1, 0}, {2, 1}, {1, 1}, {1, 2}, {0, 1}, {-1, 2}, {-1, 1}, {-2, 1}, {-1, 0}, {-2, -1}, {-1, -1}, {-1, -2}, {0, -1}, {1, -2}, {1, -1}, {2, -1}};
struct Move {
  V2 way{};
  /** The raster points it goes over, as steps from where it starts, and how many metres each stands for. */
  List<std::array<int, 2>> over;
  double each = 0;
};

/** What somebody built and a way keeps off. */
struct Yard { bool pit = false, cover = false; const Ring* ring = nullptr; Rect box{}; bool mine = false; };
/** The same by where it is: `raster` is 1 for each point in it or a little farther than `clear` from it. */
struct Yards {
  Bytes raster;
  /** How far its middle keeps from an outline, or its bank digs into what lies there. */
  double clear = 0;
  /** Those that a place nearest to a point may have to do with. */
  std::unordered_map<int, List<Yard>> near;
};
Yards yardsOf(const Land& land, const Going& g, double width, const std::array<V2, 2>& ends) {
  Yards y{.raster = Bytes(static_cast<std::size_t>(g.nx) * g.nz), .clear = width / 2 + 1};
  const double room = max(y.clear + 1, g.cell * 0.75), far = max(room, y.clear + g.cell * 0.75);
  for (const auto& l : land.laid) {
    const Work& w = l->work;
    const auto *level = w.as<work::Level>();
    const auto *pool = w.as<work::Pool>();
    const auto *pit = w.as<work::Pit>();
    const auto *cover = w.as<work::Cover>();
    if (!level && !pool && !pit && !cover) continue;
    const Ring& ring = level ? level->outline : pool ? pool->outline : pit ? pit->outline : cover->outline;
    const Rect box = boxOf(ring), b = grown(box, far);
    const Yard yard{.pit = pit != nullptr, .cover = cover != nullptr, .ring = &ring, .box = box, .mine = some(ends, [&](const V2& p) { return inside(ring, p[0], p[1]); })};
    for (int j = static_cast<int>(max(0, ceil((b[1] - g.z0) / g.cell))); j <= min(g.nz - 1, floor((b[3] - g.z0) / g.cell)); j++) for (int i = static_cast<int>(max(0, ceil((b[0] - g.x0) / g.cell))); i <= min(g.nx - 1, floor((b[2] - g.x0) / g.cell)); i++) {
      const int k = j * g.nx + i;
      const double d = offRing(ring, g.x0 + i * g.cell, g.z0 + j * g.cell);
      if (d <= far) y.near[k].push_back(yard);
      if (d <= room && !cover) y.raster[k] = 1;
    }
  }
  return y;
}
/** How many metres more than it is long a straight piece of way counts for the yard an end lies in, for what has a roof there, and for going with its edge over the edge of anything built. Over an open pit, through anybody else's yard or nearer than `least` to one there is none. */
double trespass(const Land& land, const Going& g, const Yards& y, const V2& a, const V2& b, double least = 0) {
  const double l = len(b[0] - a[0], b[1] - a[1]), clear = y.clear;
  const int n = static_cast<int>(max(1, ceil(l * 2)));
  double sum = 0;
  for (int i = 0; i <= n; i++) {
    const double x = lerp(a[0], b[0], double(i) / n), z = lerp(a[1], b[1], double(i) / n);
    const int k = pointAt(g, x, z);
    // (where a way goes through already, there is one)
    if (!y.raster[k] || g.built[k] == WAY) continue;
    const auto near = y.near.find(k);
    if (near == y.near.end()) continue;
    for (const Yard& yard : near->second) {
      const Rect& box = yard.box;
      if (x < box[0] - clear || x > box[2] + clear || z < box[1] - clear || z > box[3] + clear) continue;
      const double d = offRing(*yard.ring, x, z);
      if (d <= 0) {
        if (!yard.mine && (yard.pit ? land::openAt(land, x, z) : !yard.cover)) return INF;
        sum += (l / (n + 1)) * (yard.cover && !yard.mine ? 20 : 5);
      } else if (d < clear && !yard.mine && !yard.cover) {
        if (d < least) return INF;
        sum += (l / (n + 1)) * 8 * (1 - d / clear);
      }
    }
  }
  return sum;
}

/** Places along a line `step` metres apart or less, each with how far along it is. */
struct Passed { V2 at{}; double s = 0; };
List<Passed> evenlyAt(const Ring& line, double step) {
  List<Passed> out;
  double s = 0;
  for (std::size_t i = 0; i + 1 < line.size(); i++) {
    const double ax = line[i][0], az = line[i][1], bx = line[i + 1][0], bz = line[i + 1][1], l = len(bx - ax, bz - az);
    const int n = static_cast<int>(max(1, ceil(l / step)));
    for (int k = 0; k < n; k++) out.push_back({{lerp(ax, bx, double(k) / n), lerp(az, bz, double(k) / n)}, s + (l * k) / n});
    s += l;
  }
  out.push_back({line.back(), s});
  return out;
}
/** A line without the small to and fro that the ways of a lattice give it: what bends in less than some four steps is drawn straight. Its ends stay. */
Ring eased(const Ring& line, double step) {
  Ring p = map(evenlyAt(line, step), [](const Passed& q) { return q.at; });
  for (int pass = 0; pass < 3; pass++) {
    const Ring was = p;
    for (std::size_t i = 1; i + 1 < p.size(); i++) p[i] = {(was[i - 1][0] + 2 * was[i][0] + was[i + 1][0]) / 4, (was[i - 1][1] + 2 * was[i][1] + was[i + 1][1]) / 4};
  }
  return p;
}
/** The points of a line that matter: none of the rest is farther than `by` from the line through these. */
Ring plain(const Ring& line, double by) {
  if (line.size() < 3) return line;
  const V2 a = line.front(), b = line.back();
  const double l = len(b[0] - a[0], b[1] - a[1]);
  double far = by;
  int at = -1;
  for (std::size_t i = 1; i + 1 < line.size(); i++) {
    const double d = l > 1e-6 ? alongLine({a, b}, line[i][0], line[i][1]).far : len(line[i][0] - a[0], line[i][1] - a[1]);
    if (d > far) far = d, at = static_cast<int>(i);
  }
  if (at < 0) return {a, b};
  Ring out = plain(slice(line, 0, at + 1), by);
  out.pop_back(), append(out, plain(slice(line, at), by));
  return out;
}
/** A line with its corners drawn round, each over no more than `r` metres of the legs beside it. */
Ring rounded(const Ring& line, double r) {
  Ring out{line[0]};
  for (std::size_t i = 1; i + 1 < line.size(); i++) {
    const double ax = line[i - 1][0], az = line[i - 1][1], x = line[i][0], z = line[i][1], bx = line[i + 1][0], bz = line[i + 1][1], la = len(ax - x, az - z), lb = len(bx - x, bz - z), da = min(r, la * 0.48) / either(la, 1), db = min(r, lb * 0.48) / either(lb, 1);
    const V2 p{lerp(x, ax, da), lerp(z, az, da)}, q{lerp(x, bx, db), lerp(z, bz, db)};
    constexpr int n = 6;
    for (int k = 0; k <= n; k++) {
      const double t = double(k) / n, u = 1 - t;
      out.push_back({p[0] * u * u + 2 * x * u * t + q[0] * t * t, p[1] * u * u + 2 * z * u * t + q[1] * t * t});
    }
  }
  out.push_back(line.back());
  return out;
}
/** Where a line goes over a river it is made to go square over it, from the top of one bank to the top of the other: so a bridge is short and stands straight. */
Ring squared(const Land& land, const Ring& line, double width) {
  const List<Passed> even = evenlyAt(line, 1.5);
  const auto within = [&](const V2& p) { const auto r = riverAt(land, p[0], p[1]); return r && r->far <= r->width / 2 + 0.25; };
  struct Cut { double from, to; V2 a, b; };
  List<Cut> cuts;
  const int n = static_cast<int>(even.size());
  for (int i = 0; i < n; i++) {
    if (!within(even[i].at)) continue;
    int j = i;
    while (j + 1 < n && within(even[j + 1].at)) j++;
    const Passed& m = even[(i + j) >> 1];
    const land::OnRiver q = *riverAt(land, m.at[0], m.at[1]);
    const V2 &before = even[max(0, i - 6)].at, &after = even[min(n - 1, j + 6)].at, side{-q.way[1], q.way[0]};
    const int k = side[0] * (after[0] - before[0]) + side[1] * (after[1] - before[1]) >= 0 ? 1 : -1;
    const double half = q.width / 2 + min(q.bank, 6) + width * 0.5 + 4;
    const V2 a{m.at[0] - side[0] * k * half, m.at[1] - side[1] * k * half}, b{m.at[0] + side[0] * k * half, m.at[1] + side[1] * k * half};
    double last = 2;
    for (const Cut& c : cuts) last = max(last, c.to);
    // (it is run along rather than over, or there is no room: left as it is)
    if (m.s - half > last && m.s + half < even.back().s - 2 && !waterAt(land, a[0], a[1]) && !waterAt(land, b[0], b[1])) cuts.push_back({min(even[i].s, m.s - half * 1.25), max(even[j].s, m.s + half * 1.25), a, b});
    i = j;
  }
  if (cuts.empty()) return line;
  Ring out;
  double s = 0;
  std::size_t c = 0;
  for (std::size_t i = 0; i < line.size(); i++) {
    if (i) s += len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    while (c < cuts.size() && s >= cuts[c].from) out.push_back(cuts[c].a), out.push_back(cuts[c].b), c++;
    if (!some(cuts, [&](const Cut& q) { return s >= q.from && s <= q.to; })) out.push_back(line[i]);
  }
  return out;
}

Route drawn(const Land& land, const Ring& raw, double side, const RouteOptions& o, double width, const List<const Ring*>& ways, double round) {
  // where it keeps to a way that is there it goes along that, and only what lies between is laid
  const auto near = [&](const V2& p) {
    double best = side * 0.9;
    Opt<V2> at;
    for (const Ring* w : ways) {
      const Along a = alongLine(*w, p[0], p[1]);
      if (a.far < best) best = a.far, at = V2{lerp((*w)[a.at][0], (*w)[a.at + 1][0], a.t), lerp((*w)[a.at][1], (*w)[a.at + 1][1], a.t)};
    }
    return at;
  };
  const List<Opt<V2>> on = map(raw, near);
  Route r;
  const Str id = o.id.value_or("route");
  const auto lay = [&](const Ring& piece) {
    const Ring p = rounded(squared(land, round < side ? piece : plain(eased(piece, side), side * 0.2), width), round);
    if (evenlyAt(p, 1e9).back().s > 1.5) r.works.push_back({.id = r.works.empty() ? id : id + "/" + std::to_string(r.works.size() + 1), .is = work::Way{.line = p, .width = width, .skirt = Slope{32}, .surface = o.surface.value_or("track"), .even = 0.6, .grade = max(o.grade.value_or(0.12), 0.01), .over = o.over.value_or("gap")}});
    append(r.line, p);
  };
  const int n = static_cast<int>(raw.size());
  for (int i = 0; i < n;) {
    // (one that only crosses a way joins it for a point or two and goes on)
    int j = i;
    while (j < n && on[j]) j++;
    if (j - i > 1) {
      append(r.line, plain(map(slice(on, i, j), [](const Opt<V2>& p) { return *p; }), 0.5));
      if (j == n) break;
      i = j - 1;
    }
    j = i + 1;
    while (j < n && !(on[j] && (j + 1 >= n || on[j + 1]))) j++;
    const int end = min(j, n - 1);
    Ring piece{on[i] ? *on[i] : raw[i]};
    append(piece, slice(raw, i + 1, end)), piece.push_back(on[end] ? *on[end] : raw[end]);
    lay(piece);
    if (end == n - 1) break;
    i = end;
  }
  const Going& g = goingOf(land);
  const List<Passed> even = evenlyAt(r.line, 4), dry = filter(even, [&](const Passed& p) { return g.deep[pointAt(g, p.at[0], p.at[1])] <= DAMP; });
  const auto high = [&](const V2& p) { return land::linear(g.high, g.nx, g.nz, (p[0] - g.x0) / g.cell, (p[1] - g.z0) / g.cell); };
  // (over water it is as steep as from bank to bank)
  for (std::size_t i = 0; i + 1 < dry.size(); i++) {
    std::size_t j = i;
    while (j + 1 < dry.size() && dry[j].s - dry[i].s < REACH + 4) j++;
    if (dry[j].s - dry[i].s >= REACH) r.steepest = max(r.steepest, abs(high(dry[j].at) - high(dry[i].at)) / (dry[j].s - dry[i].s));
  }
  // (held to a grade the land does not allow, it would be laid in cuttings as deep as houses: there it is as steep as it must be)
  for (Work& w : r.works) { auto& way = *w.is.as<work::Way>(); way.grade = max(*way.grade, r.steepest / 1.5); }
  r.long_ = even.back().s;
  return r;
}
}  // namespace

Opt<Route> routeFor(const Land& land, const V2& from, const V2& to, const RouteOptions& o) {
  const V2& size = land.model->size;
  const std::array<V2, 2> two{from, to};
  if (some(two, [&](const V2& p) { return abs(p[0]) > size[0] / 2 || abs(p[1]) > size[1] / 2; })) return {};
  const double width = o.width.value_or(3), grade = max(o.grade.value_or(0.12), 0.01), span = o.span.value_or(40), most = o.steepest.value_or(1);
  const bool ford = o.over == "ford";
  const Going& g = goingOf(land);
  const int nx = g.nx, nz = g.nz;
  const double cell = g.cell, long_ = max(nx, nz) * cell;
  const Floats &high = g.high, &deep = g.deep, &shore = g.shore;
  const Bytes& built = g.built;
  const int by = static_cast<int>(max(1, round(long_ / 256 / cell))), mx = (nx - 1) / by + 1, mz = (nz - 1) / by + 1, M = mx * mz;
  const double side = by * cell;
  List<Move> moves;
  for (const auto& m : MOVES) {
    const int a = m[0], b = m[1];
    const double l = len(a, b);
    const int n = static_cast<int>(max(1, ceil(l * by - 1e-9)));
    Move move{.way = {a / l, b / l}, .each = (l * side) / n};
    for (int i = 1; i <= n; i++) move.over.push_back({static_cast<int>(round(double(a * by * i) / n)), static_cast<int>(round(double(b * by * i) / n))});
    moves.push_back(std::move(move));
  }
  const auto node = [&](const V2& p) {
    const int k = footOn(g, p[0], p[1], DAMP);
    return static_cast<int>(clamp(round(double(k % nx) / by), 0, mx - 1)) + static_cast<int>(clamp(round(double(k / nx) / by), 0, mz - 1)) * mx;
  };
  List<const Ring*> ways;
  for (const auto& l : land.laid) if (l->work.as<work::Way>() && l->line && l->line->size() > 1) ways.push_back(&*l->line);
  const auto here = [&](int n) { return V2{g.x0 + (n % mx) * side, g.z0 + (n / mx) * side}; };
  // (over open ground every way costs much the same and the shortest is ruled with a ruler: ground is a little better and a little worse from place to place, as whoever trod it out first found it)
  const auto uneven = fbm2(hash(land.model->seed, "route"), {.octaves = 2});
  const Woods& woods = woodsOf(land, wildGoing(land));
  Floats dearer(M);
  const auto dear = [&](int n) -> double {
    if (dearer[n] != 0) return dearer[n];
    const V2 p = here(n);
    const double d = 1 + 1.1 * clamp(0.45 + uneven(p[0] / 150, p[1] / 150)) + 0.5 * shutBy(woods, g, p[0], p[1]) + (land.model->use && fields::isKept(land, p[0], p[1], 0) ? 0.5 : 0);
    dearer[n] = d;
    return d;
  };
  // (and no bridge is put where two rivers meet or one falls, if there is somewhere better)
  Ring snags;
  for (const River& r : land.rivers) {
    if (some(land.rivers, [&](const River& q) { return q.id == r.into; })) snags.push_back(r.line.back());
    for (const River::Fall& f : r.falls) snags.push_back(r.line[f.at]);
  }
  const auto snag = [&](int n) {
    const V2 q = here(n);
    double m = 0;
    for (const V2& p : snags) m = max(m, 1 - len(p[0] - q[0], p[1] - q[1]) / 45);
    return m;
  };
  // (a yard is gone round with room to spare, for a way that only grazes its corner cuts into its bank; between two rows of houses there may be no more than its own width, and near an end that lies at one, or in it, a door in the midst of it, not even that)
  const Yards yards = yardsOf(land, g, width, two);
  const Bytes& yard = yards.raster;
  const auto at = [&](int n) { return (n / mx) * by * nx + (n % mx) * by; };
  struct End { V2 p{}; double home = 0; List<std::pair<int, double>> leads; bool bare = false; };
  const auto endOf = [&](const V2& p) {
    const int n = node(p);
    if (!yard[pointAt(g, p[0], p[1])] && !yard[at(n)]) return End{p, side * 2.5, {{n, 0.0}}, true};
    double open = INF;
    for (int q = 0; q < M; q++) if (!yard[at(q)] && deep[at(q)] <= DAMP) open = min(open, len(here(q)[0] - p[0], here(q)[1] - p[1]));
    End e{.p = p, .home = max(side * 2.5, (open < INF ? open : 0) + side * 1.5)};
    // (straight out to where it can go on, by the points of the lattice that are nearest)
    for (double r = side * 1.5; e.leads.empty() && r < e.home * 2; r *= 2) for (int q = 0; q < M; q++) {
      const V2 h = here(q);
      const double l = len(h[0] - p[0], h[1] - p[1]), more = l > r || deep[at(q)] > DAMP ? INF : trespass(land, g, yards, p, h);
      if (more < INF) e.leads.push_back({q, l * 3 + more});
    }
    if (e.leads.empty()) e.leads.push_back({n, 0.0});
    return e;
  };
  const End start = endOf(from), goal = endOf(to);
  const auto own = [&](int n) { const V2 h = here(n); return len(h[0] - start.p[0], h[1] - start.p[1]) < start.home || len(h[0] - goal.p[0], h[1] - goal.p[1]) < goal.home; };
  List<double> leads(M, INF);
  for (const auto& [n, c] : goal.leads) leads[n] = c;
  Floats cost(M, INF), since(M, BANK), crossed(M);
  Ints came(M, -1);
  List<int> last(M, -1);
  Bytes shut(M);
  Heap heap;
  const V2 aim = goal.bare ? here(goal.leads[0].first) : to;
  const double least = !ways.empty() ? 0.35 : 1;
  const auto left = [&](int n) { const V2 h = here(n); return len(h[0] - aim[0], h[1] - aim[1]) * least; };
  /** Whether it is steeper than it may be over the last `REACH` metres and more of the way to a point `s` metres past `n`: over less, what is uneven is dug away. */
  const auto cliff = [&](int n, int k, double s) {
    while (s < REACH && last[n] >= 0) s += len(MOVES[last[n]][0], MOVES[last[n]][1]) * side, n = came[n];
    return s >= REACH && abs(high[k] - high[at(n)]) > most * s;
  };
  for (const auto& [n, c] : start.leads) cost[n] = c, heap.push(c + left(n), n);
  double best = INF;
  int end = -1;
  while (heap.size()) {
    const int n = heap.pop();
    if (shut[n]) continue;
    shut[n] = 1;
    if (cost[n] + leads[n] < best) best = cost[n] + leads[n], end = n;
    if (cost[n] + left(n) >= best) break;
    const int a = n % mx, b = (n - a) / mx, i0 = a * by, j0 = b * by, k0 = j0 * nx + i0, was = last[n];
    for (int m = 0; m < 16; m++) {
      const V2& way = moves[m].way;
      const double each = moves[m].each, turn = was < 0 ? 0 : 1 - (way[0] * moves[was].way[0] + way[1] * moves[was].way[1]);
      // (up a slope that is too steep a way goes in long legs with a bend between, and not to and fro: a bend is dear, half of one is not)
      int c = a, d = b, q = n;
      double h = high[k0], sum = side * turn * (0.6 + 3 * turn), paid = 0, wet = 0, gap = 0, gone = 0;
      bool stop = false, met = false;
      // a step on dry ground, or one from bank to bank: no step ends in water, so nothing goes along a river to be out of the way of a cliff
      do {
        const int i1 = c * by, j1 = d * by;
        c += MOVES[m][0], d += MOVES[m][1], q = d * mx + c, stop = c < 0 || d < 0 || c >= mx || d >= mz;
        if (stop) break;
        const double rough = dear(q);
        for (const auto& step : moves[m].over) {
          const int i = i1 + step[0], j = j1 + step[1], k = j * nx + i, on = built[k];
          const double u = high[k];
          if (deep[k] > DAMP && on != WAY) {
            wet += each, gap += each, gone += each, stop = wet + (since[n] < BANK ? double(crossed[n]) : 0.0) > span || (ford && deep[k] > 0.7);
            if (stop) break;
            continue;
          }
          gone += each;
          if ((stop = gone >= REACH && abs(u - high[k0]) > most * gone)) break;
          const double rise = abs(u - h) / (gap + each);
          h = u, gap = 0;
          if (on == WAY || on == BRIDGE) {
            paid += each * 0.35;
            continue;
          }
          if (yard[k]) met = true, paid += own(q) ? 0 : each * 12;
          // (what is steeper than it may go has to be cut or filled, and so has the uphill side of a way along a slope)
          const double sx = i > 0 && i < nx - 1 ? (high[k + 1] - high[k - 1]) / (2 * cell) : 0, sz = j > 0 && j < nz - 1 ? (high[k + nx] - high[k - nx]) / (2 * cell) : 0, across = abs(sx * way[1] - sz * way[0]), steep = rise / grade;
          paid += each * (rough + 0.45 * min(1, steep) + (steep > 1 ? 7 * (steep - 1) + 3 * min(4, (steep - 1) * (steep - 1)) : 0) + across * (0.5 + 0.12 * width) + (across > 0.7 ? 6 * (across - 0.7) : 0) + (land.damp[k] > 215 ? 0.5 : 0) + (shore[k] < 14 ? 0.8 * (1 - shore[k] / 14) : 0) + (i < 3 || j < 3 || i > nx - 4 || j > nz - 4 ? 1.5 : 0));
        }
      } while (!stop && leads[q] == INF && deep[d * by * nx + c * by] > DAMP);
      if (stop || shut[q] || cliff(n, d * by * nx + c * by, len(c - a, d - b) * side)) continue;
      if (met) paid += trespass(land, g, yards, here(n), here(q), own(n) || own(q) ? 0 : width / 2);
      sum += paid + (wet != 0 ? (ford ? 10 + wet * 4 : 30 + wet * 10) * (1 + 4 * snag(q)) : 0);
      const double all = cost[n] + sum;
      if (all < cost[q] - 1e-3) {
        // (else it would hop along a shore from spit to spit)
        cost[q] = all, came[q] = n, last[q] = m, since[q] = wet != 0 ? 0 : since[n] + len(c - a, d - b) * side, crossed[q] = wet + (since[n] < BANK ? double(crossed[n]) : 0.0), heap.push(all + left(q), q);
      }
    }
  }
  if (end < 0) return {};
  Ring raw;
  for (int n = end; n >= 0; n = came[n]) raw.push_back(here(n));
  std::reverse(raw.begin(), raw.end());
  if (start.bare) raw[0] = from; else raw.insert(raw.begin(), from);
  if (goal.bare && raw.size() > (start.bare ? 1u : 2u)) raw.back() = to; else raw.push_back(to);
  // (drawn round it may come over ground that the search went by, or over a yard: then it keeps closer to what was found)
  const auto over = [&](const Ring& line) {
    double s = 0;
    for (std::size_t i = 1; i < line.size(); i++) s += trespass(land, g, yards, line[i - 1], line[i]);
    return s;
  };
  const auto bad = [&](const Route& r) { return over(r.line) + 1e3 * max(0, r.steepest - most); };
  const double found = over(raw);
  Route route = drawn(land, raw, side, o, width, ways, max(side * 2.5, width * 4));
  double worst = bad(route);
  for (const double r : {side, side * 0.4, side * 0.1}) {
    if (worst <= found * 1.2 + 1) break;
    Route next = drawn(land, raw, side, o, width, ways, r);
    const double w = bad(next);
    if (w < worst) route = std::move(next), worst = w;
  }
  return route;
}

}  // namespace env::game
