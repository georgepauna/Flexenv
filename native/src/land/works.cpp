#include "works.h"

namespace env::land {
using works::Edge;
using works::edgeOf;

Ring evenly(const Ring& line, double step) {
  Ring out;
  for (std::size_t i = 0; i + 1 < line.size(); i++) {
    const double ax = line[i][0], az = line[i][1], bx = line[i + 1][0], bz = line[i + 1][1];
    const int n = max(1, static_cast<int>(ceil(len(bx - ax, bz - az) / step - 1e-9)));
    for (int k = 0; k < n; k++) out.push_back({lerp(ax, bx, double(k) / n), lerp(az, bz, double(k) / n)});
  }
  if (!line.empty()) out.push_back(line.back());
  return out;
}
double offFlat(const Doubles& ring, double x, double z) {
  double far = INF;
  bool within = false;
  const int n = static_cast<int>(ring.size());
  const double* r = ring.data();
  for (int i = 0, j = n - 2; i < n; j = i, i += 2) {
    const double ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, px = x - ax, pz = z - az;
    double t = l2 > 0 ? (px * dx + pz * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const double ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez;
    if (d < far) far = d;
    if ((bz > z) != (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) within = !within;
  }
  return within ? -sqrt(far) : sqrt(far);
}

namespace {
/** How far along a line each of its points is. */
Doubles lengths(const Ring& line) {
  Doubles s(line.size());
  for (std::size_t i = 1; i < line.size(); i++) s[i] = s[i - 1] + len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return s;
}
Doubles flatRing(const Ring& r) {
  Doubles f;
  f.reserve(r.size() * 2);
  for (const V2& p : r) f.push_back(p[0]), f.push_back(p[1]);
  return f;
}
bool insideFlat(const Doubles& r, double x, double z) {
  bool within = false;
  for (int n = static_cast<int>(r.size()), i = 0, j = n - 2; i < n; j = i, i += 2)
    if ((r[i + 1] > z) != (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) within = !within;
  return within;
}

// ---- settling ---------------------------------------------------------------------------------------------
/** No skirt goes farther, metres. */
constexpr double FARTHEST = 60;
/** Coarse levels of the ground are held to a level as far past it as this, so its box is no less. */
constexpr double HOLD = 6;
/** How high the edge of dug water stands over it where the ground would not hold it. */
constexpr double RIM = 0.2;
/** How steeply ground higher than dug water is dug back from it, metres a metre. */
constexpr double BACK = 0.7;
/** Metres in which the end of a way comes down to the bank before a gap. */
constexpr double FACE = 1.2;
/** No bank round dug water runs down farther than this, metres. */
constexpr int BANK = 30;

double slopeOf(const Skirt& s) { const auto* by = s.as<Slope>(); return by ? tan((clamp(by->slope, 1, 80) * PI) / 180) : 0; }
/** What a skirt says in metres, no less than what is drawn as a step. */
double flatOf(const Skirt& s) { return max(0.01, *s.as<double>()); }
/** How far to either side of its line a way goes, or a trench with its slopes. */
double wideOf(const Work& k, double step) {
  if (const auto* w = k.as<work::Way>()) return w->width / 2;
  if (const auto* c = k.as<work::Channel>()) return c->width / 2 + max(c->sides, step);
  return 0;
}
/** Level so far past an outline or a way's edge that no square of the lattice its edge goes through has a corner in the skirt. */
double padOf(const Work& k, double step) {
  if (k.as<work::Way>()) return step;
  if (const auto* l = k.as<work::Level>()) return orElse(l->margin, 0) + step * 1.5;
  return step * 1.5;
}

double mean(const Ring& ring, const Fn<double(double, double)>& f) {
  const Rect b = boxOf(ring);
  const Doubles r = flatRing(ring);
  double s = 0, lo = INF, hi = -INF;
  int n = 0;
  for (int j = 0; j < 9; j++)
    for (int i = 0; i < 9; i++) {
      const double x = lerp(b[0], b[2], (i + 0.5) / 9), z = lerp(b[1], b[3], (j + 0.5) / 9);
      if (!insideFlat(r, x, z)) continue;
      const double y = f(x, z);
      s += y, n++, lo = min(lo, y), hi = max(hi, y);
    }
  // (what is level already stays at its own height to the last digit)
  return n ? (hi - lo < 1e-9 ? lo : s / n) : f(ring[0][0], ring[0][1]);
}
/** How far a slope of `rise` metres a metre runs out from `y` before it meets the ground. */
double daylight(const V2& at, const V2& out, double start, double y, double rise, const Fn<double(double, double)>& height) {
  for (double d = 1;; d = d * 1.4 + 0.6) {
    if (d >= FARTHEST) return FARTHEST;
    if (abs(height(at[0] + out[0] * (start + d), at[1] + out[1] * (start + d)) - y) <= rise * d) return d;
  }
}
Laid settleWay(const Work& work, const work::Way& w, const Before& b);
Laid settleChannel(const Work& work, const work::Channel& c, const Before& b);

Laid settlePool(const Work& work, const work::Pool& w, const Before& b) {
  struct Tally { Str of; int n; double level; };
  const double step = b.step;
  const List<Edge> edge = edgeOf(w.outline, 2);
  List<Tally> tally;
  double low = INF;
  const auto wet = map(edge, [&](const Edge& e) -> Opt<Str> {
    const auto found = b.water(e.at[0], e.at[1]);
    if (!found) { low = min(low, b.height(e.at[0], e.at[1])); return {}; }
    int i = findIndex(tally, [&](const Tally& t) { return t.of == found->of; });
    if (i < 0) i = static_cast<int>(tally.size()), tally.push_back({found->of, 0, 0});
    tally[i].n++, tally[i].level = found->level;
    return found->of;
  });
  sort(tally, [](const Tally& p, const Tally& q) { return q.n - p.n; });
  const Tally* tied = !tally.empty() && (!w.level || abs(*w.level - tally[0].level) < 0.05) ? &tally[0] : nullptr;
  const double y = tied ? tied->level : w.level ? *w.level : low - 0.3, pad = padOf(work, step);
  // (where the ground round it is lower than its water a bank is raised to hold it, but not where it is open to what it is joined to; where it is higher it is dug back)
  double most = 0;
  Ring mouth;
  for (std::size_t i = 0; i < edge.size(); i++) {
    const auto& [at, out] = edge[i];
    const bool open = tied && wet[i] && *wet[i] == tied->of;
    if (open) mouth.push_back(at);
    int d = 0;
    for (; d < BANK; d++) {
      const double h = b.height(at[0] + out[0] * (pad + d), at[1] + out[1] * (pad + d)) - y - RIM;
      if ((w.wall || h <= d * BACK) && (open || h >= -d / 2.0)) break;
    }
    // (where none does, all of what a bank may have, whatever the rest came to)
    most = d < BANK ? max(most, double(d)) : BANK;
  }
  Laid l{.work = work, .y = y, .reach = min(double(BANK), most * 1.15 + 1)};
  if (tied) l.tied = tied->of, l.mouth = std::move(mouth);
  l.box = grown(boxOf(w.outline), pad + *l.reach);
  return l;
}
}  // namespace

List<Edge> works::edgeOf(const Ring& ring, double every) {
  List<Edge> list;
  const Doubles r = flatRing(ring);
  for (std::size_t i = 0; i < ring.size(); i++) {
    const V2 a = ring[i], b = ring[i + 1 < ring.size() ? i + 1 : 0];
    const double l = len(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-9) continue;
    const int n = max(1, static_cast<int>(ceil(l / every)));
    const V2 out{(b[1] - a[1]) / l, (a[0] - b[0]) / l};
    const double mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, e = min(0.01, l * 0.01);
    const int side = insideFlat(r, mx + out[0] * e, mz + out[1] * e) ? -1 : 1;
    for (int k = 0; k <= n; k++) list.push_back({{lerp(a[0], b[0], double(k) / n), lerp(a[1], b[1], double(k) / n)}, {out[0] * side, out[1] * side}});
  }
  return list;
}

Laid settle(const Work& work, const Before& b) {
  const double step = b.step;
  const auto outers = [](const MPoly& m) { Ring all; for (const Poly& p : m) append(all, p[0]); return all; };
  if (const auto* w = work.as<work::Put>()) return {.work = work, .box = grown(boxOf(map(w->things, [](const Thing& t) { return t.at; })), 1)};
  if (const auto* w = work.as<work::Way>()) return settleWay(work, *w, b);
  if (const auto* w = work.as<work::Channel>()) return settleChannel(work, *w, b);
  if (const auto* w = work.as<work::Lay>()) return {.work = work, .box = boxOf(outers(w->outline))};
  if (const auto* w = work.as<work::Clear>()) return {.work = work, .box = grown(boxOf(outers(w->outline)), orElse(w->margin, 0))};
  if (const auto* w = work.as<work::Raise>()) return {.work = work, .box = boxOf(w->outline)};
  if (const auto* w = work.as<work::Cover>()) return {.work = work, .box = boxOf(w->outline)};
  if (const auto* w = work.as<work::Pit>()) {
    const auto rim = map(edgeOf(w->outline, 2), [&](const Edge& e) { return b.height(e.at[0], e.at[1]); });
    const double lo = minOf(rim), hi = maxOf(rim);
    double s = 0;
    for (const double v : rim) s += v;
    return {.work = work, .box = boxOf(w->outline), .y = w->y ? *w->y : hi - lo < 1e-9 ? lo : s / double(rim.size())};
  }
  if (const auto* w = work.as<work::Level>()) {
    const double y = w->y ? *w->y : mean(w->outline, b.height), pad = padOf(work, step), rise = slopeOf(w->skirt);
    if (w->wall) return {.work = work, .box = grown(boxOf(w->outline), step), .y = y, .reach = 0.0};
    double reach = 0;
    if (rise != 0) {
      for (const Edge& e : edgeOf(w->outline, 4)) reach = max(reach, daylight(e.at, e.out, pad, y, rise, b.height));
      reach = min(FARTHEST, reach * 1.15 + 1);
    } else reach = flatOf(w->skirt);
    return {.work = work, .box = grown(boxOf(w->outline), pad + max(reach, HOLD)), .y = y, .reach = reach};
  }
  return settlePool(work, *work.as<work::Pool>(), b);
}

namespace {
/** Heights along a line evened out: each the mean of those within `r` metres either way, or less towards an open end, so that ends stay where they are. */
Doubles evened(const Doubles& at, const Doubles& y, double r, bool loop) {
  const int n = static_cast<int>(y.size());
  const double total = at[n - 1];
  Doubles sum(n);
  for (int i = 1; i < n; i++) sum[i] = sum[i - 1] + ((y[i] + y[i - 1]) / 2) * (at[i] - at[i - 1]);
  const auto upTo = [&](const auto& self, double s) -> double {
    if (loop && s < 0) return self(self, s + total) - sum[n - 1];
    if (loop && s > total) return self(self, s - total) + sum[n - 1];
    int lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const int m = (lo + hi) >> 1;
      (at[m] <= s ? lo : hi) = m;
    }
    const double d = s - at[lo], t = d / either(at[hi] - at[lo], 1);
    return sum[lo] + (y[lo] + (lerp(y[lo], y[hi], t) - y[lo]) / 2) * d;
  };
  Doubles out(n);
  for (int i = 0; i < n; i++) {
    const double w = loop ? min(r, total * 0.45) : min(r, at[i], total - at[i]);
    out[i] = w < 1e-6 ? y[i] : (upTo(upTo, at[i] + w) - upTo(upTo, at[i] - w)) / (2 * w);
  }
  return out;
}
/** The greatest line of heights that is nowhere over `y` and falls no more than `g` a metre; with `up`, the least that is nowhere under it. */
Doubles held(const Doubles& at, const Doubles& y, double g, bool loop, bool up) {
  Doubles a = y;
  const int n = static_cast<int>(a.size()), k = up ? -1 : 1;
  const auto pass = [&](int i, int j, double d) { if ((a[i] - a[j]) * k > g * d) a[i] = a[j] + k * g * d; };
  for (int t = loop ? 2 : 1; t > 0; t--) {
    for (int i = 1; i < n; i++) pass(i, i - 1, at[i] - at[i - 1]);
    if (loop) pass(0, n - 1, 0);
    for (int i = n - 2; i >= 0; i--) pass(i, i + 1, at[i + 1] - at[i]);
    if (loop) pass(n - 1, 0, 0);
  }
  return a;
}
Floats singles(const Doubles& l) { return Floats(l.begin(), l.end()); }

Laid settleWay(const Work& work, const work::Way& w, const Before& b) {
  const double step = b.step;
  const auto& height = b.height;
  const bool loop = orElse(w.loop, false) && w.line.size() > 2;
  Ring given = w.line;
  if (loop) given.push_back(w.line[0]);
  const Str over = orElse(w.over, "gap");
  const bool gap = over == "gap", ford = over == "ford";
  const double half = w.width / 2, pad = padOf(work, step);
  if (given.size() < 2) return {.work = work, .box = grown(boxOf(given), 0), .line = given, .ys = singles(map(given, [&](const V2& p) { return height(p[0], p[1]); }))};
  // where it is wet, looked for every half metre so that no brook is stepped over; one bridge goes over what is wet twice close by
  const double back = pad + FACE, close = gap ? 2 * back + 4 : 3;
  struct Run { double from, to; Str of; double level, deep; };
  const Ring first = evenly(given, 2);
  const Doubles fs = lengths(first);
  const int nf = static_cast<int>(fs.size());
  const double total = fs[nf - 1];
  List<Run> runs, found;
  const auto join = [](List<Run>& to, const Run& r, double within) {
    if (!to.empty() && r.from - to.back().to < within) { Run& last = to.back(); last.to = max(last.to, r.to), last.level = max(last.level, r.level), last.deep = max(last.deep, r.deep); }
    else to.push_back(r);
  };
  int e = 0;
  /** The water so far along the way and so far to its right. */
  const auto wetAt = [&](double s, double side) {
    while (e > 0 && fs[e] > s) e--;
    while (e + 2 < nf && fs[e + 1] < s) e++;
    const double ax = first[e][0], az = first[e][1], bx = first[e + 1][0], bz = first[e + 1][1], l = either(fs[e + 1] - fs[e], 1), t = (s - fs[e]) / l;
    return b.water(lerp(ax, bx, t) - ((bz - az) / l) * side, lerp(az, bz, t) + ((bx - ax) / l) * side);
  };
  const int looks = max(1, static_cast<int>(ceil(total * 2)));
  for (int k = 0; k <= looks; k++) {
    const double s = (total * k) / looks;
    if (const auto at = wetAt(s, 0)) join(found, {s, s, at->of, at->level, at->level - at->bed}, 1.1);
  }
  // (what it crosses at a slant is wet under one side of it before the middle and under the other after)
  const int broad = static_cast<int>(ceil(half + pad));
  Doubles across;
  for (int k = 0; k < 2 * broad + 1; k++) across.push_back(((k - broad) * (half + pad)) / broad);
  for (Run& r : found) {
    const auto slant = [&](double s) { return s > 0 && s < total && some(across, [&](double v) { const auto at = wetAt(s, v); return at && at->of == r.of; }); };
    for (double d = 0; d < 1.5 * w.width && slant(r.from - 0.5); d += 0.5) r.from -= 0.5;
    for (double d = 0; d < 1.5 * w.width && slant(r.to + 0.5); d += 0.5) r.to += 0.5;
    join(runs, r, close);
  }
  // a gap begins and ends as far back on the bank as the way needs to come down from its height
  struct Gap { double from, to; };
  const auto gaps = map(runs, [&](const Run& r) {
    if (!gap) return Gap{max(0.0, r.from - 0.5), min(total, r.to + 0.5)};
    return Gap{r.from <= 0.6 && !loop ? 0 : max(0.0, r.from - 0.5 - back), r.to >= total - 0.6 && !loop ? total : min(total, r.to + 0.5 + back)};
  });
  Doubles cuts;
  if (gap) for (const Gap& g : gaps) cuts.push_back(g.from), cuts.push_back(g.to);
  sort(cuts, [](double p, double q) { return p - q; });
  Ring line;
  for (std::size_t i = 0, c = 0; i < first.size(); i++) {
    for (; c < cuts.size() && cuts[c] < fs[i] - 1e-3; c++)
      if (i && cuts[c] > fs[i - 1] + 1e-3) line.push_back({lerp(first[i - 1][0], first[i][0], (cuts[c] - fs[i - 1]) / (fs[i] - fs[i - 1])), lerp(first[i - 1][1], first[i][1], (cuts[c] - fs[i - 1]) / (fs[i] - fs[i - 1]))});
    line.push_back(first[i]);
  }
  const Doubles at = lengths(line);
  const int n = static_cast<int>(line.size());
  Doubles y0 = map(line, [&](const V2& p) { return height(p[0], p[1]); }), low(n, -INF), high(n, INF);
  for (std::size_t q = 0; q < runs.size(); q++) {
    const Run& r = runs[q];
    const bool ends = !loop && (r.from <= 0.6 || r.to >= total - 0.6);
    const double clear = over == "fill" ? 0.5 : 0.8 + min(1.6, (r.to - r.from) * 0.04);
    int i0 = 0, i1 = n - 1;
    while (i0 + 1 < n && at[i0 + 1] <= gaps[q].from + 1e-3) i0++;
    while (i1 > 0 && at[i1 - 1] >= gaps[q].to - 1e-3) i1--;
    const double ya = r.from <= 0.6 && !loop ? y0[i1] : y0[i0], yb = r.to >= total - 0.6 && !loop ? y0[i0] : y0[i1];
    for (int i = i0; i <= i1; i++) {
      if (ford) {
        if (at[i] >= r.from - 0.1 && at[i] <= r.to + 0.1) y0[i] = max(y0[i], r.level - 0.3), high[i] = max(y0[i], r.level - 0.25);
        continue;
      }
      y0[i] = lerp(ya, yb, clamp((at[i] - at[i0]) / either(at[i1] - at[i0], 1)));
      // (one that ends in water ends at its bank: it is a quay's to go on)
      if (!ends) low[i] = r.level + clear, y0[i] = max(y0[i], low[i]);
    }
  }
  const double even = clamp(orElse(w.even, 0.5)), r = 3 + even * 27;
  Doubles y = even > 0 ? evened(at, evened(at, y0, r, loop), r * 0.6, loop) : y0;
  if (w.grade && *w.grade != 0) {
    const Doubles a = held(at, y, *w.grade, loop, false), z = held(at, y, *w.grade, loop, true);
    for (int i = 0; i < n; i++) y[i] = (a[i] + z[i]) / 2;
  }
  // up to a bridge or a causeway, and down to a ford, it goes by ramps
  const double ramp = orElse(w.grade, 0.08);
  const Doubles up = held(at, low, ramp, loop, true), down = held(at, high, ramp, loop, false);
  for (int i = 0; i < n; i++) y[i] = min(max(y[i], up[i]), down[i]);
  // what is said of its height is kept, and between two such places it goes over the ground as it would have
  const Doubles gs = lengths(given);
  List<V2> pins;
  if (w.ys) for (std::size_t i = 0; i < w.ys->size() && i < given.size(); i++) if ((*w.ys)[i]) pins.push_back({gs[i], *(*w.ys)[i]});
  if (loop && !pins.empty() && pins[0][0] == 0) pins.push_back({total, pins[0][1]});
  if (!pins.empty()) {
    const auto place = [&](double s) {
      int k = 0;
      while (k + 1 < n && at[k + 1] <= s + 1e-6) k++;
      return k + 1 < n && at[k + 1] - s < s - at[k] ? k + 1 : k;
    };
    const List<V2> off = map(pins, [&](const V2& p) { return V2{p[0], p[1] - y[place(p[0])]}; });
    const double g = orElse(w.grade, INF);
    for (int i = 0; i < n; i++) {
      const double s = at[i];
      const int q = findIndex(off, [&](const V2& p) { return p[0] >= s - 1e-6; });
      const V2 *next = q < 0 ? nullptr : &off[q], *last = q < 0 ? &off.back() : q > 0 ? &off[q - 1] : nullptr, *one = next ? next : last;
      double to = y[i] + (next && last ? lerp((*last)[1], (*next)[1], clamp((s - (*last)[0]) / either((*next)[0] - (*last)[0], 1))) : (*one)[1] * (loop ? 1 : 1 - smooth(0, 60, abs(s - (*one)[0]))));
      if (g < INF) {
        double lo = -INF, hi = INF;
        for (const V2& p : pins) lo = max(lo, p[1] - g * abs(p[0] - s)), hi = min(hi, p[1] + g * abs(p[0] - s));
        const V2 &a = pins[max(0, q - 1)], &z = pins[max(0, q)];
        to = lo <= hi ? clamp(to, lo, hi) : lerp(a[1], z[1], clamp((s - a[0]) / either(z[0] - a[0], 1)));
      }
      y[i] = to;
    }
  }
  Floats ys = singles(y);
  const double rise = slopeOf(w.skirt);
  Floats reaches(n, rise != 0 ? 0 : flatOf(w.skirt));
  if (rise != 0) {
    Doubles raw(n);
    for (int i = 0; i < n; i++) {
      const V2 &p = line[i], &a = line[max(0, i - 1)], &q = line[min(n - 1, i + 1)];
      const double l = either(len(q[0] - a[0], q[1] - a[1]), 1);
      const V2 right{-(q[1] - a[1]) / l, (q[0] - a[0]) / l};
      raw[i] = max(daylight(p, right, half + pad, ys[i], rise, height), daylight(p, {-right[0], -right[1]}, half + pad, ys[i], rise, height)) * 1.15 + 1;
    }
    for (int i = 0; i < n; i++) for (int k = max(0, i - 4); k <= min(n - 1, i + 4); k++) reaches[i] = max(reaches[i], min(FARTHEST, raw[k]));
  }
  List<Laid::Crossed> crossings;
  List<std::array<int, 2>> open;
  for (std::size_t q = 0; q < runs.size(); q++) {
    const Run& r = runs[q];
    const double s = (max(0.0, r.from) + min(total, r.to)) / 2;
    int i = 0;
    while (i + 2 < n && at[i + 1] < s) i++;
    const double t = clamp((s - at[i]) / either(at[i + 1] - at[i], 1)), dx = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1];
    crossings.push_back({.of = r.of, .from = gaps[q].from, .to = gaps[q].to, .at = {lerp(line[i][0], line[i + 1][0], t), lerp(line[i][1], line[i + 1][1], t)}, .turn = turnTo({dx, dz}), .level = r.level, .deep = r.deep, .over = lerp(ys[i], ys[i + 1], t) - r.level});
  }
  if (gap) for (const Gap& g : gaps) {
    int i = 0;
    while (i + 1 < n && at[i] < g.from - 1e-2) i++;
    int j = i;
    while (j + 1 < n && at[j] < g.to - 1e-2) j++;
    open.push_back({i, j});
  }
  Laid l{.work = work, .box = grown(boxOf(line), half + pad + max(0.0, maxOf(reaches)))};
  l.line = std::move(line), l.ys = std::move(ys), l.reaches = std::move(reaches);
  if (!crossings.empty()) l.crossings = std::move(crossings);
  if (!open.empty()) l.gaps = std::move(open);
  return l;
}

Laid settleChannel(const Work& work, const work::Channel& c, const Before& b) {
  const Ring line = evenly(c.line, 2);
  const Doubles at = lengths(line);
  const int n = static_cast<int>(line.size());
  Doubles y = map(line, [&](const V2& p) { return b.height(p[0], p[1]); });
  if (n > 1) y = evened(at, y, 8, false);
  const double half = wideOf(work, b.step) + padOf(work, b.step);
  Laid l{.work = work, .line = line, .ys = singles(y)};
  if (!c.water || n < 2) { l.box = grown(boxOf(line), half); return l; }
  Opt<Floats> wet;
  const double* said = std::get_if<double>(&*c.water);
  const double drop = said ? *said : 0.3;
  if (!said) {
    // (the water it comes to may begin a little past its end)
    const auto end = [&](int i, int from) -> Opt<Before::Wet> {
      const double l = either(len(line[i][0] - line[from][0], line[i][1] - line[from][1]), 1), dx = (line[i][0] - line[from][0]) / l, dz = (line[i][1] - line[from][1]) / l;
      for (double d = 0; d <= c.width / 2 + 8; d += 0.5) if (auto w = b.water(line[i][0] + dx * d, line[i][1] + dz * d)) return w;
      return {};
    };
    const auto p = end(0, 1), q = end(n - 1, n - 2);
    const auto within = [&](const Opt<Before::Wet>& e, int i) {
      int k = i;
      while (e && k >= 0 && k < n) {
        const auto w = b.water(line[k][0], line[k][1]);
        if (!w || w->of != e->of || !(abs(w->level - e->level) < 0.1)) break;
        k += i ? -1 : 1;
      }
      return abs(at[clamp(k, 0, n - 1)] - at[i]);
    };
    // (it is level with each as far as it lies in that)
    if (p || q) {
      const double m0 = within(p, 0), m1 = within(q, n - 1);
      wet = singles(map(at, [&](double s) { return lerp((p ? p : q)->level, (q ? q : p)->level, clamp((s - m0) / max(1e-6, at[n - 1] - m0 - m1))); }));
      l.mouths = V2{m0, m1};
      l.tied = (p && q ? (p->level <= q->level ? p : q) : p ? p : q)->of;
      l.joins = std::array<Opt<Str>, 2>{p ? Opt<Str>(p->of) : Opt<Str>(), q ? Opt<Str>(q->of) : Opt<Str>()};
    }
  }
  if (!wet) {
    // it stands as far below its banks as was said and runs down the way they do, never up
    wet = singles(map(y, [&](double v) { return v - drop; }));
    const bool down = y[0] >= y[n - 1];
    for (int k = 1; k < n; k++) {
      const int i = down ? k : n - 1 - k;
      (*wet)[i] = min((*wet)[i], (*wet)[down ? i - 1 : i + 1]);
    }
  }
  // how far down the bank that holds it runs, to either side and round its ends, before it is in the ground
  constexpr V2 WAYS[] = {{0, 1}, {0, -1}, {1, 0}, {0.7, 0.7}, {0.7, -0.7}};
  Doubles runs(n);
  for (int i = 0; i < n; i++) {
    const double x = line[i][0], z = line[i][1];
    const V2 &p = line[max(0, i - 1)], &q = line[min(n - 1, i + 1)];
    const double l = either(len(q[0] - p[0], q[1] - p[1]), 1) * (i ? 1 : -1), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l;
    double most = 0;
    for (int k = 0; k < (i && i < n - 1 ? 2 : 5); k++) {
      const double on = WAYS[k][0], side = WAYS[k][1];
      for (double d = 0; most < BANK; d = d * 1.3 + 0.5) {
        if (d < BANK && b.height(x + (dx * on - dz * side) * (half + d), z + (dz * on + dx * side) * (half + d)) < (*wet)[i] + RIM - d / 2) continue;
        most = max(most, min(BANK, d));
        break;
      }
    }
    runs[i] = most * 1.15 + 1;
  }
  Floats reaches(n);
  for (int i = 0; i < n; i++) {
    double most = -INF;
    for (int k = max(0, i - 4); k < min(n, i + 5); k++) most = max(most, runs[k]);
    reaches[i] = min(BANK, most);
  }
  l.box = grown(boxOf(line), half + max(0.0, maxOf(reaches)));
  l.wet = std::move(wet), l.reaches = std::move(reaches);
  return l;
}
}  // namespace

// ---- what a settled work makes of a height -----------------------------------------------------------------
const Done& ready(const Laid& laid, double step) {
  return laid.side.keep<Done>([&] {
    const Work& k = laid.work;
    const auto *level = k.as<work::Level>(), *none = static_cast<const work::Level*>(nullptr);
    const auto* way = k.as<work::Way>();
    const auto* pool = k.as<work::Pool>();
    const auto* pit = k.as<work::Pit>();
    const auto* raise = k.as<work::Raise>();
    const auto* channel = k.as<work::Channel>();
    const bool walled = (level != none && level->wall) || (pool && pool->wall);
    Done d;
    d.laid = &laid;
    d.shapes = level ? !walled : raise || way || channel || pool;
    d.cuts = pit || walled;
    d.wets = pool || (pit && pit->water) || (channel && laid.wet);
    if (const Ring* outline = level ? &level->outline : pit ? &pit->outline : pool ? &pool->outline : raise ? &raise->outline : nullptr) d.ring = flatRing(*outline);
    d.y = orElse(laid.y, 0), d.wide = wideOf(k, step), d.pad = padOf(k, step), d.reach = orElse(laid.reach, 0), d.rise = level ? slopeOf(level->skirt) : way ? slopeOf(way->skirt) : 0;
    if (laid.line) d.x = map(*laid.line, [](const V2& p) { return p[0]; }), d.z = map(*laid.line, [](const V2& p) { return p[1]; }), d.at = lengths(*laid.line);
    if (way) {
      if (way->bank && some(*way->bank, [](double v) { return v != 0; })) {
        Ring line = way->line;
        if (orElse(way->loop, false)) line.push_back(line[0]);
        const Doubles gs = lengths(line);
        const int last = static_cast<int>(way->line.size());
        const auto bank = [&](int i) { return i < static_cast<int>(way->bank->size()) ? (*way->bank)[i] : 0; };
        int q = 0;
        d.lean = map(d.at, [&](double s) {
          while (q + 2 < static_cast<int>(gs.size()) && gs[q + 1] < s) q++;
          return tan(clamp(lerp(bank(q % last), bank((q + 1) % last), clamp((s - gs[q]) / either(gs[q + 1] - gs[q], 1))), -1, 1));
        });
      }
      d.open = Bytes(d.x.size());
      if (laid.gaps) for (const auto& [a, z] : *laid.gaps) for (int i = a; i < z; i++) d.open[i] = 1;
    }
    return d;
  });
}
List<Reach> boxesOf(const Done& d, int stretch) {
  const Laid& laid = *d.laid;
  const int n = static_cast<int>(d.x.size());
  if ((!laid.work.as<work::Way>() && !laid.work.as<work::Channel>()) || n < 2) return {{laid.box, 0, 0}};
  List<Reach> out;
  for (int i = 0; i + 1 < n; i += stretch) {
    const int to = min(n - 1, i + stretch);
    Rect r{INF, INF, -INF, -INF};
    double reach = 0;
    for (int q = i; q <= to; q++) r[0] = min(r[0], d.x[q]), r[1] = min(r[1], d.z[q]), r[2] = max(r[2], d.x[q]), r[3] = max(r[3], d.z[q]), reach = max(reach, laid.reaches ? double((*laid.reaches)[q]) : 0.0);
    out.push_back({grown(r, d.wide + d.pad + reach), i, to});
  }
  return out;
}

namespace {
/** A height brought between slopes that rise and fall from `y`, rounded where it meets them. */
double sloped(double h, double y, double bound) { return h >= y ? smin(h, y + bound, min(0.8, bound)) : smax(h, y - bound, min(0.8, bound)); }
/** What a level part at `y` makes of a height `off` metres past it. Beside a river a bank changes the ground by no more than `room`, or stands steep, so that it neither fills the river nor lets it out. */
double skirted(double h, double y, double off, const Done& d, double reach, double room) {
  if (off <= 0) return y;
  if (off >= reach) return h;
  const double to = d.rise != 0 ? lerp(sloped(h, y, off * d.rise), h, smooth(reach * 0.75, reach, off)) : lerp(y, h, smooth(0, reach, off));
  return to > h + room ? max(h + room, min(to, y - off * 2.5)) : to < h - room ? min(h - room, max(to, y + off * 2.5)) : to;
}

/** Where a line is nearest: on which stretch, how far along it, how far to its right, how far past its edge, and how much of it is left there. */
struct Near { int i = 0; double t = 0, side = 0, far = 0, left = 1, at = 0; };
bool nearest(const Done& d, const List<int>& runs, double px, double pz, double skip, double not_, Near& near) {
  const double *x = d.x.data(), *z = d.z.data(), *at = d.at.data();
  const uint8_t* open = d.open.empty() ? nullptr : d.open.data();
  double best = INF;
  for (std::size_t r = 0; r < runs.size(); r += 2)
    for (int i = runs[r]; i < runs[r + 1]; i++) {
      if (open && open[i] == 1) continue;
      if (skip > 0 && abs(at[i] - not_) < skip) continue;
      const double ax = x[i], az = z[i], dx = x[i + 1] - ax, dz = z[i + 1] - az, l2 = either(dx * dx + dz * dz, 1e-12), qx = px - ax, qz = pz - az, u = (qx * dx + qz * dz) / l2;
      const double t = u < 0 ? 0 : u > 1 ? 1 : u, ex = qx - dx * t, ez = qz - dz * t, f = ex * ex + ez * ez;
      if (f >= best) continue;
      double far = sqrt(f), left = 1;
      const double l = sqrt(l2), side = (qz * dx - qx * dz) / l;
      if (open && ((u > 1 && open[i + 1] == 1) || (u < 0 && i > 0 && open[i - 1] == 1))) {
        // (it ends square before a gap, not round, and comes down in a face)
        left = 1 - smooth(d.pad, d.pad + FACE, (u > 1 ? u - 1 : -u) * l);
        far = abs(side);
      }
      best = f;
      near = {i, t, side, far, left, at[i] + l * t};
    }
  return best < INF;
}
double wayOver(const Done& d, const work::Way& k, const List<int>& runs, double h, double x, double z, double room) {
  const Floats &ys = *d.laid->ys, &reaches = *d.laid->reaches;
  const double half = k.width / 2;
  Near near;
  if (!nearest(d, runs, x, z, 0, 0, near)) return h;
  const auto height = [&](const Near& n) { return lerp(ys[n.i], ys[n.i + 1], n.t) - (d.lean.empty() ? 0 : lerp(d.lean[n.i], d.lean[n.i + 1], n.t) * clamp(n.side, -half, half)); };
  const double a = near.at, off = near.far - half - d.pad, reach = lerp(reaches[near.i], reaches[near.i + 1], near.t), left = near.left, one = lerp(h, skirted(h, height(near), off, d, reach, room), left);
  if (off <= 0 || off >= reach) return one;
  // two legs of a hairpin: between them each has its say by how near it is, so that no step runs down the middle
  const double apart = 2 * (half + d.pad + reach);
  if (d.at[runs.back()] - d.at[runs[0]] <= apart || !nearest(d, runs, x, z, apart, a, near)) return one;
  const double off2 = near.far - half - d.pad, reach2 = lerp(reaches[near.i], reaches[near.i + 1], near.t);
  if (off2 >= reach2) return one;
  const double two = lerp(h, skirted(h, height(near), off2, d, reach2, room), near.left), w = (left * (1 - smooth(0, reach, off))) / (off * off), v = off2 <= 0 ? 1e9 : (near.left * (1 - smooth(0, reach2, off2))) / (off2 * off2);
  return w + v > 0 ? (one * w + two * v) / (w + v) : one;
}
double channelIn(const Done& d, const work::Channel& k, const List<int>& runs, double h, double x, double z) {
  Near near;
  if (!nearest(d, runs, x, z, 0, 0, near)) return h;
  const int i = near.i;
  const double t = near.t, far = near.far, at = near.at;
  const Laid& l = *d.laid;
  const bool wet = l.wet.has_value();
  const double sides = d.wide - k.width / 2, off = far - k.width / 2, level = wet ? lerp((*l.wet)[i], (*l.wet)[i + 1], t) : 0, bottom = (wet ? level : lerp((*l.ys)[i], (*l.ys)[i + 1], t)) - k.depth;
  if (off <= 0 && (!wet || h >= bottom)) return min(h, bottom);
  double bank = h;
  if (wet) {
    // where the ground is lower than its water a bank holds it, and its bed is filled, but not at the mouth of what it joins; the bank goes over into the ground before its reach is out
    const double past = max(0.0, far - d.wide - d.pad), reach = lerp((*l.reaches)[i], (*l.reaches)[i + 1], t), crest = level + RIM - past / 2, total = d.at.back();
    const double held = l.joins ? smooth(1, 6, min((*l.joins)[0] ? at - (*l.mouths)[0] : INF, (*l.joins)[1] ? total - at - (*l.mouths)[1] : INF)) : 1;
    if (off <= 0) return lerp(h, bottom, held);
    if (h < crest && past < reach) bank = lerp(h, crest, held * (1 - smooth(reach * 0.75, reach, past)));
  }
  return off < sides ? min(bank, lerp(bottom, bank, off / sides)) : bank;
}
double poolIn(const Done& d, const work::Pool& k, double h, double x, double z, double step) {
  const double off = offFlat(d.ring, x, z), rim = d.y + RIM, past = max(0.0, off - d.pad);
  if (off >= d.pad + d.reach) return h;
  double low = max(h, rim - past / 2);
  if (low > h && d.laid->mouth) {
    // (the edge nearest to it is open)
    double m = INF;
    for (const V2& p : *d.laid->mouth) m = min(m, (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z));
    low = lerp(h, low, smooth(1, 6, sqrt(m) - abs(off)));
  }
  const double bank = k.wall ? low : smin(low, rim + past * BACK, min(0.8, past) + 1e-9);
  // (where the ground falls away faster than the bank does it goes over into it before its reach is out, and not by a step)
  if (off >= 0 || k.wall) return lerp(bank, h, smooth(d.reach * 0.75, d.reach, past));
  const double edge = max(k.edge, step), bed = min(bank, d.y - k.depth);
  return off <= -edge ? bed : lerp(bank, bed, smooth(0, edge, -off));
}
bool outside(const Rect& b, double x, double z) { return x < b[0] || x > b[2] || z < b[1] || z > b[3]; }
}  // namespace

double heighten(const List<const Piece*>& list, double h, double x, double z, double step, double room) {
  for (const Piece* p : list) {
    const Done& d = *p->done;
    if (outside(d.laid->box, x, z)) continue;
    const Work& k = d.laid->work;
    if (k.as<work::Level>()) h = skirted(h, d.y, offFlat(d.ring, x, z) - d.pad, d, d.reach, room);
    else if (const auto* way = k.as<work::Way>()) h = wayOver(d, *way, p->runs, h, x, z, room);
    else if (const auto* pool = k.as<work::Pool>()) h = poolIn(d, *pool, h, x, z, step);
    else if (const auto* channel = k.as<work::Channel>()) h = channelIn(d, *channel, p->runs, h, x, z);
    else if (const auto* raise = k.as<work::Raise>()) {
      const double off = offFlat(d.ring, x, z);
      if (off < 0) h += raise->by * smooth(0, raise->skirt, -off);
    }
  }
  return h;
}
List<Done> lidsOf(const Done& d, const List<Rect>& pits) {
  const Laid& laid = *d.laid;
  const Work& k = laid.work;
  const Doubles &x = d.x, &z = d.z;
  const int n = static_cast<int>(x.size());
  const auto *level = k.as<work::Level>();
  const auto* pool = k.as<work::Pool>();
  if ((level && !level->wall) || (pool && !pool->wall)) return some(pits, [&](const Rect& p) { return meets(p, laid.box); }) ? List<Done>{d} : List<Done>{};
  const auto* way = k.as<work::Way>();
  if ((!way && !k.as<work::Channel>()) || n < 2) return {};
  const double half = d.wide;
  const bool loop = way && orElse(way->loop, false) && x[0] == x[n - 1] && z[0] == z[n - 1];
  const auto shut = [&](int i) { return i >= 0 && i + 1 < n && (d.open.empty() || d.open[i] != 1); };
  const auto along = [&](int i) -> V2 { const double l = either(len(x[i + 1] - x[i], z[i + 1] - z[i]), 1); return {(x[i + 1] - x[i]) / l, (z[i + 1] - z[i]) / l}; };
  /** How far to the right its edge is at a point: at a bend on the line that halves it, so that one piece goes on from another, and where a loop closes too. */
  const auto side = [&](int i) -> V2 {
    const int p = loop && !i ? n - 2 : i - 1, q = loop && i == n - 1 ? 0 : i;
    const V2 a = shut(p) ? along(p) : along(q), b = shut(q) ? along(q) : a;
    const double ux = a[0] + b[0], uz = a[1] + b[1], l2 = max(1.0, ux * ux + uz * uz);
    return {(-uz * 2 * half) / l2, (ux * 2 * half) / l2};
  };
  List<Done> out;
  for (int i = 0; i + 1 < n; i++) {
    if (!shut(i)) continue;
    const Rect box = grown({min(x[i], x[i + 1]), min(z[i], z[i + 1]), max(x[i], x[i + 1]), max(z[i], z[i + 1])}, 2 * half);
    if (!some(pits, [&](const Rect& p) { return meets(p, box); })) continue;
    const V2 a = side(i), b = side(i + 1);
    const Ring ring{{x[i] - a[0], z[i] - a[1]}, {x[i + 1] - b[0], z[i + 1] - b[1]}, {x[i + 1] + b[0], z[i + 1] + b[1]}, {x[i] + a[0], z[i] + a[1]}};
    Done lid;
    lid.own = std::make_shared<const Laid>(Laid{.work = k, .box = boxOf(ring)});
    lid.laid = lid.own.get(), lid.ring = flatRing(ring);
    lid.shapes = d.shapes, lid.cuts = d.cuts, lid.wets = d.wets, lid.y = d.y, lid.wide = d.wide, lid.pad = d.pad, lid.reach = d.reach, lid.rise = d.rise;
    out.push_back(std::move(lid));
  }
  return out;
}
const Done* cutAt(const List<const Done*>& cuts, double x, double z) {
  bool shut = false;
  for (int q = static_cast<int>(cuts.size()) - 1; q >= 0; q--) {
    const Done& d = *cuts[q];
    if (outside(d.laid->box, x, z) || (shut && d.laid->work.as<work::Pit>()) || !insideFlat(d.ring, x, z)) continue;
    if (d.cuts) return &d;
    shut = true;
  }
  return nullptr;
}
double floorOf(const Done& d) {
  const Work& k = d.laid->work;
  if (const auto* pit = k.as<work::Pit>()) return d.y - pit->depth;
  if (const auto* pool = k.as<work::Pool>()) return d.y - pool->depth;
  return d.y;
}
double besideOf(const Done& d, const List<int>& runs, double x, double z, On& on) {
  Near near;
  if (!nearest(d, runs, x, z, 0, 0, near)) return INF;
  on = {near.i, near.t};
  return near.far;
}
bool wetIn(const List<const Piece*>& list, const List<const Done*>& cuts, double x, double z, Dug& out, const Done* but) {
  const Done* cut = cuts.empty() ? nullptr : cutAt(cuts, x, z);
  const bool pit = cut && cut->laid->work.as<work::Pit>();
  // (under its banks, not on past the wall of what was cut beside it)
  const auto past = [&](const Done* d) { return d->cuts || (cut && cut != d) ? 0 : d->pad; };
  for (int q = static_cast<int>(list.size()) - 1; q >= 0; q--) {
    const Done* d = list[q]->done;
    if (!d->wets || d == but || (pit && d != cut) || outside(d->laid->box, x, z)) continue;
    const Work& k = d->laid->work;
    if (k.as<work::Channel>()) {
      // (in the pool it joins the water is that one's: it may have run dry itself)
      const auto& joins = d->laid->joins;
      if (joins && some(list, [&](const Piece* o) {
            const Done* p = o->done;
            return p != but && p->laid->work.as<work::Pool>() && ((*joins)[0] == p->laid->work.id || (*joins)[1] == p->laid->work.id) && offFlat(p->ring, x, z) <= past(p);
          })) continue;
      Near near;
      if (!nearest(*d, list[q]->runs, x, z, 0, 0, near) || near.far > d->wide) continue;
      const Floats& wet = *d->laid->wet;
      const int i = near.i;
      const double dx = d->x[i + 1] - d->x[i], dz = d->z[i + 1] - d->z[i], l = either(len(dx, dz), 1), fall = (wet[i] - wet[i + 1]) / l, v = clamp(sqrt(abs(fall)) * 6, 0, 2.5) * (fall < 0 ? -1 : 1);
      out = {.done = d, .level = lerp(wet[i], wet[i + 1], near.t), .way = v != 0 ? Opt<V2>({(dx / l) * v, (dz / l) * v}) : Opt<V2>(), .on = {i, near.t}};
      return true;
    }
    const auto* hole = k.as<work::Pit>();
    if (hole ? d != cut : offFlat(d->ring, x, z) > past(d)) continue;
    out = {.done = d, .level = hole ? d->y - *hole->water : d->y};
    return true;
  }
  return false;
}

// ---- what a structure asks of the ground ---------------------------------------------------------------------
List<Work> worksFor(const Footprint& from, const Placed& o) {
  const Str& id = o.id;
  const double turn = orElse(o.turn, 0);
  // (nothing but `false` is said by a word: it stands on legs)
  const bool legs = o.apron && std::holds_alternative<bool>(*o.apron);
  const double apron = legs ? 0 : o.apron ? std::get<double>(*o.apron) : 0.5;
  const auto move = [&](const V2& p) -> V2 { const V2 q = turned(p, turn); return {q[0] + o.at[0], q[1] + o.at[1]}; };
  const auto moved = [&](const Ring& r) { return map(r, move); };
  Rect box = from.bounds ? Rect{from.bounds->min[0], from.bounds->min[2], from.bounds->max[0], from.bounds->max[2]} : Rect{INF, INF, -INF, -INF};
  if (!from.bounds) {
    const auto take = [&](const Ring& r) { for (const V2& p : r) box[0] = min(box[0], p[0]), box[1] = min(box[1], p[1]), box[2] = max(box[2], p[0]), box[3] = max(box[3], p[1]); };
    if (from.ground) for (const auto& g : *from.ground) for (const Poly& p : g.shape) take(p[0]);
    if (from.pits) for (const auto& p : *from.pits) take(p.outline);
  }
  if (!(box[2] > box[0] && box[3] > box[1])) return {};
  const auto ringOf = [&](const Rect& r) { return moved({{r[0], r[1]}, {r[2], r[1]}, {r[2], r[3]}, {r[0], r[3]}}); };
  const Ring plot = ringOf(grown(box, apron));
  List<Work> out;
  if (!legs) {
    work::Level level{.outline = o.wall ? plot : ringOf(box), .y = o.y, .skirt = o.skirt ? *o.skirt : Skirt(Slope{26}), .wall = o.wall};
    if (!o.wall) level.margin = apron;
    out.push_back({id + "/level", id, std::move(level)});
  }
  out.push_back({id + "/clear", id, work::Clear{.outline = {{plot}}, .margin = 0.5}});
  const auto name = [&](const Footprint::Ground& g, std::size_t i) { return id + "/" + (g.of.empty() ? g.kind : g.of) + std::to_string(i + 1); };
  // (water before pits: laid over one it would shut it)
  if (from.ground && !(o.deep && *o.deep == 0)) for (std::size_t i = 0; i < from.ground->size(); i++) {
    const auto& g = (*from.ground)[i];
    if (g.kind == "water") for (std::size_t k = 0; k < g.shape.size(); k++) out.push_back({k ? name(g, i) + "." + std::to_string(k + 1) : name(g, i), id, work::Pool{.outline = moved(g.shape[k][0]), .depth = orElse(o.deep, 1.4), .edge = 1}});
  }
  if (from.pits) for (std::size_t i = 0; i < from.pits->size(); i++) {
    const auto& p = (*from.pits)[i];
    out.push_back({id + "/" + (p.of.empty() ? "pit" + std::to_string(i + 1) : p.of), id, work::Pit{.outline = moved(p.outline), .y = o.y, .depth = p.depth, .water = p.water}});
  }
  if (from.ground) for (std::size_t i = 0; i < from.ground->size(); i++) {
    const auto& g = (*from.ground)[i];
    if (g.kind != "water") out.push_back({name(g, i), id, work::Lay{.outline = map(g.shape, [&](const Poly& p) { return map(p, moved); }), .surface = g.kind == "earth" ? orElse(o.earth, "dirt") : orElse(o.paving, "paving")}});
  }
  // (at whatever height its ground turns out to be, if that was not said)
  if (from.spaces) for (const auto& s : *from.spaces) if (s.storey == 0) out.push_back({id + "/roof/" + s.id, id, work::Cover{.outline = moved(s.outline), .y = o.y ? *o.y + s.y : -1e4, .height = o.y ? s.height : 2e4}});
  return out;
}

}  // namespace env::land
