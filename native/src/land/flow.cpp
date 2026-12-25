#include "flow.h"
#include "../rng.h"

namespace env::land {

Flow::Flow(int nx, int nz) : nx(nx), nz(nz), N(nx * nz), to(N), order(N), spill(N), basin(N), givers(N) {}

Flow& Flow::route(const Floats& hs, const FlowOptions& o) {
  const F32* h = hs.data();
  const Bytes& open = o.open;
  const double J = o.jitter / 15;
  constexpr double Q = 0.7071067811865476;
  // (written out way by way: this is the innermost loop of all)
  for (int j = 1; j < nz - 1; j++)
    for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
      const double y = h[k];
      const uint32_t r = J > 0 ? hash2(o.seed, i, j) : 0;
      int b = -1;
      double m = 0, s = (y - h[k + 1]) * (1 + J * (r & 15));
      if (s > m) m = s, b = k + 1;
      s = (y - h[k + nx + 1]) * Q * (1 + J * ((r >> 4) & 15));
      if (s > m) m = s, b = k + nx + 1;
      s = (y - h[k + nx]) * (1 + J * ((r >> 8) & 15));
      if (s > m) m = s, b = k + nx;
      s = (y - h[k + nx - 1]) * Q * (1 + J * ((r >> 12) & 15));
      if (s > m) m = s, b = k + nx - 1;
      s = (y - h[k - 1]) * (1 + J * ((r >> 16) & 15));
      if (s > m) m = s, b = k - 1;
      s = (y - h[k - nx - 1]) * Q * (1 + J * ((r >> 20) & 15));
      if (s > m) m = s, b = k - nx - 1;
      s = (y - h[k - nx]) * (1 + J * ((r >> 24) & 15));
      if (s > m) m = s, b = k - nx;
      s = (y - h[k - nx + 1]) * Q * (1 + J * ((r >> 28) & 15));
      if (s > m) m = s, b = k - nx + 1;
      to[k] = b;
    }
  const auto edge = [&](int k) {
    const int i = k % nx, j = k / nx;
    int on = -1;
    double most = 0;
    for (int d = 0; d < 8; d++) {
      const int p = i + DI[d], q = j + DJ[d];
      if (p < 0 || q < 0 || p >= nx || q >= nz) continue;
      const double s = (h[k] - h[q * nx + p]) * (d & 1 ? Q : 1);
      if (s > most) most = s, on = q * nx + p;
    }
    to[k] = on;
  };
  for (int i = 0; i < nx; i++) edge(i), edge(N - 1 - i);
  for (int j = 1; j < nz - 1; j++) edge(j * nx), edge(j * nx + nx - 1);
  for (int k = 0; k < N; k++) if (open[k]) to[k] = -1;
  if (o.forced) for (int k = 0; k < N; k++) if ((*o.forced)[k] >= 0 && !open[k]) to[k] = (*o.forced)[k];
  sort();
  // what leaves is basin 0; every point that gives its water to none and does not leave is the foot of a hollow
  int P = 1;
  for (int c = 0; c < N; c++) {
    const int k = order[c], t = to[k];
    basin[k] = t >= 0 ? basin[t] : open[k] ? 0 : P++;
  }
  hollows = P - 1;
  std::fill(spill.begin(), spill.end(), F32(-1e9));
  if (P == 1) return *this;
  // over the lowest lips from basin to basin, out from what leaves
  struct Link { int a, b, after; float z; };
  Ints first(P, -1), best(P, -1);
  Bytes done(P, 0);
  Doubles level(P, -1e9);
  Heap heap(1024);
  List<Link> links;
  links.reserve(4096);
  for (int k = 0; k < N; k++) {
    const int mine = basin[k];
    if (!mine) continue;
    const int i = k % nx, j = k / nx;
    const bool rim = i == 0 || j == 0 || i == nx - 1 || j == nz - 1;
    if (!rim && basin[k - 1] == mine && basin[k + 1] == mine && basin[k - nx] == mine && basin[k + nx] == mine && basin[k - nx - 1] == mine && basin[k - nx + 1] == mine && basin[k + nx - 1] == mine && basin[k + nx + 1] == mine) continue;
    for (int d = 0; d < 8; d++) {
      if (rim && (i + DI[d] < 0 || j + DJ[d] < 0 || i + DI[d] >= nx || j + DJ[d] >= nz)) continue;
      const int n = k + DI[d] + DJ[d] * nx, other = basin[n];
      if (other == mine) continue;
      const int was = first[other];
      first[other] = static_cast<int>(links.size());
      links.push_back({k, n, was, h[k] > h[n] ? h[k].v : h[n].v});
    }
  }
  const auto reach = [&](int n) {
    done[n] = 1;
    for (int l = first[n]; l >= 0; l = links[l].after) {
      const int t = basin[links[l].a], was = best[t];
      if (!done[t] && (was < 0 || links[l].z < links[was].z || (links[l].z == links[was].z && l < was))) best[t] = l, heap.push(links[l].z, l);
    }
  };
  reach(0);
  while (heap.size()) {
    const Link l = links[heap.pop()];
    const int n = basin[l.a];
    if (done[n]) continue;
    level[n] = max(static_cast<double>(l.z), level[basin[l.b]]);
    // the way down to the foot is turned about, and leads from the foot to the lip
    for (int k = l.a, last = l.b;;) {
      const int on = to[k];
      to[k] = last;
      if (on < 0) break;
      last = k, k = on;
    }
    reach(n);
  }
  for (int k = 0; k < N; k++) if (basin[k]) spill[k] = level[basin[k]];
  sort();
  return *this;
}
Floats& Flow::gather(const Floats& own, Floats& out) const {
  out = own;
  for (int c = N - 1; c >= 0; c--) {
    const int k = order[c], t = to[k];
    if (t >= 0) out[t] += out[k];
  }
  return out;
}
/** Follows the water down from every point nothing comes to, as far as all that joins it has been counted. */
void Flow::sort() {
  std::fill(givers.begin(), givers.end(), uint8_t{0});
  for (int k = 0; k < N; k++) if (to[k] >= 0) givers[to[k]]++;
  int c = N;
  for (int k = 0; k < N; k++) {
    int a = k;
    while (givers[a] == 0) {
      order[--c] = a, givers[a] = 255;
      const int t = to[a];
      if (t < 0) break;
      givers[t]--, a = t;
    }
  }
}

}  // namespace env::land
