#include "going.h"
#include "../land/sample.h"
#include "../scatter/works.h"

namespace env::game {
using scatter::LaidPtr, scatter::otherThan;

namespace {
struct OfLand { Going g; };
/** The points of the raster whose ground or water a work may have changed. */
template <class F> void touched(const Going& g, const Laid& l, F&& f) {
  const auto along = [&](const Ring& own, double width, double by) {
    const Ring& line = l.line ? *l.line : own;
    for (std::size_t i = 0; i < line.size(); i++) stamp(g, line[i][0], line[i][1], width / 2 + max(8, by + (l.reaches && i < l.reaches->size() ? double((*l.reaches)[i]) : 0.0)), [&](int k, double) { f(k); });
  };
  if (const auto* w = l.work.as<work::Way>()) return along(w->line, w->width, 5);
  if (const auto* w = l.work.as<work::Channel>()) return along(w->line, w->width, w->sides + 4);
  if (!includes({"level", "pit", "pool", "raise"}, l.work.kind())) return;
  const Rect& box = l.box;
  for (int j = static_cast<int>(max(0, ceil((box[1] - g.z0) / g.cell))); j <= min(g.nz - 1, floor((box[3] - g.z0) / g.cell)); j++)
    for (int i = static_cast<int>(max(0, ceil((box[0] - g.x0) / g.cell))); i <= min(g.nx - 1, floor((box[2] - g.x0) / g.cell)); i++) f(j * g.nx + i);
}
/** The last land of one wild land that was asked about, as it was before bridges were laid over it: one more house in a town is reckoned where it stands and nowhere else. */
struct Last { LaidList laid; Floats high, deep, wide; Bytes built; };
Going goingWith(const Land& land) {
  const Going& wild = wildGoing(land);
  const Last* last = land.height.side().find<Last>();
  const Opt<List<LaidPtr>> other = otherThan(last ? last->laid.list() : List<LaidPtr>(), land.laid);
  const bool goes = last && other;
  Going g{.nx = wild.nx, .nz = wild.nz, .cell = wild.cell, .x0 = wild.x0, .z0 = wild.z0, .high = goes ? last->high : wild.high, .deep = goes ? last->deep : wild.deep, .wide = goes ? last->wide : wild.wide, .shore = Floats(wild.shore.size()), .built = goes ? last->built : wild.built};
  const double x0 = g.x0, z0 = g.z0, cell = g.cell;
  const int nx = g.nx;
  Floats &high = g.high, &deep = g.deep, &wide = g.wide;
  Bytes &built = g.built, redo(high.size());
  const auto again = [&](int k) {
    if (redo[k] != 1) return;
    const double x = x0 + (k % nx) * cell, z = z0 + (k / nx) * cell;
    const Opt<Water> w = land::waterAt(land, x, z);
    redo[k] = 2, high[k] = land::heightAt(land, x, z);
    if (w) {
      deep[k] = max(wide[k] != 0 ? double(deep[k]) : 0.0, felt(w->depth, len(w->flow[0], w->flow[1])));
      if (wide[k] != 0) high[k] = w->level;
    } else if (wide[k] == 0) deep[k] = 0;
  };
  // (dug water that something was dug beside has run out, or stands again where that is gone; and so does what lies beside that)
  List<LaidPtr> news = other ? *other : land.laid.list();
  if (other) for (std::size_t i = 0; i < news.size(); i++) for (const LaidPtr& w : land.laid) if ((w->work.as<work::Pool>() || w->wet) && meets(news[i]->box, w->box) && !includes(news, w)) news.push_back(w);
  for (const LaidPtr& l : news) touched(g, *l, [&](int k) {
    if (!redo[k]) redo[k] = 1, high[k] = wild.high[k], deep[k] = wild.deep[k], wide[k] = wild.wide[k], built[k] = 0;
  });
  const auto lineOf = [](const Laid& l, const Ring& own) -> const Ring& { return l.line ? *l.line : own; };
  for (const LaidPtr& l : land.laid) {
    const Work& w = l->work;
    touched(g, *l, again);
    if (const auto* way = w.as<work::Way>()) {
      const Ring& line = lineOf(*l, way->line);
      for (std::size_t i = 0; i + 1 < line.size(); i++) along(g, line[i], line[i + 1], [&](int k, double) { if (redo[k]) built[k] = WAY; });
    } else if (const auto* c = w.as<work::Channel>()) {
      const Ring& line = lineOf(*l, c->line);
      if (c->water) for (std::size_t i = 0; i + 1 < line.size(); i++) along(g, line[i], line[i + 1], [&](int k, double) { if (redo[k]) deep[k] = max(deep[k], c->depth), wide[k] = max(wide[k], c->width); });
    } else if (const Ring* outline = w.as<work::Level>() ? &w.as<work::Level>()->outline : w.as<work::Pit>() ? &w.as<work::Pit>()->outline : w.as<work::Pool>() ? &w.as<work::Pool>()->outline : nullptr) touched(g, *l, [&](int k) {
      if (redo[k] && inside(*outline, x0 + (k % nx) * cell, z0 + (k / nx) * cell)) built[k] = BUILT;
    });
  }
  land.height.side().put(Last{land.laid, high, deep, wide, built});
  // (over a river a way has left a gap in, a bridge is taken to stand)
  for (const LaidPtr& l : land.laid) {
    const auto* w = l->work.as<work::Way>();
    if (!w || w->over.value_or("gap") != "gap" || !l->line || !l->ys || !l->crossings) continue;
    const Ring& line = *l->line;
    const Floats& ys = *l->ys;
    for (const Laid::Crossed& c : *l->crossings) {
      double gone = 0;
      for (std::size_t i = 0; i + 1 < line.size(); i++) {
        const double s = gone;
        gone += len(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
        if (gone >= c.from && s <= c.to) along(g, line[i], line[i + 1], [&](int k, double t) { built[k] = BRIDGE, deep[k] = 0, high[k] = lerp(ys[i], ys[i + 1], t); });
      }
    }
  }
  shores(g);
  return g;
}
}  // namespace

const Going& goingOf(const Land& land) { return land.laid.empty() ? wildGoing(land) : land.side.keep<OfLand>([&] { return OfLand{goingWith(land)}; }).g; }

}  // namespace env::game
