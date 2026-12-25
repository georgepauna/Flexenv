#include "thin.h"

namespace env::rocks {
namespace {
/** A heap of edges by what each would cost; one whose ends have changed since is passed over. */
struct Heap {
  struct Edge { double cost; int a, b, at, bt; };
  List<Edge> all;
  bool empty() const { return all.empty(); }
  const Edge& top() const { return all[0]; }
  void push(const Edge& e) {
    std::size_t i = all.size();
    all.push_back(e);
    while (i > 0) {
      const std::size_t p = (i - 1) >> 1;
      if (all[p].cost <= e.cost) break;
      all[i] = all[p], i = p;
    }
    all[i] = e;
  }
  void pop() {
    const Edge e = all.back();
    all.pop_back();
    const std::size_t size = all.size();
    if (!size) return;
    std::size_t i = 0;
    for (;;) {
      std::size_t k = i * 2 + 1;
      if (k >= size) break;
      if (k + 1 < size && all[k + 1].cost < all[k].cost) k++;
      if (all[k].cost >= e.cost) break;
      all[i] = all[k], i = k;
    }
    all[i] = e;
  }
};
}  // namespace

Skin thinned(const Skin& s, int most, Call<double(double, double, double)> light) {
  Doubles at = s.at;
  Ints tri(s.tri.begin(), s.tri.end());
  const int V = static_cast<int>(at.size() / 3), T = static_cast<int>(tri.size() / 3);
  Ints head(V, -1), tail(V), next(T * 3, -1), stamp(V);
  List<std::array<double, 10>> Q(V, std::array<double, 10>{});
  Bytes dead(T), gone(V);
  int left = T;
  for (int c = 0; c < T * 3; c++) {
    const int v = tri[c];
    if (head[v] < 0) head[v] = c;
    else next[tail[v]] = c;
    tail[v] = c;
  }
  for (int t = 0; t < T; t++) {
    const int a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    const double ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const double l = sqrt(x * x + y * y + z * z);
    if (l < 1e-14) continue;
    x /= l, y /= l, z /= l;
    const double w = l * (light ? light(at[a], at[a + 1], at[a + 2]) : 1), d = -(x * at[a] + y * at[a + 1] + z * at[a + 2]);
    for (const int v : {a, b, c}) {
      auto& q = Q[v / 3];
      q[0] += w * x * x, q[1] += w * x * y, q[2] += w * x * z, q[3] += w * y * y, q[4] += w * y * z, q[5] += w * z * z, q[6] += w * x * d, q[7] += w * y * d, q[8] += w * z * d, q[9] += w * d * d;
    }
  }
  Heap heap;
  heap.all.reserve(static_cast<std::size_t>(T) * 3 + 1024);
  P3 P{0, 0, 0};
  const auto price = [&](int a, int b) {
    std::array<double, 10> q;
    for (int k = 0; k < 10; k++) q[k] = Q[a][k] + Q[b][k];
    const double mx = (at[a * 3] + at[b * 3]) / 2, my = (at[a * 3 + 1] + at[b * 3 + 1]) / 2, mz = (at[a * 3 + 2] + at[b * 3 + 2]) / 2, dx = at[a * 3] - at[b * 3], dy = at[a * 3 + 1] - at[b * 3 + 1], dz = at[a * 3 + 2] - at[b * 3 + 2], l2 = dx * dx + dy * dy + dz * dz;
    // (the point of least cost, held a little to the middle of the edge: on a flat place any point costs nothing)
    const double s = (q[0] + q[3] + q[5]) * 0.003 + 1e-15;
    solve(q[0] + s, q[1], q[2], q[3] + s, q[4], q[5] + s, -q[6] - q[0] * mx - q[1] * my - q[2] * mz, -q[7] - q[1] * mx - q[3] * my - q[4] * mz, -q[8] - q[2] * mx - q[4] * my - q[5] * mz, P);
    const double far = P[0] * P[0] + P[1] * P[1] + P[2] * P[2];
    if (!(far < l2 * 2.25)) P = {0, 0, 0};
    const double x = P[0] += mx, y = P[1] += my, z = P[2] += mz;
    return max(0, q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + q[3] * y * y + 2 * q[4] * y * z + q[5] * z * z + 2 * (q[6] * x + q[7] * y + q[8] * z) + q[9]) + l2 * s * 0.02;
  };
  const auto push = [&](int a, int b) { heap.push({price(a, b), a, b, stamp[a], stamp[b]}); };
  for (int t = 0; t < T; t++) for (int k = 0; k < 3; k++) {
    const int a = tri[t * 3 + k], b = tri[t * 3 + (k + 1) % 3];
    if (a < b) push(a, b);
  }
  Ints mark(V, -1);
  List<int> ring;
  int turn = 0;
  // whether a triangle would turn over, or be drawn out to a line, if its corner `v` went to P
  const auto spoils = [&](int v, int other) {
    for (int c = head[v]; c >= 0; c = next[c]) {
      const int t = c / 3;
      if (dead[t]) continue;
      const int p = tri[t * 3 + (c + 1) % 3], q = tri[t * 3 + (c + 2) % 3], i = p * 3, j = q * 3, o = v * 3;
      if (p == other || q == other) continue;
      const double ex = at[j] - at[i], ey = at[j + 1] - at[i + 1], ez = at[j + 2] - at[i + 2], ax = at[o] - at[i], ay = at[o + 1] - at[i + 1], az = at[o + 2] - at[i + 2], bx = P[0] - at[i], by = P[1] - at[i + 1], bz = P[2] - at[i + 2];
      const double nx = ey * az - ez * ay, ny = ez * ax - ex * az, nz = ex * ay - ey * ax, mx = ey * bz - ez * by, my = ez * bx - ex * bz, mz = ex * by - ey * bx, m2 = mx * mx + my * my + mz * mz, n2 = nx * nx + ny * ny + nz * nz;
      const double dot = nx * mx + ny * my + nz * mz, e2 = ex * ex + ey * ey + ez * ez, b2 = bx * bx + by * by + bz * bz;
      if (m2 < 1e-6 * e2 * (e2 + b2) || (n2 > 1e-6 * e2 * e2 && dot * abs(dot) < 0.06 * n2 * m2)) return true;
    }
    return false;
  };
  while (left > most && !heap.empty()) {
    const auto [_, a, b, as, bs] = heap.top();
    const bool fresh = !gone[a] && !gone[b] && as == stamp[a] && bs == stamp[b];
    heap.pop();
    if (!fresh) continue;
    turn++;
    int both = 0;
    for (int c = head[a]; c >= 0; c = next[c]) if (const int t = c / 3; !dead[t]) mark[tri[t * 3 + (c + 1) % 3]] = turn, mark[tri[t * 3 + (c + 2) % 3]] = turn;
    // (each neighbour of b is met once as the next corner of a triangle round it)
    for (int c = head[b]; c >= 0; c = next[c]) if (const int t = c / 3; !dead[t] && mark[tri[t * 3 + (c + 1) % 3]] == turn) both++;
    if (both != 2 || left <= 4) continue;
    price(a, b);
    if (spoils(a, b) || spoils(b, a)) continue;
    for (int c = head[b]; c >= 0; c = next[c]) {
      const int t = c / 3;
      if (dead[t]) continue;
      if (tri[t * 3] == a || tri[t * 3 + 1] == a || tri[t * 3 + 2] == a) dead[t] = 1, left--;
      else tri[c] = a;
    }
    next[tail[a]] = head[b], tail[a] = tail[b], gone[b] = 1, stamp[a]++;
    at[a * 3] = P[0], at[a * 3 + 1] = P[1], at[a * 3 + 2] = P[2];
    for (int k = 0; k < 10; k++) Q[a][k] += Q[b][k];
    // the corners of the dead are let go of, and the edges round what is left are priced anew
    int last = -1;
    ring.clear();
    for (int c = head[a]; c >= 0; c = next[c]) {
      const int t = c / 3;
      if (dead[t]) continue;
      if (last < 0) head[a] = c;
      else next[last] = c;
      last = c, ring.push_back(tri[t * 3 + (c + 1) % 3]);
    }
    if (last >= 0) next[last] = -1;
    tail[a] = last;
    for (const int v : ring) push(a, v);
  }
  Ints to(V, -1);
  Skin out;
  out.tri.reserve(static_cast<std::size_t>(left) * 3);
  for (int t = 0; t < T; t++) if (!dead[t]) for (int k = 0; k < 3; k++) {
    const int v = tri[t * 3 + k];
    if (to[v] < 0) to[v] = static_cast<int>(out.at.size() / 3), out.at.push_back(at[v * 3]), out.at.push_back(at[v * 3 + 1]), out.at.push_back(at[v * 3 + 2]);
    out.tri.push_back(static_cast<uint32_t>(to[v]));
  }
  return out;
}

}  // namespace env::rocks
