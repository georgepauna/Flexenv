#include "ground.h"
#include "../flora/registry.h"
#include "../flora/index.h"
#include "../mesh/country.h"
#include "../mesh/ground.h"
#include "../sky/tint.h"
#include "../surface/ids.h"
#include "../surface/sheet.h"

namespace env::paint {
using sky::lightOf;

Noises noises() {
  constexpr int n = NOISES;
  const surface::Sheet s(n, 1, 7, 1);
  Noises out{Bytes(n * n * 4), Bytes(n * n * 4)};
  Bytes &a = out.blots, &b = out.crowns;
  for (int c = 0; c < 4; c++) {
    const Floats f = s.noise(std::array{"a", "b", "c", "d"}[c], 0.25, c < 3 ? 5 : 1, 0.62);
    // (spread to fill what there is: noise keeps to its middle)
    double sum = 0;
    for (const double v : f) sum += v * v;
    const double k = 0.2 / sqrt(sum / static_cast<double>(f.size()));
    for (std::size_t i = 0; i < f.size(); i++) a[i * 4 + c] = static_cast<uint8_t>(max(0, min(255, round((0.5 + f[i] * k) * 255))));
  }
  // crowns: round heads of many sizes and heights, one over the rim of another, each with boughs that stand out of it and leaves on those
  const surface::Cells cells = s.cells("crowns", 1.0 / 12, {.loose = 1, .even = 1});
  const Floats boughs = s.noise("boughs", 1.0 / 26, 2, 0.7), leaves = s.noise("leaves", 1.0 / 64, 3, 0.8);
  Floats h(n * n);
  constexpr double whole = 1.0 / 17;
  for (int i = 0; i < n * n; i++) {
    const double t = min(1, max(0, cells.edge[i] / whole + boughs[i] * 0.6)), own = 0.62 + 0.38 * (((cells.id[i] * 53) % 101) / 100.0);
    h[i] = max(0, min(1, sqrt(1 - (1 - t) * (1 - t)) * own * 0.78 + 0.24 * boughs[i] + 0.3 * leaves[i]));
  }
  for (int j = 0, i = 0; j < n; j++) for (int q = 0; q < n; q++, i++) {
    const double dx = h[j * n + ((q + 1) & 255)] - h[j * n + ((q + 255) & 255)], dy = h[((j + 1) & 255) * n + q] - h[((j + 255) & 255) * n + q], g = 2.2, l = sqrt(1 + g * g * (dx * dx + dy * dy));
    b[i * 4] = toByte(128 - (dx * g * 127) / l), b[i * 4 + 1] = toByte(128 - (dy * g * 127) / l), b[i * 4 + 2] = toByte(h[i] * 255), b[i * 4 + 3] = toByte((cells.id[i] * 97) % 256);
  }
  return out;
}

namespace {
/** Laid by hand or sown in rows: a picture that must repeat as it is, where any other is shifted about so that no repeat shows. */
bool inRows(std::string_view id) { return id == "paving" || id == "cobbles" || id == "plough" || id == "wheat" || id == "paddy"; }
}  // namespace
std::array<double, 16> kindOf(const Str& id, const Str* paint) {
  const SurfaceInfo& i = surface::surfaceInfo(id);
  const P3 own = lightOf(i.color), as = lightOf(paint ? *paint : i.color), other = lightOf(i.varies);
  const bool blades = i.ground && (i.ground->sound == "grass" || i.ground->sound == "crop");
  return {
    i.metres, 0, i.rough, 0, i.steep.value_or(false) ? 1.0 : 0.0, inRows(id) ? 0.0 : 1.0, double(*surface::SURFACE_AT().find(id)), blades ? 1.0 : 0.0,
    as[0], as[1], as[2], paint ? 1.0 : 0.0, (other[0] * as[0]) / own[0], (other[1] * as[1]) / own[1], (other[2] * as[2]) / own[2], 0,
  };
}
Season seasonOf(double year) {
  const double y = year - 0.5 - floor((year - 0.5) / 4) * 4;
  const int a = static_cast<int>(min(3, floor(y)));
  return {a, (a + 1) % 4, smooth(0.22, 0.78, y - a)};
}
P3 turnOf(const Str& id, double year) {
  const auto& c = surface::surfaceInfo(id).year;
  if (!c) return {1, 1, 1};
  const Season s = seasonOf(year);
  const P3 from = lightOf((*c)[s.a]), to = lightOf((*c)[s.b]), own = lightOf((*c)[1]);
  P3 out{};
  for (int q = 0; q < 3; q++) out[q] = (from[q] + (to[q] - from[q]) * s.t) / own[q];
  return out;
}
void woodColors(const Model& model, double year, const Named<Paint>& leaves, Floats& out) {
  const Season s = seasonOf(year);
  for (std::size_t n = 0; n < model.kinds.size() && n < KINDS; n++) {
    P3 sum{};
    double all = 0, leafy = 0;
    for (const auto& [id, share] : model.kinds[n].stand.trees) {
      const Paint* p = leaves.find(id);
      const auto& bare = flora::speciesOf(id).leaves;
      if (!p) continue;
      const auto turned = [&](int q) -> const Str* { return p->turns && (*p->turns)[q] ? &*(*p->turns)[q] : nullptr; };
      const P3 summer = lightOf(turned(1) ? *turned(1) : p->color), other = p->varies ? lightOf(*p->varies) : summer;
      all += share;
      for (int h = 0; h < 2; h++) {
        const int q = h ? s.b : s.a;
        const double much = h ? s.t : 1 - s.t;
        const P3 own = turned(q) ? lightOf(*turned(q)) : summer;
        leafy += (bare[q] ? 1 : BARE) * share * much;
        // (no two of them are of one colour: on the mean each is half way to what it may vary to)
        for (int i = 0; i < 3; i++) sum[i] += share * much * own[i] * (0.5 + (0.5 * other[i]) / max(summer[i], 0.01));
      }
    }
    if (all != 0) out[n * 4] = sum[0] / all, out[n * 4 + 1] = sum[1] / all, out[n * 4 + 2] = sum[2] / all, out[n * 4 + 3] = leafy / all;
  }
}

namespace {
/** How far past the edge the country goes on, metres: at least so many, or so many times the place. */
constexpr double PAST = 9000, TIMES = 3;
}  // namespace
Seen seenAs(const Land& land, const Tile& tile, bool country, double near, double far) {
  const Rect r = mesh::tileRect(land, tile);
  return {tile, country, country || near * (1 << tile.level) + ((r[2] - r[0]) / 2) * 3 > far * WOODS[0]};
}
List<Seen> groundSeen(const Land& land, const P3& eye, double near, double far) {
  List<Seen> out;
  for (const Tile& t : mesh::tilesFor(land, eye, near, true)) out.push_back(seenAs(land, t, false, near, far));
  for (const Tile& t : mesh::countryTiles(land, eye, near, max(PAST, max(land.model->size[0], land.model->size[1]) * TIMES), true)) out.push_back(seenAs(land, t, true, near, far));
  return out;
}
void massed(mesh::GroundTile& t, int m, double x0, double z0, double step) {
  const int half = (m + 1) / 2;
  Bytes round(half * half), &wood = *t.wood;
  const auto rim = [&](int v) { return v == 0 || v == half - 1; };
  for (int j = 0; j < half; j++) for (int i = 0; i < half; i++) {
    const int a = rim(i) ? 0 : 1, b = rim(j) ? 0 : 1;
    int sum = 0;
    for (int v = j - b; v <= j + b; v++) for (int u = i - a; u <= i + a; u++) sum += t.place[(v * 2 * m + u * 2) * 4 + 3];
    round[j * half + i] = static_cast<uint8_t>(sum / ((1 + 2 * a) * (1 + 2 * b)));
  }
  const auto at = [&](double v) { return min(m - 1, max(0, v)) / 2; };
  for (std::size_t k = 0; k * 4 < wood.size(); k++) {
    const double u = at((t.position[k * 3] - x0) / step), v = at((t.position[k * 3 + 2] - z0) / step);
    const int i = static_cast<int>(min(half - 2, floor(u))), j = static_cast<int>(min(half - 2, floor(v))), o = j * half + i;
    const double p = u - i, q = v - j;
    wood[k * 4 + 2] = toByte((round[o] * (1 - p) + round[o + 1] * p) * (1 - q) + (round[o + half] * (1 - p) + round[o + half + 1] * p) * q);
  }
}

}  // namespace env::paint
