#include "skin.h"

namespace env::rocks {
namespace {
// Which of the 256 ways eight samples can be in or out have two of them touch by an edge or a corner alone, and which to fill then.
int filled(int m) {
  constexpr int PAIRS[3][2] = {{1, 2}, {1, 4}, {2, 4}};
  for (const auto& [a, b] : PAIRS) for (int i = 0; i < 8; i++) if (!(i & a) && !(i & b)) {
    const int p = (m >> i) & 1, q = (m >> (i | a)) & 1, r = (m >> (i | b)) & 1, s = (m >> (i | a | b)) & 1;
    if (p && s && !q && !r) return i | a;
    if (q && r && !p && !s) return i;
  }
  for (int i = 0; i < 4; i++) {
    const int o = 7 - i;
    if (m == ((1 << i) | (1 << o))) return i ^ 1;
    if ((m ^ 255) == ((1 << i) | (1 << o))) return i;
  }
  return -1;
}
const std::array<int, 256>& FILL() {
  static const auto all = [] { std::array<int, 256> f{}; for (int m = 0; m < 256; m++) f[m] = filled(m); return f; }();
  return all;
}

struct Lattice {
  int nx, ny, nz;
  double cx, cy, cz, ox, oy, oz;
  int sy, sz;
  Floats v;
};
/** Asks for the samples, cubes of them at a time, each at its middle and parted in eight only if the skin may go through it. */
struct Filler {
  Lattice& l;
  const Field& d;
  double cube, slack;
  void fill(int i, int j, int k, int w) {
    if (i >= l.nx - 1 || j >= l.ny - 1 || k >= l.nz - 1) return;
    const double m = (w - 1) / 2.0, mid = d(l.ox + (i + m) * l.cx, l.oy + (j + m) * l.cy, l.oz + (k + m) * l.cz);
    const int h = w >> 1;
    if (abs(mid) <= cube * (w - 1) + slack && w > 2) {
      for (int q = 0; q < 8; q++) fill(i + (q & 1) * h, j + ((q >> 1) & 1) * h, k + (q >> 2) * h, h);
      return;
    }
    const bool near = abs(mid) <= cube + slack && w == 2;
    const int i1 = min(i + w, l.nx - 1), j1 = min(j + w, l.ny - 1), k1 = min(k + w, l.nz - 1);
    for (int r = k; r < k1; r++) for (int q = j; q < j1; q++) for (int p = i, o = i + q * l.sy + r * l.sz; p < i1; p++, o++) l.v[o] = near ? d(l.ox + p * l.cx, l.oy + q * l.cy, l.oz + r * l.cz) : mid;
  }
};
}  // namespace

Skin skinOf(const Field& d, const P3& low, const P3& high, const P3& cell, double slack) {
  const auto lattice = std::make_shared<Lattice>();
  Lattice& l = *lattice;
  const auto count = [&](int k) { return static_cast<int>(max(2, ceil((high[k] - low[k]) / cell[k]))) + 3; };
  const int nx = l.nx = count(0), ny = l.ny = count(1), nz = l.nz = count(2);
  const double cx = l.cx = (high[0] - low[0]) / (nx - 3), cy = l.cy = (high[1] - low[1]) / (ny - 3), cz = l.cz = (high[2] - low[2]) / (nz - 3), ox = l.ox = low[0] - cx, oy = l.oy = low[1] - cy, oz = l.oz = low[2] - cz;
  const int sy = l.sy = nx, sz = l.sz = nx * ny;
  l.v.assign(static_cast<std::size_t>(sz) * nz, 1.0);
  Floats& v = l.v;
  Filler filler{l, d, sqrt(cx * cx + cy * cy + cz * cz) / 2, slack};
  for (int k = 1; k < nz - 1; k += 8) for (int j = 1; j < ny - 1; j += 8) for (int i = 1; i < nx - 1; i += 8) filler.fill(i, j, k, 8);
  const auto in = [&](int o, int bit) { return v[o] < 0 ? bit : 0; };
  const auto maskAt = [&](int o) { return in(o, 1) | in(o + 1, 2) | in(o + sy, 4) | in(o + sy + 1, 8) | in(o + sz, 16) | in(o + sz + 1, 32) | in(o + sz + sy, 64) | in(o + sz + sy + 1, 128); };
  const auto& FILLS = FILL();
  Ints id(v.size(), -1);
  List<int> cells;
  for (bool again = true; again;) {
    again = false, cells.clear();
    for (int k = 0; k < nz - 1; k++) for (int j = 0; j < ny - 1; j++) for (int i = 0, o = j * sy + k * sz, m = 0; i < nx - 1; i++, o++) {
      // (the four samples on one side of a cell are the next one's on the other)
      m = i ? ((m >> 1) & 85) | in(o + 1, 2) | in(o + sy + 1, 8) | in(o + sz + 1, 32) | in(o + sz + sy + 1, 128) : maskAt(o);
      if (m == 0 || m == 255) continue;
      const int f = FILLS[m];
      if (f < 0) cells.push_back(o);
      else m |= 1 << f, v[o + (f & 1) + (f & 2 ? sy : 0) + (f & 4 ? sz : 0)] = -1e-6, again = true;
    }
  }
  const int N = static_cast<int>(cells.size());
  for (int q = 0; q < N; q++) id[cells[q]] = q;
  // the planes that cross each cell's edges, summed: six numbers of the square part, three of the right side, the middle of where they cross and how many
  List<std::array<double, 16>> A(N, std::array<double, 16>{});
  List<std::array<int, 4>> quads;
  const int step[3] = {1, sy, sz};
  const double eps = min(cx, cy, cz) * 0.12, half = eps * 3;
  for (int q = 0; q < N; q++) {
    const int o = cells[q], i = o % nx, j = (o / nx) % ny, k = o / sz;
    for (int a = 0; a < 3; a++) {
      const int e = o + step[a];
      const bool in0 = v[o] < 0;
      if (in0 == (v[e] < 0)) continue;
      const int s1 = step[(a + 1) % 3], s2 = step[(a + 2) % 3];
      const double t = v[o] / (v[o] - v[e]), x = ox + (i + (a == 0 ? t : 0)) * cx, y = oy + (j + (a == 1 ? t : 0)) * cy, z = oz + (k + (a == 2 ? t : 0)) * cz, g = d(x, y, z);
      double gx = d(x + eps, y, z) - g, gy = d(x, y + eps, z) - g, gz = d(x, y, z + eps) - g;
      const double l = either(sqrt(gx * gx + gy * gy + gz * gz), 1);
      gx /= l, gy /= l, gz /= l;
      // (the plane there, moved to where the field comes to nothing, if that is by the edge and not past a joint)
      const double w = gx * x + gy * y + gz * z - max(-half, min(half, (g * eps) / l));
      const int c0 = id[o], c1 = id[o - s1], c2 = id[o - s1 - s2], c3 = id[o - s2];
      for (const int c : {c0, c1, c2, c3}) {
        auto& b = A[c];
        b[0] += gx * gx, b[1] += gx * gy, b[2] += gx * gz, b[3] += gy * gy, b[4] += gy * gz, b[5] += gz * gz, b[6] += gx * w, b[7] += gy * w, b[8] += gz * w, b[9] += x, b[10] += y, b[11] += z, b[12] += 1, b[13] += gx, b[14] += gy, b[15] += gz;
      }
      if (in0) quads.push_back({c0, c1, c2, c3});
      else quads.push_back({c0, c3, c2, c1});
    }
  }
  Skin skin;
  Doubles &at = skin.at, sharp(N);
  at.resize(static_cast<std::size_t>(N) * 3);
  P3 S{0, 0, 0};
  for (int q = 0; q < N; q++) {
    const auto& b = A[q];
    const double m = b[12], mx = b[9] / m, my = b[10] / m, mz = b[11] / m, soft = 0.04 * m;
    // (drawn a little to the middle of the crossings, or a flat place would leave the corner free to slide)
    solve(b[0] + soft, b[1], b[2], b[3] + soft, b[4], b[5] + soft, b[6] - b[0] * mx - b[1] * my - b[2] * mz, b[7] - b[1] * mx - b[3] * my - b[4] * mz, b[8] - b[2] * mx - b[4] * my - b[5] * mz, S);
    sharp[q] = 1 - sqrt(b[13] * b[13] + b[14] * b[14] + b[15] * b[15]) / m;
    const int o = cells[q];
    const double x0 = ox + (o % nx) * cx, y0 = oy + ((o / nx) % ny) * cy, z0 = oz + (o / sz) * cz;
    const auto in3 = [](double p, double lo, double w) { return min(lo + w * 0.98, max(lo + w * 0.02, p)); };
    at[q * 3] = in3(mx + S[0], x0, cx), at[q * 3 + 1] = in3(my + S[1], y0, cy), at[q * 3 + 2] = in3(mz + S[2], z0, cz);
  }
  // each square is parted from edge to edge of the stone, where two of its corners lie on one, or else the short way
  const auto far = [&](int a, int b) {
    const double x = at[a * 3] - at[b * 3], y = at[a * 3 + 1] - at[b * 3 + 1], z = at[a * 3 + 2] - at[b * 3 + 2];
    return x * x + y * y + z * z;
  };
  skin.tri.reserve(quads.size() * 6);
  for (const auto& q : quads) {
    const int a = q[0], b = q[1], e = q[2], f = q[3];
    const double u = sharp[a] + sharp[e] - sharp[b] - sharp[f];
    const bool first = abs(u) > 0.06 ? u > 0 : far(a, e) <= far(b, f);
    for (const int c : {a, b, first ? e : f, first ? a : b, e, f}) skin.tri.push_back(static_cast<uint32_t>(c));
  }
  skin.near = [lattice](double x, double y, double z) {
    const Lattice& l = *lattice;
    const Floats& v = l.v;
    const double a = min(l.nx - 1.001, max(0, (x - l.ox) / l.cx)), b = min(l.ny - 1.001, max(0, (y - l.oy) / l.cy)), e = min(l.nz - 1.001, max(0, (z - l.oz) / l.cz));
    const int i = static_cast<int>(a), j = static_cast<int>(b), k = static_cast<int>(e), o = i + j * l.sy + k * l.sz;
    const double u = a - i, w = b - j, h = e - k;
    const auto row = [&](int q) { return v[q] + (v[q + 1] - v[q]) * u; };
    const double p = row(o) + (row(o + l.sy) - row(o)) * w, r = row(o + l.sz) + (row(o + l.sz + l.sy) - row(o + l.sz)) * w;
    return p + (r - p) * h;
  };
  return skin;
}
Skin whole(Skin s, double floor) {
  const Doubles& at = s.at;
  auto& tri = s.tri;
  const std::size_t V = at.size() / 3;
  List<uint32_t> up(V);
  for (std::size_t i = 0; i < V; i++) up[i] = static_cast<uint32_t>(i);
  const auto top = [&](uint32_t i) {
    while (up[i] != i) i = up[i] = up[up[i]];
    return i;
  };
  for (std::size_t t = 0; t < tri.size(); t += 3) for (int k = 0; k < 2; k++) {
    const uint32_t a = top(tri[t + k]), b = top(tri[t + k + 1]);
    up[a] = b;
  }
  List<int> count(V);
  Doubles low(V, INF);
  int pieces = 0, most = 0;
  for (std::size_t t = 0; t < tri.size(); t += 3) {
    const uint32_t r = top(tri[t]);
    if (!count[r]++) pieces++;
    most = max(most, count[r]), low[r] = min(low[r], at[tri[t] * 3 + 1]);
  }
  if (pieces == 1) return s;
  List<uint32_t> left;
  for (std::size_t t = 0; t < tri.size(); t += 3) {
    const uint32_t r = top(tri[t]);
    if (count[r] == most || (low[r] < floor && count[r] > 40)) left.push_back(tri[t]), left.push_back(tri[t + 1]), left.push_back(tri[t + 2]);
  }
  tri = std::move(left);
  return s;
}
bool solve(double a, double b, double c, double e, double f, double i, double x, double y, double z, P3& out) {
  const double p = e * i - f * f, q = c * f - b * i, r = b * f - c * e, det = a * p + b * q + c * r;
  if (!(det > 1e-12)) return false;
  out[0] = (p * x + q * y + r * z) / det, out[1] = (q * x + (a * i - c * c) * y + (b * c - a * f) * z) / det, out[2] = (r * x + (b * c - a * f) * y + (a * e - b * b) * z) / det;
  return true;
}

}  // namespace env::rocks
