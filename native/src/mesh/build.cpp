#include "build.h"

namespace env::mesh {
namespace {
double dist(const P3& a, const P3& b) { return std::sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2])); }
}  // namespace

const Ball& ball(int cuts) {
  static Once<int, Ball> balls;
  return balls.of(cuts, [&]() -> Ball {
    if (!cuts) {
      const double g = (1 + std::sqrt(5.0)) / 2;
      return {map(List<P3>{{-1, g, 0}, {1, g, 0}, {-1, -g, 0}, {1, -g, 0}, {0, -1, g}, {0, 1, g}, {0, -1, -g}, {0, 1, -g}, {g, 0, -1}, {g, 0, 1}, {-g, 0, -1}, {-g, 0, 1}}, unit),
        {{0, 11, 5}, {0, 5, 1}, {0, 1, 7}, {0, 7, 10}, {0, 10, 11}, {1, 5, 9}, {5, 11, 4}, {11, 10, 2}, {10, 7, 6}, {7, 1, 8}, {3, 9, 4}, {3, 4, 2}, {3, 2, 6}, {3, 6, 8}, {3, 8, 9}, {4, 9, 5}, {2, 4, 11}, {6, 2, 10}, {8, 6, 7}, {9, 8, 1}}};
    }
    const Ball& last = ball(cuts - 1);
    Ball b{last.ways, {}};
    std::unordered_map<int64_t, int> mid;
    const auto between = [&](int p, int q) {
      const auto [it, fresh] = mid.try_emplace(static_cast<int64_t>(min(p, q)) * 65536 + max(p, q), static_cast<int>(b.ways.size()));
      if (fresh) {
        const P3 v = b.ways[p], w = b.ways[q];
        b.ways.push_back(unit({v[0] + w[0], v[1] + w[1], v[2] + w[2]}));
      }
      return it->second;
    };
    for (const auto& f : last.faces) {
      const int p = f[0], q = f[1], r = f[2], d = between(p, q), e = between(q, r), g = between(r, p);
      b.faces.push_back({p, d, g}), b.faces.push_back({q, e, d}), b.faces.push_back({r, g, e}), b.faces.push_back({d, e, g});
    }
    return b;
  });
}

int Sink::vertex(const P3& p, const P3& n, const V2& u, const Opt<P3>& tint, const Opt<P3>& moves) {
  append(pos, p), append(nor, n), append(col, tint ? *tint : this->tint), append(uv, u), append(sway, moves ? *moves : this->moves);
  return count() - 1;
}
void Sink::tube(const List<P3>& line, const List<double>& radii, int sides, Call<P3(int)> moves, Call<P3(int)> tint) {
  const int n = static_cast<int>(line.size()), first = count();
  const bool tip = radii[n - 1] == 0;
  P3 side{1, 0, 0};
  double v = 0;
  for (int i = 0; i < n; i++) {
    const P3 &a = line[max(0, i - 1)], &b = line[min(n - 1, i + 1)], t = unit({b[0] - a[0], b[1] - a[1], b[2] - a[2]});
    // (the side is carried along the line, so the pipe does not twist)
    const double d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2];
    P3 s{side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d};
    if (s[0] * s[0] + s[1] * s[1] + s[2] * s[2] < 1e-6) s = std::fabs(t[1]) < 0.9 ? cross(t, {0, 1, 0}) : cross(t, {0, 0, 1});
    side = unit(s);
    const P3 o = cross(t, side);
    const double slope = i ? (radii[i - 1] - radii[i]) / either(dist(line[i], line[i - 1]), 1) : n > 1 ? (radii[0] - radii[1]) / either(dist(line[0], line[1]), 1) : 0;
    if (i) v += dist(line[i], line[i - 1]);
    for (int k = 0; k <= sides; k++) {
      const double turn = (double(k) / sides) * TAU, c = cos(turn), z = sin(turn), r = radii[i];
      const P3 out{side[0] * c + o[0] * z, side[1] * c + o[1] * z, side[2] * c + o[2] * z};
      vertex({line[i][0] + out[0] * r, line[i][1] + out[1] * r, line[i][2] + out[2] * r}, unit({out[0] + t[0] * slope, out[1] + t[1] * slope, out[2] + t[2] * slope}), {(double(k) / sides) * TAU * radii[0], v}, tint ? Opt<P3>(tint(i)) : std::nullopt, moves ? Opt<P3>(moves(i)) : std::nullopt);
    }
  }
  const int w = sides + 1;
  for (int i = 0; i + 1 < n; i++) for (int k = 0; k < sides; k++) {
    const int a = first + i * w + k;
    tri(a, a + 1, a + w);
    if (!(tip && i == n - 2)) tri(a + 1, a + w + 1, a + w);
  }
}
void Sink::card(const P3& at, const P3& up, const P3& side, double high, double wide, const Opt<P3>& normal, double bend, const Opt<P3>& foot_, const Opt<P3>& tip_) {
  const int rows = bend != 0 ? 2 : 1, first = count();
  const P3 face = cross(side, up), n = normal ? *normal : face, foot = foot_ ? *foot_ : moves, tip = tip_ ? *tip_ : moves;
  for (int j = 0; j <= rows; j++) for (int i = 0; i < 2; i++) {
    const double t = double(j) / rows, x = (i - 0.5) * wide, y = t * high, z = bend * t * t;
    vertex({at[0] + side[0] * x + up[0] * y + face[0] * z, at[1] + side[1] * x + up[1] * y + face[1] * z, at[2] + side[2] * x + up[2] * y + face[2] * z}, n, {double(i), t}, tint, P3{foot[0] + (tip[0] - foot[0]) * t, foot[1] + (tip[1] - foot[1]) * t, foot[2] + (tip[2] - foot[2]) * t});
  }
  for (int j = 0; j < rows; j++) tri(first + j * 2, first + j * 2 + 1, first + j * 2 + 2), tri(first + j * 2 + 1, first + j * 2 + 3, first + j * 2 + 2);
}
void Sink::blob(const P3& at, int cuts, Call<double(const P3&)> shape, Call<P3(const P3&)> tint, Call<P3(const P3&)> moves) {
  const Ball& b = ball(cuts);
  const int first = count();
  const List<P3> p = map(b.ways, [&](const P3& w) { const double r = shape(w); return P3{w[0] * r, w[1] * r, w[2] * r}; });
  List<P3> n(b.ways.size(), P3{0, 0, 0});
  for (const auto& t : b.faces) {
    const P3 &o = p[t[0]], &q = p[t[1]], &r = p[t[2]], f = cross({q[0] - o[0], q[1] - o[1], q[2] - o[2]}, {r[0] - o[0], r[1] - o[1], r[2] - o[2]});
    for (const int k : t) n[k][0] += f[0], n[k][1] += f[1], n[k][2] += f[2];
  }
  for (std::size_t i = 0; i < p.size(); i++) {
    const Opt<P3> own = tint ? Opt<P3>(tint(b.ways[i])) : std::nullopt, sways = moves ? Opt<P3>(moves(b.ways[i])) : std::nullopt;
    vertex({at[0] + p[i][0], at[1] + p[i][1], at[2] + p[i][2]}, unit(n[i]), {p[i][0] + p[i][2], p[i][1]}, own, sways);
  }
  for (const auto& t : b.faces) tri(first + t[0], first + t[1], first + t[2]);
}
Buffers Sink::buffers() const {
  const auto floats = [](const List<double>& l) { return Floats(l.begin(), l.end()); };
  Buffers b;
  b.position = floats(pos), b.normal = floats(nor), b.color = floats(col), b.uv = floats(uv), b.sway = floats(sway), b.index = List<uint32_t>(idx.begin(), idx.end());
  return b;
}

Buffers faceted(const Buffers& b) {
  List<uint32_t> idx;
  if (b.index) idx = *b.index;
  else for (std::size_t i = 0; i < b.position.size() / 3; i++) idx.push_back(static_cast<uint32_t>(i));
  const std::size_t n = idx.size();
  const auto take = [&](const Floats& from, std::size_t w) {
    Floats out(n * w);
    for (std::size_t i = 0; i < n; i++) for (std::size_t k = 0; k < w; k++) out[i * w + k] = from[idx[i] * w + k];
    return out;
  };
  Buffers out;
  out.position = take(b.position, 3), out.normal = Floats(n * 3);
  const Floats& p = out.position;
  for (std::size_t t = 0; t < n * 3; t += 9) {
    const double ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
    const double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = either(std::sqrt(x * x + y * y + z * z), 1);
    for (std::size_t k = 0; k < 9; k += 3) out.normal[t + k] = x / l, out.normal[t + k + 1] = y / l, out.normal[t + k + 2] = z / l;
  }
  out.color = take(b.color, 3), out.uv = take(b.uv, 2);
  if (b.sway) out.sway = take(*b.sway, 3);
  return out;
}

}  // namespace env::mesh
