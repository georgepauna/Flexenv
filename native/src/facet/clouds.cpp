#include "clouds.h"
#include "../mesh/build.h"
#include "../rng.h"

namespace env::facet {

CloudFacets cloudFacets(int which, int cuts) {
  const uint32_t seed = hash(which, "facet cloud");
  Rng r = rng(seed);
  // (a long one is drawn out along x; its highest head stands somewhere about the middle)
  struct Head { P3 at; double r = 0; };
  List<Head> heads;
  const double top = r.range(-0.3, 0.3), tall = r.range(0.42, 0.78);
  for (int i = 0; i < 9; i++) {
    const double x = lerp(-0.8, 0.8, (i + r()) / 9), off = abs(x - top), big = lerp(0.36, 0.13, clamp(off * 1.1)) * r.range(0.8, 1.2);
    const double z = r.range(-0.2, 0.2) * (1 - off * 0.7);
    heads.push_back({{x, big * 0.35, z}, big});
  }
  for (int i = 0; i < 6; i++) {
    const double up = r.range(0.45, 1), x = top + r.range(-0.4, 0.4) * (1.25 - up), y = tall * up, z = r.range(-0.14, 0.14), big = r.range(0.13, 0.23);
    heads.push_back({{x, y, z}, big});
  }
  const mesh::Ball& ball = mesh::ball(cuts);
  const P3 from{top * 0.6, 0.12, 0};
  const int n = static_cast<int>(ball.ways.size());
  List<P3> way, points;
  Doubles far(n), beside(n), many(n);
  for (int i = 0; i < n; i++) {
    const P3& v = ball.ways[i];
    const P3 w = mesh::unit({(v[0] + (roll2(seed, i, 1) - 0.5) * 0.13) * 1.7, v[1] + (roll2(seed, i, 2) - 0.5) * 0.13, v[2] + (roll2(seed, i, 3) - 0.5) * 0.13});
    // as far that way as the last of the heads it goes through
    far[i] = 0.16;
    for (const Head& h : heads) {
      const P3 d{h.at[0] - from[0], h.at[1] - from[1], h.at[2] - from[2]};
      const double along = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], left = h.r * h.r - (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - along * along);
      if (left > 0) far[i] = max(far[i], along + sqrt(left));
    }
    way.push_back(w);
  }
  // (from one head to the next it goes over a saddle, and not down to where they meet)
  for (const auto& f : ball.faces) for (int e = 0; e < 3; e++) { const int p = f[e], q = f[(e + 1) % 3]; beside[p] += far[q], beside[q] += far[p], many[p]++, many[q]++; }
  for (int i = 0; i < n; i++) {
    const double l = lerp(far[i], beside[i] / many[i], 0.3) * (0.97 + 0.06 * roll2(seed, i, 4)), y = from[1] + way[i][1] * l;
    points.push_back({from[0] + way[i][0] * l, y < 0 ? y * 0.15 : y, from[2] + way[i][2] * l});
  }
  CloudFacets o;
  List<P3> ways(points.size(), P3{});
  for (const auto& f : ball.faces) {
    const P3 &a = points[f[0]], &b = points[f[1]], &c = points[f[2]], up = mesh::cross({b[0] - a[0], b[1] - a[1], b[2] - a[2]}, {c[0] - a[0], c[1] - a[1], c[2] - a[2]});
    for (const int v : f) { for (int e = 0; e < 3; e++) ways[v][e] += up[e]; o.index.push_back(static_cast<uint16_t>(v)); }
  }
  for (std::size_t v = 0; v < points.size(); v++) append(o.at, points[v]), append(o.way, mesh::unit(ways[v]));
  return o;
}

}  // namespace env::facet
