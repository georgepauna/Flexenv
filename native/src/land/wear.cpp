#include "wear.h"
#include "flow.h"
#include "rivers.h"

namespace env::land {

Bytes seaOf(const Floats& h, const Frame& frame, bool has, const List<int>& from) {
  const int nx = frame.nx, nz = frame.nz;
  Bytes sea(static_cast<std::size_t>(nx) * nz, 0);
  if (!has) return sea;
  List<int> stack;
  const auto wet = [&](int k) { if (h[k] <= 0 && !sea[k]) sea[k] = 1, stack.push_back(k); };
  edgeOf(nx, nz, wet);
  for (const int k : from) wet(k);
  while (!stack.empty()) {
    const int k = stack.back(), i = k % nx;
    stack.pop_back();
    if (i > 0) wet(k - 1);
    if (i < nx - 1) wet(k + 1);
    if (k >= nx) wet(k - nx);
    if (k < (nz - 1) * nx) wet(k + nx);
  }
  return sea;
}

Beds::Beds(const Model& model, const form::Beds& f) : seed(hash(model.seed, "beds")), lie(noise2(seed)), long_(max(model.size[0], model.size[1]) * 0.9), lo(orElse(f.from, -1e9)), hi(orElse(f.to, 1e9)), thick(f.thick), firm(f.hard) {}
// beds of no two thicknesses: a hard one and the soft one under it are one storey
double Beds::floorOf(double n) const { return (n + 0.55 * (roll2(seed + 1, n, 0) - 0.5)) * thick; }
double Beds::part(double n) const { return 0.3 + 0.35 * roll2(seed + 2, n, 0); }
Beds::At Beds::at(double x, double y, double z) const {
  const double v = y + lie(x / long_ + 0.37, z / long_ + 0.61) * thick * 1.2;
  double n = floor(v / thick);
  if (v < floorOf(n)) n--;
  else if (v >= floorOf(n + 1)) n++;
  const double a = floorOf(n), b = floorOf(n + 1);
  return {n, (v - a) / (b - a), b - a};
}
double Beds::hard(double x, double y, double z) const {
  const auto [n, t, thick] = at(x, y, z);
  const double p = part(n);
  return (within(y) ? 1 : 0) * firm * smooth(1 - p - 0.06, 1 - p + 0.04, t) * (0.6 + 0.4 * roll2(seed + 3, n, 0));
}
double Beds::step(double x, double y, double z) const {
  if (!within(y)) return y;
  // the soft foot of a storey lies flat, its hard head stands: the same storey, its height put where the hard rock is
  const auto [n, t, tall] = at(x, y, z);
  const double p = part(n), s = 1 - p, k = lerp(1, 0.1, firm), low = s * k, u = t < s ? t * k : low + ((t - s) / p) * (1 - low);
  return y + (u - t) * tall * min(1, (y - lo) / thick, (hi - y) / thick);
}
Opt<Beds> bedsOf(const Model& model) {
  for (auto f = model.forms.rbegin(); f != model.forms.rend(); ++f) if (const auto* beds = f->as<form::Beds>()) return Beds(model, *beds);
  return {};
}

namespace {
/** Each point's share laid over the nine round it. */
void spread(const Floats& f, int nx, int nz, Floats& out) {
  out = f;
  for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++)
    out[k] = f[k] * 0.25 + (f[k - 1] + f[k + 1] + f[k - nx] + f[k + nx]) * 0.125 + (f[k - nx - 1] + f[k - nx + 1] + f[k + nx - 1] + f[k + nx + 1]) * 0.0625;
}
/** Gentle tops and edges go round; between two steep sides a crest stays sharp. `share` 1 makes a point nearly the mean of those round it; `was` is room to work in. */
void creep(Ground& g, double share, Floats& was) {
  const int nx = g.nx, nz = g.nz;
  const double least = 0.3 * 4 * g.cell, most = 0.62 * 4 * g.cell;
  was = g.h;
  for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
    if (g.sea[k]) continue;
    const double mean = ((was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx]) * 4 + was[k - nx - 1] + was[k - nx + 1] + was[k + nx - 1] + was[k + nx + 1]) / 20;
    const double y = was[k], steep = abs(was[k - 1] - y) + abs(was[k + 1] - y) + abs(was[k - nx] - y) + abs(was[k + nx] - y), t = steep <= least ? 1 : steep >= most ? 0.3 : 1 - (0.7 * (steep - least)) / (most - least);
    g.h[k] += (mean - y) * share * t * (1 - 0.85 * g.rock[k]);
  }
}
}  // namespace

void wear(const Model& model, Ground& g, const WearOptions& o, const Floats& raw) {
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const double cell = g.cell, a2 = cell * cell, spring = sqrt(o.spring), each = o.much / max(1, o.turns), long_ = o.long_;
  const Age& age = model.age;
  const bool seas = model.waters.sea;
  Floats& h = g.h;
  const Bytes &sea = g.sea, &open = g.open;
  Flow flow(nx, nz);
  Floats area(N), cut(N), load(N), laid(N), slid(N, 0.0), soft(N), tall(N);
  // how far tops have crept round, as steps of mixing with what is next to them
  const double reach = ((4 + long_ / 260) * lerp(0.25, 0.95, age.loose) * (1 - 0.7 * o.clay)) / cell, round_ = (reach * reach * 2.5) / o.turns;
  const double hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2, repose = steepness(age.repose), wall = steepness(64);
  {
    const Floats kind = grain(hash(model.seed, "rock/soft"), g, long_ * 0.16, 0.6), firm = grain(hash(model.seed, "rock/firm"), g, long_ * 0.1, 0.65);
    for (int k = 0; k < N; k++) {
      // (no stream digs a river's bed that was said deeper than its valley)
      const double n = kind[k], r = max(g.rock[k], 0.75 * smooth(0, 0.42, firm[k] * 0.9 + 0.5 - age.loose));
      soft[k] = clamp(1 + 1.3 * n, 0.35, 1.8) * lerp(1, 0.45, g.rock[k]) * (1 - 0.94 * g.keep[k]) * (g.forced && (*g.forced)[k] >= 0 ? 0.04 : 1);
      tall[k] = lerp(repose * (1 + 0.3 * n), wall, r) * cell;
    }
  }
  for (int t = 0; t < o.turns; t++) {
    // (water slips each point only towards the next on its way, slowly; now and then all that stands too steep comes down, and the last turns cut their gullies in what is left)
    const bool slips = t == o.turns - 3 && !o.beds;
    if (slips) {
      slid = h, lean(h, g, [&](int k) { return tall[k] * 1.12; });
      for (int k = 0; k < N; k++) slid[k] -= h[k];
    }
    runDown(g);
    flow.route(h, {.open = open, .forced = g.force(), .jitter = 1, .seed = hash2(o.seed, t, 1)});
    flow.gather(g.own, area);
    const Ints &to = flow.to, &order = flow.order;
    const Floats& spill = flow.spill;
    const double slack = 0.25 + 0.5 * (static_cast<double>(t) / o.turns);
    std::fill(cut.begin(), cut.end(), F32(0));
    for (int c = 0; c < N; c++) {
      const int k = order[c], q = to[k];
      if (q < 0 || sea[k]) continue;
      const double was = h[k], base = sea[q] && h[q] < 0 ? 0 : h[q].v;
      if (was <= base) continue;
      const double far = abs(q - k) == 1 || abs(q - k) == nx ? 1 : ROOT2, hard = o.beds ? o.beds->hard((k % nx) * cell - hx, was, (k / nx) * cell - hz) : 0;
      // (a stream begins the sooner the steeper it is there)
      const double fall = (was - base) / (cell * far), run = sqrt(area[k]) - max(1.6 * cell, spring * clamp(0.3 / (fall + 0.03), 0.6, 1.25)), f = run > 0 ? (each * run * soft[k] * (1 - 0.85 * hard)) / (cell * far) : 0;
      double y = (was + f * base) / (1 + f);
      const double most = base + lerp(tall[k], wall * cell, hard) * far;
      if (y > most) y += (most - y) * slack;
      h[k] = y, cut[k] = was - y;
    }
    // what was cut goes down with the water, and stays where the slope gives out
    std::fill(load.begin(), load.end(), F32(0)), std::fill(laid.begin(), laid.end(), F32(0));
    for (int c = N - 1; c >= 0; c--) {
      const int k = order[c], q = to[k];
      if (q < 0) continue;
      const double all = load[k] + cut[k];
      if (all <= 0 && spill[k] <= h[k]) continue;
      const double slope = max(0, h[k] - h[q]) / cell, deep = spill[k] - h[k];
      double lie = (0.55 * all * a2) / area[k] / (1 + (slope / 0.06) * (slope / 0.06));
      // a hollow is filled by what comes into it, unless it is one that was asked for
      if (deep > 0 && g.keep[k] < 1) lie = max(min(lie, deep), deep * o.fill * (1 - g.keep[k]));
      laid[k] = lie, load[q] += max(0, all - lie);
    }
    spread(laid, nx, nz, load);
    for (int k = 0; k < N; k++) if (!sea[k] && !open[k]) h[k] += load[k];
    // country that has been lightened rises again, evenly over a wide way: so its tops stand about where the bones put them
    if (o.rise > 0) {
      if (slips) for (int k = 0; k < N; k++) cut[k] += slid[k];
      const Floats wide = blur(cut, nx, nz, static_cast<int>(max(1, round(long_ / 9 / cell))), 2);
      for (int k = 0; k < N; k++) if (h[k] > 0 || !seas) h[k] += o.rise * wide[k] * (seas ? clamp(h[k] / 60) : 1);
    }
    if (t < o.turns - 1) lift(g, raw, long_, 0.6);
    for (double s = round_; s > 0; s -= 0.8) creep(g, min(0.8, s), cut);
  }
}

void lift(Ground& g, const Floats& raw, double long_, double share) {
  const int nx = g.nx, nz = g.nz, B = static_cast<int>(max(2, round(long_ / 22 / g.cell))), mx = (nx + B - 1) / B + 1, mz = (nz + B - 1) / B + 1;
  Floats &h = g.h, was(mx * mz, -1e9), is(mx * mz, -1e9), low(mx * mz, 1e9);
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0, r = (j / B) * mx; i < nx; i++, k++) {
    const int q = r + i / B;
    if (raw[k] > was[q]) was[q] = raw[k];
    if (h[k] > is[q]) is[q] = h[k];
    if (h[k] < low[q]) low[q] = h[k];
  }
  const auto round = [&](const Floats& f, int r, bool most) {
    Floats out(f.size());
    for (int j = 0; j < mz; j++) for (int i = 0; i < mx; i++) {
      double v = most ? -1e9 : 1e9;
      for (int b = max(0, j - r); b <= min(mz - 1, j + r); b++) for (int a = max(0, i - r); a <= min(mx - 1, i + r); a++) if (abs(f[b * mx + a]) < 1e8) v = most ? max(v, f[b * mx + a]) : min(v, f[b * mx + a]);
      out[j * mx + i] = v;
    }
    return out;
  };
  const Floats top = round(was, 1, true), now = round(is, 1, true), floor = blur(round(low, 2, false), mx, mz, 1);
  Floats by(mx * mz), tall(mx * mz);
  bool some = false;
  for (int q = 0; q < mx * mz; q++) {
    const double high = top[q] - floor[q], stands = now[q] - floor[q];
    by[q] = high > 30 && stands > 5 ? clamp(high / stands - 1, 0, 0.7) * smooth(30, 110, high) * share : 0;
    if (by[q] > 0.01) some = true;
  }
  if (!some) return;
  const Floats even = blur(by, mx, mz, 1, 1);
  for (int q = 0; q < mx * mz; q++) tall[q] = max(5, now[q] - floor[q]), by[q] = max(even[q], by[q] * 0.85);
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double u = (i + 0.5) / B - 0.5, v = (j + 0.5) / B - 0.5, f = linear(by, mx, mz, u, v);
    if (f <= 0) continue;
    const double up = max(0, h[k] - linear(floor, mx, mz, u, v));
    h[k] += up * f * min(1, up / linear(tall, mx, mz, u, v));
  }
}

void apron(Ground& g, double long_, double share) {
  for (const double wide : {long_ / 48, long_ / 110, long_ / 250}) {
    const int r = static_cast<int>(round(wide / g.cell));
    if (r < 1 || share <= 0) continue;
    const Floats even = blur(g.h, g.nx, g.nz, r, 2);
    for (std::size_t k = 0; k < g.h.size(); k++) {
      const double up = even[k] - g.h[k] - 0.05 * wide;
      if (up > 0 && !g.sea[k]) g.h[k] += up * share * (1 - g.keep[k]);
    }
  }
}

void cutBeds(Ground& g, const Beds& beds, const Floats& area, double spring) {
  const int nx = g.nx, nz = g.nz, r = 2;
  const double cell = g.cell, hx = (nx - 1) / 2.0, hz = (nz - 1) / 2.0;
  const Floats was = g.h;
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    if (g.h[k] <= 0 && g.sea[k]) continue;
    const double dx = was[j * nx + min(nx - 1, i + r)] - was[j * nx + max(0, i - r)], dz = was[min(nz - 1, j + r) * nx + i] - was[max(0, j - r) * nx + i], slope = sqrt(dx * dx + dz * dz) / (2 * r * cell), share = smooth(0.05, 0.22, slope) * smooth(30, 8, area[k] / spring);
    if (share > 0) g.h[k] = lerp(was[k], beds.step((i - hx) * cell, was[k], (j - hz) * cell), share);
  }
}

}  // namespace env::land
