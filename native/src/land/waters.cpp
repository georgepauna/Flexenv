#include "waters.h"
#include "rivers.h"

namespace env::land {
namespace {
/** How much a lake loses to the air in a year, metres. */
double thirst(double rain, double warmth) { return max(0.05, 0.35 + warmth * 0.045 - rain * 0.8); }
}  // namespace

Lying pools(const Model& model, Ground& g, const Floats& ice) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, a2 = cell * cell;
  const Climate& climate = model.climate;
  const Waters& waters = model.waters;
  Floats& h = g.h;
  const Bytes &sea = g.sea, &open = g.open;
  Lying out{Flow(nx, nz), Floats(N), {}, List<int16_t>(N, -1), {}};
  Flow& flow = out.flow;
  Floats& area = out.area;
  List<Lake>& lakes = out.lakes;
  List<int16_t>& lakeOf = out.lakeOf;
  List<int> feet;
  Bytes seen(N, 0);
  const auto at = [&](int k) { return V2{((k % nx) - (nx - 1) / 2.0) * cell, (k / nx - (nz - 1) / 2.0) * cell}; };
  const double least = lerp(7, 0.7, waters.lakes), wide = lerp(9000, 700, waters.lakes);
  const bool worn = model.age.water > 0.04 && climate.rain > 0.06;
  const FlowOptions how{.open = open, .forced = g.force()};
  runDown(g), flow.route(h, how), flow.gather(g.own, area);
  const List<int> heldAt = map(waters.held, [&](const Waters::Held& l) { return static_cast<int>(clamp(round(l.at[0] / cell + (nx - 1) / 2.0), 0, nx - 1)) + nx * static_cast<int>(clamp(round(l.at[1] / cell + (nz - 1) / 2.0), 0, nz - 1)); });
  const Floats& spill = flow.spill;
  const Ints& to = flow.to;
  List<int> pool, under;
  Floats by;
  for (int s = 0; s < N; s++) {
    if (seen[s] || sea[s] || spill[s] - h[s] < 0.02) continue;
    pool.assign(1, s);
    const double top = spill[s];
    seen[s] = 1;
    int foot = s;
    double kept = 0, frozen = INF;
    for (std::size_t c = 0; c < pool.size(); c++) {
      const int k = pool[c], i = k % nx, j = k / nx;
      if (h[k] < h[foot]) foot = k;
      if (ice[k] > 0) frozen = min(frozen, h[k]);
      kept = max(kept, g.keep[k]);
      for (int e = 0; e < 8; e++) {
        const int a = i + DI[e], b = j + DJ[e], p = b * nx + a;
        if (a >= 0 && b >= 0 && a < nx && b < nz && !seen[p] && !sea[p] && spill[p] == top && h[p] < top) seen[p] = 1, pool.push_back(p);
      }
    }
    const std::size_t had = lakes.size();
    int held = -1;
    for (std::size_t n = 0; n < heldAt.size() && held < 0; n++) if (lakeOf[heldAt[n]] < 0 && includes(pool, heldAt[n])) held = static_cast<int>(n);
    const double deep = top - h[foot];
    // what runs in against what the air takes: a lake of a dry country stands lower than its lip, and is salt
    double level = held >= 0 ? min(top, waters.held[held].level ? *waters.held[held].level : static_cast<double>((*g.still)[heldAt[held]])) : top;
    bool salt = false;
    // (one that ice shuts in drains away under it, and stands no higher than its foot)
    level = min(level, frozen);
    double come = 0;
    for (const int k : pool) if (to[k] < 0 || spill[to[k]] != top || h[to[k]] >= top) come = max(come, area[k]);
    const double bears = (come * runoff(climate.rain)) / thirst(climate.rain, climate.warmth);
    if (held < 0 && bears < pool.size() * a2) {
      by.clear();
      for (const int k : pool) by.push_back(h[k]);
      const auto nth = by.begin() + min(static_cast<int>(by.size()) - 1, static_cast<int>(floor(bears / a2)));
      std::nth_element(by.begin(), nth, by.end());
      level = min(level, *nth), salt = climate.rain < 0.35;
    }
    under.clear();
    for (const int k : pool) if (!(level < top) || h[k] < level) under.push_back(k);
    // (against ice only a great one is worth the name)
    if (held >= 0 || (waters.lakes > 0 && level - h[foot] > (kept > 0.5 ? 0.5 : least) && under.size() * a2 > (kept > 0.5 ? 200 : frozen < INF ? wide * 5 : wide) && lakes.size() < 400)) {
      const int n = static_cast<int>(lakes.size());
      // (the deepest of a lake that was said is in its own bed, whatever hollow that lies in)
      if (held >= 0) {
        foot = heldAt[held];
        for (const int k : pool) if ((*g.still)[k] > -1e8 && h[k] < h[foot]) foot = k;
      }
      feet.push_back(foot);
      for (const int k : under) if (h[k] < level) lakeOf[k] = static_cast<int16_t>(n);
      lakes.push_back({.id = held >= 0 ? waters.held[held].id : "lake" + std::to_string(n + 1), .level = level, .middle = at(foot), .deep = level - h[foot], .area = under.size() * a2, .salt = salt ? Opt<bool>(true) : Opt<bool>()});
    }
    // what no lake keeps is half filled and half cut open; and so is the hollow a lake that was said lies in, down to the level its own shore holds it at
    const bool own = held >= 0 && !waters.held[held].level && (*g.still)[heldAt[held]] < top - 0.3 && frozen == INF;
    if (own || (lakes.size() == had && worn && kept < 0.5 && frozen == INF)) {
      const double l = own ? static_cast<double>((*g.still)[heldAt[held]]) : lerp(h[foot], top, 0.65);
      for (const int k : pool) if (!own || (*g.still)[k] < -1e8) h[k] = max(h[k], l + (h[k] - h[foot]) * 0.02);
      double y = l;
      for (int k = foot; k >= 0; k = to[k]) {
        if (h[k] < y && k != foot && spill[k] != top) break;
        y -= 2e-3, h[k] = min(h[k], y);
        // (no slot in the ground: its sides lie back)
        const int i = k % nx, j = k / nx, r = static_cast<int>(min(4, ceil(deep / cell) + 1));
        for (int b = max(0, j - r); b <= min(nz - 1, j + r); b++) for (int a = max(0, i - r); a <= min(nx - 1, i + r); a++) {
          const int q = b * nx + a;
          const double d = sqrt((a - i) * (a - i) + (b - j) * (b - j)) * cell;
          if (d > 0 && !sea[q]) h[q] = min(h[q], max(h[k] + 0.01 * d, y + 0.4 * d));
        }
        if (open[k]) break;
      }
    }
  }
  // (what was cut open and filled goes its new way)
  runDown(g), flow.route(h, how), flow.gather(g.own, area);
  // each lake once more on the ground as it is now: a cut beside it may have brought its lip down
  std::fill(lakeOf.begin(), lakeOf.end(), int16_t{-1});
  List<int> kept;
  const List<Lake> first = std::exchange(lakes, {});
  const auto isHeld = [&](const Str& id) { return some(waters.held, [&](const Waters::Held& q) { return q.id == id; }); };
  List<int> all;
  for (std::size_t one = 0; one < first.size(); one++) {
    Lake l = first[one];
    const int foot = feet[one], n = static_cast<int>(lakes.size());
    const bool held = isHeld(l.id);
    const double level = spill[foot] > -1e8 ? min(l.level, spill[foot]) : l.level;
    // (one whose lip a cut beside it took away has run out; one that somebody holds keeps to its bed)
    if (level - h[foot] < 0.2 || lakeOf[foot] >= 0 || (spill[foot] <= -1e8 && !held)) continue;
    const Floats* bound = held && spill[foot] < level - 0.01 ? &*g.still : nullptr;
    all.assign(1, foot);
    lakeOf[foot] = static_cast<int16_t>(n);
    for (std::size_t c = 0; c < all.size(); c++) {
      const int k = all[c], i = k % nx, j = k / nx;
      for (int e = 0; e < 8; e++) {
        const int a = i + DI[e], b = j + DJ[e], p = b * nx + a;
        if (a >= 0 && b >= 0 && a < nx && b < nz && lakeOf[p] < 0 && !sea[p] && h[p] < level && (!bound || (*bound)[p] > -1e8)) lakeOf[p] = static_cast<int16_t>(n), all.push_back(p);
      }
    }
    l.level = level, l.deep = level - h[foot], l.area = all.size() * a2;
    kept.push_back(foot), lakes.push_back(std::move(l));
  }
  for (std::size_t n = 0; n < lakes.size(); n++) {
    const Lake& l = lakes[n];
    int k = kept[n];
    // (none runs out of one that does not stand full, but where somebody holds it)
    if (l.salt || (l.level < spill[k] - 0.05 && !isHeld(l.id))) k = -1;
    for (int i = 0; i < N && k >= 0 && lakeOf[k] == static_cast<int>(n); i++) k = flow.to[k];
    out.outlets.push_back(k);
  }
  return out;
}

void hold(const Model& model, Ground& g) {
  const int nx = g.nx, nz = g.nz;
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  Floats& h = g.h;
  if (!model.waters.held.empty()) g.still = Floats(static_cast<std::size_t>(nx) * nz, -1e9);
  for (const Waters::Held& l : model.waters.held) {
    const double cx = l.at[0], cz = l.at[1], R = l.radius;
    const uint32_t own = hash(model.seed, "held/" + l.id);
    const auto edge = fbm2(own, {.octaves = 4, .gain = 0.45});
    const double a = roll2(own, 1, 2) * TAU, ca = cos(a), sa = sin(a), fx = roll2(own, 3, 4) * 9;
    const auto off = [&](double x, double z) { return len(x, z) * (1 + 0.55 * edge(((x * ca + z * sa) / R) * 1.25 + fx, ((z * ca - x * sa) / R) * 1.25 + 0.5)) - R; };
    double level = orElse(l.level, INF);
    const auto at = [&](double x, double z) { return cubic(h, nx, nz, x / cell + hx, z / cell + hz); };
    // (no level said: that of the lowest ground round it, which it would run over)
    if (!l.level) for (int i = 0; i < 48; i++) for (const double r : {1.05, 1.2}) level = min(level, at(cx + R * r * cos((i / 48.0) * TAU), cz + R * r * sin((i / 48.0) * TAU)) - 0.3);
    const double deep = clamp(R * 0.11, 1.6, 45), far = R * 2.2 + 40;
    for (int j = static_cast<int>(max(0, ceil((cz - far) / cell + hz))); j <= min(nz - 1, (cz + far) / cell + hz); j++) for (int i = static_cast<int>(max(0, ceil((cx - far) / cell + hx))); i <= min(nx - 1, (cx + far) / cell + hx); i++) {
      const int k = j * nx + i;
      const double d = off((i - hx) * cell - cx, (j - hz) * cell - cz);
      if (d < 0) h[k] = min(h[k], level - deep * smooth(0, -0.6 * R, d) - min(1.2, -d * 0.09)), g.keep[k] = 1, (*g.still)[k] = level;
      // the shore goes up from the water, and a dam goes down again behind where the country is lower
      else h[k] = max(min(h[k], level + 0.7 + d * 0.3 + (d * d) / R), level + min(0.7, d * 0.12) - max(0, d - R * 0.22 - 8) * 0.25);
    }
  }
}

void shut(Ground& g, Lying& w, const List<River>& found) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  Floats& h = g.h;
  Bytes &sea = g.sea, free(N, 0);
  List<int16_t>& lakeOf = w.lakeOf;
  List<int> list;
  const auto round = [&](int k, auto f) {
    const int i = k % nx, j = k / nx;
    for (int e = 0; e < 8; e++) if (i + DI[e] >= 0 && j + DJ[e] >= 0 && i + DI[e] < nx && j + DJ[e] < nz) f(k + DI[e] + DJ[e] * nx);
  };
  for (int k = 0; k < N; k++) if (sea[k] && h[k] < 0) list.push_back(k);
  for (std::size_t c = 0; c < list.size(); c++) round(list[c], [&](int p) { if (!sea[p] && lakeOf[p] < 0 && h[p] < 0) sea[p] = 1, list.push_back(p); });
  // (one that leaves a lake or comes to it keeps the lake's level up to its rim, which stays whole; one that was said goes as it was said)
  for (const River& r : found) if (every(w.lakes, [&](const Lake& l) { return l.id != r.from; })) for (std::size_t i = 0; i < r.line.size(); i++) {
    const double u = r.line[i][0] / cell + hx, v = r.line[i][1] / cell + hz, q = (r.width[i] / 2 + r.bank[i]) / cell + 1;
    for (int b = static_cast<int>(max(0, ceil(v - q))); b <= min(nz - 1, v + q); b++) for (int a = static_cast<int>(max(0, ceil(u - q))); a <= min(nx - 1, u + q); a++) free[b * nx + a] = 1;
  }
  // (what is raised beside one may still be under another)
  for (bool again = true; again;) {
    again = false;
    for (int k = 0; k < N; k++) if (lakeOf[k] >= 0) {
      const int n = lakeOf[k];
      const double level = w.lakes[n].level;
      round(k, [&](int p) {
        if (lakeOf[p] != n && h[p] < level && !free[p] && !sea[p]) h[p] = level + 0.02, lakeOf[p] = -1, again = true;
      });
    }
  }
}

List<uint16_t> bodies(const Ground& g, const List<Lake>& lakes, const List<int16_t>& lakeOf) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  List<uint16_t> body(N);
  const auto level = [&](int b) { return b == SEA ? 0 : lakes[b - LAKE].level; };
  List<int> front, next;
  for (int k = 0; k < N; k++) {
    body[k] = static_cast<uint16_t>(g.sea[k] ? SEA : lakeOf[k] >= 0 ? LAKE + lakeOf[k] : NONE);
    if (body[k]) front.push_back(k);
  }
  // (what would come over a point in this pass, 0 for nothing yet)
  List<uint16_t> want(N, 0);
  for (int pass = static_cast<int>(max(2, ceil(24 / g.cell))); pass > 0; pass--) {
    next.clear();
    for (const int k : front) {
      const int i = k % nx, j = k / nx, b = body[k];
      const double y = level(b);
      for (int e = 0; e < 8; e++) {
        const int p = i + DI[e], q = j + DJ[e], n = q * nx + p;
        if (p < 0 || q < 0 || p >= nx || q >= nz || body[n] || g.h[n] < y) continue;
        if (!want[n]) next.push_back(n), want[n] = static_cast<uint16_t>(b);
        else if (y < level(want[n])) want[n] = static_cast<uint16_t>(b);
      }
    }
    for (const int k : next) body[k] = want[k], want[k] = 0;
    std::swap(front, next);
  }
  return body;
}

Bytes openOf(const Frame& frame, const Bytes& sea, const List<int>& shut, double near) {
  const int nx = frame.nx, nz = frame.nz, r = static_cast<int>(ceil(near / frame.cell));
  Bytes open(static_cast<std::size_t>(nx) * nz, 0);
  edgeOf(nx, nz, [&](int k) { open[k] = 1; });
  for (const int s : shut) {
    const int i = s % nx, j = s / nx;
    for (int b = max(0, j - r); b <= min(nz - 1, j + r); b++) for (int a = max(0, i - r); a <= min(nx - 1, i + r); a++) open[b * nx + a] = 0;
  }
  for (std::size_t k = 0; k < open.size(); k++) if (sea[k]) open[k] = 1;
  return open;
}

}  // namespace env::land
