#include "beyond.h"
#include "raster.h"

namespace env::land {

Frame wideFrame(const Model& model) {
  const double cell = max(model.grid.cell, max(model.size[0], model.size[1]) / 64);
  return {static_cast<int>(round((4 * model.size[0]) / cell)) + 1, static_cast<int>(round((4 * model.size[1]) / cell)) + 1, cell};
}
void outskirts(const Model& model, const Frame& frame, Floats& h) {
  const bool sea = model.beyond == "sea", ranges = model.beyond == "ranges";
  if (!sea && !ranges) return;
  const int nx = frame.nx, nz = frame.nz;
  const double w = model.size[0], d = model.size[1], long_ = max(w, d), high = clamp(long_ * 0.42, 240, 1900);
  const uint32_t seed = hash(model.seed, "beyond");
  const auto crest = ridged2(seed, {.octaves = 6, .gain = 0.52});
  const auto sway = fbm2(seed + 1, {.octaves = 3});
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double x = (i - (nx - 1) / 2.0) * frame.cell, z = (j - (nz - 1) / 2.0) * frame.cell, far = len(max(0, abs(x) - w / 2), max(0, abs(z) - d / 2)) / long_;
    if (far <= 0) continue;
    const double u = x / long_, v = z / long_, n = sway(u * 1.7, v * 1.7);
    if (sea) h[k] = lerp(h[k], min(h[k], -18 - 90 * smooth(0.2, 1.2, far)), smooth(0.07, 0.42, far + n * 0.2));
    else if (h[k] > 0 || !model.waters.sea) h[k] += high * smooth(0.12, 0.95, far + n * 0.35) * (0.18 + 0.95 * crest(u * 1.25 + n * 0.3, v * 1.25));
  }
}
Comes comesIn(const Frame& wide, const Flow& flow, const Floats& area, const Frame& to, const Floats& h, const Bytes& sea) {
  const double hx = ((to.nx - 1) * to.cell) / 2, hz = ((to.nz - 1) * to.cell) / 2, least = wide.cell * wide.cell * 8;
  const auto X = [&](int k) { return (k % wide.nx - (wide.nx - 1) / 2.0) * wide.cell; };
  const auto Z = [&](int k) { return (k / wide.nx - (wide.nz - 1) / 2.0) * wide.cell; };
  const auto holds = [&](int k) { return k >= 0 && abs(X(k)) < hx && abs(Z(k)) < hz; };
  Comes out;
  for (int j = 1; j < wide.nz - 1; j++) for (int i = 1; i < wide.nx - 1; i++) {
    const int k = j * wide.nx + i, t = flow.to[k];
    if (area[k] < least || holds(k) || !holds(t)) continue;
    // (one that only cuts a corner is none)
    int q = t, n = 0;
    while (n < 5 && holds(q)) q = flow.to[q], n++;
    if (n < 5) continue;
    const double ax = X(k), az = Z(k), bx = X(t), bz = Z(t), s = max(abs(ax) > hx ? (abs(ax) - hx) / abs(ax - bx) : 0, abs(az) > hz ? (abs(az) - hz) / abs(az - bz) : 0);
    const int r = static_cast<int>(ceil((1.6 * wide.cell) / to.cell)), u = static_cast<int>(clamp(round((lerp(ax, bx, s) + hx) / to.cell), 0, to.nx - 1)), v = static_cast<int>(clamp(round((lerp(az, bz, s) + hz) / to.cell), 0, to.nz - 1));
    const bool side = u == 0 || u == to.nx - 1;
    int best = -1;
    for (int e = -r; e <= r; e++) {
      const int p = side ? u : clamp(u + e, 0, to.nx - 1), m = side ? clamp(v + e, 0, to.nz - 1) : v, c = m * to.nx + p;
      if (!sea[c] && (best < 0 || h[c] < h[best])) best = c;
    }
    if (best >= 0) out.push_back({best, area[k]});
  }
  return out;
}

void meet(const Model& model, Raised& wide, const Raised& place) {
  const double w = model.size[0], d = model.size[1], cell = wide.cell, over = 0.4 * max(w, d);
  const int nx = wide.nx, nz = wide.nz;
  Floats& h = wide.h;
  const auto at = [](const Raised& r, double x, double z) { return cubic(r.h, r.nx, r.nz, x / r.cell + (r.nx - 1) / 2.0, z / r.cell + (r.nz - 1) / 2.0); };
  // how much the two differ all along the edge, summed up on the way round it, so that the mean of any stretch is quickly told
  const double long_ = 2 * (w + d);
  const int many = static_cast<int>(ceil((long_ / cell) * 2));
  Doubles sum(3 * many + 1, 0.0);
  const auto along = [&](double x, double z) { return z <= -d / 2 ? x + w / 2 : x >= w / 2 ? w + z + d / 2 : z >= d / 2 ? w + d + w / 2 - x : 2 * w + d + d / 2 - z; };
  for (int i = 0; i < 3 * many; i++) {
    const double s = (static_cast<double>(i % many) / many) * long_;
    const V2 p = s < w ? V2{s - w / 2, -d / 2} : s < w + d ? V2{w / 2, s - w - d / 2} : s < 2 * w + d ? V2{w / 2 - (s - w - d), d / 2} : V2{-w / 2, d / 2 - (s - 2 * w - d)};
    sum[i + 1] = sum[i] + at(place, p[0], p[1]) - at(wide, p[0], p[1]);
  }
  const auto mean = [&](double s, double half) {
    const double c = (s / long_) * many + many, r = clamp((half / long_) * many, 0.5, many / 2.0);
    const int a = static_cast<int>(round(c - r)), b = static_cast<int>(round(c + r)) + 1;
    return (sum[b] - sum[a]) / (b - a);
  };
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double x = (i - (nx - 1) / 2.0) * cell, z = (j - (nz - 1) / 2.0) * cell, ex = clamp(x, -w / 2, w / 2), ez = clamp(z, -d / 2, d / 2), far = len(x - ex, z - ez);
    if (far == 0) continue;
    // (the farther out, the wider the stretch it goes by: what is small along the edge is soon forgotten)
    if (far < over) h[k] += mean(along(ex, ez), far * 0.8) * (1 - smooth(0, over, far));
  }
  for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
    const double x = (i - (nx - 1) / 2.0) * cell, z = (j - (nz - 1) / 2.0) * cell;
    if (abs(x) <= w / 2 && abs(z) <= d / 2) h[k] = at(place, x, z);
  }
}
double beyondAt(const Land& land, double x, double z) {
  const double w = land.model->size[0], d = land.model->size[1], ex = clamp(x, -w / 2, w / 2), ez = clamp(z, -d / 2, d / 2), u = (ex + w / 2) / land.cell, v = (ez + d / 2) / land.cell, own = cubic(land.height, land.nx, land.nz, u, v) + max(0, cubic(land.ice, land.nx, land.nz, u, v));
  if (!land.beyond) return own;
  const Land::Beyond& b = *land.beyond;
  const auto read = [&](double px, double pz) { return cubic(b.height, b.nx, b.nz, px / b.cell + (b.nx - 1) / 2.0, pz / b.cell + (b.nz - 1) / 2.0); };
  const double far = len(x - ex, z - ez), near = 1 - smooth(0, 3 * b.cell, far);
  return near > 0 ? read(x, z) + (own - read(ex, ez)) * near : read(x, z);
}

}  // namespace env::land
