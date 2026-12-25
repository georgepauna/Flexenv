#include "ice.h"

namespace env::land {

double firnLine(const Climate& c) { return c.rain < 0.02 ? 1e6 : (c.warmth + c.swing - (1 + 5 * c.rain)) / 0.0065; }

namespace {
/** Half the width of a glacier that so many m² of snow feed. */
double halfOf(double fed) { return 165 * pow(fed / 1e6, 0.36); }

/** Where ice runs, fed over a line and melting under it; `come` is what comes in over the edge. */
Run run(const Floats& top, const Frame& frame, double line, double span, const Comes& come) {
  const int nx = frame.nx, nz = frame.nz, N = nx * nz;
  const double cell = frame.cell, a2 = cell * cell;
  Bytes open(N, 0);
  Run out{Flow(nx, nz), Floats(N)};
  Floats& fed = out.fed;
  for (int k = 0; k < N; k++) {
    const int i = k % nx;
    if (i == 0 || i == nx - 1 || k < nx || k >= N - nx) open[k] = 1;
    fed[k] = a2 * clamp((top[k] - line) / span, -1.6, 1);
  }
  for (const auto& [k, q] : come) fed[k] += q, open[k] = 0;
  const Flow& flow = out.flow.route(blur(top, nx, nz, 1, 2), {.open = open});
  for (int c = N - 1; c >= 0; c--) {
    const int k = flow.order[c], t = flow.to[k];
    if (fed[k] < 0) fed[k] = 0;
    // (a tongue melts over all its width, and so comes to an end in its valley)
    const double melt = clamp((line - top[k]) / span, 0, 1.6);
    if (melt > 0 && fed[k] > 0) fed[k] = max(0, fed[k] - melt * cell * 1.6 * halfOf(fed[k]));
    if (t >= 0) fed[t] += fed[k];
  }
  return out;
}
/** For each point the middle of the ice stream it belongs to, the nearest in widths, and how many half widths off it is. */
struct Streams { Ints of; Floats off; };
Streams streams(const Floats& half, const Frame& frame) {
  const int nx = frame.nx, nz = frame.nz, N = nx * nz;
  Streams out{Ints(N, -1), Floats(N, 1e9)};
  auto& [of, off] = out;
  for (int k = 0; k < N; k++) if (half[k] > 0) of[k] = k, off[k] = 0;
  const auto pull = [&, cell = frame.cell](int k, int i, int j, int n) {
    const int s = out.of[n];
    if (s < 0) return;
    const double a = (s % nx) - i, b = s / nx - j, d = (sqrt(a * a + b * b) * cell) / half[s];
    if (d < out.off[k] && d < 2.2) out.off[k] = d, out.of[k] = s;
  };
  for (int t = 0; t < 2; t++) {
    for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) pull(k, i, j, k - 1), pull(k, i, j, k - nx - 1), pull(k, i, j, k - nx), pull(k, i, j, k - nx + 1);
    for (int j = nz - 2; j > 0; j--) for (int i = nx - 2, k = j * nx + i; i > 0; i--, k--) pull(k, i, j, k + 1), pull(k, i, j, k + nx + 1), pull(k, i, j, k + nx), pull(k, i, j, k + nx - 1);
  }
  return out;
}

/** Hollows under the tops, where ice began: a floor a little hollow and a wall behind it. */
void cirques(const Model& model, Ground& g, const Run& from, double line, double span, uint32_t seed) {
  struct Taken { V2 at; double R; };
  const int nx = g.nx, nz = g.nz, N = nx * nz, south = model.climate.latitude >= 0 ? 1 : -1;
  const double cell = g.cell, first = 0.07e6;
  Floats &h = g.h, &keep = g.keep, &rock = g.rock;
  const Floats& fed = from.fed;
  const Ints& to = from.flow.to;
  Bytes more(N, 0);
  List<int> heads;
  Rng r = rng(seed + 3);
  List<Taken> taken;
  for (int k = 0; k < N; k++) if (fed[k] > first && to[k] >= 0) more[to[k]] = 1;
  for (int k = 0; k < N; k++) if (fed[k] > first && !more[k] && h[k] > line) heads.push_back(k);
  sort(heads, [&](int a, int b) { return either(h[b] - h[a], a - b); });
  for (const int k : heads) {
    const int i = k % nx, j = k / nx, t = to[k];
    const double x = i * cell, z = j * cell;
    // (the shaded side of a mountain holds the most snow)
    const int shade = t >= 0 ? (k / nx - t / nx) * south : 0;
    const double R = clamp(span * 0.17, 60, 330) * r.range(0.7, 1.25) * (1 + 0.18 * shade);
    if (R < 3 * cell || some(taken, [&](const Taken& c) { return len(c.at[0] - x, c.at[1] - z) < (c.R + R) * 0.72; })) continue;
    taken.push_back({{x, z}, R});
    const double floor_ = h[k] - 0.13 * R;
    const int n = static_cast<int>(ceil((1.5 * R) / cell));
    const auto edge = noise2(hash(seed, "cirque/" + std::to_string(taken.size())));
    for (int b = max(1, j - n); b <= min(nz - 2, j + n); b++) for (int a = max(1, i - n); a <= min(nx - 2, i + n); a++) {
      const double dx = (a * cell - x) / R, dz = (b * cell - z) / R, q = len(dx, dz) * (1 + 0.3 * edge(dx * 1.6 + 5, dz * 1.6));
      const int c = b * nx + a;
      if (q >= 1.5) continue;
      const double y = floor_ + R * (0.05 * q + 1.05 * pow(max(0, q - 0.4) / 0.6, 2.1));
      if (y < h[c]) rock[c] = max(rock[c], 0.8 * smooth(0.5, 0.75, q));
      h[c] = smin(h[c], y, 0.08 * R), keep[c] = max(keep[c], 0.95 * smooth(0.7, 0.45, q));
    }
  }
}
}  // namespace

Opt<Run> scour(const Model& model, Ground& g, const Comes& come) {
  const double ice = model.age.ice, cell = g.cell, long_ = max(model.size[0], model.size[1]);
  const int nx = g.nx, nz = g.nz, N = nx * nz;
  const bool seas = model.waters.sea;
  Floats &h = g.h, &keep = g.keep, &rock = g.rock;
  if (ice <= 0) return {};
  // the reach of the heights, without the few greatest and least
  Doubles some;
  for (int k = 0; k < N; k += 7) if (h[k] > 0 || !seas) some.push_back(h[k]);
  if (some.size() < 20) return {};
  const auto nth = [&](double share) { const auto at = some.begin() + static_cast<int>(floor(some.size() * share)); std::nth_element(some.begin(), at, some.end()); return *at; };
  const double lo = nth(0.03), hi = nth(0.985), span = max(30, hi - lo), line = min(lerp(hi + 0.1 * span, lo + 0.12 * span, ice), firnLine(model.climate)), stands = min(1, span / 260);
  const uint32_t seed = hash(model.seed, "ice");
  const auto much = noise2(seed);
  Run r = run(h, g, line, span * 0.35, come);
  const Flow& flow = r.flow;
  const Floats& fed = r.fed;
  Floats half(N, 0.0), bed(N, 0.0);
  const double least = max(2.4 * cell, 45), big = 0.6 + 0.55 * ice;
  for (int k = 0; k < N; k++) {
    if (fed[k] <= 0) continue;
    const double w = min(long_ * 0.14, halfOf(fed[k]) * big);
    if (w < least) continue;
    const double x = (k % nx) * cell, z = (k / nx) * cell;
    half[k] = w, bed[k] = h[k] - 0.36 * w * ice * stands * (seas ? smooth(-220, -20, h[k]) : 1) * clamp(0.75 + 0.9 * much(x / (w * 5), z / (w * 5)), 0.1, 1.5);
  }
  // the bed is evened along the way of the ice, as ice does
  Ints up(N, -1);
  for (int k = 0; k < N; k++) {
    const int t = flow.to[k];
    if (half[k] > 0 && t >= 0 && (up[t] < 0 || fed[k] > fed[up[t]])) up[t] = k;
  }
  Floats was;
  for (int t = 0; t < 8; t++) {
    was = bed;
    for (int k = 0; k < N; k++) if (half[k] > 0) {
      const int a = flow.to[k], b = up[k];
      if (a >= 0 && half[a] > 0 && b >= 0) bed[k] = (2 * was[k] + was[a] + was[b]) / 4;
    }
  }
  const Streams all = streams(half, g);
  for (int k = 0; k < N; k++) if (all.of[k] >= 0) {
    const int s = all.of[k];
    const double q = all.off[k], w = half[s], y = bed[s] + 0.92 * w * pow(q, 2.6);
    if (h[k] > y - 0.1 * w) h[k] = smin(h[k], y, 0.1 * w);
    keep[k] = max(keep[k], 0.92 * smooth(1.05, 0.5, q)), rock[k] = max(rock[k], 0.75 * smooth(0.55, 0.8, q) * smooth(1.35, 1.05, q));
  }
  cirques(model, g, r, line, span, seed);
  // (country with no valleys to hold the ice was gone over by all of it)
  const double deep = ice * clamp(span * 0.18, 3, 26), L = clamp(long_ * 0.1, 110, 420), a = rng(seed + 9)() * TAU, ca = cos(a), sa = sin(a);
  const auto dent = fbm2(seed + 2, {.octaves = 5, .gain = 0.55});
  if (deep > 0.5) {
    const Floats even = blur(h, nx, nz, static_cast<int>(max(1, round(30 / cell))), 2);
    for (int j = 1; j < nz - 1; j++) for (int i = 1; i < nx - 1; i++) {
      const int k = j * nx + i;
      if (h[k] <= 0 && seas) continue;
      const double dx = (even[k + 1] - even[k - 1]) / (2 * cell), dz = (even[k + nx] - even[k - nx]) / (2 * cell), level = smooth(0.3, 0.1, sqrt(dx * dx + dz * dz)) * smooth(line - 0.6 * span, line - 0.2 * span, h[k] + ice * 0.4 * span);
      if (level <= 0) continue;
      const double x = i * cell, z = j * cell, n = dent((x * ca + z * sa) / (L * 1.7), (z * ca - x * sa) / (L * 0.8));
      h[k] += level * deep * (n < 0 ? 2.2 * n : 0.9 * n), keep[k] = max(keep[k], level * smooth(0.05, -0.1, n) * 0.95);
    }
  }
  return r;
}

Opt<Standing> standing(const Model& model, const Floats& bed, const Frame& frame, const Comes& come, const Standing* round_) {
  const int nx = frame.nx, nz = frame.nz, N = nx * nz;
  const double cell = frame.cell, line = firnLine(model.climate);
  const bool sea = model.waters.sea;
  double hi = -INF;
  for (int k = 0; k < N; k++) hi = max(hi, bed[k]);
  if (hi < line + 20 && come.empty()) return {};
  const double span = clamp((hi - line) * 0.5, 60, 450);
  Floats dry = bed;
  if (sea) for (F32& y : dry) y = max(0, y);
  Standing out{frame, bed, Bytes(N, 0), run(dry, frame, line, span, come)};
  Floats &top = out.top, half(N, 0.0);
  Bytes& on = out.on;
  const Floats& fed = out.run.fed;
  for (int k = 0; k < N; k++) if (fed[k] > 0) {
    const double w = halfOf(fed[k]) * 0.8;
    if (w > cell * 1.3) half[k] = w;
  }
  {
    const Floats even = blur(bed, nx, nz, 1, 2), about = blur(bed, nx, nz, static_cast<int>(max(1, round(75 / cell))), 2), off = streams(half, frame).off;
    const auto rough = fbm2(hash(model.seed, "ice/edge"), {.octaves = 4});
    for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
      const double dx = (even[k + 1] - even[k - 1]) / (2 * cell), dz = (even[k + nx] - even[k - nx]) / (2 * cell), slope = sqrt(dx * dx + dz * dz), n = rough((i * cell) / 180, (j * cell) / 180);
      // (the wind takes the snow off a crest)
      if (off[k] < 1 + 0.35 * n || (bed[k] > line + 60 * n && slope < 0.8 + 0.4 * n && bed[k] - about[k] < 10)) on[k] = 1;
    }
  }
  // (no holes a few points wide, and no crumbs)
  for (int t = 0; t < 3; t++) {
    const Bytes was = on;
    for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
      const int n = was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx] + was[k - nx - 1] + was[k - nx + 1] + was[k + nx - 1] + was[k + nx + 1];
      on[k] = n >= 5 ? 1 : n <= 3 ? 0 : was[k];
    }
  }
  Bytes seen(N, 0);
  const double least = 40000 / (cell * cell);
  List<int> all;
  for (int s = 0; s < N; s++) if (on[s] && !seen[s]) {
    all.assign(1, s);
    seen[s] = 1;
    for (std::size_t c = 0; c < all.size(); c++) for (int d = 0; d < 8; d++) {
      const int k = all[c], i = k % nx + DI[d], j = k / nx + DJ[d], q = j * nx + i;
      if (i >= 0 && j >= 0 && i < nx && j < nz && on[q] && !seen[q]) seen[q] = 1, all.push_back(q);
    }
    if (all.size() < least) for (const int k : all) on[k] = 0;
  }
  // from its edge inwards, each point as high over the last as the ice can bear
  Bytes done(N, 0);
  Heap heap(4096);
  constexpr double GIVE = 11.3;
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    if (i > 0 && j > 0 && i < nx - 1 && j < nz - 1) {
      if (on[k]) continue;
    } else if (round_) {
      const Standing& o = *round_;
      const double b = cubic(o.top, o.nx, o.nz, ((i - (nx - 1) / 2.0) * cell) / o.cell + (o.nx - 1) / 2.0, ((j - (nz - 1) / 2.0) * cell) / o.cell + (o.nz - 1) / 2.0);
      if (b > bed[k] + 3) top[k] = b, on[k] = 1;
    }
    done[k] = 1;
    bool by = on[k] == 1;
    for (int d = 0; d < 8 && !by; d++) by = i + DI[d] >= 0 && j + DJ[d] >= 0 && i + DI[d] < nx && j + DJ[d] < nz && on[k + DI[d] + DJ[d] * nx] == 1;
    if (by) heap.push(top[k], k);
  }
  while (heap.size()) {
    const int k = heap.pop(), i = k % nx, j = k / nx;
    if (done[k] == 2) continue;
    done[k] = 2;
    for (int d = 0; d < 8; d++) {
      const int a = i + DI[d], b = j + DJ[d], n = b * nx + a;
      if (a < 0 || b < 0 || a >= nx || b >= nz || done[n] || !on[n]) continue;
      // (its thickness between the two is that of the middle: a square to be solved)
      const double l = d & 1 ? cell * ROOT2 : cell, thick = max(0, top[k] - bed[k]), p = (thick + top[k] - bed[n]) / 2, y = top[k] + (sqrt(p * p + 2 * GIVE * l) - p);
      top[n] = max(bed[n] + 1.5, y), done[n] = 1, heap.push(top[n], n);
    }
  }
  // (what ends in the sea breaks off where it would float)
  for (int k = 0; k < N; k++) if (on[k] && sea && bed[k] < 0 && top[k] < -bed[k] * 0.13) on[k] = 0, top[k] = bed[k];
  // it was reckoned along eight ways, and ice knows none: evened till no crease of that is left
  Floats was;
  for (int t = 0; t < 14; t++) {
    was = top;
    for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) if (on[k]) {
      double s = 0;
      int n = 0;
      for (int d = 0; d < 8; d++) {
        const int q = k + DI[d] + DJ[d] * nx, w = d & 1 ? 1 : 2;
        if (on[q]) s += w * was[q], n += w;
      }
      if (n) top[k] = max(bed[k] + 0.5, lerp(was[k], s / n, 0.7));
    }
  }
  return out;
}

Floats laidOn(const Standing& ice, const Floats& h, const Frame& frame) {
  const int nx = frame.nx, nz = frame.nz, N = static_cast<int>(ice.on.size());
  const Bytes& on = ice.on;
  const Floats& top = ice.top;
  Floats out(static_cast<std::size_t>(nx) * nz, 0.0), over = top;
  // past its edge the top goes on down into the ground, so that it ends between two points and not at one
  for (int k = 0; k < N; k++) if (!on[k]) {
    const int i = k % ice.nx, j = k / ice.nx;
    double least = INF;
    for (int d = 0; d < 8; d++) {
      const int a = i + DI[d], b = j + DJ[d];
      if (a >= 0 && b >= 0 && a < ice.nx && b < ice.nz && on[b * ice.nx + a]) least = min(least, top[b * ice.nx + a]);
    }
    // (a valley's side stands over it there, and is where the ice ends)
    over[k] = least < INF ? least - 0.7 * ice.cell : top[k] - 25;
  }
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double u = ((i - (nx - 1) / 2.0) * frame.cell) / ice.cell + (ice.nx - 1) / 2.0, v = ((j - (nz - 1) / 2.0) * frame.cell) / ice.cell + (ice.nz - 1) / 2.0;
    const int q = static_cast<int>(clamp(floor(v), 0, ice.nz - 2)) * ice.nx + static_cast<int>(clamp(floor(u), 0, ice.nx - 2));
    if (!on[q] && !on[q + 1] && !on[q + ice.nx] && !on[q + ice.nx + 1]) continue;
    const double t = cubic(over, ice.nx, ice.nz, u, v) - h[k];
    if (t > 0.4) out[k] = t;
  }
  return out;
}

}  // namespace env::land
