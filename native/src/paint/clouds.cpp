#include "clouds.h"
#include "../maths.h"
#include "../rng.h"

namespace env::paint {

namespace {
constexpr int N = CLOUDS;
double fade(double t) { return t * t * t * (t * (t * 6 - 15) + 10); }
/** Sixteen ways round, for the noise: a cosine and a sine each. */
const std::array<double, 32>& WAYS() {
  static const std::array<double, 32> all = [] {
    std::array<double, 32> of{};
    for (int i = 0; i < 32; i++) { const double a = ((i >> 1) / 16.0) * TAU + 0.13; of[i] = i & 1 ? sin(a) : cos(a); }
    return of;
  }();
  return all;
}
uint8_t byteOf(double v) { return static_cast<uint8_t>(max(0, min(255, round(v * 255)))); }
}  // namespace

Billows::Billows(double seed, int p, int r) : ways(p * r), p(p), r(r) {
  for (int i = 0; i < p * r; i++) ways[i] = static_cast<uint8_t>((hash2(seed, i % p, i / p) >> 28) * 2);
}
double Billows::operator()(double x, double y) const {
  static const auto& way = WAYS();
  x = (x - floor(x)) * p, y = (y - floor(y)) * r;
  const int i = static_cast<int>(x), j = static_cast<int>(y), i1 = i + 1 == p ? 0 : i + 1, j0 = j * p, j1 = j + 1 == r ? 0 : j0 + p, a = ways[j0 + i], b = ways[j0 + i1], c = ways[j1 + i], d = ways[j1 + i1];
  const double u = x - i, v = y - j, s = fade(u), t = fade(v), q = way[a] * u + way[a + 1] * v, w = way[c] * u + way[c + 1] * (v - 1);
  return (q + (way[b] * (u - 1) + way[b + 1] * v - q) * s) * (1 - t) + (w + (way[d] * (u - 1) + way[d + 1] * (v - 1) - w) * s) * t;
}
Heads::Heads(double seed, int p) : at(p * p * 2), p(p) {
  for (int i = 0; i < p * p * 2; i++) at[i] = hash2(seed, i, p) / 4294967296.0;
}
double Heads::operator()(double x, double y) const {
  const auto turn = [&](int i) { return i < 0 ? i + p : i >= p ? i - p : i; };
  x *= p, y *= p;
  const int i = static_cast<int>(floor(x)), j = static_cast<int>(floor(y));
  double near = 1;
  for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
    const int q = (turn(j + b) * p + turn(i + a)) * 2;
    const double dx = i + a + at[q] - x, dy = j + b + at[q + 1] - y, d = dx * dx + dy * dy;
    if (d < near) near = d;
  }
  return 1 - sqrt(near);
}
Floats evened(const Floats& f) {
  Ints order(f.size());
  for (std::size_t i = 0; i < order.size(); i++) order[i] = static_cast<int>(i);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return f[a] < f[b]; });
  Floats out(f.size());
  for (std::size_t i = 0; i < order.size(); i++) out[order[i]] = static_cast<double>(i) / static_cast<double>(f.size() - 1);
  return out;
}
CloudPicture cloudPicture() {
  const Billows f[3] = {{1, 4}, {2, 9}, {3, 19}}, grain{8, 60}, bend[2] = {{9, 3}, {10, 4}}, fibre[2] = {{11, 4, 27}, {12, 9, 53}}, tufts[2] = {{13, 4}, {14, 9}}, broad[3] = {{15, 7}, {16, 17}, {17, 37}};
  const Heads h[4] = {{4, 11}, {5, 27}, {6, 17}, {7, 41}};
  Floats mass(N * N), small(N * N);
  Bytes data(N * N * 4);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    const double x = double(i) / N, y = double(j) / N, bx = x + 0.06 * bend[0](x, y), by = y + 0.07 * bend[1](x, y);
    const int k = j * N + i;
    mass[k] = f[0](x, y) * 0.75 + f[1](x, y) * 0.7 + f[2](x, y) * 0.35 + h[0](x, y) * 0.42 + h[1](x, y) * 0.2;
    small[k] = h[2](x, y) * 0.6 + h[3](x, y) * 0.3 + grain(x, y) * 0.25;
    data[k * 4 + 2] = byteOf(max(0, (1 - abs(fibre[0](bx, by) * 1.9)) * 0.6 + (1 - abs(fibre[1](bx, by) * 1.9)) * 0.3 + tufts[0](x, y) * 1.5 + tufts[1](x, y) * 0.6 - 0.42));
    data[k * 4 + 3] = byteOf(0.5 + broad[0](x, y) * 0.55 + broad[1](x, y) * 0.4 + broad[2](x, y) * 0.25);
  }
  Floats m = evened(mass);
  const Floats s = evened(small);
  for (int k = 0; k < N * N; k++) data[k * 4] = byteOf(m[k]), data[k * 4 + 1] = byteOf(s[k]);
  return {std::move(data), std::move(m)};
}

namespace {
/** Round heads (`Heads`) in a block, `p` to a side, laid on ball by ball: past a head's own reach there is nothing of it. */
Floats headsIn(double seed, int p) {
  constexpr int M = CLOUD_BLOCK, turn = M - 1;
  const double wide = double(M) / p, r2 = wide * wide;
  Floats out(M * M * M, 1);
  for (int q = 0; q < p * p * p; q++) {
    const double x = (q % p + hash2(seed, q, 0) / 4294967296.0) * wide, y = (q / p % p + hash2(seed, q, 1) / 4294967296.0) * wide, z = (q / p / p + hash2(seed, q, 2) / 4294967296.0) * wide;
    for (int k = static_cast<int>(ceil(z - wide)); k <= z + wide; k++) for (int j = static_cast<int>(ceil(y - wide)); j <= y + wide; j++) {
      const double d0 = (k - z) * (k - z) + (j - y) * (j - y);
      if (d0 >= r2) continue;
      const int row = ((k & turn) * M + (j & turn)) * M;
      const double half = sqrt(r2 - d0);
      for (int i = static_cast<int>(ceil(x - half)); i <= x + half; i++) {
        const int at = row + (i & turn);
        const double d = (d0 + (i - x) * (i - x)) / r2;
        if (d < out[at]) out[at] = d;
      }
    }
  }
  for (std::size_t k = 0; k < out.size(); k++) out[k] = 1 - sqrt(out[k]);
  return out;
}
}  // namespace
Bytes cloudBlock() {
  const Floats a = headsIn(21, 4), b = headsIn(22, 8), c = headsIn(23, 15);
  Bytes data(a.size() * 2);
  for (std::size_t k = 0; k < a.size(); k++) data[k * 2] = byteOf((a[k] * 0.64 + b[k] * 0.36) * 1.3), data[k * 2 + 1] = byteOf((b[k] * 0.55 + c[k] * 0.45) * 1.25);
  return data;
}
Bytes highPicture() {
  constexpr int H = HIGH_CLOUDS, L = H / 3;
  Floats way(L * L * 3), from(H * H), sum(H * H);
  Bytes data(H * H * 2);
  const Billows a{31, 2}, b{32, 5}, c{33, 11}, thick{34, 7};
  const Heads one{35, 30}, two{36, 47};
  // (what changes slowly is reckoned at every third point: which way it is drawn, and how much falls there)
  for (int j = 0, k = 0; j < L; j++) for (int i = 0; i < L; i++, k += 3) {
    const double x = double(i) / L, y = double(j) / L, turn = 6.5 * a(x, y) + 2.8 * b(x, y) + 0.8 * c(x, y);
    way[k] = cos(turn) * 1.6, way[k + 1] = sin(turn) * 1.6, way[k + 2] = max(0, 0.45 + 1.5 * thick(x, y));
  }
  const auto slow = [&](double x, double y) { return (static_cast<int>(y / 3) * L + static_cast<int>(x / 3)) * 3; };
  for (int j = 0, k = 0; j < H; j++) for (int i = 0; i < H; i++, k++) {
    const double r = hash2(39, i, j) / 4294967296.0;
    from[k] = r * r * r * r * r * way[slow(i, j) + 2];
  }
  // (each point has what fell upwind of it, less and less of it the farther off)
  double most = 0;
  for (int j = 0, k = 0; j < H; j++) for (int i = 0; i < H; i++, k++) {
    double x = i + 0.5, y = j + 0.5, left = 1, v = 0;
    for (int n = 0; n < 20; n++) {
      const int w = slow(x, y);
      v += from[static_cast<int>(y) * H + static_cast<int>(x)] * left, left *= 0.9, x -= way[w], y -= way[w + 1];
      if (x < 0) x += H;
      else if (x >= H) x -= H;
      if (y < 0) y += H;
      else if (y >= H) y -= H;
    }
    sum[k] = v, most += v / (H * H);
  }
  const auto inside = [](double v) { return v - floor(v); };
  const auto wave = [](double v) { return sin(v * TAU); };
  for (int j = 0, k = 0; j < H; j++) for (int i = 0; i < H; i++, k++) {
    const double x = double(i) / H, y = double(j) / H, bent = wave(3 * x + 0.3 * wave(2 * y)), u = inside(x + 0.025 * wave(2 * y + 0.35 * wave(x + 0.2))), v = inside(y + 0.022 * bent), rows = 0.5 + 0.5 * wave(y * 22 + 1.1 * bent + x * 4);
    data[k * 2] = byteOf((sum[k] / most) * 0.34), data[k * 2 + 1] = byteOf((one(u, v) * 0.7 + two(u, v) * 0.3) * (0.78 + 0.36 * rows));
  }
  return data;
}

CloudsTold cloudsTold(const Model& model, const Now& n) {
  const bool bare = model.heavens && model.heavens->air == 0;
  const double c = bare ? 0 : n.state.weather.cloud, shut = smooth(0.42, 1, c);
  return {
    {mod(n.wind.drift[0] / CLOUD_TILE, 100), mod(n.wind.drift[1] / CLOUD_TILE, 100)},
    {bare ? 2 : 1.03 - 0.82 * c - 0.62 * c * c * c * c + 0.22 * (1 - smooth(0, 0.28, c)), shut, n.state.weather.dark, n.light.night ? 0 : 0.8 * (1 - shut) * min(1, c * 5)},
  };
}
List<double> skyMood(const Now& n) {
  const Daylight& l = n.light;
  List<double> out = {l.to[0] * 4, l.to[1] * 4, l.to[2] * 4};
  for (const P3& c : {l.zenith, l.horizon, l.glow, l.cloud.lit}) append(out, c);
  out.push_back(n.state.weather.cloud * 2), out.push_back(l.fog.dense * 2000);
  return out;
}
List<double> cloudMood(const Now& n) {
  const Daylight& l = n.light;
  const double by = min(1, max(l.sun[0], max(l.sun[1], l.sun[2])) * l.expose);
  List<double> out = {l.to[0] * by, l.to[1] * by, l.to[2] * by};
  for (const P3& c : {l.cloud.lit, l.cloud.shade, l.cloud.high}) for (const double v : c) out.push_back(v * l.expose);
  out.push_back(n.state.weather.cloud * 2), out.push_back(n.state.weather.dark);
  return out;
}
bool moodsApart(const List<double>& a, const List<double>& b, double by) {
  for (std::size_t i = 0; i < a.size(); i++) if (abs(a[i] - b[i]) > by * (1 + abs(a[i]))) return true;
  return false;
}
bool sameMood(const List<double>& a, const List<double>& b) {
  if (a.size() != b.size()) return false;
  for (std::size_t i = 0; i < a.size(); i++) if (!(abs(a[i] - b[i]) < 0.02 + 0.02 * abs(a[i]))) return false;
  return true;
}
SkyLights skyLights(const Now& n) {
  const auto& all = n.light.sky.lights;
  SkyLights out;
  for (std::size_t i = 0; i < 2; i++) out.to[i] = i < all.size() ? all[i].to : !all.empty() ? all[0].to : n.light.to, out.light[i] = i < all.size() ? all[i].light : P3{0, 0, 0};
  return out;
}

}  // namespace env::paint
