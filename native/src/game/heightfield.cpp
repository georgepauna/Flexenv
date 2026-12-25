#include "heightfield.h"
#include "../land/sample.h"
#include "../land/works.h"
#include "../mesh/cut.h"

namespace env::game {
using land::cutAt, land::cutsIn, land::Done, land::floorOf, land::LATTICE, land::stepOf, land::tileOf;

Heightfield heightfield(const Land& land, const Tile& tile) {
  const int n = LATTICE + 1;
  const double step = stepOf(land, tile), side = LATTICE * step;
  const V2 at{tile.i * LATTICE * step, tile.j * LATTICE * step};
  Floats heights = tileOf(land, tile).list();
  const List<const Done*> cuts = cutsIn(land, {at[0], at[1], at[0] + side, at[1] + side});
  double low = INF, high = -INF;
  for (std::size_t k = 0; k < heights.size(); k++) {
    const Done* c = cuts.empty() ? nullptr : cutAt(cuts, at[0] + double(k % n) * step, at[1] + double(k / n) * step);
    // (never over the floor of what is cut, which a body stands on)
    if (c) heights[k] = min(heights[k], floorOf(*c));
    low = min(low, heights[k]), high = max(high, heights[k]);
  }
  return {.n = n, .step = step, .at = at, .low = low, .high = high, .heights = std::move(heights), .cut = !cuts.empty()};
}
Triangles groundTriangles(const Land& land, const Tile& tile) {
  const int n = LATTICE + 1;
  const double s = stepOf(land, tile), x0 = tile.i * LATTICE * s, z0 = tile.j * LATTICE * s, side = LATTICE * s;
  const Shared<F32> heights = tileOf(land, tile);
  const List<const Done*> cuts = cutsIn(land, {x0, z0, x0 + side, z0 + side});
  List<double> at;
  List<uint32_t> index;
  Bytes on(LATTICE * LATTICE);
  const auto put = [&](double x, double y, double z) { at.push_back(x), at.push_back(y), at.push_back(z); return static_cast<int>(at.size() / 3) - 1; };
  for (int k = 0; k < n * n; k++) put(x0 + (k % n) * s, heights[k], z0 + (k / n) * s);
  for (const Done* c : cuts) mesh::squaresOn(c->ring, x0, z0, s, on);
  for (int j = 0; j < LATTICE; j++) for (int i = 0; i < LATTICE; i++) {
    const int a = j * n + i;
    const bool crossed = on[j * LATTICE + i];
    const Done* by = !cuts.empty() && !crossed ? cutAt(cuts, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s) : nullptr;
    for (const std::array<int, 3>& t : {std::array{a, a + n, a + 1}, std::array{a + 1, a + n, a + n + 1}}) {
      if (!crossed && !by) {
        for (const int k : t) index.push_back(static_cast<uint32_t>(k));
        continue;
      }
      const double ax = at[t[0] * 3], ay = at[t[0] * 3 + 1], az = at[t[0] * 3 + 2], bx = at[t[1] * 3], b = at[t[1] * 3 + 1], bz = at[t[1] * 3 + 2], cx = at[t[2] * 3], c = at[t[2] * 3 + 1], cz = at[t[2] * 3 + 2], ux = bx - ax, uz = bz - az, vx = cx - ax, vz = cz - az, det = ux * vz - uz * vx;
      for (const List<double>& p : mesh::splitBy({ax, az, bx, bz, cx, cz}, cuts)) {
        double mx = 0, mz = 0;
        for (std::size_t e = 0; e < p.size(); e += 2) mx += (p[e] * 2) / double(p.size()), mz += (p[e + 1] * 2) / double(p.size());
        const Done* done = cutAt(cuts, mx, mz);
        if (done && done->laid->work.as<work::Pit>()) continue;
        List<int> v;
        for (std::size_t e = 0; e < p.size(); e += 2) v.push_back(put(p[e], done ? floorOf(*done) : ay + ((b - ay) * ((p[e] - ax) * vz - (p[e + 1] - az) * vx) + (c - ay) * ((p[e + 1] - az) * ux - (p[e] - ax) * uz)) / det, p[e + 1]));
        // (a corner that lies on an outline makes a triangle of no width)
        for (std::size_t e = 1; e + 1 < v.size(); e++)
          if ((at[v[e] * 3 + 2] - at[v[0] * 3 + 2]) * (at[v[e + 1] * 3] - at[v[0] * 3]) - (at[v[e] * 3] - at[v[0] * 3]) * (at[v[e + 1] * 3 + 2] - at[v[0] * 3 + 2]) > 1e-5) for (const int k : {v[0], v[e], v[e + 1]}) index.push_back(static_cast<uint32_t>(k));
      }
    }
  }
  return {Floats(at.begin(), at.end()), std::move(index)};
}

}  // namespace env::game
