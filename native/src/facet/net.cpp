#include "net.h"
#include "../rng.h"

namespace env::facet {
double facetStep(const Land& land, int level) {
  double s = land.step;
  for (int l = level; l > 0; l--) s *= 2;
  for (int l = level; l < 0; l++) s /= 2;
  return s;
}
int finestOf(const Land& land) {
  int l = 0;
  while (facetStep(land, l) > 0.71) l--;
  return l;
}
uint32_t netSeed(const Land& land, std::string_view of, int level) { return hash(hash(land.model->seed, of), std::to_string(level)); }

namespace {
/** Where a point lies, in squares. */
V2 looseBy(uint32_t seed, int i, int j) {
  const uint32_t h = hash2(seed, i, j);
  return {i + ((h & 0xffff) / 65536.0 - 0.5) * 2 * LOOSE, j + ((h >> 16) / 65536.0 - 0.5) * 2 * LOOSE};
}
/** How the squares from (i0, j0) on are cut, `ni` by `nj` of them: as the square over each wants it where its own cut runs through, and else along the shorter way. */
Bytes cutsOf(const Land& land, int level, int i0, int j0, int ni, int nj) {
  Bytes out(ni * nj), over;
  const uint32_t seed = netSeed(land, "facet points", level);
  const int u0 = i0 >> 1, v0 = j0 >> 1, nu = ((i0 + ni - 1) >> 1) - u0 + 1;
  if (level < HIGHEST) over = cutsOf(land, level + 1, u0, v0, nu, ((j0 + nj - 1) >> 1) - v0 + 1);
  for (int j = j0, k = 0; j < j0 + nj; j++) for (int i = i0; i < i0 + ni; i++, k++) {
    if (!over.empty()) {
      const bool same = (i & 1) == (j & 1), up = over[((j >> 1) - v0) * nu + (i >> 1) - u0];
      if (same == up) { out[k] = up; continue; }
    }
    const V2 a = looseBy(seed, i, j), b = looseBy(seed, i + 1, j), c = looseBy(seed, i, j + 1), d = looseBy(seed, i + 1, j + 1);
    out[k] = (d[0] - a[0]) * (d[0] - a[0]) + (d[1] - a[1]) * (d[1] - a[1]) < (c[0] - b[0]) * (c[0] - b[0]) + (c[1] - b[1]) * (c[1] - b[1]);
  }
  return out;
}
}  // namespace

Net netOf(const Land& land, int level, int i0, int j0, int n) {
  Net o{.level = level, .i0 = i0, .j0 = j0, .n = n, .s = facetStep(land, level)};
  const uint32_t seed = netSeed(land, "facet points", level);
  o.x = Doubles((n + 1) * (n + 1)), o.z = Doubles((n + 1) * (n + 1)), o.cut = cutsOf(land, level, i0, j0, n, n);
  for (int j = 0, k = 0; j <= n; j++) for (int i = 0; i <= n; i++, k++) { const V2 p = looseBy(seed, i0 + i, j0 + j); o.x[k] = p[0] * o.s, o.z[k] = p[1] * o.s; }
  return o;
}
int Net::over(const Net& up, int i, int j, int t) const {
  const int gi = i0 + i, gj = j0 + j, u = (gi >> 1) - up.i0, v = (gj >> 1) - up.j0, q = v * up.n + u;
  // (the middle of it where the net is regular, in sixths of the square over it)
  const bool mine = cut[j * n + i];
  const int a = (gi & 1) * 3 + (t ? 2 : 1), b = (gj & 1) * 3 + (mine == !!t ? 1 : 2);
  return q * 2 + (up.cut[q] ? (b > a ? 0 : 1) : a + b < 6 ? 0 : 1);
}
std::array<int, 2> Net::between(const Net& up, int i, int j) const {
  const int gi = i0 + i, gj = j0 + j, u = (gi >> 1) - up.i0, v = (gj >> 1) - up.j0, m = up.n + 1, a = v * m + u;
  if (gi & 1) return gj & 1 ? (up.cut[v * up.n + u] ? std::array{a, a + m + 1} : std::array{a + 1, a + m}) : std::array{a, a + 1};
  return gj & 1 ? std::array{a, a + m} : std::array{a, a};
}
Owned ownCorners(int points, const List<int>& index) {
  Owned o;
  for (int i = 0; i < points; i++) o.from.push_back(i);
  Bytes taken(static_cast<std::size_t>(points));
  for (std::size_t t = 0; t < index.size(); t += 3) {
    int e = 0;
    while (e < 3 && taken[index[t + e]]) e++;
    int first;
    if (e < 3) first = index[t + e], taken[first] = 1;
    else e = 0, first = static_cast<int>(o.from.size()), o.from.push_back(index[t]);
    append(o.index, std::array{first, index[t + (e + 1) % 3], index[t + (e + 2) % 3]});
  }
  return o;
}

}  // namespace env::facet
