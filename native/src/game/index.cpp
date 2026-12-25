#include "index.h"
#include "../fields/index.h"
#include "../land/sample.h"

namespace env::game {

namespace {
/** The points of a river a map needs: no more of it is left out than shows at its own width. */
GameData::River mapped(const River& r) {
  List<int> keep{0};
  const int n = static_cast<int>(r.line.size());
  const auto falls = [&](int i) { return some(r.falls, [&](const River::Fall& f) { return f.at == i || f.at + 1 == i; }); };
  for (int i = 1, a = 0; i < n; i++) {
    double far = 0;
    const double ax = r.line[a][0], az = r.line[a][1], bx = r.line[i][0], bz = r.line[i][1], l = either(len(bx - ax, bz - az), 1);
    for (int q = a + 1; q < i; q++) far = max(far, abs((r.line[q][0] - ax) * (bz - az) - (r.line[q][1] - az) * (bx - ax)) / l);
    if (i == n - 1 || falls(i) || falls(i - 1) || far > max(0.6, r.width[i] * 0.12) || i - a > 24) {
      const int k = i == n - 1 || falls(i) ? i : i - 1;
      if (k > a) keep.push_back(k), a = k;
      if (k < i && i == n - 1) keep.push_back(i);
    }
  }
  return {.id = r.id, .from = r.from, .line = map(keep, [&](int i) { return P3{r.line[i][0], r.level[i], r.line[i][1]}; }), .width = map(keep, [&](int i) { return double(r.width[i]); }), .into = r.into};
}
/** A deck goes on over its bank as far as this for a place a foot can step onto it from, metres. */
constexpr double SOUGHT = 8;
void crossed(const Land& land, const Laid& l, double wide, List<Crossing>& out) {
  if (l.crossings) for (std::size_t i = 0; i < l.crossings->size(); i++) {
    const Laid::Crossed& q = (*l.crossings)[i];
    const double x = q.at[0], z = q.at[1], y = q.level + q.over, s = sin(q.turn), c = cos(q.turn);
    const auto reach = [&](int e) {
      const double least = (q.to - q.from) / 2 + 0.8;
      for (double d = least; d < least + SOUGHT; d += 0.4) if (y - land::groundAt(land, x + s * d * e, z + c * d * e) < STEP - 0.05) return d;
      return least;
    };
    out.push_back({.id = "crossing/" + l.work.id + "." + std::to_string(i + 1), .way = l.work.id, .of = q.of, .at = {x, y, z}, .turn = q.turn, .span = q.to - q.from, .wide = wide, .reach = {reach(-1), reach(1)}, .level = q.level, .deep = q.deep});
  }
}
}  // namespace

GameData derive(const Land& land) {
  const double w = land.model->size[0], d = land.model->size[1];
  GameData out{.bounds = {.rect = {-w / 2, -d / 2, w / 2, d / 2}, .low = land.low, .high = land.high}, .marks = marksOf(land)};
  for (const Field* p : fields::parcelsOf(land)) out.parcels.push_back({.id = p->id, .outline = p->outline, .crop = p->crop, .bounds = p->bounds, .gates = map(p->gates, [](const auto& g) { return Gate{.at = g.at, .width = g.width}; })});
  out.rivers = map(land.rivers, mapped);
  for (const Lake& l : land.lakes) out.lakes.push_back({.id = l.id, .middle = l.middle, .level = l.level, .deep = l.deep, .area = l.area});
  for (const auto& l : land.laid) if (const auto* way = l->work.as<work::Way>()) crossed(land, *l, way->width, out.crossings);
  return out;
}

}  // namespace env::game
