#include "rivers.h"
#include "line.h"

namespace env::land {
namespace {
/** Metres across of a river that drains so many m² of country with so much rain. */
double widthOf(double area, double rain) { return clamp(0.9 + 6.2 * sqrt((area / 1e6) * runoff(rain)), 1, 160); }
double depthOf(double width) { return clamp(0.16 * pow(width, 0.72), 0.15, 7); }
/** Steeper than this a river falls, metres to a metre along. */
constexpr double STEEP = 0.62;
}  // namespace

double areaOf(double width, double rain) {
  const double w = max(0, width - 0.9) / 6.2;
  return min(4e10, ((w * w) / runoff(max(0.15, rain))) * 1e6);
}

Bed bedOf(const River& r, double step) {
  const int n = static_cast<int>(r.line.size());
  Bed out{Doubles(n, 0.0), Doubles(n), Doubles(n)};
  auto& [at, half, depth] = out;
  for (int i = 0; i < n; i++) half[i] = max(r.width[i] / 2, step * 1.05), depth[i] = max(r.depth[i], 0.3);
  for (int i = 1; i < n; i++) at[i] = at[i - 1] + len(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]);
  for (const River::Fall& f : r.falls) {
    if (f.at + 1 >= n) continue;
    // the pool it has beaten out under it
    // (of the river's own width: that of the pool it lies in would grow from each step of a cascade to the next)
    const double wide = max(r.width[f.at] / 2, step * 1.05), long_ = wide * 2 + f.pool * 2;
    for (int i = f.at + 1; i < n && at[i] - at[f.at + 1] < long_; i++) {
      const double k = 1 - smooth(long_ * 0.4, long_, at[i] - at[f.at + 1]);
      depth[i] = max(depth[i], f.pool * k), half[i] = max(half[i], wide * lerp(1, 1.5, k));
    }
  }
  return out;
}

List<int> track(const Ring& line, const Frame& g) {
  const int nx = g.nx, nz = g.nz;
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  List<int> out;
  for (std::size_t s = 0; s + 1 < line.size(); s++) {
    const double ax = line[s][0] / cell + hx, az = line[s][1] / cell + hz, bx = line[s + 1][0] / cell + hx, bz = line[s + 1][1] / cell + hz, n = max(1, ceil(max(abs(bx - ax), abs(bz - az))));
    for (int i = 0; i <= n; i++) {
      const double u = round(lerp(ax, bx, i / n)), v = round(lerp(az, bz, i / n));
      if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
      const int k = static_cast<int>(v) * nx + static_cast<int>(u);
      if (out.empty() || out.back() != k) out.push_back(k);
    }
  }
  return out;
}
List<int> keepSaid(const Model& model, Ground& g) {
  List<int> comes;
  const int nx = g.nx, nz = g.nz;
  if (model.waters.said.empty()) return comes;
  g.forced = Ints(static_cast<std::size_t>(nx) * nz, -1);
  Ints& forced = *g.forced;
  g.ways.emplace();
  for (const Waters::Said& r : model.waters.said) {
    const List<int> all = track(r.line, g);
    List<List<int>> ways(1);
    std::unordered_set<int> own;
    bool over = false;
    const auto go = [&](int k) {
      if (own.insert(k).second) ways.back().push_back(k);
      // (one that comes to another ends there)
      return over = forced[k] >= 0;
    };
    for (std::size_t i = 0; i < all.size(); i++) {
      const int k = all[i], last = i ? all[i - 1] : k, d = k - last;
      // (one that goes out over the edge and comes in again somewhere else begins there anew)
      if (i && (abs(k % nx - last % nx) > 1 || abs(k / nx - last / nx) > 1)) ways.emplace_back(), own.clear(), over = false;
      else if (over) continue;
      // (by the lower corner and not aslant, or water could slip over between two of its points)
      else if (abs(d) == nx + 1 || abs(d) == nx - 1) {
        const int p = last + (d > 0 ? nx : -nx), q = k - (d > 0 ? nx : -nx);
        if (go(g.h[p] < g.h[q] ? p : q)) continue;
      }
      go(k);
    }
    for (List<int>& way : ways) {
      if (way.size() < 2) continue;
      const int s = way[0];
      g.own[s] += areaOf(r.width, model.climate.rain);
      if (s % nx == 0 || s % nx == nx - 1 || s < nx || s >= nx * (nz - 1)) comes.push_back(s);
      for (std::size_t c = 0; c + 1 < way.size(); c++) if (forced[way[c]] < 0) forced[way[c]] = way[c + 1];
      g.ways->push_back(std::move(way));
    }
  }
  runDown(g);
  return comes;
}
void runDown(Ground& g) {
  if (g.ways) for (int again = 0; again < 2; again++) for (const List<int>& way : *g.ways) {
    // (and that stays over the sea until it is there, or the sea would come up it)
    const int mouth = findIndex(way, [&](int k) { return g.sea[k] == 1; });
    double y = INF;
    for (int i = 0; i < static_cast<int>(way.size()); i++) {
      const int k = way[i];
      // (over a lake that is held it goes at the water's level, and its bed stays)
      const bool lake = g.still && (*g.still)[k] > g.h[k];
      y = min(y - 0.002, lake ? (*g.still)[k] : g.h[k]);
      if (!lake) g.h[k] = i < mouth ? max(y, 0.002 * (mouth - i)) : y;
    }
  }
}
void refill(Ground& g, const Floats& was) {
  const int nx = g.nx, nz = g.nz;
  Floats& h = g.h;
  List<int> list;
  if (g.ways) for (const List<int>& way : *g.ways) for (const int k : way) if (!g.sea[k]) list.push_back(k);
  const auto dug = [&](int k) { return h[k] < 0 && was[k] >= 0 && !g.sea[k]; };
  for (const int k : list) if (dug(k)) h[k] = was[k];
  for (std::size_t c = 0; c < list.size(); c++) for (int e = 0; e < 8; e++) {
    const int k = list[c], i = k % nx + DI[e], j = k / nx + DJ[e], p = j * nx + i;
    if (i >= 0 && j >= 0 && i < nx && j < nz && dug(p)) h[p] = was[p], list.push_back(p);
  }
}

namespace {
struct Way {
  Str id;
  Ring line;
  Str from;
  /** What it runs into, and the level of that; -Infinity over the edge. */
  Str into;
  double end;
  /** The level it begins at, where that is another water's. */
  double begin;
  /** One width for all of it, or one for each part. */
  double wide;
  Floats width;
  Opt<double> depth;
  double first() const { return width.empty() ? wide : width.front().v; }
  double last() const { return width.empty() ? wide : width.back().v; }
};
/** A river that is found, with what is asked of it for those that come after. */
struct Known {
  River r;
  Line line;
  Opt<Doubles> half;
  /** Whether a place is in it, or no farther than `more` off it. */
  bool wets(const V2& p, double more = 0) { return line.near(p[0], p[1]) <= r.width[line.at] / 2 + more; }
  bool falls() const { return some(r.falls, [&](const River::Fall& f) { return f.at == line.at; }); }
  /** Its level at the place of it that was found last. */
  double there() const { return falls() ? r.level[line.at + 1].v : lerp(r.level[line.at], r.level[line.at + 1], line.t); }
};
/** What another river is at a place: its level at the nearest point of its line, and how far off its edge is. */
struct Other {
  struct There { double level, off; };
  Known& of;
  Other(Known& of, double step) : of(of) { if (!of.half) of.half = bedOf(of.r, step).half; }
  There operator()(const V2& p) const {
    const Line& l = of.line;
    const double far = of.line.near(p[0], p[1]), level = of.there();
    return {level, far - lerp((*of.half)[l.at], (*of.half)[l.at + 1], l.t)};
  }
};

/** A stream that joins makes a river wider over some way, not at a step. */
Floats evenedWidth(const Floats& f) {
  const int L = static_cast<int>(f.size()), r = static_cast<int>(max(2, round(L / 40.0)));
  Floats s(L);
  for (int i = 0; i < L; i++) {
    double t = 0;
    int n = 0;
    for (int q = max(0, i - r); q <= min(L - 1, i + r); q++) t += f[q], n++;
    s[i] = t / n;
  }
  return s;
}

/** A line with a point at least every `step` metres, evenly. */
Ring evened(const Ring& line, double step) {
  const Line l(line);
  const int n = static_cast<int>(max(1, ceil(l.long_ / step)));
  Ring out;
  out.reserve(n + 1);
  for (int c = 0, i = 0; c <= n; c++) {
    const double s = (l.long_ * c) / n;
    while (i < l.many - 1 && l.gone[i + 1] < s) i++;
    const double d = l.gone[i + 1] - l.gone[i], t = d > 0 ? clamp((s - l.gone[i]) / d) : 0;
    out.push_back({lerp(line[i][0], line[i + 1][0], t), lerp(line[i][1], line[i + 1][1], t)});
  }
  return out;
}
/** A line without the loops by which it comes back so near to itself that the water breaks through between the two: there it goes straight across. */
Ring shortened(const Ring& line, double apart) {
  const Doubles gone = Line(line).gone;
  const int n = static_cast<int>(line.size());
  Ring out;
  for (int i = 0; i < n; i++) {
    out.push_back(line[i]);
    for (int j = n - 1; j > i && gone[j] - gone[i] > 3 * apart; j--) if (len(line[j][0] - line[i][0], line[j][1] - line[i][1]) < apart) {
      i = j - 1;
      break;
    }
  }
  return out;
}
/** What of a line is in the place, cut at its edge: from the first point in it to the first out of it again. */
Ring inside(const Ring& line, const V2& size) {
  const double w = size[0], d = size[1];
  const auto ok = [&](const V2& p) { return abs(p[0]) <= w / 2 && abs(p[1]) <= d / 2; };
  const auto cut = [&](const V2& a, const V2& b) {
    // (from a, in the place, towards b, out of it)
    double t = 1;
    if (abs(b[0]) > w / 2) t = min(t, ((b[0] > 0 ? w / 2 : -w / 2) - a[0]) / (b[0] - a[0]));
    if (abs(b[1]) > d / 2) t = min(t, ((b[1] > 0 ? d / 2 : -d / 2) - a[1]) / (b[1] - a[1]));
    return V2{clamp(lerp(a[0], b[0], t), -w / 2, w / 2), clamp(lerp(a[1], b[1], t), -d / 2, d / 2)};
  };
  Ring out;
  for (std::size_t i = 0; i < line.size(); i++) {
    if (ok(line[i])) {
      if (out.empty() && i > 0) out.push_back(cut(line[i], line[i - 1]));
      out.push_back(line[i]);
    } else if (!out.empty()) {
      out.push_back(cut(line[i - 1], line[i]));
      break;
    }
  }
  return out;
}

/** The way of a river over the raster as a river goes: no corner of the grid left, close to the bottom of a gorge, winding where there is room. */
Ring wind(const Model& model, const Ground& g, const List<int>& path, double wide, uint32_t seed, Call<double(int)> widthAt) {
  const int nx = g.nx, nz = g.nz, n = static_cast<int>(path.size());
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  const Floats& h = g.h;
  Doubles X(n), Z(n), room(n), W(n);
  for (int i = 0; i < n; i++) {
    const double w = widthAt(path[i]);
    X[i] = (path[i] % nx - hx) * cell, Z[i] = (path[i] / nx - hz) * cell, W[i] = i && w < W[i - 1] ? W[i - 1] : w;
  }
  const int reach = static_cast<int>(max(2, round((wide * 2.5) / cell) + 2));
  for (int i = 0; i < n; i++) {
    // how far to either side the ground stays near the level of the water
    const int a = max(0, i - reach), b = min(n - 1, i + reach);
    const double dx = X[b] - X[a], dz = Z[b] - Z[a], l = either(len(dx, dz), 1), y = h[path[i]], far = 4 * wide + 24;
    const auto at = [&](double s) { return cubic(h, nx, nz, (X[i] - (dz / l) * s) / cell + hx, (Z[i] + (dx / l) * s) / cell + hz); };
    double free = far;
    for (const int side : {-1, 1}) for (double s = cell; s < free; s += cell) if (abs(at(s * side) - y) > 1 + 0.035 * s) free = s;
    room[i] = free;
  }
  const auto even = [&](Doubles& f, int r, int times) {
    for (int t = 0; t < times; t++) {
      const Doubles was = f;
      for (int i = 1; i < n - 1; i++) {
        const int q = min(r, i, n - 1 - i);
        double s = 0;
        for (int k = -q; k <= q; k++) s += was[i + k];
        f[i] = s / (2 * q + 1);
      }
    }
  };
  even(room, 3, 2);
  const Doubles x0 = X, z0 = Z;
  const int r = static_cast<int>(max(1, round((1.2 * wide) / cell + 1.5)));
  even(X, r, 3), even(Z, r, 3);
  for (int i = 0; i < n; i++) {
    const double most = max(cell * 0.9, room[i] * 0.8), dx = X[i] - x0[i], dz = Z[i] - z0[i], d = len(dx, dz);
    if (d > most) X[i] = x0[i] + (dx * most) / d, Z[i] = z0[i] + (dz * most) / d;
  }
  even(X, 1, 2), even(Z, 1, 2);
  Ring line(n);
  for (int i = 0; i < n; i++) line[i] = {X[i], Z[i]};
  line = evened(line, max(cell * 0.7, wide * 0.4));
  // bends about eleven widths from one to the next like it, thrown wide where the floor is and lagging behind themselves as real ones do
  const Line l(line);
  const int many = static_cast<int>(line.size());
  const auto turn = noise2(seed), size = noise2(seed + 1);
  const double limX = model.size[0] / 2, limZ = model.size[1] / 2;
  Ring out;
  out.reserve(many);
  double phase = (seed & 255) / 40.0, last = 0;
  for (int i = 0; i < many; i++) {
    const double s = l.gone[min(i, l.many)], p = (s / l.long_) * (n - 1);
    const int k = static_cast<int>(min(n - 2, floor(p)));
    const double w = lerp(W[k], W[k + 1], p - k), free = lerp(room[k], room[k + 1], p - k), wave = 10 + 11 * w, fall = max(0, h[path[max(0, k - reach)]] - h[path[min(n - 1, k + reach)]]) / (2 * reach * cell), idle = smooth(0.035, 0.004, fall);
    phase += ((s - last) / wave) * TAU * (1 + 0.8 * turn(s / wave / 1.7, 3.3)), last = s;
    const double ends = smooth(0, wave * 0.7, s) * smooth(0, wave * 0.7, l.long_ - s), a = min(free * 0.75, (w + 1) * 3) * smooth(w * 0.8, w * 3, free) * clamp(0.55 + 0.95 * size(s / wave / 2.1, 7.7)) * lerp(0.25, 1, idle) * ends;
    const V2 &b = line[min(many - 1, i + 2)], &c = line[max(0, i - 2)];
    const double dx = b[0] - c[0], dz = b[1] - c[1], d = either(len(dx, dz), 1), side = a * sin(phase), on = -0.32 * a * sin(2 * phase + 0.4 * cos(phase));
    out.push_back({clamp(line[i][0] - (dz / d) * side + (dx / d) * on, -limX, limX), clamp(line[i][1] + (dx / d) * side + (dz / d) * on, -limZ, limZ)});
  }
  return out;
}

V2 place(const Ring& line, const Doubles& gone, int k, double s) {
  const double t = clamp((s - gone[k]) / max(1e-6, gone[k + 1] - gone[k]));
  return {lerp(line[k][0], line[k + 1][0], t), lerp(line[k][1], line[k + 1][1], t)};
}
/** Gives a river its level: under its banks, never rising, tied to what it leaves and what it comes to; and where it drops, falls. As far as `lip` it has the level it begins at, and in the water of the `main` river it runs into the level of that. */
void graded(const Ground& g, River& r, double begin, double end, int lip, const Other* main) {
  const int nx = g.nx, nz = g.nz, L = static_cast<int>(r.line.size());
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  const auto at = [&](const V2& p) { return cubic(g.h, nx, nz, p[0] / cell + hx, p[1] / cell + hz); };
  Doubles raw(L), gone(L, 0.0);
  double top = begin;
  for (int i = 0; i < L; i++) {
    if (i) gone[i] = gone[i - 1] + len(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]);
    if (!lip || i > lip) top = min(top, at(r.line[i]) - 0.25 - r.depth[i] * 0.35);
    raw[i] = max(top, end);
  }
  // where it goes over an edge: a fall is not evened into a slope, however wide the river is
  Bytes brink(L, 0);
  for (int i = 0; i + 1 < L; i++) {
    int j = i + 1;
    while (j + 1 < L && gone[j + 1] - gone[i] < 14) j++;
    if (raw[i] - raw[j] > 3 && raw[i] - raw[j] > STEEP * (gone[j] - gone[i])) for (int k = i; k <= j; k++) if (raw[max(i, k - 1)] - raw[min(j, k + 1)] > 0.3) brink[k] = 1;
  }
  Ints from(L), till(L);
  for (int i = 0, a = 0; i < L; i++) if (from[i] = a; brink[i]) a = i + 1;
  for (int i = L - 1, b = L; i >= 0; i--) if (till[i] = b; brink[i]) b = i;
  // evened over some widths (a mean of what never rises never rises), but nowhere over the ground
  const double span = max(8, min(60, r.width[L - 1] * 5));
  Doubles lv(L), sum(L + 1, 0.0);
  for (int i = 0; i < L; i++) sum[i + 1] = sum[i] + raw[i];
  for (int i = 0, a = 0, b = 0; i < L; i++) {
    while (b < L && gone[b] <= gone[i] + span) b++;
    while (gone[a] < gone[i] - span) a++;
    const int c = max(a, from[i]), d = min(b, till[i]);
    lv[i] = brink[i] || d <= c ? raw[i] : min(raw[i], (sum[d] - sum[c]) / (d - c));
  }
  if (begin < INF) for (int i = 0; i < L && gone[i] < gone[lip] + 10; i++) {
    // (it comes down from there no higher than the ground it goes over)
    const double y = lerp(begin, lv[i], clamp((gone[i] - gone[lip]) / 10));
    lv[i] = i <= lip ? begin : min(begin, lip ? max(lv[i], min(y, at(r.line[i]) - 0.1)) : y);
  }
  // a small step at its end is cut back into a slope; a great one is a fall
  if (end > -INF) {
    int m = L - 1;
    while (main && m > lip + 1 && (*main)(r.line[m - 1]).off <= 0) m--;
    const double low = main ? max(end, (*main)(r.line[m]).level) : end, high = lv[m - 1] - low, tip = max(0.12, begin < INF ? (begin - low) / max(1, gone[m] - gone[lip]) : 0);
    for (int i = m; i > lip && gone[m] - gone[i] < 45; i--) lv[i] = max(low, high < 4 ? min(lv[i], low + (gone[m] - gone[i]) * tip) : lv[i]);
    std::fill(lv.begin() + m + 1, lv.end(), end), lv[m] = low;
  }
  for (int i = 1; i < L; i++) lv[i] = min(lv[i], lv[i - 1]);
  for (int i = 0; i < L; i++) lv[i] = max(lv[i], end);
  // where it goes on steeper than a stream runs over stones, and high enough for a fall: to which point, by the point it begins at
  Ints falling(L);
  Bytes sheer(L);
  // (over again: a drop that is none is run down to from farther up, and what is lower for it may be the foot of one)
  for (int again = 0, foot = lip; again < 3; again++) {
    std::fill(falling.begin(), falling.end(), 0), std::fill(sheer.begin(), sheer.end(), uint8_t{0});
    for (int i = 0; i + 1 < L; i++) {
      // (a fall begins where the water goes down, not on the level before it)
      if (lv[i] - lv[i + 1] < 0.02) continue;
      int b = i, last = i;
      while (b + 1 < L && gone[b + 1] - gone[last] < 14) {
        if (lv[b] - lv[b + 1] > STEEP * (gone[b + 1] - gone[b])) last = b + 1;
        b++;
        if (last < b - 3) break;
      }
      // (over the lip of a lake, that stays where it is, also a small one)
      const double drop = lv[i] - lv[last];
      if (last == i || drop < (lip && i == lip ? 1.2 : 3) || drop < 0.55 * (gone[last] - gone[i])) continue;
      falling[i] = last, std::fill(sheer.begin() + i, sheer.begin() + last, uint8_t{1}), foot = last, i = last - 1;
    }
    if (again == 2) break;
    // under its last fall it comes to the level of what it runs into as that is come to from any side
    if (main) for (int i = foot + 1; i < L - 1; i++) {
      const auto [y, off] = (*main)(r.line[i]);
      if (off > 0) lv[i] = min(lv[i], y + above(off));
    }
    for (int i = L - 2; i > lip; i--) if (!sheer[i]) lv[i] = min(lv[i], lv[i + 1] + (STEEP - 0.02) * (gone[i + 1] - gone[i]));
  }

  Ring line;
  Doubles level, width, depth;
  List<River::Fall> falls;
  double apart = 0;
  for (int i = 1; i < L; i++) apart = max(apart, gone[i] - gone[i - 1]);
  apart += 1e-3;
  const auto add = [&](const V2& p, double y, int k) { line.push_back(p), level.push_back(y), width.push_back(r.width[k]), depth.push_back(r.depth[k]); };
  const auto put = [&](const V2& p, double y, int k) {
    // (no farther from the last than its points were before)
    const int n = static_cast<int>(line.size()) - 1;
    if (n >= 0 && !(falls.size() && falls.back().at == n)) {
      const V2 a = line[n];
      const double was = level[n], many = ceil(len(p[0] - a[0], p[1] - a[1]) / apart);
      for (int q = 1; q < many; q++) add({lerp(a[0], p[0], q / many), lerp(a[1], p[1], q / many)}, lerp(was, y, q / many), k);
    }
    add(p, y, k);
  };
  for (int i = 0; i < L; i++) {
    put(r.line[i], lv[i], i);
    if (!falling[i]) continue;
    const int last = falling[i];
    const double drop = lv[i] - lv[last];
    // one fall, or some of a height; each lip where the ground comes down to it, and all but level from a foot to the next lip
    const int many = static_cast<int>(max(1, round(drop / 38)));
    const auto where = [&](double y) {
      int c = i;
      while (c < last - 1 && lv[c + 1] > y) c++;
      const double d = lv[c] - lv[c + 1];
      return std::pair<int, double>(c, gone[c] + (d > 0 ? clamp((lv[c] - y) / d) : 0) * (gone[c + 1] - gone[c]));
    };
    const auto footOf = [&](int n) { return lv[i] - (drop * n) / many; };
    double a = lv[i];
    for (int q = 0; q < many;) {
      int n = q + 1;
      auto [k, s] = where(a);
      double to = n < many ? where(footOf(n)).second : gone[last];
      const double near = clamp((a - footOf(n)) * 0.1, 0.8, max(1, min(3, apart)));
      // (two lips closer than that are one)
      while (n < many && to - s < near + 1.5) n++, to = n < many ? where(footOf(n)).second : gone[last];
      const double foot = footOf(n);
      if (q) put(place(r.line, gone, k, s), a - 0.01, k);
      falls.push_back({static_cast<int>(line.size()) - 1, level.back(), foot, clamp((a - foot) * 0.18, 0.8, 9)});
      const double f = min(gone[last] - 0.01, s + near);
      while (k < last - 1 && gone[k + 1] < f) k++;
      put(place(r.line, gone, k, f), foot, k);
      for (int c = k + 1; c < last && gone[c] < to - 0.5; c++) if (gone[c] > f + 0.5) put(r.line[c], foot - 0.002 * (gone[c] - f), c);
      q = n, a = foot;
    }
    for (int c = last; c < L && lv[c] > level.back(); c++) lv[c] = level.back();
    i = last - 1;
  }
  const int M = static_cast<int>(line.size());
  Floats speed(M), bank(M);
  Doubles run(M, 0.0);
  // (as was done above, for the points that are new)
  bool there = true;
  if (main) for (int i = M - 2; i > (falls.empty() ? lip : falls.back().at); i--) {
    const auto [y, off] = (*main)(line[i]);
    there = there && off <= 0;
    level[i] = there ? max(level[i + 1], y) : min(level[i], y + above(off));
  }
  for (int i = 1; i < M; i++) run[i] = run[i - 1] + len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]), level[i] = max(end, min(level[i], level[i - 1]));
  if (end > -INF) level[M - 1] = end;
  Bytes lips(M, 0);
  for (const River::Fall& f : falls) lips[f.at] = 1;
  for (int i = 0; i < M; i++) {
    int a = i, b = i;
    while (a > 0 && run[i] - run[a] < 12 && !lips[a - 1]) a--;
    while (b < M - 1 && run[b] - run[i] < 12 && !lips[b]) b++;
    speed[i] = clamp(0.25 + 11 * sqrt(max(0, (level[a] - level[b]) / max(1, run[b] - run[a]))) * pow(min(depth[i], 3), 0.66), 0.25, 6);
    bank[i] = 1.4 + width[i] * 0.55;
  }
  for (River::Fall& f : falls) f.top = level[f.at], f.foot = level[f.at + 1];
  r.line = std::move(line), r.falls = std::move(falls);
  r.level = Floats(level.begin(), level.end()), r.width = Floats(width.begin(), width.end()), r.depth = Floats(depth.begin(), depth.end()), r.bank = std::move(bank), r.speed = std::move(speed);
}

/** What a river does to the points of the raster it goes over, by point: how far it is, how low the ground may stand there at most, and how high at least (or none). Kept from river to river, as there is room for every point in it. */
struct Reached {
  Doubles far, low, up;
  List<int> all;
  explicit Reached(int N) : far(N, INF), low(N), up(N, -INF) {}
};
/** Cuts a river into the raster: no ground stands steep over its banks but where it falls, and none lies under its water beside it. `may` says how low a point may be cut that it would cut to a height, `lift` whether low ground beside the water may be raised over it: the bed of a lake may not. Gives the points it lies on. */
List<int> cutIn(Ground& g, const River& r, Floats& bed, Reached& at, Call<double(int, double)> may, Call<bool(int)> lift) {
  const int nx = g.nx, nz = g.nz;
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  Floats& h = g.h;
  for (int s = 0; s + 1 < static_cast<int>(r.line.size()); s++) {
    if (some(r.falls, [&](const River::Fall& f) { return f.at == s; })) continue;
    const double ax = r.line[s][0], az = r.line[s][1], bx = r.line[s + 1][0], bz = r.line[s + 1][1], dx = bx - ax, dz = bz - az, l2 = either(dx * dx + dz * dz, 1e-9), w = r.width[s] / 2, reach = w + r.bank[s] + cell * 3;
    const int i0 = static_cast<int>(max(0, floor((min(ax, bx) - reach) / cell + hx))), i1 = static_cast<int>(min(nx - 1, ceil((max(ax, bx) + reach) / cell + hx))), j0 = static_cast<int>(max(0, floor((min(az, bz) - reach) / cell + hz))), j1 = static_cast<int>(min(nz - 1, ceil((max(az, bz) + reach) / cell + hz)));
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
      const double x = (i - hx) * cell, z = (j - hz) * cell, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), d = len(x - ax - dx * t, z - az - dz * t);
      const int k = j * nx + i;
      // (by the stretch it is nearest to: what lies over a fall is not cut to the level of its foot)
      if (d > reach || d >= at.far[k]) continue;
      const double y = lerp(r.level[s], r.level[s + 1], t), side = max(0, d - w);
      if (at.far[k] == INF) at.all.push_back(k);
      at.far[k] = d, at.low[k] = y + 0.35 + side * lerp(0.75, 1.6, g.rock[k]) + (side * side) / 40;
      at.up[k] = d < w + r.bank[s] ? y + 0.1 + side * 0.02 : -INF;
    }
  }
  List<int> own;
  for (const int k : at.all) {
    const double least = at.up[k];
    h[k] = min(h[k], may(k, at.low[k]));
    at.far[k] = INF, at.up[k] = -INF;
    if (least == -INF) continue;
    if (h[k] < least && lift(k)) h[k] = min(least, h[k] + 2);
    bed[k] = max(bed[k], least);
    own.push_back(k);
  }
  at.all.clear();
  return own;
}
}  // namespace

List<River> rivers(const Model& model, Ground& g, Lying& w, const Floats& ice) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, step = model.grid.step, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0, long_ = max(model.size[0], model.size[1]), rain = model.climate.rain;
  const V2 size = model.size;
  const Waters& waters = model.waters;
  Floats& h = g.h;
  const Bytes& sea = g.sea;
  List<Lake>& lakes = w.lakes;
  const List<int16_t>& lakeOf = w.lakeOf;
  const Floats& area = w.area;
  const Ints &to = w.flow.to, &order = w.flow.order;
  // (they stay where they are while more are found)
  std::deque<Known> out;
  Ints of(N, -1);
  const auto P = [&](int k) { return V2{(k % nx - hx) * cell, (k / nx - hz) * cell}; };
  const auto point = [&](const V2& p) { return static_cast<int>(clamp(round(p[1] / cell + hz), 0, nz - 1)) * nx + static_cast<int>(clamp(round(p[0] / cell + hx), 0, nx - 1)); };
  const auto edge = [&](int k) { return k % nx == 0 || k % nx == nx - 1 || k < nx || k >= N - nx; };
  const auto wide = [&](int k) { return widthOf(area[k], rain); };
  // the ground next to a lake, which no river but its own may open
  List<int16_t> shore = lakeOf;
  for (int t = 0; t < 2; t++) {
    const List<int16_t> was = shore;
    for (int k = nx + 1; k < N - nx - 1; k++) if (was[k] < 0) for (int d = 0; d < 8 && shore[k] < 0; d++) shore[k] = was[k + DI[d] + DJ[d] * nx];
  }
  /** The lake a point is in or next to, or -1. */
  const auto beside = [&](int k) -> int {
    if (lakeOf[k] >= 0 || shore[k] < 0) return lakeOf[k];
    const int i = k % nx, j = k / nx;
    for (int d = 0; d < 8; d++) if (i + DI[d] >= 0 && j + DJ[d] >= 0 && i + DI[d] < nx && j + DJ[d] < nz && lakeOf[k + DI[d] + DJ[d] * nx] >= 0) return lakeOf[k + DI[d] + DJ[d] * nx];
    return -1;
  };
  // (and what another river lies in already)
  Floats bed(N, -INF);
  Reached reached(N);
  const auto make = [&](const Way& way, Known* main, Known* parent) {
    const double half = way.last() / 2;
    double end = way.end;
    Ring line = shortened(way.line, 2 * half + 4 * step);
    if (main) {
      // it ends on the middle of the river it runs into, where its water first comes to that river's, and never on a fall; one that leaves a lake goes on to where that river has come down to the lake, and if it nowhere does there is none
      Line& l = main->line;
      std::size_t c = 1;
      while (c < line.size() - 1 && !(main->wets(line[c], half) && main->there() <= way.begin)) c++;
      l.near(line[c][0], line[c][1]);
      // (less than a span is a ripple where they meet and is drawn as one: no brook is left out for that)
      if (main->there() > way.begin + 0.2) return;
      end = min(main->there(), way.begin), line.resize(c), line.push_back(main->falls() ? main->r.line[l.at + 1] : l.place(l.along));
    }
    line = inside(line, size);
    if (line.size() < 2) return;
    line = evened(line, clamp(way.first() / 2, 2 * step, 9) * 0.96);
    const int L = static_cast<int>(line.size());
    Floats width(L), depth(L);
    for (int i = 0; i < L; i++) width[i] = way.width.empty() ? way.wide : way.width[static_cast<int>(round((static_cast<double>(i) / (L - 1)) * (static_cast<int>(way.width.size()) - 1)))].v, depth[i] = way.depth ? *way.depth : depthOf(width[i]);
    // it keeps the level of a lake that it leaves as far as the lip of it, and only past that goes down
    const int left = findIndex(lakes, [&](const Lake& l) { return l.id == way.from; });
    int lip = 0;
    if (left >= 0) {
      double top = -INF;
      for (int i = 0; i < L && beside(point(line[i])) == left; i++) {
        const double y = cubic(h, nx, nz, line[i][0] / cell + hx, line[i][1] / cell + hz);
        if (y >= min(top, way.begin - 0.3)) lip = i, top = max(top, y);
      }
    }
    // (which it goes over at the lowest point of the rim, or close by it where it winds)
    if (left >= 0 && w.outlets[left] >= 0) {
      const V2 p = P(w.outlets[left]);
      double near = cell * 1.5;
      for (int i = 0; i < L && len(line[i][0] - line[0][0], line[i][1] - line[0][1]) < cell * 4; i++) {
        const double d = len(line[i][0] - p[0], line[i][1] - p[1]);
        if (d < near) near = d, lip = max(lip, i);
      }
    }
    // (and that of a river as far as it is in its water)
    if (parent) for (const Other leaves(*parent, step); lip + 2 < L && leaves(line[lip + 1]).off <= 0;) lip++;
    River r{.id = way.id, .from = way.from, .into = way.into, .line = std::move(line), .width = std::move(width), .depth = std::move(depth)};
    const Opt<Other> other = main ? Opt<Other>(Other(*main, step)) : Opt<Other>();
    graded(g, r, way.begin, end, lip, other ? &*other : nullptr);
    const auto its = [&](int k) { const Str& id = lakes[shore[k]].id; return id == way.from || id == way.into; };
    const auto least = [&](int k) -> double {
      if (shore[k] < 0) return bed[k];
      const double level = lakes[shore[k]].level;
      return max(bed[k], its(k) ? (beside(k) >= 0 ? level + 0.02 : -INF) : level + 0.3);
    };
    List<int> own = cutIn(g, r, bed, reached, [&](int k, double y) { return ice[k] > 0 || sea[k] ? static_cast<double>(h[k]) : max(y, least(k)); }, [&](int k) { return ice[k] == 0 && !sea[k] && lakeOf[k] < 0 && (shore[k] < 0 || its(k)) && bed[k] == -INF; });
    // (its points, those in its water and those it goes past the corner of: nothing slips over it between two of them)
    const List<int> all = track(r.line, g);
    for (std::size_t i = 0; i < all.size(); i++) {
      const int k = all[i], d = i ? k - all[i - 1] : 0;
      own.push_back(k);
      if (abs(d) == nx + 1 || abs(d) == nx - 1) own.push_back(all[i - 1] + (d > 0 ? nx : -nx)), own.push_back(k - (d > 0 ? nx : -nx));
    }
    for (const int k : own) if (of[k] < 0) of[k] = static_cast<int>(out.size());
    const Line l(r.line);
    out.push_back({std::move(r), l, {}});
  };
  const auto wet = [&](int k) { return lakeOf[k] >= 0 || sea[k]; };
  /** Whose water a point is in; nobody's: an empty word. */
  const auto water = [&](int k) -> Str { return lakeOf[k] >= 0 ? lakes[lakeOf[k]].id : sea[k] ? "sea" : ""; };
  const auto levelOf = [&](const Str& id) { const Lake* l = find(lakes, [&](const Lake& l) { return l.id == id; }); return id == "sea" ? 0 : l ? l->level : -INF; };
  const auto lies = [&](const V2& p, double more = 0) -> Known* { for (Known& r : out) if (r.wets(p, more)) return &r; return nullptr; };

  // those that were said, the widest first, as others may run into them or leave them as arms
  const auto holds = [&](const V2& p) { return abs(p[0]) <= size[0] / 2 && abs(p[1]) <= size[1] / 2; };
  List<Waters::Said> said = waters.said;
  sort(said, [](const Waters::Said& a, const Waters::Said& b) { return b.width - a.width; });
  for (const Waters::Said& s : said) {
    // (one that goes out of the place and comes in again is as many rivers as it has stretches in it)
    const Ring line = evened(s.line, cell);
    const int L = static_cast<int>(line.size());
    List<std::array<int, 2>> runs;
    const std::size_t had = out.size();
    for (int c = 0; c < L; c++) if (holds(line[c])) { if (c && holds(line[c - 1])) runs.back()[1] = c; else runs.push_back({c, c}); }
    for (const auto& [a, last] : runs) for (int c = a; c < last;) {
      const double by = max(cell, s.width / 2);
      Known* const parent = lies(line[c], by);
      const int start = c;
      const Str first = water(point(line[c]));
      const bool rim = c > 0 || abs(line[c][0]) > size[0] / 2 - cell || abs(line[c][1]) > size[1] / 2 - cell;
      Str from = rim ? "in" : "spring";
      double begin = INF;
      if (parent) from = parent->r.id;
      else if (!first.empty()) from = first, begin = levelOf(first);
      while (c <= last && ((parent && parent->wets(line[c], by)) || (!first.empty() && water(point(line[c])) == first))) c++;
      // (one that never leaves the water it begins in is none)
      if (c > last) break;
      // (it comes in at the edge itself, wherever its first point in the place is)
      const int head = parent || !first.empty() ? max(start, c - 1) : c == a && a > 0 ? a - 1 : start;
      Ring go;
      if (parent) begin = Other(*parent, step)(line[head]).level, go.push_back(parent->line.place(parent->line.along));
      Str into = "out";
      Known* main = nullptr;
      for (; c <= last; c++) {
        const Str on = water(point(line[c]));
        if (!on.empty() && (c + 1 >= L || water(point(line[c + 1])) == on)) {
          into = on;
          break;
        }
        if ((main = lies(line[c]))) break;
      }
      for (int i = head + (parent ? 1 : 0); i < min(L, c + 1); i++) go.push_back(line[i]);
      if (main) into = main->r.id;
      else if (into == "out" && c >= L && !edge(point(line[L - 1]))) {
        // one that ends on dry ground goes on the way the ground lets it
        for (int k = to[point(line[L - 1])]; k >= 0; k = to[k]) {
          go.push_back(P(k));
          if (wet(k)) into = water(k);
          else if (of[k] >= 0) main = &out[of[k]], into = main->r.id;
          if (into != "out") break;
        }
      }
      // (one that only cuts a corner of the shore has not left the lake, and one that only cuts a corner of the place is none)
      if (go.size() > 1 && go.size() * cell >= (!first.empty() && into == first ? 60 + 4 * s.width : from == "in" && into == "out" ? s.width : 0)) make({.id = s.id + "/" + std::to_string(out.size() - had + 1), .line = go, .from = from, .into = into, .end = levelOf(into), .begin = begin, .wide = s.width, .depth = s.depth}, main, parent);
      // (one that goes through a lake comes out of it again as another)
      if (into == "out" || into == "sea" || main) break;
      while (c < last && water(point(line[c + 1])) == into) c++;
    }
    // the longest of its stretches has its name, and the others that and a number, down the way it goes
    if (out.size() == had) continue;
    std::size_t longest = had;
    for (std::size_t i = had; i < out.size(); i++) if (out[i].line.long_ > out[longest].line.long_) longest = i;
    Named<Str> name{{out[longest].r.id, s.id}};
    int number = 2;
    for (std::size_t i = had; i < out.size(); i++) if (i != longest) name[out[i].r.id] = s.id + "/" + std::to_string(number++);
    for (std::size_t i = had; i < out.size(); i++) {
      River& r = out[i].r;
      r.id = name.at(r.id), r.from = name.get(r.from, r.from), r.into = name.get(r.into, r.into);
    }
  }

  // how much country it takes to feed a stream that is worth a line
  const double need = waters.rivers <= 0 ? INF : ((lerp(0.15, 0.006, pow(waters.rivers, 0.6)) * 0.4e6) / runoff(rain)) * max(1, pow(long_ / 1024, 0.9));
  Bytes stream(N, 0);
  Ints begins(N, -1), up(N, -1);
  List<int> mouths;
  for (int k = 0; k < N; k++) if (area[k] > need && !sea[k] && lakeOf[k] < 0 && ice[k] == 0) stream[k] = 1;
  if (waters.rivers > 0) for (int n = 0; n < static_cast<int>(w.outlets.size()); n++) {
    const int k = w.outlets[n];
    if (k < 0 || sea[k] || lakeOf[k] >= 0 || ice[k] > 0) continue;
    begins[k] = n;
    // (a lake that stands full runs over, however small it is)
    for (int q = k; q >= 0 && !sea[q] && lakeOf[q] < 0 && ice[q] == 0 && !stream[q]; q = to[q]) stream[q] = 1;
  }
  for (int c = N - 1; c >= 0; c--) {
    const int k = order[c], t = to[k];
    if (t >= 0 && stream[k] && begins[t] < 0 && (up[t] < 0 || area[k] > area[up[t]])) up[t] = k;
  }
  for (int k = 0; k < N; k++) if (stream[k] && of[k] < 0) {
    const int t = to[k];
    if (t < 0 || !stream[t] || of[t] >= 0 || up[t] != k) mouths.push_back(k);
  }
  // each is followed up from its mouth by its greater arm, the greatest river first
  sort(mouths, [&](int a, int b) { return either(area[b] - area[a], a - b); });
  int number = 0;
  for (const int m : mouths) {
    if (number >= 240) break;
    List<int> all;
    for (int k = m; k >= 0 && lakeOf[k] < 0; k = up[k]) all.push_back(k);
    std::reverse(all.begin(), all.end());
    // (it ends where it first comes to another, though its valley may go on beside that one)
    const int many = static_cast<int>(all.size());
    int a = 0;
    while (a < many && of[all[a]] >= 0) a++;
    if (a == many) continue;
    int b = a + 1;
    while (b < many && of[all[b]] < 0) b++;
    List<int> path(all.begin() + a, all.begin() + b);
    int t = b == many ? to[m] : all[b];
    // (one that is too short to be drawn is a part of what runs into it)
    while (t >= 0 && of[t] < 0 && !wet(t) && ice[t] == 0) path.push_back(t), t = to[t];
    // (water comes out of the ground at the foot of a steep place and not all down it)
    if (begins[path[0]] < 0 && !edge(path[0])) {
      std::size_t off = 0;
      while (path.size() - off > 6 && h[path[off]] - h[path[off + 6]] > 0.45 * 6 * cell) off++;
      path.erase(path.begin(), path.begin() + static_cast<std::ptrdiff_t>(off));
    }
    const int first = path[0], lake = begins[first];
    Known* const main = t >= 0 && of[t] >= 0 && !wet(t) ? &out[of[t]] : nullptr;
    const Str into = t < 0 ? "out" : wet(t) ? water(t) : main ? main->r.id : ice[t] > 0 ? "ice" : "out";
    if (path.size() * cell < 36 && lake < 0) continue;
    if (lake >= 0) {
      // (its first point is in the lake it leaves)
      int best = -1;
      for (int d = 0; d < 8; d++) {
        const int i = first % nx + DI[d], j = first / nx + DJ[d], q = j * nx + i;
        if (i >= 0 && j >= 0 && i < nx && j < nz && lakeOf[q] == lake && (best < 0 || h[q] < h[best])) best = q;
      }
      if (best >= 0) path.insert(path.begin(), best);
    }
    Floats width;
    for (const int k : path) width.push_back(wide(k));
    for (std::size_t i = 1; i < width.size(); i++) width[i] = max(width[i], width[i - 1]);
    if (t >= 0) path.push_back(t);
    if (path.size() < 2) continue;
    Str id;
    do id = "river" + std::to_string(++number);
    while (some(waters.said, [&](const Waters::Said& s) { return s.id == id; }));
    make({.id = id, .line = wind(model, g, path, width.back(), hash(model.seed, "river/" + std::to_string(number)), wide), .from = lake >= 0 ? lakes[lake].id : edge(first) && g.own[first] > cell * cell * 2 ? "in" : "spring", .into = into, .end = levelOf(into), .begin = lake >= 0 ? lakes[lake].level : INF, .width = evenedWidth(width)}, main, nullptr);
  }
  for (Lake& l : lakes) for (const Known& q : out) if (q.r.from == l.id) {
    l.out = q.r.id;
    break;
  }
  List<River> found;
  for (Known& one : out) found.push_back(std::move(one.r));
  return found;
}

}  // namespace env::land
