#include "clouds.h"
#include "../mesh/build.h"
#include "../rng.h"
#include "dome.h"

namespace env::facet {

CloudFacets cloudFacets(int which, int cuts) {
  const uint32_t seed = hash(which, "facet cloud");
  Rng r = rng(seed);
  // (a long one is drawn out along x; its highest head stands somewhere about the middle)
  struct Head { P3 at; double r = 0; };
  List<Head> heads;
  const double top = r.range(-0.3, 0.3), tall = r.range(0.34, 0.6);
  for (int i = 0; i < 9; i++) {
    const double x = lerp(-0.8, 0.8, (i + r()) / 9), off = abs(x - top), big = lerp(0.36, 0.13, clamp(off * 1.1)) * r.range(0.8, 1.2);
    const double z = r.range(-0.2, 0.2) * (1 - off * 0.7);
    heads.push_back({{x, big * 0.35, z}, big});
  }
  for (int i = 0; i < 4; i++) {
    const double x = top + r.range(-0.24, 0.24), y = tall * r.range(0.55, 1), z = r.range(-0.12, 0.12), big = r.range(0.14, 0.24);
    heads.push_back({{x, y, z}, big});
  }
  const mesh::Ball& ball = mesh::ball(cuts);
  const P3 from{top * 0.6, 0.12, 0};
  List<P3> points;
  for (int i = 0; i < static_cast<int>(ball.ways.size()); i++) {
    const P3& v = ball.ways[i];
    const double loose = cuts > 1 ? 0.13 : 0.2;
    const P3 w = mesh::unit({(v[0] + (roll2(seed, i, 1) - 0.5) * loose) * 1.7, v[1] + (roll2(seed, i, 2) - 0.5) * loose, v[2] + (roll2(seed, i, 3) - 0.5) * loose});
    // as far that way as the last of the heads it goes through
    double far = 0.16;
    for (const Head& h : heads) {
      const P3 d{h.at[0] - from[0], h.at[1] - from[1], h.at[2] - from[2]};
      const double along = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], left = h.r * h.r - (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - along * along);
      if (left > 0) far = max(far, along + sqrt(left));
    }
    far *= 0.94 + 0.12 * roll2(seed, i, 4);
    const double y = from[1] + w[1] * far;
    points.push_back({from[0] + w[0] * far, y < 0 ? y * 0.15 : y, from[2] + w[2] * far});
  }
  List<int> index;
  for (const auto& f : ball.faces) append(index, f);
  const Owned own = ownCorners(static_cast<int>(points.size()), index);
  CloudFacets o;
  for (const int f : own.from) append(o.at, points[f]);
  o.mid.resize(o.at.size()), o.way.resize(o.at.size()), o.tone.resize(own.from.size());
  for (std::size_t t = 0; t < own.index.size(); t += 3) {
    const P3 &a = points[own.from[own.index[t]]], &b = points[own.from[own.index[t + 1]]], &c = points[own.from[own.index[t + 2]]];
    const P3 n = mesh::unit(mesh::cross({b[0] - a[0], b[1] - a[1], b[2] - a[2]}, {c[0] - a[0], c[1] - a[1], c[2] - a[2]}));
    const int v = own.index[t];
    for (int e = 0; e < 3; e++) o.mid[v * 3 + e] = (a[e] + b[e] + c[e]) / 3, o.way[v * 3 + e] = n[e], o.index.push_back(static_cast<uint16_t>(own.index[t + e]));
    o.tone[v] = static_cast<uint8_t>(hash2(seed, static_cast<int>(t / 3), 9) & 255);
  }
  return o;
}

}  // namespace env::facet
