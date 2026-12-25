#include "body.h"
#include "../maths.h"

namespace env::rocks {
namespace {
/** A level top held up: its height, and three numbers for each edge of it, the way out in plan and how far out the edge lies. */
struct Key { double y; List<P3> edges; };

class Shape {
  const Bones& b;
  const List<Part>& parts;
  const std::size_t n;
  const double low, melt, cell;
  List<double> rounds;
  double wave, small, ox, oy;
  double swell, flat, sharp, soft, holes, loose, shell, deep;
  List<char> split;
  // each side's planes one after another, and what its joints have to know of it
  List<std::size_t> first;
  List<List<Side>> sides, loops;
  double spare;
  List<double> lip;
  double level;
  List<Key> keys;
  Doubles E, lids, walls, share;
  double frail;
  // the two sides a place is farthest out of, as they are met
  double out = 0, next = 0, s = 0;
  void met(double e, double round) {
    s = out < -1e8 ? e : smax(s, e, round);
    if (e > out) next = out, out = e;
    else if (e > next) next = e;
  }

 public:
  std::optional<Joints> j;
  double slack;

  Shape(const Bones& b, const Nature& k, const Hand& h, uint32_t seed, double cell) : b(b), parts(b.parts), n(b.parts.size()), low(b.low), melt(b.melt), cell(cell) {
    const double unit = b.unit * h.bold, bite = b.bite * k.bite;
    rounds = map(parts, [&](const Part& p) { return ((b.round + b.wear * k.wear * 0.5) * h.wear + h.soft) * p.thick; });
    if (bite > 0 && k.breaks != "none" && !(b.loose && k.breaks == "columns")) j = jointsOf(k, unit, b.turn, seed, bite, (0.12 * k.wear * h.wear + 0.6 * h.soft) * min(unit * min(k.apart[0], k.apart[1]), cell * 8), cell, b.open);
    const double size = max(b.size[0], b.size[1] * 0.5);
    wave = max(b.unit, cell * 3), small = max(min(b.unit * 0.42, size * 0.15), min(cell * 2.6, size * 0.2)), ox = (seed & 255u) * 0.31, oy = ((seed >> 8) & 255u) * 0.31;
    swell = h.wave * b.swell * (0.4 + k.lumps), flat = h.wave * b.swell * k.chips * 1.2, sharp = h.fine * small * k.chips * 0.12, soft = h.fine * small * k.lumps * 0.06, holes = h.fine * k.pits * min(0.16 * b.unit, 0.03 * size + 0.02);
    loose = swell + flat + 2 * sharp + soft + holes, shell = bite + loose, deep = -1.7 * shell - 1.5 * max(unit * k.gap, cell);
    std::size_t total = 0;
    for (std::size_t i = 0; i < n; i++) {
      const Part& p = parts[i];
      // (a piece no greater than a block has no joints left in it)
      split.push_back(!p.faces.empty() || p.thick * 2 > unit * 0.6);
      List<Side> of, round;
      for (std::size_t q = 0; q < p.walls.size(); q++) of.push_back(j ? j->sideOf(static_cast<int>(i * 3 + q), {p.walls[q][0], p.walls[q][1], p.walls[q][2]}) : Side{0, {1, 0}, true});
      for (std::size_t q = 0; q < p.faces.size(); q++) round.push_back({static_cast<int>(i * 3 + q + 5), {1, 0}, true});
      sides.push_back(std::move(of)), loops.push_back(std::move(round));
      first.push_back(total), total += p.walls.size() + p.faces.size() + p.roof.size();
    }
    // (a level top is kept a little wider than it is said to be, for the whole is yet to be drawn to its size)
    spare = cell * 0.5 + 0.015 * max(b.size[0], b.size[2]) + 0.2 * b.inset;
    // how round a level top's edge may go without lowering what is said to be level
    for (std::size_t i = 0; i < n; i++) lip.push_back(min(rounds[i], 0.3 * parts[i].thick, max(0.1, insetOf(parts[i], b.inset) - bite - 0.5 * spare)));
    // (and what is level is rough by a hand's breadth at the most, however large the rock)
    level = min(0.4, 0.1 / (2 * sharp + soft + 1.4 * holes + 1e-9));
    // Whatever crack or pit runs in under what is said to be level is stopped by a wedge of whole stone, narrower the deeper it goes.
    for (const Rock::Top& t : b.tops) if (some(parts, [&](const Part& p) { return p.top == t.y; })) {
      Key key{t.y, {}};
      const Ring& o = t.outline;
      for (std::size_t i = 0; i < o.size(); i++) {
        const V2 &q = o[i], &w = o[(i + 1) % o.size()];
        const double dx = w[0] - q[0], dz = w[1] - q[1], l = either(sqrt(dx * dx + dz * dz), 1);
        key.edges.push_back({dz / l, -dx / l, (dz * q[0] - dx * q[1]) / l});
      }
      keys.push_back(std::move(key));
    }
    E.resize(total), lids.resize(n), walls.resize(n), share.assign(n, 1), frail = 1 / (7 * (bite + max(unit * k.gap, cell)));
    slack = sharp * 2 + soft + holes + (swell + flat) * 0.5;
  }

  double at(double x, double y, double z) {
    double best = 1e9;
    for (std::size_t i = 0; i < n; i++) {
      const Part& p = parts[i];
      const auto& q = p.box;
      const double a = max(q[0] - x, x - q[3], q[2] - z, z - q[5], y - q[4], q[1] - y);
      if (a > best + shell) {
        lids[i] = a;
        continue;
      }
      std::size_t o = first[i];
      double s = -1e9, across = 0;
      for (const Plane& c : p.walls) {
        const double e = E[o++] = c[0] * x + c[1] * y + c[2] * z - c[3];
        if (e > s) s = e;
        if (e < across) across = e;
      }
      // (how thick it is here: as far as the side farthest off)
      if (!p.walls.empty()) share[i] = across * frail < -1 ? 1 : -across * frail;
      for (const Face& f : p.faces) {
        const double e = E[o++] = f.d(x, y, z);
        if (e > s) s = e;
      }
      if (p.eaten) s += p.eaten(x, y, z);
      walls[i] = s;
      for (const Plane& c : p.roof) {
        const double e = E[o++] = c[0] * x + c[1] * y + c[2] * z - c[3];
        if (e > s) s = e;
      }
      if (y - p.top > s) s = y - p.top;
      lids[i] = s;
      if (s < best) best = s;
    }
    // what is not near the skin is told by the bones alone
    if (best > shell) return max(best - loose, low - y);
    if (best < deep) return max(best - deep * 0.95, low - y);
    const double least = best + shell;
    // (broad flat pieces for stone that breaks, swells for stone that wears)
    const double big = swell * lump(x / wave + ox, y / wave + oy, z / wave) + (flat != 0 ? flat * chip(x / wave * 1.3 + oy, y / wave * 1.1, z / wave * 1.3 + ox) : 0);
    best = 1e9;
    if (j) j->at(x, y, z);
    double ragged = 0, calm = 1;
    for (std::size_t i = 0; i < n; i++) {
      if (lids[i] > least) continue;
      const Part& p = parts[i];
      const double add = big + (p.eaten ? p.eaten(x, y, z) : 0), r = rounds[i], m = walls[i] - (p.eaten ? add - big : 0) - shell - r;
      const bool parted = j && split[i];
      std::size_t o = first[i];
      s = out = next = -1e9;
      for (const Side& q : sides[i]) {
        const double e = E[o++];
        if (e > m) met(parted ? j->broken(e + add, q, x * q.along[0] + z * q.along[1], share[i]) : e + add, r);
      }
      for (std::size_t q = 0; q < loops[i].size(); q++) {
        const double e = E[o++];
        if (e > m) met(parted ? j->broken(e + add, loops[i][q], p.faces[q].along(x, y, z), 1) : e + add, r);
      }
      for (std::size_t c = 0; c < p.roof.size(); c++) met(E[o++] + big, r);
      if (p.top < INF) {
        // (a roof that falls away from it as gently as a floor would, rounded, lower it a long way in)
        const double wall = out, e = y - p.top + min(0.05, swell) * (0.5 + 0.5 * lump(x / wave * 1.7 + oy, 0.5, z / wave * 1.7 + ox));
        met(e, !p.roof.empty() ? min(lip[i], 0.25) : lip[i]);
        if (s < best) calm = e > wall ? level : 1;
      } else if (s < best) calm = 1;
      if (s < best) ragged = clamp(1 - (out - next) / (small * 0.8));
      best = melt > 0 ? smin(best, s, melt) : s < best ? s : best;
    }
    if (best < small && best > -small) {
      // edges chip more than faces do
      if (sharp != 0) best += calm * sharp * ((1 + ragged) * chip(x / small + ox, (y / small) * 1.13 + oy, z / small + 3.3) + 0.35 * ragged);
      if (soft != 0) best += calm * soft * lump((x / small) * 0.8 + oy, (y / small) * 0.8, (z / small) * 0.8 + ox);
      if (holes != 0) best += calm * holes * max(0, lump((x / small) * 1.35 + 7, (y / small) * 1.6 + ox, (z / small) * 1.35 + oy) * 1.8 - 0.4);
    }
    if (best > -0.2) for (const Key& t : keys) {
      const double under = t.y - y;
      if (under < -0.3 || under > 1.5 + cell) continue;
      double e = 0.06 - under;
      for (const P3& q : t.edges) e = max(e, q[0] * x + q[1] * z - q[2] - spare + 0.4 * max(0, under));
      if (e < best) best = e;
    }
    return max(best, low - y);
  }
};
}  // namespace

Body bodyOf(const Bones& b, const Nature& k, const Hand& h, uint32_t seed, double cell) {
  const auto shape = std::make_shared<Shape>(b, k, h, seed, cell);
  Body body{[shape](double x, double y, double z) { return shape->at(x, y, z); }, shape->slack, [](double, double, double) { return 0.0; }};
  if (shape->j) body.bed = [shape](double x, double y, double z) { return shape->j->bed(x, y, z); };
  return body;
}

}  // namespace env::rocks
