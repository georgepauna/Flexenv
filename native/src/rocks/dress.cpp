#include "dress.h"

namespace env::rocks {

Buffers dressed(const Skin& s, const Dressing& o) {
  const Doubles& at = s.at;
  const Ints tri(s.tri.begin(), s.tri.end());
  const int T = static_cast<int>(tri.size() / 3), V = static_cast<int>(at.size() / 3);
  List<P3> face(T, P3{0, 0, 0});
  Doubles area(T);
  Ints axis(T);
  for (int t = 0; t < T; t++) {
    const int a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    const double ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    const double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z);
    area[t] = l;
    if (l > 0) face[t] = {x / l, y / l, z / l};
    axis[t] = abs(y) >= abs(x) && abs(y) >= abs(z) ? 1 : abs(x) >= abs(z) ? 0 : 2;
  }
  Buffers out;
  Floats &pos = out.position, &nor = out.normal, &col = out.color, &uv = out.uv;
  List<uint32_t> idx(static_cast<std::size_t>(T) * 3);
  const auto put = [&](int v, const P3& n, int ax, const P3& tint) {
    const double p = at[v * 3], q = at[v * 3 + 1], r = at[v * 3 + 2];
    for (const double k : {p, q, r}) pos.push_back(k);
    append(nor, n), append(col, tint);
    if (ax == 1) uv.push_back(p), uv.push_back(r);
    else if (ax == 0) uv.push_back(r), uv.push_back(q);
    else uv.push_back(p), uv.push_back(q);
    return static_cast<int>(pos.size() / 3) - 1;
  };
  const auto dot = [](const P3& a, const P3& b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
  if (o.facet) {
    // triangles that lie as good as level with one another are one facet: one way to face, one tint
    std::unordered_map<int64_t, int> beside;
    beside.reserve(static_cast<std::size_t>(T) * 3);
    Ints of(T, -1), order(T);
    for (int t = 0; t < T; t++) order[t] = t;
    sort(order, [&](int a, int b) { return either(area[b] - area[a], a - b); });
    const auto edge = [&](int a, int b) { return static_cast<int64_t>(a) * V + b; };
    for (int c = 0; c < T * 3; c++) beside[edge(tri[c], tri[c % 3 == 2 ? c - 2 : c + 1])] = c / 3;
    for (const int first : order) if (of[first] < 0) {
      List<int> list{first};
      const P3 way = face[first];
      P3 sum{0, 0, 0}, c{0, 0, 0};
      double all = 0;
      of[first] = first;
      for (std::size_t i = 0; i < list.size(); i++) for (int k = 0; k < 3; k++) {
        const int t = list[i];
        const auto it = beside.find(edge(tri[t * 3 + (k + 1) % 3], tri[t * 3 + k]));
        const int u = it == beside.end() ? -1 : it->second;
        if (u >= 0 && of[u] < 0 && dot(face[u], way) > 0.985) of[u] = first, list.push_back(u);
      }
      for (const int t : list) for (int k = 0; k < 3; k++) sum[k] += face[t][k] * area[t];
      const double l = either(sqrt(sum[0] * sum[0] + sum[1] * sum[1] + sum[2] * sum[2]), 1);
      const P3 n{sum[0] / l, sum[1] / l, sum[2] / l};
      for (const int t : list) for (int k = 0; k < 3; k++) {
        const int v = tri[t * 3 + k] * 3;
        const P3 q = o.tint(at[v], at[v + 1], at[v + 2], n[0], n[1], n[2]);
        const double w = area[t] + 1e-12;
        all += w;
        for (int j = 0; j < 3; j++) c[j] += q[j] * w;
      }
      const P3 tint{c[0] / all, c[1] / all, c[2] / all};
      for (const int t : list) for (int k = 0; k < 3; k++) idx[t * 3 + k] = static_cast<uint32_t>(put(tri[t * 3 + k], n, axis[first], tint));
    }
  } else {
    // the corners round each point, those whose faces agree drawn together
    Ints first(V + 1), round(T * 3), fill(V);
    for (int c = 0; c < T * 3; c++) first[tri[c] + 1]++;
    for (int v = 0; v < V; v++) first[v + 1] += first[v];
    for (int c = 0; c < T * 3; c++) round[first[tri[c]] + fill[tri[c]]++] = c;
    std::array<int, 64> set{};
    std::array<int, 64 * 3> made{};
    const auto find = [&](int i) { while (set[i] != i) i = set[i]; return i; };
    for (int v = 0; v < V; v++) {
      const int* const here = round.data() + first[v];
      const int n = min(64, first[v + 1] - first[v]);
      for (int i = 0; i < n; i++) set[i] = i;
      for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
        const int a = here[i] / 3, b = here[j] / 3, side = tri[a * 3 + (here[i] + 1) % 3], other = tri[a * 3 + (here[i] + 2) % 3], p = tri[b * 3 + (here[j] + 1) % 3], q = tri[b * 3 + (here[j] + 2) % 3];
        // (only faces that share an edge speak to one another; a bend goes round a corner by small steps)
        if ((side == q || other == p) && dot(face[a], face[b]) > o.crease) {
          const int g = find(i);
          set[find(j)] = g;
        }
      }
      std::fill(made.begin(), made.begin() + n * 3, -1);
      for (int i = 0; i < n; i++) {
        const int g = find(i), t = here[i] / 3, slot = g * 3 + axis[t];
        if (made[slot] < 0) {
          double x = 0, y = 0, z = 0;
          for (int j = 0; j < n; j++) if (find(j) == g) {
            const int u = here[j] / 3;
            const double w = area[u];
            x += face[u][0] * w, y += face[u][1] * w, z += face[u][2] * w;
          }
          const double l = sqrt(x * x + y * y + z * z), px = at[v * 3], py = at[v * 3 + 1], pz = at[v * 3 + 2];
          if (l > 1e-14) x /= l, y /= l, z /= l;
          else x = face[t][0], y = face[t][1], z = face[t][2];
          if (o.smooth && o.smooth->share > 0) {
            const auto& [d, by, share] = *o.smooth;
            const double a = d(px + by, py, pz) - d(px - by, py, pz), b = d(px, py + by, pz) - d(px, py - by, pz), c = d(px, py, pz + by) - d(px, py, pz - by), m = either(sqrt(a * a + b * b + c * c), 1);
            // (not at an edge, where the shape about a corner faces neither way)
            if ((a * x + b * y + c * z) / m > 0.85) {
              const double X = x * (1 - share) + (a / m) * share, Y = y * (1 - share) + (b / m) * share, Z = z * (1 - share) + (c / m) * share, k = sqrt(X * X + Y * Y + Z * Z);
              x = X / k, y = Y / k, z = Z / k;
            }
          }
          made[slot] = put(v, {x, y, z}, axis[t], o.tint(px, py, pz, x, y, z));
        }
        idx[here[i]] = static_cast<uint32_t>(made[slot]);
      }
    }
  }
  out.index = std::move(idx);
  return out;
}

}  // namespace env::rocks
