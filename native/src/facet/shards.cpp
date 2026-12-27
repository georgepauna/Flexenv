#include "shards.h"
#include "../maths.h"
#include "../rng.h"

namespace env::facet {
namespace {
uint8_t byte(double v) { return v <= 0 ? 0 : v >= 1 ? 255 : static_cast<uint8_t>(round(v * 255)); }
uint8_t told(int off) { return static_cast<uint8_t>(max(0, min(255, HERE + off))); }

struct Shard { std::array<V2, 3> at; V2 mid; };
/** The net: points strewn loosely, some left out, so that triangles are of many sizes; and of all triangles between them those round which no other point lies (Delaunay's). */
List<Shard> netOf(uint32_t seed) {
  const int N = CLOTH, R = 3;
  List<V2> points;
  List<List<int>> cell(N * N);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    if (roll2(seed, i, j) < 0.13) continue;
    cell[j * N + i].push_back(static_cast<int>(points.size())), points.push_back({i + 0.5 + (roll2(seed + 1, i, j) - 0.5) * 0.92, j + 0.5 + (roll2(seed + 2, i, j) - 0.5) * 0.92});
  }
  List<Shard> out;
  struct Near { V2 at; int k; };
  for (int a = 0; a < static_cast<int>(points.size()); a++) {
    const V2 p = points[a];
    // (what lies round it, over the seam as well)
    List<Near> near;
    const int ci = static_cast<int>(floor(p[0])), cj = static_cast<int>(floor(p[1]));
    for (int j = cj - R; j <= cj + R; j++) for (int i = ci - R; i <= ci + R; i++) for (const int k : cell[(j % N + N) % N * N + (i % N + N) % N]) if (k != a) near.push_back({{points[k][0] + floor(double(i) / N) * N, points[k][1] + floor(double(j) / N) * N}, k});
    const int many = static_cast<int>(near.size());
    for (int q = 0; q < many; q++) for (int r = 0; r < many; r++) {
      const Near &b = near[q], &c = near[r];
      // (each is found from three sides, and is that of its first point)
      if (b.k < a || c.k < a || q == r) continue;
      const double bx = b.at[0] - p[0], by = b.at[1] - p[1], cx = c.at[0] - p[0], cy = c.at[1] - p[1], d = 2 * (bx * cy - by * cx);
      if (d <= 1e-9) continue;
      const double bb = bx * bx + by * by, cc = cx * cx + cy * cy, ux = (cy * bb - by * cc) / d, uy = (bx * cc - cx * bb) / d, rr = ux * ux + uy * uy;
      if (rr > 4) continue;
      bool other = false;
      for (int e = 0; e < many && !other; e++) {
        if (e == q || e == r) continue;
        const double x = near[e].at[0] - p[0] - ux, y = near[e].at[1] - p[1] - uy;
        other = x * x + y * y < rr;
      }
      if (!other) out.push_back({{p, b.at, c.at}, {p[0] + (bx + cx) / 3, p[1] + (by + cy) / 3}});
    }
  }
  return out;
}
/** Uneven numbers from 0 to 1 that go into one another, one to a way of 1. */
double soft(uint32_t seed, double x, double y) {
  const int i = static_cast<int>(floor(x)), j = static_cast<int>(floor(y));
  const double u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const double a = roll2(seed, i, j), b = roll2(seed, i + 1, j), c = roll2(seed, i, j + 1), d = roll2(seed, i + 1, j + 1);
  return a + (b - a) * s + (c - a + (a - b - c + d) * s) * t;
}
}  // namespace

ShardCloth shardCloth(int side) {
  const uint32_t seed = hash(0, "facet cloth"), tones = hash(seed, "tones"), brush = hash(seed, "brush"), creases = hash(seed, "creases");
  const double k = double(side) / CLOTH;
  ShardCloth out{side, Bytes(static_cast<std::size_t>(side) * side * 4)};
  const List<Shard> net = netOf(seed);
  for (int n = 0; n < static_cast<int>(net.size()); n++) {
    const V2 &a = net[n].at[0], &b = net[n].at[1], &c = net[n].at[2], &mid = net[n].mid;
    const uint32_t h = hash2(tones, n, 0);
    const double light = (roll2(tones, n, 1) + roll2(tones, n, 2) - 1) * 0.62 + (roll2(tones, n, 3) - 0.5) * 0.76, turn = (h >> 8 & 255) * (TAU / 256), gx = cos(turn), gy = sin(turn);
    const double go = (h >> 16 & 255) * (TAU / 256), sx = cos(go), sy = sin(go), grows = 0.5 + (h >> 24) / 510.0;
    const uint32_t own = hash2(brush, n, 0);
    const int on[2] = {static_cast<int>(floor((mid[0] + (roll2(tones, n, 4) - 0.5) * 0.9) * k)), static_cast<int>(floor((mid[1] + (roll2(tones, n, 5) - 0.5) * 0.9) * k))};
    // each of its edges: along which way one is inside, and what crease there is, light or dark, or none
    struct Edge { double x, y, off, crease; } edges[3];
    for (int e = 0; e < 3; e++) {
      const V2 &p = net[n].at[e], &q = net[n].at[(e + 1) % 3];
      const double x = q[0] - p[0], y = q[1] - p[1], l = sqrt(x * x + y * y);
      const auto spot = [](double v) { return static_cast<int>(round(mod(mod(v, 2 * CLOTH) + 2 * CLOTH, 2 * CLOTH) * 500)); };
      const double who = roll2(creases, spot(p[0] + q[0]), spot(p[1] + q[1]));
      edges[e] = {-y / l, x / l, (y * p[0] - x * p[1]) / l, who < 0.35 ? 0.05 + 0.14 * who : who > 0.6 ? -0.075 : 0};
    }
    const int x0 = static_cast<int>(floor(min(a[0], b[0], c[0]) * k)), x1 = static_cast<int>(ceil(max(a[0], b[0], c[0]) * k)), y0 = static_cast<int>(floor(min(a[1], b[1], c[1]) * k)), y1 = static_cast<int>(ceil(max(a[1], b[1], c[1]) * k));
    for (int j = y0; j <= y1; j++) for (int i = x0; i <= x1; i++) {
      const double x = (i + 0.5) / k, y = (j + 0.5) / k;
      double crease = 0;
      bool inside = true;
      for (const Edge& e : edges) {
        const double d = e.x * x + e.y * y + e.off;
        if (d < 0) { inside = false; break; }
        crease += e.crease * (1 - smooth(0.012, 0.055, d));
      }
      if (!inside) continue;
      const double dx = x - mid[0], dy = y - mid[1], along = dx * sx + dy * sy, beside = dy * sx - dx * sy;
      // (threads one way and the other, none longer than a fifth of the triangle, and more of them where the paint is dry)
      const double weave = (soft(own, along * 8 + 40, beside * 19 + 40) - 0.5) * 0.62 + (soft(own + 1, along * 17 + 40, beside * 7 + 40) - 0.5) * 0.48, dry = 0.35 + 1.3 * soft(own + 2, x * 2.7 + 40, y * 2.7 + 40);
      const std::size_t o = (static_cast<std::size_t>((j % side + side) % side) * side + (i % side + side) % side) * 4;
      out.data[o] = byte(0.5 * (1 + 0.24 * light + 0.13 * grows * (dx * gx + dy * gy)) + 0.001), out.data[o + 1] = byte(0.5 + (0.21 * weave * dry + crease * (0.55 + 0.45 * dry)) / (2 * PAINT) + 0.001);
      out.data[o + 2] = told(on[0] - i), out.data[o + 3] = told(on[1] - j);
    }
  }
  return out;
}

}  // namespace env::facet
