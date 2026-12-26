#include "falls.h"
#include "../land/sample.h"
#include "../mesh/water.h"
#include "../rng.h"

namespace env::facet {
FallFacets fallFacets(const Land& land) {
  FallFacets o;
  // (as doubles until it is told how far each reaches, as its twin does)
  Doubles at;
  const uint32_t seed = hash(land.model->seed, "facet falls");
  const auto put = [&](const std::array<P3, 3>& p, const P3& m, const P3& w, double d, double e, int light, int leaps) {
    for (const P3& q : p) append(at, q), append(o.mid, m), append(o.way, w), append(o.down, V2{d, e}), append(o.tone, std::array<uint8_t, 2>{static_cast<uint8_t>(light), static_cast<uint8_t>(leaps)});
  };
  int n = 0;
  for (const land::Stream& s : land::streamsOf(land)) for (const River::Fall& f : mesh::fallsOf(*s.river)) {
    const double drop = f.top - f.foot, wide = s.half[f.at] * 2;
    const int cols = toInt(min(14, max(2, ceil(wide / 1.2)))), rows = toInt(min(24, max(2, ceil(drop / 1.4))));
    const mesh::Strands t = mesh::strandsOf(land, s, f, cols);
    const V2 w = t.way;
    const size_t first = at.size() / 3;
    Rng r = rng(hash2(seed, n++, 0));
    // (loose in its own sheet, and a hand before the rock, which is as uneven as this)
    List<List<P3>> points;
    for (const mesh::Strand& a : t.strands) {
      List<P3> line;
      const auto steps = mesh::stepsOn(a.path, rows);
      for (int q = 0; q <= rows; q++) {
        const mesh::Step& p = steps[q];
        const double side = (r() - 0.5) * 0.55 * (wide / cols), on = q > 0 && q < rows ? (r() - 0.5) * 0.55 * (a.path.back()[0] + drop) / rows : 0, out = p.e + (p.out / p.dist) * on + 0.2 + 0.25 * r();
        line.push_back({a.x + w[0] * out - w[1] * side, p.y + (p.up / p.dist) * on + (q ? 0.1 : 0.04), a.z + w[1] * out + w[0] * side});
      }
      points.push_back(std::move(line));
    }
    for (int c = 0; c < cols; c++) for (int q = 0; q < rows; q++) {
      const P3 &a = points[c][q], &b = points[c + 1][q], &d = points[c][q + 1], &e = points[c + 1][q + 1];
      const auto two = r() < 0.5 ? std::array{std::array{a, b, d}, std::array{d, b, e}} : std::array{std::array{a, b, e}, std::array{a, e, d}};
      for (const auto& [i, j, k] : two) {
        const P3 m{(i[0] + j[0] + k[0]) / 3, (i[1] + j[1] + k[1]) / 3, (i[2] + j[2] + k[2]) / 3};
        const double ux = j[0] - i[0], uy = j[1] - i[1], uz = j[2] - i[2], vx = k[0] - i[0], vy = k[1] - i[1], vz = k[2] - i[2];
        const double nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = either(sqrt(nx * nx + ny * ny + nz * nz), 1), turn = nx * w[0] + nz * w[1] + ny < 0 ? -l : l;
        put({i, j, k}, m, {nx / turn, ny / turn, nz / turn}, sqrt(max(0, f.top - m[1]) / 4.905), 0, toInt(r() * 256), 0);
      }
    }
    // what leaps up where it comes down
    const double hard = min(1, drop / 9);
    const int many = drop > 1 ? toInt(min(160, max(8, round(wide * (3 + 5 * hard))))) : 0;
    for (int q = 0; q < many; q++) {
      const double u = r() * 2 - 1;
      const int k = toInt(min(cols, round(((u + 1) / 2) * cols)));
      const double end = t.strands[k].path.back()[0] + 0.3, x = s.x[f.at] - w[1] * t.half * u + w[0] * end, z = s.z[f.at] + w[0] * t.half * u + w[1] * end;
      const double high = 0.8 + (1.2 + 3.4 * hard) * r(), size = (0.1 + 0.22 * r()) * (1 + 1.6 * hard), sx = r() - 0.5, sy = r() - 0.5, out = 0.4 + t.v * 0.35 * r(), aside = (r() - 0.5) * 2.4, ahead = r();
      put({P3{x - w[1] * size, f.foot + sx * size, z + w[0] * size}, P3{x + w[1] * size * 0.8, f.foot + sy * size, z - w[0] * size * 0.8}, P3{x + w[0] * sx * size, f.foot + size * 1.5, z + w[1] * sx * size}}, {x, f.foot, z}, {w[0] * out - w[1] * aside, high, w[1] * out + w[0] * aside}, high / 4.905, ahead, toInt(128 + r() * 128), 1);
    }
    double far = 0;
    const P3 m{s.x[f.at], (f.top + f.foot) / 2, s.z[f.at]};
    for (size_t q = first * 3; q < at.size(); q += 3) far = max(far, (at[q] - m[0]) * (at[q] - m[0]) + (at[q + 1] - m[1]) * (at[q + 1] - m[1]) + (at[q + 2] - m[2]) * (at[q + 2] - m[2]));
    append(o.each, std::array<double, 6>{double(first), double(at.size() / 3 - first), m[0], m[1], m[2], sqrt(far) + 2});
  }
  o.at.assign(at.begin(), at.end());
  return o;
}
}  // namespace env::facet
